import { useEffect, useState } from 'react';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { ActivityIndicator, AppState, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import { useStore } from '@/lib/store';
import { useAppFonts } from '@/lib/fonts';
import { dark, theme } from '@/lib/theme';
import { captureInviteFromUrl } from '@/lib/invite';
import { Celebration } from '@/components/Celebration';
import { setupPwaHead } from '@/lib/pwa';
import { refreshPushSubscription } from '@/lib/push';

SplashScreen.preventAutoHideAsync().catch(() => {});
captureInviteFromUrl();
setupPwaHead();

export default function RootLayout() {
  const fontsLoaded = useAppFonts();
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const { household, loading, load, reset } = useStore();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (session === undefined) return;
    if (session) load().then(() => refreshPushSubscription());
    else reset();
  }, [session]);

  // Ce que l'autre vient de faire doit apparaître sans rien toucher : on recharge
  // quand l'app revient au premier plan, puis toutes les 90 secondes tant qu'elle est ouverte.
  useEffect(() => {
    if (!session) return;
    let last = Date.now();
    const refresh = (minGap: number) => {
      if (AppState.currentState !== 'active' || Date.now() - last < minGap) return;
      last = Date.now();
      load().catch(() => {});
    };
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh(15000);
    });
    const timer = setInterval(() => refresh(80000), 90000);
    return () => {
      sub.remove();
      clearInterval(timer);
    };
  }, [session?.user?.id]);

  useEffect(() => {
    if (session === undefined || loading || !fontsLoaded) return;
    SplashScreen.hideAsync().catch(() => {});
    const inAuth = segments[0] === '(auth)';
    const page = segments[1] as string | undefined;
    // La démonstration se regarde sans compte et sans foyer.
    if ((segments[0] as string) === 'demo') return;
    if (!session) {
      // Déconnecté : toujours l'écran de connexion (y compris depuis l'onboarding).
      if (!inAuth || page !== 'login') router.replace('/(auth)/login');
    } else if (!household) {
      if (!inAuth || page !== 'onboarding') router.replace('/(auth)/onboarding');
    } else if (inAuth) {
      router.replace('/(tabs)');
    }
  }, [session, household, loading, segments, fontsLoaded]);

  if (!fontsLoaded || session === undefined || (session && loading)) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.bg }}>
        <ActivityIndicator color={theme.mint} />
      </View>
    );
  }

  return (
    <SafeAreaProvider>
      <StatusBar style={dark ? "light" : "dark"} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: theme.bg } }}>
        <Stack.Screen name="(auth)" />
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="task/[id]" options={{ presentation: 'modal' }} />
        <Stack.Screen name="conseils" options={{ presentation: 'modal' }} />
        <Stack.Screen name="pilotage" options={{ presentation: 'modal' }} />
        <Stack.Screen name="demo" options={{ presentation: 'modal' }} />
      </Stack>
      <Celebration />
    </SafeAreaProvider>
  );
}
