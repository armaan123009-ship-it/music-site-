export type SynthStyle = 'obsidian' | 'cobalt' | 'jade' | 'crimson' | 'violet' | 'silver';

export interface Artist {
  id: string;
  name: string;
  bio: string;
  origin: string;
  monthlyListeners: number;
  verified: boolean;
  accentHex: string;
  accentRgb: [number, number, number];
  avatarImage: string;
  genres: string[];
}

export interface Album {
  id: string;
  title: string;
  artistId: string;
  artistName: string;
  year: number;
  type: 'Album' | 'EP' | 'Single';
  genre: string;
  coverImage: string;
  accentHex: string;
  accentRgb: [number, number, number];
  label: string;
  description: string;
}

export interface Track {
  id: string;
  title: string;
  artistId: string;
  artistName: string;
  albumId: string;
  albumTitle: string;
  coverImage: string;
  durationSec: number;
  bpm: number;
  musicalKey: string;
  genre: string;
  plays: number;
  accentHex: string;
  accentRgb: [number, number, number];
  synthStyle: SynthStyle;
  rootMidi: number;
  progression: number[]; // chord semitone offsets
  waveform: OscillatorType;
  energy: number; // 0.25 - 1.0
  audioUrl?: string;
  waveformPeaks?: number[];
  isLocal?: boolean;
}

export interface EditorialCollection {
  id: string;
  title: string;
  subtitle: string;
  coverImage: string;
  accentHex: string;
  trackIds: string[];
}

export const ARTISTS: Artist[] = [
  {
    id: 'koren-hale',
    name: 'Koren Hale',
    bio: 'Sculpting nocturnal analog textures out of modular oscillators, tape saturation, and warm obsidian rooms in Reykjavik.',
    origin: 'Reykjavik',
    monthlyListeners: 2841920,
    verified: true,
    accentHex: '#e88c3a',
    accentRgb: [232, 140, 58],
    avatarImage: '/src/assets/images/album_obsidian_echo_1797928904571.jpg',
    genres: ['Ambient Electronica', 'Downtempo'],
  },
  {
    id: 'toma-vess',
    name: 'Toma Vess',
    bio: 'Architectural deep house and misty dub chords engineered for late-night headphone immersion and concrete spaces.',
    origin: 'Berlin',
    monthlyListeners: 4120650,
    verified: true,
    accentHex: '#4f8df5',
    accentRgb: [79, 141, 245],
    avatarImage: '/src/assets/images/album_cobalt_drift_1797928904358.jpg',
    genres: ['Dub Techno', 'Deep House'],
  },
  {
    id: 'mira-sato',
    name: 'Mira Sato',
    bio: 'Organic electronics blending glasshouse acoustics, muted electric keys, and nocturnal botanical field rhythms.',
    origin: 'Kyoto',
    monthlyListeners: 3654100,
    verified: true,
    accentHex: '#2fd47e',
    accentRgb: [47, 212, 126],
    avatarImage: '/src/assets/images/album_jade_nocturne_1797928903133.jpg',
    genres: ['Organic House', 'Lo-Fi Keys'],
  },
  {
    id: 'nocturn-unit',
    name: 'Nocturn Unit',
    bio: 'Hardware-only synth trio channeling ruby tube warmth, analog drum machines, and crisp polyrhythmic arpeggios.',
    origin: 'Montreal',
    monthlyListeners: 1930480,
    verified: true,
    accentHex: '#e05368',
    accentRgb: [224, 83, 104],
    avatarImage: '/src/assets/images/album_crimson_analog_1797928902971.jpg',
    genres: ['Analog Synth', 'Nu-Disco'],
  },
  {
    id: 'sola-rey',
    name: 'Sola Rey',
    bio: 'Minimalist dusk soundscapes and velvet vocal-less ballads inspired by still coastal horizons and slow cinema.',
    origin: 'Lisbon',
    monthlyListeners: 5218400,
    verified: true,
    accentHex: '#9673f2',
    accentRgb: [150, 115, 242],
    avatarImage: '/src/assets/images/album_violet_horizon_1797928906410.jpg',
    genres: ['Dream Ambient', 'Neo-Classical'],
  },
  {
    id: 'dario-kiel',
    name: 'Dario Kiel',
    bio: 'Precision studio percussion, titanium-clean jazz chords, and high-dynamic-range minimal grooves from Zurich.',
    origin: 'Zurich',
    monthlyListeners: 1489300,
    verified: true,
    accentHex: '#b8c2ce',
    accentRgb: [184, 194, 206],
    avatarImage: '/src/assets/images/album_silver_static_1797928907593.jpg',
    genres: ['Minimal Jazz', 'IDM'],
  },
];

export const ALBUMS: Album[] = [
  {
    id: 'obsidian-echo',
    title: 'Obsidian Echo',
    artistId: 'koren-hale',
    artistName: 'Koren Hale',
    year: 2026,
    type: 'Album',
    genre: 'Ambient Electronica',
    coverImage: '/src/assets/images/album_obsidian_echo_1797928904571.jpg',
    accentHex: '#e88c3a',
    accentRgb: [232, 140, 58],
    label: 'Velt Pressings',
    description: 'Warm amber harmonics suspended over sculpted sub-bass waves.',
  },
  {
    id: 'cobalt-drift',
    title: 'Cobalt Drift',
    artistId: 'toma-vess',
    artistName: 'Toma Vess',
    year: 2026,
    type: 'Album',
    genre: 'Dub Techno',
    coverImage: '/src/assets/images/album_cobalt_drift_1797928904358.jpg',
    accentHex: '#4f8df5',
    accentRgb: [79, 141, 245],
    label: 'Monolith Audio',
    description: 'Echoing concrete arches translated into hypnotic twilight pulse.',
  },
  {
    id: 'jade-nocturne',
    title: 'Jade Nocturne',
    artistId: 'mira-sato',
    artistName: 'Mira Sato',
    year: 2025,
    type: 'Album',
    genre: 'Organic House',
    coverImage: '/src/assets/images/album_jade_nocturne_1797928903133.jpg',
    accentHex: '#2fd47e',
    accentRgb: [47, 212, 126],
    label: 'Glasshouse Records',
    description: 'Midnight conservatory chords drenched in delicate emerald warmth.',
  },
  {
    id: 'crimson-analog',
    title: 'Crimson Analog',
    artistId: 'nocturn-unit',
    artistName: 'Nocturn Unit',
    year: 2026,
    type: 'EP',
    genre: 'Analog Synth',
    coverImage: '/src/assets/images/album_crimson_analog_1797928902971.jpg',
    accentHex: '#e05368',
    accentRgb: [224, 83, 104],
    label: 'Patchbay Club',
    description: 'Live-tracked modular sequences pulsing through crimson tube saturation.',
  },
  {
    id: 'violet-horizon',
    title: 'Violet Horizon',
    artistId: 'sola-rey',
    artistName: 'Sola Rey',
    year: 2025,
    type: 'Album',
    genre: 'Dream Ambient',
    coverImage: '/src/assets/images/album_violet_horizon_1797928906410.jpg',
    accentHex: '#9673f2',
    accentRgb: [150, 115, 242],
    label: 'Stillwater Editions',
    description: 'Serene oceanic reflections scored for late-hour focus and stillness.',
  },
  {
    id: 'silver-static',
    title: 'Silver Static',
    artistId: 'dario-kiel',
    artistName: 'Dario Kiel',
    year: 2026,
    type: 'EP',
    genre: 'Minimal Jazz',
    coverImage: '/src/assets/images/album_silver_static_1797928907593.jpg',
    accentHex: '#b8c2ce',
    accentRgb: [184, 194, 206],
    label: 'Zurich Reference',
    description: 'Crisp studio transients and brushed metallic grooves for reference monitors.',
  },
];

export const TRACKS: Track[] = [
  // Obsidian Echo
  {
    id: 'amber-refraction',
    title: 'Amber Refraction',
    artistId: 'koren-hale',
    artistName: 'Koren Hale',
    albumId: 'obsidian-echo',
    albumTitle: 'Obsidian Echo',
    coverImage: '/src/assets/images/album_obsidian_echo_1797928904571.jpg',
    durationSec: 224,
    bpm: 92,
    musicalKey: 'D min',
    genre: 'Ambient Electronica',
    plays: 1428190,
    accentHex: '#e88c3a',
    accentRgb: [232, 140, 58],
    synthStyle: 'obsidian',
    rootMidi: 50,
    progression: [0, -4, -2, -5],
    waveform: 'triangle',
    energy: 0.62,
  },
  {
    id: 'basalt-pulse',
    title: 'Basalt Pulse',
    artistId: 'koren-hale',
    artistName: 'Koren Hale',
    albumId: 'obsidian-echo',
    albumTitle: 'Obsidian Echo',
    coverImage: '/src/assets/images/album_obsidian_echo_1797928904571.jpg',
    durationSec: 248,
    bpm: 104,
    musicalKey: 'F min',
    genre: 'Downtempo',
    plays: 982340,
    accentHex: '#e88c3a',
    accentRgb: [232, 140, 58],
    synthStyle: 'obsidian',
    rootMidi: 53,
    progression: [0, -2, -4, 3],
    waveform: 'sawtooth',
    energy: 0.72,
  },
  {
    id: 'warm-kiln',
    title: 'Warm Kiln',
    artistId: 'koren-hale',
    artistName: 'Koren Hale',
    albumId: 'obsidian-echo',
    albumTitle: 'Obsidian Echo',
    coverImage: '/src/assets/images/album_obsidian_echo_1797928904571.jpg',
    durationSec: 196,
    bpm: 84,
    musicalKey: 'A min',
    genre: 'Ambient Electronica',
    plays: 714220,
    accentHex: '#e88c3a',
    accentRgb: [232, 140, 58],
    synthStyle: 'obsidian',
    rootMidi: 45,
    progression: [0, 3, -2, -4],
    waveform: 'sine',
    energy: 0.45,
  },
  // Cobalt Drift
  {
    id: 'concrete-horizon',
    title: 'Concrete Horizon',
    artistId: 'toma-vess',
    artistName: 'Toma Vess',
    albumId: 'cobalt-drift',
    albumTitle: 'Cobalt Drift',
    coverImage: '/src/assets/images/album_cobalt_drift_1797928904358.jpg',
    durationSec: 276,
    bpm: 120,
    musicalKey: 'C min',
    genre: 'Dub Techno',
    plays: 2394110,
    accentHex: '#4f8df5',
    accentRgb: [79, 141, 245],
    synthStyle: 'cobalt',
    rootMidi: 48,
    progression: [0, -5, -2, -4],
    waveform: 'sawtooth',
    energy: 0.84,
  },
  {
    id: 'midnight-colonnade',
    title: 'Midnight Colonnade',
    artistId: 'toma-vess',
    artistName: 'Toma Vess',
    albumId: 'cobalt-drift',
    albumTitle: 'Cobalt Drift',
    coverImage: '/src/assets/images/album_cobalt_drift_1797928904358.jpg',
    durationSec: 232,
    bpm: 118,
    musicalKey: 'G min',
    genre: 'Deep House',
    plays: 1712040,
    accentHex: '#4f8df5',
    accentRgb: [79, 141, 245],
    synthStyle: 'cobalt',
    rootMidi: 55,
    progression: [0, -2, -5, -4],
    waveform: 'triangle',
    energy: 0.78,
  },
  {
    id: 'slate-mist',
    title: 'Slate Mist',
    artistId: 'toma-vess',
    artistName: 'Toma Vess',
    albumId: 'cobalt-drift',
    albumTitle: 'Cobalt Drift',
    coverImage: '/src/assets/images/album_cobalt_drift_1797928904358.jpg',
    durationSec: 210,
    bpm: 110,
    musicalKey: 'E min',
    genre: 'Dub Techno',
    plays: 864190,
    accentHex: '#4f8df5',
    accentRgb: [79, 141, 245],
    synthStyle: 'cobalt',
    rootMidi: 52,
    progression: [0, -4, 3, -2],
    waveform: 'sine',
    energy: 0.65,
  },
  // Jade Nocturne
  {
    id: 'ribbed-glass',
    title: 'Ribbed Glass',
    artistId: 'mira-sato',
    artistName: 'Mira Sato',
    albumId: 'jade-nocturne',
    albumTitle: 'Jade Nocturne',
    coverImage: '/src/assets/images/album_jade_nocturne_1797928903133.jpg',
    durationSec: 218,
    bpm: 98,
    musicalKey: 'A min',
    genre: 'Organic House',
    plays: 2948510,
    accentHex: '#2fd47e',
    accentRgb: [47, 212, 126],
    synthStyle: 'jade',
    rootMidi: 45,
    progression: [0, 5, 3, -2],
    waveform: 'triangle',
    energy: 0.66,
  },
  {
    id: 'greenhouse-rain',
    title: 'Greenhouse Rain',
    artistId: 'mira-sato',
    artistName: 'Mira Sato',
    albumId: 'jade-nocturne',
    albumTitle: 'Jade Nocturne',
    coverImage: '/src/assets/images/album_jade_nocturne_1797928903133.jpg',
    durationSec: 184,
    bpm: 88,
    musicalKey: 'E min',
    genre: 'Lo-Fi Keys',
    plays: 1621000,
    accentHex: '#2fd47e',
    accentRgb: [47, 212, 126],
    synthStyle: 'jade',
    rootMidi: 52,
    progression: [0, -5, -7, -2],
    waveform: 'sine',
    energy: 0.48,
  },
  {
    id: 'fern-shadow',
    title: 'Fern Shadow',
    artistId: 'mira-sato',
    artistName: 'Mira Sato',
    albumId: 'jade-nocturne',
    albumTitle: 'Jade Nocturne',
    coverImage: '/src/assets/images/album_jade_nocturne_1797928903133.jpg',
    durationSec: 242,
    bpm: 108,
    musicalKey: 'C# min',
    genre: 'Organic House',
    plays: 932150,
    accentHex: '#2fd47e',
    accentRgb: [47, 212, 126],
    synthStyle: 'jade',
    rootMidi: 49,
    progression: [0, -4, -2, -5],
    waveform: 'triangle',
    energy: 0.7,
  },
  // Crimson Analog
  {
    id: 'patchbay-heat',
    title: 'Patchbay Heat',
    artistId: 'nocturn-unit',
    artistName: 'Nocturn Unit',
    albumId: 'crimson-analog',
    albumTitle: 'Crimson Analog',
    coverImage: '/src/assets/images/album_crimson_analog_1797928902971.jpg',
    durationSec: 204,
    bpm: 124,
    musicalKey: 'B min',
    genre: 'Analog Synth',
    plays: 1580440,
    accentHex: '#e05368',
    accentRgb: [224, 83, 104],
    synthStyle: 'crimson',
    rootMidi: 47,
    progression: [0, -2, -4, -5],
    waveform: 'sawtooth',
    energy: 0.92,
  },
  {
    id: 'ruby-oscillator',
    title: 'Ruby Oscillator',
    artistId: 'nocturn-unit',
    artistName: 'Nocturn Unit',
    albumId: 'crimson-analog',
    albumTitle: 'Crimson Analog',
    coverImage: '/src/assets/images/album_crimson_analog_1797928902971.jpg',
    durationSec: 229,
    bpm: 122,
    musicalKey: 'D min',
    genre: 'Nu-Disco',
    plays: 1120980,
    accentHex: '#e05368',
    accentRgb: [224, 83, 104],
    synthStyle: 'crimson',
    rootMidi: 50,
    progression: [0, 3, -4, -2],
    waveform: 'sawtooth',
    energy: 0.88,
  },
  {
    id: 'anodized-echo',
    title: 'Anodized Echo',
    artistId: 'nocturn-unit',
    artistName: 'Nocturn Unit',
    albumId: 'crimson-analog',
    albumTitle: 'Crimson Analog',
    coverImage: '/src/assets/images/album_crimson_analog_1797928902971.jpg',
    durationSec: 192,
    bpm: 116,
    musicalKey: 'F# min',
    genre: 'Analog Synth',
    plays: 641230,
    accentHex: '#e05368',
    accentRgb: [224, 83, 104],
    synthStyle: 'crimson',
    rootMidi: 42,
    progression: [0, -2, 3, -5],
    waveform: 'square',
    energy: 0.82,
  },
  // Violet Horizon
  {
    id: 'still-meridian',
    title: 'Still Meridian',
    artistId: 'sola-rey',
    artistName: 'Sola Rey',
    albumId: 'violet-horizon',
    albumTitle: 'Violet Horizon',
    coverImage: '/src/assets/images/album_violet_horizon_1797928906410.jpg',
    durationSec: 268,
    bpm: 76,
    musicalKey: 'Ab maj',
    genre: 'Dream Ambient',
    plays: 3421800,
    accentHex: '#9673f2',
    accentRgb: [150, 115, 242],
    synthStyle: 'violet',
    rootMidi: 44,
    progression: [0, 5, 7, 3],
    waveform: 'sine',
    energy: 0.36,
  },
  {
    id: 'plum-tide',
    title: 'Plum Tide',
    artistId: 'sola-rey',
    artistName: 'Sola Rey',
    albumId: 'violet-horizon',
    albumTitle: 'Violet Horizon',
    coverImage: '/src/assets/images/album_violet_horizon_1797928906410.jpg',
    durationSec: 236,
    bpm: 82,
    musicalKey: 'Eb maj',
    genre: 'Neo-Classical',
    plays: 2104550,
    accentHex: '#9673f2',
    accentRgb: [150, 115, 242],
    synthStyle: 'violet',
    rootMidi: 51,
    progression: [0, -3, -5, 2],
    waveform: 'triangle',
    energy: 0.42,
  },
  {
    id: 'dusk-mirror',
    title: 'Dusk Mirror',
    artistId: 'sola-rey',
    artistName: 'Sola Rey',
    albumId: 'violet-horizon',
    albumTitle: 'Violet Horizon',
    coverImage: '/src/assets/images/album_violet_horizon_1797928906410.jpg',
    durationSec: 201,
    bpm: 80,
    musicalKey: 'Bb maj',
    genre: 'Dream Ambient',
    plays: 1298710,
    accentHex: '#9673f2',
    accentRgb: [150, 115, 242],
    synthStyle: 'violet',
    rootMidi: 46,
    progression: [0, 4, 7, 5],
    waveform: 'sine',
    energy: 0.38,
  },
  // Silver Static
  {
    id: 'brushed-platter',
    title: 'Brushed Platter',
    artistId: 'dario-kiel',
    artistName: 'Dario Kiel',
    albumId: 'silver-static',
    albumTitle: 'Silver Static',
    coverImage: '/src/assets/images/album_silver_static_1797928907593.jpg',
    durationSec: 214,
    bpm: 112,
    musicalKey: 'G min',
    genre: 'Minimal Jazz',
    plays: 1094200,
    accentHex: '#b8c2ce',
    accentRgb: [184, 194, 206],
    synthStyle: 'silver',
    rootMidi: 55,
    progression: [0, 5, -2, 3],
    waveform: 'triangle',
    energy: 0.68,
  },
  {
    id: 'optical-ring',
    title: 'Optical Ring',
    artistId: 'dario-kiel',
    artistName: 'Dario Kiel',
    albumId: 'silver-static',
    albumTitle: 'Silver Static',
    coverImage: '/src/assets/images/album_silver_static_1797928907593.jpg',
    durationSec: 245,
    bpm: 102,
    musicalKey: 'D min',
    genre: 'IDM',
    plays: 782940,
    accentHex: '#b8c2ce',
    accentRgb: [184, 194, 206],
    synthStyle: 'silver',
    rootMidi: 50,
    progression: [0, -5, -2, 3],
    waveform: 'sine',
    energy: 0.58,
  },
  {
    id: 'quartz-clock',
    title: 'Quartz Clock',
    artistId: 'dario-kiel',
    artistName: 'Dario Kiel',
    albumId: 'silver-static',
    albumTitle: 'Silver Static',
    coverImage: '/src/assets/images/album_silver_static_1797928907593.jpg',
    durationSec: 189,
    bpm: 115,
    musicalKey: 'F min',
    genre: 'Minimal Jazz',
    plays: 534110,
    accentHex: '#b8c2ce',
    accentRgb: [184, 194, 206],
    synthStyle: 'silver',
    rootMidi: 53,
    progression: [0, -4, -7, -2],
    waveform: 'triangle',
    energy: 0.71,
  },
];

export const EDITORIAL_COLLECTIONS: EditorialCollection[] = [
  {
    id: 'late-studio-hours',
    title: 'Late Studio Hours',
    subtitle: 'Warm analog pads and hypnotic midnight percussion.',
    coverImage: '/src/assets/images/album_obsidian_echo_1797928904571.jpg',
    accentHex: '#e88c3a',
    trackIds: ['amber-refraction', 'ribbed-glass', 'still-meridian', 'concrete-horizon', 'brushed-platter'],
  },
  {
    id: 'reference-monitors',
    title: 'Reference Monitors',
    subtitle: 'Crisp high-dynamic-range grooves calibrated for EQ tuning.',
    coverImage: '/src/assets/images/album_silver_static_1797928907593.jpg',
    accentHex: '#b8c2ce',
    trackIds: ['brushed-platter', 'patchbay-heat', 'concrete-horizon', 'optical-ring', 'ruby-oscillator'],
  },
  {
    id: 'deep-focus-dusk',
    title: 'Deep Focus Dusk',
    subtitle: 'Minimal ambient architecture for uninterrupted sessions.',
    coverImage: '/src/assets/images/album_violet_horizon_1797928906410.jpg',
    accentHex: '#9673f2',
    trackIds: ['still-meridian', 'warm-kiln', 'greenhouse-rain', 'plum-tide', 'slate-mist'],
  },
  {
    id: 'after-hours-pulse',
    title: 'After Hours Pulse',
    subtitle: 'Deep house and hardware synth momentum.',
    coverImage: '/src/assets/images/album_crimson_analog_1797928902971.jpg',
    accentHex: '#e05368',
    trackIds: ['patchbay-heat', 'concrete-horizon', 'midnight-colonnade', 'ruby-oscillator', 'fern-shadow'],
  },
];

export const GENRES = [
  'All',
  'Ambient Electronica',
  'Dub Techno',
  'Organic House',
  'Analog Synth',
  'Dream Ambient',
  'Minimal Jazz',
  'Downtempo',
  'Deep House',
  'Lo-Fi Keys',
  'Nu-Disco',
  'Neo-Classical',
  'IDM',
];

export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem.toString().padStart(2, '0')}`;
}

export function formatCompactNumber(num: number): string {
  return num.toLocaleString('en-US');
}

export function generateFallbackWaveform(seed: string, bars = 120): number[] {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const peaks: number[] = [];
  for (let i = 0; i < bars; i++) {
    const t = i / Math.max(1, bars - 1);
    const introOutro = Math.min(1, Math.min(t * 7, (1 - t) * 7) + 0.22);
    const macro = 0.52 + 0.28 * Math.sin(t * Math.PI * 5 + (h & 7)) + 0.16 * Math.cos(t * Math.PI * 13);
    h = Math.imul(h ^ (i * 2654435761), 1597334677);
    const jitter = ((h >>> 0) % 1000) / 1000;
    const raw = (macro * 0.7 + jitter * 0.3) * introOutro;
    peaks.push(Math.max(0.14, Math.min(0.96, Number(raw.toFixed(3)))));
  }
  return peaks;
}
