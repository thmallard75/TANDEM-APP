import { Platform } from 'react-native';

/**
 * Rend la version web installable sur l'écran d'accueil (icône, plein écran, couleur de barre).
 * Les balises sont ajoutées au démarrage, avant que la personne n'ouvre le menu « Sur l'écran d'accueil ».
 */
export function setupPwaHead() {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return;
  const add = (tag: 'link' | 'meta', attrs: Record<string, string>) => {
    const key = attrs.rel ? `link[rel="${attrs.rel}"]` : `meta[name="${attrs.name}"]`;
    if (document.head.querySelector(key)) return;
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
    document.head.appendChild(el);
  };
  add('link', { rel: 'manifest', href: '/manifest.json' });
  add('link', { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' });
  add('meta', { name: 'apple-mobile-web-app-capable', content: 'yes' });
  add('meta', { name: 'mobile-web-app-capable', content: 'yes' });
  add('meta', { name: 'apple-mobile-web-app-title', content: 'Tandem' });
  add('meta', { name: 'apple-mobile-web-app-status-bar-style', content: 'black-translucent' });
  add('meta', { name: 'theme-color', content: '#221A33' });
}
