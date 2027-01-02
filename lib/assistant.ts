import type { Proposal } from './parse';
import type { Task } from './types';
import { dayFromNow, nextWeekday, parseFrenchDate } from './dates';

function iso(d: Date) {
  return [d.getFullYear(), String(d.getMonth()+1).padStart(2,'0'), String(d.getDate()).padStart(2,'0')].join('-');
}

export function formatted(p: Proposal) {
  return p.date ? p.date.split('-').reverse().join('/') + (p.time ? ' ' + p.time : '') : '';
}

export function readDate(value: string) {
  const d = parseFrenchDate(value.trim());
  if (!d) return null;
  const time = value.match(/(\d{1,2})\s*[:hH]\s*(\d{2})?\s*$/);
  if (time && d.getHours() !== +time[1]) return null;
  return { date: iso(d), time: time ? String(d.getHours()).padStart(2,'0') + ':' + String(d.getMinutes()).padStart(2,'0') : null };
}

// Mode de secours déterministe. Garder les mots d'origine pour la relecture.
export function localTasks(raw: string, now = new Date()): Proposal[] {
  const weekdays = ['dimanche','lundi','mardi','mercredi','jeudi','vendredi','samedi'];
  return raw.split(/[\n;,]+|[.!?]\s+|\s+(?:puis|ensuite|et aussi|et après|et (?=demain|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|je |il faut|faire |acheter |prendre |préparer |récupérer |[a-zéèêûîàâ]+er\b))\s*/i)
    .map(x => x.trim()).filter(x => x.length > 1).map(title => {
      const phrase = title.toLowerCase();
      const wd = weekdays.findIndex(day => new RegExp('\\b'+day+'\\b').test(phrase));
      const explicit = phrase.match(/\b\d{1,2}\/\d{1,2}(?:\/\d{2,4})?\b/);
      const d = explicit ? parseFrenchDate(explicit[0],now)
        : /après[- ]demain/.test(phrase) ? dayFromNow(2,now)
        : /\bdemain\b/.test(phrase) ? dayFromNow(1,now)
        : /aujourd.hui|ce soir|ce matin/.test(phrase) ? dayFromNow(0,now)
        : wd >= 0 ? nextWeekday(wd,now) : null;
      const h = phrase.match(/\b([01]?\d|2[0-3])\s*(?:h(?:eures?)?|:)\s*([0-5]\d)?\b/);
      return { title, who: /\bje\b|j['’]/.test(phrase) ? 'me' : 'undecided', repeat: null,
        date: d ? iso(d) : null, time: h && d ? h[1].padStart(2,'0') + ':' + (h[2] || '00') : null };
    });
}

// La charge totale reste identique après un relais. Écarter les transferts qui
// aggravent l'écart, sauf demande implicite de soutien liée à l'humeur.
export function rankRelays(mine: Task[], theirs: Task[], target: number, low: boolean, now = new Date()) {
  const weight = (task: Task) => task.size ?? 2;
  const sum = (tasks: Task[]) => tasks.reduce((n,t) => n + weight(t), 0);
  const a = sum(mine), total = a + sum(theirs);
  if (!total) return [];
  const before = 100 * a / total;
  if (!low && before >= target - 10) return [];
  const timestamp = (t: Task) => t.due_at ? new Date(t.due_at).getTime() : Infinity;
  const eligible = (t: Task) => {
    const d = new Date(timestamp(t));
    return !t.due_at || d.getTime() >= now.getTime() ||
      (d.getTime() === dayFromNow(0,now).getTime());
  };
  return theirs.filter(eligible).filter(t => !mine.some(other =>
    !!t.due_at && !!other.due_at && timestamp(other) === timestamp(t) &&
    timestamp(t) !== dayFromNow(0,new Date(timestamp(t))).getTime()
  )).map(task => {
    const after = 100 * (a + weight(task)) / total;
    return { task, before, after, gain: Math.abs(target-before) - Math.abs(target-after) };
  }).filter(x => low || x.gain > 0.001)
    .sort((x,y) => y.gain - x.gain || timestamp(x.task) - timestamp(y.task))
    .slice(0,2);
}
