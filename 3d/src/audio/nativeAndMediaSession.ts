import type { Track } from '../data/catalog';

export interface NativePlaybackState {
  isPlaying: boolean;
  playWhenReady?: boolean;
  playbackState?: number;
  currentMediaId: string;
  currentIndex: number;
  positionMs: number;
  durationMs: number;
}

interface AndroidBridge {
  isNativePlaybackAvailable?: () => boolean;
  playQueue?: (queueJson: string, startIndex: number, startPositionMs: number) => void;
  play?: () => void;
  pause?: () => void;
  seekTo?: (positionMs: number) => void;
  next?: () => void;
  prev?: () => void;
  setRepeatMode?: (mode: number) => void;
  setShuffleEnabled?: (enabled: boolean) => void;
  setVolume?: (volume: number) => void;
  getPlaybackStateJson?: () => string;
}

export function getAndroidBridge(): AndroidBridge | null {
  if (typeof window === 'undefined') return null;
  const bridge = (window as unknown as { AndroidPlaybackBridge?: AndroidBridge }).AndroidPlaybackBridge;
  if (bridge && typeof bridge.isNativePlaybackAvailable === 'function') {
    try {
      return bridge.isNativePlaybackAvailable() ? bridge : null;
    } catch {
      return null;
    }
  }
  return null;
}

export function readNativeState(): NativePlaybackState | null {
  const bridge = getAndroidBridge();
  if (!bridge?.getPlaybackStateJson) return null;
  try {
    return JSON.parse(bridge.getPlaybackStateJson()) as NativePlaybackState;
  } catch {
    return null;
  }
}

export interface MediaSessionHandlers {
  onPlay: () => void;
  onPause: () => void;
  onNext: () => void;
  onPrev: () => void;
  onSeekTo: (sec: number) => void;
  onSeekRelative: (deltaSec: number) => void;
}

export function bindBrowserMediaSession(handlers: MediaSessionHandlers): void {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
  const ms = navigator.mediaSession;
  const safeSet = (action: MediaSessionAction, fn: MediaSessionActionHandler | null) => {
    try {
      ms.setActionHandler(action, fn);
    } catch {
      // Unsupported action in this browser
    }
  };

  safeSet('play', () => handlers.onPlay());
  safeSet('pause', () => handlers.onPause());
  safeSet('nexttrack', () => handlers.onNext());
  safeSet('previoustrack', () => handlers.onPrev());
  safeSet('seekforward', (details) => handlers.onSeekRelative(details.seekOffset || 10));
  safeSet('seekbackward', (details) => handlers.onSeekRelative(-(details.seekOffset || 10)));
  safeSet('seekto', (details) => {
    if (typeof details.seekTime === 'number' && Number.isFinite(details.seekTime)) {
      handlers.onSeekTo(details.seekTime);
    }
  });
}

export function updateBrowserMediaSessionMetadata(track: Track | null, isPlaying: boolean): void {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator) || !track) return;
  try {
    navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';
    const artworkUrl = track.coverImage?.startsWith('http')
      ? track.coverImage
      : typeof window !== 'undefined' && track.coverImage
        ? `${window.location.origin}${track.coverImage.startsWith('/') ? '' : '/'}${track.coverImage}`
        : undefined;

    navigator.mediaSession.metadata = new MediaMetadata({
      title: track.title || 'Unknown Track',
      artist: track.artistName || 'Unknown Artist',
      album: track.albumTitle || 'MusicSite',
      artwork: artworkUrl
        ? [
            { src: artworkUrl, sizes: '256x256', type: 'image/jpeg' },
            { src: artworkUrl, sizes: '512x512', type: 'image/jpeg' },
          ]
        : [],
    });
  } catch {
    // Ignore unsupported MediaMetadata errors
  }
}

export function updateBrowserMediaSessionPosition(positionSec: number, durationSec: number): void {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
  if (!('setPositionState' in navigator.mediaSession)) return;
  if (!Number.isFinite(durationSec) || durationSec <= 0) return;
  try {
    navigator.mediaSession.setPositionState({
      duration: durationSec,
      position: Math.max(0, Math.min(durationSec, positionSec)),
      playbackRate: 1,
    });
  } catch {
    // Ignore out-of-range position state errors
  }
}
