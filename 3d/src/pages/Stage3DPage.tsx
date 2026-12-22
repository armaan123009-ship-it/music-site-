import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Disc3,
  Pause,
  Play,
  Sliders,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { AlbumCarousel3D, type CarouselCameraPreset } from '../components/AlbumCarousel3D';
import { useVelt } from '../context/VeltContext';
import { ALBUMS, TRACKS, type Album } from '../data/catalog';

export function Stage3DPage() {
  const { currentTrack, isPlaying, playTrack, togglePlay, setFocusedAlbum, navigate } = useVelt();

  const initialIdx = Math.max(
    0,
    ALBUMS.findIndex((a) => a.id === currentTrack.albumId),
  );
  const [activeIdx, setActiveIdx] = useState(initialIdx);
  const [cameraPreset, setCameraPreset] = useState<CarouselCameraPreset>('showcase');
  const [vinylExposed, setVinylExposed] = useState(true);
  const [dockOpen, setDockOpen] = useState(true);

  const activeAlbum = ALBUMS[activeIdx] || ALBUMS[0];

  const handleSelect = (idx: number) => {
    setActiveIdx(idx);
    setFocusedAlbum(ALBUMS[idx]);
  };

  const handlePlayAlbum = (album: Album) => {
    const list = TRACKS.filter((t) => t.albumId === album.id);
    if (list.length === 0) return;
    if (currentTrack.albumId === album.id && isPlaying) togglePlay();
    else playTrack(list[0], list);
  };

  // Keyboard shortcuts: Left/Right carousel, H toggle dock
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'ArrowLeft') {
        const next = (activeIdx - 1 + ALBUMS.length) % ALBUMS.length;
        handleSelect(next);
      } else if (e.key === 'ArrowRight') {
        const next = (activeIdx + 1) % ALBUMS.length;
        handleSelect(next);
      } else if (e.key.toLowerCase() === 'h') {
        setDockOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeIdx]);

  const activePlaying = currentTrack.albumId === activeAlbum.id && isPlaying;

  return (
    <div className="relative w-full h-full bg-[#121212] overflow-hidden">
      {/* Unobstructed Full-Viewport 3D Studio Canvas */}
      <div className="absolute inset-0">
        <AlbumCarousel3D
          albums={ALBUMS}
          activeIndex={activeIdx}
          isPlaying={isPlaying && currentTrack.albumId === activeAlbum.id}
          cameraPreset={cameraPreset}
          vinylExposed={vinylExposed}
          onSelectIndex={handleSelect}
          onPlayAlbum={handlePlayAlbum}
        />
      </div>

      {/* Minimal Top-Left Caption (solid rgba backing — zero backdrop-filter over WebGL) */}
      <div className="pointer-events-none absolute top-4 left-4 sm:top-6 sm:left-6 z-10">
        <div className="bg-[#121212]/80 rounded-xl px-4 py-3 border border-white/[0.08]">
          <p className="text-[11px] font-semibold text-[#b3b3b3]">
            {activeAlbum.type} · {activeAlbum.year} · {activeAlbum.genre}
          </p>
          <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-white mt-0.5">
            {activeAlbum.title}
          </h1>
          <p className="text-xs font-medium text-[#cbcbcb]">{activeAlbum.artistName}</p>
        </div>
      </div>

      {/* Unified Collapsible Bottom Control Dock (zero backdrop-filter over WebGL) */}
      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center w-[min(860px,94vw)] pointer-events-none">
        <button
          onClick={() => setDockOpen((v) => !v)}
          className="pointer-events-auto inline-flex items-center gap-1.5 rounded-t-xl bg-[#181818] border border-b-0 border-white/[0.1] px-4 py-1.5 text-[11px] font-bold text-[#cbcbcb] hover:text-white cursor-pointer"
        >
          {dockOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
          <span>{dockOpen ? 'Hide Controls' : 'Show Controls'}</span>
        </button>

        {dockOpen && (
          <div className="pointer-events-auto w-full bg-[#181818]/95 border border-white/[0.1] rounded-2xl velt-shadow-heavy px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            {/* Carousel Navigation & Play */}
            <div className="flex items-center gap-2">
              <button
                onClick={() => handleSelect((activeIdx - 1 + ALBUMS.length) % ALBUMS.length)}
                className="w-9 h-9 rounded-full bg-[#1f1f1f] hover:bg-[#2c2c2c] text-white flex items-center justify-center cursor-pointer"
                aria-label="Previous sleeve"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
              <button
                onClick={() => handlePlayAlbum(activeAlbum)}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#1ed760] hover:bg-[#3be477] text-[#121212] px-5 py-2 velt-pill-label cursor-pointer"
              >
                {activePlaying ? <Pause className="w-3.5 h-3.5 fill-current" /> : <Play className="w-3.5 h-3.5 fill-current" />}
                {activePlaying ? 'Pause' : 'Play'}
              </button>
              <button
                onClick={() => handleSelect((activeIdx + 1) % ALBUMS.length)}
                className="w-9 h-9 rounded-full bg-[#1f1f1f] hover:bg-[#2c2c2c] text-white flex items-center justify-center cursor-pointer"
                aria-label="Next sleeve"
              >
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>

            {/* Camera Angle Pills */}
            <div className="flex items-center gap-1 bg-[#121212] p-1 rounded-full">
              {(
                [
                  { id: 'showcase', label: 'Showcase' },
                  { id: 'close', label: 'Close' },
                  { id: 'overhead', label: 'Overhead' },
                ] as const
              ).map((preset) => (
                <button
                  key={preset.id}
                  onClick={() => setCameraPreset(preset.id)}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold transition-colors cursor-pointer ${
                    cameraPreset === preset.id ? 'bg-white text-[#121212]' : 'text-[#b3b3b3] hover:text-white'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>

            {/* Vinyl Toggle & EQ Shortcut */}
            <div className="flex items-center gap-2">
              <button
                onClick={() => setVinylExposed((v) => !v)}
                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-bold transition-colors cursor-pointer ${
                  vinylExposed ? 'bg-white/15 text-white' : 'bg-[#1f1f1f] text-[#b3b3b3] hover:text-white'
                }`}
              >
                <Disc3 className="w-3.5 h-3.5" />
                {vinylExposed ? 'Vinyl Out' : 'Sleeve Closed'}
              </button>
              <button
                onClick={() => navigate('eq')}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#1f1f1f] hover:bg-[#2c2c2c] text-white px-3.5 py-2 text-xs font-bold cursor-pointer"
              >
                <Sliders className="w-3.5 h-3.5" />
                EQ
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
