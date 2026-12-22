import { ArrowDown, ArrowUp, Heart, Pause, Play, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useVelt } from '../context/VeltContext';
import { formatCompactNumber, formatDuration, type Track } from '../data/catalog';
import { prefetchTrackIds } from '../lib/musicApi';
import { ArtworkFrame } from './ArtworkCard';

interface TrackTableProps {
  tracks: Track[];
  showPlays?: boolean;
  showAlbum?: boolean;
  playlistId?: string;
}

export function TrackTable({ tracks, showPlays = true, showAlbum = true, playlistId }: TrackTableProps) {
  const {
    currentTrack,
    isPlaying,
    playTrack,
    togglePlay,
    likedTrackIds,
    toggleLikeTrack,
    playlists,
    addTrackToPlaylist,
    removeTrackFromPlaylist,
    reorderPlaylistTrack,
    navigate,
  } = useVelt();

  const [menuTrackId, setMenuTrackId] = useState<string | null>(null);

  if (tracks.length === 0) {
    return (
      <div className="py-10 text-center text-sm text-[#b3b3b3]">
        No tracks found here yet.
      </div>
    );
  }

  return (
    <div className="w-full">
      <div className="hidden sm:grid grid-cols-[36px_minmax(0,2fr)_minmax(0,1.2fr)_110px_112px] items-center gap-3 px-3 pb-2 border-b border-white/[0.08] text-xs font-semibold text-[#8a8a8a]">
        <span className="text-center">#</span>
        <span>Title</span>
        <span>{showAlbum ? 'Album' : 'Style'}</span>
        <span className="text-right">{showPlays ? 'Plays' : 'BPM'}</span>
        <span className="text-right pr-1">Duration</span>
      </div>

      <div className="mt-1 space-y-0.5">
        {tracks.map((track, idx) => {
          const active = currentTrack.id === track.id;
          const liked = likedTrackIds.has(track.id);
          return (
            <div
              key={`${track.id}-${idx}`}
              onMouseEnter={() => {
                if (track.audioUrl && !track.isLocal) {
                  prefetchTrackIds([track.id]);
                }
              }}
              className={`group relative grid grid-cols-[32px_minmax(0,1fr)_auto] sm:grid-cols-[36px_minmax(0,2fr)_minmax(0,1.2fr)_110px_112px] items-center gap-3 px-3 py-2 rounded-lg transition-colors ${
                active ? 'bg-white/[0.09]' : 'hover:bg-white/[0.05]'
              }`}
            >
              {/* Index / Play */}
              <button
                onClick={() => (active ? togglePlay() : playTrack(track, tracks))}
                className="flex items-center justify-center w-7 h-7 cursor-pointer"
                aria-label={active && isPlaying ? `Pause ${track.title}` : `Play ${track.title}`}
              >
                <span
                  className={`font-mono text-xs tabular-nums group-hover:hidden ${
                    active ? 'text-[#1ed760] font-bold' : 'text-[#8a8a8a]'
                  }`}
                >
                  {idx + 1}
                </span>
                <span className="hidden group-hover:flex text-white">
                  {active && isPlaying ? (
                    <Pause className="w-3.5 h-3.5 fill-current text-[#1ed760]" />
                  ) : (
                    <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                  )}
                </span>
              </button>

              {/* Cover + Title */}
              <div className="flex items-center gap-3 min-w-0">
                <ArtworkFrame
                  src={track.coverImage}
                  alt={track.title}
                  accentHex={track.accentHex}
                  className="w-10 h-10 shrink-0"
                  rounded="rounded"
                />
                <div className="min-w-0">
                  <button
                    onClick={() => (active ? togglePlay() : playTrack(track, tracks))}
                    className={`block text-sm font-semibold truncate cursor-pointer text-left max-w-full ${
                      active ? 'text-[#1ed760]' : 'text-white'
                    }`}
                  >
                    {track.title}
                  </button>
                  <button
                    onClick={() => navigate('artist', track.artistId)}
                    className="block text-xs text-[#b3b3b3] hover:text-white hover:underline truncate cursor-pointer text-left max-w-full"
                  >
                    {track.artistName}
                  </button>
                </div>
              </div>

              {/* Album / Style */}
              <span className="hidden sm:block text-xs text-[#b3b3b3] truncate">
                {showAlbum ? track.albumTitle : track.genre}
              </span>

              {/* Plays / BPM */}
              <span className="hidden sm:block text-right font-mono text-xs text-[#b3b3b3] tabular-nums">
                {showPlays ? formatCompactNumber(track.plays) : `${track.bpm} BPM`}
              </span>

              {/* Actions + Duration */}
              <div className="flex items-center justify-end gap-1.5">
                {playlistId && (
                  <div className="hidden group-hover:flex items-center gap-0.5">
                    <button
                      onClick={() => reorderPlaylistTrack(playlistId, idx, idx - 1)}
                      disabled={idx === 0}
                      className="p-1 text-[#8a8a8a] hover:text-white disabled:opacity-30 cursor-pointer"
                      aria-label="Move track up"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => reorderPlaylistTrack(playlistId, idx, idx + 1)}
                      disabled={idx === tracks.length - 1}
                      className="p-1 text-[#8a8a8a] hover:text-white disabled:opacity-30 cursor-pointer"
                      aria-label="Move track down"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => removeTrackFromPlaylist(playlistId, track.id)}
                      className="p-1 text-[#8a8a8a] hover:text-[#f3727f] cursor-pointer"
                      aria-label="Remove from playlist"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                <button
                  onClick={() => toggleLikeTrack(track.id)}
                  className={`p-2 sm:p-1 transition-colors cursor-pointer ${
                    liked ? 'text-[#1ed760]' : 'text-[#8a8a8a] opacity-70 group-hover:opacity-100 hover:text-white'
                  }`}
                  aria-label={liked ? 'Unlike track' : 'Like track'}
                >
                  <Heart className={`w-4 h-4 sm:w-3.5 sm:h-3.5 ${liked ? 'fill-[#1ed760]' : ''}`} />
                </button>

                {!playlistId && (
                  <div className="relative">
                    <button
                      onClick={() => setMenuTrackId((prev) => (prev === track.id ? null : track.id))}
                      className="p-2 sm:p-1 text-[#8a8a8a] opacity-70 group-hover:opacity-100 hover:text-white cursor-pointer"
                      aria-label="Add to playlist"
                    >
                      <Plus className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                    </button>
                    {menuTrackId === track.id && (
                      <div className="absolute right-0 top-7 z-30 w-48 bg-[#252525] rounded-lg velt-shadow-heavy border border-white/10 py-1.5">
                        <p className="px-3 py-1 text-[11px] font-bold text-[#8a8a8a]">Add to playlist</p>
                        {playlists.length === 0 ? (
                          <button
                            onClick={() => {
                              setMenuTrackId(null);
                              navigate('library');
                            }}
                            className="w-full text-left px-3 py-1.5 text-xs text-white hover:bg-white/10 cursor-pointer"
                          >
                            Go to Library to create one
                          </button>
                        ) : (
                          playlists.map((pl) => (
                            <button
                              key={pl.id}
                              onClick={() => {
                                addTrackToPlaylist(pl.id, track.id);
                                setMenuTrackId(null);
                              }}
                              className="w-full text-left px-3 py-1.5 text-xs text-white hover:bg-white/10 truncate cursor-pointer"
                            >
                              {pl.title}
                            </button>
                          ))
                        )}
                      </div>
                    )}
                  </div>
                )}

                <span className="font-mono text-xs text-[#b3b3b3] tabular-nums w-10 text-right">
                  {formatDuration(track.durationSec)}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
