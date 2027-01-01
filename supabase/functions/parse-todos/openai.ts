// Appel à OpenAI, isolé dans ce fichier. Secret attendu : OPENAI_API_KEY (optionnel : OPENAI_MODEL).
// Du moins cher au plus ancien : on prend le premier que le compte accepte.
const MODELS = ['gpt-6-luna', 'gpt-5-nano', 'gpt-4.1-mini', 'gpt-4o-mini'];

/** Vrai si une clé est configurée. Sans clé, l'app utilise le classement par mots-clés. */
export const hasOpenAI = () => !!Deno.env.get('OPENAI_API_KEY');

/** `image` : une photo en data URL (JPEG), lue par le modèle en plus du texte. */
export async function askOpenAI(system: string, user: string, image?: string): Promise<string> {
  const apiKey = Deno.env.get('OPENAI_API_KEY');
  const forced = Deno.env.get('OPENAI_MODEL');
  const models = forced ? [forced] : MODELS;
  let lastError = 'aucun modèle disponible';
  for (const model of models) {
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: system },
          {
            role: 'user',
            content: image ? [{ type: 'text', text: user }, { type: 'image_url', image_url: { url: image } }] : user,
          },
        ],
      }),
      signal: AbortSignal.timeout(45000),
    });
    if (res.ok) {
      const data = await res.json();
      return data.choices?.[0]?.message?.content ?? '{}';
    }
    lastError = `${model}: ${res.status} ${(await res.text()).slice(0, 200)}`;
    // Modèle inconnu ou non accessible : on essaie le suivant. Autre erreur (clé, quota) : inutile d'insister.
    if (res.status !== 404 && res.status !== 400 && res.status !== 403) break;
  }
  throw new Error(lastError);
}
