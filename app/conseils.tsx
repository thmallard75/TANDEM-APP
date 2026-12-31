import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Card, Header, P, Screen } from '@/components/ui';
import { theme } from '@/lib/theme';

/** Repères pour parler de la charge à deux sans que ça tourne au reproche. */
const TIPS: { emoji: string; title: string; text: string; avoid?: string; prefer?: string }[] = [
  {
    emoji: '🕰️',
    title: 'Choisir le moment',
    text: 'Pas à chaud, pas devant les enfants, pas à 22h après une journée pleine. Dix minutes au calme valent mieux qu\u2019une heure sous tension.',
    prefer: '« On peut se prendre dix minutes ce week-end pour regarder la semaine ? »',
  },
  {
    emoji: '🔍',
    title: 'Partir d\u2019un fait, pas d\u2019un reproche',
    text: 'Un fait se discute, un reproche se défend. Les mots « toujours » et « jamais » ferment la conversation.',
    avoid: '« Tu ne t\u2019occupes jamais des rendez-vous. »',
    prefer: '« Ce mois-ci, j\u2019ai pris les quatre rendez-vous médicaux. »',
  },
  {
    emoji: '💬',
    title: 'Parler de soi',
    text: 'Dire ce que ça te fait et ce dont tu as besoin, plutôt que ce que l\u2019autre fait mal.',
    avoid: '« Tu me laisses tout gérer. »',
    prefer: '« Je suis fatigué·e d\u2019avoir tout ça en tête, j\u2019ai besoin d\u2019en lâcher une partie. »',
  },
  {
    emoji: '🎯',
    title: 'Demander une chose précise',
    text: '« Aide-moi plus » ne dit pas quoi faire. Une tâche nommée, confiée en entier (y penser, décider, faire), soulage vraiment.',
    prefer: '« Est-ce que tu peux prendre en charge les inscriptions au sport, du début à la fin ? »',
  },
  {
    emoji: '🤲',
    title: 'Lâcher la façon de faire',
    text: 'Quand une tâche change de mains, elle sera faite autrement. Repasser derrière ou corriger reprend la charge, et décourage l\u2019autre.',
  },
  {
    emoji: '🙏',
    title: 'Dire ce qui va bien',
    text: 'Remercier pour ce qui est fait rend la demande suivante plus facile à entendre. Le bouton Merci est là pour ça.',
  },
  {
    emoji: '📊',
    title: 'Le score ouvre la discussion, il ne la tranche pas',
    text: 'Tandem ne voit pas tout : ni le travail, ni la fatigue, ni ce qui n\u2019est pas noté. Un 70 / 30 est une question à se poser à deux, pas une preuve contre quelqu\u2019un.',
  },
];

export default function Conseils() {
  return (
    <Screen style={{ paddingHorizontal: 0 }}>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40, gap: 16 }} showsVerticalScrollIndicator={false}>
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/bilan'))} style={styles.close}>
          <Ionicons name="close" size={22} color={theme.ink} />
        </Pressable>
        <Header eyebrow="À deux" title="En parler sans tension" />
        <P muted>Quand l'un porte trop, le plus dur n'est pas de le voir, c'est de le dire. Quelques repères simples.</P>

        {TIPS.map((t) => (
          <Card key={t.title}>
            <View style={styles.row}>
              <Text style={{ fontSize: 26 }}>{t.emoji}</Text>
              <Text style={styles.title}>{t.title}</Text>
            </View>
            <Text style={styles.text}>{t.text}</Text>
            {t.avoid ? (
              <View style={[styles.quote, { borderLeftColor: theme.accent }]}>
                <Text style={styles.quoteLabel}>Plutôt que</Text>
                <Text style={styles.quoteText}>{t.avoid}</Text>
              </View>
            ) : null}
            {t.prefer ? (
              <View style={[styles.quote, { borderLeftColor: theme.mint }]}>
                <Text style={styles.quoteLabel}>Essaie</Text>
                <Text style={styles.quoteText}>{t.prefer}</Text>
              </View>
            ) : null}
          </Card>
        ))}

        <Card tint>
          <Text style={styles.title}>Si ça bloque malgré tout</Text>
          <Text style={styles.text}>
            Quand chaque discussion sur la répartition tourne au conflit, une app ne suffit pas. Un conseiller conjugal et familial ou un médiateur familial peut aider à en parler, souvent en quelques séances.
          </Text>
        </Card>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  close: { alignSelf: 'flex-end', width: 40, height: 40, borderRadius: 20, backgroundColor: theme.card, borderWidth: 1, borderColor: theme.hairline, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  title: { flex: 1, fontFamily: theme.display, fontSize: 19, color: theme.ink },
  text: { fontFamily: theme.body, fontSize: 15, color: theme.inkSoft, lineHeight: 23 },
  quote: { borderLeftWidth: 3, paddingLeft: 12, gap: 2 },
  quoteLabel: { fontFamily: theme.bodyMedium, fontSize: 12, color: theme.muted, textTransform: 'uppercase', letterSpacing: 0.5 },
  quoteText: { fontFamily: theme.bodyMedium, fontSize: 15, color: theme.ink, lineHeight: 22 },
});
