import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '@/lib/supabase';
import { Button, Card, Header, P, Screen, SectionTitle } from '@/components/ui';
import { theme } from '@/lib/theme';

// Tableau de bord du pilote : est-ce que les couples reviennent chaque semaine ?
// Visible uniquement par les comptes autorisés côté serveur (admin_stats refuse les autres).

type Week = { wk: string; households_active: number; couples_active: number; tasks_done: number; relays: number; thanks: number };
type Household = { name: string; members: number; created_at: string; last_action: string | null; active_this_week: number; agendas: number };
type Feedback = { message: string; created_at: string; name: string | null; household: string };
type Stats = {
  totals: { households: number; couples: number; members: number; push: number };
  weeks: Week[];
  households: Household[];
  feedback: Feedback[];
};

const day = (iso: string) => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });

export default function Pilotage() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    setBusy(true);
    const { data, error } = await supabase.rpc('admin_stats');
    setBusy(false);
    if (error) return setError(error.message);
    setError(null);
    setStats(data as Stats);
  }, []);

  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh]),
  );

  const now = stats?.weeks[0];

  return (
    <Screen style={{ paddingHorizontal: 0 }}>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 60, gap: 16 }} showsVerticalScrollIndicator={false}>
        <Header
          eyebrow="Réservé à toi"
          title="Pilotage"
          right={
            <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/foyer'))} hitSlop={10}>
              <Ionicons name="close" size={26} color={theme.ink} />
            </Pressable>
          }
        />

        {error && <P muted>Impossible d'afficher le pilotage : {error}</P>}
        {!stats && !error && <ActivityIndicator color={theme.primary} />}

        {stats && now && (
          <>
            <Card tint>
              <Text style={styles.big}>
                {now.couples_active} / {stats.totals.couples}
              </Text>
              <Text style={styles.bigLabel}>couples actifs à deux cette semaine</Text>
              <P muted>
                Objectif du test : au moins 4 couples sur 10 encore actifs à deux en semaine 4. « Actif » = la personne a coché une tâche, pris un relais, dit merci ou donné son avis.
              </P>
            </Card>

            <View style={styles.tiles}>
              <Tile value={stats.totals.households} label="foyers" />
              <Tile value={stats.totals.couples} label="à deux" />
              <Tile value={now.households_active} label="actifs cette sem." />
              <Tile value={stats.totals.push} label="avec rappels" />
            </View>

            <SectionTitle>Semaine par semaine</SectionTitle>
            <Card>
              <View style={styles.tr}>
                <Text style={[styles.th, { flex: 1.4, textAlign: 'left' }]}>Semaine du</Text>
                <Text style={styles.th}>Foyers</Text>
                <Text style={styles.th}>À deux</Text>
                <Text style={styles.th}>Faites</Text>
                <Text style={styles.th}>Relais</Text>
                <Text style={styles.th}>Mercis</Text>
              </View>
              {stats.weeks.map((w) => (
                <View key={w.wk} style={[styles.tr, styles.trLine]}>
                  <Text style={[styles.td, { flex: 1.4, textAlign: 'left', color: theme.inkSoft }]}>{day(w.wk)}</Text>
                  <Text style={styles.td}>{w.households_active}</Text>
                  <Text style={[styles.td, w.couples_active > 0 && { color: theme.mint }]}>{w.couples_active}</Text>
                  <Text style={styles.td}>{w.tasks_done}</Text>
                  <Text style={styles.td}>{w.relays}</Text>
                  <Text style={styles.td}>{w.thanks}</Text>
                </View>
              ))}
            </Card>

            <SectionTitle>Foyers</SectionTitle>
            <Card>
              {stats.households.map((h, i) => (
                <View key={h.name + h.created_at} style={[styles.hh, i > 0 && styles.trLine]}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.hhName}>{h.name}</Text>
                    <Text style={styles.hhSub}>
                      {h.members} membre{h.members > 1 ? 's' : ''} · créé le {day(h.created_at)}
                      {h.agendas > 0 ? ' · agenda connecté' : ''}
                    </Text>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={[styles.hhName, { color: h.active_this_week >= 2 ? theme.mint : h.active_this_week === 1 ? theme.peach : theme.muted }]}>
                      {h.active_this_week} actif{h.active_this_week > 1 ? 's' : ''}
                    </Text>
                    <Text style={styles.hhSub}>{h.last_action ? `dernière action le ${day(h.last_action)}` : 'aucune action'}</Text>
                  </View>
                </View>
              ))}
            </Card>

            <SectionTitle>Avis reçus</SectionTitle>
            {stats.feedback.length === 0 ? (
              <P muted>Aucun avis pour l'instant. Les testeurs peuvent en laisser depuis Foyer → Donner mon avis.</P>
            ) : (
              stats.feedback.map((f, i) => (
                <Card key={i}>
                  <Text style={styles.fb}>{f.message}</Text>
                  <Text style={styles.hhSub}>
                    {f.name ?? 'Quelqu’un'} · {f.household} · {day(f.created_at)}
                  </Text>
                </Card>
              ))
            )}

            <Button title="Actualiser" onPress={refresh} loading={busy} variant="ghost" />
          </>
        )}
      </ScrollView>
    </Screen>
  );
}

function Tile({ value, label }: { value: number; label: string }) {
  return (
    <View style={styles.tile}>
      <Text style={styles.tileValue}>{value}</Text>
      <Text style={styles.tileLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  big: { fontFamily: theme.display, fontSize: 44, color: theme.ink },
  bigLabel: { fontFamily: theme.bodyMedium, fontSize: 15, color: theme.inkSoft },
  tiles: { flexDirection: 'row', gap: 10 },
  tile: { flex: 1, backgroundColor: theme.card, borderRadius: 16, paddingVertical: 14, alignItems: 'center' },
  tileValue: { fontFamily: theme.display, fontSize: 24, color: theme.ink },
  tileLabel: { fontFamily: theme.body, fontSize: 11, color: theme.muted, textAlign: 'center' },
  tr: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8 },
  trLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.line },
  th: { flex: 1, fontFamily: theme.body, fontSize: 11, color: theme.muted, textAlign: 'right' },
  td: { flex: 1, fontFamily: theme.bodyMedium, fontSize: 14, color: theme.ink, textAlign: 'right', fontVariant: ['tabular-nums'] },
  hh: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  hhName: { fontFamily: theme.bodyMedium, fontSize: 15, color: theme.ink },
  hhSub: { fontFamily: theme.body, fontSize: 12, color: theme.muted },
  fb: { fontFamily: theme.body, fontSize: 15, lineHeight: 21, color: theme.ink },
});
