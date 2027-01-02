import { CancelTask } from '@/components/CancelTask';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Avatar, Pill } from '@/components/ui';
import { CATEGORY_STYLE, theme } from '@/lib/theme';
import type { Task, Member } from '@/lib/types';

export function TaskCard({ task, members, meId, childName }: { task: Task; members: Member[]; meId?: string; childName?: string }) {
  const owner = members.find((m) => m.id === task.owner_member_id);
  const cat = CATEGORY_STYLE[task.category];
  const due = task.due_at ? new Date(task.due_at) : null;
  const time = due && (due.getHours() || due.getMinutes()) ? due.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : null;

  return (
    <View style={styles.card}>
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push(`/task/${task.id}`)}
      style={({ pressed }) => [{flexDirection:'row',alignItems:'center',gap:10}, pressed && { transform: [{ scale: 0.99 }], opacity: 0.95 }]}
    >
      <View style={[styles.emoji, { backgroundColor: cat.bg }]}>
        <Text style={{ fontSize: 20 }}>{cat.emoji}</Text>
      </View>
      <View style={{ flex: 1, gap: 6 }}>
        <Text style={styles.title} numberOfLines={3}>{task.title}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <Pill bg={cat.bg} fg={cat.fg}>{cat.label}</Pill>
          {childName ? <Pill bg="rgba(255,255,255,0.08)" fg={theme.inkSoft}>{childName}</Pill> : null}
          {task.size === 3 ? <Text style={styles.meta}>🏋️ lourde</Text> : task.size === 1 ? <Text style={styles.meta}>🪶 légère</Text> : null}
          {time ? <Text style={styles.meta}>{time}</Text> : null}
          {(task.context as Record<string, unknown>)?.tip ? <Text style={styles.meta}>💡 conseil</Text> : null}
        </View>
      </View>
      {owner ? (
        <Avatar name={owner.display_name} uri={owner.avatar_url} size={36} tone={owner.id === meId ? 'primary' : 'sand'} />
      ) : (
        <View style={styles.unassigned}><Text style={{ color: theme.accent, fontFamily: theme.bodyBold, fontSize: 11, textAlign: 'center' }}>À attribuer</Text></View>
      )}
    </Pressable>
    <View style={{alignSelf:'flex-end'}}><CancelTask task={task} /></View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    paddingBottom: 0,
    backgroundColor: theme.card,
    borderRadius: theme.radius,
    paddingHorizontal: 14, paddingTop:14,
    borderWidth: 1,
    borderColor: theme.hairline,
    ...theme.shadow,
  },
  emoji: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: theme.bodyBold, fontSize: 15, color: theme.ink, lineHeight: 21 },
  meta: { fontFamily: theme.body, fontSize: 13, color: theme.muted },
  unassigned: { maxWidth: 75, paddingHorizontal: 6, paddingVertical: 8, borderRadius: 12, backgroundColor: theme.accentSoft },
});
