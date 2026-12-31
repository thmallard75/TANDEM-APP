// push : délivre des notifications aux appareils abonnés (Web Push).
// Appelée uniquement par la base (pg_net) avec l'en-tête x-hook-secret.
// Corps attendu : { messages: [{ member_id, title, body, url }] }
// Les clés VAPID sont créées au premier appel et rangées côté base, hors de portée de l'API.
import { createClient } from 'npm:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const b64u = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromB64u = (s: string) =>
  Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

async function newVapidKeys() {
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const jwk = await crypto.subtle.exportKey('jwk', pair.privateKey);
  const pub = new Uint8Array(65);
  pub[0] = 4; // point non compressé : 0x04 || X || Y
  pub.set(fromB64u(jwk.x!), 1);
  pub.set(fromB64u(jwk.y!), 33);
  return { publicKey: b64u(pub), privateKey: jwk.d! };
}

type Message = { member_id: string; title: string; body: string; url?: string };

Deno.serve(async (req) => {
  try {
    const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const { data: cfg0, error } = await db.rpc('push_config_get');
    let cfg = (cfg0 ?? {}) as Record<string, string>;
    if (error || !cfg.hook_secret) return json({ error: 'config' }, 500);
    if (req.headers.get('x-hook-secret') !== cfg.hook_secret) return json({ error: 'forbidden' }, 403);

    if (!cfg.vapid_public || !cfg.vapid_private) {
      const k = await newVapidKeys();
      const { data } = await db.rpc('push_config_set_vapid', { p_public: k.publicKey, p_private: k.privateKey });
      cfg = (data ?? cfg) as Record<string, string>;
      if (!cfg.vapid_public || !cfg.vapid_private) return json({ error: 'vapid' }, 500);
    }
    webpush.setVapidDetails('https://tandem-app-3big.vercel.app', cfg.vapid_public, cfg.vapid_private);

    const { messages = [] } = (await req.json().catch(() => ({}))) as { messages?: Message[] };
    let sent = 0;
    let failed = 0;
    let removed = 0;
    const errors: string[] = [];

    for (const m of messages.slice(0, 500)) {
      if (!m?.member_id || !m.title) continue;
      const { data: subs } = await db.from('push_subscriptions').select('id, endpoint, p256dh, auth').eq('member_id', m.member_id);
      for (const s of subs ?? []) {
        try {
          await webpush.sendNotification(
            { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
            JSON.stringify({ title: m.title, body: m.body ?? '', url: m.url ?? '/' }),
            { TTL: 60 * 60 * 12 },
          );
          sent++;
        } catch (e) {
          const status = (e as { statusCode?: number })?.statusCode;
          if (status === 404 || status === 410) {
            // L'appareil s'est désabonné : on oublie cet abonnement.
            await db.from('push_subscriptions').delete().eq('id', s.id);
            removed++;
          } else {
            failed++;
            if (errors.length < 5) errors.push(`${status ?? ''} ${String((e as Error)?.message ?? e).slice(0, 160)}`);
          }
        }
      }
    }
    return json({ sent, failed, removed, errors, vapid: true });
  } catch (e) {
    return json({ error: String((e as Error)?.message ?? e) }, 500);
  }
});
