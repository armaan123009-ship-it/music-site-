import {
  Check,
  Disc3,
  Edit3,
  Heart,
  Layers,
  ListMusic,
  LogOut,
  Palette,
  Sliders,
  Sparkles,
  StickyNote,
  Upload,
  User as UserIcon,
  Users,
} from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { AuthPanel } from '../components/AuthPanel';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { MOOD_COLORS, MOOD_LABELS } from '../components/WaveformScrubber';
import { useVelt } from '../context/VeltContext';
import { formatDuration, TRACKS } from '../data/catalog';
import { VELT_STYLES, VELT_THEMES } from '../data/themes';

export function ProfilePage() {
  const {
    user,
    signIn,
    signOut,
    profileDisplayName,
    profileBio,
    updateUserProfile,
    theme,
    uiStyle,
    setTheme,
    setUiStyle,
    glowEnabled,
    toggleGlow,
    playlists,
    likedTrackIds,
    followedArtistIds,
    eqPresets,
    svgCovers,
    localTracks,
    trackNotes,
    trackCustomizations,
    playTrack,
    seek,
    openStage,
    navigate,
  } = useVelt();

  const [editing, setEditing] = useState(false);
  const [draftName, setDraftName] = useState('');
  const [draftBio, setDraftBio] = useState('');
  const [saving, setSaving] = useState(false);

  const displayName = user ? profileDisplayName || user.displayName || 'Velt Listener' : 'Guest Listener';
  const initials = (displayName || 'V')
    .split(/\s+/)
    .slice(0, 2)
    .map((s) => s[0]?.toUpperCase() || '')
    .join('');

  const customLyricsCount = useMemo(() => Object.keys(trackCustomizations).length, [trackCustomizations]);

  const recentNotes = useMemo(() => [...trackNotes].slice(0, 6), [trackNotes]);

  const startEdit = () => {
    setDraftName(displayName);
    setDraftBio(profileBio);
    setEditing(true);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const ok = await updateUserProfile({ displayName: draftName, bio: draftBio });
    setSaving(false);
    if (ok) setEditing(false);
  };

  return (
    <div className="max-w-[1180px] mx-auto space-y-8 pb-10 pt-2">
      {/* Hero Profile Header Card */}
      <section className="relative rounded-2xl overflow-hidden bg-[#181818] border border-white/[0.08] velt-shadow-heavy p-5 sm:p-8">
        <div
          className="pointer-events-none absolute inset-0 opacity-35"
          style={{
            background:
              'radial-gradient(ellipse 65% 75% at 15% 15%, var(--accent-dynamic-hex) 0%, transparent 65%)',
          }}
        />

        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center gap-6">
          {/* Avatar */}
          <div className="relative shrink-0">
            {user?.photoURL ? (
              <img
                src={user.photoURL}
                alt={displayName}
                referrerPolicy="no-referrer"
                className="w-24 h-24 sm:w-28 sm:h-28 rounded-full object-cover ring-4 ring-white/10 velt-shadow-heavy"
              />
            ) : (
              <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-full bg-[#1ed760] text-[#121212] flex items-center justify-center font-display text-3xl font-extrabold ring-4 ring-white/10 velt-shadow-heavy">
                {user ? initials : <UserIcon className="w-10 h-10" />}
              </div>
            )}
          </div>

          {/* Identity & Bio */}
          <div className="min-w-0 flex-1 space-y-2">
            <p className="text-xs font-bold uppercase tracking-wider text-[#b3b3b3]">
              {user ? 'Studio Profile' : 'Local Studio Session'}
            </p>
            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-white truncate">
              {displayName}
            </h1>
            {user?.email && <p className="text-xs font-mono text-[#8a8a8a] truncate">{user.email}</p>}
            <p className="text-sm text-[#cbcbcb] max-w-2xl leading-relaxed">
              {profileBio
                ? profileBio
                : user
                  ? 'Add a short bio to personalize your listening space and studio sessions.'
                  : 'Sign in with Google to save your custom profile, playlists, lyrics, notes, and theme across devices.'}
            </p>

            <div className="flex flex-wrap items-center gap-2.5 pt-2">
              {user ? (
                <>
                  <button
                    onClick={startEdit}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#1ed760] hover:bg-[#3be477] text-[#121212] px-5 py-2 velt-pill-label cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    Edit Profile
                  </button>
                  <button
                    onClick={signOut}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#1f1f1f] hover:bg-[#2a2a2a] text-white px-4 py-2 velt-pill-label cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    Sign Out
                  </button>
                </>
              ) : (
                <button
                  onClick={() => openStage('crate')}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#1ed760] hover:bg-[#3be477] text-[#121212] px-5 py-2 velt-pill-label cursor-pointer"
                >
                  <Disc3 className="w-3.5 h-3.5" />
                  Launch 3D Stage
                </button>
              )}
              {user && (
                <button
                  onClick={() => openStage('crate')}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#1f1f1f] hover:bg-[#2a2a2a] text-white px-4 py-2 velt-pill-label cursor-pointer"
                >
                  <Disc3 className="w-3.5 h-3.5" />
                  3D Stage
                </button>
              )}
              <PWAInstallButton />
            </div>
          </div>
        </div>
        {!user && (
          <div className="mt-6 pt-6 border-t border-white/[0.08]">
            <AuthPanel />
          </div>
        )}

        {/* Inline Edit Profile Drawer */}
        {editing && user && (
          <form
            onSubmit={handleSaveProfile}
            className="relative z-10 mt-6 pt-6 border-t border-white/[0.08] max-w-xl space-y-3"
          >
            <div>
              <label className="block text-xs font-bold text-[#b3b3b3] mb-1">Display Name</label>
              <input
                type="text"
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                maxLength={80}
                required
                className="w-full rounded-full bg-[#1f1f1f] border border-white/10 focus:border-[#1ed760] px-4 py-2.5 text-sm text-white outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#b3b3b3] mb-1">Bio</label>
              <textarea
                value={draftBio}
                onChange={(e) => setDraftBio(e.target.value)}
                maxLength={240}
                rows={2}
                placeholder="Your listening mood, favorite genres, or studio setup..."
                className="w-full rounded-2xl bg-[#1f1f1f] border border-white/10 focus:border-[#1ed760] px-4 py-2.5 text-sm text-white outline-none resize-none"
              />
            </div>
            <div className="flex items-center gap-2 pt-1">
              <button
                type="submit"
                disabled={saving}
                className="rounded-full bg-[#1ed760] hover:bg-[#3be477] text-[#121212] px-5 py-2 velt-pill-label cursor-pointer disabled:opacity-60"
              >
                {saving ? 'Saving...' : 'Save Changes'}
              </button>
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="rounded-full bg-[#1f1f1f] hover:bg-[#2a2a2a] text-[#cbcbcb] px-5 py-2 velt-pill-label cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </form>
        )}
      </section>

      {/* Listening Stats Snapshot */}
      <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
        {[
          { label: 'Playlists', value: playlists.length, icon: ListMusic, action: () => navigate('library') },
          { label: 'Liked Tracks', value: likedTrackIds.size, icon: Heart, action: () => navigate('library') },
          { label: 'Following', value: followedArtistIds.size, icon: Users, action: () => navigate('library') },
          { label: 'Imported', value: localTracks.length, icon: Upload, action: () => navigate('library') },
          { label: 'Pinned Notes', value: trackNotes.length, icon: StickyNote, action: () => openStage('focus') },
          { label: 'Custom Lyrics', value: customLyricsCount, icon: Layers, action: () => openStage('focus') },
        ].map(({ label, value, icon: Icon, action }) => (
          <button
            key={label}
            onClick={action}
            className="bg-[#181818] hover:bg-[#252525] border border-white/[0.06] rounded-xl p-4 text-left transition-colors cursor-pointer velt-shadow-medium"
          >
            <Icon className="w-4 h-4 text-[#1ed760] mb-2" />
            <p className="font-mono text-2xl font-bold text-white tabular-nums">{value}</p>
            <p className="text-xs font-medium text-[#b3b3b3] mt-0.5">{label}</p>
          </button>
        ))}
      </section>

      {/* Themes & Surface Styles Studio */}
      <section className="bg-[#181818] border border-white/[0.08] rounded-2xl p-6 sm:p-7 velt-shadow-heavy space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-full bg-[#1ed760]/15 text-[#1ed760] flex items-center justify-center">
              <Palette className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-lg font-extrabold text-white">Themes & Studio Style</h2>
              <p className="text-xs text-[#b3b3b3]">
                Changes both the interface and the 3D WebGL stage instantly
              </p>
            </div>
          </div>

          <button
            onClick={toggleGlow}
            className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-bold transition-colors cursor-pointer border ${
              glowEnabled
                ? 'bg-[#1f1f1f] border-[#1ed760] text-white'
                : 'bg-[#1f1f1f] border-white/10 text-[#b3b3b3]'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 text-[#1ed760]" />
            {glowEnabled ? 'Album Ambient Glow: On' : 'Album Ambient Glow: Off'}
          </button>
        </div>

        {/* 5 Theme Swatch Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
          {VELT_THEMES.map((t) => {
            const active = theme === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setTheme(t.id)}
                className={`group rounded-xl p-3.5 text-left transition-all cursor-pointer border ${
                  active
                    ? 'border-[#1ed760] bg-[#252525] ring-1 ring-[#1ed760]/50'
                    : 'border-white/[0.08] bg-[#1f1f1f] hover:border-white/25'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-3">
                  <div className="flex items-center -space-x-1.5">
                    {t.swatches.map((hex, i) => (
                      <span
                        key={i}
                        className="w-6 h-6 rounded-full border-2 border-black/25 shadow-sm"
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                  {active && (
                    <span className="w-5 h-5 rounded-full bg-[#1ed760] text-[#121212] flex items-center justify-center">
                      <Check className="w-3 h-3 stroke-[3]" />
                    </span>
                  )}
                </div>
                <p className="text-sm font-bold text-white truncate">{t.name}</p>
                <p className="text-[11px] text-[#b3b3b3] leading-snug mt-1">{t.subtitle}</p>
              </button>
            );
          })}
        </div>

        {/* 3 Surface Style Presets */}
        <div className="pt-4 border-t border-white/[0.07] space-y-3">
          <p className="text-xs font-bold uppercase tracking-wider text-[#8a8a8a]">Surface Finish</p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {VELT_STYLES.map((s) => {
              const active = uiStyle === s.id;
              return (
                <button
                  key={s.id}
                  onClick={() => setUiStyle(s.id)}
                  className={`rounded-xl px-4 py-3 text-left transition-colors cursor-pointer border ${
                    active
                      ? 'bg-[#1ed760] text-[#121212] border-[#1ed760]'
                      : 'bg-[#1f1f1f] text-white border-white/[0.08] hover:border-white/25'
                  }`}
                >
                  <p className="text-sm font-extrabold">{s.name}</p>
                  <p className={`text-[11px] mt-0.5 ${active ? 'opacity-85' : 'text-[#b3b3b3]'}`}>
                    {s.description}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Studio Activity: Recent Pinned Notes & Quick Tools */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-[#181818] border border-white/[0.08] rounded-2xl p-6 velt-shadow-medium space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-extrabold text-white">Recent Pinned Notes</h2>
            <button
              onClick={() => openStage('focus')}
              className="text-xs font-bold text-[#1ed760] hover:underline cursor-pointer"
            >
              Open Focus Stage
            </button>
          </div>
          {recentNotes.length === 0 ? (
            <p className="text-xs text-[#8a8a8a] py-6 text-center">
              Pin timestamped notes on the waveform in Focus mode to see them here.
            </p>
          ) : (
            <div className="space-y-2.5">
              {recentNotes.map((note) => {
                const track = TRACKS.find((t) => t.id === note.trackId);
                return (
                  <button
                    key={note.id}
                    onClick={() => {
                      if (track) {
                        playTrack(track);
                        seek(note.timeSec);
                        openStage('focus');
                      }
                    }}
                    className="w-full flex items-start gap-3 rounded-xl bg-[#1f1f1f] hover:bg-[#252525] p-3 text-left transition-colors cursor-pointer"
                  >
                    <span
                      className="shrink-0 rounded-full px-2.5 py-1 font-mono text-[10px] font-bold text-[#121212] tabular-nums"
                      style={{ backgroundColor: MOOD_COLORS[note.mood] }}
                    >
                      {formatDuration(note.timeSec)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-white truncate">{note.text}</p>
                      <p className="text-[11px] text-[#8a8a8a] truncate mt-0.5">
                        {track?.title || note.trackId} · {MOOD_LABELS[note.mood]}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="bg-[#181818] border border-white/[0.08] rounded-2xl p-6 velt-shadow-medium space-y-4">
          <h2 className="text-base font-extrabold text-white">Studio Workspace</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              onClick={() => navigate('eq')}
              className="rounded-xl bg-[#1f1f1f] hover:bg-[#252525] p-4 text-left transition-colors cursor-pointer border border-white/[0.06]"
            >
              <Sliders className="w-4 h-4 text-[#1ed760] mb-2" />
              <p className="text-sm font-bold text-white">EQ & Spatial Rooms</p>
              <p className="text-xs text-[#b3b3b3] mt-0.5 tabular-nums">{eqPresets.length} saved presets</p>
            </button>
            <button
              onClick={() => navigate('studio')}
              className="rounded-xl bg-[#1f1f1f] hover:bg-[#252525] p-4 text-left transition-colors cursor-pointer border border-white/[0.06]"
            >
              <Layers className="w-4 h-4 text-[#1ed760] mb-2" />
              <p className="text-sm font-bold text-white">Cover Studio</p>
              <p className="text-xs text-[#b3b3b3] mt-0.5 tabular-nums">{svgCovers.length} saved covers</p>
            </button>
          </div>
          <p className="text-xs text-[#8a8a8a] leading-relaxed">
            Keyboard shortcuts: <span className="font-mono text-white">Space</span> play/pause,{' '}
            <span className="font-mono text-white">← / →</span> seek ±5s,{' '}
            <span className="font-mono text-white">L</span> like,{' '}
            <span className="font-mono text-white">M</span> mute,{' '}
            <span className="font-mono text-white">F</span> flip 3D sleeve,{' '}
            <span className="font-mono text-white">K</span> karaoke mode.
          </p>
        </div>
      </section>
    </div>
  );
}
