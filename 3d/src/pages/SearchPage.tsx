import { Search as SearchIcon, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { ArtworkFrame } from '../components/ArtworkCard';
import { TrackTable } from '../components/TrackTable';
import { useVelt } from '../context/VeltContext';
import { ALBUMS, ARTISTS, GENRES, TRACKS, type Track } from '../data/catalog';
import { prefetchTrackIds, searchBackendTracks } from '../lib/musicApi';

export function SearchPage() {
  const { navigate, playTrack } = useVelt();
  const [query, setQuery] = useState('');
  const [genre, setGenre] = useState('All');
  const [liveTracks, setLiveTracks] = useState<Track[]>([]);
  const [searchingLive, setSearchingLive] = useState(false);

  const q = query.trim().toLowerCase();

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setLiveTracks([]);
      setSearchingLive(false);
      return;
    }
    let active = true;
    setSearchingLive(true);
    const timer = window.setTimeout(() => {
      searchBackendTracks(trimmed)
        .then((res) => {
          if (!active) return;
          setLiveTracks(res);
          if (res.length > 0) {
            prefetchTrackIds(res.slice(0, 3).map((t) => t.id));
          }
        })
        .finally(() => {
          if (active) setSearchingLive(false);
        });
    }, 280);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [query]);

  const matchedTracks = useMemo(
    () =>
      TRACKS.filter((t) => {
        const matchesGenre = genre === 'All' || t.genre === genre;
        if (!matchesGenre) return false;
        if (!q) return true;
        return (
          t.title.toLowerCase().includes(q) ||
          t.artistName.toLowerCase().includes(q) ||
          t.albumTitle.toLowerCase().includes(q) ||
          t.genre.toLowerCase().includes(q)
        );
      }),
    [q, genre],
  );

  const matchedArtists = useMemo(
    () =>
      ARTISTS.filter((a) => {
        if (genre !== 'All' && !a.genres.includes(genre)) return false;
        if (!q) return true;
        return a.name.toLowerCase().includes(q) || a.origin.toLowerCase().includes(q);
      }),
    [q, genre],
  );

  const matchedAlbums = useMemo(
    () =>
      ALBUMS.filter((a) => {
        if (genre !== 'All' && a.genre !== genre) return false;
        if (!q) return true;
        return a.title.toLowerCase().includes(q) || a.artistName.toLowerCase().includes(q);
      }),
    [q, genre],
  );

  return (
    <div className="max-w-[1280px] mx-auto space-y-8 pb-8 pt-2">
      {/* Pill Search Input with Signature Inset Border */}
      <div className="max-w-xl">
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight mb-4">Search Catalog</h1>
        <div className="relative">
          <SearchIcon className="w-4 h-4 text-[#b3b3b3] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search tracks, artists, albums, or moods"
            className="w-full bg-[#1f1f1f] text-white placeholder-[#8a8a8a] text-sm rounded-[500px] pl-11 pr-10 py-3 velt-input-inset focus:outline-none focus:ring-1 focus:ring-[#1ed760]"
          />
          {query && (
            <button
              onClick={() => setQuery('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full hover:bg-white/10 text-[#b3b3b3] hover:text-white flex items-center justify-center cursor-pointer"
              aria-label="Clear search"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Interactive Genre Filter Bar */}
      <div className="flex flex-wrap items-center gap-2">
        {GENRES.slice(0, 8).map((g) => {
          const active = genre === g;
          return (
            <button
              key={g}
              onClick={() => setGenre(g)}
              className={`rounded-full px-4 py-2 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                active ? 'bg-white text-[#121212]' : 'bg-[#1f1f1f] text-[#cbcbcb] hover:bg-[#2a2a2a] hover:text-white'
              }`}
            >
              {g}
            </button>
          );
        })}
      </div>

      {/* Artists Row */}
      {matchedArtists.length > 0 && (
        <section>
          <h2 className="text-lg font-bold mb-3">Artists</h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
            {matchedArtists.map((artist) => (
              <button
                key={artist.id}
                onClick={() => navigate('artist', artist.id)}
                className="group bg-[#181818] hover:bg-[#252525] rounded-lg p-3.5 text-left transition-colors cursor-pointer velt-shadow-medium"
              >
                <ArtworkFrame
                  src={artist.avatarImage}
                  alt={artist.name}
                  accentHex={artist.accentHex}
                  className="w-full aspect-square mb-3"
                  rounded="rounded-full"
                />
                <p className="text-sm font-bold text-white truncate">{artist.name}</p>
                <p className="text-xs text-[#b3b3b3] truncate mt-0.5">{artist.origin}</p>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Albums Row */}
      {matchedAlbums.length > 0 && (
        <section>
          <h2 className="text-lg font-bold mb-3">Albums & EPs</h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
            {matchedAlbums.map((album) => (
              <button
                key={album.id}
                onClick={() => {
                  const list = TRACKS.filter((t) => t.albumId === album.id);
                  if (list.length > 0) playTrack(list[0], list);
                }}
                className="group bg-[#181818] hover:bg-[#252525] rounded-lg p-3 text-left transition-colors cursor-pointer velt-shadow-medium"
              >
                <ArtworkFrame
                  src={album.coverImage}
                  alt={album.title}
                  accentHex={album.accentHex}
                  className="w-full aspect-square mb-3"
                  rounded="rounded-md"
                />
                <p className="text-sm font-bold text-white truncate">{album.title}</p>
                <p className="text-xs text-[#b3b3b3] truncate mt-0.5">
                  {album.artistName} · {album.year}
                </p>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Live Streamed Search Results */}
      {query.trim().length >= 2 && (
        <section>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-lg font-bold">Streaming Results</h2>
            <span className="font-mono text-xs text-[#8a8a8a] tabular-nums">
              {searchingLive ? 'Searching...' : `${liveTracks.length} songs`}
            </span>
          </div>
          <div className="bg-[#181818] rounded-xl p-4 sm:p-5 velt-shadow-medium">
            {searchingLive && liveTracks.length === 0 ? (
              <p className="text-sm text-[#b3b3b3] py-6 text-center">Searching global music catalog...</p>
            ) : liveTracks.length > 0 ? (
              <TrackTable tracks={liveTracks} showPlays showAlbum />
            ) : (
              <p className="text-sm text-[#b3b3b3] py-6 text-center">No streaming matches found for &ldquo;{query.trim()}&rdquo;.</p>
            )}
          </div>
        </section>
      )}

      {/* Tracks Table */}
      <section>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-lg font-bold">Tracks</h2>
          <span className="font-mono text-xs text-[#8a8a8a] tabular-nums">{matchedTracks.length} results</span>
        </div>
        <div className="bg-[#181818] rounded-xl p-4 sm:p-5 velt-shadow-medium">
          <TrackTable tracks={matchedTracks} showPlays showAlbum />
        </div>
      </section>
    </div>
  );
}
