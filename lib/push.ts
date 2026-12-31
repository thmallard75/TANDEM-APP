import { Platform } from 'react-native';
import { supabase } from './supabase';

/**
 * unsupported   : ce navigateur ne sait pas recevoir de notifications web
 * needs-install : iPhone / iPad dans Safari — il faut d'abord ajouter Tandem à l'écran d'accueil
 * default       : possible, pas encore demandé
 * granted       : activées sur cet appareil
 * denied        : refusées dans les réglages du navigateur
 */
export type PushState = 'unsupported' | 'needs-install' | 'default' | 'granted' | 'denied';

// « Couper les rappels » sur cet appareil : la permission du navigateur reste accordée,
// on retient donc ce choix pour ne pas réabonner l'appareil à la prochaine ouverture.
const OFF_KEY = 'tandem_push_off';
const turnedOff = () => {
  try {
    return window.localStorage.getItem(OFF_KEY) === '1';
  } catch {
    return false;
  }
};
const setTurnedOff = (off: boolean) => {
  try {
    if (off) window.localStorage.setItem(OFF_KEY, '1');
    else window.localStorage.removeItem(OFF_KEY);
  } catch {}
};

const isWeb = () => Platform.OS === 'web' && typeof window !== 'undefined' && typeof navigator !== 'undefined';

export function pushState(): PushState {
  if (!isWeb()) return 'unsupported';
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone =
    (navigator as any).standalone === true || (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches);
  const supported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  if (!supported) return ios && !standalone ? 'needs-install' : 'unsupported';
  if (ios && !standalone) return 'needs-install';
  if (Notification.permission === 'granted' && turnedOff()) return 'default';
  return Notification.permission as PushState;
}

function keyToBytes(base64url: string) {
  const pad = '='.repeat((4 - (base64url.length % 4)) % 4);
  const raw = atob((base64url + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

/** Enregistre (ou rafraîchit) l'abonnement de cet appareil. À n'appeler que si la permission est accordée. */
async function subscribe(): Promise<boolean> {
  const reg = await navigator.serviceWorker.register('/sw.js');
  await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    const { data: key, error } = await supabase.rpc('push_public_key');
    if (error || !key) throw new Error('Les notifications ne sont pas encore prêtes côté serveur.');
    sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyToBytes(key as string) });
  }
  const json = sub.toJSON();
  if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) throw new Error('Abonnement incomplet.');
  const { error } = await supabase.rpc('save_push_subscription', {
    p_endpoint: json.endpoint,
    p_p256dh: json.keys.p256dh,
    p_auth: json.keys.auth,
  });
  if (error) throw error;
  return true;
}

/** À appeler depuis un appui sur un bouton : le navigateur n'affiche la demande que dans ce cas. */
export async function enablePush(): Promise<PushState> {
  if (pushState() === 'unsupported' || pushState() === 'needs-install') return pushState();
  const permission = await Notification.requestPermission();
  if (permission === 'granted') {
    setTurnedOff(false);
    await subscribe();
  }
  return pushState();
}

/** Au démarrage : si les notifications sont déjà acceptées, on s'assure que l'abonnement est à jour. */
export async function refreshPushSubscription() {
  try {
    if (pushState() === 'granted') await subscribe();
  } catch {
    // silencieux : on réessaiera à la prochaine ouverture
  }
}

export async function disablePush() {
  if (!isWeb() || !('serviceWorker' in navigator)) return;
  setTurnedOff(true);
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  if (sub) {
    await supabase.rpc('remove_push_subscription', { p_endpoint: sub.endpoint });
    await sub.unsubscribe();
  }
}

/** Envoie une notification de test à ses propres appareils. Renvoie le nombre d'appareils visés. */
export async function sendTestPush(): Promise<number> {
  const { data, error } = await supabase.rpc('push_test');
  if (error) throw error;
  return (data as number) ?? 0;
}
