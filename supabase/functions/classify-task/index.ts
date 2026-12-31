// classify-task : éléments bruts (événement d'agenda, phrase dictée) -> tâches familiales via OpenAI.
// L'appel au modèle est dans openai.ts.
// Sans clé, ou si l'appel échoue, répond {fallback:true} : l'app bascule alors
// sur la fonction SQL ingest_items (classement par mots-clés).
import { createClient } from 'npm:@supabase/supabase-js@2';
import { askOpenAI, hasOpenAI } from './openai.ts';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

type Item = {
  source: 'calendar' | 'voice' | 'mail';
  source_ref: string | null;
  title: string;
  notes: string | null;
  starts_at: string | null;
  location: string | null;
};

const SYSTEM = `Tu es l'assistant de Tandem, une app qui rend visible la charge mentale parentale.
On te donne des éléments bruts (événements d'agenda, phrases dictées par un parent).
Pour chacun, décide s'il s'agit d'une TÂCHE FAMILIALE ou de gestion du foyer (quelque chose à anticiper, décider ou faire pour la maison, le couple ou les enfants).
Ignore le travail professionnel, le sport et les loisirs personnels, les réunions pro, les anniversaires de collègues.
Réponds UNIQUEMENT avec un objet JSON : {"tasks":[{"index":0,"keep":true,"title":"...","category":"sante|ecole|logistique|maison|social|admin","size":2,"child":"prénom ou null","due_at":"ISO ou null","layers":{"anticipate":true,"decide":true,"execute":false},"context":{"contact":"...","place":"...","notes":"..."}}]}
Règles :
- Une entrée par élément reçu, avec son index.
- title : court, nominal ou à l'infinitif, en français ("Rdv pédiatre Tom", "Acheter fournitures rentrée").
- layers : pour une phrase dictée au passé ("j'ai pris rdv"), la personne a anticipé et décidé -> anticipate et decide true ; execute true seulement si elle dit l'avoir fait ou emmené.
  Pour un événement d'agenda futur, le créateur a anticipé -> anticipate true, le reste false.
- due_at : si la phrase donne un jour ("mardi", "le 3"), calcule la date ISO à partir de la date du jour. Pour un événement d'agenda, reprends starts_at.
- size : le poids de la tâche pour un parent. 1 = légère (un geste, un coup de fil, un trajet, quelques minutes sans y repenser). 2 = moyenne (un rendez-vous à prendre et à honorer, une démarche simple). 3 = lourde (demande d'anticiper, de comparer ou de coordonner plusieurs personnes : organiser une garde, des vacances, un anniversaire, un dossier d'inscription, des travaux).
- context : n'inclus que les clés connues, jamais de valeur inventée.
- keep=false si ce n'est pas une tâche familiale. Une phrase dictée par un parent est presque toujours à garder.`;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });

  if (!hasOpenAI()) return json({ fallback: true, reason: 'no_api_key' });

  try {
    // Deux façons d'appeler : l'app (jeton de la personne connectée) ou le serveur
    // (relecture automatique des agendas, authentifiée par x-hook-secret).
    const hook = req.headers.get('x-hook-secret');
    const body = (await req.json()) as { household_id: string; member_id: string; items: Item[] };
    const { household_id, member_id, items } = body;
    let supabase;
    if (hook) {
      const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
      const { data: cfg } = await admin.rpc('push_config_get');
      if (!(cfg as Record<string, string> | null)?.hook_secret || (cfg as Record<string, string>).hook_secret !== hook) {
        return json({ error: 'forbidden' }, 403);
      }
      const { data: m } = await admin.from('members').select('id').eq('id', member_id).eq('household_id', household_id).maybeSingle();
      if (!m) return json({ error: 'forbidden' }, 403);
      supabase = admin;
    } else {
      supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
        global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
      });
      const { data: user } = await supabase.auth.getUser();
      if (!user.user) return json({ error: 'unauthorized' }, 401);
      const { data: me } = await supabase.from('members').select('id').eq('id', member_id).eq('user_id', user.user.id).maybeSingle();
      if (!me) return json({ error: 'forbidden' }, 403);
    }

    const refs = items.map((i) => i.source_ref).filter(Boolean) as string[];
    const { data: existing } = refs.length
      ? await supabase.from('tasks').select('source_ref').eq('household_id', household_id).in('source_ref', refs)
      : { data: [] as { source_ref: string }[] };
    const seen = new Set((existing ?? []).map((e) => e.source_ref));
    const fresh = items.filter((i) => !i.source_ref || !seen.has(i.source_ref)).slice(0, 60);
    if (fresh.length === 0) return json({ created: 0 });

    const { data: children } = await supabase.from('children').select('id, first_name').eq('household_id', household_id);

    const text = await askOpenAI(
      SYSTEM,
      `Enfants du foyer : ${(children ?? []).map((c) => c.first_name).join(', ') || 'aucun'}.\nDate du jour : ${new Date().toISOString()} (fuseau Europe/Paris).\nÉléments :\n${JSON.stringify(
        fresh.map((i, index) => ({ index, ...i })),
      )}`,
    );

    const parsed = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)) as {
      tasks: Array<{
        index: number;
        keep: boolean;
        title: string;
        category: string;
        size: number;
        child: string | null;
        due_at: string | null;
        layers: { anticipate: boolean; decide: boolean; execute: boolean };
        context: Record<string, string>;
      }>;
    };

    const CATS = ['sante', 'ecole', 'logistique', 'maison', 'social', 'admin'];
    const validDate = (v: string | null) => (v && !Number.isNaN(Date.parse(v)) ? v : null);
    let created = 0;
    for (const t of parsed.tasks ?? []) {
      const src = fresh[t.index];
      if (!t.keep || !src || !t.title) continue;
      const child = (children ?? []).find((c) => c.first_name.toLowerCase() === (t.child ?? '').toLowerCase());
      const { data: task, error } = await supabase
        .from('tasks')
        .insert({
          household_id,
          title: String(t.title).slice(0, 200),
          category: CATS.includes(t.category) ? t.category : 'logistique',
          // Poids proposé par l'IA ; s'il est absent, la base en choisit un par défaut.
          size: [1, 2, 3].includes(t.size) ? t.size : null,
          source: src.source,
          source_ref: src.source_ref,
          child_id: child?.id ?? null,
          owner_member_id: member_id,
          due_at: validDate(t.due_at) ?? src.starts_at,
          context: { ...(t.context ?? {}), ...(src.location ? { place: src.location } : {}) },
        })
        .select('id')
        .single();
      if (error || !task) continue;

      const weights = { anticipate: 3, decide: 2, execute: 1 } as const;
      const layers = (Object.keys(weights) as Array<keyof typeof weights>)
        .filter((l) => t.layers?.[l])
        .map((l) => ({ task_id: task.id, layer: l, member_id, weight: weights[l] }));
      if (layers.length === 0) layers.push({ task_id: task.id, layer: 'anticipate', member_id, weight: 3 });
      await supabase.from('task_layers').insert(layers);
      created++;
    }

    return json({ created });
  } catch (e) {
    // OpenAI indisponible, clé refusée, JSON illisible… : l'app reprend la main avec les mots-clés.
    return json({ fallback: true, reason: String((e as Error)?.message ?? e) });
  }
});
