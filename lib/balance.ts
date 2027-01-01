import type { Household, Task } from './types';

/** Charge en cours d'une personne : somme des poids de ses tâches à faire. */
export const openLoad = (tasks: Task[], memberId: string) =>
  tasks.filter((t) => t.owner_member_id === memberId).reduce((n, t) => n + (t.size ?? 2), 0);

/** Part visée pour `memberId` (50 si le foyer n'a rien choisi). */
export function targetFor(household: Household | null, memberId: string | undefined): number {
  const v = memberId ? household?.target?.[memberId] : undefined;
  return typeof v === 'number' && v >= 20 && v <= 80 ? v : 50;
}

/**
 * Ramène une part réelle à l'échelle « 50 = on est à l'objectif » :
 * avec un objectif de 40 %, porter 40 % donne 50 (équilibre), porter 60 % donne 70.
 */
export const againstTarget = (pct: number, target: number) => Math.max(0, Math.min(100, pct - target + 50));
