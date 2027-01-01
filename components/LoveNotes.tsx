import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { supabase } from '@/lib/supabase';
import { partnerOf, useStore, type LoveNote } from '@/lib/store';
import { alert } from '@/lib/alert';
import { Button, Input } from '@/components/ui';
import { GRADIENT, theme } from '@/lib/theme';

// Mots doux : un petit message pour l'autre, en un geste. Rien à voir avec les tâches.

const READY = [
  'Merci pour tout ce que tu fais ❤️',
  'Je pense à toi 💭',
  'Fière / fier de nous 💪',
  'Ce soir, on souffle tous les deux ? 🍷',
  'Tu gères, vraiment 🌟',
  'Je t’aime 💞',
];

/** Feuille d'envoi, ouverte en touchant le cœur entre les deux photos. */
export function LoveSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { me, members, celebrate } = useStore();
  const partner = partnerOf(me, members);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);

  function close() {
    setText('');
    onClose();
  }

  async function send(message: string) {
    if (!message.trim() || busy) return;
    setBusy(true);
    const { error } = await supabase.rpc('send_love', { p_message: message.trim() });
    setBusy(false);
    if (error) return alert('Oups', error.message);
    close();
    celebrate(`Mot doux envoyé à ${partner?.display_name ?? 'ton amour'} 💌`);
  }

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={close}>
      <Pressable style={styles.backdrop} onPress={close} />
      <View style={styles.sheet}>
        <View style={styles.handle} />
        <Text style={styles.title}>💌 Un mot doux pour {partner?.display_name ?? 'ton ou ta partenaire'}</Text>
        <Text style={styles.text}>Touche une phrase pour l'envoyer tout de suite, ou écris la tienne.</Text>
        <View style={styles.chips}>
          {READY.map((m) => (
            <Pressable key={m} onPress={() => send(m)} style={({ pressed }) => [styles.chip, pressed && { backgroundColor: theme.primarySoft }]}>
              <Text style={styles.chipText}>{m}</Text>
            </Pressable>
          ))}
        </View>
        <Input placeholder="Ton message…" value={text} onChangeText={setText} maxLength={280} multiline style={{ minHeight: 70, textAlignVertical: 'top' }} />
        <Button title="Envoyer" onPress={() => send(text)} loading={busy} />
      </View>
    </Modal>
  );
}

/** Chez la personne qui le reçoit : une bannière en haut de l'accueil. */
export function LoveBanner({ note }: { note: LoveNote }) {
  const { members, load } = useStore();
  const from = members.find((m) => m.id === note.from_member_id);

  async function seen() {
    await supabase.rpc('seen_love', { p_id: note.id });
    await load();
  }

  return (
    <LinearGradient colors={GRADIENT.love} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.banner}>
      <Text style={{ fontSize: 30 }}>💌</Text>
      <View style={{ flex: 1 }}>
        <Text style={styles.bannerFrom}>{from?.display_name ?? 'Ton amour'} t'a écrit</Text>
        <Text style={styles.bannerText}>{note.message}</Text>
      </View>
      <Pressable onPress={seen} hitSlop={10} accessibilityLabel="Fermer">
        <Ionicons name="close" size={22} color={theme.onGradient} />
      </Pressable>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(12,6,20,0.65)' },
  sheet: { backgroundColor: theme.card, borderTopWidth: 1, borderColor: theme.hairline, width: '100%', maxWidth: 480, alignSelf: 'center', padding: 20, paddingBottom: 32, gap: 12, borderTopLeftRadius: 28, borderTopRightRadius: 28 },
  handle: { width: 40, height: 5, borderRadius: 3, backgroundColor: theme.line, alignSelf: 'center', marginBottom: 4 },
  title: { fontFamily: theme.display, fontSize: 22, color: theme.ink },
  text: { fontFamily: theme.body, fontSize: 14, lineHeight: 20, color: theme.inkSoft },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingVertical: 10, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1.5, borderColor: theme.line },
  chipText: { fontFamily: theme.bodyMedium, fontSize: 14, color: theme.ink },
  banner: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderRadius: theme.radius },
  bannerFrom: { fontFamily: theme.bodyBold, fontSize: 13, color: theme.onGradient, opacity: 0.8 },
  bannerText: { fontFamily: theme.display, fontSize: 18, lineHeight: 24, color: theme.onGradient },
});
