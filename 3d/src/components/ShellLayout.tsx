import {
  ChevronLeft,
  Disc3,
  Heart,
  Home,
  Layers,
  Library,
  ListMusic,
  LogOut,
  Maximize2,
  Palette,
  Pause,
  Play,
  Plus,
  Repeat,
  Repeat1,
  Search,
  Shuffle,
  SkipBack,
  SkipForward,
  Sliders,
  Sparkles,
  Upload,
  User,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { useVelt, type VeltRoute } from '../context/VeltContext';
import { formatDuration } from '../data/catalog';
import { VELT_STYLES, VELT_THEMES } from '../data/themes';
import { ArtworkFrame } from './ArtworkCard';
import { MusicCardSheet } from './MusicCardSheet';
import { OfflineIndicator } from './OfflineIndicator';
import { PWAInstallButton } from './PWAInstallButton';

const NAV_ITEMS: Array<{ route: VeltRoute; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { route: 'home', label: 'Home', icon: Home },
  { route: 'search', label: 'Search', icon: Search },
  { route: 'library', label: 'Library', icon: Library },
  { route: 'stage', label: '3D Stage', icon: Disc3 },
  { route: 'eq', label: 'EQ & Space', icon: Sliders },
  { route: 'studio', label: 'Cover Studio', icon: Layers },
  { route: 'profile', label: 'Profile', icon: User },
];

const MOBILE_NAV_ROUTES: VeltRoute[] = ['home', 'search', 'library', 'stage', 'profile'];

export function ShellLayout({ children }: { children: React.ReactNode }) {
  const {
    user,
    signIn,
    signOut,
    route,
    routeId,
    navigate,
    goBack,
    canGoBack,
    glowEnabled,
    toggleGlow,
    theme,
    uiStyle,
    setTheme,
    setUiStyle,
    profileDisplayName,
    currentTrack,
    queue,
    isPlaying,
    progressSec,
    volume,
    isMuted,
    shuffle,
    repeat,
    playTrack,
    togglePlay,
    nextTrack,
    prevTrack,
    seek,
    setVolume,
    toggleMute,
    toggleShuffle,
    cycleRepeat,
    likedTrackIds,
    toggleLikeTrack,
    playlists,
    svgCovers,
    createPlaylist,
    stageOpen,
    stageMode,
    openStage,
    closeStage,
    setStageMode,
    importAudioFiles,
    isImportingAudio,
    queueOpen,
    setQueueOpen,
    toasts,
  } = useVelt();

  const [creatingPl, setCreatingPl] = useState(false);
  const [newPlName, setNewPlName] = useState('');
  const [themeMenuOpen, setThemeMenuOpen] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const dragDepthRef = useRef(0);
  const footerFileInputRef = useRef<HTMLInputElement | null>(null);

  const isLiked = likedTrackIds.has(currentTrack.id);
  const isStage = route === 'stage';

  // Global keyboard shortcuts (guarded against editable inputs)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      const isTyping =
        tag === 'input' ||
        tag === 'textarea' ||
        tag === 'select' ||
        target?.isContentEditable;

      if (e.key === 'Escape') {
        if (stageOpen && stageMode === 'karaoke') {
          e.preventDefault();
          setStageMode('focus');
        } else if (stageOpen) {
          e.preventDefault();
          closeStage();
        } else if (queueOpen) {
          e.preventDefault();
          setQueueOpen(false);
        }
        return;
      }

      if (isTyping || e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.code === 'Space') {
        e.preventDefault();
        togglePlay();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        if (e.shiftKey) {
          nextTrack();
        } else if (stageOpen && stageMode === 'crate') {
          window.dispatchEvent(new CustomEvent('velt:crate-step', { detail: { dir: 1 } }));
        } else {
          seek(progressSec + 5);
        }
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        if (e.shiftKey) {
          prevTrack();
        } else if (stageOpen && stageMode === 'crate') {
          window.dispatchEvent(new CustomEvent('velt:crate-step', { detail: { dir: -1 } }));
        } else {
          seek(progressSec - 5);
        }
      } else if (e.key === 'l' || e.key === 'L') {
        e.preventDefault();
        toggleLikeTrack(currentTrack.id);
      } else if (e.key === 'm' || e.key === 'M') {
        e.preventDefault();
        toggleMute();
      } else if (e.key === 'f' || e.key === 'F') {
        if (stageOpen && stageMode === 'focus') {
          e.preventDefault();
          window.dispatchEvent(new CustomEvent('velt:toggle-flip'));
        }
      } else if (e.key === 'k' || e.key === 'K') {
        e.preventDefault();
        if (stageOpen && stageMode === 'karaoke') {
          setStageMode('focus');
        } else {
          openStage('karaoke');
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    stageOpen,
    stageMode,
    queueOpen,
    progressSec,
    currentTrack.id,
    togglePlay,
    nextTrack,
    prevTrack,
    seek,
    toggleLikeTrack,
    toggleMute,
    openStage,
    closeStage,
    setStageMode,
    setQueueOpen,
  ]);

  // Global window drag-and-drop audio importer
  useEffect(() => {
    const hasFiles = (e: DragEvent) =>
      Array.from(e.dataTransfer?.types || []).includes('Files');

    const onDragEnter = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      dragDepthRef.current += 1;
      setDragActive(true);
    };
    const onDragOver = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
    };
    const onDragLeave = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
      if (dragDepthRef.current === 0) setDragActive(false);
    };
    const onDrop = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      dragDepthRef.current = 0;
      setDragActive(false);
      if (e.dataTransfer?.files && e.dataTransfer.files.length > 0) {
        importAudioFiles(e.dataTransfer.files);
      }
    };

    window.addEventListener('dragenter', onDragEnter);
    window.addEventListener('dragover', onDragOver);
    window.addEventListener('dragleave', onDragLeave);
    window.addEventListener('drop', onDrop);
    return () => {
      window.removeEventListener('dragenter', onDragEnter);
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('dragleave', onDragLeave);
      window.removeEventListener('drop', onDrop);
    };
  }, [importAudioFiles]);

  const handleQuickCreatePlaylist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPlName.trim()) return;
    const id = await createPlaylist(newPlName.trim());
    setNewPlName('');
    setCreatingPl(false);
    if (id) navigate('playlist', id);
  };

  const progressPct = currentTrack.durationSec > 0
    ? Math.min(100, Math.max(0, (progressSec / currentTrack.durationSec) * 100))
    : 0;

  return (
    <div className="h-dvh w-screen overflow-hidden flex flex-col bg-[#121212] text-white">
      <input
        ref={footerFileInputRef}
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

      {/* Global Drag-and-Drop Audio Overlay */}
      {dragActive && (
        <div className="fixed inset-0 z-[70] bg-[#121212]/90 flex items-center justify-center p-6 pointer-events-none">
          <div className="max-w-md w-full rounded-2xl border-2 border-dashed border-[#1ed760] bg-[#181818] px-8 py-10 text-center velt-shadow-heavy">
            <div className="w-14 h-14 rounded-full bg-[#1ed760]/15 text-[#1ed760] flex items-center justify-center mx-auto mb-4">
              <Upload className="w-7 h-7" />
            </div>
            <p className="text-lg font-extrabold text-white">Drop audio to play in Velt</p>
            <p className="text-xs text-[#b3b3b3] mt-1.5">
              MP3, WAV, M4A, OGG, or FLAC — decoded locally with live waveform & EQ routing.
            </p>
          </div>
        </div>
      )}
      {/* Main workspace row */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* Desktop Sidebar */}
        <aside className="hidden md:flex w-[240px] shrink-0 flex-col bg-[#121212] border-r border-white/[0.06] px-3 py-4 gap-5">
          {/* Brand Wordmark */}
          <button
            onClick={() => navigate('home')}
            className="flex items-center gap-2.5 px-3 text-left cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1ed760] rounded-lg py-1"
          >
            <span className="w-7 h-7 rounded-full bg-[#1ed760] flex items-center justify-center text-[#121212] shrink-0">
              <Disc3 className="w-4 h-4" strokeWidth={2.4} />
            </span>
            <span className="font-display text-xl font-extrabold tracking-tight text-white">Velt</span>
          </button>

          {/* Primary Navigation */}
          <nav className="flex flex-col gap-1" aria-label="Main navigation">
            {NAV_ITEMS.map(({ route: r, label, icon: Icon }) => {
              const active = r === 'stage' ? stageOpen && stageMode === 'crate' : route === r && !stageOpen;
              return (
                <button
                  key={r}
                  onClick={() => (r === 'stage' ? openStage('crate') : navigate(r))}
                  className={`flex items-center gap-3.5 px-3 py-2.5 rounded-full text-sm transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[#1f1f1f] text-white font-bold'
                      : 'text-[#b3b3b3] font-medium hover:text-white hover:bg-white/[0.04]'
                  }`}
                >
                  <Icon className={`w-[18px] h-[18px] shrink-0 ${active ? 'text-[#1ed760]' : ''}`} />
                  <span>{label}</span>
                </button>
              );
            })}
          </nav>

          {/* Sidebar Playlists Quick Access */}
          <div className="flex-1 min-h-0 flex flex-col border-t border-white/[0.06] pt-4">
            <div className="flex items-center justify-between px-3 mb-2.5">
              <span className="text-xs font-bold text-[#b3b3b3]">Playlists</span>
              <button
                onClick={() => setCreatingPl((v) => !v)}
                className="w-7 h-7 rounded-full bg-[#1f1f1f] hover:bg-[#2a2a2a] text-[#b3b3b3] hover:text-white flex items-center justify-center transition-colors cursor-pointer"
                aria-label="Create playlist"
                title="Create playlist"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>

            {creatingPl && (
              <form onSubmit={handleQuickCreatePlaylist} className="px-2 mb-3 flex gap-1.5">
                <input
                  value={newPlName}
                  onChange={(e) => setNewPlName(e.target.value)}
                  placeholder="Playlist name"
                  maxLength={80}
                  autoFocus
                  className="flex-1 min-w-0 bg-[#1f1f1f] text-white text-xs px-3 py-1.5 rounded-full velt-input-inset focus:outline-none focus:ring-1 focus:ring-[#1ed760]"
                />
                <button
                  type="submit"
                  className="px-2.5 py-1.5 rounded-full bg-[#1ed760] text-[#121212] text-xs font-bold cursor-pointer hover:bg-[#3be477]"
                >
                  Add
                </button>
              </form>
            )}

            <div className="flex-1 overflow-y-auto space-y-1 pr-1">
              {!user && (
                <button
                  onClick={signIn}
                  className="w-full text-left px-3 py-2.5 rounded-lg bg-[#181818] hover:bg-[#222222] transition-colors cursor-pointer"
                >
                  <p className="text-xs font-bold text-white mb-0.5">Save your playlists</p>
                  <p className="text-[11px] text-[#b3b3b3]">Sign in with Google to sync library & covers.</p>
                </button>
              )}

              {playlists.map((pl) => {
                const customSvg = pl.svgCoverId ? svgCovers.find((c) => c.id === pl.svgCoverId)?.svgMarkup : undefined;
                const active = route === 'playlist' && routeId === pl.id;
                return (
                  <button
                    key={pl.id}
                    onClick={() => navigate('playlist', pl.id)}
                    className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-left transition-colors cursor-pointer ${
                      active ? 'bg-[#252525] text-white' : 'text-[#b3b3b3] hover:bg-white/[0.04] hover:text-white'
                    }`}
                  >
                    <ArtworkFrame
                      src={pl.coverImage}
                      svgMarkup={customSvg}
                      alt={pl.title}
                      accentHex={pl.accentHex}
                      className="w-9 h-9 shrink-0"
                      rounded="rounded"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold truncate">{pl.title}</p>
                      <p className="text-[11px] text-[#8a8a8a] tabular-nums">{pl.trackIds.length} tracks</p>
                    </div>
                  </button>
                );
              })}

              {user && playlists.length === 0 && (
                <p className="px-3 py-2 text-xs text-[#8a8a8a]">No playlists yet. Click + to start one.</p>
              )}
            </div>

            <PWAInstallButton compact className="mt-3 w-full" />
          </div>
        </aside>

        {/* Main Viewport */}
        <main className="flex-1 min-w-0 relative flex flex-col overflow-hidden bg-[#121212]">
          {/* Subtle Ambient Glow Layer (hidden on WebGL full-bleed stage to preserve pure dark studio backdrop) */}
          {!isStage && <div className="pointer-events-none absolute inset-x-0 top-0 h-[420px] velt-dynamic-glow z-0" />}

          {/* Top Bar (compact single-row, safe-area aware) */}
          <header
            className={`relative z-20 flex items-center justify-between gap-3 px-4 md:px-6 min-h-14 py-2 shrink-0 ${
              isStage ? 'bg-[#121212]/90 border-b border-white/[0.06]' : ''
            }`}
            style={{ paddingTop: 'max(0.5rem, env(safe-area-inset-top))' }}
          >
            <div className="flex items-center gap-3 min-w-0">
              <button
                onClick={goBack}
                disabled={!canGoBack}
                className="w-9 h-9 md:w-8 md:h-8 rounded-full bg-[#1f1f1f] text-white flex items-center justify-center disabled:opacity-35 hover:bg-[#2a2a2a] transition-colors cursor-pointer disabled:cursor-default shrink-0"
                aria-label="Go back"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                onClick={() => navigate('home')}
                className="md:hidden font-display text-lg font-extrabold tracking-tight text-white whitespace-nowrap"
              >
                Velt
              </button>
              <span className="hidden sm:inline text-sm font-semibold text-[#cbcbcb] truncate">
                {NAV_ITEMS.find((n) => n.route === route)?.label ||
                  (route === 'playlist' ? 'Playlist' : route === 'artist' ? 'Artist' : '')}
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0 relative">
              <button
                onClick={() => setThemeMenuOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#1f1f1f] hover:bg-[#2a2a2a] px-3 h-9 md:h-8 text-xs font-semibold text-white transition-colors cursor-pointer whitespace-nowrap"
                title="Switch theme & style"
                aria-label="Switch theme and style"
              >
                <Palette className="w-3.5 h-3.5 text-[#1ed760]" />
                <span className="hidden sm:inline">Theme</span>
              </button>

              {themeMenuOpen && (
                <div className="absolute right-0 top-12 z-50 w-64 max-w-[calc(100vw-2rem)] rounded-2xl bg-[#181818] border border-white/10 p-3.5 velt-shadow-heavy space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold text-white">Studio Theme</span>
                    <button
                      onClick={() => setThemeMenuOpen(false)}
                      className="text-[#8a8a8a] hover:text-white cursor-pointer"
                      aria-label="Close theme menu"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="space-y-1">
                    {VELT_THEMES.map((t) => {
                      const active = theme === t.id;
                      return (
                        <button
                          key={t.id}
                          onClick={() => setTheme(t.id)}
                          className={`w-full flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-colors cursor-pointer ${
                            active ? 'bg-[#252525] text-white font-bold' : 'text-[#b3b3b3] hover:bg-white/[0.05] hover:text-white'
                          }`}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <span className="w-3.5 h-3.5 rounded-full shrink-0 border border-black/25" style={{ backgroundColor: t.accent }} />
                            <span className="truncate">{t.name}</span>
                          </span>
                          {active && <span className="w-2 h-2 rounded-full bg-[#1ed760] shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                  <div className="pt-2 border-t border-white/[0.08]">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[#8a8a8a] mb-1.5">Surface Style</p>
                    <div className="grid grid-cols-3 gap-1">
                      {VELT_STYLES.map((s) => (
                        <button
                          key={s.id}
                          onClick={() => setUiStyle(s.id)}
                          className={`rounded-full py-1 text-[10px] font-bold cursor-pointer transition-colors ${
                            uiStyle === s.id
                              ? 'bg-[#1ed760] text-[#121212]'
                              : 'bg-[#1f1f1f] text-[#b3b3b3] hover:text-white'
                          }`}
                        >
                          {s.id === 'solid' ? 'Solid' : s.id === 'frosted' ? 'Frosted' : 'Minimal'}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              <button
                onClick={toggleGlow}
                className={`hidden md:inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  glowEnabled ? 'bg-[#1f1f1f] text-white' : 'bg-[#181818] text-[#8a8a8a] hover:text-white'
                }`}
                title="Toggle dynamic album-art ambient glow"
              >
                <Sparkles className="w-3.5 h-3.5" style={{ color: glowEnabled ? 'var(--accent-dynamic-hex)' : undefined }} />
                <span>{glowEnabled ? 'Glow' : 'Flat'}</span>
              </button>

              {user ? (
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => navigate('profile')}
                    className="inline-flex items-center gap-2 rounded-full bg-[#1f1f1f] hover:bg-[#282828] pl-1 pr-3 py-1 transition-colors cursor-pointer"
                    title="Open your profile"
                  >
                    {user.photoURL ? (
                      <img
                        src={user.photoURL}
                        alt={profileDisplayName || user.displayName || 'User'}
                        referrerPolicy="no-referrer"
                        className="w-6 h-6 rounded-full object-cover"
                      />
                    ) : (
                      <span className="w-6 h-6 rounded-full bg-[#1ed760] text-[#121212] text-xs font-bold flex items-center justify-center">
                        {(profileDisplayName || user.displayName || 'V')[0].toUpperCase()}
                      </span>
                    )}
                    <span className="text-xs font-bold max-w-[100px] truncate">
                      {(profileDisplayName || user.displayName || 'Account').split(' ')[0]}
                    </span>
                  </button>
                  <button
                    onClick={signOut}
                    className="w-8 h-8 rounded-full bg-[#1f1f1f] hover:bg-[#2a2a2a] text-[#b3b3b3] hover:text-white flex items-center justify-center transition-colors cursor-pointer"
                    aria-label="Sign out"
                    title="Sign out"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <button
                  onClick={signIn}
                  className="rounded-full bg-white text-[#121212] hover:bg-[#eeeeee] px-4 py-2 velt-pill-label transition-colors cursor-pointer whitespace-nowrap"
                >
                  Sign In
                </button>
              )}
            </div>
          </header>

          {/* Routed Content Area */}
          <div
            className={`relative z-10 flex-1 min-h-0 ${
              isStage ? 'overflow-hidden' : 'overflow-y-auto overflow-x-hidden mobile-scroll px-3.5 sm:px-5 md:px-7 pb-6 md:pb-8'
            }`}
          >
            {children}
          </div>

          {/* Queue Slide-Over Drawer */}
          {queueOpen && (
            <div className="fixed inset-x-3 md:inset-x-auto md:right-3 bottom-[calc(132px+env(safe-area-inset-bottom))] md:bottom-[92px] z-40 md:w-[300px] max-h-[58vh] bg-[#181818] rounded-xl velt-shadow-heavy border border-white/[0.08] flex flex-col overflow-hidden">
              <div className="flex items-center justify-between px-4 py-3 border-b border-white/[0.06]">
                <h3 className="text-sm font-bold">Up Next</h3>
                <button
                  onClick={() => setQueueOpen(false)}
                  className="w-8 h-8 rounded-full hover:bg-white/10 flex items-center justify-center text-[#b3b3b3] hover:text-white cursor-pointer"
                  aria-label="Close queue"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="overflow-y-auto mobile-scroll p-2 space-y-1">
                {queue.map((t) => {
                  const active = t.id === currentTrack.id;
                  return (
                    <button
                      key={t.id}
                      onClick={() => playTrack(t)}
                      className={`w-full flex items-center gap-2.5 p-2 rounded-lg text-left transition-colors cursor-pointer ${
                        active ? 'bg-[#252525]' : 'hover:bg-white/[0.05]'
                      }`}
                    >
                      <ArtworkFrame src={t.coverImage} alt={t.title} className="w-9 h-9 shrink-0" rounded="rounded" />
                      <div className="min-w-0 flex-1">
                        <p className={`text-xs font-semibold truncate ${active ? 'text-[#1ed760]' : 'text-white'}`}>
                          {t.title}
                        </p>
                        <p className="text-[11px] text-[#b3b3b3] truncate">{t.artistName}</p>
                      </div>
                      <span className="font-mono text-[11px] text-[#8a8a8a] tabular-nums">
                        {formatDuration(t.durationSec)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Toast Stack */}
          <div className="fixed inset-x-4 md:left-auto md:right-4 top-[calc(env(safe-area-inset-top)+4rem)] md:top-16 z-50 flex flex-col items-center md:items-end gap-2 pointer-events-none">
            {toasts.map((t) => (
              <div
                key={t.id}
                className={`px-4 py-2.5 rounded-full text-xs font-semibold velt-shadow-heavy pointer-events-auto max-w-full truncate ${
                  t.tone === 'error'
                    ? 'bg-[#f3727f] text-[#121212]'
                    : t.tone === 'warning'
                      ? 'bg-[#ffa42b] text-[#121212]'
                      : t.tone === 'success'
                        ? 'bg-[#1ed760] text-[#121212]'
                        : 'bg-[#252525] text-white border border-white/10'
                }`}
              >
                {t.message}
              </div>
            ))}
          </div>
        </main>
      </div>

      {/* Offline Status Banner */}
      <OfflineIndicator />

      {/* Mobile Floating Mini-Player (docked cleanly above bottom nav) */}
      <div className="md:hidden shrink-0 px-2 pb-1.5 bg-[#121212] z-30">
        <div
          className="relative rounded-xl bg-[#181818] border border-white/[0.08] overflow-hidden velt-shadow-heavy flex items-center gap-2.5 px-2.5 py-2"
          style={{
            backgroundImage:
              'linear-gradient(90deg, rgba(var(--accent-dynamic-r), var(--accent-dynamic-g), var(--accent-dynamic-b), 0.14) 0%, transparent 55%)',
          }}
        >
          {/* Tap cover or text to launch unified 3D Stage */}
          <button
            type="button"
            onClick={() => openStage('focus')}
            className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer active:opacity-80"
            aria-label="Open full-screen 3D music card"
          >
            <ArtworkFrame
              src={currentTrack.coverImage}
              alt={currentTrack.title}
              accentHex={currentTrack.accentHex}
              className="w-10 h-10 shrink-0"
              rounded="rounded-md"
            />
            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-bold text-white truncate leading-tight">
                {currentTrack.title}
              </p>
              <p className="text-[11px] text-[#b3b3b3] truncate leading-tight mt-0.5">
                {currentTrack.artistName}
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => toggleLikeTrack(currentTrack.id)}
            className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 cursor-pointer active:scale-95 transition-transform ${
              isLiked ? 'text-[#1ed760]' : 'text-[#b3b3b3]'
            }`}
            aria-label={isLiked ? 'Remove from Liked Tracks' : 'Save to Liked Tracks'}
          >
            <Heart className={`w-[18px] h-[18px] ${isLiked ? 'fill-[#1ed760]' : ''}`} />
          </button>

          <button
            type="button"
            onClick={togglePlay}
            className="w-10 h-10 rounded-full bg-[#1ed760] text-[#121212] flex items-center justify-center shrink-0 cursor-pointer active:scale-95 transition-transform"
            aria-label={isPlaying ? 'Pause' : 'Play'}
          >
            {isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
          </button>

          {/* Thin Live Progress Bar */}
          <div className="absolute inset-x-0 bottom-0 h-[2px] bg-white/10">
            <div
              className="h-full bg-[#1ed760] transition-[width] duration-200 ease-linear"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      </div>

      {/* Mobile Bottom Navigation Bar (safe-area aware, 44px+ hit targets) */}
      <nav
        className="md:hidden flex items-center justify-around bg-[#121212]/95 border-t border-white/[0.07] px-1 pt-1 shrink-0 z-30"
        style={{ paddingBottom: 'max(0.4rem, env(safe-area-inset-bottom))' }}
        aria-label="Mobile navigation"
      >
        {MOBILE_NAV_ROUTES.map((routeKey) => {
          const item = NAV_ITEMS.find((n) => n.route === routeKey);
          if (!item) return null;
          const { route: r, label, icon: Icon } = item;
          const active = r === 'stage' ? stageOpen && stageMode === 'crate' : route === r && !stageOpen;
          return (
            <button
              key={r}
              onClick={() => (r === 'stage' ? openStage('crate') : navigate(r))}
              className={`flex flex-col items-center justify-center gap-0.5 min-w-[56px] min-h-[46px] px-2 rounded-xl text-[10px] font-semibold cursor-pointer active:scale-95 transition-all ${
                active ? 'text-[#1ed760]' : 'text-[#8a8a8a]'
              }`}
            >
              <Icon className="w-[19px] h-[19px]" />
              <span>{label === '3D Stage' ? 'Stage' : label}</span>
            </button>
          );
        })}
      </nav>

      {/* Persistent Desktop Now Playing Footer Bar */}
      <footer className="hidden md:flex h-[78px] shrink-0 bg-[#181818] border-t border-white/[0.06] px-5 items-center justify-between gap-3 z-30">
        {/* Left: Active Track */}
        <div className="flex items-center gap-3 min-w-0 w-[30%] max-w-[320px]">
          <button
            onClick={() => openStage('focus')}
            className="shrink-0 cursor-pointer hover:opacity-90 transition-opacity relative group"
            title="Open Unified 3D Stage & Lyrics"
            aria-label="Open Unified 3D Stage and Lyrics"
          >
            <ArtworkFrame
              src={currentTrack.coverImage}
              alt={currentTrack.title}
              accentHex={currentTrack.accentHex}
              className="w-12 h-12"
              rounded="rounded-md"
            />
            <span className="pointer-events-none absolute inset-0 rounded-md bg-black/45 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
              <Maximize2 className="w-3.5 h-3.5" />
            </span>
          </button>
          <div className="min-w-0 flex-1 hidden sm:block">
            <button
              onClick={() => openStage('focus')}
              className="block text-sm font-bold text-white hover:underline truncate cursor-pointer text-left max-w-full"
              title="Open Unified 3D Stage & Lyrics"
            >
              {currentTrack.title}
            </button>
            <button
              onClick={() => navigate('artist', currentTrack.artistId)}
              className="block text-xs text-[#b3b3b3] hover:text-white truncate cursor-pointer text-left max-w-full"
            >
              {currentTrack.artistName}
            </button>
          </div>
          <button
            onClick={() => toggleLikeTrack(currentTrack.id)}
            className={`hidden sm:flex w-8 h-8 rounded-full items-center justify-center transition-colors cursor-pointer shrink-0 ${
              isLiked ? 'text-[#1ed760]' : 'text-[#b3b3b3] hover:text-white'
            }`}
            aria-label={isLiked ? 'Remove from Liked Tracks' : 'Save to Liked Tracks'}
          >
            <Heart className={`w-4 h-4 ${isLiked ? 'fill-[#1ed760]' : ''}`} />
          </button>
        </div>

        {/* Center: Transport & Scrubber */}
        <div className="flex flex-col items-center gap-1.5 flex-1 max-w-[520px]">
          <div className="flex items-center gap-3 md:gap-4">
            <button
              onClick={toggleShuffle}
              className={`hidden sm:flex w-8 h-8 rounded-full items-center justify-center transition-colors cursor-pointer ${
                shuffle ? 'text-[#1ed760]' : 'text-[#b3b3b3] hover:text-white'
              }`}
              aria-label="Toggle shuffle"
            >
              <Shuffle className="w-4 h-4" />
            </button>
            <button
              onClick={prevTrack}
              className="w-8 h-8 rounded-full flex items-center justify-center text-[#cbcbcb] hover:text-white transition-colors cursor-pointer"
              aria-label="Previous track"
            >
              <SkipBack className="w-4 h-4 fill-current" />
            </button>
            <button
              onClick={togglePlay}
              className="w-9 h-9 rounded-full bg-[#1ed760] hover:bg-[#3be477] hover:scale-105 text-[#121212] flex items-center justify-center transition-all cursor-pointer velt-shadow-medium"
              aria-label={isPlaying ? 'Pause' : 'Play'}
            >
              {isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
            </button>
            <button
              onClick={nextTrack}
              className="w-8 h-8 rounded-full flex items-center justify-center text-[#cbcbcb] hover:text-white transition-colors cursor-pointer"
              aria-label="Next track"
            >
              <SkipForward className="w-4 h-4 fill-current" />
            </button>
            <button
              onClick={cycleRepeat}
              className={`hidden sm:flex w-8 h-8 rounded-full items-center justify-center transition-colors cursor-pointer ${
                repeat !== 'off' ? 'text-[#1ed760]' : 'text-[#b3b3b3] hover:text-white'
              }`}
              aria-label={`Repeat mode: ${repeat}`}
            >
              {repeat === 'one' ? <Repeat1 className="w-4 h-4" /> : <Repeat className="w-4 h-4" />}
            </button>
          </div>
          <div className="w-full flex items-center gap-2.5">
            <span className="font-mono text-[10.5px] text-[#b3b3b3] tabular-nums w-8 text-right">
              {formatDuration(progressSec)}
            </span>
            <input
              type="range"
              min={0}
              max={currentTrack.durationSec}
              value={progressSec}
              onChange={(e) => seek(Number(e.target.value))}
              className="velt-slider flex-1"
              aria-label="Seek position"
            />
            <span className="font-mono text-[10.5px] text-[#b3b3b3] tabular-nums w-8">
              {formatDuration(currentTrack.durationSec)}
            </span>
          </div>
        </div>

        {/* Right: Studio Shortcuts & Volume */}
        <div className="hidden md:flex items-center justify-end gap-1.5 w-[30%] max-w-[290px]">
          <button
            onClick={() => footerFileInputRef.current?.click()}
            disabled={isImportingAudio}
            className="w-8 h-8 rounded-full flex items-center justify-center text-[#b3b3b3] hover:text-[#1ed760] transition-colors cursor-pointer disabled:opacity-50"
            aria-label="Import local audio file"
            title="Import audio file (MP3, WAV, M4A, OGG, FLAC)"
          >
            <Upload className="w-4 h-4" />
          </button>
          <button
            onClick={() => navigate('eq')}
            className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
              route === 'eq' ? 'text-[#1ed760]' : 'text-[#b3b3b3] hover:text-white'
            }`}
            aria-label="Open EQ and spatial controls"
            title="EQ & Spatial Room"
          >
            <Sliders className="w-4 h-4" />
          </button>
          <button
            onClick={() => setQueueOpen(!queueOpen)}
            className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
              queueOpen ? 'text-[#1ed760]' : 'text-[#b3b3b3] hover:text-white'
            }`}
            aria-label="Toggle queue"
            title="Queue"
          >
            <ListMusic className="w-4 h-4" />
          </button>
          <button
            onClick={toggleMute}
            className="w-8 h-8 rounded-full flex items-center justify-center text-[#b3b3b3] hover:text-white transition-colors cursor-pointer"
            aria-label={isMuted ? 'Unmute' : 'Mute'}
            title="Mute (M)"
          >
            {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={volume}
            onChange={(e) => setVolume(Number(e.target.value))}
            className="velt-slider w-20"
            aria-label="Volume"
          />
          <button
            onClick={() => openStage('focus')}
            className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
              stageOpen ? 'text-[#1ed760]' : 'text-[#b3b3b3] hover:text-white'
            }`}
            aria-label="Expand unified studio stage"
            title="Expand Studio Stage"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </footer>

      {/* Floating Full-Screen 3D Music Card & Synced Lyrics Sheet */}
      <MusicCardSheet />
    </div>
  );
}
