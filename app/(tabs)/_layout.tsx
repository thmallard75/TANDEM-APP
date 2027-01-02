import { useState } from 'react';
import { Tabs } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AddTodoSheet } from '@/components/AddTodoSheet';
import { theme } from '@/lib/theme';

const pages = [
  ['index', 'Accueil', 'home-outline', 'home'],
  ['planning', 'Planning', 'calendar-outline', 'calendar'],
  ['bilan', 'Bilan', 'pie-chart-outline', 'pie-chart'],
  ['foyer', 'Foyer', 'people-outline', 'people'],
] as const;

export default function TabsLayout() {
  const [adding, setAdding] = useState(false);
  const { bottom } = useSafeAreaInsets();
  return (
    <>
      <Tabs screenOptions={{ headerShown: false }}
        tabBar={({ state, navigation }) => {
          const links = pages.map(([name, label, icon, activeIcon]) => {
            const route = state.routes.find(r => r.name === name);
            if (!route) return null;
            const active = state.routes[state.index].key === route.key;
            const color = active ? theme.mint : theme.muted;
            return (
              <Pressable key={name} accessibilityRole="tab" accessibilityState={{ selected: active }}
                onLongPress={() => navigation.emit({ type: 'tabLongPress', target: route.key })}
                onPress={() => {
                  const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                  if (!active && !event.defaultPrevented) navigation.navigate(route.name);
                }}
                style={({ pressed }) => ({ flex: 1, alignItems: 'center', gap: 4, paddingVertical: 9, opacity: pressed ? 0.6 : 1 })}>
                <View style={{ borderRadius: 16, backgroundColor: active ? theme.primarySoft : 'transparent', paddingHorizontal: 12, paddingVertical: 3 }}>
                  <Ionicons name={active ? activeIcon : icon} color={color} size={22} />
                </View>
                <Text style={{ color, fontSize: 11, fontFamily: active ? theme.bodyBold : theme.bodyMedium }}>{label}</Text>
              </Pressable>
            );
          });
          return (
            <View style={{ backgroundColor: theme.bgDeep }}>
              <View style={{ width: '100%', maxWidth: 480, alignSelf: 'center', flexDirection: 'row', alignItems: 'center',
                paddingBottom: Math.max(bottom, 6), borderTopColor: theme.hairline, borderTopWidth: 1, backgroundColor: theme.card }}>
                {links.slice(0, 2)}
                <Pressable onPress={() => setAdding(true)} accessibilityRole="button" accessibilityLabel="Ajouter une tâche"
                  style={({ pressed }) => ({ width: 54, height: 54, borderRadius: 27, backgroundColor: theme.mint, alignItems: 'center',
                    justifyContent: 'center', transform: [{ scale: pressed ? 0.92 : 1 }], ...theme.shadow })}>
                  <Ionicons name="add" size={32} color={theme.card} />
                </Pressable>
                {links.slice(2)}
              </View>
            </View>
          );
        }}>
        <Tabs.Screen name="index" />
        <Tabs.Screen name="planning" />
        <Tabs.Screen name="bilan" />
        <Tabs.Screen name="foyer" />
      </Tabs>
      <AddTodoSheet visible={adding} onClose={() => setAdding(false)} />
    </>
  );
}
