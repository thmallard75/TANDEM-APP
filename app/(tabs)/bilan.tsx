import { alert } from '@/lib/alert';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, RefreshControl, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { supabase } from '@/lib/supabase';
import { partnerOf, useStore } from '@/lib/store';
import { ScoreBar } from '@/components/ScoreBar';
import { Avatar, Button, Card, Empty, Header, P, Pill, Screen, SectionTitle } from '@/components/ui';
import { CATEGORY_STYLE, GRADIENT, theme } from '@/lib/theme';
import type { Category, WeeklyReport } from '@/lib/types';
import { shareInvite } from '@/lib/invite';
import { againstTarget, targetFor } from '@/lib/balance';

const CATEGORIES: Category[] = ['sante', 'ecole', 'logistique', 'maison', 'social', 'admin'];

type Recap = { total: number; mine: number; theirs: number; top: Category | null };

/** Part (en %) portée par `a` dans un bilan ; null s'il n'y a rien eu cette semaine-là. */
function share(report: WeeklyReport, a: string, b: string) {
  const x = report.scores.total[a] ?? 0;
  const y = report.scores.total[b] ?? 0;
  return x + y === 0 ? null : Math.round((x / (x + y)) * 100);
}

/** La météo du foyer : des mots plutôt qu'un verdict chiffré. */
function weather(pct: number | null) {
  if (pct === null) return { label: 'Semaine toute neuve', emoji: '🌱', text: 'Dès que vous gérez quelque chose, le tandem se met en route.' };
  const lean = Math.max(pct, 100 - pct);
  if (lean <= 55) return { label: 'Ça roule droit', emoji: '☀️', text: 'Vous pédalez au même rythme. Continuez comme ça.' };
  if (lean <= 60) return { label: 'Belle allure', emoji: '🌤️', text: 'L’équipe est à l’équilibre, à peu de chose près.' };
  if (lean <= 72) return { label: 'Le tandem penche un peu', emoji: '⛅', text: 'Une ou deux tâches à se repasser, et ça repart droit.' };
  return { label: 'Le tandem penche fort', emoji: '🌧️', text: 'L’un de vous porte beaucoup cette semaine. Voici de quoi rééquilibrer.' };
}

export default function Bilan() {
  const { household, members, me, load, celebrate } = useStore();
  const partner = partnerOf(me, members);
  const [reports, setReports] = useState<WeeklyReport[] | null>(null);
  const [recap, setRecap] = useState<Recap | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const refresh = useCallback(async () => {
    if (!household || !me || !partner) return;
    // Le score se recalcule à chaque ouverture : pas besoin d'attendre dimanche.
    await supabase.rpc('generate_my_weekly_report').then(() => {}, () => {});
    const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString();
    const [rep, done] = await Promise.all([
      supabase.from('weekly_reports').select('*').eq('household_id', household.id).order('week_start', { ascending: false }).limit(12),
      supabase.from('tasks').select('category, done_by_member_id').eq('household_id', household.id).eq('status', 'done').gte('done_at', monthStart),
    ]);
    setReports((rep.data as WeeklyReport[]) ?? []);
    const rows = done.data ?? [];
    const counts = new Map<Category, number>();
    for (const r of rows) counts.set(r.category, (counts.get(r.category) ?? 0) + 1);
    const top = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
    setRecap({
      total: rows.length,
      mine: rows.filter((r) => r.done_by_member_id === me.id).length,
      theirs: rows.filter((r) => r.done_by_member_id === partner.id).length,
      top,
    });
  }, [household?.id, me?.id, partner?.id]);

  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh]),
  );

  // Bouton « Actualiser » et geste tirer-pour-rafraîchir : recharge les tâches puis recalcule le bilan.
  async function manualRefresh() {
    setRefreshing(true);
    try {
      await load();
      await refresh();
    } finally {
      setRefreshing(false);
    }
  }

  async function chooseTarget(pct: number) {
    const { error } = await supabase.rpc('set_target', { p_my_pct: pct });
    if (error) return alert('Oups', error.message);
    await load();
  }

  async function accept(taskId: string) {
    const { error } = await supabase.rpc('accept_transfer', { p_task_id: taskId });
    if (error) return alert('Oups', error.message);
    celebrate('C’est à toi maintenant 🤝');
    await load();
    await refresh();
  }

  /** Envoie (ou copie) un message tout prêt pour ouvrir la discussion. */
  async function sendOpener(message: string) {
    if (Platform.OS === 'web') {
      await navigator.clipboard?.writeText(message);
      return alert('Message copié', 'Colle-le dans ta messagerie, ou garde-le comme point de départ pour en parler de vive voix.');
    }
    await Share.share({ message });
  }

  async function shareRecap() {
    if (!recap || !partner) return;
    const month = new Date().toLocaleDateString('fr-FR', { month: 'long' });
    const message =
      `Notre mois de ${month} sur Tandem 🚲\n` +
      `${recap.total} choses gérées à deux` +
      (recap.top ? `, surtout côté ${CATEGORY_STYLE[recap.top].label.toLowerCase()}` : '') +
      `.\nMoins de charge mentale, plus de temps ensemble : https://tandem-app-3big.vercel.app`;
    if (Platform.OS === 'web') {
      await navigator.clipboard?.writeText(message);
      return alert('Récap copié', 'Colle-le où tu veux.');
    }
    await Share.share({ message });
  }

  if (!partner) return <SoloBilan />;

  if (!reports) {
    return (
      <Screen>
        <Header eyebrow="Bilan" title="Météo du foyer" />
        <ActivityIndicator color={theme.mint} style={{ marginTop: 40 }} />
      </Screen>
    );
  }

  const report = reports[0];
  if (!report) {
    return (
      <Screen>
        <Header eyebrow="Bilan" title="Météo du foyer" />
        <Empty emoji="🌱" title="Rien à mesurer pour l'instant" text="Notez ce que vous gérez, chacun de votre côté : le bilan se construit tout seul." />
        <Button title="Actualiser" onPress={manualRefresh} loading={refreshing} variant="ghost" />
      </Screen>
    );
  }

  const pctMe = share(report, me!.id, partner.id);
  // L'équilibre se lit par rapport à la répartition que le couple a choisie (50/50 par défaut).
  const target = targetFor(household, me!.id);
  const pctAdj = pctMe === null ? null : againstTarget(pctMe, target);
  const w = weather(pctAdj);
  // Le côté le plus chargé descend : à gauche (moi) = rotation négative.
  const tilt = pctAdj === null ? 0 : Math.max(-14, Math.min(14, (50 - pctAdj) * 0.45));

  // Quand le tandem penche : une phrase toute prête, formulée sans reproche, selon le côté où l'on se trouve.
  const leaning = pctAdj !== null && Math.max(pctAdj, 100 - pctAdj) > 60;
  const iCarryMore = pctAdj !== null && pctAdj > 50;
  const heavyCat = CATEGORIES.map((c) => {
    const mine = report.scores.by_category?.[c]?.[me!.id] ?? 0;
    const theirs = report.scores.by_category?.[c]?.[partner.id] ?? 0;
    return { c, gap: iCarryMore ? mine - theirs : theirs - mine };
  }).sort((x, y) => y.gap - x.gap)[0];
  const catLabel = heavyCat && heavyCat.gap > 0 ? CATEGORY_STYLE[heavyCat.c].label.toLowerCase() : null;
  const firstTask = report.suggestions[0]?.title;
  const opener = iCarryMore
    ? `J'ai beaucoup de choses en tête cette semaine${catLabel ? `, surtout côté ${catLabel}` : ''}. ` +
      (firstTask ? `Est-ce que tu pourrais reprendre « ${firstTask} », du début à la fin ? ` : 'Est-ce qu\u2019on peut regarder ensemble ce que tu pourrais reprendre ? ') +
      'Ça me soulagerait vraiment.'
    : `J'ai vu que tu portes beaucoup cette semaine${catLabel ? `, surtout côté ${catLabel}` : ''}. ` +
      (firstTask ? `Je reprends « ${firstTask} ». ` : '') +
      'Dis-moi ce qui te soulagerait le plus, je m\u2019en occupe.';

  let streak = 0;
  for (const r of reports) {
    const p = share(r, me!.id, partner.id);
    if (p !== null && Math.max(p, 100 - p) <= 60) streak++;
    else break;
  }

  return (
    <Screen style={{ paddingHorizontal: 0 }}>
      <ScrollView
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40, gap: 16 }}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={manualRefresh} tintColor={theme.mint} colors={[theme.mint]} />}
      >
        <Header
          eyebrow={`Semaine du ${new Date(report.week_start).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}`}
          title="Météo du foyer"
          right={
            <Pressable onPress={manualRefresh} disabled={refreshing} style={styles.refresh} hitSlop={8}>
              {refreshing ? <ActivityIndicator color={theme.mint} size="small" /> : <Ionicons name="refresh" size={20} color={theme.mint} />}
            </Pressable>
          }
        />

        <LinearGradient colors={GRADIENT.brand} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.hero}>
          <Text style={styles.heroLabel}>
            {w.emoji}  {w.label}
          </Text>

          <View style={styles.beamZone}>
            <View style={[styles.beamWrap, { transform: [{ rotate: `${tilt}deg` }] }]}>
              <Avatar name={me!.display_name} uri={me!.avatar_url} size={46} tone="dark" />
              <View style={styles.beam} />
              <Avatar name={partner.display_name} uri={partner.avatar_url} size={46} tone="dark" />
            </View>
            <View style={styles.pivot} />
          </View>

          {pctMe !== null && (
            <Text style={styles.heroNum}>
              {pctMe}
              <Text style={styles.heroSep}> / </Text>
              {100 - pctMe}
            </Text>
          )}
          <Text style={styles.heroText}>{w.text}</Text>
        </LinearGradient>

        {leaning && (
          <Card>
            <Text style={styles.cardTitle}>💬 En parler sans tension</Text>
            <P muted style={{ fontSize: 14 }}>
              {iCarryMore
                ? 'Tu portes plus cette semaine. Une demande précise passe mieux qu\u2019un reproche. Par exemple :'
                : `${partner.display_name} porte plus cette semaine. Proposer avant qu\u2019on te le demande change tout. Par exemple :`}
            </P>
            <View style={styles.opener}>
              <Text style={styles.openerText}>{opener}</Text>
            </View>
            <Button title={Platform.OS === 'web' ? 'Copier ce message' : 'Envoyer ce message'} onPress={() => sendOpener(opener)} variant="ghost" />
            <Button title="Tous les conseils pour en parler" onPress={() => router.push('/conseils')} variant="quiet" />
          </Card>
        )}

        {streak >= 2 && (
          <Card tint style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            <Text style={{ fontSize: 30 }}>🔥</Text>
            <View style={{ flex: 1 }}>
              <Text style={styles.cardTitle}>{streak} semaines d'affilée à l'équilibre</Text>
              <Text style={styles.sub}>Un record d'équipe, pas une compétition.</Text>
            </View>
          </Card>
        )}

        <Card>
          {CATEGORIES.map((c) => (
            <ScoreBar
              key={c}
              emoji={CATEGORY_STYLE[c].emoji}
              label={CATEGORY_STYLE[c].label}
              left={report.scores.by_category?.[c]?.[me!.id] ?? 0}
              right={report.scores.by_category?.[c]?.[partner.id] ?? 0}
            />
          ))}
          <Text style={styles.legend}>
            <Text style={{ color: theme.mint }}>●</Text> {me!.display_name}   <Text style={{ color: theme.peach }}>●</Text> {partner.display_name}
          </Text>
        </Card>

        <Card>
          <Text style={styles.cardTitle}>🎯 Votre répartition visée</Text>
          <P muted style={{ fontSize: 14 }}>
            Le 50/50 n'est pas une obligation : temps de travail, trajets, fatigue… Choisissez ensemble ce qui est juste pour vous. La météo se lit par rapport à ce choix.
          </P>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {[30, 40, 50, 60, 70].map((v) => {
              const on = target === v;
              return (
                <Pressable
                  key={v}
                  onPress={() => chooseTarget(v)}
                  style={{ paddingVertical: 8, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1.5, borderColor: on ? theme.mint : theme.line, backgroundColor: on ? theme.primarySoft : 'transparent' }}
                >
                  <Text style={{ fontFamily: theme.bodyMedium, fontSize: 14, color: on ? theme.ink : theme.muted }}>
                    {v === 50 ? '50 / 50' : `Toi ${v} · ${partner.display_name} ${100 - v}`}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </Card>

        {report.suggestions.length > 0 && (
          <>
            <SectionTitle>Pour repartir droit</SectionTitle>
            {report.suggestions.map((s) => {
              const forMe = s.to_member_id === me!.id;
              const cat = CATEGORY_STYLE[s.category];
              return (
                <Card key={s.task_id}>
                  <Pill bg={cat.bg} fg={cat.fg}>{cat.emoji} {cat.label}</Pill>
                  <Text style={styles.cardTitle}>{s.title}</Text>
                  <P muted>{s.why}</P>
                  {forMe ? (
                    <Button title="Je reprends" onPress={() => accept(s.task_id)} variant="accent" />
                  ) : (
                    <Text style={styles.sub}>Proposée à {partner.display_name}</Text>
                  )}
                </Card>
              );
            })}
          </>
        )}

        {!leaning && <Button title="Comment parler de la charge à deux" onPress={() => router.push('/conseils')} variant="quiet" />}

        {recap && recap.total > 0 && (
          <>
            <SectionTitle>Votre mois de {new Date().toLocaleDateString('fr-FR', { month: 'long' })}</SectionTitle>
            <View style={styles.recap}>
              <LinearGradient colors={GRADIENT.me} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.recapStripe} />
              <Text style={styles.recapNum}>{recap.total}</Text>
              <Text style={styles.recapLabel}>choses gérées à deux</Text>
              <View style={styles.recapRow}>
                <View style={styles.recapCell}>
                  <Avatar name={me!.display_name} uri={me!.avatar_url} size={28} />
                  <Text style={styles.recapSmall}>{recap.mine}</Text>
                </View>
                <View style={styles.recapCell}>
                  <Avatar name={partner.display_name} uri={partner.avatar_url} size={28} tone="sand" />
                  <Text style={styles.recapSmall}>{recap.theirs}</Text>
                </View>
                {recap.top && (
                  <View style={styles.recapCell}>
                    <Text style={{ fontSize: 22 }}>{CATEGORY_STYLE[recap.top].emoji}</Text>
                    <Text style={styles.sub}>surtout {CATEGORY_STYLE[recap.top].label.toLowerCase()}</Text>
                  </View>
                )}
              </View>
              <Button title="Partager notre récap" onPress={shareRecap} variant="ghost" />
            </View>
          </>
        )}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  refresh: { width: 42, height: 42, borderRadius: 21, backgroundColor: theme.card, borderWidth: 1, borderColor: theme.hairline, alignItems: 'center', justifyContent: 'center' },
  hero: { borderRadius: 28, padding: 22, gap: 10, alignItems: 'center', ...theme.shadow },
  heroLabel: { fontFamily: theme.display, fontSize: 22, color: theme.onGradient },
  beamZone: { height: 96, width: '100%', alignItems: 'center', justifyContent: 'center' },
  beamWrap: { flexDirection: 'row', alignItems: 'center', width: 250 },
  beam: { flex: 1, height: 6, borderRadius: 3, backgroundColor: theme.onGradient, marginHorizontal: -4 },
  pivot: { width: 0, height: 0, borderLeftWidth: 11, borderRightWidth: 11, borderBottomWidth: 16, borderLeftColor: 'transparent', borderRightColor: 'transparent', borderBottomColor: theme.onGradient, marginTop: -8 },
  heroNum: { fontFamily: theme.display, fontSize: 34, color: theme.onGradient, letterSpacing: -1 },
  heroSep: { color: 'rgba(16,23,43,0.45)', fontSize: 24 },
  heroText: { fontFamily: theme.bodyMedium, fontSize: 15, color: 'rgba(16,23,43,0.88)', textAlign: 'center', lineHeight: 22 },
  legend: { fontFamily: theme.body, fontSize: 13, color: theme.muted, textAlign: 'center', marginTop: 4 },
  opener: { backgroundColor: theme.field, borderRadius: theme.radiusSm, borderWidth: 1, borderColor: theme.line, padding: 14 },
  openerText: { fontFamily: theme.bodyMedium, fontSize: 15, color: theme.ink, lineHeight: 23 },
  cardTitle: { fontFamily: theme.display, fontSize: 19, color: theme.ink },
  sub: { fontFamily: theme.body, fontSize: 13, color: theme.muted },
  recap: { backgroundColor: theme.card, borderRadius: 28, borderWidth: 1, borderColor: theme.hairline, padding: 22, paddingTop: 28, gap: 8, alignItems: 'center', overflow: 'hidden' },
  recapStripe: { position: 'absolute', top: 0, left: 0, right: 0, height: 6 },
  recapNum: { fontFamily: theme.display, fontSize: 64, color: theme.mint, lineHeight: 68, letterSpacing: -2 },
  recapLabel: { fontFamily: theme.bodyMedium, fontSize: 16, color: theme.inkSoft },
  recapRow: { flexDirection: 'row', gap: 22, alignItems: 'center', marginVertical: 10, flexWrap: 'wrap', justifyContent: 'center' },
  recapCell: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  recapSmall: { fontFamily: theme.display, fontSize: 20, color: theme.ink },
});

/** Tant qu'on est seul dans le foyer : ce que je porte, moi, en attendant de comparer à deux. */
function SoloBilan() {
  const { household, me, tasks, recent } = useStore();
  const mine = tasks.filter((t) => t.owner_member_id === me?.id);
  const undecided = tasks.filter((t) => !t.owner_member_id).length;
  const done = recent.filter((t) => (t.done_by_member_id ?? t.owner_member_id) === me?.id).length;
  const byCat = (Object.keys(CATEGORY_STYLE) as Category[])
    .map((c) => ({ c, n: mine.filter((t) => t.category === c).length }))
    .filter((x) => x.n > 0)
    .sort((x, y) => y.n - x.n);
  const max = Math.max(1, ...byCat.map((x) => x.n));

  return (
    <Screen style={{ paddingHorizontal: 0 }}>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40, gap: 16 }} showsVerticalScrollIndicator={false}>
        <Header eyebrow="Bilan" title="Ce que tu portes" />
        <Card tint>
          <Text style={{ fontFamily: theme.display, fontSize: 40, color: theme.ink }}>{mine.length}</Text>
          <Text style={{ fontFamily: theme.bodyMedium, fontSize: 15, color: theme.inkSoft }}>
            tâche{mine.length > 1 ? 's' : ''} en tête en ce moment
          </Text>
          <P muted>
            {done} faite{done > 1 ? 's' : ''} ces 7 derniers jours{undecided > 0 ? ` · ${undecided} sans personne pour la porter` : ''}.
          </P>
        </Card>

        {byCat.length > 0 ? (
          <Card>
            {byCat.map(({ c, n }) => (
              <View key={c} style={{ gap: 6 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Text style={{ fontFamily: theme.bodyMedium, fontSize: 14, color: theme.ink }}>
                    {CATEGORY_STYLE[c].emoji} {CATEGORY_STYLE[c].label}
                  </Text>
                  <Text style={{ fontFamily: theme.bodyMedium, fontSize: 14, color: theme.inkSoft }}>{n}</Text>
                </View>
                <View style={{ height: 8, borderRadius: 4, backgroundColor: theme.line }}>
                  <View style={{ height: 8, borderRadius: 4, width: `${Math.round((n / max) * 100)}%`, backgroundColor: theme.mint }} />
                </View>
              </View>
            ))}
          </Card>
        ) : (
          <P muted>Ajoute ce qu'il faut prévoir avec « À faire » sur l'écran Semaine : ton bilan se remplit tout seul.</P>
        )}

        <Card>
          <Text style={{ fontFamily: theme.display, fontSize: 18, color: theme.ink }}>🤝 À deux, ça devient une météo du foyer</Text>
          <P muted>Dès que ton ou ta partenaire rejoint le foyer, tu vois qui porte quoi et Tandem propose des relais.</P>
          {household && <Button title="Envoyer l'invitation" onPress={() => shareInvite(household.invite_code)} variant="ghost" />}
        </Card>
      </ScrollView>
    </Screen>
  );
}
