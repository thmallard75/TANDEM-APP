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

export type VoiceSession = { stop: () => void; cancel: () => void };

function speechEngine() {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
  try {
    const w = window as any;
    return w.SpeechRecognition || w.webkitSpeechRecognition || null;
  } catch { return null; }
}

export const canDictate = () => !!speechEngine();

const errors: Record<string, string> = {
  'not-allowed': 'Accès refusé. Vérifie l’autorisation du micro pour Tandem dans ton navigateur.',
  'service-not-allowed': 'Reconnaissance vocale indisponible. Sur iPhone, essaie dans Safari avec Siri activé.',
  'audio-capture': 'Micro indisponible. Vérifie qu’une autre application ne l’utilise pas.',
  'no-speech': 'Aucune parole détectée. Réessaie ou utilise le micro du clavier.',
  'language-not-supported': 'La dictée en français est indisponible dans ce navigateur.',
  network: 'Le service vocal ne répond pas. Vérifie ta connexion ou utilise le clavier.',
  timeout: 'Le micro ne démarre pas. Ouvre le clavier puis touche son micro.',
};

// Démarrer dans le geste utilisateur et toujours libérer l’interface, même sans onend.
export function startDictation(
  onReady: () => void,
  onTranscript: (value: string) => void,
  onFinish: (message: string) => void,
): VoiceSession | null {
  const Engine = speechEngine();
  if (!Engine) return null;
  let rec: any;
  let done = false, started = false, stopping = false, heard = false;
  let timer: ReturnType<typeof setTimeout>;
  function finish(code = '', cancel = false) {
    if (done) return;
    done = true;
    clearTimeout(timer);
    if (rec) {
      rec.onstart = rec.onaudiostart = rec.onresult = rec.onerror = rec.onend = null;
      if (code || cancel || stopping) { try { rec.abort(); } catch {} }
    }
    if (!cancel) onFinish(code ? errors[code] || 'Dictée interrompue. Essaie le micro du clavier.' :
      heard ? '' : errors['no-speech']);
  }
  function stop() {
    if (done || stopping) return;
    stopping = true;
    clearTimeout(timer);
    timer = setTimeout(() => finish(), 1800);
    try { rec.stop(); } catch { finish('aborted'); }
  }
  function ready() {
    if (started || done || stopping) return;
    started = true;
    clearTimeout(timer);
    timer = setTimeout(stop, 60000);
    onReady();
  }
  try {
    rec = new Engine();
    rec.lang = 'fr-FR';
    rec.interimResults = true;
    rec.continuous = false;
    rec.onstart = rec.onaudiostart = ready;
    rec.onresult = (e: any) => {
      if (done) return;
      ready();
      // Les résultats intermédiaires remplacent la phrase en cours.
      const phrase = Array.from(e.results as any[]).map(r => r[0]?.transcript ?? '').join(' ').trim();
      if (phrase) { heard = true; onTranscript(phrase); }
    };
    rec.onend = () => finish();
    rec.onerror = (e: any) => finish(e.error || 'aborted');
    timer = setTimeout(() => finish('timeout'), 8000);
    rec.start();
  } catch (e: any) {
    finish(e?.name === 'NotAllowedError' ? 'not-allowed' : 'service-not-allowed');
  }
  return done ? null : { stop, cancel: () => finish('', true) };
}
