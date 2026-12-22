import type { SynthStyle, Track } from '../data/catalog';
import type { LyricLine } from '../data/trackDetails';

export const PRODUCTION_BACKEND_URL = 'https://music-backend-api-9cg6.onrender.com';

export function getApiBase(): string {
  const envUrl = (import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_API_URL;
  if (envUrl && envUrl.trim()) {
    return envUrl.trim().replace(/\/$/, '');
  }

  if (typeof window !== 'undefined') {
    const host = window.location.hostname;
    const port = window.location.port;
    const isLocalhost = host === 'localhost' || host === '127.0.0.1';
    if (isLocalhost && (port === '3000' || port === '4321' || port === '5173')) {
      return 'http://127.0.0.1:5000';
    }
    if (host.endsWith('.vercel.app')) {
      return '';
    }
  }

  return PRODUCTION_BACKEND_URL;
}

export const API_BASE = getApiBase();

const ACCENT_PALETTE: Array<{ hex: string; rgb: [number, number, number]; synth: SynthStyle }> = [
  { hex: '#1ed760', rgb: [30, 215, 96], synth: 'jade' },
  { hex: '#5494ff', rgb: [84, 148, 255], synth: 'cobalt' },
  { hex: '#f09441', rgb: [240, 148, 65], synth: 'obsidian' },
  { hex: '#f0628c', rgb: [240, 98, 140], synth: 'crimson' },
  { hex: '#a97cff', rgb: [169, 124, 255], synth: 'violet' },
  { hex: '#c7d3e3', rgb: [199, 211, 227], synth: 'silver' },
];

const remoteTrackRegistry = new Map<string, Track>();

function loadRegistryFromStorage(): void {
  if (typeof window === 'undefined') return;
  try {
    const raw = localStorage.getItem('velt_remote_tracks_v1');
    if (!raw) return;
    const arr = JSON.parse(raw) as Track[];
    if (Array.isArray(arr)) {
      for (const t of arr) {
        if (t?.id) remoteTrackRegistry.set(t.id, t);
      }
    }
  } catch {
    // ignore storage errors
  }
}

function saveRegistryToStorage(): void {
  if (typeof window === 'undefined') return;
  try {
    const list = Array.from(remoteTrackRegistry.values()).slice(-120);
    localStorage.setItem('velt_remote_tracks_v1', JSON.stringify(list));
  } catch {
    // ignore storage errors
  }
}

loadRegistryFromStorage();

export function registerRemoteTracks(tracks: Track[]): void {
  let changed = false;
  for (const t of tracks) {
    if (t?.id) {
      remoteTrackRegistry.set(t.id, t);
      changed = true;
    }
  }
  if (changed) saveRegistryToStorage();
}

export function getRemoteTrackById(id: string): Track | undefined {
  return remoteTrackRegistry.get(id);
}

function hashString(str: string): number {
  let h = 0;
  for (let i = 0; i < str.length; i++) {
    h = (h * 31 + str.charCodeAt(i)) | 0;
  }
  return Math.abs(h);
}

function parseDurationToSec(raw?: string | number): number {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) return Math.round(raw);
  if (!raw || typeof raw !== 'string') return 210;
  const parts = raw.trim().split(':').map((p) => parseInt(p, 10));
  if (parts.some((n) => Number.isNaN(n))) return 210;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return 210;
}

function generatePeaks(seed: string, count = 96): number[] {
  let h = hashString(seed) || 1337;
  const peaks: number[] = [];
  for (let i = 0; i < count; i++) {
    h = (h * 1664525 + 1013904223) >>> 0;
    const base = 0.25 + ((h % 70) / 100);
    peaks.push(Number(base.toFixed(2)));
  }
  return peaks;
}

export interface BackendRawTrack {
  id: string;
  title?: string;
  artist?: string;
  artistId?: string;
  image?: string;
  artwork?: string;
  duration?: string | number;
  album?: string;
  genre?: string;
}

export function mapBackendTrack(raw: BackendRawTrack): Track {
  const id = String(raw.id || '').trim();
  const h = hashString(id || raw.title || 'velt');
  const palette = ACCENT_PALETTE[h % ACCENT_PALETTE.length];
  const coverImage =
    raw.image ||
    raw.artwork ||
    (id ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : '/src/assets/images/album_obsidian_echo_1797928904571.jpg');

  const track: Track = {
    id,
    title: (raw.title || 'Untitled Track').trim(),
    artistId: raw.artistId || 'koren-hale',
    artistName: (raw.artist || 'Unknown Artist').trim(),
    albumId: 'obsidian-echo',
    albumTitle: raw.album || 'Live Stream',
    coverImage,
    durationSec: parseDurationToSec(raw.duration),
    bpm: 92 + (h % 46),
    musicalKey: ['A min', 'C maj', 'F# min', 'D min', 'G maj', 'E min'][h % 6],
    genre: raw.genre || 'Streaming',
    plays: 1200000 + (h % 9500000),
    accentHex: palette.hex,
    accentRgb: palette.rgb,
    synthStyle: palette.synth,
    rootMidi: 48,
    progression: [0, 3, 7, 5],
    waveform: 'sine',
    energy: 0.72,
    audioUrl: `${API_BASE}/play/${encodeURIComponent(id)}`,
    waveformPeaks: generatePeaks(id),
  };

  return track;
}

export interface HomeSection {
  title: string;
  items: Track[];
}

export async function fetchHomeSections(): Promise<HomeSection[]> {
  try {
    const res = await fetch(`${API_BASE}/api/home`);
    if (!res.ok) return [];
    const data = (await res.json()) as Array<{ title?: string; items?: BackendRawTrack[] }>;
    if (!Array.isArray(data)) return [];
    const sections = data
      .filter((s) => Array.isArray(s.items) && s.items.length > 0)
      .map((s) => {
        const items = (s.items || []).filter((it) => it && it.id).map(mapBackendTrack);
        registerRemoteTracks(items);
        return {
          title: s.title || 'Recommended',
          items,
        };
      });
    return sections;
  } catch {
    return [];
  }
}

export async function searchBackendTracks(query: string): Promise<Track[]> {
  const q = query.trim();
  if (!q) return [];
  try {
    const res = await fetch(`${API_BASE}/api/search?q=${encodeURIComponent(q)}`);
    if (!res.ok) return [];
    const data = (await res.json()) as BackendRawTrack[];
    if (!Array.isArray(data)) return [];
    const mapped = data.filter((t) => t && t.id).map(mapBackendTrack);
    registerRemoteTracks(mapped);
    return mapped;
  } catch {
    return [];
  }
}

export function parseLrcToLines(rawLyrics: string, totalDurationSec = 210): LyricLine[] {
  const lines = rawLyrics.split('\n');
  const out: LyricLine[] = [];
  const regex = /\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]/g;
  for (const raw of lines) {
    const matches = [...raw.matchAll(regex)];
    if (!matches.length) continue;
    const text = raw.replace(regex, '').trim();
    for (const m of matches) {
      const min = parseInt(m[1], 10);
      const sec = parseInt(m[2], 10);
      const ms = m[3] ? parseInt(m[3].padEnd(3, '0'), 10) : 0;
      out.push({ timeSec: min * 60 + sec + ms / 1000, text: text || '♪' });
    }
  }
  if (out.length > 0) {
    return out.sort((a, b) => a.timeSec - b.timeSec);
  }

  // Fallback for plain unsynced lyrics: distribute evenly across track duration
  const plain = lines.map((l) => l.trim()).filter(Boolean);
  if (plain.length === 0) return [];
  const step = Math.max(2.5, (totalDurationSec - 10) / plain.length);
  return plain.map((text, idx) => ({
    timeSec: Math.round(4 + idx * step),
    text,
  }));
}

const lyricsCache = new Map<string, LyricLine[]>();

export async function fetchBackendLyrics(track: Track): Promise<LyricLine[]> {
  if (!track?.id || track.isLocal) return [];
  if (lyricsCache.has(track.id)) return lyricsCache.get(track.id)!;
  try {
    const params = new URLSearchParams({
      title: track.title || '',
      artist: track.artistName || '',
    });
    const res = await fetch(`${API_BASE}/api/lyrics/${encodeURIComponent(track.id)}?${params.toString()}`);
    if (!res.ok) return [];
    const data = (await res.json()) as { lyrics?: string; duration?: number };
    if (!data?.lyrics || data.lyrics === 'No lyrics found.') return [];
    const parsed = parseLrcToLines(data.lyrics, data.duration || track.durationSec);
    if (parsed.length > 0) {
      lyricsCache.set(track.id, parsed);
    }
    return parsed;
  } catch {
    return [];
  }
}

const prefetchedIds = new Set<string>();

export async function prefetchTrackIds(ids: string[]): Promise<void> {
  const clean = ids.filter((id) => id && !prefetchedIds.has(id)).slice(0, 8);
  if (clean.length === 0) return;
  clean.forEach((id) => prefetchedIds.add(id));
  try {
    await fetch(`${API_BASE}/api/prefetch`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ids: clean }),
    });
  } catch {
    // non-fatal warmup
  }
}

export function getDownloadUrl(track: Track): string {
  return `${API_BASE}/api/download/${encodeURIComponent(track.id)}?title=${encodeURIComponent(track.title || 'audio')}`;
}

export interface StudioAccountResult {
  success: boolean;
  user?: {
    uid: string;
    username: string;
    email: string;
  };
  error?: string;
}

export async function registerAccount(
  username: string,
  email: string,
  password: string,
): Promise<StudioAccountResult> {
  try {
    const res = await fetch(`${API_BASE}/api/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: username.trim(), email: email.trim(), password }),
    });
    const data = (await res.json().catch(() => ({}))) as {
      success?: boolean;
      error?: string;
      user?: { username: string; email: string };
    };
    if (!res.ok || !data.success || !data.user) {
      return { success: false, error: data.error || `Sign up failed (${res.status})` };
    }
    return {
      success: true,
      user: {
        uid: `studio_${data.user.username.toLowerCase()}`,
        username: data.user.username,
        email: data.user.email,
      },
    };
  } catch {
    return { success: false, error: 'Unable to reach auth server. Try again in a moment.' };
  }
}

export async function loginAccount(
  usernameOrEmail: string,
  password: string,
): Promise<StudioAccountResult> {
  try {
    const res = await fetch(`${API_BASE}/api/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: usernameOrEmail.trim(), password }),
    });
    const data = (await res.json().catch(() => ({}))) as {
      success?: boolean;
      error?: string;
      user?: { username: string; email: string };
    };
    if (!res.ok || !data.success || !data.user) {
      return { success: false, error: data.error || `Sign in failed (${res.status})` };
    }
    return {
      success: true,
      user: {
        uid: `studio_${data.user.username.toLowerCase()}`,
        username: data.user.username,
        email: data.user.email,
      },
    };
  } catch {
    return { success: false, error: 'Unable to reach auth server. Try again in a moment.' };
  }
}
