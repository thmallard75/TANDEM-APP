import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { supabase } from '@/lib/supabase';
import { partnerOf, useStore } from '@/lib/store';
import { alert } from '@/lib/alert';
import { dayFromNow, nextWeekday, parseFrenchDate } from '@/lib/dates';
import { Button, Input } from '@/components/ui';
import { theme } from '@/lib/theme';

// Ajouter une tâche à venir : un titre, une date en un tap, et qui la porte.

type Who = 'me' | 'partner' | 'undecided';

export function AddTodoSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { me, members, load, celebrate } = useStore();
  const partner = partnerOf(me, members);
  const [title, setTitle] = useState('');
  const [when, setWhen] = useState<string | null>(null);
  const [custom, setCustom] = useState('');
  const [who, setWho] = useState<Who>('me');
  const [busy, setBusy] = useState(false);

  const dates: { label: string; date: Date }[] = [
    { label: "Aujourd'hui", date: dayFromNow(0) },
    { label: 'Demain', date: dayFromNow(1) },
    { label: 'Samedi', date: nextWeekday(6) },
    { label: 'Lundi prochain', date: nextWeekday(1) },
  ];

  function close() {
    setTitle('');
    setWhen(null);
    setCustom('');
    setWho('me');
    onClose();
  }

  async function save() {
    if (title.trim().length < 2) return;
    let due: Date | null = dates.find((d) => d.label === when)?.date ?? null;
    if (custom.trim()) {
      due = parseFrenchDate(custom.trim());
      if (!due) return alert('Date non comprise', 'Écris-la comme 17/11 ou 17/11 14:30, ou choisis un des boutons.');
    }
    setBusy(true);
    const { error } = await supabase.rpc('add_todo', {
      p_title: title.trim(),
      p_due: due ? due.toISOString() : null,
      p_owner: who === 'partner' ? partner?.id ?? null : null,
      p_undecided: who === 'undecided',
    });
    setBusy(false);
    if (error) return alert('Oups', error.message);
    close();
    celebrate(who === 'me' ? 'C’est noté, tu n’as plus à y penser ✍️' : 'C’est noté ✍️');
    await load();
  }

  const whoChoices: { key: Who; label: string }[] = [
    { key: 'me', label: 'Moi' },
    ...(partner ? [{ key: 'partner' as Who, label: partner.display_name }] : []),
    { key: 'undecided', label: 'À décider' },
  ];

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={close}>
      <Pressable style={styles.backdrop} onPress={close} />
      <View style={styles.sheet}>
        <View style={styles.handle} />
        <Text style={styles.title}>Qu'est-ce qu'il faut prévoir ?</Text>
        <Input
          placeholder="Acheter un cadeau pour l'anniversaire de Lucas"
          value={title}
          onChangeText={setTitle}
          autoFocus
          maxLength={200}
        />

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
          {whoChoices.map((c) => {
            const on = who === c.key;
            return (
              <Pressable key={c.key} onPress={() => setWho(c.key)} style={[styles.chip, on && styles.chipOn]}>
                <Text style={[styles.chipText, on && { color: theme.ink }]}>{c.label}</Text>
              </Pressable>
            );
          })}
        </View>

        <Button title="Ajouter" onPress={save} loading={busy} />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(8,12,26,0.65)' },
  sheet: { backgroundColor: theme.card, borderTopWidth: 1, borderColor: theme.hairline, width: '100%', maxWidth: 480, alignSelf: 'center', padding: 20, paddingBottom: 32, gap: 12, borderTopLeftRadius: 28, borderTopRightRadius: 28 },
  handle: { width: 40, height: 5, borderRadius: 3, backgroundColor: theme.line, alignSelf: 'center', marginBottom: 4 },
  title: { fontFamily: theme.display, fontSize: 22, color: theme.ink },
  label: { fontFamily: theme.bodyMedium, fontSize: 14, color: theme.inkSoft },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingVertical: 8, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1.5, borderColor: theme.line },
  chipOn: { borderColor: theme.mint, backgroundColor: theme.primarySoft },
  chipText: { fontFamily: theme.bodyMedium, fontSize: 14, color: theme.muted },
});
