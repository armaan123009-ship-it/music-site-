import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { onAuthStateChanged } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { ALBUMS, TRACKS, type Album, type Track } from '../data/catalog';
import type { LyricLine } from '../data/trackDetails';
import { getThemeDef, type VeltStyleId, type VeltThemeId } from '../data/themes';
import { audioEngine, decodeAudioFile, EQ_PRESETS, type EqSettings, type RoomMode } from '../audio/audioEngine';
import {
  bindBrowserMediaSession,
  getAndroidBridge,
  readNativeState,
  updateBrowserMediaSessionMetadata,
  updateBrowserMediaSessionPosition,
  type NativePlaybackState,
} from '../audio/nativeAndMediaSession';
import {
  fetchBackendLyrics,
  fetchHomeSections,
  loginAccount,
  prefetchTrackIds,
  registerAccount,
  type HomeSection,
} from '../lib/musicApi';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
  signInWithGoogle,
  signOutUser,
  testConnection,
} from '../lib/firebase';

export type VeltRoute =
  | 'home'
  | 'search'
  | 'library'
  | 'playlist'
  | 'artist'
  | 'stage'
  | 'eq'
  | 'studio'
  | 'profile';

export type RepeatMode = 'off' | 'all' | 'one';
export type StageMode = 'focus' | 'crate' | 'karaoke';
export type NoteMood = 'chill' | 'energy' | 'focus' | 'inspo' | 'favorite';

export interface TrackNote {
  id: string;
  ownerId: string;
  trackId: string;
  timeSec: number;
  text: string;
  mood: NoteMood;
  createdAt?: unknown;
}

export interface UserPlaylist {
  id: string;
  ownerId: string;
  title: string;
  description: string;
  coverImage?: string;
  svgCoverId?: string;
  accentHex: string;
  trackIds: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SavedEqPreset {
  id: string;
  ownerId: string;
  name: string;
  bands: [number, number, number, number, number];
  roomMode: RoomMode;
  reverbMix: number;
  stereoPan: number;
}

export interface SavedSvgCover {
  id: string;
  ownerId: string;
  title: string;
  accentHex: string;
  svgMarkup: string;
}

export interface ToastItem {
  id: number;
  message: string;
  tone: 'info' | 'success' | 'warning' | 'error';
}

export interface VeltUser {
  uid: string;
  displayName: string | null;
  email: string | null;
  photoURL: string | null;
  isStudioAccount?: boolean;
}

interface VeltContextValue {
  // Auth
  user: VeltUser | null;
  authReady: boolean;
  signIn: () => Promise<void>;
  signUpWithEmail: (username: string, email: string, password: string) => Promise<boolean>;
  signInWithEmail: (usernameOrEmail: string, password: string) => Promise<boolean>;
  signOut: () => Promise<void>;
  // Routing
  route: VeltRoute;
  routeId: string | null;
  navigate: (route: VeltRoute, id?: string | null) => void;
  goBack: () => void;
  canGoBack: boolean;
  // Theme, Style & Profile
  theme: VeltThemeId;
  uiStyle: VeltStyleId;
  setTheme: (theme: VeltThemeId) => Promise<void>;
  setUiStyle: (style: VeltStyleId) => Promise<void>;
  profileDisplayName: string;
  profileBio: string;
  updateUserProfile: (patch: { displayName?: string; bio?: string }) => Promise<boolean>;
  // Ambient glow
  glowEnabled: boolean;
  toggleGlow: () => Promise<void>;
  focusedAlbum: Album;
  setFocusedAlbum: (album: Album) => void;
  // Playback
  currentTrack: Track;
  queue: Track[];
  isPlaying: boolean;
  progressSec: number;
  volume: number;
  isMuted: boolean;
  shuffle: boolean;
  repeat: RepeatMode;
  localTracks: Track[];
  isImportingAudio: boolean;
  importAudioFiles: (files: FileList | File[]) => Promise<void>;
  removeLocalTrack: (trackId: string) => void;
  playTrack: (track: Track, newQueue?: Track[]) => void;
  togglePlay: () => void;
  nextTrack: () => void;
  prevTrack: () => void;
  seek: (sec: number) => void;
  setVolume: (vol: number) => void;
  toggleMute: () => void;
  toggleShuffle: () => void;
  cycleRepeat: () => void;
  // EQ & Spatial
  eqSettings: EqSettings;
  updateEq: (patch: Partial<EqSettings>) => void;
  applyEqPreset: (preset: EqSettings) => void;
  resetEq: () => void;
  // User data (Firestore)
  playlists: UserPlaylist[];
  likedTrackIds: Set<string>;
  followedArtistIds: Set<string>;
  eqPresets: SavedEqPreset[];
  svgCovers: SavedSvgCover[];
  trackCustomizations: Record<string, LyricLine[]>;
  remoteLyrics: Record<string, LyricLine[]>;
  homeSections: HomeSection[];
  trackNotes: TrackNote[];
  saveCustomLyrics: (trackId: string, lyrics: LyricLine[]) => Promise<boolean>;
  resetCustomLyrics: (trackId: string) => Promise<void>;
  addTrackNote: (trackId: string, timeSec: number, text: string, mood: NoteMood) => Promise<boolean>;
  deleteTrackNote: (noteId: string) => Promise<void>;
  createPlaylist: (title: string, description?: string, initialTrackId?: string) => Promise<string | null>;
  updatePlaylist: (id: string, patch: { title?: string; description?: string; svgCoverId?: string; accentHex?: string; coverImage?: string }) => Promise<void>;
  deletePlaylist: (id: string) => Promise<void>;
  addTrackToPlaylist: (playlistId: string, trackId: string) => Promise<void>;
  removeTrackFromPlaylist: (playlistId: string, trackId: string) => Promise<void>;
  reorderPlaylistTrack: (playlistId: string, fromIndex: number, toIndex: number) => Promise<void>;
  toggleLikeTrack: (trackId: string) => Promise<void>;
  toggleFollowArtist: (artistId: string) => Promise<void>;
  saveEqPreset: (name: string) => Promise<void>;
  deleteEqPreset: (id: string) => Promise<void>;
  saveSvgCover: (title: string, svgMarkup: string, accentHex: string) => Promise<string | null>;
  deleteSvgCover: (id: string) => Promise<void>;
  // Unified stage & UI feedback
  stageOpen: boolean;
  stageMode: StageMode;
  openStage: (mode?: StageMode) => void;
  closeStage: () => void;
  setStageMode: (mode: StageMode) => void;
  musicCardOpen: boolean;
  openMusicCard: () => void;
  closeMusicCard: () => void;
  toggleMusicCard: () => void;
  queueOpen: boolean;
  setQueueOpen: (open: boolean) => void;
  toasts: ToastItem[];
  notify: (message: string, tone?: ToastItem['tone']) => void;
}

const VeltContext = createContext<VeltContextValue | null>(null);

function makeDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${rand}`;
}

export function VeltProvider({ children }: { children: React.ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [studioUser, setStudioUser] = useState<VeltUser | null>(() => {
    try {
      const raw = window.localStorage.getItem('velt_session_user_v1');
      if (raw) return JSON.parse(raw) as VeltUser;
    } catch {
      // ignore
    }
    return null;
  });
  const user: VeltUser | null = useMemo(() => {
    if (firebaseUser) {
      return {
        uid: firebaseUser.uid,
        displayName: firebaseUser.displayName,
        email: firebaseUser.email,
        photoURL: firebaseUser.photoURL,
      };
    }
    return studioUser;
  }, [firebaseUser, studioUser]);
  const [authReady, setAuthReady] = useState(false);

  const [history, setHistory] = useState<Array<{ route: VeltRoute; id: string | null }>>([
    { route: 'home', id: null },
  ]);
  const [historyIndex, setHistoryIndex] = useState(0);
  const currentNav = history[historyIndex];

  const [theme, setThemeState] = useState<VeltThemeId>(() => {
    try {
      const saved = window.localStorage.getItem('velt_theme') as VeltThemeId | null;
      if (saved && ['studio', 'cobalt', 'vinyl', 'velvet', 'alabaster'].includes(saved)) return saved;
    } catch {
      // ignore storage errors
    }
    return 'studio';
  });
  const [uiStyle, setUiStyleState] = useState<VeltStyleId>(() => {
    try {
      const saved = window.localStorage.getItem('velt_style') as VeltStyleId | null;
      if (saved && ['solid', 'frosted', 'minimal'].includes(saved)) return saved;
    } catch {
      // ignore storage errors
    }
    return 'solid';
  });
  const [profileDisplayName, setProfileDisplayName] = useState('');
  const [profileBio, setProfileBio] = useState('');

  const [glowEnabled, setGlowEnabled] = useState(true);
  const [focusedAlbum, setFocusedAlbumState] = useState<Album>(ALBUMS[0]);

  const [currentTrack, setCurrentTrack] = useState<Track>(TRACKS[0]);
  const [queue, setQueue] = useState<Track[]>(TRACKS);
  const [isPlaying, setIsPlaying] = useState(false);
  const [progressSec, setProgressSec] = useState(0);
  const [volume, setVolumeState] = useState(0.72);
  const prevVolumeRef = useRef(0.72);
  const [shuffle, setShuffle] = useState(false);
  const [repeat, setRepeat] = useState<RepeatMode>('all');
  const [localTracks, setLocalTracks] = useState<Track[]>([]);
  const [homeSections, setHomeSections] = useState<HomeSection[]>([]);
  const [remoteLyrics, setRemoteLyrics] = useState<Record<string, LyricLine[]>>({});
  const [isImportingAudio, setIsImportingAudio] = useState(false);
  const localUrlsRef = useRef<Set<string>>(new Set());

  const [stageOpen, setStageOpen] = useState(false);
  const [stageMode, setStageMode] = useState<StageMode>('focus');
  const [queueOpen, setQueueOpen] = useState(false);

  const openStage = useCallback((mode: StageMode = 'focus') => {
    setStageMode(mode);
    setStageOpen(true);
  }, []);
  const closeStage = useCallback(() => setStageOpen(false), []);

  const openMusicCard = useCallback(() => openStage('focus'), [openStage]);
  const closeMusicCard = useCallback(() => setStageOpen(false), []);
  const toggleMusicCard = useCallback(() => {
    setStageOpen((open) => {
      if (open && stageMode === 'focus') return false;
      setStageMode('focus');
      return true;
    });
  }, [stageMode]);

  const [eqSettings, setEqSettings] = useState<EqSettings>({ ...EQ_PRESETS[0].settings });

  const [playlists, setPlaylists] = useState<UserPlaylist[]>([]);
  const [likedTrackIds, setLikedTrackIds] = useState<Set<string>>(new Set());
  const [followedArtistIds, setFollowedArtistIds] = useState<Set<string>>(new Set());
  const [eqPresets, setEqPresets] = useState<SavedEqPreset[]>([]);
  const [svgCovers, setSvgCovers] = useState<SavedSvgCover[]>([]);
  const [trackCustomizations, setTrackCustomizations] = useState<Record<string, LyricLine[]>>({});
  const [trackNotes, setTrackNotes] = useState<TrackNote[]>([]);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const toastSeq = useRef(0);
  const notify = useCallback((message: string, tone: ToastItem['tone'] = 'info') => {
    const id = ++toastSeq.current;
    setToasts((prev) => [...prev.slice(-3), { id, message, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3400);
  }, []);

  // Boot connection probe & auth listener
  useEffect(() => {
    testConnection();
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setFirebaseUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        try {
          const profileRef = doc(db, 'users', nextUser.uid);
          const snap = await getDoc(profileRef);
          if (!snap.exists()) {
            const initialName = (nextUser.displayName || 'Velt Listener').slice(0, 80);
            setProfileDisplayName(initialName);
            setProfileBio('');
            await setDoc(profileRef, {
              uid: nextUser.uid,
              displayName: initialName,
              photoURL: (nextUser.photoURL || '').slice(0, 512),
              bio: '',
              theme,
              uiStyle,
              glowEnabled: true,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          } else {
            const data = snap.data();
            if (typeof data.glowEnabled === 'boolean') setGlowEnabled(data.glowEnabled);
            if (typeof data.displayName === 'string' && data.displayName.trim()) {
              setProfileDisplayName(data.displayName);
            } else {
              setProfileDisplayName(nextUser.displayName || 'Velt Listener');
            }
            if (typeof data.bio === 'string') setProfileBio(data.bio);
            if (
              typeof data.theme === 'string' &&
              ['studio', 'cobalt', 'vinyl', 'velvet', 'alabaster'].includes(data.theme)
            ) {
              setThemeState(data.theme as VeltThemeId);
            }
            if (
              typeof data.uiStyle === 'string' &&
              ['solid', 'frosted', 'minimal'].includes(data.uiStyle)
            ) {
              setUiStyleState(data.uiStyle as VeltStyleId);
            }
          }
        } catch (err) {
          console.warn('Profile sync skipped:', err);
        }
      } else {
        setProfileDisplayName('');
        setProfileBio('');
        setPlaylists([]);
        setLikedTrackIds(new Set());
        setFollowedArtistIds(new Set());
        setEqPresets([]);
        setSvgCovers([]);
        setTrackCustomizations({});
        setTrackNotes([]);
      }
    });
    return () => unsub();
  }, []);

  // Apply theme & UI surface style attributes globally (and sync mobile status-bar theme-color)
  useEffect(() => {
    const root = document.documentElement;
    const def = getThemeDef(theme);
    root.setAttribute('data-theme', theme);
    root.setAttribute('data-style', uiStyle);
    root.classList.toggle('dark', def.mode === 'dark');
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', def.bg);
    }
    try {
      window.localStorage.setItem('velt_theme', theme);
      window.localStorage.setItem('velt_style', uiStyle);
    } catch {
      // ignore storage errors
    }
  }, [theme, uiStyle]);

  // Dynamic ambient glow CSS variables
  useEffect(() => {
    const root = document.documentElement;
    const def = getThemeDef(theme);
    const rgb = glowEnabled ? focusedAlbum.accentRgb : [30, 215, 96];
    const hex = glowEnabled ? focusedAlbum.accentHex : def.accent;
    root.style.setProperty('--accent-dynamic-r', String(rgb[0]));
    root.style.setProperty('--accent-dynamic-g', String(rgb[1]));
    root.style.setProperty('--accent-dynamic-b', String(rgb[2]));
    root.style.setProperty('--accent-dynamic-hex', hex);
  }, [focusedAlbum, glowEnabled, theme]);

  // Firestore live listeners gated on authReady && user.uid
  const uid = user?.uid;
  useEffect(() => {
    if (!authReady || !uid) return;

    const unsubs: Array<() => void> = [];

    const plQuery = query(collection(db, 'playlists'), where('ownerId', '==', uid), limit(50));
    unsubs.push(
      onSnapshot(
        plQuery,
        (snap) => {
          const items: UserPlaylist[] = snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<UserPlaylist, 'id'>),
          }));
          setPlaylists(items);
        },
        (error) => handleFirestoreError(error, OperationType.LIST, 'playlists'),
      ),
    );

    const likesPath = `users/${uid}/likes`;
    unsubs.push(
      onSnapshot(
        query(collection(db, likesPath), limit(100)),
        (snap) => setLikedTrackIds(new Set(snap.docs.map((d) => d.id))),
        (error) => handleFirestoreError(error, OperationType.LIST, likesPath),
      ),
    );

    const followsPath = `users/${uid}/follows`;
    unsubs.push(
      onSnapshot(
        query(collection(db, followsPath), limit(50)),
        (snap) => setFollowedArtistIds(new Set(snap.docs.map((d) => d.id))),
        (error) => handleFirestoreError(error, OperationType.LIST, followsPath),
      ),
    );

    const eqPath = `users/${uid}/eqPresets`;
    unsubs.push(
      onSnapshot(
        query(collection(db, eqPath), limit(30)),
        (snap) => {
          setEqPresets(
            snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<SavedEqPreset, 'id'>),
            })),
          );
        },
        (error) => handleFirestoreError(error, OperationType.LIST, eqPath),
      ),
    );

    const coversPath = `users/${uid}/svgCovers`;
    unsubs.push(
      onSnapshot(
        query(collection(db, coversPath), limit(30)),
        (snap) => {
          setSvgCovers(
            snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<SavedSvgCover, 'id'>),
            })),
          );
        },
        (error) => handleFirestoreError(error, OperationType.LIST, coversPath),
      ),
    );

    const customPath = `users/${uid}/trackCustomizations`;
    unsubs.push(
      onSnapshot(
        query(collection(db, customPath), limit(100)),
        (snap) => {
          const map: Record<string, LyricLine[]> = {};
          snap.docs.forEach((d) => {
            const data = d.data() as { lyrics?: Array<{ timeSec: number; text: string }> };
            if (Array.isArray(data.lyrics)) {
              map[d.id] = data.lyrics
                .filter((l) => typeof l?.timeSec === 'number' && typeof l?.text === 'string')
                .map((l) => ({ timeSec: l.timeSec, text: l.text }))
                .sort((a, b) => a.timeSec - b.timeSec);
            }
          });
          setTrackCustomizations(map);
        },
        (error) => handleFirestoreError(error, OperationType.LIST, customPath),
      ),
    );

    const notesPath = `users/${uid}/trackNotes`;
    unsubs.push(
      onSnapshot(
        query(collection(db, notesPath), limit(100)),
        (snap) => {
          setTrackNotes(
            snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<TrackNote, 'id'>),
            })),
          );
        },
        (error) => handleFirestoreError(error, OperationType.LIST, notesPath),
      ),
    );

    return () => unsubs.forEach((fn) => fn());
  }, [authReady, uid]);

  // Playback progress ticker (real audio synced at 250ms, synth at 500ms)
  const nextTrackRef = useRef<() => void>(() => {});
  const repeatRef = useRef<RepeatMode>(repeat);
  useEffect(() => {
    repeatRef.current = repeat;
  }, [repeat]);

  useEffect(() => {
    audioEngine.setOnEnded(() => {
      if (repeatRef.current === 'one') {
        audioEngine.seek(0);
        audioEngine.start(currentTrack, 0);
        setProgressSec(0);
      } else {
        nextTrackRef.current();
      }
    });
    audioEngine.setOnPreloadSoon(() => {
      if (queue.length === 0) return;
      if (repeatRef.current === 'one') {
        audioEngine.preloadNext(currentTrack);
        return;
      }
      let upcoming: Track | undefined;
      if (shuffle && queue.length > 1) {
        const others = queue.filter((t) => t.id !== currentTrack.id);
        upcoming = others[Math.floor(Math.random() * others.length)];
      } else {
        const idx = queue.findIndex((t) => t.id === currentTrack.id);
        const nextIdx = (idx + 1) % queue.length;
        if (nextIdx === 0 && repeatRef.current === 'off' && idx === queue.length - 1) return;
        upcoming = queue[nextIdx];
      }
      if (upcoming && upcoming.audioUrl && !upcoming.isLocal) {
        prefetchTrackIds([upcoming.id]);
        audioEngine.preloadNext(upcoming);
      }
    });
    audioEngine.setOnGaplessAdvance((nextTrackObj) => {
      setCurrentTrack(nextTrackObj);
      setProgressSec(0);
      setIsPlaying(true);
      const alb = ALBUMS.find((a) => a.id === nextTrackObj.albumId);
      if (alb) setFocusedAlbumState(alb);
      updateBrowserMediaSessionMetadata(nextTrackObj, true);
    });
    audioEngine.setOnError((msg) => notify(msg, 'error'));
    return () => {
      audioEngine.setOnEnded(null);
      audioEngine.setOnPreloadSoon(null);
      audioEngine.setOnGaplessAdvance(null);
      audioEngine.setOnError(null);
    };
  }, [currentTrack, queue, shuffle, notify]);

  // Fetch live home catalog & warm top tracks on boot
  useEffect(() => {
    let active = true;
    fetchHomeSections().then((sections) => {
      if (!active || sections.length === 0) return;
      setHomeSections(sections);
      const topIds = sections.flatMap((s) => s.items.map((t) => t.id)).slice(0, 4);
      prefetchTrackIds(topIds);
    });
    return () => {
      active = false;
    };
  }, []);

  // Fetch synced lyrics from backend whenever a streamed track becomes active
  useEffect(() => {
    if (!currentTrack?.id || !currentTrack.audioUrl || currentTrack.isLocal) return;
    if (remoteLyrics[currentTrack.id]) return;
    let active = true;
    fetchBackendLyrics(currentTrack).then((lines) => {
      if (!active || lines.length === 0) return;
      setRemoteLyrics((prev) => ({ ...prev, [currentTrack.id]: lines }));
    });
    return () => {
      active = false;
    };
  }, [currentTrack, remoteLyrics]);

  useEffect(() => {
    if (!isPlaying) return;
    if (currentTrack.audioUrl) {
      let tickCount = 0;
      const timer = window.setInterval(() => {
        tickCount++;
        const bridge = getAndroidBridge();
        if (bridge && !currentTrack.isLocal) {
          const ns = readNativeState();
          if (ns) {
            const cur = ns.positionMs / 1000;
            setProgressSec(cur);
            if (tickCount % 5 === 0) {
              updateBrowserMediaSessionPosition(cur, (ns.durationMs || 0) / 1000 || currentTrack.durationSec);
            }
            return;
          }
        }
        const cur = audioEngine.getCurrentTime();
        setProgressSec(cur);
        if (tickCount % 5 === 0) {
          updateBrowserMediaSessionPosition(cur, audioEngine.getDuration() || currentTrack.durationSec);
        }
      }, 200);
      return () => window.clearInterval(timer);
    }

    const timer = window.setInterval(() => {
      setProgressSec((prev) => {
        if (prev + 0.5 >= currentTrack.durationSec) {
          if (repeat === 'one') {
            return 0;
          }
          nextTrackRef.current();
          return 0;
        }
        return prev + 0.5;
      });
    }, 500);
    return () => window.clearInterval(timer);
  }, [isPlaying, currentTrack.audioUrl, currentTrack.durationSec, repeat]);

  // Sync audio volume & cleanup on unmount
  useEffect(() => {
    audioEngine.setVolume(volume);
  }, [volume]);

  useEffect(() => {
    const urls = localUrlsRef.current;
    return () => {
      audioEngine.stop();
      urls.forEach((u) => URL.revokeObjectURL(u));
      urls.clear();
    };
  }, []);

  const navigate = useCallback(
    (route: VeltRoute, id: string | null = null) => {
      if (route === 'stage') {
        openStage('crate');
        return;
      }
      setHistory((prev) => {
        const current = prev[historyIndex];
        if (current && current.route === route && current.id === id) return prev;
        const sliced = prev.slice(0, historyIndex + 1);
        return [...sliced, { route, id }];
      });
      setHistoryIndex((idx) => idx + 1);
    },
    [historyIndex, openStage],
  );

  const goBack = useCallback(() => {
    setHistoryIndex((idx) => Math.max(0, idx - 1));
  }, []);

  const setFocusedAlbum = useCallback((album: Album) => {
    setFocusedAlbumState(album);
  }, []);

  const playTrack = useCallback((track: Track, newQueue?: Track[]) => {
    setCurrentTrack(track);
    const activeList = newQueue && newQueue.length > 0 ? newQueue : queue;
    if (newQueue && newQueue.length > 0) {
      setQueue(newQueue);
    }
    setProgressSec(0);
    setIsPlaying(true);
    const alb = ALBUMS.find((a) => a.id === track.albumId);
    if (alb) setFocusedAlbumState(alb);

    const bridge = getAndroidBridge();
    if (bridge?.playQueue && track.audioUrl && !track.isLocal) {
      // Stop WebView audio so native ExoPlayer owns playback exclusively
      audioEngine.pause();
      const nativeQueue = activeList.filter((t) => t.audioUrl && !t.isLocal);
      const startIdx = Math.max(0, nativeQueue.findIndex((t) => t.id === track.id));
      const payload = (nativeQueue.length > 0 ? nativeQueue : [track]).map((t) => ({
        id: t.id,
        title: t.title,
        artistName: t.artistName,
        albumTitle: t.albumTitle,
        coverImage: t.coverImage,
        audioUrl: t.audioUrl,
      }));
      bridge.playQueue(JSON.stringify(payload), startIdx, 0);
    } else {
      bridge?.pause?.();
      audioEngine.start(track);
    }

    updateBrowserMediaSessionMetadata(track, true);

    // Pre-warm upcoming tracks on the backend for instant skip/next playback
    const idx = activeList.findIndex((t) => t.id === track.id);
    if (idx !== -1) {
      const upcomingIds = activeList
        .slice(idx + 1, idx + 3)
        .filter((t) => t.audioUrl && !t.isLocal)
        .map((t) => t.id);
      if (upcomingIds.length > 0) prefetchTrackIds(upcomingIds);
    }
  }, [queue]);

  const togglePlay = useCallback(() => {
    const bridge = getAndroidBridge();
    const useNative = Boolean(bridge?.play && bridge?.pause && currentTrack.audioUrl && !currentTrack.isLocal);
    setIsPlaying((prev) => {
      if (prev) {
        if (useNative) bridge?.pause?.();
        else audioEngine.pause();
        updateBrowserMediaSessionMetadata(currentTrack, false);
        return false;
      }
      if (useNative) {
        const ns = readNativeState();
        if (ns?.currentMediaId === currentTrack.id) {
          bridge?.play?.();
        } else {
          playTrack(currentTrack);
        }
      } else {
        audioEngine.start(currentTrack, currentTrack.audioUrl ? progressSec : undefined);
      }
      updateBrowserMediaSessionMetadata(currentTrack, true);
      return true;
    });
  }, [currentTrack, progressSec, playTrack]);

  const nextTrack = useCallback(() => {
    if (queue.length === 0) return;
    if (shuffle && queue.length > 1) {
      const others = queue.filter((t) => t.id !== currentTrack.id);
      const pick = others[Math.floor(Math.random() * others.length)];
      playTrack(pick);
      return;
    }
    const idx = queue.findIndex((t) => t.id === currentTrack.id);
    const nextIdx = (idx + 1) % queue.length;
    if (nextIdx === 0 && repeat === 'off' && idx === queue.length - 1) {
      getAndroidBridge()?.pause?.();
      audioEngine.pause();
      setIsPlaying(false);
      updateBrowserMediaSessionMetadata(currentTrack, false);
      return;
    }
    playTrack(queue[nextIdx]);
  }, [queue, shuffle, currentTrack, repeat, playTrack]);

  useEffect(() => {
    nextTrackRef.current = nextTrack;
  }, [nextTrack]);

  const prevTrack = useCallback(() => {
    if (progressSec > 3) {
      setProgressSec(0);
      const bridge = getAndroidBridge();
      if (bridge?.seekTo && currentTrack.audioUrl && !currentTrack.isLocal) {
        bridge.seekTo(0);
      } else if (currentTrack.audioUrl) {
        audioEngine.seek(0);
      }
      return;
    }
    if (queue.length === 0) return;
    const idx = queue.findIndex((t) => t.id === currentTrack.id);
    const prevIdx = (idx - 1 + queue.length) % queue.length;
    playTrack(queue[prevIdx]);
  }, [progressSec, queue, currentTrack.id, currentTrack.audioUrl, currentTrack.isLocal, playTrack]);

  const seek = useCallback(
    (sec: number) => {
      const bridge = getAndroidBridge();
      const useNative = Boolean(bridge?.seekTo && currentTrack.audioUrl && !currentTrack.isLocal);
      const nativeDur = useNative ? (readNativeState()?.durationMs ?? 0) / 1000 : 0;
      const total = nativeDur || (currentTrack.audioUrl ? audioEngine.getDuration() : 0) || currentTrack.durationSec;
      const clamped = Math.max(0, Math.min(total, sec));
      setProgressSec(clamped);
      if (useNative) {
        bridge?.seekTo?.(Math.round(clamped * 1000));
      } else if (currentTrack.audioUrl) {
        audioEngine.seek(clamped);
      }
      updateBrowserMediaSessionPosition(clamped, total);
    },
    [currentTrack.durationSec, currentTrack.audioUrl, currentTrack.isLocal],
  );

  const setVolume = useCallback((vol: number) => {
    const clamped = Math.max(0, Math.min(1, vol));
    if (clamped > 0.01) {
      prevVolumeRef.current = clamped;
    }
    setVolumeState(clamped);
    audioEngine.setVolume(clamped);
    getAndroidBridge()?.setVolume?.(clamped);
  }, []);

  // Keep native ExoPlayer repeat/shuffle synced
  useEffect(() => {
    const mode = repeat === 'one' ? 1 : repeat === 'all' ? 2 : 0;
    getAndroidBridge()?.setRepeatMode?.(mode);
  }, [repeat]);

  useEffect(() => {
    getAndroidBridge()?.setShuffleEnabled?.(shuffle);
  }, [shuffle]);

  // Listen to native ExoPlayer state & errors pushed from MainActivity.java
  useEffect(() => {
    const onNativeState = (e: Event) => {
      const detail = (e as CustomEvent<NativePlaybackState>).detail;
      if (!detail) return;
      if (typeof detail.isPlaying === 'boolean') {
        setIsPlaying(detail.isPlaying);
      }
      if (detail.positionMs >= 0) {
        setProgressSec(detail.positionMs / 1000);
      }
      if (detail.currentMediaId) {
        const matched = queue.find((t) => t.id === detail.currentMediaId);
        if (matched && matched.id !== currentTrack.id) {
          setCurrentTrack(matched);
          updateBrowserMediaSessionMetadata(matched, Boolean(detail.isPlaying));
        }
      }
    };
    const onNativeError = (e: Event) => {
      const msg = (e as CustomEvent<{ message?: string }>).detail?.message || 'Native playback error';
      notify(msg, 'error');
    };
    window.addEventListener('android-playback-state', onNativeState);
    window.addEventListener('android-playback-error', onNativeError);
    return () => {
      window.removeEventListener('android-playback-state', onNativeState);
      window.removeEventListener('android-playback-error', onNativeError);
    };
  }, [queue, currentTrack.id, notify]);

  // Bind Browser Media Session API ONCE using refs so Brave/Android never drops
  // or flickers notification controls (Play/Pause/Prev/Next/±10s seek).
  const togglePlayRef = useRef(togglePlay);
  const prevTrackRef = useRef(prevTrack);
  const seekRef = useRef(seek);
  const progressRef = useRef(progressSec);
  const isPlayingRef = useRef(isPlaying);
  useEffect(() => { togglePlayRef.current = togglePlay; }, [togglePlay]);
  useEffect(() => { prevTrackRef.current = prevTrack; }, [prevTrack]);
  useEffect(() => { seekRef.current = seek; }, [seek]);
  useEffect(() => { progressRef.current = progressSec; }, [progressSec]);
  useEffect(() => { isPlayingRef.current = isPlaying; }, [isPlaying]);

  useEffect(() => {
    bindBrowserMediaSession({
      onPlay: () => {
        if (!isPlayingRef.current) togglePlayRef.current();
      },
      onPause: () => {
        if (isPlayingRef.current) togglePlayRef.current();
      },
      onNext: () => nextTrackRef.current(),
      onPrev: () => prevTrackRef.current(),
      onSeekTo: (sec) => seekRef.current(sec),
      onSeekRelative: (delta) => seekRef.current(progressRef.current + delta),
    });
  }, []);

  useEffect(() => {
    updateBrowserMediaSessionMetadata(currentTrack, isPlaying);
  }, [currentTrack, isPlaying]);

  const toggleMute = useCallback(() => {
    if (volume > 0.01) {
      prevVolumeRef.current = volume;
      setVolumeState(0);
      audioEngine.setVolume(0);
    } else {
      const restored = prevVolumeRef.current > 0.05 ? prevVolumeRef.current : 0.72;
      setVolumeState(restored);
      audioEngine.setVolume(restored);
    }
  }, [volume]);

  const importAudioFiles = useCallback(
    async (files: FileList | File[]) => {
      const acceptedExt = /\.(mp3|wav|m4a|ogg|flac|aac|webm)$/i;
      const list = Array.from(files).filter((f) => f.type.startsWith('audio/') || acceptedExt.test(f.name));
      if (list.length === 0) {
        notify('Drop an audio file (.mp3, .wav, .m4a, .ogg, or .flac).', 'warning');
        return;
      }

      setIsImportingAudio(true);
      const imported: Track[] = [];
      try {
        for (const file of list) {
          const objectUrl = URL.createObjectURL(file);
          localUrlsRef.current.add(objectUrl);
          const { durationSec, peaks } = await decodeAudioFile(file, 120);
          const cleanName = file.name.replace(/\.[^/.]+$/, '').replace(/[_]+/g, ' ').trim() || 'Imported Track';
          const parts = cleanName.split(/\s+-\s+/);
          const artistName = parts.length >= 2 ? parts[0].trim().slice(0, 60) : 'Local Audio';
          const title = parts.length >= 2 ? parts.slice(1).join(' - ').trim().slice(0, 80) : cleanName.slice(0, 80);
          const accentPalette = ALBUMS[(localTracks.length + imported.length) % ALBUMS.length];
          const id = `local_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

          imported.push({
            id,
            title,
            artistId: 'koren-hale',
            artistName,
            albumId: accentPalette.id,
            albumTitle: 'Imported Audio',
            coverImage: accentPalette.coverImage,
            durationSec,
            bpm: 120,
            musicalKey: 'WAV / PCM',
            genre: 'Imported',
            plays: 1,
            accentHex: accentPalette.accentHex,
            accentRgb: accentPalette.accentRgb,
            synthStyle: 'silver',
            rootMidi: 48,
            progression: [0, 3, 7, 5],
            waveform: 'sine',
            energy: 0.72,
            audioUrl: objectUrl,
            waveformPeaks: peaks,
            isLocal: true,
          });
        }

        if (imported.length > 0) {
          setLocalTracks((prev) => [...imported, ...prev]);
          setQueue((prev) => [...imported, ...prev]);
          playTrack(imported[0]);
          openStage('focus');
          notify(
            imported.length === 1
              ? `Loaded "${imported[0].title}" with live waveform.`
              : `Loaded ${imported.length} audio tracks.`,
            'success',
          );
        }
      } catch {
        notify('Could not decode that audio file.', 'error');
      } finally {
        setIsImportingAudio(false);
      }
    },
    [localTracks.length, notify, playTrack, openStage],
  );

  const removeLocalTrack = useCallback(
    (trackId: string) => {
      setLocalTracks((prev) => {
        const target = prev.find((t) => t.id === trackId);
        if (target?.audioUrl) {
          URL.revokeObjectURL(target.audioUrl);
          localUrlsRef.current.delete(target.audioUrl);
        }
        return prev.filter((t) => t.id !== trackId);
      });
      setQueue((prev) => prev.filter((t) => t.id !== trackId));
      notify('Removed imported track from session.', 'info');
    },
    [notify],
  );

  const toggleShuffle = useCallback(() => setShuffle((s) => !s), []);
  const cycleRepeat = useCallback(
    () => setRepeat((r) => (r === 'off' ? 'all' : r === 'all' ? 'one' : 'off')),
    [],
  );

  const updateEq = useCallback((patch: Partial<EqSettings>) => {
    setEqSettings((prev) => {
      const next = {
        ...prev,
        ...patch,
        bands: patch.bands ? ([...patch.bands] as [number, number, number, number, number]) : prev.bands,
      };
      audioEngine.applyEqSettings(next);
      return next;
    });
  }, []);

  const applyEqPreset = useCallback((preset: EqSettings) => {
    const next: EqSettings = {
      ...preset,
      bands: [...preset.bands] as [number, number, number, number, number],
    };
    setEqSettings(next);
    audioEngine.applyEqSettings(next);
  }, []);

  const resetEq = useCallback(() => {
    applyEqPreset(EQ_PRESETS[0].settings);
  }, [applyEqPreset]);

  const requireAuth = useCallback((): string | null => {
    if (!user?.uid) {
      notify('Sign in with Google to save changes to your cloud library.', 'warning');
      return null;
    }
    return user.uid;
  }, [user?.uid, notify]);

  const signIn = useCallback(async () => {
    try {
      await signInWithGoogle();
      notify('Signed in to Velt.', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in cancelled.';
      if (msg.includes('unauthorized-domain') || msg.includes('popup-blocked')) {
        notify('Google popup is not enabled for this domain — use Create Account / Sign In below.', 'warning');
      } else if (!msg.includes('popup-closed-by-user')) {
        notify('Could not complete Google Sign-In. Try Email Sign Up / Sign In.', 'error');
      }
    }
  }, [notify]);

  const signUpWithEmail = useCallback(
    async (username: string, email: string, password: string): Promise<boolean> => {
      const res = await registerAccount(username, email, password);
      if (!res.success || !res.user) {
        notify(res.error || 'Could not create account.', 'error');
        return false;
      }
      const nextUser: VeltUser = {
        uid: res.user.uid,
        displayName: res.user.username,
        email: res.user.email,
        photoURL: null,
        isStudioAccount: true,
      };
      setStudioUser(nextUser);
      setProfileDisplayName(res.user.username);
      try {
        window.localStorage.setItem('velt_session_user_v1', JSON.stringify(nextUser));
      } catch {}
      notify(`Welcome to Velt, ${res.user.username}!`, 'success');
      return true;
    },
    [notify],
  );

  const signInWithEmail = useCallback(
    async (usernameOrEmail: string, password: string): Promise<boolean> => {
      const res = await loginAccount(usernameOrEmail, password);
      if (!res.success || !res.user) {
        notify(res.error || 'Invalid credentials.', 'error');
        return false;
      }
      const nextUser: VeltUser = {
        uid: res.user.uid,
        displayName: res.user.username,
        email: res.user.email,
        photoURL: null,
        isStudioAccount: true,
      };
      setStudioUser(nextUser);
      setProfileDisplayName(res.user.username);
      try {
        window.localStorage.setItem('velt_session_user_v1', JSON.stringify(nextUser));
      } catch {}
      notify(`Signed in as ${res.user.username}.`, 'success');
      return true;
    },
    [notify],
  );

  const signOut = useCallback(async () => {
    setStudioUser(null);
    try {
      window.localStorage.removeItem('velt_session_user_v1');
    } catch {}
    try {
      if (firebaseUser) await signOutUser();
      notify('Signed out.', 'info');
    } catch {
      notify('Signed out.', 'info');
    }
  }, [firebaseUser, notify]);

  const toggleGlow = useCallback(async () => {
    const next = !glowEnabled;
    setGlowEnabled(next);
    if (user?.uid) {
      const path = `users/${user.uid}`;
      try {
        await updateDoc(doc(db, 'users', user.uid), {
          glowEnabled: next,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    }
  }, [glowEnabled, user?.uid]);

  const setTheme = useCallback(
    async (nextTheme: VeltThemeId) => {
      setThemeState(nextTheme);
      if (user?.uid) {
        const path = `users/${user.uid}`;
        try {
          await updateDoc(doc(db, 'users', user.uid), {
            theme: nextTheme,
            updatedAt: serverTimestamp(),
          });
        } catch (error) {
          handleFirestoreError(error, OperationType.UPDATE, path);
        }
      }
    },
    [user?.uid],
  );

  const setUiStyle = useCallback(
    async (nextStyle: VeltStyleId) => {
      setUiStyleState(nextStyle);
      if (user?.uid) {
        const path = `users/${user.uid}`;
        try {
          await updateDoc(doc(db, 'users', user.uid), {
            uiStyle: nextStyle,
            updatedAt: serverTimestamp(),
          });
        } catch (error) {
          handleFirestoreError(error, OperationType.UPDATE, path);
        }
      }
    },
    [user?.uid],
  );

  const updateUserProfile = useCallback(
    async (patch: { displayName?: string; bio?: string }): Promise<boolean> => {
      const ownerId = requireAuth();
      if (!ownerId) return false;
      const cleanName = (patch.displayName ?? profileDisplayName).trim().slice(0, 80) || 'Velt Listener';
      const cleanBio = (patch.bio ?? profileBio).trim().slice(0, 240);
      setProfileDisplayName(cleanName);
      setProfileBio(cleanBio);
      const path = `users/${ownerId}`;
      try {
        await updateDoc(doc(db, 'users', ownerId), {
          displayName: cleanName,
          bio: cleanBio,
          updatedAt: serverTimestamp(),
        });
        notify('Profile updated.', 'success');
        return true;
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    },
    [requireAuth, profileDisplayName, profileBio, notify],
  );

  const createPlaylist = useCallback(
    async (title: string, description = '', initialTrackId?: string): Promise<string | null> => {
      const ownerId = requireAuth();
      if (!ownerId) return null;
      const cleanTitle = title.trim().slice(0, 80);
      if (!cleanTitle) {
        notify('Enter a playlist title.', 'warning');
        return null;
      }
      const id = makeDocId('pl');
      const trackIds = initialTrackId ? [initialTrackId] : [];
      const refTrack = initialTrackId ? TRACKS.find((t) => t.id === initialTrackId) : undefined;
      const path = `playlists/${id}`;
      try {
        await setDoc(doc(db, 'playlists', id), {
          ownerId,
          title: cleanTitle,
          description: description.trim().slice(0, 240),
          coverImage: (refTrack?.coverImage || focusedAlbum.coverImage).slice(0, 300),
          accentHex: refTrack?.accentHex || focusedAlbum.accentHex,
          trackIds,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        notify(`Created "${cleanTitle}".`, 'success');
        return id;
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, path);
      }
    },
    [requireAuth, notify, focusedAlbum],
  );

  const updatePlaylist = useCallback(
    async (
      id: string,
      patch: { title?: string; description?: string; svgCoverId?: string; accentHex?: string; coverImage?: string },
    ) => {
      const ownerId = requireAuth();
      if (!ownerId) return;
      const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
      if (patch.title !== undefined) payload.title = patch.title.trim().slice(0, 80) || 'Untitled';
      if (patch.description !== undefined) payload.description = patch.description.trim().slice(0, 240);
      if (patch.svgCoverId !== undefined) payload.svgCoverId = patch.svgCoverId.slice(0, 128);
      if (patch.accentHex !== undefined && /^#[0-9a-fA-F]{6}$/.test(patch.accentHex)) {
        payload.accentHex = patch.accentHex;
      }
      if (patch.coverImage !== undefined) payload.coverImage = patch.coverImage.slice(0, 300);

      const path = `playlists/${id}`;
      try {
        await updateDoc(doc(db, 'playlists', id), payload);
        notify('Playlist updated.', 'success');
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    },
    [requireAuth, notify],
  );

  const deletePlaylist = useCallback(
    async (id: string) => {
      const ownerId = requireAuth();
      if (!ownerId) return;
      const path = `playlists/${id}`;
      try {
        await deleteDoc(doc(db, 'playlists', id));
        notify('Playlist removed.', 'info');
        if (currentNav.route === 'playlist' && currentNav.id === id) {
          navigate('library');
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, path);
      }
    },
    [requireAuth, notify, currentNav, navigate],
  );

  const addTrackToPlaylist = useCallback(
    async (playlistId: string, trackId: string) => {
      const ownerId = requireAuth();
      if (!ownerId) return;
      const target = playlists.find((p) => p.id === playlistId);
      if (!target) return;
      if (target.trackIds.includes(trackId)) {
        notify('Track is already in this playlist.', 'info');
        return;
      }
      if (target.trackIds.length >= 50) {
        notify('Playlist limit of 50 tracks reached.', 'warning');
        return;
      }
      const nextIds = [...target.trackIds, trackId];
      const path = `playlists/${playlistId}`;
      try {
        await updateDoc(doc(db, 'playlists', playlistId), {
          trackIds: nextIds,
          updatedAt: serverTimestamp(),
        });
        notify(`Added to "${target.title}".`, 'success');
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    },
    [requireAuth, playlists, notify],
  );

  const removeTrackFromPlaylist = useCallback(
    async (playlistId: string, trackId: string) => {
      const ownerId = requireAuth();
      if (!ownerId) return;
      const target = playlists.find((p) => p.id === playlistId);
      if (!target) return;
      const nextIds = target.trackIds.filter((t) => t !== trackId);
      const path = `playlists/${playlistId}`;
      try {
        await updateDoc(doc(db, 'playlists', playlistId), {
          trackIds: nextIds,
          updatedAt: serverTimestamp(),
        });
        notify('Removed from playlist.', 'info');
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    },
    [requireAuth, playlists, notify],
  );

  const reorderPlaylistTrack = useCallback(
    async (playlistId: string, fromIndex: number, toIndex: number) => {
      const ownerId = requireAuth();
      if (!ownerId) return;
      const target = playlists.find((p) => p.id === playlistId);
      if (!target) return;
      if (fromIndex < 0 || toIndex < 0 || fromIndex >= target.trackIds.length || toIndex >= target.trackIds.length) {
        return;
      }
      const nextIds = [...target.trackIds];
      const [moved] = nextIds.splice(fromIndex, 1);
      nextIds.splice(toIndex, 0, moved);
      const path = `playlists/${playlistId}`;
      try {
        await updateDoc(doc(db, 'playlists', playlistId), {
          trackIds: nextIds,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    },
    [requireAuth, playlists],
  );

  const toggleLikeTrack = useCallback(
    async (trackId: string) => {
      const ownerId = requireAuth();
      if (!ownerId) return;
      const path = `users/${ownerId}/likes/${trackId}`;
      try {
        if (likedTrackIds.has(trackId)) {
          await deleteDoc(doc(db, 'users', ownerId, 'likes', trackId));
          notify('Removed from Liked Tracks.', 'info');
        } else {
          await setDoc(doc(db, 'users', ownerId, 'likes', trackId), {
            ownerId,
            trackId,
            createdAt: serverTimestamp(),
          });
          notify('Saved to Liked Tracks.', 'success');
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, path);
      }
    },
    [requireAuth, likedTrackIds, notify],
  );

  const toggleFollowArtist = useCallback(
    async (artistId: string) => {
      const ownerId = requireAuth();
      if (!ownerId) return;
      const path = `users/${ownerId}/follows/${artistId}`;
      try {
        if (followedArtistIds.has(artistId)) {
          await deleteDoc(doc(db, 'users', ownerId, 'follows', artistId));
          notify('Unfollowed artist.', 'info');
        } else {
          await setDoc(doc(db, 'users', ownerId, 'follows', artistId), {
            ownerId,
            artistId,
            createdAt: serverTimestamp(),
          });
          notify('Artist followed.', 'success');
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, path);
      }
    },
    [requireAuth, followedArtistIds, notify],
  );

  const saveEqPreset = useCallback(
    async (name: string) => {
      const ownerId = requireAuth();
      if (!ownerId) return;
      const cleanName = name.trim().slice(0, 48);
      if (!cleanName) {
        notify('Enter a preset name.', 'warning');
        return;
      }
      const id = makeDocId('eq');
      const path = `users/${ownerId}/eqPresets/${id}`;
      try {
        await setDoc(doc(db, 'users', ownerId, 'eqPresets', id), {
          ownerId,
          name: cleanName,
          bands: eqSettings.bands.map((b) => Math.max(-12, Math.min(12, Math.round(b * 2) / 2))),
          roomMode: eqSettings.roomMode,
          reverbMix: Math.max(0, Math.min(1, Number(eqSettings.reverbMix.toFixed(2)))),
          stereoPan: Math.max(-1, Math.min(1, Number(eqSettings.stereoPan.toFixed(2)))),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        notify(`Saved preset "${cleanName}".`, 'success');
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, path);
      }
    },
    [requireAuth, eqSettings, notify],
  );

  const deleteEqPreset = useCallback(
    async (id: string) => {
      const ownerId = requireAuth();
      if (!ownerId) return;
      const path = `users/${ownerId}/eqPresets/${id}`;
      try {
        await deleteDoc(doc(db, 'users', ownerId, 'eqPresets', id));
        notify('Preset deleted.', 'info');
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, path);
      }
    },
    [requireAuth, notify],
  );

  const saveSvgCover = useCallback(
    async (title: string, svgMarkup: string, accentHex: string): Promise<string | null> => {
      const ownerId = requireAuth();
      if (!ownerId) return null;
      const cleanTitle = title.trim().slice(0, 80) || 'Studio Cover';
      const safeHex = /^#[0-9a-fA-F]{6}$/.test(accentHex) ? accentHex : '#1ed760';
      if (svgMarkup.length < 10 || svgMarkup.length > 120000) {
        notify('SVG markup must be under 120 KB to save.', 'warning');
        return null;
      }
      const id = makeDocId('cov');
      const path = `users/${ownerId}/svgCovers/${id}`;
      try {
        await setDoc(doc(db, 'users', ownerId, 'svgCovers', id), {
          ownerId,
          title: cleanTitle,
          accentHex: safeHex,
          svgMarkup,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        notify(`Saved cover "${cleanTitle}".`, 'success');
        return id;
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, path);
      }
    },
    [requireAuth, notify],
  );

  const deleteSvgCover = useCallback(
    async (id: string) => {
      const ownerId = requireAuth();
      if (!ownerId) return;
      const path = `users/${ownerId}/svgCovers/${id}`;
      try {
        await deleteDoc(doc(db, 'users', ownerId, 'svgCovers', id));
        notify('Cover deleted.', 'info');
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, path);
      }
    },
    [requireAuth, notify],
  );

  const saveCustomLyrics = useCallback(
    async (trackId: string, lyrics: LyricLine[]): Promise<boolean> => {
      const ownerId = requireAuth();
      if (!ownerId) return false;
      const sanitized = lyrics
        .map((l) => ({
          timeSec: Math.max(0, Math.min(36000, Math.round(Number(l.timeSec) || 0))),
          text: String(l.text || '').trim().slice(0, 200),
        }))
        .filter((l) => l.text.length > 0)
        .sort((a, b) => a.timeSec - b.timeSec)
        .slice(0, 60);

      const safeId = trackId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
      const path = `users/${ownerId}/trackCustomizations/${safeId}`;
      try {
        await setDoc(doc(db, 'users', ownerId, 'trackCustomizations', safeId), {
          ownerId,
          trackId: safeId,
          lyrics: sanitized,
          updatedAt: serverTimestamp(),
        });
        notify('Saved custom synced lyrics to cloud.', 'success');
        return true;
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, path);
      }
    },
    [requireAuth, notify],
  );

  const resetCustomLyrics = useCallback(
    async (trackId: string) => {
      const ownerId = requireAuth();
      if (!ownerId) return;
      const safeId = trackId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
      const path = `users/${ownerId}/trackCustomizations/${safeId}`;
      try {
        await deleteDoc(doc(db, 'users', ownerId, 'trackCustomizations', safeId));
        notify('Restored default lyrics.', 'info');
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, path);
      }
    },
    [requireAuth, notify],
  );

  const addTrackNote = useCallback(
    async (trackId: string, timeSec: number, text: string, mood: NoteMood): Promise<boolean> => {
      const ownerId = requireAuth();
      if (!ownerId) return false;
      const cleanText = text.trim().slice(0, 240);
      if (!cleanText) {
        notify('Write a short note before pinning.', 'warning');
        return false;
      }
      const safeTrackId = trackId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
      const id = makeDocId('note');
      const path = `users/${ownerId}/trackNotes/${id}`;
      try {
        await setDoc(doc(db, 'users', ownerId, 'trackNotes', id), {
          ownerId,
          trackId: safeTrackId,
          timeSec: Math.max(0, Math.min(36000, Number(timeSec.toFixed(1)))),
          text: cleanText,
          mood,
          createdAt: serverTimestamp(),
        });
        notify('Pinned note to waveform.', 'success');
        return true;
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, path);
      }
    },
    [requireAuth, notify],
  );

  const deleteTrackNote = useCallback(
    async (noteId: string) => {
      const ownerId = requireAuth();
      if (!ownerId) return;
      const path = `users/${ownerId}/trackNotes/${noteId}`;
      try {
        await deleteDoc(doc(db, 'users', ownerId, 'trackNotes', noteId));
        notify('Removed note marker.', 'info');
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, path);
      }
    },
    [requireAuth, notify],
  );

  const value = useMemo<VeltContextValue>(
    () => ({
      user,
      authReady,
      signIn,
      signUpWithEmail,
      signInWithEmail,
      signOut,
      route: currentNav.route,
      routeId: currentNav.id,
      navigate,
      goBack,
      canGoBack: historyIndex > 0,
      theme,
      uiStyle,
      setTheme,
      setUiStyle,
      profileDisplayName,
      profileBio,
      updateUserProfile,
      glowEnabled,
      toggleGlow,
      focusedAlbum,
      setFocusedAlbum,
      currentTrack,
      queue,
      isPlaying,
      progressSec,
      volume,
      isMuted: volume <= 0.005,
      shuffle,
      repeat,
      localTracks,
      isImportingAudio,
      importAudioFiles,
      removeLocalTrack,
      playTrack,
      togglePlay,
      nextTrack,
      prevTrack,
      seek,
      setVolume,
      toggleMute,
      toggleShuffle,
      cycleRepeat,
      eqSettings,
      updateEq,
      applyEqPreset,
      resetEq,
      playlists,
      likedTrackIds,
      followedArtistIds,
      eqPresets,
      svgCovers,
      trackCustomizations,
      remoteLyrics,
      homeSections,
      trackNotes,
      saveCustomLyrics,
      resetCustomLyrics,
      addTrackNote,
      deleteTrackNote,
      createPlaylist,
      updatePlaylist,
      deletePlaylist,
      addTrackToPlaylist,
      removeTrackFromPlaylist,
      reorderPlaylistTrack,
      toggleLikeTrack,
      toggleFollowArtist,
      saveEqPreset,
      deleteEqPreset,
      saveSvgCover,
      deleteSvgCover,
      stageOpen,
      stageMode,
      openStage,
      closeStage,
      setStageMode,
      musicCardOpen: stageOpen,
      openMusicCard,
      closeMusicCard,
      toggleMusicCard,
      queueOpen,
      setQueueOpen,
      toasts,
      notify,
    }),
    [
      user,
      authReady,
      signIn,
      signUpWithEmail,
      signInWithEmail,
      signOut,
      currentNav,
      navigate,
      goBack,
      historyIndex,
      theme,
      uiStyle,
      setTheme,
      setUiStyle,
      profileDisplayName,
      profileBio,
      updateUserProfile,
      glowEnabled,
      toggleGlow,
      focusedAlbum,
      setFocusedAlbum,
      currentTrack,
      queue,
      isPlaying,
      progressSec,
      volume,
      shuffle,
      repeat,
      localTracks,
      isImportingAudio,
      importAudioFiles,
      removeLocalTrack,
      playTrack,
      togglePlay,
      nextTrack,
      prevTrack,
      seek,
      setVolume,
      toggleMute,
      toggleShuffle,
      cycleRepeat,
      eqSettings,
      updateEq,
      applyEqPreset,
      resetEq,
      playlists,
      likedTrackIds,
      followedArtistIds,
      eqPresets,
      svgCovers,
      trackCustomizations,
      remoteLyrics,
      homeSections,
      trackNotes,
      saveCustomLyrics,
      resetCustomLyrics,
      addTrackNote,
      deleteTrackNote,
      createPlaylist,
      updatePlaylist,
      deletePlaylist,
      addTrackToPlaylist,
      removeTrackFromPlaylist,
      reorderPlaylistTrack,
      toggleLikeTrack,
      toggleFollowArtist,
      saveEqPreset,
      deleteEqPreset,
      saveSvgCover,
      deleteSvgCover,
      stageOpen,
      stageMode,
      openStage,
      closeStage,
      openMusicCard,
      closeMusicCard,
      toggleMusicCard,
      queueOpen,
      toasts,
      notify,
    ],
  );

  return <VeltContext.Provider value={value}>{children}</VeltContext.Provider>;
}

export function useVelt() {
  const ctx = useContext(VeltContext);
  if (!ctx) throw new Error('useVelt must be used inside VeltProvider');
  return ctx;
}
