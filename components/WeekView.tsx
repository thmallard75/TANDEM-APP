import { CancelTask } from '@/components/CancelTask';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { partnerOf, useStore } from '@/lib/store';
import { childPresent, dayKey, holidayOn, mondayOf } from '@/lib/school';
import { Card } from '@/components/ui';
import { theme } from '@/lib/theme';
import type { Task } from '@/lib/types';

// La semaine en un coup d'œil : une couleur par personne, les enfants présents (garde alternée),
// les vacances scolaires et les horaires qui se chevauchent.

const timed = (t: Task) => {
  if (!t.due_at) return null;
  const d = new Date(t.due_at);
  return d.getHours() || d.getMinutes() ? d : null;
};

export function WeekView() {
  const { me, members, tasks, children, household } = useStore();
  const partner = partnerOf(me, members);
  const [offset, setOffset] = useState(0);

  const monday = useMemo(() => {
    const m = mondayOf(new Date());
    m.setDate(m.getDate() + offset * 7);
    return m;
  }, [offset]);
  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i)), [monday]);

  const byDay = useMemo(() => {
    const map = new Map<string, Task[]>();
    for (const t of tasks) {
      if (!t.due_at) continue;
      const k = dayKey(new Date(t.due_at));
      map.set(k, [...(map.get(k) ?? []), t]);
    }
    for (const list of map.values()) list.sort((x, y) => new Date(x.due_at!).getTime() - new Date(y.due_at!).getTime());
    return map;
  }, [tasks]);

  /** Deux tâches à heure fixe, pour la même personne, à moins d'une heure d'écart. */
  const clashes = useMemo(() => {
    const ids = new Set<string>();
    for (const list of byDay.values()) {
      const fixed = list.filter((t) => timed(t) && t.owner_member_id);
      for (let i = 0; i < fixed.length; i++)
        for (let j = i + 1; j < fixed.length; j++)
          if (fixed[i].owner_member_id === fixed[j].owner_member_id && Math.abs(timed(fixed[i])!.getTime() - timed(fixed[j])!.getTime()) < 3600000) {
            ids.add(fixed[i].id);
            ids.add(fixed[j].id);
          }
    }
    return ids;
  }, [byDay]);

  const alternating = children.filter((c) => c.custody && c.custody !== 'always');
  const here = alternating.filter((c) => childPresent(c, monday));
  const away = alternating.filter((c) => !childPresent(c, monday));
  const undated = tasks.filter((t) => !t.due_at).length;
  const todayK = dayKey(new Date());
  const color = (t: Task) => (t.owner_member_id === me?.id ? theme.mint : t.owner_member_id ? theme.accent : theme.muted);
  const last = days[6];

  return (
    <View style={{ gap: 12 }}>
      <View style={styles.nav}>
        <Pressable onPress={() => setOffset(offset - 1)} hitSlop={10} style={styles.navBtn}>
          <Ionicons name="chevron-back" size={20} color={theme.ink} />
        </Pressable>
        <Pressable onPress={() => setOffset(0)} style={{ flex: 1, alignItems: 'center' }}>
          <Text style={styles.navTitle}>
            {offset === 0 ? 'Cette semaine' : offset === 1 ? 'Semaine prochaine' : `Semaine du ${monday.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}`}
          </Text>
          <Text style={styles.navSub}>
            du {monday.getDate()} au {last.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}
          </Text>
        </Pressable>
        <Pressable onPress={() => setOffset(offset + 1)} hitSlop={10} style={styles.navBtn}>
          <Ionicons name="chevron-forward" size={20} color={theme.ink} />
        </Pressable>
      </View>

      <View style={styles.legend}>
        <Text style={styles.legendText}><Text style={{ color: theme.mint }}>●</Text> Toi</Text>
        {partner && <Text style={styles.legendText}><Text style={{ color: theme.accent }}>●</Text> {partner.display_name}</Text>}
        <Text style={styles.legendText}><Text style={{ color: theme.muted }}>●</Text> À décider</Text>
      </View>

      {alternating.length > 0 && (
        <Card tint>
          <Text style={styles.kids}>
            {here.length > 0 ? `🏠 À la maison cette semaine-là : ${here.map((c) => c.first_name).join(', ')}` : '🏠 Aucun enfant en garde alternée à la maison cette semaine-là'}
            {away.length > 0 ? `\nChez l'autre parent : ${away.map((c) => c.first_name).join(', ')}` : ''}
          </Text>
        </Card>
      )}

      <Card style={{ gap: 0 }}>
        {days.map((d, i) => {
          const k = dayKey(d);
          const list = byDay.get(k) ?? [];
          const holiday = holidayOn(d, household?.school_zone);
          return (
            <View key={k} style={[styles.day, i > 0 && styles.dayLine]}>
              <View style={styles.dayHead}>
                <Text style={[styles.dayName, k === todayK && { color: theme.mint }]}>
                  {d.toLocaleDateString('fr-FR', { weekday: 'long' })} {d.getDate()}
                </Text>
                {holiday && <Text style={styles.holiday}>🏖️ {holiday}</Text>}
              </View>
              {list.length === 0 ? (
                <Text style={styles.empty}>Rien de prévu</Text>
              ) : (
                list.map((t) => {
                  const at = timed(t);
                  return (
                    <View key={t.id} style={{flexDirection:'row',alignItems:'center',gap:4}}>
                    <Pressable onPress={() => router.push(`/task/${t.id}`)} style={[styles.row,{flex:1}]}>
                      <View style={[styles.dot, { backgroundColor: color(t) }]} />
                      <Text style={styles.time}>{at ? at.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : '·'}</Text>
                      <Text style={styles.title} numberOfLines={2}>
                        {t.title}
                        {t.repeat ? ' 🔄' : ''}
                      </Text>
                      {clashes.has(t.id) && <Text style={styles.clash}>⚠️ même heure</Text>}
                    </Pressable>
                    <CancelTask task={t} />
                    </View>
                  );
                })
              )}
            </View>
          );
        })}
      </Card>

      {undated > 0 && <Text style={styles.navSub}>{undated} tâche{undated > 1 ? 's' : ''} sans date : visible{undated > 1 ? 's' : ''} dans la vue Liste.</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  nav: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  navBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: theme.card, alignItems: 'center', justifyContent: 'center' },
  navTitle: { fontFamily: theme.display, fontSize: 17, color: theme.ink },
  navSub: { fontFamily: theme.body, fontSize: 12, color: theme.muted },
  legend: { flexDirection: 'row', gap: 16, justifyContent: 'center' },
  legendText: { fontFamily: theme.body, fontSize: 13, color: theme.inkSoft },
  kids: { fontFamily: theme.body, fontSize: 14, lineHeight: 21, color: theme.inkSoft },
  day: { paddingVertical: 10, gap: 6 },
  dayLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.line },
  dayHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  dayName: { fontFamily: theme.bodyMedium, fontSize: 14, color: theme.ink, textTransform: 'capitalize' },
  holiday: { fontFamily: theme.body, fontSize: 12, color: theme.peach },
  empty: { fontFamily: theme.body, fontSize: 13, color: theme.muted },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 3 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  time: { fontFamily: theme.body, fontSize: 13, color: theme.muted, width: 44, fontVariant: ['tabular-nums'] },
  title: { flex: 1, fontFamily: theme.body, fontSize: 14, color: theme.ink },
  clash: { fontFamily: theme.bodyMedium, fontSize: 11, color: theme.peach },
});
