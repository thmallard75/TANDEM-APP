import { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { alert } from '@/lib/alert';
import { enablePush, pushState, type PushState } from '@/lib/push';
import { Button, Card } from '@/components/ui';
import { theme } from '@/lib/theme';

const KEY = 'tandem_push_prompt_hidden';

/** Bandeau de l'écran Semaine : propose d'activer les rappels, ou explique comment installer l'app sur iPhone. */
export function PushPrompt() {
  const [state, setState] = useState<PushState>('unsupported');
  const [hidden, setHidden] = useState(true);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    setState(pushState());
    try {
      setHidden(window.localStorage.getItem(KEY) === '1');
    } catch {
      setHidden(false);
    }
  }, []);

  function hide() {
    setHidden(true);
    try {
      window.localStorage.setItem(KEY, '1');
    } catch {}
  }

  async function turnOn() {
    setBusy(true);
    try {
      const next = await enablePush();
      setState(next);
      if (next === 'denied') alert('Notifications refusées', 'Tu peux les réautoriser dans les réglages de ton téléphone, rubrique Tandem.');
    } catch (e: any) {
      alert('Oups', e.message ?? 'Activation impossible pour le moment.');
    } finally {
      setBusy(false);
    }
  }

  if (hidden || (state !== 'default' && state !== 'needs-install')) return null;

  return (
    <Card style={styles.card}>
      <View style={styles.row}>
        <Text style={{ fontSize: 24 }}>🔔</Text>
        <Text style={styles.title}>{state === 'default' ? 'Laisse Tandem te prévenir' : 'Installe Tandem pour recevoir les rappels'}</Text>
        <Pressable onPress={hide} hitSlop={10}>
          <Ionicons name="close" size={22} color={theme.muted} />
        </Pressable>
      </View>
      {state === 'default' ? (
        <>
          <Text style={styles.text}>Trois rappels, pas plus : le matin ce qui tombe aujourd'hui, un merci ou un conseil reçu, et la météo du foyer le dimanche.</Text>
          <Button title="Activer les rappels" onPress={turnOn} loading={busy} />
        </>
      ) : (
        <Text style={styles.text}>
          Dans Safari : touche le bouton Partager, puis « Sur l'écran d'accueil ». Ouvre ensuite Tandem depuis sa nouvelle icône : l'app te proposera d'activer les rappels.
        </Text>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { borderColor: 'rgba(255,143,163,0.35)' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  title: { flex: 1, fontFamily: theme.display, fontSize: 18, color: theme.ink },
  text: { fontFamily: theme.body, fontSize: 14, color: theme.inkSoft, lineHeight: 21 },
});
