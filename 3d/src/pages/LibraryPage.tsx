import { Heart, Layers, ListMusic, Play, Plus, Trash2, Upload, Users } from 'lucide-react';
import React, { useRef, useState } from 'react';
import { ArtworkFrame } from '../components/ArtworkCard';
import { TrackTable } from '../components/TrackTable';
import { useVelt } from '../context/VeltContext';
import { ARTISTS, formatDuration, TRACKS, type Track } from '../data/catalog';
import { getRemoteTrackById } from '../lib/musicApi';

type LibraryTab = 'playlists' | 'likes' | 'imported' | 'artists' | 'covers';

export function LibraryPage() {
  const {
    user,
    signIn,
    playlists,
    likedTrackIds,
    followedArtistIds,
    svgCovers,
    localTracks,
    isImportingAudio,
    importAudioFiles,
    removeLocalTrack,
    playTrack,
    currentTrack,
    openStage,
    createPlaylist,
    deleteSvgCover,
    navigate,
  } = useVelt();

  const [tab, setTab] = useState<LibraryTab>('playlists');
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [title, setTitle] = useState('');
  const [desc, setDesc] = useState('');

  const likedTracks = Array.from(likedTrackIds)
    .map((id) => TRACKS.find((t) => t.id === id) || getRemoteTrackById(id))
    .filter(Boolean) as Track[];
  const followedArtists = ARTISTS.filter((a) => followedArtistIds.has(a.id));

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const id = await createPlaylist(title, desc);
    setTitle('');
    setDesc('');
    setShowCreate(false);
    if (id) navigate('playlist', id);
  };

  if (!user) {
    return (
      <div className="max-w-xl mx-auto py-16 text-center">
        <div className="bg-[#181818] rounded-2xl p-8 velt-shadow-heavy border border-white/[0.06]">
          <div className="w-12 h-12 rounded-full bg-[#1ed760]/15 text-[#1ed760] flex items-center justify-center mx-auto mb-4">
            <ListMusic className="w-6 h-6" />
          </div>
          <h1 className="text-2xl font-extrabold mb-2">Your Cloud Library</h1>
          <p className="text-sm text-[#b3b3b3] mb-6 leading-relaxed">
            Sign in with Google to save custom playlists, liked tracks, followed artists, EQ room presets, and layered SVG covers across sessions.
          </p>
          <button
            onClick={signIn}
            className="rounded-full bg-[#1ed760] hover:bg-[#3be477] text-[#121212] px-7 py-3 velt-pill-label transition-colors cursor-pointer"
          >
            Continue with Google
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-[1280px] mx-auto space-y-6 pb-8 pt-2">
      <input
        ref={fileInputRef}
        type="file"
        accept="audio/*,.mp3,.wav,.m4a,.ogg,.flac"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            importAudioFiles(e.target.files);
            setTab('imported');
            e.target.value = '';
          }
        }}
      />

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">Your Library</h1>
          <p className="text-sm text-[#b3b3b3] mt-1">
            {playlists.length} playlists · {likedTracks.length} liked · {localTracks.length} imported
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            onClick={() => fileInputRef.current?.click()}
            disabled={isImportingAudio}
            className="inline-flex items-center gap-2 rounded-full bg-[#1f1f1f] hover:bg-[#2a2a2a] text-white px-4 py-2.5 velt-pill-label transition-colors cursor-pointer disabled:opacity-60"
          >
            <Upload className="w-4 h-4 text-[#1ed760]" />
            {isImportingAudio ? 'Decoding...' : 'Import Audio'}
          </button>
          <button
            onClick={() => setShowCreate((v) => !v)}
            className="inline-flex items-center gap-2 rounded-full bg-[#1ed760] hover:bg-[#3be477] text-[#121212] px-5 py-2.5 velt-pill-label transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            New Playlist
          </button>
        </div>
      </div>

      {showCreate && (
        <form
          onSubmit={handleCreate}
          className="bg-[#181818] rounded-xl p-5 velt-shadow-heavy border border-white/[0.08] max-w-lg space-y-3"
        >
          <h2 className="text-sm font-bold">Create Playlist</h2>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Playlist title"
            maxLength={80}
            required
            className="w-full bg-[#1f1f1f] text-white text-sm px-4 py-2.5 rounded-full velt-input-inset focus:outline-none focus:ring-1 focus:ring-[#1ed760]"
          />
          <input
            type="text"
            value={desc}
            onChange={(e) => setDesc(e.target.value)}
            placeholder="Short description (optional)"
            maxLength={240}
            className="w-full bg-[#1f1f1f] text-white text-sm px-4 py-2.5 rounded-full velt-input-inset focus:outline-none focus:ring-1 focus:ring-[#1ed760]"
          />
          <div className="flex items-center gap-2 pt-1">
            <button
              type="submit"
              className="rounded-full bg-[#1ed760] hover:bg-[#3be477] text-[#121212] px-5 py-2 velt-pill-label cursor-pointer"
            >
              Create
            </button>
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="rounded-full bg-[#1f1f1f] hover:bg-[#2a2a2a] text-[#cbcbcb] px-5 py-2 velt-pill-label cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Segmented Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            { id: 'playlists', label: 'Playlists', icon: ListMusic },
            { id: 'likes', label: 'Liked Tracks', icon: Heart },
            { id: 'imported', label: `Imported${localTracks.length ? ` (${localTracks.length})` : ''}`, icon: Upload },
            { id: 'artists', label: 'Following', icon: Users },
            { id: 'covers', label: 'SVG Covers', icon: Layers },
          ] as const
        ).map(({ id, label, icon: Icon }) => {
          const active = tab === id;
          return (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-bold transition-colors cursor-pointer ${
                active ? 'bg-white text-[#121212]' : 'bg-[#1f1f1f] text-[#cbcbcb] hover:bg-[#2a2a2a] hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {label}
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      {tab === 'playlists' && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
          {playlists.map((pl) => {
            const customSvg = pl.svgCoverId ? svgCovers.find((c) => c.id === pl.svgCoverId)?.svgMarkup : undefined;
            return (
              <button
                key={pl.id}
                onClick={() => navigate('playlist', pl.id)}
                className="group bg-[#181818] hover:bg-[#252525] rounded-lg p-3.5 text-left transition-colors cursor-pointer velt-shadow-medium"
              >
                <ArtworkFrame
                  src={pl.coverImage}
                  svgMarkup={customSvg}
                  alt={pl.title}
                  accentHex={pl.accentHex}
                  className="w-full aspect-square mb-3"
                  rounded="rounded-md"
                />
                <p className="text-sm font-bold text-white truncate">{pl.title}</p>
                <p className="text-xs text-[#b3b3b3] truncate mt-0.5 tabular-nums">{pl.trackIds.length} tracks</p>
              </button>
            );
          })}
          {playlists.length === 0 && (
            <div className="col-span-full py-12 text-center bg-[#181818] rounded-xl text-sm text-[#b3b3b3]">
              No playlists saved yet. Click <span className="text-white font-semibold">New Playlist</span> above to start curating.
            </div>
          )}
        </div>
      )}

      {tab === 'likes' && (
        <div className="bg-[#181818] rounded-xl p-4 sm:p-5 velt-shadow-medium">
          <TrackTable tracks={likedTracks} showPlays showAlbum />
        </div>
      )}

      {tab === 'imported' && (
        <div className="bg-[#181818] rounded-xl p-4 sm:p-5 velt-shadow-medium space-y-2">
          {localTracks.length === 0 ? (
            <div className="py-12 text-center space-y-3">
              <p className="text-sm text-[#cbcbcb] font-semibold">No local audio files loaded in this session</p>
              <p className="text-xs text-[#8a8a8a] max-w-md mx-auto">
                Drag and drop an MP3, WAV, M4A, OGG, or FLAC anywhere on Velt — or click below to decode real waveforms and play through the 5-band EQ & room engine.
              </p>
              <button
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-2 rounded-full bg-[#1ed760] hover:bg-[#3be477] text-[#121212] px-5 py-2.5 velt-pill-label cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                Choose Audio Files
              </button>
            </div>
          ) : (
            localTracks.map((t) => {
              const active = t.id === currentTrack.id;
              return (
                <div
                  key={t.id}
                  className={`flex items-center gap-3 px-3 py-2.5 rounded-lg transition-colors ${
                    active ? 'bg-white/[0.08]' : 'hover:bg-white/[0.04]'
                  }`}
                >
                  <button
                    onClick={() => {
                      playTrack(t, localTracks);
                      openStage('focus');
                    }}
                    className="w-9 h-9 rounded-full bg-[#1ed760] text-[#121212] flex items-center justify-center shrink-0 cursor-pointer"
                    aria-label={`Play ${t.title}`}
                  >
                    <Play className="w-4 h-4 fill-current ml-0.5" />
                  </button>
                  <div className="min-w-0 flex-1">
                    <p className={`text-sm font-bold truncate ${active ? 'text-[#1ed760]' : 'text-white'}`}>
                      {t.title}
                    </p>
                    <p className="text-xs text-[#8a8a8a] truncate">
                      {t.artistName} · Live Waveform · Session Local Audio
                    </p>
                  </div>
                  <span className="font-mono text-xs text-[#b3b3b3] tabular-nums shrink-0">
                    {formatDuration(t.durationSec)}
                  </span>
                  <button
                    onClick={() => removeLocalTrack(t.id)}
                    className="p-2 rounded-full text-[#8a8a8a] hover:text-[#e05368] hover:bg-white/5 cursor-pointer shrink-0"
                    aria-label={`Remove ${t.title}`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              );
            })
          )}
        </div>
      )}

      {tab === 'artists' && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
          {followedArtists.map((artist) => (
            <button
              key={artist.id}
              onClick={() => navigate('artist', artist.id)}
              className="bg-[#181818] hover:bg-[#252525] rounded-lg p-3.5 text-left transition-colors cursor-pointer velt-shadow-medium"
            >
              <ArtworkFrame
                src={artist.avatarImage}
                alt={artist.name}
                accentHex={artist.accentHex}
                className="w-full aspect-square mb-3"
                rounded="rounded-full"
              />
              <p className="text-sm font-bold text-white truncate">{artist.name}</p>
              <p className="text-xs text-[#b3b3b3] truncate">{artist.origin}</p>
            </button>
          ))}
          {followedArtists.length === 0 && (
            <div className="col-span-full py-12 text-center bg-[#181818] rounded-xl text-sm text-[#b3b3b3]">
              You aren&apos;t following any artists yet.
            </div>
          )}
        </div>
      )}

      {tab === 'covers' && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
          {svgCovers.map((cover) => (
            <div key={cover.id} className="bg-[#181818] rounded-lg p-3.5 velt-shadow-medium flex flex-col gap-2">
              <ArtworkFrame
                svgMarkup={cover.svgMarkup}
                alt={cover.title}
                accentHex={cover.accentHex}
                className="w-full aspect-square"
                rounded="rounded-md"
              />
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold text-white truncate">{cover.title}</p>
                <button
                  onClick={() => deleteSvgCover(cover.id)}
                  className="text-[#8a8a8a] hover:text-[#f3727f] cursor-pointer p-1"
                  aria-label="Delete cover"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
          {svgCovers.length === 0 && (
            <div className="col-span-full py-12 text-center bg-[#181818] rounded-xl text-sm text-[#b3b3b3] space-y-3">
              <p>No custom SVG covers saved yet.</p>
              <button
                onClick={() => navigate('studio')}
                className="rounded-full bg-[#1f1f1f] hover:bg-[#2a2a2a] text-white px-5 py-2 velt-pill-label cursor-pointer"
              >
                Open Cover Studio
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
