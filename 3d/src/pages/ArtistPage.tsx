import { BadgeCheck, Pause, Play } from 'lucide-react';
import { useEffect } from 'react';
import { ArtworkFrame } from '../components/ArtworkCard';
import { TrackTable } from '../components/TrackTable';
import { useVelt } from '../context/VeltContext';
import { ALBUMS, ARTISTS, formatCompactNumber, TRACKS } from '../data/catalog';

export function ArtistPage() {
  const {
    routeId,
    currentTrack,
    isPlaying,
    playTrack,
    togglePlay,
    followedArtistIds,
    toggleFollowArtist,
    setFocusedAlbum,
    navigate,
  } = useVelt();

  const artist = ARTISTS.find((a) => a.id === routeId) || ARTISTS[0];
  const artistAlbums = ALBUMS.filter((a) => a.artistId === artist.id);
  const artistTracks = TRACKS.filter((t) => t.artistId === artist.id);
  const relatedArtists = ARTISTS.filter((a) => a.id !== artist.id).slice(0, 5);
  const isFollowing = followedArtistIds.has(artist.id);
  const isArtistPlaying = currentTrack.artistId === artist.id && isPlaying;

  useEffect(() => {
    if (artistAlbums[0]) setFocusedAlbum(artistAlbums[0]);
  }, [artist.id]);

  return (
    <div className="max-w-[1280px] mx-auto space-y-8 pb-8 pt-2">
      {/* Artist Hero Banner */}
      <section className="relative rounded-2xl overflow-hidden bg-[#181818] velt-shadow-heavy">
        <div className="relative h-64 sm:h-72 flex items-end p-6 sm:p-8">
          <img
            src={artist.avatarImage}
            alt={artist.name}
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover opacity-55"
          />
          <div
            className="absolute inset-0"
            style={{
              background: `linear-gradient(180deg, rgba(18,18,18,0.2) 0%, rgba(18,18,18,0.92) 90%)`,
            }}
          />
          <div className="relative z-10 max-w-2xl">
            {artist.verified && (
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-white mb-2">
                <BadgeCheck className="w-4 h-4 text-[#539df5]" />
                <span>Verified Artist · {artist.origin}</span>
              </div>
            )}
            <h1 className="text-4xl sm:text-6xl font-extrabold tracking-tight text-white">{artist.name}</h1>
            <p className="mt-2 font-mono text-xs sm:text-sm text-[#cbcbcb] tabular-nums">
              {formatCompactNumber(artist.monthlyListeners)} monthly listeners
            </p>
          </div>
        </div>
      </section>

      {/* Controls & Bio */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            onClick={() => {
              if (artistTracks.length === 0) return;
              if (isArtistPlaying) togglePlay();
              else playTrack(artistTracks[0], artistTracks);
            }}
            className="inline-flex items-center gap-2 rounded-full bg-[#1ed760] hover:bg-[#3be477] text-[#121212] px-6 py-3 velt-pill-label transition-colors cursor-pointer"
          >
            {isArtistPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current" />}
            {isArtistPlaying ? 'Pause' : 'Play'}
          </button>
          <button
            onClick={() => toggleFollowArtist(artist.id)}
            className={`rounded-full px-5 py-2.5 velt-pill-label border transition-colors cursor-pointer ${
              isFollowing
                ? 'border-[#1ed760] text-[#1ed760] bg-[#1ed760]/10'
                : 'border-[#7c7c7c] text-white hover:border-white'
            }`}
          >
            {isFollowing ? 'Following' : 'Follow'}
          </button>
        </div>
        <p className="text-sm text-[#b3b3b3] max-w-xl leading-relaxed">{artist.bio}</p>
      </div>

      {/* Popular Tracks */}
      <section>
        <h2 className="text-xl font-bold mb-3">Popular</h2>
        <div className="bg-[#181818] rounded-xl p-4 sm:p-5 velt-shadow-medium">
          <TrackTable tracks={artistTracks} showPlays showAlbum={false} />
        </div>
      </section>

      {/* Discography */}
      <section>
        <h2 className="text-xl font-bold mb-3">Discography</h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
          {artistAlbums.map((alb) => (
            <button
              key={alb.id}
              onClick={() => {
                const tracks = TRACKS.filter((t) => t.albumId === alb.id);
                if (tracks.length > 0) playTrack(tracks[0], tracks);
              }}
              className="group bg-[#181818] hover:bg-[#252525] rounded-lg p-3.5 text-left transition-colors cursor-pointer velt-shadow-medium"
            >
              <ArtworkFrame src={alb.coverImage} alt={alb.title} accentHex={alb.accentHex} className="w-full aspect-square mb-3" />
              <p className="text-sm font-bold text-white truncate">{alb.title}</p>
              <p className="text-xs text-[#b3b3b3] mt-0.5">
                {alb.year} · {alb.type} · {alb.label}
              </p>
            </button>
          ))}
        </div>
      </section>

      {/* Related Artists */}
      <section>
        <h2 className="text-xl font-bold mb-3">Fans Also Listen To</h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
          {relatedArtists.map((rel) => (
            <button
              key={rel.id}
              onClick={() => navigate('artist', rel.id)}
              className="bg-[#181818] hover:bg-[#252525] rounded-lg p-3.5 text-left transition-colors cursor-pointer velt-shadow-medium"
            >
              <ArtworkFrame src={rel.avatarImage} alt={rel.name} className="w-full aspect-square mb-3" rounded="rounded-full" />
              <p className="text-sm font-bold text-white truncate">{rel.name}</p>
              <p className="text-xs text-[#b3b3b3] truncate">{rel.genres[0]}</p>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
