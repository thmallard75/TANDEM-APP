import { Platform, Share } from 'react-native';
import { alert } from './alert';

const KEY = 'tandem_invite_code';
const SITE = 'https://tandem-app-3big.vercel.app';

/** Lien d'invitation : ouvre l'app avec le code du foyer déjà rempli. */
export function inviteLink(code: string) {
  const origin = Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.origin : SITE;
  return `${origin}/?code=${code}`;
}

/** À l'ouverture (web) : si l'adresse contient ?code=…, on le garde jusqu'à l'écran « rejoindre ». */
export function captureInviteFromUrl() {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return;
  try {
    const code = new URLSearchParams(window.location.search).get('code');
    if (code && /^[a-z0-9]{6,20}$/i.test(code)) window.localStorage.setItem(KEY, code.toLowerCase());
  } catch {}
}

export function pendingInvite(): string | null {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function clearInvite() {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(KEY);
  } catch {}
}

/** Copie (web) ou partage (mobile) le message d'invitation avec le lien et les étapes. */
export async function shareInvite(code: string) {
  const message = `Rejoins notre foyer sur Tandem 😉\n\n1. Ouvre ce lien : ${inviteLink(code)}\n2. Crée ton compte (email + mot de passe)\n3. Mets ton prénom et touche « Rejoindre le foyer » : le code est déjà rempli.\n\nSi on te le demande, le code est ${code}`;
  if (Platform.OS === 'web') {
    await navigator.clipboard?.writeText(message);
    return alert('Invitation copiée', 'Colle-la dans WhatsApp ou un SMS : elle contient le lien et les 3 étapes.');
  }
  await Share.share({ message });
}
