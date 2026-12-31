// sync-agendas : relit tous les agendas en ligne connectés et crée les tâches nouvelles,
// même quand personne n'ouvre l'app. Appelée par la base (pg_cron) avec l'en-tête x-hook-secret.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { parseIcs } from './ics.ts';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

/** Seulement des adresses https publiques : pas d'IP, pas de noms internes. */
function safeUrl(raw: string): URL | null {
  try {
    const u = new URL(raw.trim().replace(/^webcal:/i, 'https:'));
    const h = u.hostname.toLowerCase();
    if (u.protocol !== 'https:') return null;
    if (!h.includes('.') || /^[\d.]+$/.test(h) || h.includes(':') || h.startsWith('[')) return null;
    if (/(^|\.)(localhost|local|internal|lan|home|corp)$/.test(h)) return null;
    return u;
  } catch {
    return null;
  }
}

Deno.serve(async (req) => {
  try {
    const base = Deno.env.get('SUPABASE_URL')!;
    const db = createClient(base, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const { data: cfg } = await db.rpc('push_config_get');
    const secret = (cfg as Record<string, string> | null)?.hook_secret;
    if (!secret || req.headers.get('x-hook-secret') !== secret) return json({ error: 'forbidden' }, 403);

    const { data: connectors } = await db
      .from('connectors')
      .select('id, member_id, ics_url, members(household_id)')
      .eq('type', 'ics')
      .not('ics_url', 'is', null);

    const report: Record<string, unknown>[] = [];
    for (const c of connectors ?? []) {
      const m = Array.isArray(c.members) ? c.members[0] : c.members;
      const household_id = (m as { household_id?: string } | null)?.household_id;
      const entry: Record<string, unknown> = { connector: c.id, created: 0 };
      report.push(entry);
      try {
        const url = safeUrl(c.ics_url as string);
        if (!url || !household_id) {
          entry.error = 'lien invalide';
          continue;
        }
        const res = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(15000), headers: { Accept: 'text/calendar, */*' } });
        if (!res.ok) {
          entry.error = `agenda ${res.status}`;
          continue;
        }
        const text = (await res.text()).slice(0, 5_000_000);
        if (!text.includes('BEGIN:VCALENDAR')) {
          entry.error = 'pas un agenda';
          continue;
        }
        // Les événements publiés par Tandem lui-même ne sont jamais réimportés.
        const items = parseIcs(text).filter((i) => !i.source_ref.includes('@tandem'));
        const refs = items.map((i) => i.source_ref);
        const { data: existing } = refs.length
          ? await db.from('tasks').select('source_ref').eq('household_id', household_id).in('source_ref', refs)
          : { data: [] as { source_ref: string }[] };
        const seen = new Set((existing ?? []).map((e) => e.source_ref));
        const fresh = items.filter((i) => !seen.has(i.source_ref));
        entry.events = items.length;
        entry.fresh = fresh.length;

        if (fresh.length > 0) {
          // D'abord l'IA ; si elle n'est pas disponible, classement par mots-clés.
          let created: number | null = null;
          try {
            const ai = await fetch(`${base}/functions/v1/classify-task`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', 'x-hook-secret': secret },
              body: JSON.stringify({ household_id, member_id: c.member_id, items: fresh }),
              signal: AbortSignal.timeout(60000),
            });
            const out = await ai.json().catch(() => null);
            if (ai.ok && out && !out.fallback && typeof out.created === 'number') {
              created = out.created;
              entry.via = 'ia';
            }
          } catch {
            // on passe au secours
          }
          if (created === null) {
            const { data: n, error } = await db.rpc('_ingest_items_for', { p_member: c.member_id, p_items: fresh });
            if (error) throw error;
            created = (n as number) ?? 0;
            entry.via = 'mots-cles';
          }
          entry.created = created;
        }
        await db.from('connectors').update({ last_sync_at: new Date().toISOString() }).eq('id', c.id);
      } catch (e) {
        entry.error = String((e as Error)?.message ?? e).slice(0, 200);
      }
    }
    return json({ connectors: report.length, report });
  } catch (e) {
    return json({ error: String((e as Error)?.message ?? e) }, 500);
  }
});
