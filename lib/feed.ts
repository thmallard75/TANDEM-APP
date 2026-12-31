import { supabase } from './supabase';

// Calendrier Tandem : un lien personnel et secret auquel on s'abonne depuis son agenda.
const HOST = (process.env.EXPO_PUBLIC_SUPABASE_URL ?? 'https://sttsvpqrvzsyqswejrpc.supabase.co').replace(/^https?:\/\//, '').replace(/\/$/, '');

export type FeedLinks = { https: string; webcal: string };

/** Renvoie le lien du calendrier Tandem. Avec renew, l'ancien lien cesse de fonctionner. */
export async function feedLinks(renew = false): Promise<FeedLinks> {
  const { data, error } = await supabase.rpc('my_feed_token', { p_renew: renew });
  if (error || !data) throw new Error('Lien du calendrier indisponible. Réessaie dans un instant.');
  const path = `${HOST}/functions/v1/agenda?t=${data}`;
  return { https: `https://${path}`, webcal: `webcal://${path}` };
}
