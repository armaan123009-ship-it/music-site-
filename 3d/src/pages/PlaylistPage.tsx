import { Edit3, Layers, Play, Plus, Shuffle, Trash2 } from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { ArtworkFrame } from '../components/ArtworkCard';
import { TrackTable } from '../components/TrackTable';
import { useVelt } from '../context/VeltContext';
import { formatDuration, TRACKS, type Track } from '../data/catalog';
import { getRemoteTrackById } from '../lib/musicApi';

export function PlaylistPage() {
  const {
    routeId,
    playlists,
    svgCovers,
    playTrack,
    updatePlaylist,
    deletePlaylist,
    addTrackToPlaylist,
    navigate,
  } = useVelt();

  const playlist = playlists.find((p) => p.id === routeId);
  const [editing, setEditing] = useState(false);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftDesc, setDraftDesc] = useState('');
  const [showCoverPicker, setShowCoverPicker] = useState(false);

  const playlistTracks = useMemo(() => {
    if (!playlist) return [];
    return playlist.trackIds
      .map((id) => TRACKS.find((t) => t.id === id) || getRemoteTrackById(id))
      .filter(Boolean) as Track[];
  }, [playlist]);

  const suggestions = useMemo(() => {
    if (!playlist) return [];
    return TRACKS.filter((t) => !playlist.trackIds.includes(t.id)).slice(0, 6);
  }, [playlist]);

  if (!playlist) {
    return (
      <div className="max-w-lg mx-auto py-16 text-center space-y-4">
        <p className="text-lg font-bold">Playlist not found</p>
        <p className="text-sm text-[#b3b3b3]">It may have been removed or belongs to another account.</p>
        <button
          onClick={() => navigate('library')}
          className="rounded-full bg-[#1f1f1f] hover:bg-[#2a2a2a] text-white px-5 py-2.5 velt-pill-label cursor-pointer"
        >
          Back to Library
        </button>
      </div>
    );
  }

  const customSvg = playlist.svgCoverId
    ? svgCovers.find((c) => c.id === playlist.svgCoverId)?.svgMarkup
    : undefined;
  const totalSec = playlistTracks.reduce((acc, t) => acc + t.durationSec, 0);

  const startEdit = () => {
    setDraftTitle(playlist.title);
    setDraftDesc(playlist.description);
    setEditing(true);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    await updatePlaylist(playlist.id, { title: draftTitle, description: draftDesc });
    setEditing(false);
  };

  const handleShufflePlay = () => {
    if (playlistTracks.length === 0) return;
    const shuffled = [...playlistTracks].sort(() => Math.random() - 0.5);
    playTrack(shuffled[0], shuffled);
  };

  return (
    <div className="max-w-[1280px] mx-auto space-y-8 pb-8 pt-2">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end gap-6">
        <div className="relative shrink-0">
          <ArtworkFrame
            src={playlist.coverImage}
            svgMarkup={customSvg}
            alt={playlist.title}
            accentHex={playlist.accentHex}
            className="w-44 h-44 sm:w-52 sm:h-52 velt-shadow-heavy"
            rounded="rounded-xl"
          />
        </div>

        <div className="min-w-0 flex-1 space-y-2">
          <p className="text-xs font-bold text-[#cbcbcb]">Playlist</p>
          {editing ? (
            <form onSubmit={handleSaveEdit} className="space-y-2 max-w-md">
              <input
                value={draftTitle}
                onChange={(e) => setDraftTitle(e.target.value)}
                maxLength={80}
                className="w-full bg-[#1f1f1f] text-white text-xl font-bold px-3.5 py-2 rounded-lg velt-input-inset focus:outline-none focus:ring-1 focus:ring-[#1ed760]"
              />
              <input
                value={draftDesc}
                onChange={(e) => setDraftDesc(e.target.value)}
                placeholder="Description"
                maxLength={240}
                className="w-full bg-[#1f1f1f] text-white text-sm px-3.5 py-2 rounded-lg velt-input-inset focus:outline-none focus:ring-1 focus:ring-[#1ed760]"
              />
              <div className="flex gap-2">
                <button
                  type="submit"
                  className="rounded-full bg-[#1ed760] text-[#121212] px-4 py-1.5 velt-pill-label cursor-pointer"
                >
                  Save
                </button>
                <button
                  type="button"
                  onClick={() => setEditing(false)}
                  className="rounded-full bg-[#1f1f1f] text-[#cbcbcb] px-4 py-1.5 velt-pill-label cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </form>
          ) : (
            <>
              <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-white truncate">
                {playlist.title}
              </h1>
              {playlist.description && <p className="text-sm text-[#cbcbcb] max-w-2xl">{playlist.description}</p>}
              <p className="text-xs text-[#b3b3b3] font-mono tabular-nums">
                {playlistTracks.length} tracks · {formatDuration(totalSec)}
              </p>
            </>
          )}
        </div>
      </div>

      {/* Action Bar */}
      <div className="flex flex-wrap items-center gap-3">
        <button
          onClick={() => playlistTracks.length > 0 && playTrack(playlistTracks[0], playlistTracks)}
          disabled={playlistTracks.length === 0}
          className="inline-flex items-center gap-2 rounded-full bg-[#1ed760] hover:bg-[#3be477] disabled:opacity-40 text-[#121212] px-6 py-3 velt-pill-label transition-colors cursor-pointer"
        >
          <Play className="w-4 h-4 fill-current" />
          Play
        </button>
        <button
          onClick={handleShufflePlay}
          disabled={playlistTracks.length === 0}
          className="inline-flex items-center gap-2 rounded-full bg-[#1f1f1f] hover:bg-[#2a2a2a] disabled:opacity-40 text-white px-5 py-3 velt-pill-label transition-colors cursor-pointer"
        >
          <Shuffle className="w-4 h-4" />
          Shuffle
        </button>
        <button
          onClick={startEdit}
          className="inline-flex items-center gap-2 rounded-full border border-[#7c7c7c] hover:border-white text-white px-4 py-2.5 velt-pill-label transition-colors cursor-pointer"
        >
          <Edit3 className="w-3.5 h-3.5" />
          Edit
        </button>
        <button
          onClick={() => setShowCoverPicker((v) => !v)}
          className="inline-flex items-center gap-2 rounded-full border border-[#7c7c7c] hover:border-white text-white px-4 py-2.5 velt-pill-label transition-colors cursor-pointer"
        >
          <Layers className="w-3.5 h-3.5" />
          Custom Cover
        </button>
        <button
          onClick={() => deletePlaylist(playlist.id)}
          className="inline-flex items-center gap-2 rounded-full bg-[#1f1f1f] hover:bg-[#f3727f]/20 text-[#b3b3b3] hover:text-[#f3727f] px-4 py-2.5 velt-pill-label transition-colors cursor-pointer ml-auto"
        >
          <Trash2 className="w-3.5 h-3.5" />
          Delete
        </button>
      </div>

      {/* Custom SVG Cover Picker */}
      {showCoverPicker && (
        <div className="bg-[#181818] rounded-xl p-5 velt-shadow-heavy border border-white/[0.08] space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold">Choose a Saved SVG Cover</h2>
            <button
              onClick={() => navigate('studio')}
              className="text-xs font-bold text-[#1ed760] hover:underline cursor-pointer"
            >
              Open Cover Studio
            </button>
          </div>
          {svgCovers.length === 0 ? (
            <p className="text-xs text-[#b3b3b3]">You haven&apos;t saved any SVG covers yet.</p>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-3">
              {svgCovers.map((c) => (
                <button
                  key={c.id}
                  onClick={() => {
                    updatePlaylist(playlist.id, { svgCoverId: c.id, accentHex: c.accentHex });
                    setShowCoverPicker(false);
                  }}
                  className={`p-2 rounded-lg text-left transition-colors cursor-pointer ${
                    playlist.svgCoverId === c.id ? 'bg-[#2a2a2a] ring-1 ring-[#1ed760]' : 'bg-[#1f1f1f] hover:bg-[#282828]'
                  }`}
                >
                  <ArtworkFrame svgMarkup={c.svgMarkup} alt={c.title} className="w-full aspect-square mb-1.5" rounded="rounded" />
                  <p className="text-[11px] font-semibold truncate">{c.title}</p>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tracklist */}
      <div className="bg-[#181818] rounded-xl p-4 sm:p-5 velt-shadow-medium">
        <TrackTable tracks={playlistTracks} playlistId={playlist.id} showPlays showAlbum />
      </div>

      {/* Add Suggestions */}
      {suggestions.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-bold">Recommended Additions</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {suggestions.map((t) => (
              <div
                key={t.id}
                className="bg-[#181818] hover:bg-[#252525] rounded-lg p-3 flex items-center gap-3 transition-colors"
              >
                <ArtworkFrame src={t.coverImage} alt={t.title} className="w-11 h-11 shrink-0" rounded="rounded" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold truncate">{t.title}</p>
                  <p className="text-xs text-[#b3b3b3] truncate">{t.artistName}</p>
                </div>
                <button
                  onClick={() => addTrackToPlaylist(playlist.id, t.id)}
                  className="inline-flex items-center gap-1 rounded-full border border-[#7c7c7c] hover:border-white text-white px-3 py-1.5 text-xs font-bold cursor-pointer shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
