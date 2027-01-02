import { useMemo, useState } from 'react';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { supabase } from '@/lib/supabase';
import { partnerOf, useStore, type HelpRequest } from '@/lib/store';
import { alert } from '@/lib/alert';
import { againstTarget, openLoad, targetFor } from '@/lib/balance';
import { Button, Card } from '@/components/ui';
import { theme } from '@/lib/theme';
import { MOODS, type Mood, type Task } from '@/lib/types';

const todayKey = () => new Date().toISOString().slice(0, 10);
const remember = (key: string) => {
  try {
    if (Platform.OS === 'web') window.localStorage.setItem(key, '1');
  } catch {}
};
const remembered = (key: string) => {
  try {
    return Platform.OS === 'web' && window.localStorage.getItem(key) === '1';
  } catch {
    return false;
  }
};
const byDue = (x: Task, y: Task) => (x.due_at ? new Date(x.due_at).getTime() : Infinity) - (y.due_at ? new Date(y.due_at).getTime() : Infinity);
const whenOf = (t: Task) => (t.due_at ? new Date(t.due_at).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }) : 'sans date');

/** En haut de l'accueil : où en est l'équilibre en ce moment, et le bouton « J'ai trop de choses en tête ». */
export function BalanceCard({ onHelp }: { onHelp: () => void }) {
  const { me, members, tasks, household, helps, load } = useStore();
  const partner = partnerOf(me, members);
  if (!me || !partner) return null;

  const a = openLoad(tasks, me.id);
  const b = openLoad(tasks, partner.id);
  const mineCount = tasks.filter((t) => t.owner_member_id === me.id).length;
  const myHelp = helps.find((h) => h.from_member_id === me.id);
  if (a + b === 0) return null;

  const pct = Math.round((a / (a + b)) * 100);
  const target = targetFor(household, me.id);
  const gap = againstTarget(pct, target) - 50;
  const line =
    Math.abs(gap) <= 8
      ? target === 50
        ? 'Vous pédalez au même rythme. Beau tandem.'
        : 'Vous êtes sur la répartition que vous avez choisie.'
      : gap > 0
        ? 'Tu portes plus que prévu en ce moment.'
        : `${partner.display_name} porte plus que prévu en ce moment. Regarde ce que tu peux reprendre.`;

  async function cancel() {
    await supabase.rpc('cancel_help');
    await load();
  }

  return (
    <Card>
      <Pressable onPress={() => router.push('/(tabs)/bilan')} style={{ gap: 10 }}>
        <View style={{ flexDirection: 'row', gap: 16, alignItems: 'center' }}>
          <View accessible accessibilityLabel={'Ta part ' + pct + ' %'} style={{ width: 90, height: 90, borderRadius: 45, backgroundColor: theme.accent, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
            {[0, 1].map(side => {
              const degrees = Math.min(180, Math.max(0, pct * 3.6 - 180 * side));
              return (
                <View key={side} style={{ position: 'absolute', top: 0, left: side ? 0 : 45, width: 45, height: 90, overflow: 'hidden' }}>
                  <View style={{ width: 90, height: 90, left: side ? 0 : -45, transform: [{ rotate: degrees + 'deg' }] }}>
                    <View style={{ width: 45, height: 90, marginLeft: side ? 45 : 0, backgroundColor: theme.mint }} />
                  </View>
                </View>
              );
            })}
            <View style={{ width: 70, height: 70, borderRadius: 35, backgroundColor: theme.card, justifyContent: 'center', alignItems: 'center' }}>
              <Text style={{ color: theme.ink, fontFamily: theme.bodyBold, fontSize: 18 }}>{pct} %</Text>
              <Text style={{ color: theme.muted, fontFamily: theme.bodyMedium, fontSize: 12 }}>Toi</Text>
            </View>
          </View>
          <View style={{ flex: 1, gap: 6 }}>
            <Text style={styles.title}>Votre équilibre</Text>
            <Text style={styles.legendText}><Text style={{ color: theme.mint }}>●</Text> Toi · {pct} %</Text>
            <Text style={styles.legendText}><Text style={{ color: theme.accent }}>●</Text> {partner.display_name} · {100 - pct} %</Text>
          </View>
        </View>
        <Text style={styles.text}>
          {line}
          {target !== 50 ? ` Objectif choisi : ${target} / ${100 - target}.` : ''}
        </Text>
      </Pressable>
      {myHelp ? (
        <View style={styles.asked}>
          <Text style={[styles.text, { flex: 1 }]}>❤️ Demande envoyée à {partner.display_name}.</Text>
          <Pressable onPress={cancel} hitSlop={8}>
            <Text style={styles.link}>Annuler</Text>
          </Pressable>
        </View>
      ) : (
        mineCount > 0 && <Button title="🧠 J'ai trop de choses en tête" onPress={onHelp} variant="ghost" />
      )}
    </Card>
  );
}

/** Je choisis ce que je voudrais qu'on me reprenne ; l'autre est prévenu·e. */
export function HelpSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { me, members, tasks, load, celebrate } = useStore();
  const partner = partnerOf(me, members);
  const mine = useMemo(() => tasks.filter((t) => t.owner_member_id === me?.id).sort(byDue).slice(0, 8), [tasks, me?.id]);
  const [picked, setPicked] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const chosen = picked ?? mine.slice(0, 2).map((t) => t.id);

  function close() {
    setPicked(null);
    onClose();
  }

  async function send() {
    if (chosen.length === 0) return;
    setBusy(true);
    const { error } = await supabase.rpc('ask_for_help', { p_task_ids: chosen });
    setBusy(false);
    if (error) return alert('Oups', error.message);
    close();
    celebrate(`${partner?.display_name ?? 'Ton partenaire'} est prévenu·e ❤️`);
    await load();
  }

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={close}>
      <Pressable style={styles.backdrop} onPress={close} />
      <View style={styles.sheet}>
        <View style={styles.handle} />
        <Text style={styles.sheetTitle}>Trop de choses en tête ?</Text>
        {!partner ? (
          <Text style={styles.text}>Invite d'abord ton ou ta partenaire : c'est à lui ou elle que Tandem proposera de prendre le relais.</Text>
        ) : mine.length === 0 ? (
          <Text style={styles.text}>Tu n'as aucune tâche à ton nom pour l'instant. Note d'abord ce qui t'encombre avec « À faire ».</Text>
        ) : (
          <>
            <Text style={styles.text}>
              Choisis ce que tu aimerais confier. {partner.display_name} reçoit la proposition et décide ce qu'il ou elle prend : rien ne change sans son accord.
            </Text>
            <ScrollView style={{ maxHeight: 300 }} showsVerticalScrollIndicator={false}>
              {mine.map((t) => {
                const on = chosen.includes(t.id);
                return (
                  <Pressable key={t.id} onPress={() => setPicked(on ? chosen.filter((x) => x !== t.id) : [...chosen, t.id])} style={styles.pickRow}>
                    <Ionicons name={on ? 'checkbox' : 'square-outline'} size={24} color={on ? theme.mint : theme.muted} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.pickTitle} numberOfLines={2}>{t.title}</Text>
                      <Text style={styles.pickWhen}>{whenOf(t)}</Text>
                    </View>
                  </Pressable>
                );
              })}
            </ScrollView>
            <Button title={`Demander un coup de main (${chosen.length})`} onPress={send} loading={busy} />
          </>
        )}
      </View>
    </Modal>
  );
}

/** Chez l'autre : « X aurait besoin d'un coup de main ». */
export function HelpCard({ help }: { help: HelpRequest }) {
  const { me, members, tasks, load, celebrate } = useStore();
  const from = members.find((m) => m.id === help.from_member_id);
  const offered = tasks.filter((t) => help.task_ids.includes(t.id) && t.owner_member_id === help.from_member_id);
  const [picked, setPicked] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  if (!me || !from || help.from_member_id === me.id || offered.length === 0) return null;
  const chosen = picked ?? offered.map((t) => t.id);

  async function take() {
    if (chosen.length === 0) return;
    setBusy(true);
    const { error } = await supabase.rpc('answer_help', { p_id: help.id, p_task_ids: chosen });
    setBusy(false);
    if (error) return alert('Oups', error.message);
    celebrate(`Relais pris 🤝 ${from!.display_name} est prévenu·e`);
    await load();
  }

  return (
    <Card tint>
      <Text style={styles.title}>❤️ {from.display_name} aurait besoin d'un coup de main</Text>
      <Text style={styles.text}>Tu pourrais prendre en charge :</Text>
      {offered.map((t) => {
        const on = chosen.includes(t.id);
        return (
          <Pressable key={t.id} onPress={() => setPicked(on ? chosen.filter((x) => x !== t.id) : [...chosen, t.id])} style={styles.pickRow}>
            <Ionicons name={on ? 'checkbox' : 'square-outline'} size={24} color={on ? theme.mint : theme.muted} />
            <View style={{ flex: 1 }}>
              <Text style={styles.pickTitle} numberOfLines={2}>{t.title}</Text>
              <Text style={styles.pickWhen}>{whenOf(t)}</Text>
            </View>
          </Pressable>
        );
      })}
      <Button
        title={chosen.length === offered.length ? (offered.length > 1 ? `Je prends les ${offered.length}` : 'Je la prends') : `Je prends ${chosen.length > 1 ? `ces ${chosen.length}` : 'celle-ci'}`}
        onPress={take}
        loading={busy}
        variant="accent"
      />
    </Card>
  );
}

/** Petite question facultative du jour. « Débordé·e » ouvre directement la demande de coup de main. */
export function MoodRow({ onOverwhelmed }: { onOverwhelmed: () => void }) {
  const { me, members, moods, load } = useStore();
  const partner = partnerOf(me, members);
  const key = `tandem_mood_off_${todayKey()}`;
  const [hidden, setHidden] = useState(() => remembered(key));
  if (!me || hidden || moods[me.id]) return null;

  async function pick(mood: Mood) {
    const { error } = await supabase.rpc('set_mood', { p_mood: mood });
    if (error) return alert('Oups', error.message);
    await load();
    if (mood === 'overwhelmed') onOverwhelmed();
  }

  return (
    <Card>
      <View style={styles.head}>
        <Text style={styles.title}>Comment te sens-tu aujourd'hui ?</Text>
        <Pressable onPress={() => { remember(key); setHidden(true); }} hitSlop={10} accessibilityLabel="Pas aujourd'hui">
          <Ionicons name="close" size={22} color={theme.muted} />
        </Pressable>
      </View>
      <View style={styles.moods}>
        {MOODS.map((m) => (
          <Pressable key={m.value} onPress={() => pick(m.value)} style={({ pressed }) => [styles.mood, pressed && { backgroundColor: theme.primarySoft }]}>
            <Text style={{ fontSize: 24 }}>{m.emoji}</Text>
            <Text style={styles.moodText}>{m.label}</Text>
          </Pressable>
        ))}
      </View>
      <Text style={styles.small}>Facultatif{partner ? ` · ${partner.display_name} le voit, pour adapter les relais` : ''}.</Text>
    </Card>
  );
}

const DOW = ['', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];

/** Pilote automatique : une tâche faite plusieurs semaines de suite peut revenir toute seule. */
export function HabitCard() {
  const { habits, load, celebrate } = useStore();
  const [skipped, setSkipped] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const habit = habits.find((h) => !skipped.includes(h.title) && !remembered(`tandem_habit_off_${h.title.toLowerCase()}`));
  if (!habit) return null;

  async function automate() {
    setBusy(true);
    const { error } = await supabase.rpc('make_recurring', { p_title: habit!.title, p_every: 'weekly' });
    setBusy(false);
    if (error) return alert('Oups', error.message);
    celebrate('Elle reviendra toute seule chaque semaine 🔄');
    await load();
  }

  function skip() {
    remember(`tandem_habit_off_${habit!.title.toLowerCase()}`);
    setSkipped([...skipped, habit!.title]);
  }

  return (
    <Card>
      <Text style={styles.title}>🔄 Une habitude repérée</Text>
      <Text style={styles.text}>
        « {habit.title} » a été fait {habit.times} fois ces dernières semaines, souvent le {DOW[habit.dow] ?? 'même jour'}. Tandem peut la remettre dans la liste chaque semaine, sans que personne ait à y penser.
      </Text>
      <Button title={`Oui, chaque ${DOW[habit.dow] ?? 'semaine'}`} onPress={automate} loading={busy} variant="ghost" />
      <Button title="Non merci" onPress={skip} variant="quiet" />
    </Card>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  title: { fontFamily: theme.display, fontSize: 18, color: theme.ink, flexShrink: 1 },
  text: { fontFamily: theme.body, fontSize: 14, lineHeight: 20, color: theme.inkSoft },
  small: { fontFamily: theme.body, fontSize: 12, color: theme.muted },
  link: { fontFamily: theme.bodyMedium, fontSize: 14, color: theme.mint },
  bar: { flexDirection: 'row', height: 12, borderRadius: 6, overflow: 'hidden', gap: 3 },
  barMe: { backgroundColor: theme.mint, borderRadius: 6 },
  barThem: { backgroundColor: theme.accent, borderRadius: 6 },
  legend: { flexDirection: 'row', justifyContent: 'space-between' },
  legendText: { fontFamily: theme.bodyMedium, fontSize: 14, color: theme.ink },
  asked: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  backdrop: { flex: 1, backgroundColor: 'rgba(8,12,26,0.65)' },
  sheet: { backgroundColor: theme.card, borderTopWidth: 1, borderColor: theme.hairline, width: '100%', maxWidth: 480, alignSelf: 'center', padding: 20, paddingBottom: 32, gap: 12, borderTopLeftRadius: 28, borderTopRightRadius: 28 },
  handle: { width: 40, height: 5, borderRadius: 3, backgroundColor: theme.line, alignSelf: 'center', marginBottom: 4 },
  sheetTitle: { fontFamily: theme.display, fontSize: 22, color: theme.ink },
  pickRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 9 },
  pickTitle: { fontFamily: theme.bodyMedium, fontSize: 15, color: theme.ink },
  pickWhen: { fontFamily: theme.body, fontSize: 13, color: theme.muted },
  moods: { flexDirection: 'row', gap: 8 },
  mood: { flex: 1, alignItems: 'center', gap: 4, paddingVertical: 10, borderRadius: 14, borderWidth: 1, borderColor: theme.line },
  moodText: { fontFamily: theme.body, fontSize: 11, color: theme.inkSoft, textAlign: 'center' },
});
