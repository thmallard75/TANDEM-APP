import { Platform } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { supabase } from './supabase';
import type { Repeat } from './types';

export type Proposal = { title: string; date: string | null; time: string | null; who: 'me' | 'partner' | 'undecided'; repeat: Repeat | null };

async function invoke(body: { text?: string; image?: string }): Promise<Proposal[]> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 35000);
  const { data, error } = await supabase.functions.invoke('parse-todos', { body, signal: controller.signal })
    .finally(() => clearTimeout(timeout));
  if (error) throw new Error('L’assistant ne répond pas. Réessaie, ou ajoute la tâche à la main.');
  if (data?.error) throw new Error(data.message ?? 'Lecture impossible.');
  return (data?.tasks ?? []) as Proposal[];
}

/** Une phrase libre, éventuellement avec plusieurs choses à prévoir. */
export const parseText = (text: string) => invoke({ text });

/** Sur le web : réduit la photo à 1400 px de côté pour l'envoyer vite. */
async function shrinkWeb(uri: string): Promise<string> {
  const img = new window.Image();
  img.src = uri;
  await img.decode();
  const scale = Math.min(1, 1400 / Math.max(img.naturalWidth, img.naturalHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(img.naturalWidth * scale);
  canvas.height = Math.round(img.naturalHeight * scale);
  canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.72);
}

/** Photo d'un document (mot du carnet, invitation, planning). Renvoie null si la personne annule. */
export async function pickDocument(camera: boolean): Promise<string | null> {
  const options = { mediaTypes: ['images'] as ImagePicker.MediaType[], quality: 0.8, base64: Platform.OS !== 'web' };
  if (camera && Platform.OS !== 'web' && !(await ImagePicker.requestCameraPermissionsAsync()).granted) {
    throw new Error('Autorise la caméra ou choisis une photo existante.');
  }
  const result = camera ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
  if (result.canceled || !result.assets?.[0]) return null;
  const asset = result.assets[0];
  const image = Platform.OS === 'web' ? await shrinkWeb(asset.uri) : 'data:image/jpeg;base64,' + asset.base64;
  if (image.length > 6000000) throw new Error('Image trop lourde. Recadre le document puis réessaie.');
  return image;
}

export const scanDocument = (image: string) => invoke({ image });

/** Date + heure locales d'une proposition ; minuit si pas d'heure (= journée entière). */
export function proposalDue(p: Proposal): Date | null {
  if (!p.date) return null;
  const [y, m, d] = p.date.split('-').map(Number);
  const [hh, mm] = p.time ? p.time.split(':').map(Number) : [0, 0];
  return new Date(y, m - 1, d, hh, mm);
}

/** Dictée : disponible sur Chrome, Edge et Safari récents. Renvoie null si le navigateur ne sait pas. */
export function startDictation(onText: (text: string) => void, onEnd: () => void, onError: () => void): (() => void) | null {
  if (Platform.OS !== 'web') return null;
  const w = window as any;
  const SR = w.SpeechRecognition || w.webkitSpeechRecognition;
  if (!SR) return null;
  try {
    const rec = new SR();
    rec.lang = 'fr-FR';
    rec.interimResults = false;
    rec.continuous = false;
    rec.onresult = (e: any) => {
      const said = Array.from(e.results as any[]).map((r: any) => r[0]?.transcript ?? '').join(' ').trim();
      if (said) onText(said);
    };
    rec.onend = onEnd;
    rec.onerror = () => { onError(); onEnd(); };
    rec.start();
    return () => {
      try {
        rec.stop();
      } catch {}
    };
  } catch {
    return null;
  }
}

export const canDictate = () => {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return false;
  const w = window as any;
  return !!(w.SpeechRecognition || w.webkitSpeechRecognition);
};
