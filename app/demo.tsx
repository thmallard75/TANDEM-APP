import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Button, Card, Header, P, Screen } from '@/components/ui';
import { theme } from '@/lib/theme';

// Démonstration : la semaine d'un couple fictif, pour comprendre Tandem avant d'y mettre ses propres tâches.
// Rien ici n'est enregistré : ce sont des exemples.

const TODAY = [
  { emoji: '🎒', title: 'Récupérer Alix à 16h30', who: 'Sam', tone: 'me' },
  { emoji: '⚽', title: 'Préparer le sac de foot', who: 'À décider', tone: 'none' },
  { emoji: '🛒', title: 'Faire les courses', who: 'Camille', tone: 'them' },
] as const;

const STEPS = [
  { emoji: '✍️', title: 'Vous notez ce qu’il faut prévoir', text: 'Une phrase, la photo d’un mot de l’école, ou votre agenda relu automatiquement.' },
  { emoji: '⚖️', title: 'Tandem montre qui porte quoi', text: 'Y penser compte plus que faire : c’est ça, la charge mentale.' },
  { emoji: '🤝', title: 'L’autre prend le relais en un geste', text: 'Sans qu’on ait à le demander, et sans reproche.' },
];

export default function Demo() {
  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));
  return (
    <Screen style={{ paddingHorizontal: 0 }}>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40, gap: 16 }} showsVerticalScrollIndicator={false}>
        <Header
          eyebrow="Exemple · Sam et Camille"
          title="Une semaine à deux"
          right={
            <Pressable onPress={close} hitSlop={10}>
              <Ionicons name="close" size={26} color={theme.ink} />
            </Pressable>
          }
        />
        <P muted>Voici ce que voit Sam en ouvrant Tandem un mardi matin. Tout est fictif.</P>

        <Card>
          <Text style={styles.title}>Votre équilibre en ce moment</Text>
          <View style={styles.bar}>
            <View style={[styles.barMe, { flex: 42 }]} />
            <View style={[styles.barThem, { flex: 58 }]} />
          </View>
          <View style={styles.legend}>
            <Text style={styles.legendText}><Text style={{ color: theme.mint }}>●</Text> Sam 42 %</Text>
            <Text style={styles.legendText}>Camille 58 % <Text style={{ color: theme.accent }}>●</Text></Text>
          </View>
          <Text style={styles.text}>Camille porte plus que prévu en ce moment. Regarde ce que tu peux reprendre.</Text>
        </Card>

        <Card tint>
          <Text style={styles.title}>🤝 À toi de jouer</Text>
          <Text style={styles.text}>Camille porte 7 tâches en ce moment, toi 4. Prends-en une en entier : y penser, décider, la faire.</Text>
          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowTitle}>Prendre rdv chez le dentiste pour Alix</Text>
              <Text style={styles.rowSub}>jeudi</Text>
            </View>
            <View style={styles.fake}><Text style={styles.fakeText}>Je la prends</Text></View>
          </View>
        </Card>

        <Text style={styles.day}>Aujourd'hui · 3 tâches</Text>
        {TODAY.map((t) => (
          <Card key={t.title} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Text style={{ fontSize: 24 }}>{t.emoji}</Text>
            <Text style={[styles.rowTitle, { flex: 1 }]}>{t.title}</Text>
            <Text style={[styles.rowSub, { color: t.tone === 'me' ? theme.mint : t.tone === 'them' ? theme.accent : theme.muted }]}>{t.who}</Text>
          </Card>
        ))}

        <Card>
          <Text style={styles.title}>❤️ Camille aurait besoin d'un coup de main</Text>
          <Text style={styles.text}>Elle a touché « J'ai trop de choses en tête ». Tu pourrais prendre les courses et les devoirs.</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={styles.fake}><Text style={styles.fakeText}>Je prends les deux</Text></View>
          </View>
        </Card>

        <Text style={styles.day}>Comment ça marche</Text>
        {STEPS.map((s) => (
          <Card key={s.title} style={{ flexDirection: 'row', gap: 12 }}>
            <Text style={{ fontSize: 26 }}>{s.emoji}</Text>
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={styles.rowTitle}>{s.title}</Text>
              <Text style={styles.text}>{s.text}</Text>
            </View>
          </Card>
        ))}

        <Button title="C'est parti avec mes vraies tâches" onPress={close} />
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { fontFamily: theme.display, fontSize: 18, color: theme.ink },
  text: { fontFamily: theme.body, fontSize: 14, lineHeight: 20, color: theme.inkSoft },
  day: { fontFamily: theme.display, fontSize: 17, color: theme.ink, marginTop: 4 },
  bar: { flexDirection: 'row', height: 12, borderRadius: 6, overflow: 'hidden', gap: 3 },
  barMe: { backgroundColor: theme.mint, borderRadius: 6 },
  barThem: { backgroundColor: theme.accent, borderRadius: 6 },
  legend: { flexDirection: 'row', justifyContent: 'space-between' },
  legendText: { fontFamily: theme.bodyMedium, fontSize: 14, color: theme.ink },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  rowTitle: { fontFamily: theme.bodyMedium, fontSize: 15, color: theme.ink },
  rowSub: { fontFamily: theme.body, fontSize: 13, color: theme.muted },
  fake: { paddingVertical: 10, paddingHorizontal: 16, borderRadius: 999, backgroundColor: theme.accentSoft },
  fakeText: { fontFamily: theme.bodyBold, fontSize: 14, color: theme.accent },
});
