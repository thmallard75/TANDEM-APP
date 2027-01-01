/**
 * Tandem design tokens — une app de couple : nuit prune, rose et abricot.
 * Deux couleurs de personnes, chaudes toutes les deux : rose (toi) et abricot doré (ton ou ta partenaire).
 * Le dégradé « love » (rose → pêche) porte les actions principales.
 * Titres en Fraunces (serif douce et chaleureuse), texte en Inter.
 * Les noms de jetons (mint, primary…) sont gardés pour le code existant ; seules les valeurs changent.
 */
export const theme = {
  // Surfaces
  bg: '#221A33',
  bgDeep: '#171126',
  card: '#2E2444',
  cardTint: '#3A2D55',
  field: '#261D3A',
  line: '#4A3B66',
  hairline: 'rgba(255,220,230,0.09)',

  // Texte
  ink: '#FFF7F4',
  inkSoft: '#E0D3E3',
  muted: '#A899BA',
  onGradient: '#2A1020',

  // Marque
  primary: '#F06880',
  /** Couleur de « toi », des choix actifs et des réussites : rose tendre. */
  mint: '#FF8FA3',
  /** Couleur de ton ou ta partenaire : abricot doré. */
  accent: '#F8B26A',
  peach: '#F8A070',
  primarySoft: 'rgba(255,143,163,0.15)',
  accentSoft: 'rgba(248,178,106,0.17)',
  // Alias conservés pour le code existant
  primaryDeep: '#171126',
  sand: '#F8B26A',
  sandDeep: '#F8B26A',
  gold: '#F5C451',

  // Typo
  display: 'Fraunces_600SemiBold',
  displayItalic: 'Fraunces_500Medium',
  body: 'Inter_400Regular',
  bodyMedium: 'Inter_500Medium',
  bodyBold: 'Inter_700Bold',

  radius: 26,
  radiusSm: 18,
  shadow: {
    shadowColor: '#0B0614',
    shadowOpacity: 0.32,
    shadowRadius: 22,
    shadowOffset: { width: 0, height: 10 },
    elevation: 6,
  },
};

export const GRADIENT = {
  me: ['#F06880', '#FF9EAE'] as const,
  partner: ['#F8A070', '#F5C451'] as const,
  /** Actions principales. */
  love: ['#F06880', '#F8A070'] as const,
  brand: ['#8E4BA8', '#F06880', '#F8A070'] as const,
  screen: ['#34244F', '#221A33'] as const,
};

export const CATEGORY_STYLE = {
  sante: { bg: 'rgba(240,104,128,0.16)', fg: '#F58A9C', label: 'Santé', emoji: '🩺' },
  ecole: { bg: 'rgba(111,168,255,0.16)', fg: '#8DB9FF', label: 'École', emoji: '🎒' },
  logistique: { bg: 'rgba(248,160,112,0.16)', fg: '#F8A070', label: 'Logistique', emoji: '🗓️' },
  maison: { bg: 'rgba(98,212,178,0.16)', fg: '#62D4B2', label: 'Maison', emoji: '🏡' },
  social: { bg: 'rgba(183,156,255,0.16)', fg: '#C3ADFF', label: 'Social', emoji: '🎈' },
  admin: { bg: 'rgba(198,206,220,0.14)', fg: '#C6CEDC', label: 'Admin', emoji: '📎' },
} as const;
