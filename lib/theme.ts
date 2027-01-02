import { Appearance, Platform } from 'react-native';

export const dark = (() => {
  if (Platform.OS !== 'web') return Appearance.getColorScheme() === 'dark';
  try { return window.localStorage.getItem('tandem.appearance') === 'dark'; }
  catch { return false; }
})();

export const theme = {
  bg: dark ? '#221A33' : '#FAF7F1',
  bgDeep: dark ? '#171126' : '#EAEFEA',
  card: dark ? '#2E2444' : '#FFFFFF',
  cardTint: dark ? '#3A2D55' : '#E6F3ED',
  field: dark ? '#261D3A' : '#F7F8F5',
  line: dark ? '#4A3B66' : '#CBDAD4',
  hairline: dark ? 'rgba(255,220,230,0.09)' : '#DFE7E1',
  ink: dark ? '#FFF7F4' : '#162F30',
  inkSoft: dark ? '#E0D3E3' : '#385254',
  muted: dark ? '#A899BA' : '#586D6D',
  primary: dark ? '#F06880' : '#007566',
  mint: dark ? '#FF8FA3' : '#006E61',
  accent: dark ? '#F8B26A' : '#B4422E',
  peach: dark ? '#F8A070' : '#BC4932',
  primarySoft: dark ? 'rgba(255,143,163,0.15)' : '#DBF2E9',
  accentSoft: dark ? 'rgba(248,178,106,0.17)' : '#FFE7DC',
  sand: dark ? '#F8B26A' : '#BC4932',
  sandDeep: dark ? '#F8B26A' : '#91321F',
  gold: dark ? '#F5C451' : '#906207',
  onGradient: '#191F29',
  primaryDeep: '#142C30',
  // Typo
  display: 'Fraunces_600SemiBold',
  displayItalic: 'Fraunces_500Medium',
  body: 'Inter_400Regular',
  bodyMedium: 'Inter_500Medium',
  bodyBold: 'Inter_700Bold',

  radius: 22,
  radiusSm: 15,
  shadow: {
    shadowColor: '#0B0614',
    shadowOpacity: dark ? 0.22 : 0.055,
    shadowRadius: 22,
    shadowOffset: { width: 0, height: 5 },
    elevation: 2,
  },
};


export const GRADIENT = {
  me: dark ? ['#F06880', '#FF9EAE'] as const : ['#6AD9BF', '#A1ECD2'] as const,
  partner: ['#FF997E', '#FFD3A4'] as const,
  love: dark ? ['#FF93A9', '#FFBA94'] as const : ['#63DABD', '#91E6BE'] as const,
  brand: ['#8AD8CC', '#FFD2AB', '#FFA58B'] as const,
  screen: dark ? ['#34244F', '#221A33'] as const : ['#EFF8F1', '#FAF7F1'] as const,
};
export const CATEGORY_STYLE = {
  sante: { bg: 'rgba(240,104,128,0.16)', fg: dark ? '#F58A9C' : '#264347', label: 'Santé', emoji: '🩺' },
  ecole: { bg: 'rgba(111,168,255,0.16)', fg: dark ? '#8DB9FF' : '#264347', label: 'École', emoji: '🎒' },
  logistique: { bg: 'rgba(248,160,112,0.16)', fg: dark ? '#F8A070' : '#264347', label: 'Logistique', emoji: '🗓️' },
  maison: { bg: 'rgba(98,212,178,0.16)', fg: dark ? '#62D4B2' : '#264347', label: 'Maison', emoji: '🏡' },
  social: { bg: 'rgba(183,156,255,0.16)', fg: dark ? '#C3ADFF' : '#264347', label: 'Social', emoji: '🎈' },
  admin: { bg: 'rgba(198,206,220,0.14)', fg: dark ? '#C6CEDC' : '#264347', label: 'Admin', emoji: '📎' },
} as const;
