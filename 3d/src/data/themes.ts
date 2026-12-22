export type VeltThemeId = 'studio' | 'cobalt' | 'vinyl' | 'velvet' | 'alabaster';
export type VeltStyleId = 'solid' | 'frosted' | 'minimal';

export interface VeltThemeDef {
  id: VeltThemeId;
  name: string;
  subtitle: string;
  mode: 'dark' | 'light';
  bg: string;
  surface: string;
  elevated: string;
  card: string;
  accent: string;
  accentHover: string;
  onAccent: string;
  text: string;
  muted: string;
  subtle: string;
  border: string;
  canvasBgHex: number;
  canvasFloorHex: number;
  canvasFogDensity: number;
  swatches: [string, string, string];
}

export const VELT_THEMES: VeltThemeDef[] = [
  {
    id: 'studio',
    name: 'Studio Obsidian',
    subtitle: 'Near-black charcoal with crisp studio green',
    mode: 'dark',
    bg: '#121212',
    surface: '#181818',
    elevated: '#1f1f1f',
    card: '#252525',
    accent: '#1ed760',
    accentHover: '#3be477',
    onAccent: '#101010',
    text: '#ffffff',
    muted: '#b3b3b3',
    subtle: '#8a8a8a',
    border: 'rgba(255, 255, 255, 0.08)',
    canvasBgHex: 0x0e0e11,
    canvasFloorHex: 0x131317,
    canvasFogDensity: 0.036,
    swatches: ['#121212', '#1f1f1f', '#1ed760'],
  },
  {
    id: 'cobalt',
    name: 'Midnight Cobalt',
    subtitle: 'Deep sapphire studio with electric azure glow',
    mode: 'dark',
    bg: '#0b101b',
    surface: '#111827',
    elevated: '#182236',
    card: '#1e2b42',
    accent: '#5494ff',
    accentHover: '#74a9ff',
    onAccent: '#09111f',
    text: '#f5f8ff',
    muted: '#a7b6d1',
    subtle: '#7889a8',
    border: 'rgba(148, 184, 255, 0.12)',
    canvasBgHex: 0x070b14,
    canvasFloorHex: 0x0d1424,
    canvasFogDensity: 0.038,
    swatches: ['#0b101b', '#182236', '#5494ff'],
  },
  {
    id: 'vinyl',
    name: 'Warm Vinyl',
    subtitle: 'Espresso analog console with amber tube warmth',
    mode: 'dark',
    bg: '#130f0c',
    surface: '#1c1612',
    elevated: '#261e18',
    card: '#2f251e',
    accent: '#f09441',
    accentHover: '#f5aa65',
    onAccent: '#18100a',
    text: '#fff8f2',
    muted: '#c4b1a1',
    subtle: '#937f6e',
    border: 'rgba(255, 211, 173, 0.11)',
    canvasBgHex: 0x0d0907,
    canvasFloorHex: 0x18120e,
    canvasFogDensity: 0.036,
    swatches: ['#130f0c', '#261e18', '#f09441'],
  },
  {
    id: 'velvet',
    name: 'Velvet Rose',
    subtitle: 'Plum mastering suite with rose-gold highlights',
    mode: 'dark',
    bg: '#140d13',
    surface: '#1e141c',
    elevated: '#291b27',
    card: '#332231',
    accent: '#f0628c',
    accentHover: '#f581a3',
    onAccent: '#190a12',
    text: '#fff5f8',
    muted: '#c7afc0',
    subtle: '#947c8e',
    border: 'rgba(255, 194, 218, 0.12)',
    canvasBgHex: 0x0e080d,
    canvasFloorHex: 0x181017,
    canvasFogDensity: 0.036,
    swatches: ['#140d13', '#291b27', '#f0628c'],
  },
  {
    id: 'alabaster',
    name: 'Alabaster Light',
    subtitle: 'Architectural daylight gallery with studio green',
    mode: 'light',
    bg: '#f2f1ec',
    surface: '#ffffff',
    elevated: '#e9e7e0',
    card: '#e1dfd6',
    accent: '#159944',
    accentHover: '#118038',
    onAccent: '#ffffff',
    text: '#141416',
    muted: '#52525a',
    subtle: '#767680',
    border: 'rgba(20, 20, 22, 0.1)',
    canvasBgHex: 0xe6e4dc,
    canvasFloorHex: 0xd9d6cc,
    canvasFogDensity: 0.028,
    swatches: ['#f2f1ec', '#ffffff', '#159944'],
  },
];

export const VELT_STYLES: Array<{ id: VeltStyleId; name: string; description: string }> = [
  { id: 'solid', name: 'Studio Solid', description: 'Elevated matte surfaces with deep studio shadows' },
  { id: 'frosted', name: 'Frosted Rim', description: 'Tactile rim highlights with luminous glass edges' },
  { id: 'minimal', name: 'Minimal Hairline', description: 'Flat architectural panels with crisp thin borders' },
];

export function getThemeDef(id: VeltThemeId): VeltThemeDef {
  return VELT_THEMES.find((t) => t.id === id) || VELT_THEMES[0];
}
