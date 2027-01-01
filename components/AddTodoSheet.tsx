import { useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '@/lib/supabase';
import { partnerOf, useStore } from '@/lib/store';
import { alert } from '@/lib/alert';
import { dayFromNow, nextWeekday, parseFrenchDate } from '@/lib/dates';
import { canDictate, parsePhoto, parseText, proposalDue, startDictation, type Proposal } from '@/lib/parse';
import { Button, Input } from '@/components/ui';
import { theme } from '@/lib/theme';
import { REPEATS, type Repeat } from '@/lib/types';

// Ajouter ce qu'il faut prévoir. Deux façons :
// - « Une tâche » : un titre, une date en un tap, qui s'en occupe, et si elle revient.
// - « Plusieurs d'un coup » : une phrase dictée ou la photo d'un document ; l'assistant propose, on valide.

type Who = 'me' | 'partner' | 'undecided';

export function AddTodoSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { me, members, load, celebrate } = useStore();
  const partner = partnerOf(me, members);
  const [mode, setMode] = useState<'one' | 'many'>('one');
  const [title, setTitle] = useState('');
  const [when, setWhen] = useState<string | null>(null);
  const [custom, setCustom] = useState('');
  const [who, setWho] = useState<Who>('me');
  const [repeat, setRepeat] = useState<Repeat | null>(null);
  const [busy, setBusy] = useState(false);
  const [free, setFree] = useState('');
  const [proposals, setProposals] = useState<Proposal[] | null>(null);
  const [listening, setListening] = useState(false);
  const stopRef = useRef<(() => void) | null>(null);

  const dates: { label: string; date: Date }[] = [
    { label: "Aujourd'hui", date: dayFromNow(0) },
    { label: 'Demain', date: dayFromNow(1) },
    { label: 'Samedi', date: nextWeekday(6) },
    { label: 'Lundi prochain', date: nextWeekday(1) },
  ];

  function close() {
    stopRef.current?.();
    setTitle('');
    setWhen(null);
    setCustom('');
    setWho('me');
    setRepeat(null);
    setFree('');
    setProposals(null);
    setMode('one');
    onClose();
  }

  async function saveOne() {
    if (title.trim().length < 2) return;
    let due: Date | null = dates.find((d) => d.label === when)?.date ?? null;
    if (custom.trim()) {
      due = parseFrenchDate(custom.trim());
      if (!due) return alert('Date non comprise', 'Écris-la comme 17/11 ou 17/11 14:30, ou choisis un des boutons.');
    }
    if (repeat && !due) return alert('Il manque une date', 'Pour une tâche qui revient, choisis le premier jour.');
    setBusy(true);
    const { error } = await supabase.rpc('add_todo', {
      p_title: title.trim(),
      p_due: due ? due.toISOString() : null,
      p_owner: who === 'partner' ? partner?.id ?? null : null,
      p_undecided: who === 'undecided',
      p_repeat: repeat,
    });
    setBusy(false);
    if (error) return alert('Oups', error.message);
    close();
    celebrate(who === 'me' ? 'C’est noté, tu n’as plus à y penser ✍️' : 'C’est noté ✍️');
    await load();
  }

  function dictate() {
    if (listening) return stopRef.current?.();
    const stop = startDictation(
      (said) => setFree((prev) => (prev ? `${prev} ${said}` : said)),
      () => setListening(false),
    );
    if (!stop) return alert('Dictée indisponible', 'Ce navigateur ne la propose pas. Utilise le micro du clavier.');
    stopRef.current = stop;
    setListening(true);
  }

  async function understand() {
    if (free.trim().length < 3) return;
    setBusy(true);
    try {
      const found = await parseText(free.trim());
      if (found.length === 0) alert('Rien trouvé', 'Je n’ai pas repéré de tâche dans cette phrase. Reformule, ou ajoute-la à la main.');
      else setProposals(found);
    } catch (e: any) {
      alert('Oups', e.message ?? 'Réessaie dans un instant.');
    } finally {
      setBusy(false);
    }
  }

  async function photo() {
    setBusy(true);
    try {
      const found = await parsePhoto();
      if (found === null) return;
      if (found.length === 0) alert('Rien trouvé', 'Je n’ai pas repéré de tâche sur cette photo. Essaie avec une photo plus nette.');
      else setProposals(found);
    } catch (e: any) {
      alert('Oups', e.message ?? 'Lecture de la photo impossible.');
    } finally {
      setBusy(false);
    }
  }

  async function saveAll() {
    if (!proposals?.length) return;
    setBusy(true);
    let ok = 0;
    for (const p of proposals) {
      const due = proposalDue(p);
      const { error } = await supabase.rpc('add_todo', {
        p_title: p.title,
        p_due: due ? due.toISOString() : null,
        p_owner: p.who === 'partner' ? partner?.id ?? null : null,
        p_undecided: p.who === 'undecided' || (p.who === 'partner' && !partner),
        p_repeat: due ? p.repeat : null,
      });
      if (!error) ok += 1;
    }
    setBusy(false);
    close();
    if (ok > 0) celebrate(`${ok} tâche${ok > 1 ? 's' : ''} ajoutée${ok > 1 ? 's' : ''} ✍️`);
    else alert('Oups', 'Aucune tâche n’a pu être ajoutée.');
    await load();
  }

  const whoLabel = (w: Who) => (w === 'me' ? 'Moi' : w === 'partner' ? partner?.display_name ?? 'Partenaire' : 'À décider');
  const nextWho = (w: Who): Who => (w === 'me' ? (partner ? 'partner' : 'undecided') : w === 'partner' ? 'undecided' : 'me');
  const whoChoices: Who[] = partner ? ['me', 'partner', 'undecided'] : ['me', 'undecided'];

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={close}>
      <Pressable style={styles.backdrop} onPress={close} />
      <View style={styles.sheet}>
        <View style={styles.handle} />
        <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 12 }}>
          <Text style={styles.title}>Qu'est-ce qu'il faut prévoir ?</Text>

          {!proposals && (
            <View style={styles.tabs}>
              {(['one', 'many'] as const).map((m) => (
                <Pressable key={m} onPress={() => setMode(m)} style={[styles.tab, mode === m && styles.tabOn]}>
                  <Text style={[styles.tabText, mode === m && { color: theme.ink }]}>{m === 'one' ? 'Une tâche' : 'Plusieurs d’un coup'}</Text>
                </Pressable>
              ))}
            </View>
          )}

          {proposals ? (
            <>
              <Text style={styles.label}>Voici ce que j'ai compris. Retire ce qui ne va pas, puis valide.</Text>
              {proposals.map((p, i) => {
                const due = proposalDue(p);
                return (
                  <View key={i} style={styles.prop}>
                    <View style={{ flex: 1, gap: 4 }}>
                      <Text style={styles.propTitle}>{p.title}</Text>
                      <Text style={styles.propMeta}>
                        {due
                          ? due.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }) + (p.time ? ` à ${p.time}` : '')
                          : 'Sans date'}
                        {p.repeat && due ? ` · ${REPEATS.find((r) => r.value === p.repeat)?.label.toLowerCase()}` : ''}
                      </Text>
                      <Pressable onPress={() => setProposals(proposals.map((x, j) => (j === i ? { ...x, who: nextWho(x.who) } : x)))} style={styles.whoTag}>
                        <Text style={styles.whoTagText}>{whoLabel(p.who)} · changer</Text>
                      </Pressable>
                    </View>
                    <Pressable onPress={() => setProposals(proposals.filter((_, j) => j !== i))} hitSlop={10} accessibilityLabel="Retirer">
                      <Ionicons name="close-circle" size={24} color={theme.muted} />
                    </Pressable>
                  </View>
                );
              })}
              <Button title={`Ajouter ${proposals.length > 1 ? `les ${proposals.length} tâches` : 'cette tâche'}`} onPress={saveAll} loading={busy} />
              <Button title="Recommencer" onPress={() => setProposals(null)} variant="quiet" />
            </>
          ) : mode === 'one' ? (
            <>
              <Input placeholder="Acheter un cadeau pour l'anniversaire de Lucas" value={title} onChangeText={setTitle} maxLength={200} />

              <Text style={styles.label}>Pour quand ?</Text>
              <View style={styles.chips}>
                {dates.map((d) => {
                  const on = when === d.label && !custom.trim();
                  return (
                    <Pressable key={d.label} onPress={() => { setWhen(on ? null : d.label); setCustom(''); }} style={[styles.chip, on && styles.chipOn]}>
                      <Text style={[styles.chipText, on && { color: theme.ink }]}>{d.label}</Text>
                    </Pressable>
                  );
                })}
              </View>
              <Input placeholder="Autre date : 17/11 ou 17/11 14:30 (facultatif)" value={custom} onChangeText={setCustom} />

              <Text style={styles.label}>Qui s'en occupe ?</Text>
              <View style={styles.chips}>
                {whoChoices.map((c) => (
                  <Pressable key={c} onPress={() => setWho(c)} style={[styles.chip, who === c && styles.chipOn]}>
                    <Text style={[styles.chipText, who === c && { color: theme.ink }]}>{whoLabel(c)}</Text>
                  </Pressable>
                ))}
              </View>

              <Text style={styles.label}>Ça revient ?</Text>
              <View style={styles.chips}>
                {REPEATS.map((r) => (
                  <Pressable key={r.label} onPress={() => setRepeat(r.value)} style={[styles.chip, repeat === r.value && styles.chipOn]}>
                    <Text style={[styles.chipText, repeat === r.value && { color: theme.ink }]}>{r.label}</Text>
                  </Pressable>
                ))}
              </View>

              <Button title="Ajouter" onPress={saveOne} loading={busy} />
            </>
          ) : (
            <>
              <Text style={styles.label}>Dis tout d'un coup, comme tu le dirais à voix haute. Je sépare les tâches et je te les montre avant d'enregistrer.</Text>
              <Input
                placeholder="Demain je récupère Alix à 17h, jeudi j'ai le dentiste et samedi il faut un cadeau pour l'anniversaire de Lucas"
                value={free}
                onChangeText={setFree}
                multiline
                maxLength={2000}
                style={{ minHeight: 110, textAlignVertical: 'top' }}
              />
              {canDictate() && (
                <Button title={listening ? 'J’écoute… (toucher pour arrêter)' : '🎙️ Dicter'} onPress={dictate} variant="ghost" />
              )}
              <Button title="Comprendre ma phrase" onPress={understand} loading={busy} />
              <Button title="📷 Photo d'un mot, d'une invitation, d'un planning" onPress={photo} variant="ghost" />
              <Text style={styles.propMeta}>La phrase ou la photo est envoyée à l'assistant (OpenAI) pour être lue. Rien n'est enregistré avant ta validation.</Text>
            </>
          )}
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(8,12,26,0.65)' },
  sheet: { backgroundColor: theme.card, borderTopWidth: 1, borderColor: theme.hairline, width: '100%', maxWidth: 480, maxHeight: '88%', alignSelf: 'center', padding: 20, paddingBottom: 32, gap: 12, borderTopLeftRadius: 28, borderTopRightRadius: 28 },
  handle: { width: 40, height: 5, borderRadius: 3, backgroundColor: theme.line, alignSelf: 'center', marginBottom: 4 },
  title: { fontFamily: theme.display, fontSize: 22, color: theme.ink },
  label: { fontFamily: theme.bodyMedium, fontSize: 14, color: theme.inkSoft, lineHeight: 20 },
  tabs: { flexDirection: 'row', backgroundColor: theme.bg, borderRadius: 999, padding: 4 },
  tab: { flex: 1, paddingVertical: 9, borderRadius: 999, alignItems: 'center' },
  tabOn: { backgroundColor: theme.cardTint },
  tabText: { fontFamily: theme.bodyMedium, fontSize: 14, color: theme.muted },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingVertical: 8, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1.5, borderColor: theme.line },
  chipOn: { borderColor: theme.mint, backgroundColor: theme.primarySoft },
  chipText: { fontFamily: theme.bodyMedium, fontSize: 14, color: theme.muted },
  prop: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, padding: 12, borderRadius: 16, backgroundColor: theme.cardTint },
  propTitle: { fontFamily: theme.bodyMedium, fontSize: 15, color: theme.ink },
  propMeta: { fontFamily: theme.body, fontSize: 12, color: theme.muted, lineHeight: 17 },
  whoTag: { alignSelf: 'flex-start', paddingVertical: 4, paddingHorizontal: 10, borderRadius: 999, backgroundColor: theme.primarySoft },
  whoTagText: { fontFamily: theme.bodyMedium, fontSize: 12, color: theme.mint },
});
