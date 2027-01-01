import { useMemo, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { supabase } from '@/lib/supabase';
import { partnerOf, useStore } from '@/lib/store';
import { alert } from '@/lib/alert';
import { targetFor } from '@/lib/balance';
import { Button, Card } from '@/components/ui';
import { theme } from '@/lib/theme';
import type { Task } from '@/lib/types';

// La personne qui porte le moins voit d'elle-même ce qu'elle peut reprendre :
// l'autre n'a pas à demander, ni à « gérer l'app » en plus du reste.

const weight = (t: Task) => t.size ?? 2;
const load = (list: Task[]) => list.reduce((n, t) => n + weight(t), 0);

/** Lundi de la semaine en cours : la carte masquée revient la semaine suivante. */
function weekKey() {
  const d = new Date();
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return `tandem_relay_off_${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

function hiddenThisWeek() {
  if (Platform.OS !== 'web') return false;
  try {
    return window.localStorage.getItem(weekKey()) === '1';
  } catch {
    return false;
  }
}

function when(t: Task) {
  if (!t.due_at) return 'sans date';
  return new Date(t.due_at).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
}

export function RelayCard() {
  const { me, members, tasks, moods, household, load: reload, celebrate } = useStore();
  const partner = partnerOf(me, members);
  const [hidden, setHidden] = useState(hiddenThisWeek);
  const [busy, setBusy] = useState<string | null>(null);

  const state = useMemo(() => {
    if (!me || !partner) return null;
    const mine = tasks.filter((t) => t.owner_member_id === me.id);
    const theirs = tasks.filter((t) => t.owner_member_id === partner.id);
    const a = load(mine);
    const b = load(theirs);
    // Si l'autre s'est dit fatigué·e ou débordé·e aujourd'hui, on propose dès la première tâche.
    const mood = moods[partner.id];
    const low = mood === 'tired' || mood === 'overwhelmed';
    // Sinon on ne propose rien tant que l'écart avec l'objectif choisi est faible : pas de comptes d'apothicaire.
    const theirTarget = 100 - targetFor(household, me.id);
    if (theirs.length === 0) return null;
    if (!low && (theirs.length < 3 || b < a + 3 || (b / (a + b)) * 100 <= theirTarget + 10)) return null;
    // Les plus proches d'abord, en laissant de côté ce qui est déjà en retard.
    const now = Date.now();
    const picks = theirs
      .filter((t) => !t.due_at || new Date(t.due_at).getTime() >= now)
      .sort((x, y) => (x.due_at ? new Date(x.due_at).getTime() : Infinity) - (y.due_at ? new Date(y.due_at).getTime() : Infinity))
      .slice(0, 2);
    if (picks.length === 0) return null;
    return { mine: mine.length, theirs: theirs.length, picks, low, mood };
  }, [me?.id, partner?.id, tasks, moods, household?.target]);

  if (hidden || !state || !me || !partner) return null;

  async function take(task: Task) {
    setBusy(task.id);
    const { error } = await supabase.rpc('assign_task', { p_task_id: task.id, p_member_id: me!.id });
    setBusy(null);
    if (error) return alert('Oups', error.message);
    celebrate(`C’est à toi en entier 🤝 ${partner!.display_name} n’a plus à y penser`);
    await reload();
  }

  function hide() {
    try {
      if (Platform.OS === 'web') window.localStorage.setItem(weekKey(), '1');
    } catch {
      // tant pis : la carte reviendra à la prochaine ouverture
    }
    setHidden(true);
  }

  return (
    <Card tint>
      <View style={styles.head}>
        <Text style={styles.title}>🤝 À toi de jouer</Text>
        <Pressable onPress={hide} hitSlop={10} accessibilityLabel="Masquer cette semaine">
          <Ionicons name="close" size={22} color={theme.muted} />
        </Pressable>
      </View>
      <Text style={styles.text}>
        {state.low ? `${partner.display_name} se sent ${state.mood === 'overwhelmed' ? 'débordé·e' : 'fatigué·e'} aujourd'hui. ` : ''}
        {partner.display_name} porte {state.theirs} tâche{state.theirs > 1 ? 's' : ''} en ce moment, toi {state.mine}. Prends-en une en entier : y penser, décider, la faire. Sans qu'on te le demande.
      </Text>
      {state.picks.map((t) => (
        <View key={t.id} style={styles.pick}>
          <Pressable style={{ flex: 1 }} onPress={() => router.push(`/task/${t.id}`)}>
            <Text style={styles.pickTitle} numberOfLines={2}>{t.title}</Text>
            <Text style={styles.pickWhen}>{when(t)}</Text>
          </Pressable>
          <View style={{ minWidth: 118 }}>
            <Button title="Je la prends" onPress={() => take(t)} loading={busy === t.id} variant="accent" />
          </View>
        </View>
      ))}
    </Card>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontFamily: theme.display, fontSize: 18, color: theme.ink },
  text: { fontFamily: theme.body, fontSize: 14, lineHeight: 20, color: theme.inkSoft },
  pick: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.line },
  pickTitle: { fontFamily: theme.bodyMedium, fontSize: 15, color: theme.ink },
  pickWhen: { fontFamily: theme.body, fontSize: 13, color: theme.muted },
});
