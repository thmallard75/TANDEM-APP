import { alert } from '@/lib/alert';
import { useEffect, useRef, useMemo, useState } from 'react';
import { AccessibilityInfo, Animated, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { supabase } from '@/lib/supabase';
import { partnerOf, useStore, type TipRequest } from '@/lib/store';
import { submitVoiceNote } from '@/lib/voice';
import { TaskCard } from '@/components/TaskCard';
import { PushPrompt } from '@/components/PushPrompt';
import { RelayCard } from '@/components/RelayCard';
import { BalanceCard, HabitCard, HelpCard, HelpSheet, MoodRow } from '@/components/HomeCards';
import { LoveBanner, LoveSheet } from '@/components/LoveNotes';
import { shareInvite } from '@/lib/invite';
import { Avatar, Button, Card, Empty, Header, Input, P, Screen } from '@/components/ui';
import { GRADIENT, theme } from '@/lib/theme';
import type { Category, Task } from '@/lib/types';

/** Gestes du quotidien qui ne passent ni par l'agenda ni par une phrase : un tap suffit. */
const GESTURES: { emoji: string; title: string; cat: Category }[] = [
  { emoji: '🥪', title: 'Pensé aux goûters', cat: 'maison' },
  { emoji: '🛒', title: 'Fait la liste et les courses', cat: 'maison' },
  { emoji: '🍽️', title: 'Prévu les repas de la semaine', cat: 'maison' },
  { emoji: '🧺', title: 'Géré une lessive', cat: 'maison' },
  { emoji: '👕', title: 'Trié les habits trop petits', cat: 'maison' },
  { emoji: '🎒', title: 'Préparé les sacs et cartables', cat: 'ecole' },
  { emoji: '📝', title: 'Signé un mot de l’école', cat: 'ecole' },
  { emoji: '📚', title: 'Suivi les devoirs', cat: 'ecole' },
  { emoji: '📞', title: 'Pris un rendez-vous médical', cat: 'sante' },
  { emoji: '💊', title: 'Géré un médicament', cat: 'sante' },
  { emoji: '👶', title: 'Organisé la garde', cat: 'logistique' },
  { emoji: '🚗', title: 'Fait les trajets des activités', cat: 'logistique' },
  { emoji: '🎁', title: 'Trouvé un cadeau', cat: 'social' },
  { emoji: '💌', title: 'Répondu à une invitation', cat: 'social' },
  { emoji: '📂', title: 'Rempli un papier', cat: 'admin' },
  { emoji: '💶', title: 'Payé une facture', cat: 'admin' },
];

const startOfDay = (d: Date | number) => new Date(d).setHours(0, 0, 0, 0);

function dayKey(t: Task) {
  if (!t.due_at) return 'Sans date';
  const d = new Date(t.due_at);
  const diff = Math.round((startOfDay(d) - startOfDay(Date.now())) / 86400000);
  if (diff < 0) return 'En retard';
  if (diff === 0) return "Aujourd'hui";
  if (diff === 1) return 'Demain';
  return d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
}

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Bonjour' : h < 18 ? 'Bon après-midi' : 'Bonsoir';
}

const timeOf = (iso: string) => {
  const d = new Date(iso);
  return d.getHours() || d.getMinutes() ? d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : null;
};

export default function Today() {
  const { tasks, recent, members, children, me, household, thanksIn, thankedTaskIds, tipRequests, tipsIn, helps, loveIn, load, celebrate } = useStore();
  const partner = partnerOf(me, members);
  const [open, setOpen] = useState(false);
  const [allGestures, setAllGestures] = useState(false);
  const shortcuts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const task of recent) {
      if (me && (task.done_by_member_id ?? task.owner_member_id) === me.id) {
        counts.set(task.title, (counts.get(task.title) ?? 0) + 1);
      }
    }
    return [...GESTURES].sort((a, b) => (counts.get(b.title) ?? 0) - (counts.get(a.title) ?? 0));
  }, [recent, me]);

  const [helping, setHelping] = useState(false);
  const [loving, setLoving] = useState(false);
  const reveal = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled().then(reduced => {
      if (!alive || reduced) return;
      reveal.setValue(0);
      Animated.timing(reveal, { toValue: 1, duration: 200, useNativeDriver: false }).start();
    }).catch(() => {});
    return () => { alive = false; reveal.stopAnimation(); };
  }, [reveal]);
  const [picked, setPicked] = useState<number | null>(null);
  const now = new Date();
  const days = Array.from({ length: 7 }, (_, i) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + i));
  const selected = days.find(d => d.getTime() === picked);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [childFilter, setChildFilter] = useState<string | null>(null);
  const [showLater, setShowLater] = useState(false);
  const [showDone, setShowDone] = useState(false);
  const [archiving, setArchiving] = useState(false);

  const nameOf = (id: string | null) => members.find((m) => m.id === id)?.display_name ?? '';
  const childName = (id: string | null) => children.find((c) => c.id === id)?.first_name;

  const visible = useMemo(() => (childFilter ? tasks.filter((t) => t.child_id === childFilter) : tasks), [tasks, childFilter]);
  const matches = (d: Date) => visible.filter(t => t.due_at && startOfDay(new Date(t.due_at)) === d.getTime());
  const selectedTasks = selected ? matches(selected) : [];
  const sections = useMemo(() => {
    const map = new Map<string, Task[]>();
    for (const t of visible) map.set(dayKey(t), [...(map.get(dayKey(t)) ?? []), t]);
    return Array.from(map.entries());
  }, [visible]);

  // L'écran s'ouvre sur l'essentiel : en retard, aujourd'hui, demain. Le reste est replié.
  const NEAR = ['En retard', "Aujourd'hui", 'Demain'];
  const near = sections.filter(([day]) => NEAR.includes(day)).sort((x, y) => NEAR.indexOf(x[0]) - NEAR.indexOf(y[0]));
  const later = sections.filter(([day]) => !NEAR.includes(day));
  const laterCount = later.reduce((n, [, list]) => n + list.length, 0);
  const overdue = tasks.filter((t) => dayKey(t) === 'En retard').length;

  async function freshStart() {
    setArchiving(true);
    const { data, error } = await supabase.rpc('archive_overdue_tasks');
    setArchiving(false);
    if (error) return alert('Oups', error.message);
    celebrate(`${data ?? 0} tâche(s) archivée(s) : on repart léger 🌿`);
    await load();
  }

  async function send() {
    if (sending || !text.trim() || !household || !me) return;
    setSending(true);
    try {
      await submitVoiceNote(household.id, me.id, text.trim());
      setText('');
      setOpen(false);
      celebrate('C’est noté ✍️');
      await load();
    } catch (e: any) {
      alert('Oups', e.message ?? 'Réessaie dans un instant');
    } finally {
      setSending(false);
    }
  }

  async function gesture(g: (typeof GESTURES)[number]) {
    if (sending) return;
    setSending(true);
    try {
      const { error } = await supabase.rpc('log_gesture', { p_title: g.title, p_category: g.cat });
      if (error) return alert('Oups', error.message);
      setOpen(false);
      celebrate();
      await load();
    } finally {
      setSending(false);
    }
  }

  async function thank(taskId: string) {
    const { error } = await supabase.rpc('say_thanks', { p_task_id: taskId });
    if (error) return alert('Oups', error.message);
    celebrate('Merci envoyé 💛');
    await load();
  }

  async function seenTip(id: string) {
    await supabase.from('transfers').update({ tip_seen_at: new Date().toISOString() }).eq('id', id);
    await load();
  }

  async function seenThanks(id: string) {
    await supabase.from('thanks').update({ seen_at: new Date().toISOString() }).eq('id', id);
    await load();
  }

  return (
    <Screen style={{ paddingHorizontal: 0 }}>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 32, gap: 16 }} showsVerticalScrollIndicator={false}>
        <Header
          eyebrow={now.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}
          title={`${greeting()}${me ? ', ' + me.display_name : ''}`}
          right={
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              {me && <Avatar name={me.display_name} uri={me.avatar_url} size={40} />}
              {partner && (
                <>
                  <Pressable onPress={() => setLoving(true)} hitSlop={12} accessibilityLabel="Envoyer un mot doux" style={({ pressed }) => [styles.heartBadge, pressed && { transform: [{ scale: 1.25 }] }]}>
                    <Text style={{ fontSize: 15 }}>❤️</Text>
                  </Pressable>
                  <View style={{ marginLeft: -9 }}>
                    <Avatar name={partner.display_name} uri={partner.avatar_url} size={40} tone="sand" />
                  </View>
                </>
              )}
            </View>
          }
        />

        {thanksIn.map((t) => (
          <LinearGradient key={t.id} colors={GRADIENT.partner} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.thanks}>
            <Text style={{ fontSize: 30 }}>💛</Text>
            <View style={{ flex: 1 }}>
              <Text style={styles.thanksTitle}>{nameOf(t.from_member_id)} te dit merci</Text>
              <Text style={styles.thanksText} numberOfLines={2}>pour « {t.title} »</Text>
            </View>
            <Pressable onPress={() => seenThanks(t.id)} hitSlop={10}>
              <Ionicons name="close" size={22} color={theme.onGradient} />
            </Pressable>
          </LinearGradient>
        ))}

        {loveIn.map((n) => (
          <LoveBanner key={n.id} note={n} />
        ))}

        {tipsIn.map((t) => (
          <Card key={t.id} style={styles.tipIn}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Text style={{ fontSize: 24 }}>💡</Text>
              <Text style={[styles.briefTitle, { flex: 1 }]}>{nameOf(t.from_member_id) || 'Ton partenaire'} t'a laissé un conseil</Text>
              <Pressable onPress={() => seenTip(t.id)} hitSlop={10}>
                <Ionicons name="close" size={22} color={theme.muted} />
              </Pressable>
            </View>
            <Text style={styles.briefWho}>pour « {t.title} »</Text>
            <Text style={styles.tipText}>{t.tip}</Text>
            <Button title="Voir la tâche" onPress={() => router.push(`/task/${t.task_id}`)} variant="ghost" />
          </Card>
        ))}

        {helps.map((h) => (
          <HelpCard key={h.id} help={h} />
        ))}

        {!childFilter && <BalanceCard onHelp={() => setHelping(true)} />}

        {tipRequests.map((t) => (
          <TipCard key={t.id} req={t} toName={nameOf(t.to_member_id)} onDone={load} />
        ))}



        {overdue >= 3 && !selected && !childFilter && (
          <Card tint>
            <Text style={styles.briefTitle}>{overdue} tâches en retard</Text>
            <Text style={styles.briefWho}>Pas grave. Archive-les d'un coup pour repartir sur une liste propre : elles ne compteront plus dans le bilan.</Text>
            <Button title="Repartir de zéro" onPress={freshStart} loading={archiving} variant="ghost" />
          </Card>
        )}

        {!childFilter && !selected && <RelayCard />}
        <Animated.View style={{ transform: [{ translateY: reveal.interpolate({ inputRange: [0, 1], outputRange: [6, 0] }) }], backgroundColor: theme.primaryDeep, borderRadius: 24, padding: 14, gap: 12, ...theme.shadow }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <Text style={{ fontFamily: theme.display, fontSize: 20, color: '#FFFFFF', flex: 1 }}>
              {selected ? selected.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }) : 'Les 7 prochains jours'}
            </Text>
            <Pressable accessibilityRole="button" hitSlop={6} onPress={() => selected ? setPicked(null) : router.push('/(tabs)/planning')}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 3, minHeight: 34 }}>
              <Text style={{ color: '#A1ECD2', fontFamily: theme.bodyBold, fontSize: 13 }}>{selected ? 'Tout voir' : 'Planning'}</Text>
              <Ionicons name={selected ? 'close' : 'arrow-forward'} color="#A1ECD2" size={16} />
            </Pressable>
          </View>
          <View style={{ flexDirection: 'row', gap: 3 }}>
            {days.map((d, i) => {
              const key = d.getTime();
              const active = selected?.getTime() === key;
              const count = matches(d).length;
              const color = active ? '#142C30' : '#FFFFFF';
              return (
                <Pressable key={key} accessibilityRole="button" accessibilityState={{ selected: active }}
                  accessibilityLabel={d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }) + ', ' + count + ' tâche(s)'}
                  onPress={() => setPicked(active ? null : key)}
                  style={({ pressed }) => ({ flex: 1, alignItems: 'center', gap: 5, paddingVertical: 9, borderRadius: 16,
                    backgroundColor: active ? '#91E6BE' : pressed ? '#395857' : i === 0 ? '#30534F' : 'transparent' })}>
                  <Text style={{ fontFamily: theme.bodyMedium, fontSize: 12, color: active ? color : '#BCDAD0' }}>
                    {d.toLocaleDateString('fr-FR', { weekday: 'short' }).slice(0, 3)}
                  </Text>
                  <Text style={{ fontFamily: theme.bodyBold, fontSize: 17, color }}>{d.getDate()}</Text>
                  <View style={{ height: 5, width: 5, borderRadius: 3, backgroundColor: count ? active ? color : '#FFA68C' : 'transparent' }} />
                </Pressable>
              );
            })}
          </View>
        </Animated.View>

        <Pressable accessibilityRole="button" onPress={() => { setAllGestures(false); setOpen(true); }}
          style={({ pressed }) => ({ flexDirection: 'row', gap: 10, paddingHorizontal: 16, minHeight: 52,
            borderRadius: 16, backgroundColor: theme.primarySoft, alignItems: 'center', opacity: pressed ? 0.75 : 1 })}>
          <Ionicons name="checkmark-circle" size={24} color={theme.mint} />
          <Text style={{ flex: 1, fontFamily: theme.bodyBold, fontSize: 16, color: theme.mint }}>J'ai géré</Text>
          <Ionicons name="chevron-forward" size={18} color={theme.mint} />
        </Pressable>

        <Pressable accessibilityRole="button" onPress={() => router.push('/historique')}
          style={{flexDirection:'row', alignItems:'center', gap:10, minHeight:44, paddingHorizontal:8}}>
          <Ionicons name="time-outline" size={22} color={theme.mint} />
          <Text style={{fontFamily:theme.bodyBold, color:theme.ink, fontSize:15}}>Historique</Text>
          <Text style={{flex:1,fontFamily:theme.body, color:theme.muted,fontSize:13}}>Faites et annulées</Text>
          <Ionicons name="chevron-forward" size={18} color={theme.muted} />
        </Pressable>

        {children.length > 0 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            <Pressable onPress={() => setChildFilter(null)} style={[styles.kid, !childFilter && styles.kidOn]}>
              <Text style={[styles.kidText, !childFilter && { color: theme.ink }]}>Tout le monde</Text>
            </Pressable>
            {children.map((c) => {
              const on = childFilter === c.id;
              return (
                <Pressable key={c.id} onPress={() => setChildFilter(on ? null : c.id)} style={[styles.kid, on && styles.kidOn]}>
                  <View style={styles.kidDot}>
                    <Text style={styles.kidInitial}>{c.first_name.charAt(0).toUpperCase()}</Text>
                  </View>
                  <Text style={[styles.kidText, on && { color: theme.ink }]}>{c.first_name}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
        )}

        {selected ? (
          <View style={{ gap: 10 }}>
            <Text style={styles.day}>{selected.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}</Text>
            {selectedTasks.length === 0 && <Card><Text style={styles.briefTitle}>Rien de prévu ce jour-là</Text></Card>}
            {selectedTasks.map(t => <TaskCard key={t.id} task={t} members={members} meId={me?.id} childName={childName(t.child_id)} />)}
          </View>
        ) : visible.length === 0 ? (
          <>
          <Empty
            emoji="🌿"
            title={childFilter ? `Rien de prévu pour ${childName(childFilter)}` : "Rien dans la tête pour l'instant"}
            text={childFilter ? 'Les tâches liées à cet enfant apparaîtront ici.' : 'Touche le + pour ajouter ta première tâche ou connecte ton agenda dans Foyer.'}
          />
          {!childFilter && <Button title="Voir un exemple de semaine à deux" onPress={() => router.push('/demo')} variant="ghost" />}
          </>
        ) : (
          <>
            {near.length === 0 && (
              <Card tint>
                <Text style={styles.briefTitle}>Rien aujourd'hui ni demain 🌿</Text>
                <Text style={styles.briefWho}>{later[0]?.[0]} · {later[0]?.[1][0]?.title}</Text>
              </Card>
            )}
            {near.map(([day, list]) => (
              <View key={day} style={{ gap: 10 }}>
                <Text style={[styles.day, day === 'En retard' && { color: theme.accent }]}>{day}</Text>
                {list.map((t) => (
                  <TaskCard key={t.id} task={t} members={members} meId={me?.id} childName={childName(t.child_id)} />
                ))}
              </View>
            ))}
            {laterCount > 0 && (
              <Pressable onPress={() => setShowLater(!showLater)} style={styles.fold}>
                <Text style={styles.foldText}>À venir · {laterCount}</Text>
                <Ionicons name={showLater ? 'chevron-up' : 'chevron-down'} size={18} color={theme.muted} />
              </Pressable>
            )}
            {showLater &&
              later.map(([day, list]) => (
                <View key={day} style={{ gap: 10 }}>
                  <Text style={styles.day}>{day}</Text>
                  {list.map((t) => (
                    <TaskCard key={t.id} task={t} members={members} meId={me?.id} childName={childName(t.child_id)} />
                  ))}
                </View>
              ))}
          </>
        )}

        {!selected && recent.length > 0 && !childFilter && (
          <View style={{ gap: 10 }}>
            <Pressable onPress={() => setShowDone(!showDone)} style={styles.fold}>
              <Text style={styles.foldText}>Récemment faites · {recent.length}</Text>
              <Ionicons name={showDone ? 'chevron-up' : 'chevron-down'} size={18} color={theme.muted} />
            </Pressable>
            {showDone && <Text style={styles.briefWho}>Touche une ligne pour la rouvrir.</Text>}
            {showDone && (
            <Card style={{ gap: 14 }}>
              {recent.map((t) => {
                const by = t.done_by_member_id ?? t.owner_member_id;
                const canThank = !!by && by !== me?.id;
                const thanked = thankedTaskIds.includes(t.id);
                return (
                  <View key={t.id} style={styles.doneRow}>
                    <Pressable onPress={() => router.push(`/task/${t.id}`)} style={styles.doneOpen}>
                      <Ionicons name="checkmark-circle" size={22} color={theme.mint} />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.doneTitle} numberOfLines={2}>{t.title}</Text>
                        <Text style={styles.doneBy}>{by === me?.id ? 'par toi' : by ? `par ${nameOf(by)}` : ''}</Text>
                      </View>
                    </Pressable>
                    {canThank &&
                      (thanked ? (
                        <Text style={styles.thanked}>Merci envoyé</Text>
                      ) : (
                        <Pressable onPress={() => thank(t.id)} style={styles.thankBtn}>
                          <Text style={styles.thankText}>Merci 🙏</Text>
                        </Pressable>
                      ))}
                  </View>
                );
              })}
            </Card>
            )}
          </View>
        )}

        {!childFilter && (recent.length > 0 || tasks.length > 0) && <MoodRow onOverwhelmed={() => setHelping(true)} />}
        {!childFilter && <HabitCard />}
        {!partner && household && members.length > 0 && (
          <Button title="Inviter mon partenaire" onPress={() => shareInvite(household.invite_code)} variant="ghost" />
        )}
        {recent.length > 0 && <PushPrompt />}
      </ScrollView>

      <HelpSheet visible={helping} onClose={() => setHelping(false)} />
      <LoveSheet visible={loving} onClose={() => setLoving(false)} />

      <Modal visible={open} animationType="slide" transparent onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setOpen(false)} />
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <View style={styles.briefRow}>
            <Text style={[styles.sheetTitle, { flex: 1 }]}>J’ai géré</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Fermer" onPress={() => setOpen(false)} style={styles.closeSheet}>
              <Ionicons name="close" size={24} color={theme.ink} />
            </Pressable>
          </View>
          <ScrollView style={{ flexShrink: 1 }} keyboardShouldPersistTaps="handled">
            <View style={{ gap: 12 }}>
              <P muted style={{ fontSize: 14 }}>Touche une activité pour l’enregistrer.</P>
              <View style={styles.gestures}>
                {(allGestures ? shortcuts : shortcuts.slice(0, 6)).map((g) => (
                  <Pressable key={g.title} accessibilityRole="button" disabled={sending} onPress={() => gesture(g)}
                    style={({ pressed }) => [styles.gesture, pressed && { backgroundColor: theme.primarySoft }]}>
                    <Text style={{ fontSize: 21 }}>{g.emoji}</Text>
                    <Text style={styles.gestureText}>{g.title}</Text>
                  </Pressable>
                ))}
              </View>
              <Pressable accessibilityRole="button" accessibilityState={{ expanded: allGestures }}
                onPress={() => setAllGestures(!allGestures)} style={styles.moreGestures}>
                <Text style={styles.foldText}>{allGestures ? 'Réduire' : 'Voir les ' + shortcuts.length + ' activités'}</Text>
                <Ionicons name={allGestures ? 'chevron-up' : 'chevron-down'} size={18} color={theme.mint} />
              </Pressable>
              <P muted style={{ fontSize: 14 }}>Autre activité</P>
              <Input
                placeholder="J'ai pris le rdv pédiatre de Tom pour mardi"
                value={text}
                onChangeText={setText}
                multiline
                style={{ minHeight: 64, textAlignVertical: 'top' }}
              />
              <Button title="Enregistrer le texte" onPress={send} loading={sending} />
            </View>
          </ScrollView>
        </View>
      </Modal>
    </Screen>
  );
}

/** « X a repris cette tâche : un conseil pour lui faciliter la vie ? » */
function TipCard({ req, toName, onDone }: { req: TipRequest; toName: string; onDone: () => Promise<void> }) {
  const [tip, setTip] = useState('');
  const [busy, setBusy] = useState(false);

  async function send(value: string) {
    setBusy(true);
    const { error } = await supabase.rpc('give_tip', { p_transfer_id: req.id, p_tip: value });
    setBusy(false);
    if (error) return alert('Oups', error.message);
    await onDone();
  }

  return (
    <Card>
      <Text style={styles.briefTitle}>🤝 Passage de relais</Text>
      <P style={{ fontSize: 15 }}>
        {toName} porte maintenant « {req.title} ». Un conseil pour lui faciliter la vie ?
      </P>
      <Input placeholder="Ex. : demander le Dr Martin, il connaît le dossier" value={tip} onChangeText={setTip} multiline />
      <Button title="Envoyer le conseil" onPress={() => (tip.trim() ? send(tip) : alert('Écris un mot, ou touche « Pas besoin »'))} loading={busy} variant="ghost" />
      <Button title="Pas besoin" onPress={() => send('')} variant="quiet" />
    </Card>
  );
}

const styles = StyleSheet.create({
  thanks: { flexDirection: 'row', alignItems: 'center', gap: 14, borderRadius: theme.radius, padding: 16 },
  thanksTitle: { fontFamily: theme.display, fontSize: 18, color: theme.onGradient },
  thanksText: { fontFamily: theme.bodyMedium, fontSize: 14, color: 'rgba(16,23,43,0.8)' },
  tipIn: { borderColor: 'rgba(245,196,81,0.45)' },
  tipText: { fontFamily: theme.bodyMedium, fontSize: 16, color: theme.ink, lineHeight: 23 },
  briefTitle: { fontFamily: theme.display, fontSize: 18, color: theme.ink },
  briefRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  briefTime: { fontFamily: theme.bodyBold, fontSize: 14, color: theme.mint, width: 48 },
  briefText: { fontFamily: theme.bodyMedium, fontSize: 15, color: theme.ink, flex: 1 },
  briefWho: { fontFamily: theme.body, fontSize: 13, color: theme.muted },
  statNum: { fontFamily: theme.display, fontSize: 38, color: theme.mint, lineHeight: 42 },
  statLabel: { fontFamily: theme.body, fontSize: 13, color: theme.muted },
  vline: { width: 1, height: 40, backgroundColor: theme.line },
  kid: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1.5, borderColor: theme.line },
  kidOn: { borderColor: theme.mint, backgroundColor: theme.primarySoft },
  kidDot: { width: 22, height: 22, borderRadius: 11, backgroundColor: theme.peach, alignItems: 'center', justifyContent: 'center' },
  kidInitial: { fontFamily: theme.bodyBold, fontSize: 11, color: theme.card },
  kidText: { fontFamily: theme.bodyMedium, fontSize: 14, color: theme.muted },
  fold: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 14, paddingHorizontal: 16, borderRadius: theme.radiusSm, borderWidth: 1, borderColor: theme.line },
  foldText: { fontFamily: theme.bodyMedium, fontSize: 15, color: theme.inkSoft },
  day: { fontFamily: theme.display, fontSize: 18, color: theme.ink, marginTop: 6, textTransform: 'capitalize' },
  doneOpen: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 },
  doneRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  doneTitle: { fontFamily: theme.bodyMedium, fontSize: 15, color: theme.inkSoft },
  doneBy: { fontFamily: theme.body, fontSize: 12, color: theme.muted },
  thankBtn: { paddingVertical: 8, paddingHorizontal: 12, borderRadius: 999, backgroundColor: theme.accentSoft, borderWidth: 1, borderColor: 'rgba(240,104,128,0.4)' },
  thankText: { fontFamily: theme.bodyBold, fontSize: 13, color: theme.peach },
  thanked: { fontFamily: theme.body, fontSize: 12, color: theme.muted },
  heartBadge: { width: 30, height: 30, borderRadius: 15, backgroundColor: theme.bg, alignItems: 'center', justifyContent: 'center', marginLeft: -9, zIndex: 2 },
  backdrop: { flex: 1, backgroundColor: 'rgba(8,12,26,0.65)' },
  sheet: { maxHeight: '92%', backgroundColor: theme.card, borderTopWidth: 1, borderColor: theme.hairline, width: '100%', maxWidth: 480, alignSelf: 'center', padding: 20, paddingBottom: 32, gap: 12, borderTopLeftRadius: 28, borderTopRightRadius: 28 },
  handle: { width: 40, height: 5, borderRadius: 3, backgroundColor: theme.line, alignSelf: 'center', marginBottom: 4 },
  sheetTitle: { fontFamily: theme.display, fontSize: 22, color: theme.ink },
  gestures: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  closeSheet: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  moreGestures: { minHeight: 44, flexDirection: 'row', gap: 8, justifyContent: 'center', alignItems: 'center' },
  gesture: { flexBasis: '47%', flexGrow: 1, minHeight: 80, padding: 10, alignItems: 'center', justifyContent: 'center', gap: 5, borderRadius: 16, borderWidth: 1, borderColor: theme.line, backgroundColor: theme.field },
  gestureText: { fontFamily: theme.bodyMedium, fontSize: 14, color: theme.ink, textAlign: 'center' },
});
