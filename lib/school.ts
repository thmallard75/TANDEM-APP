import type { Child } from './types';

// Vacances scolaires 2026-2027 (métropole, zones A, B, C) et garde alternée.
// `from` = premier jour sans classe (le samedi), `to` = jour de la reprise (exclu).
// À mettre à jour chaque année avec le calendrier officiel.

type Zone = 'A' | 'B' | 'C';
type Holiday = { name: string; from: string; to: string; zones: Zone[] };

const ALL: Zone[] = ['A', 'B', 'C'];
const HOLIDAYS: Holiday[] = [
  { name: 'Vacances de Noël', from: '2026-12-19', to: '2027-01-04', zones: ALL },
  { name: 'Vacances d’hiver', from: '2027-02-13', to: '2027-03-01', zones: ['A'] },
  { name: 'Vacances d’hiver', from: '2027-02-20', to: '2027-03-08', zones: ['B'] },
  { name: 'Vacances d’hiver', from: '2027-02-06', to: '2027-02-22', zones: ['C'] },
  { name: 'Vacances de printemps', from: '2027-04-10', to: '2027-04-26', zones: ['A'] },
  { name: 'Vacances de printemps', from: '2027-04-17', to: '2027-05-03', zones: ['B'] },
  { name: 'Vacances de printemps', from: '2027-04-03', to: '2027-04-19', zones: ['C'] },
  { name: 'Pont de l’Ascension', from: '2027-05-06', to: '2027-05-10', zones: ALL },
  { name: 'Vacances d’été', from: '2027-07-03', to: '2027-09-01', zones: ALL },
];

const key = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Nom des vacances ce jour-là dans la zone donnée, ou null. */
export function holidayOn(day: Date, zone: Zone | null | undefined): string | null {
  if (!zone) return null;
  const k = key(day);
  return HOLIDAYS.find((h) => h.zones.includes(zone) && k >= h.from && k < h.to)?.name ?? null;
}

/** Numéro de semaine ISO (lundi = début de semaine). */
export function isoWeek(day: Date): number {
  const d = new Date(Date.UTC(day.getFullYear(), day.getMonth(), day.getDate()));
  const dow = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dow);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}

/** En garde alternée, l'enfant est-il à la maison cette semaine-là ? */
export function childPresent(child: Child, day: Date): boolean {
  if (!child.custody || child.custody === 'always') return true;
  const even = isoWeek(day) % 2 === 0;
  return child.custody === 'even' ? even : !even;
}

/** Lundi de la semaine de `day`, à minuit. */
export function mondayOf(day: Date): Date {
  const d = new Date(day);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d;
}

export const dayKey = key;
