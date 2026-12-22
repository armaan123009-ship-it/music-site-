import { ArrowLeft, ArrowRight, Disc3, Pause, Play, Sliders } from 'lucide-react';
import { useMemo, useState } from 'react';
import { AlbumCarousel3D } from '../components/AlbumCarousel3D';
import { ArtworkFrame } from '../components/ArtworkCard';
import { TrackTable } from '../components/TrackTable';
import { useVelt } from '../context/VeltContext';
import { ALBUMS, EDITORIAL_COLLECTIONS, TRACKS, type Album } from '../data/catalog';

export function HomePage() {
  const { currentTrack, isPlaying, playTrack, togglePlay, focusedAlbum, setFocusedAlbum, navigate, homeSections } = useVelt();

  const initialIdx = Math.max(
    0,
    ALBUMS.findIndex((a) => a.id === focusedAlbum.id),
  );
  const [carouselIdx, setCarouselIdx] = useState(initialIdx);

  const activeAlbum = ALBUMS[carouselIdx] || ALBUMS[0];

  const handleSelectIndex = (idx: number) => {
    setCarouselIdx(idx);
    setFocusedAlbum(ALBUMS[idx]);
  };

  const handlePlayAlbum = (album: Album) => {
    const albumTracks = TRACKS.filter((t) => t.albumId === album.id);
    if (albumTracks.length === 0) return;
    if (currentTrack.albumId === album.id && isPlaying) {
      togglePlay();
    } else {
      playTrack(albumTracks[0], albumTracks);
    }
  };

  const popularTracks = useMemo(() => [...TRACKS].sort((a, b) => b.plays - a.plays).slice(0, 6), []);

  const isActiveAlbumPlaying = currentTrack.albumId === activeAlbum.id && isPlaying;

  return (
    <div className="max-w-[1280px] mx-auto space-y-10 pb-8">
      {/* 3D Floating Album Carousel Hero Stage */}
      <section className="relative rounded-2xl overflow-hidden bg-[#141414] velt-shadow-heavy border border-white/[0.06]">
        <div className="h-[290px] sm:h-[400px] lg:h-[440px] w-full relative">
          <AlbumCarousel3D
            albums={ALBUMS}
            activeIndex={carouselIdx}
            isPlaying={isPlaying && currentTrack.albumId === activeAlbum.id}
            compact
            onSelectIndex={handleSelectIndex}
            onPlayAlbum={handlePlayAlbum}
          />
          {/* Subtle theme-aware fade scrim so typography stays crisp */}
          <div
            className="pointer-events-none absolute inset-x-0 bottom-0 h-32 sm:h-36"
            style={{
              background: 'linear-gradient(to top, var(--velt-bg) 8%, transparent 100%)',
            }}
          />
        </div>

        {/* Hero Controls Footer Bar (cleanly tucked at bottom edge) */}
        <div className="relative z-10 px-4 sm:px-7 pb-5 sm:pb-6 pt-2 flex flex-col sm:flex-row sm:items-end justify-between gap-3.5 sm:gap-4 -mt-12 sm:-mt-16">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#b3b3b3] mb-1">
              {activeAlbum.type} · {activeAlbum.year} · {activeAlbum.genre}
            </p>
            <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-white truncate">
              {activeAlbum.title}
            </h1>
            <button
              onClick={() => navigate('artist', activeAlbum.artistId)}
              className="mt-1 text-sm font-medium text-[#cbcbcb] hover:text-white hover:underline cursor-pointer"
            >
              {activeAlbum.artistName}
            </button>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              onClick={() => handleSelectIndex((carouselIdx - 1 + ALBUMS.length) % ALBUMS.length)}
              className="w-10 h-10 rounded-full bg-[#1f1f1f] hover:bg-[#2a2a2a] text-white flex items-center justify-center transition-colors cursor-pointer"
              aria-label="Previous album"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <button
              onClick={() => handleSelectIndex((carouselIdx + 1) % ALBUMS.length)}
              className="w-10 h-10 rounded-full bg-[#1f1f1f] hover:bg-[#2a2a2a] text-white flex items-center justify-center transition-colors cursor-pointer"
              aria-label="Next album"
            >
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              onClick={() => navigate('stage')}
              className="hidden sm:inline-flex items-center gap-2 rounded-full bg-[#1f1f1f] hover:bg-[#2a2a2a] text-white px-4 py-2.5 velt-pill-label transition-colors cursor-pointer"
            >
              <Disc3 className="w-3.5 h-3.5" />
              3D Stage
            </button>
            <button
              onClick={() => handlePlayAlbum(activeAlbum)}
              className="inline-flex items-center gap-2 rounded-full bg-[#1ed760] hover:bg-[#3be477] text-[#121212] px-6 py-2.5 velt-pill-label transition-colors cursor-pointer velt-shadow-medium"
            >
              {isActiveAlbumPlaying ? (
                <>
                  <Pause className="w-4 h-4 fill-current" />
                  Pause
                </>
              ) : (
                <>
                  <Play className="w-4 h-4 fill-current" />
                  Play
                </>
              )}
            </button>
          </div>
        </div>
      </section>

      {/* Studio Releases Grid */}
      <section>
        <div className="flex items-end justify-between mb-4">
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight">Studio Releases</h2>
          <button
            onClick={() => navigate('search')}
            className="text-xs font-bold text-[#b3b3b3] hover:text-white cursor-pointer"
          >
            Browse all
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
          {ALBUMS.map((album, idx) => {
            const albumPlaying = currentTrack.albumId === album.id && isPlaying;
            return (
              <div
                key={album.id}
                onClick={() => {
                  handleSelectIndex(idx);
                  handlePlayAlbum(album);
                }}
                className="group bg-[#181818] hover:bg-[#252525] rounded-lg p-3 transition-colors duration-200 cursor-pointer velt-shadow-medium flex flex-col"
              >
                <div className="relative mb-3">
                  <ArtworkFrame
                    src={album.coverImage}
                    alt={album.title}
                    accentHex={album.accentHex}
                    className="w-full aspect-square"
                    rounded="rounded-md"
                  />
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handlePlayAlbum(album);
                    }}
                    className={`absolute right-2 bottom-2 w-10 h-10 rounded-full bg-[#1ed760] text-[#121212] flex items-center justify-center velt-shadow-heavy transition-all duration-200 cursor-pointer ${
                      albumPlaying
                        ? 'opacity-100 translate-y-0'
                        : 'opacity-0 translate-y-2 group-hover:opacity-100 group-hover:translate-y-0'
                    }`}
                    aria-label={`Play ${album.title}`}
                  >
                    {albumPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
                  </button>
                </div>
                <p className="text-sm font-bold text-white truncate">{album.title}</p>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    navigate('artist', album.artistId);
                  }}
                  className="text-xs text-[#b3b3b3] hover:text-white truncate text-left mt-0.5 cursor-pointer"
                >
                  {album.artistName} · {album.year}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Curated Collections */}
      <section>
        <div className="flex items-end justify-between mb-4">
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight">Curated Sessions</h2>
          <button
            onClick={() => navigate('eq')}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#b3b3b3] hover:text-white cursor-pointer"
          >
            <Sliders className="w-3.5 h-3.5" />
            Tune EQ
          </button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {EDITORIAL_COLLECTIONS.map((col) => {
            const colTracks = col.trackIds
              .map((id) => TRACKS.find((t) => t.id === id))
              .filter(Boolean) as typeof TRACKS;
            return (
              <button
                key={col.id}
                onClick={() => {
                  if (colTracks.length > 0) playTrack(colTracks[0], colTracks);
                }}
                className="group bg-[#181818] hover:bg-[#252525] rounded-lg p-3.5 text-left transition-colors cursor-pointer flex items-center gap-3.5 velt-shadow-medium"
              >
                <ArtworkFrame
                  src={col.coverImage}
                  alt={col.title}
                  accentHex={col.accentHex}
                  className="w-16 h-16 shrink-0"
                  rounded="rounded-md"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-white truncate">{col.title}</p>
                  <p className="text-xs text-[#b3b3b3] line-clamp-2 mt-0.5 leading-snug">{col.subtitle}</p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Popular Tracks */}
      <section>
        <h2 className="text-xl sm:text-2xl font-bold tracking-tight mb-4">Trending in the Studio</h2>
        <div className="bg-[#181818] rounded-xl p-4 sm:p-5 velt-shadow-medium">
          <TrackTable tracks={popularTracks} showPlays showAlbum />
        </div>
      </section>

      {/* Live Streamed Catalog Sections */}
      {homeSections.map((section) => (
        <section key={section.title}>
          <div className="flex items-end justify-between mb-4">
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight">{section.title}</h2>
            <button
              onClick={() => navigate('search')}
              className="text-xs font-bold text-[#b3b3b3] hover:text-white cursor-pointer"
            >
              Search all
            </button>
          </div>
          <div className="bg-[#181818] rounded-xl p-4 sm:p-5 velt-shadow-medium">
            <TrackTable tracks={section.items.slice(0, 8)} showPlays showAlbum />
          </div>
        </section>
      ))}
    </div>
  );
}
