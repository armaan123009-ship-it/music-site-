import {
  BadgeCheck,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Disc3,
  Eye,
  EyeOff,
  Heart,
  ListMusic,
  Mic2,
  Pause,
  Pencil,
  Pin,
  Play,
  Plus,
  Quote,
  Repeat,
  Repeat1,
  RotateCcw,
  RotateCw,
  Share2,
  Shuffle,
  SkipBack,
  SkipForward,
  Sliders,
  StickyNote,
  Trash2,
  Upload,
  User,
  Volume2,
  VolumeX,
} from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { audioEngine } from '../audio/audioEngine';
import { useVelt, type NoteMood, type StageMode } from '../context/VeltContext';
import {
  ALBUMS,
  ARTISTS,
  formatCompactNumber,
  formatDuration,
  TRACKS,
} from '../data/catalog';
import { getTrackRichDetail, type LyricLine } from '../data/trackDetails';
import { AlbumCarousel3D, type CarouselCameraPreset } from './AlbumCarousel3D';
import { ArtworkFrame } from './ArtworkCard';
import { TiltingVinylCard3D } from './TiltingVinylCard3D';
import { MOOD_COLORS, MOOD_LABELS, WaveformScrubber } from './WaveformScrubber';

type CardTab = 'lyrics' | 'queue' | 'artist' | 'notes' | 'details';

const ROOM_LABELS: Record<string, string> = {
  booth: 'Dry Booth',
  lounge: 'Vinyl Lounge',
  chamber: 'Chamber',
  hall: 'Concert Hall',
};

const MOOD_LIST: NoteMood[] = ['chill', 'energy', 'focus', 'inspo', 'favorite'];

function copyText(text: string): Promise<boolean> {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    return navigator.clipboard
      .writeText(text)
      .then(() => true)
      .catch(() => false);
  }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    document.execCommand('copy');
    document.body.removeChild(area);
    return Promise.resolve(true);
  } catch {
    return Promise.resolve(false);
  }
}

export function MusicCardSheet() {
  const {
    stageOpen,
    stageMode,
    setStageMode,
    closeStage,
    currentTrack,
    focusedAlbum,
    setFocusedAlbum,
    queue,
    isPlaying,
    progressSec,
    isMuted,
    shuffle,
    repeat,
    playTrack,
    togglePlay,
    nextTrack,
    prevTrack,
    seek,
    toggleMute,
    toggleShuffle,
    cycleRepeat,
    likedTrackIds,
    toggleLikeTrack,
    followedArtistIds,
    toggleFollowArtist,
    playlists,
    addTrackToPlaylist,
    eqSettings,
    trackCustomizations,
    remoteLyrics,
    saveCustomLyrics,
    resetCustomLyrics,
    trackNotes,
    addTrackNote,
    deleteTrackNote,
    importAudioFiles,
    isImportingAudio,
    navigate,
    notify,
  } = useVelt();

  const [tab, setTab] = useState<CardTab>('lyrics');
  const [userScrolled, setUserScrolled] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [playlistMenuOpen, setPlaylistMenuOpen] = useState(false);
  const [isFlipped, setIsFlipped] = useState(false);

  // Crate mode state
  const [cameraPreset, setCameraPreset] = useState<CarouselCameraPreset>('showcase');
  const [vinylExposed, setVinylExposed] = useState(true);
  const [dockVisible, setDockVisible] = useState(true);

  // Custom lyrics editor state
  const [editingLyrics, setEditingLyrics] = useState(false);
  const [draftLyrics, setDraftLyrics] = useState<LyricLine[]>([]);
  const [savingLyrics, setSavingLyrics] = useState(false);

  // Personal notes state
  const [noteText, setNoteText] = useState('');
  const [noteMood, setNoteMood] = useState<NoteMood>('inspo');
  const [savingNote, setSavingNote] = useState(false);

  // Karaoke chrome auto-fade
  const [karaokeControlsVisible, setKaraokeControlsVisible] = useState(true);
  const karaokeFadeTimer = useRef<number | null>(null);
  const karaokeAuraRef = useRef<HTMLDivElement | null>(null);
  const karaokeLineRef = useRef<HTMLDivElement | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const lyricsContainerRef = useRef<HTMLDivElement | null>(null);
  const lineRefs = useRef<Array<HTMLDivElement | null>>([]);
  const scrollTimeoutRef = useRef<number | null>(null);

  const artist = useMemo(
    () => ARTISTS.find((a) => a.id === currentTrack.artistId) || ARTISTS[0],
    [currentTrack.artistId],
  );
  const album = useMemo(
    () => ALBUMS.find((a) => a.id === currentTrack.albumId) || ALBUMS[0],
    [currentTrack.albumId],
  );
  const albumTracks = useMemo(
    () => TRACKS.filter((t) => t.albumId === album.id),
    [album.id],
  );
  const artistTracks = useMemo(
    () => TRACKS.filter((t) => t.artistId === artist.id),
    [artist.id],
  );
  const richDetail = useMemo(
    () => getTrackRichDetail(currentTrack.id, currentTrack.durationSec),
    [currentTrack.id, currentTrack.durationSec],
  );

  const customLyrics = trackCustomizations[currentTrack.id];
  const backendLyrics = remoteLyrics[currentTrack.id];
  const activeLyrics =
    customLyrics && customLyrics.length > 0
      ? customLyrics
      : backendLyrics && backendLyrics.length > 0
        ? backendLyrics
        : richDetail.lyrics;

  const currentTrackNotes = useMemo(
    () =>
      trackNotes
        .filter((n) => n.trackId === currentTrack.id)
        .sort((a, b) => a.timeSec - b.timeSec),
    [trackNotes, currentTrack.id],
  );

  const nextSong = useMemo(() => {
    if (queue.length <= 1) return null;
    const idx = queue.findIndex((t) => t.id === currentTrack.id);
    if (idx === -1) return queue[0];
    return queue[(idx + 1) % queue.length];
  }, [queue, currentTrack.id]);

  const activeCrateIndex = useMemo(() => {
    const idx = ALBUMS.findIndex((a) => a.id === focusedAlbum.id);
    return idx >= 0 ? idx : 0;
  }, [focusedAlbum.id]);

  const activeLyricIndex = useMemo(() => {
    let active = 0;
    for (let i = 0; i < activeLyrics.length; i++) {
      if (progressSec >= activeLyrics[i].timeSec) {
        active = i;
      } else {
        break;
      }
    }
    return active;
  }, [activeLyrics, progressSec]);

  // Listen to global custom events from keyboard shortcuts
  useEffect(() => {
    const onFlip = () => {
      if (stageOpen && stageMode === 'focus') {
        setIsFlipped((v) => !v);
      }
    };
    const onCrateStep = (ev: Event) => {
      if (!stageOpen || stageMode !== 'crate') return;
      const dir = (ev as CustomEvent<{ dir: number }>).detail?.dir ?? 1;
      const nextIdx = (activeCrateIndex + dir + ALBUMS.length) % ALBUMS.length;
      setFocusedAlbum(ALBUMS[nextIdx]);
    };
    window.addEventListener('velt:toggle-flip', onFlip);
    window.addEventListener('velt:crate-step', onCrateStep);
    return () => {
      window.removeEventListener('velt:toggle-flip', onFlip);
      window.removeEventListener('velt:crate-step', onCrateStep);
    };
  }, [stageOpen, stageMode, activeCrateIndex, setFocusedAlbum]);

  // Beat-synced breathing aura inside Karaoke mode
  useEffect(() => {
    if (!stageOpen || stageMode !== 'karaoke') return;
    const prefersReduced =
      window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    let raf = 0;
    let smooth = 0;
    const loop = () => {
      const target = isPlaying ? audioEngine.getEnergyLevel() : 0;
      smooth += (target - smooth) * 0.16;
      if (karaokeAuraRef.current) {
        const sc = 1 + smooth * 0.24;
        const op = 0.28 + smooth * 0.36;
        karaokeAuraRef.current.style.transform = `scale(${sc.toFixed(3)})`;
        karaokeAuraRef.current.style.opacity = op.toFixed(3);
      }
      if (karaokeLineRef.current) {
        const textScale = 1 + smooth * 0.04;
        karaokeLineRef.current.style.transform = `scale(${textScale.toFixed(4)})`;
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [stageOpen, stageMode, isPlaying]);

  // Reset transient UI when track changes
  useEffect(() => {
    setUserScrolled(false);
    setPlaylistMenuOpen(false);
    setEditingLyrics(false);
    setIsFlipped(false);
  }, [currentTrack.id]);

  // Smooth auto-scroll active lyric line into center
  useEffect(() => {
    if (!stageOpen || stageMode !== 'focus' || tab !== 'lyrics' || editingLyrics || userScrolled) return;
    const container = lyricsContainerRef.current;
    const el = lineRefs.current[activeLyricIndex];
    if (!container || !el) return;
    const targetTop = el.offsetTop - container.clientHeight * 0.36 + el.clientHeight / 2;
    const prefersReduced =
      window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    container.scrollTo({
      top: Math.max(0, targetTop),
      behavior: prefersReduced ? 'auto' : 'smooth',
    });
  }, [activeLyricIndex, stageOpen, stageMode, tab, editingLyrics, userScrolled]);

  const handleLyricsWheel = () => {
    setUserScrolled(true);
    if (scrollTimeoutRef.current) window.clearTimeout(scrollTimeoutRef.current);
    scrollTimeoutRef.current = window.setTimeout(() => {
      setUserScrolled(false);
    }, 6000);
  };

  useEffect(() => {
    return () => {
      if (scrollTimeoutRef.current) window.clearTimeout(scrollTimeoutRef.current);
      if (karaokeFadeTimer.current) window.clearTimeout(karaokeFadeTimer.current);
    };
  }, []);

  const bumpKaraokeControls = () => {
    setKaraokeControlsVisible(true);
    if (karaokeFadeTimer.current) window.clearTimeout(karaokeFadeTimer.current);
    karaokeFadeTimer.current = window.setTimeout(() => {
      setKaraokeControlsVisible(false);
    }, 3200);
  };

  useEffect(() => {
    if (stageOpen && stageMode === 'karaoke') {
      bumpKaraokeControls();
    } else {
      setKaraokeControlsVisible(true);
    }
  }, [stageOpen, stageMode]);

  const flashCopied = (key: string) => {
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1600);
  };

  const handleCopyLyric = async (text: string, key: string) => {
    const ok = await copyText(`"${text}" — ${currentTrack.artistName}, ${currentTrack.title}`);
    if (ok) {
      flashCopied(key);
      notify('Lyric line copied.', 'success');
    } else {
      notify('Could not access clipboard.', 'error');
    }
  };

  const handleShareTrack = async () => {
    const base = `${window.location.origin}${window.location.pathname}`;
    const url = `${base}?track=${encodeURIComponent(currentTrack.id)}&t=${Math.floor(progressSec)}`;
    const ok = await copyText(url);
    if (ok) {
      flashCopied('share');
      notify(`Link copied at ${formatDuration(progressSec)}.`, 'success');
    } else {
      notify('Could not copy share link.', 'error');
    }
  };

  const handleSeekLyric = (timeSec: number) => {
    seek(timeSec);
    setUserScrolled(false);
    if (!isPlaying) togglePlay();
  };

  const handleJumpRoute = (route: 'artist' | 'eq', id?: string) => {
    closeStage();
    navigate(route, id ?? null);
  };

  const openLyricEditor = () => {
    setDraftLyrics(activeLyrics.map((l) => ({ timeSec: Math.round(l.timeSec), text: l.text })));
    setEditingLyrics(true);
  };

  const handleSaveLyrics = async () => {
    setSavingLyrics(true);
    const ok = await saveCustomLyrics(currentTrack.id, draftLyrics);
    setSavingLyrics(false);
    if (ok) setEditingLyrics(false);
  };

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteText.trim()) return;
    setSavingNote(true);
    const ok = await addTrackNote(currentTrack.id, progressSec, noteText, noteMood);
    setSavingNote(false);
    if (ok) setNoteText('');
  };

  const isLiked = likedTrackIds.has(currentTrack.id);
  const isFollowing = followedArtistIds.has(artist.id);
  const activeLyric = activeLyrics[activeLyricIndex];
  const prevLyric = activeLyricIndex > 0 ? activeLyrics[activeLyricIndex - 1] : null;
  const nextLyric1 = activeLyricIndex + 1 < activeLyrics.length ? activeLyrics[activeLyricIndex + 1] : null;
  const nextLyric2 = activeLyricIndex + 2 < activeLyrics.length ? activeLyrics[activeLyricIndex + 2] : null;

  const isCrate = stageMode === 'crate';
  const isKaraoke = stageMode === 'karaoke';

  return (
    <div
      onPointerMove={isKaraoke ? bumpKaraokeControls : undefined}
      className={`fixed inset-0 z-50 flex flex-col bg-[#121212] transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
        stageOpen
          ? 'translate-y-0 opacity-100 pointer-events-auto'
          : 'translate-y-full opacity-0 pointer-events-none'
      }`}
      role="dialog"
      aria-modal="true"
      aria-label={`Studio stage: ${currentTrack.title}`}
      aria-hidden={!stageOpen}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="audio/*,.mp3,.wav,.m4a,.ogg,.flac"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            importAudioFiles(e.target.files);
            e.target.value = '';
          }
        }}
      />

      {/* Ambient Glow Backdrop (Focus & Karaoke; Crate uses Three.js lighting) */}
      {!isCrate && (
        <>
          <div
            ref={isKaraoke ? karaokeAuraRef : undefined}
            className="pointer-events-none absolute inset-0 transition-colors duration-700 will-change-transform"
            style={{
              background: isKaraoke
                ? `radial-gradient(ellipse 68% 58% at 50% 48%, rgba(${currentTrack.accentRgb[0]}, ${currentTrack.accentRgb[1]}, ${currentTrack.accentRgb[2]}, 0.42) 0%, rgba(18,18,18,0.88) 64%, #0d0d0f 100%)`
                : `radial-gradient(ellipse 70% 58% at 22% 28%, rgba(${currentTrack.accentRgb[0]}, ${currentTrack.accentRgb[1]}, ${currentTrack.accentRgb[2]}, 0.34) 0%, rgba(18,18,18,0.88) 62%, #121212 100%)`,
              opacity: isKaraoke ? 0.35 : 1,
            }}
          />
          {!isKaraoke && (
            <div
              className="pointer-events-none absolute inset-0 transition-all duration-700"
              style={{
                background: `radial-gradient(ellipse 55% 45% at 88% 85%, rgba(${currentTrack.accentRgb[0]}, ${currentTrack.accentRgb[1]}, ${currentTrack.accentRgb[2]}, 0.14) 0%, transparent 70%)`,
              }}
            />
          )}
        </>
      )}

      {/* Unified Floating Stage Header */}
      <header
        className={`relative z-30 shrink-0 min-h-14 py-2 px-3 sm:px-8 flex items-center justify-between gap-2 sm:gap-3 transition-opacity duration-300 ${
          isCrate
            ? 'bg-gradient-to-b from-[#0b0b0d]/95 via-[#0b0b0d]/70 to-transparent border-b border-transparent'
            : isKaraoke
              ? `bg-transparent border-b border-transparent ${karaokeControlsVisible ? 'opacity-100' : 'opacity-0 pointer-events-none'}`
              : 'border-b border-white/[0.06]'
        }`}
        style={{ paddingTop: 'max(0.5rem, env(safe-area-inset-top))' }}
      >
        <button
          onClick={isKaraoke ? () => setStageMode('focus') : closeStage}
          className="inline-flex items-center justify-center gap-2 rounded-full bg-[#1f1f1f] hover:bg-[#2c2c2c] text-white h-9 w-9 sm:w-auto sm:px-4 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
          aria-label={isKaraoke ? 'Exit Karaoke mode' : 'Minimize stage'}
        >
          <ChevronDown className="w-4 h-4" />
          <span className="hidden sm:inline">{isKaraoke ? 'Exit Karaoke' : 'Minimize'}</span>
        </button>

        {/* Segmented Focus | Crate | Karaoke Switch */}
        <div
          className="inline-flex items-center rounded-full bg-[#181818] border border-white/[0.09] p-1 gap-0.5 shrink-0"
          role="tablist"
          aria-label="Stage view mode"
        >
          {(
            [
              { id: 'focus', label: 'Focus', icon: Disc3 },
              { id: 'crate', label: 'Crate', icon: ListMusic },
              { id: 'karaoke', label: 'Karaoke', icon: Mic2 },
            ] as Array<{ id: StageMode; label: string; icon: React.ComponentType<{ className?: string }> }>
          ).map(({ id, label, icon: Icon }) => {
            const active = stageMode === id;
            return (
              <button
                key={id}
                role="tab"
                aria-selected={active}
                onClick={() => setStageMode(id)}
                className={`inline-flex items-center gap-1 sm:gap-1.5 rounded-full px-2.5 sm:px-3.5 py-1.5 text-[11px] sm:text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-white text-[#121212]'
                    : 'text-[#b3b3b3] hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        {/* Right Actions */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={() => fileInputRef.current?.click()}
            disabled={isImportingAudio}
            className="hidden md:inline-flex items-center gap-1.5 rounded-full bg-[#1f1f1f] hover:bg-[#2c2c2c] text-[#cbcbcb] hover:text-white px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60"
            title="Import local audio file"
          >
            <Upload className="w-3.5 h-3.5 text-[#1ed760]" />
            <span>{isImportingAudio ? 'Decoding...' : 'Import'}</span>
          </button>

          {activeLyric && !isCrate && (
            <button
              onClick={() => handleCopyLyric(activeLyric.text, 'header-lyric')}
              className="hidden lg:inline-flex items-center gap-1.5 rounded-full bg-[#1f1f1f] hover:bg-[#2c2c2c] text-[#cbcbcb] hover:text-white px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
              title="Copy current lyric line"
            >
              {copiedKey === 'header-lyric' ? (
                <Check className="w-3.5 h-3.5 text-[#1ed760]" />
              ) : (
                <Quote className="w-3.5 h-3.5" />
              )}
              <span>Copy Lyric</span>
            </button>
          )}

          <button
            onClick={handleShareTrack}
            className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#1f1f1f] hover:bg-[#2c2c2c] text-[#cbcbcb] hover:text-white h-9 w-9 sm:w-auto sm:px-3.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
            title="Share link at current timestamp"
            aria-label="Share track link"
          >
            {copiedKey === 'share' ? (
              <Check className="w-3.5 h-3.5 text-[#1ed760]" />
            ) : (
              <Share2 className="w-3.5 h-3.5" />
            )}
            <span className="hidden sm:inline">Share</span>
          </button>
        </div>
      </header>

      {/* ==================== MODE 1: FOCUS (3D Tonearm + Flip Card + Tabs + Waveform) ==================== */}
      {stageMode === 'focus' && (
        <div
          className="relative z-10 flex-1 min-h-0 overflow-y-auto mobile-scroll lg:overflow-hidden"
          style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
        >
          <div className="max-w-[1340px] mx-auto lg:h-full px-4 sm:px-8 py-4 lg:py-7 grid grid-cols-1 lg:grid-cols-[minmax(360px,45%)_minmax(0,55%)] gap-6 lg:gap-10 items-stretch">
            {/* LEFT COLUMN */}
            <div className="flex flex-col justify-between gap-5">
              <div className="my-auto flex flex-col items-center">
                <TiltingVinylCard3D
                  track={currentTrack}
                  isPlaying={isPlaying}
                  isFlipped={isFlipped}
                  onTogglePlay={togglePlay}
                  onToggleFlip={() => setIsFlipped((v) => !v)}
                  albumTracks={albumTracks}
                  onSelectTrack={(t) => playTrack(t, albumTracks)}
                  credits={richDetail.credits}
                  albumLabel={album.label}
                  albumYear={album.year}
                />

                {/* Flip Sleeve & Track Quick Meta */}
                <div className="w-full max-w-[440px] mt-3 flex items-center justify-between gap-3">
                  <button
                    onClick={() => setIsFlipped((v) => !v)}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#1f1f1f] hover:bg-[#2c2c2c] border border-white/[0.08] text-[#cbcbcb] hover:text-white px-3.5 py-1.5 text-[11px] font-bold transition-colors cursor-pointer"
                    title="Flip sleeve to back liner notes (F)"
                  >
                    <RotateCw className="w-3.5 h-3.5 text-[#1ed760]" />
                    {isFlipped ? 'Show Front Cover' : 'Flip for Liner Notes'}
                  </button>
                  <span className="font-mono text-[11px] text-[#8a8a8a] tabular-nums hidden sm:inline">
                    Space · ←/→ · F · K
                  </span>
                </div>

                {/* Track Title & Actions */}
                <div className="w-full max-w-[440px] mt-4 flex items-start justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white truncate">
                      {currentTrack.title}
                    </h2>
                    <div className="flex items-center gap-2 mt-1 text-sm text-[#cbcbcb]">
                      <button
                        onClick={() => handleJumpRoute('artist', artist.id)}
                        className="font-semibold hover:text-white hover:underline truncate cursor-pointer"
                      >
                        {currentTrack.artistName}
                      </button>
                      <span className="text-[#7c7c7c]" aria-hidden="true">·</span>
                      <span className="text-[#b3b3b3] truncate">{currentTrack.albumTitle}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0 pt-1 relative">
                    <button
                      onClick={() => toggleLikeTrack(currentTrack.id)}
                      className={`w-9 h-9 rounded-full bg-[#1f1f1f] hover:bg-[#2c2c2c] flex items-center justify-center transition-colors cursor-pointer ${
                        isLiked ? 'text-[#1ed760]' : 'text-[#cbcbcb] hover:text-white'
                      }`}
                      aria-label={isLiked ? 'Remove from Liked Tracks' : 'Save to Liked Tracks'}
                    >
                      <Heart className={`w-4 h-4 ${isLiked ? 'fill-[#1ed760]' : ''}`} />
                    </button>
                    <button
                      onClick={() => setPlaylistMenuOpen((v) => !v)}
                      className="w-9 h-9 rounded-full bg-[#1f1f1f] hover:bg-[#2c2c2c] text-[#cbcbcb] hover:text-white flex items-center justify-center transition-colors cursor-pointer"
                      aria-label="Add to playlist"
                    >
                      <Plus className="w-4 h-4" />
                    </button>

                    {playlistMenuOpen && (
                      <div className="absolute right-0 bottom-11 z-40 w-52 bg-[#252525] rounded-xl velt-shadow-heavy border border-white/10 py-1.5">
                        <p className="px-3 py-1 text-[11px] font-bold text-[#8a8a8a]">Add to playlist</p>
                        {playlists.length === 0 ? (
                          <button
                            onClick={() => {
                              setPlaylistMenuOpen(false);
                              closeStage();
                              navigate('library');
                            }}
                            className="w-full text-left px-3 py-2 text-xs text-white hover:bg-white/10 cursor-pointer"
                          >
                            Open Library to create one
                          </button>
                        ) : (
                          playlists.map((pl) => (
                            <button
                              key={pl.id}
                              onClick={() => {
                                addTrackToPlaylist(pl.id, currentTrack.id);
                                setPlaylistMenuOpen(false);
                              }}
                              className="w-full text-left px-3 py-2 text-xs text-white hover:bg-white/10 truncate cursor-pointer"
                            >
                              {pl.title}
                            </button>
                          ))
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Transport Controls */}
                <div className="w-full max-w-[440px] mt-5 flex items-center justify-center gap-4">
                  <button
                    onClick={toggleShuffle}
                    className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                      shuffle ? 'text-[#1ed760]' : 'text-[#b3b3b3] hover:text-white'
                    }`}
                    aria-label="Toggle shuffle"
                  >
                    <Shuffle className="w-4 h-4" />
                  </button>
                  <button
                    onClick={prevTrack}
                    className="w-10 h-10 rounded-full bg-[#1f1f1f] hover:bg-[#2c2c2c] text-white flex items-center justify-center transition-colors cursor-pointer"
                    aria-label="Previous track"
                  >
                    <SkipBack className="w-5 h-5 fill-current" />
                  </button>
                  <button
                    onClick={togglePlay}
                    className="w-14 h-14 rounded-full bg-[#1ed760] hover:bg-[#3be477] hover:scale-105 text-[#121212] flex items-center justify-center transition-all cursor-pointer velt-shadow-heavy"
                    aria-label={isPlaying ? 'Pause' : 'Play'}
                  >
                    {isPlaying ? (
                      <Pause className="w-6 h-6 fill-current" />
                    ) : (
                      <Play className="w-6 h-6 fill-current ml-0.5" />
                    )}
                  </button>
                  <button
                    onClick={nextTrack}
                    className="w-10 h-10 rounded-full bg-[#1f1f1f] hover:bg-[#2c2c2c] text-white flex items-center justify-center transition-colors cursor-pointer"
                    aria-label="Next track"
                  >
                    <SkipForward className="w-5 h-5 fill-current" />
                  </button>
                  <button
                    onClick={cycleRepeat}
                    className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                      repeat !== 'off' ? 'text-[#1ed760]' : 'text-[#b3b3b3] hover:text-white'
                    }`}
                    aria-label={`Repeat mode: ${repeat}`}
                  >
                    {repeat === 'one' ? <Repeat1 className="w-4 h-4" /> : <Repeat className="w-4 h-4" />}
                  </button>
                  <button
                    onClick={toggleMute}
                    className="w-9 h-9 rounded-full flex items-center justify-center text-[#b3b3b3] hover:text-white transition-colors cursor-pointer"
                    aria-label={isMuted ? 'Unmute' : 'Mute'}
                  >
                    {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* Next Song Preview */}
              {nextSong && (
                <button
                  onClick={() => playTrack(nextSong)}
                  className="w-full max-w-[440px] mx-auto bg-[#181818]/90 hover:bg-[#252525] border border-white/[0.07] rounded-xl px-3.5 py-2.5 flex items-center gap-3 text-left transition-colors cursor-pointer velt-shadow-medium"
                >
                  <ArtworkFrame
                    src={nextSong.coverImage}
                    alt={nextSong.title}
                    accentHex={nextSong.accentHex}
                    className="w-10 h-10 shrink-0"
                    rounded="rounded-md"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-semibold text-[#8a8a8a]">Up next</p>
                    <p className="text-sm font-bold text-white truncate">{nextSong.title}</p>
                    <p className="text-xs text-[#b3b3b3] truncate">{nextSong.artistName}</p>
                  </div>
                  <span className="font-mono text-xs text-[#b3b3b3] tabular-nums shrink-0">
                    {formatDuration(nextSong.durationSec)}
                  </span>
                  <span className="w-8 h-8 rounded-full bg-[#1f1f1f] text-white flex items-center justify-center shrink-0">
                    <SkipForward className="w-3.5 h-3.5 fill-current" />
                  </span>
                </button>
              )}
            </div>

            {/* RIGHT COLUMN: Tabs + Live Waveform Scrubber Footer */}
            <div className="flex flex-col min-h-[460px] lg:min-h-0 bg-[#181818]/80 rounded-2xl border border-white/[0.08] velt-shadow-heavy overflow-hidden">
              {/* Tab Bar */}
              <div className="shrink-0 flex items-center justify-between gap-2 px-4 sm:px-5 py-3 border-b border-white/[0.06]">
                <div className="flex items-center gap-1 overflow-x-auto">
                  {(
                    [
                      { id: 'lyrics', label: 'Lyrics', icon: Quote },
                      { id: 'queue', label: 'Queue', icon: ListMusic },
                      { id: 'artist', label: 'Artist', icon: User },
                      { id: 'notes', label: `Notes${currentTrackNotes.length ? ` (${currentTrackNotes.length})` : ''}`, icon: StickyNote },
                      { id: 'details', label: 'Details', icon: Sliders },
                    ] as const
                  ).map(({ id, label, icon: Icon }) => {
                    const active = tab === id;
                    return (
                      <button
                        key={id}
                        onClick={() => setTab(id)}
                        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                          active
                            ? 'bg-white text-[#121212]'
                            : 'text-[#b3b3b3] hover:text-white hover:bg-white/[0.06]'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        {label}
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {tab === 'lyrics' && !editingLyrics && userScrolled && (
                    <button
                      onClick={() => setUserScrolled(false)}
                      className="rounded-full bg-[#1ed760] text-[#121212] px-3 py-1 text-[11px] font-bold cursor-pointer whitespace-nowrap"
                    >
                      Sync
                    </button>
                  )}
                  {tab === 'lyrics' && !editingLyrics && (
                    <button
                      onClick={openLyricEditor}
                      className="inline-flex items-center gap-1 rounded-full bg-[#242424] hover:bg-[#333333] text-white px-3 py-1 text-[11px] font-bold cursor-pointer whitespace-nowrap"
                    >
                      <Pencil className="w-3 h-3" />
                      Edit
                    </button>
                  )}
                </div>
              </div>

              {/* Active Tab Panel */}
              <div className="flex-1 min-h-0 relative overflow-hidden">
                {/* LYRICS (View + Edit Mode) */}
                {tab === 'lyrics' && !editingLyrics && (
                  <div
                    ref={lyricsContainerRef}
                    onWheel={handleLyricsWheel}
                    onTouchMove={handleLyricsWheel}
                    className="h-full overflow-y-auto px-5 sm:px-7 py-7 space-y-5"
                  >
                    {customLyrics && (
                      <div className="flex items-center justify-between text-[11px] text-[#8a8a8a] pb-2 border-b border-white/[0.06]">
                        <span>Custom synced lyrics (cloud saved)</span>
                        <button
                          onClick={() => resetCustomLyrics(currentTrack.id)}
                          className="inline-flex items-center gap-1 text-[#cbcbcb] hover:text-white font-semibold cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          Reset default
                        </button>
                      </div>
                    )}

                    {activeLyrics.map((line, idx) => {
                      const isActive = idx === activeLyricIndex;
                      const isPast = idx < activeLyricIndex;
                      return (
                        <div
                          key={`${currentTrack.id}-${idx}`}
                          ref={(el) => {
                            lineRefs.current[idx] = el;
                          }}
                          className="group"
                        >
                          {line.section && (
                            <p className="text-[11px] font-semibold text-[#8a8a8a] mb-1.5">
                              {line.section}
                            </p>
                          )}
                          <div className="flex items-start justify-between gap-3">
                            <button
                              onClick={() => handleSeekLyric(line.timeSec)}
                              className={`text-left flex-1 transition-all duration-200 cursor-pointer leading-snug ${
                                isActive
                                  ? 'text-white font-display text-2xl sm:text-[1.7rem] font-extrabold scale-[1.01] origin-left'
                                  : isPast
                                    ? 'text-[#cbcbcb]/45 hover:text-white font-display text-lg sm:text-xl font-bold'
                                    : 'text-[#cbcbcb]/75 hover:text-white font-display text-lg sm:text-xl font-bold'
                              }`}
                            >
                              {line.text}
                            </button>

                            <div className="flex items-center gap-1.5 pt-1 shrink-0">
                              <span
                                className={`font-mono text-[11px] tabular-nums transition-opacity ${
                                  isActive
                                    ? 'text-[#1ed760] opacity-100'
                                    : 'text-[#7c7c7c] opacity-0 group-hover:opacity-100'
                                }`}
                              >
                                {formatDuration(line.timeSec)}
                              </span>
                              <button
                                onClick={() => handleCopyLyric(line.text, `line-${idx}`)}
                                className={`p-1 rounded-full hover:bg-white/10 text-[#8a8a8a] hover:text-white transition-opacity cursor-pointer ${
                                  isActive ? 'opacity-80' : 'opacity-0 group-hover:opacity-100'
                                }`}
                                aria-label="Copy lyric line"
                                title="Copy line"
                              >
                                {copiedKey === `line-${idx}` ? (
                                  <Check className="w-3.5 h-3.5 text-[#1ed760]" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                    <div className="h-16" aria-hidden="true" />
                  </div>
                )}

                {tab === 'lyrics' && editingLyrics && (
                  <div className="h-full flex flex-col p-4 sm:p-5 gap-3">
                    <div className="flex items-center justify-between gap-2 shrink-0">
                      <p className="text-xs font-bold text-white">
                        Edit lyrics & pin timestamps ({draftLyrics.length}/60)
                      </p>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => setEditingLyrics(false)}
                          className="rounded-full bg-[#242424] hover:bg-[#333333] text-white px-3 py-1.5 text-xs font-semibold cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          onClick={handleSaveLyrics}
                          disabled={savingLyrics}
                          className="rounded-full bg-[#1ed760] hover:bg-[#3be477] text-[#121212] px-4 py-1.5 text-xs font-bold cursor-pointer disabled:opacity-60"
                        >
                          {savingLyrics ? 'Saving...' : 'Save to Cloud'}
                        </button>
                      </div>
                    </div>

                    <div className="flex-1 min-h-0 overflow-y-auto space-y-2 pr-1">
                      {draftLyrics.map((line, idx) => (
                        <div key={idx} className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              const next = [...draftLyrics];
                              next[idx] = { ...next[idx], timeSec: Math.floor(progressSec) };
                              setDraftLyrics(next);
                            }}
                            title="Stamp current playback time"
                            className="shrink-0 rounded-full bg-[#242424] hover:bg-[#1ed760] hover:text-[#121212] text-[#1ed760] px-2.5 py-1.5 font-mono text-[11px] font-bold tabular-nums transition-colors cursor-pointer"
                          >
                            {formatDuration(line.timeSec)}
                          </button>
                          <input
                            type="text"
                            value={line.text}
                            maxLength={200}
                            onChange={(e) => {
                              const next = [...draftLyrics];
                              next[idx] = { ...next[idx], text: e.target.value };
                              setDraftLyrics(next);
                            }}
                            className="flex-1 min-w-0 rounded-lg bg-[#121212] border border-white/10 focus:border-[#1ed760] px-3 py-1.5 text-xs text-white outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => setDraftLyrics(draftLyrics.filter((_, i) => i !== idx))}
                            aria-label="Delete lyric line"
                            className="p-1.5 rounded-full text-[#8a8a8a] hover:text-[#e05368] hover:bg-white/5 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        if (draftLyrics.length >= 60) {
                          notify('Maximum of 60 lyric lines per track.', 'warning');
                          return;
                        }
                        setDraftLyrics([
                          ...draftLyrics,
                          { timeSec: Math.floor(progressSec), text: 'New lyric line' },
                        ]);
                      }}
                      className="shrink-0 w-full rounded-full border border-dashed border-white/20 hover:border-[#1ed760] py-2 text-xs font-bold text-[#cbcbcb] hover:text-white transition-colors cursor-pointer"
                    >
                      + Pin new line at {formatDuration(progressSec)}
                    </button>
                  </div>
                )}

                {/* QUEUE */}
                {tab === 'queue' && (
                  <div className="h-full overflow-y-auto p-4 space-y-1">
                    <p className="px-2 pb-2 text-xs font-semibold text-[#8a8a8a]">
                      Playing queue · {queue.length} tracks
                    </p>
                    {queue.map((t, idx) => {
                      const active = t.id === currentTrack.id;
                      return (
                        <button
                          key={`${t.id}-${idx}`}
                          onClick={() => playTrack(t)}
                          className={`w-full flex items-center gap-3 px-2.5 py-2 rounded-lg text-left transition-colors cursor-pointer ${
                            active ? 'bg-white/[0.1]' : 'hover:bg-white/[0.05]'
                          }`}
                        >
                          <span
                            className={`w-5 text-center font-mono text-xs tabular-nums ${
                              active ? 'text-[#1ed760] font-bold' : 'text-[#8a8a8a]'
                            }`}
                          >
                            {idx + 1}
                          </span>
                          <ArtworkFrame
                            src={t.coverImage}
                            alt={t.title}
                            accentHex={t.accentHex}
                            className="w-10 h-10 shrink-0"
                            rounded="rounded"
                          />
                          <div className="min-w-0 flex-1">
                            <p className={`text-sm font-semibold truncate ${active ? 'text-[#1ed760]' : 'text-white'}`}>
                              {t.title}
                            </p>
                            <p className="text-xs text-[#b3b3b3] truncate">
                              {t.isLocal ? 'Imported Audio' : `${t.artistName} · ${t.albumTitle}`}
                            </p>
                          </div>
                          <span className="font-mono text-xs text-[#b3b3b3] tabular-nums">
                            {formatDuration(t.durationSec)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* ARTIST */}
                {tab === 'artist' && (
                  <div className="h-full overflow-y-auto p-5 sm:p-6 space-y-6">
                    <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                      <ArtworkFrame
                        src={artist.avatarImage}
                        alt={artist.name}
                        accentHex={artist.accentHex}
                        className="w-24 h-24 shrink-0 velt-shadow-medium"
                        rounded="rounded-full"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-[#cbcbcb] mb-1">
                          {artist.verified && <BadgeCheck className="w-4 h-4 text-[#539df5]" />}
                          <span>{artist.origin} · {artist.genres.join(', ')}</span>
                        </div>
                        <h3 className="text-2xl font-extrabold text-white truncate">{artist.name}</h3>
                        <p className="font-mono text-xs text-[#b3b3b3] tabular-nums mt-0.5">
                          {formatCompactNumber(artist.monthlyListeners)} monthly listeners
                        </p>
                      </div>
                    </div>

                    <p className="text-sm text-[#cbcbcb] leading-relaxed">{artist.bio}</p>

                    <div className="flex flex-wrap items-center gap-2.5">
                      <button
                        onClick={() => toggleFollowArtist(artist.id)}
                        className={`rounded-full px-5 py-2 velt-pill-label border transition-colors cursor-pointer ${
                          isFollowing
                            ? 'border-[#1ed760] text-[#1ed760] bg-[#1ed760]/10'
                            : 'border-[#7c7c7c] text-white hover:border-white'
                        }`}
                      >
                        {isFollowing ? 'Following' : 'Follow'}
                      </button>
                      <button
                        onClick={() => handleJumpRoute('artist', artist.id)}
                        className="rounded-full bg-[#1f1f1f] hover:bg-[#2c2c2c] text-white px-5 py-2 velt-pill-label transition-colors cursor-pointer"
                      >
                        Full Discography
                      </button>
                    </div>

                    <div className="pt-2 border-t border-white/[0.06] space-y-1.5">
                      <p className="text-xs font-bold text-[#8a8a8a] mb-2">More from {artist.name}</p>
                      {artistTracks.map((t) => {
                        const active = t.id === currentTrack.id;
                        return (
                          <button
                            key={t.id}
                            onClick={() => playTrack(t, artistTracks)}
                            className={`w-full flex items-center gap-3 px-2.5 py-2 rounded-lg text-left transition-colors cursor-pointer ${
                              active ? 'bg-white/[0.09]' : 'hover:bg-white/[0.05]'
                            }`}
                          >
                            <ArtworkFrame src={t.coverImage} alt={t.title} className="w-9 h-9 shrink-0" rounded="rounded" />
                            <div className="min-w-0 flex-1">
                              <p className={`text-sm font-semibold truncate ${active ? 'text-[#1ed760]' : 'text-white'}`}>
                                {t.title}
                              </p>
                              <p className="font-mono text-[11px] text-[#8a8a8a] tabular-nums">
                                {formatCompactNumber(t.plays)} plays
                              </p>
                            </div>
                            <span className="font-mono text-xs text-[#b3b3b3] tabular-nums">
                              {formatDuration(t.durationSec)}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* PERSONAL NOTES & MOOD MARKERS */}
                {tab === 'notes' && (
                  <div className="h-full flex flex-col p-4 sm:p-5 gap-4">
                    <form onSubmit={handleAddNote} className="shrink-0 space-y-3 bg-[#121212]/70 rounded-xl p-3.5 border border-white/[0.07]">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {MOOD_LIST.map((m) => {
                          const selected = noteMood === m;
                          return (
                            <button
                              key={m}
                              type="button"
                              onClick={() => setNoteMood(m)}
                              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold transition-colors cursor-pointer ${
                                selected
                                  ? 'text-[#121212]'
                                  : 'bg-[#1f1f1f] text-[#cbcbcb] hover:text-white'
                              }`}
                              style={selected ? { backgroundColor: MOOD_COLORS[m] } : undefined}
                            >
                              <span
                                className="w-2 h-2 rounded-full"
                                style={{ backgroundColor: selected ? '#121212' : MOOD_COLORS[m] }}
                              />
                              {MOOD_LABELS[m]}
                            </button>
                          );
                        })}
                      </div>

                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={noteText}
                          maxLength={240}
                          onChange={(e) => setNoteText(e.target.value)}
                          placeholder="Capture a moment, chord change, or mood..."
                          className="flex-1 min-w-0 rounded-full bg-[#1f1f1f] border border-white/10 focus:border-[#1ed760] px-4 py-2 text-xs text-white placeholder:text-[#7c7c7c] outline-none"
                        />
                        <button
                          type="submit"
                          disabled={savingNote || !noteText.trim()}
                          className="inline-flex items-center gap-1.5 rounded-full bg-[#1ed760] hover:bg-[#3be477] text-[#121212] px-4 py-2 text-xs font-bold cursor-pointer whitespace-nowrap disabled:opacity-50"
                        >
                          <Pin className="w-3.5 h-3.5" />
                          Pin {formatDuration(progressSec)}
                        </button>
                      </div>
                    </form>

                    <div className="flex-1 min-h-0 overflow-y-auto space-y-2 pr-1">
                      {currentTrackNotes.length === 0 ? (
                        <div className="h-full flex flex-col items-center justify-center text-center px-6 text-[#8a8a8a]">
                          <StickyNote className="w-8 h-8 mb-2 opacity-50" />
                          <p className="text-sm font-semibold text-[#cbcbcb]">No pinned moments yet</p>
                          <p className="text-xs mt-1">
                            Pin a note above and it shows up as a clickable marker on the waveform below.
                          </p>
                        </div>
                      ) : (
                        currentTrackNotes.map((note) => (
                          <div
                            key={note.id}
                            className="flex items-start gap-3 rounded-xl bg-[#121212]/65 hover:bg-[#1f1f1f]/80 border border-white/[0.06] px-3.5 py-2.5 transition-colors"
                          >
                            <button
                              onClick={() => handleSeekLyric(note.timeSec)}
                              className="shrink-0 mt-0.5 rounded-full px-2.5 py-1 font-mono text-[11px] font-bold text-[#121212] tabular-nums cursor-pointer"
                              style={{ backgroundColor: MOOD_COLORS[note.mood] }}
                              title="Jump to this moment"
                            >
                              {formatDuration(note.timeSec)}
                            </button>
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-semibold text-white leading-relaxed">{note.text}</p>
                              <p className="text-[10px] font-semibold text-[#8a8a8a] mt-0.5">
                                {MOOD_LABELS[note.mood]}
                              </p>
                            </div>
                            <button
                              onClick={() => deleteTrackNote(note.id)}
                              className="p-1.5 rounded-full text-[#7c7c7c] hover:text-[#e05368] hover:bg-white/5 cursor-pointer shrink-0"
                              aria-label="Delete note"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}

                {/* DETAILS & CREDITS */}
                {tab === 'details' && (
                  <div className="h-full overflow-y-auto p-5 sm:p-6 space-y-6">
                    <div>
                      <p className="text-xs font-bold text-[#8a8a8a] mb-1.5">Liner Notes</p>
                      <p className="text-sm text-[#cbcbcb] leading-relaxed">
                        {currentTrack.isLocal
                          ? 'Real local audio decoded directly in your browser and routed through Velt’s 5-band equalizer and spatial convolution room engine.'
                          : richDetail.credits.releaseNote}
                      </p>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                      {[
                        { label: 'Album', value: currentTrack.albumTitle },
                        { label: 'Year', value: String(album.year) },
                        { label: 'Genre', value: currentTrack.genre },
                        { label: 'BPM', value: String(currentTrack.bpm), mono: true },
                        { label: 'Format', value: currentTrack.musicalKey, mono: true },
                        { label: 'Plays', value: formatCompactNumber(currentTrack.plays), mono: true },
                      ].map((item) => (
                        <div key={item.label} className="bg-[#121212]/70 rounded-xl p-3 border border-white/[0.05]">
                          <p className="text-[11px] text-[#8a8a8a] font-semibold">{item.label}</p>
                          <p
                            className={`text-sm font-bold text-white mt-0.5 truncate ${
                              item.mono ? 'font-mono tabular-nums' : ''
                            }`}
                          >
                            {item.value}
                          </p>
                        </div>
                      ))}
                    </div>

                    <div className="divide-y divide-white/[0.06] border-t border-b border-white/[0.06]">
                      {[
                        { role: 'Produced by', name: richDetail.credits.producer },
                        { role: 'Mixed by', name: richDetail.credits.mixer },
                        { role: 'Mastered by', name: richDetail.credits.masteredBy },
                        { role: 'Label & Catalog', name: `${album.label} · ${richDetail.credits.catalogNo}` },
                        { role: 'Audio Profile', name: richDetail.credits.spatialProfile },
                      ].map((row) => (
                        <div key={row.role} className="flex items-center justify-between gap-4 py-2.5 text-xs">
                          <span className="text-[#8a8a8a] font-semibold shrink-0">{row.role}</span>
                          <span className="text-white font-semibold text-right truncate">{row.name}</span>
                        </div>
                      ))}
                    </div>

                    <div className="bg-[#121212]/80 rounded-xl p-4 border border-white/[0.07] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <p className="text-[11px] font-semibold text-[#8a8a8a]">Active Spatial Signal Chain</p>
                        <p className="text-sm font-bold text-white mt-0.5">
                          {eqSettings.bypass
                            ? 'Equalizer Bypassed'
                            : `${ROOM_LABELS[eqSettings.roomMode] || eqSettings.roomMode} · ${Math.round(eqSettings.reverbMix * 100)}% room depth`}
                        </p>
                      </div>
                      <button
                        onClick={() => handleJumpRoute('eq')}
                        className="inline-flex items-center justify-center gap-2 rounded-full bg-[#1ed760] hover:bg-[#3be477] text-[#121212] px-4 py-2 velt-pill-label cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <Sliders className="w-3.5 h-3.5" />
                        Open EQ Studio
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Persistent Live Waveform Scrubber Bar Beneath Lyrics & Tabs */}
              <div className="shrink-0 px-4 sm:px-6 pt-3 pb-3.5 border-t border-white/[0.07] bg-[#141416]">
                <WaveformScrubber
                  track={currentTrack}
                  progressSec={progressSec}
                  isPlaying={isPlaying}
                  notes={currentTrackNotes}
                  onSeek={seek}
                  onSelectNote={(note) => {
                    setTab('notes');
                    notify(`${MOOD_LABELS[note.mood]} note · ${formatDuration(note.timeSec)}`, 'info');
                  }}
                  height={50}
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================== MODE 2: CRATE (Full-Viewport 3D Album Carousel, ZERO backdrop-filter) ==================== */}
      {stageMode === 'crate' && (
        <div className="relative flex-1 min-h-0 bg-[#0b0b0d]">
          <div className="absolute inset-0">
            <AlbumCarousel3D
              albums={ALBUMS}
              activeIndex={activeCrateIndex}
              isPlaying={isPlaying}
              cameraPreset={cameraPreset}
              vinylExposed={vinylExposed}
              onSelectIndex={(idx) => setFocusedAlbum(ALBUMS[idx])}
              onPlayAlbum={(alb) => {
                const tracks = TRACKS.filter((t) => t.albumId === alb.id);
                if (tracks.length > 0) {
                  setFocusedAlbum(alb);
                  playTrack(tracks[0], tracks);
                }
              }}
            />
          </div>

          {/* Collapsible Solid-Dark Bottom Dock (NO backdrop-filter over WebGL) */}
          <div
            className="absolute left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-2 max-w-[94vw] w-max"
            style={{ bottom: 'max(1.1rem, calc(0.5rem + env(safe-area-inset-bottom)))' }}
          >
            <button
              onClick={() => setDockVisible((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#181818] hover:bg-[#252525] border border-white/10 px-3.5 py-1 text-[11px] font-bold text-[#cbcbcb] hover:text-white cursor-pointer"
            >
              {dockVisible ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
              {dockVisible ? 'Hide Controls' : 'Show Controls'}
              {dockVisible ? <ChevronDown className="w-3 h-3" /> : <ChevronUp className="w-3 h-3" />}
            </button>

            {dockVisible && (
              <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-3 rounded-2xl bg-[#181818] border border-white/10 px-4 py-2.5 velt-shadow-heavy">
                <div className="min-w-0 max-w-[160px] pr-2 border-r border-white/10 hidden sm:block">
                  <p className="text-xs font-extrabold text-white truncate">{focusedAlbum.title}</p>
                  <p className="text-[11px] text-[#b3b3b3] truncate">{focusedAlbum.artistName}</p>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => setFocusedAlbum(ALBUMS[(activeCrateIndex - 1 + ALBUMS.length) % ALBUMS.length])}
                    className="w-8 h-8 rounded-full bg-[#242424] hover:bg-[#333333] text-white flex items-center justify-center cursor-pointer"
                    aria-label="Previous album"
                  >
                    <SkipBack className="w-3.5 h-3.5 fill-current" />
                  </button>
                  <button
                    onClick={() => {
                      const tracks = TRACKS.filter((t) => t.albumId === focusedAlbum.id);
                      if (tracks.length > 0) {
                        if (currentTrack.albumId === focusedAlbum.id) {
                          togglePlay();
                        } else {
                          playTrack(tracks[0], tracks);
                        }
                      }
                    }}
                    className="w-10 h-10 rounded-full bg-[#1ed760] hover:bg-[#3be477] text-[#121212] flex items-center justify-center cursor-pointer"
                    aria-label="Play focused album"
                  >
                    {isPlaying && currentTrack.albumId === focusedAlbum.id ? (
                      <Pause className="w-4 h-4 fill-current" />
                    ) : (
                      <Play className="w-4 h-4 fill-current ml-0.5" />
                    )}
                  </button>
                  <button
                    onClick={() => setFocusedAlbum(ALBUMS[(activeCrateIndex + 1) % ALBUMS.length])}
                    className="w-8 h-8 rounded-full bg-[#242424] hover:bg-[#333333] text-white flex items-center justify-center cursor-pointer"
                    aria-label="Next album"
                  >
                    <SkipForward className="w-3.5 h-3.5 fill-current" />
                  </button>
                </div>

                <div className="flex items-center gap-1 pl-2 border-l border-white/10">
                  {(['showcase', 'close', 'overhead'] as CarouselCameraPreset[]).map((preset) => (
                    <button
                      key={preset}
                      onClick={() => setCameraPreset(preset)}
                      className={`rounded-full px-3 py-1.5 text-[11px] font-bold capitalize cursor-pointer ${
                        cameraPreset === preset
                          ? 'bg-white text-[#121212]'
                          : 'bg-[#242424] text-[#cbcbcb] hover:text-white'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                  <button
                    onClick={() => setVinylExposed((v) => !v)}
                    className={`rounded-full px-3 py-1.5 text-[11px] font-bold cursor-pointer ${
                      vinylExposed ? 'bg-[#1ed760] text-[#121212]' : 'bg-[#242424] text-[#cbcbcb]'
                    }`}
                  >
                    Vinyl Out
                  </button>
                  <button
                    onClick={() => handleJumpRoute('eq')}
                    className="hidden md:inline-flex items-center gap-1 rounded-full bg-[#242424] hover:bg-[#333333] text-white px-3 py-1.5 text-[11px] font-bold cursor-pointer"
                  >
                    <Sliders className="w-3 h-3" />
                    EQ
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================== MODE 3: KARAOKE (Full-Screen Distraction-Free Synced Lyrics) ==================== */}
      {stageMode === 'karaoke' && (
        <div
          onClick={bumpKaraokeControls}
          className="relative z-10 flex-1 min-h-0 flex flex-col justify-between px-5 sm:px-12"
          style={{ paddingBottom: 'max(1.75rem, calc(1rem + env(safe-area-inset-bottom)))' }}
        >
          <div className="flex-1 min-h-0 flex flex-col items-center justify-center text-center max-w-4xl mx-auto gap-5 sm:gap-7">
            <div className="flex flex-col items-center gap-1 mb-2 opacity-80">
              <p className="text-sm font-bold text-white">{currentTrack.title}</p>
              <p className="text-xs text-[#cbcbcb]">{currentTrack.artistName}</p>
            </div>

            {prevLyric && (
              <button
                onClick={() => handleSeekLyric(prevLyric.timeSec)}
                className="font-display text-xl sm:text-2xl font-bold text-white/30 hover:text-white/60 transition-colors cursor-pointer"
              >
                {prevLyric.text}
              </button>
            )}

            <div ref={karaokeLineRef} className="will-change-transform transition-colors duration-300">
              <button
                onClick={() => activeLyric && handleSeekLyric(activeLyric.timeSec)}
                className="font-display text-3xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-white leading-tight cursor-pointer drop-shadow-[0_10px_34px_rgba(0,0,0,0.65)]"
              >
                {activeLyric?.text || 'Instrumental moment'}
              </button>
            </div>

            {nextLyric1 && (
              <button
                onClick={() => handleSeekLyric(nextLyric1.timeSec)}
                className="font-display text-xl sm:text-2xl font-bold text-white/45 hover:text-white/80 transition-colors cursor-pointer"
              >
                {nextLyric1.text}
              </button>
            )}

            {nextLyric2 && (
              <button
                onClick={() => handleSeekLyric(nextLyric2.timeSec)}
                className="font-display text-base sm:text-lg font-semibold text-white/25 hover:text-white/60 transition-colors cursor-pointer"
              >
                {nextLyric2.text}
              </button>
            )}
          </div>

          {/* Minimal Auto-Fading Karaoke Transport */}
          <div
            className={`max-w-xl w-full mx-auto space-y-3 transition-opacity duration-500 ${
              karaokeControlsVisible ? 'opacity-100' : 'opacity-0 pointer-events-none'
            }`}
          >
            <div className="flex items-center gap-3">
              <span className="font-mono text-xs text-[#cbcbcb] tabular-nums w-10 text-right">
                {formatDuration(progressSec)}
              </span>
              <input
                type="range"
                min={0}
                max={currentTrack.durationSec}
                value={progressSec}
                onChange={(e) => seek(Number(e.target.value))}
                className="velt-slider flex-1"
                aria-label="Seek track"
              />
              <span className="font-mono text-xs text-[#cbcbcb] tabular-nums w-10">
                {formatDuration(currentTrack.durationSec)}
              </span>
            </div>

            <div className="flex items-center justify-center gap-4">
              <button
                onClick={prevTrack}
                className="w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
                aria-label="Previous track"
              >
                <SkipBack className="w-5 h-5 fill-current" />
              </button>
              <button
                onClick={togglePlay}
                className="w-13 h-13 rounded-full bg-[#1ed760] hover:bg-[#3be477] text-[#121212] flex items-center justify-center cursor-pointer velt-shadow-heavy"
                aria-label={isPlaying ? 'Pause' : 'Play'}
              >
                {isPlaying ? <Pause className="w-6 h-6 fill-current" /> : <Play className="w-6 h-6 fill-current ml-0.5" />}
              </button>
              <button
                onClick={nextTrack}
                className="w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
                aria-label="Next track"
              >
                <SkipForward className="w-5 h-5 fill-current" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
