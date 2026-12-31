// agenda : calendrier Tandem au format iCal, auquel on s'abonne depuis Google Agenda ou le calendrier Apple.
// Adresse : /functions/v1/agenda?t=<lien secret personnel>. Lecture seule.
// On y trouve les tâches datées du foyer, sauf celles qui viennent déjà d'un agenda.
import { createClient } from 'npm:@supabase/supabase-js@2';

const CATEGORY: Record<string, string> = {
  sante: 'Santé', ecole: 'École', logistique: 'Logistique', maison: 'Maison', social: 'Social', admin: 'Admin',
};

const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([,;])/g, '\\$1');

/** Une ligne iCal ne dépasse pas 75 octets : on la replie, sans couper un caractère accentué. */
function fold(line: string) {
  const enc = new TextEncoder();
  const out: string[] = [];
  let cur = '';
  let size = 0;
  for (const ch of line) {
    const n = enc.encode(ch).length;
    if (size + n > 73) {
      out.push(cur);
      cur = ' ' + ch;
      size = 1 + n;
    } else {
      cur += ch;
      size += n;
    }
  }
  out.push(cur);
  return out.join('\r\n');
}

const utc = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');

type Row = {
  id: string; title: string; due_at: string; category: string; all_day: boolean; local_date: string; next_date: string;
  mine: boolean | null; owner: string | null; place: string | null; tip: string | null; updated_at: string;
};

Deno.serve(async (req) => {
  const token = new URL(req.url).searchParams.get('t') ?? '';
  if (!/^[a-f0-9]{48}$/.test(token)) return new Response('Not found', { status: 404 });

  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const { data, error } = await db.rpc('feed_tasks', { p_token: token });
  if (error || !data) return new Response('Not found', { status: 404 });

  const now = utc(new Date());
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Tandem//Calendrier du foyer//FR',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:Tandem',
    'X-WR-CALDESC:Les tâches du foyer suivies dans Tandem',
    'X-WR-TIMEZONE:Europe/Paris',
    'REFRESH-INTERVAL;VALUE=DURATION:PT1H',
    'X-PUBLISHED-TTL:PT1H',
  ];

  for (const t of ((data as { tasks: Row[] }).tasks ?? []) as Row[]) {
    const who = t.mine ? '' : t.owner ? ` (${t.owner})` : ' (à décider)';
    const desc = [
      `Tandem · ${CATEGORY[t.category] ?? t.category}`,
      t.mine ? 'Tu portes cette tâche.' : t.owner ? `Portée par ${t.owner}.` : 'Personne ne la porte encore.',
      t.tip ? `Conseil : ${t.tip}` : '',
      `https://tandem-app-3big.vercel.app/task/${t.id}`,
    ].filter(Boolean).join('\n');

    lines.push('BEGIN:VEVENT', `UID:${t.id}@tandem`, `DTSTAMP:${now}`, `LAST-MODIFIED:${utc(new Date(t.updated_at))}`);
    if (t.all_day) {
      lines.push(`DTSTART;VALUE=DATE:${t.local_date}`, `DTEND;VALUE=DATE:${t.next_date}`);
    } else {
      const start = new Date(t.due_at);
      lines.push(`DTSTART:${utc(start)}`, `DTEND:${utc(new Date(start.getTime() + 30 * 60000))}`);
    }
    lines.push(`SUMMARY:${esc(t.title + who)}`, `DESCRIPTION:${esc(desc)}`);
    if (t.place) lines.push(`LOCATION:${esc(t.place)}`);
    lines.push('TRANSP:TRANSPARENT', 'END:VEVENT');
  }
  lines.push('END:VCALENDAR');

  return new Response(lines.map(fold).join('\r\n') + '\r\n', {
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': 'inline; filename="tandem.ics"',
      'Cache-Control': 'private, max-age=600',
    },
  });
});
