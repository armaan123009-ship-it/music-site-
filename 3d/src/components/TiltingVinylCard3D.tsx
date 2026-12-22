import { Pause, Play, RotateCw } from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { audioEngine } from '../audio/audioEngine';
import { formatDuration, type Track } from '../data/catalog';
import type { TrackCredits } from '../data/trackDetails';

interface TiltingVinylCard3DProps {
  track: Track;
  isPlaying: boolean;
  isFlipped: boolean;
  onTogglePlay: () => void;
  onToggleFlip: () => void;
  albumTracks: Track[];
  onSelectTrack: (track: Track) => void;
  credits: TrackCredits;
  albumLabel: string;
  albumYear: number;
}

export function TiltingVinylCard3D({
  track,
  isPlaying,
  isFlipped,
  onTogglePlay,
  onToggleFlip,
  albumTracks,
  onSelectTrack,
  credits,
  albumLabel,
  albumYear,
}: TiltingVinylCard3DProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const sheenRef = useRef<HTMLDivElement | null>(null);
  const glowRef = useRef<HTMLDivElement | null>(null);
  const [hovered, setHovered] = useState(false);

  const targetRef = useRef({ rx: 0, ry: 0, gx: 50, gy: 50 });
  const currentRef = useRef({ rx: 0, ry: 0, gx: 50, gy: 50, flip: isFlipped ? 180 : 0, energy: 0 });
  const stateRef = useRef({ isPlaying, isFlipped });
  stateRef.current = { isPlaying, isFlipped };

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let raf = 0;
    const animate = () => {
      const c = currentRef.current;
      const t = targetRef.current;
      const { isPlaying: playing, isFlipped: flipped } = stateRef.current;
      const targetFlip = flipped ? 180 : 0;

      if (prefersReduced) {
        c.rx = 0;
        c.ry = 0;
        c.flip = targetFlip;
        c.energy = 0;
      } else {
        c.rx += (t.rx - c.rx) * 0.14;
        c.ry += (t.ry - c.ry) * 0.14;
        c.gx += (t.gx - c.gx) * 0.14;
        c.gy += (t.gy - c.gy) * 0.14;
        c.flip += (targetFlip - c.flip) * 0.12;
        const rawEnergy = playing ? audioEngine.getEnergyLevel() : 0;
        c.energy += (rawEnergy - c.energy) * 0.18;
      }

      if (cardRef.current) {
        const zLift = c.energy * 16;
        const scale = 1 + c.energy * 0.022;
        const tiltY = flipped ? -c.ry : c.ry;
        cardRef.current.style.transform = `perspective(1200px) translateZ(${zLift.toFixed(1)}px) scale(${scale.toFixed(
          4,
        )}) rotateX(${c.rx.toFixed(2)}deg) rotateY(${(c.flip + tiltY).toFixed(2)}deg)`;
      }
      if (sheenRef.current) {
        sheenRef.current.style.background = `radial-gradient(circle at ${c.gx.toFixed(1)}% ${c.gy.toFixed(
          1,
        )}%, rgba(255,255,255,${(0.18 + c.energy * 0.14).toFixed(3)}) 0%, rgba(255,255,255,0.04) 36%, rgba(255,255,255,0) 70%)`;
      }
      if (glowRef.current) {
        const op = 0.34 + c.energy * 0.42;
        const sc = 1 + c.energy * 0.18;
        glowRef.current.style.opacity = op.toFixed(3);
        glowRef.current.style.transform = `scale(${sc.toFixed(3)})`;
      }

      raf = requestAnimationFrame(animate);
    };
    raf = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(raf);
  }, []);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = stageRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const px = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const py = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    targetRef.current = {
      rx: (0.5 - py) * 14,
      ry: (px - 0.5) * 16,
      gx: px * 100,
      gy: py * 100,
    };
  };

  const handlePointerLeave = () => {
    setHovered(false);
    targetRef.current = { rx: 0, ry: 0, gx: 50, gy: 50 };
  };

  return (
    <div
      ref={stageRef}
      onPointerEnter={() => setHovered(true)}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className="relative w-full max-w-[400px] mx-auto py-4 flex items-center justify-center select-none"
    >
      {/* Beat-reactive dynamic album-colored floor glow */}
      <div
        ref={glowRef}
        className="pointer-events-none absolute inset-0 rounded-full blur-3xl transition-colors duration-500 will-change-transform"
        style={{
          background: `radial-gradient(circle, ${track.accentHex}99 0%, transparent 68%)`,
          opacity: 0.34,
        }}
      />

      {/* 3D Tilting + Flippable Assembly */}
      <div
        ref={cardRef}
        className="relative w-[240px] h-[240px] sm:w-[276px] sm:h-[276px] lg:w-[288px] lg:h-[288px] will-change-transform"
        style={{ transformStyle: 'preserve-3d' }}
      >
        {/* Sliding Grooved Vinyl Disc (visible behind front sleeve) */}
        <div
          className={`absolute top-[4%] bottom-[4%] aspect-square rounded-full transition-all duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] shadow-[0_16px_42px_rgba(0,0,0,0.78)] ${
            isFlipped ? 'opacity-0 pointer-events-none' : 'opacity-100'
          }`}
          style={{
            right: isPlaying ? '-38%' : hovered ? '-24%' : '-14%',
            transform: 'translateZ(-16px)',
            background:
              'repeating-radial-gradient(circle at center, #0d0d10 0px, #0d0d10 2px, #1e1e24 3px, #111115 4px)',
          }}
        >
          {/* Spinning vinyl grooves + anisotropic sheen */}
          <div
            className="w-full h-full rounded-full relative flex items-center justify-center"
            style={{
              animation: isPlaying ? 'spin 9s linear infinite' : 'none',
            }}
          >
            <div
              className="absolute inset-0 rounded-full pointer-events-none"
              style={{
                background:
                  'conic-gradient(from 35deg, rgba(255,255,255,0) 0deg, rgba(255,255,255,0.16) 30deg, rgba(255,255,255,0) 68deg, rgba(255,255,255,0) 180deg, rgba(255,255,255,0.13) 215deg, rgba(255,255,255,0) 250deg)',
              }}
            />
            <div
              className="w-[36%] h-[36%] rounded-full relative flex items-center justify-center shadow-inner border border-black/40"
              style={{ backgroundColor: track.accentHex }}
            >
              <div className="w-[74%] h-[74%] rounded-full border border-black/25 flex items-center justify-center">
                <span className="w-3.5 h-3.5 rounded-full bg-[#121212] ring-2 ring-[#d4d8df]/85" />
              </div>
            </div>
          </div>
        </div>

        {/* Articulated Metallic Tonearm (swings onto vinyl when playing) */}
        <div
          className={`pointer-events-none hidden sm:block absolute -top-4 -right-[42%] w-24 h-44 z-30 transition-opacity duration-300 ${
            isFlipped ? 'opacity-0' : 'opacity-100'
          }`}
          style={{ transform: 'translateZ(26px)' }}
          aria-hidden="true"
        >
          {/* Gimbal Pivot Base */}
          <div className="absolute top-1 right-2 w-10 h-10 rounded-full bg-gradient-to-br from-[#3c3f46] via-[#22242a] to-[#111215] border border-white/20 shadow-[0_8px_18px_rgba(0,0,0,0.8)] flex items-center justify-center">
            <div className="w-5 h-5 rounded-full bg-gradient-to-br from-[#cfd4dc] to-[#5e636d] border border-black/50" />
          </div>

          {/* Pivoting Arm Assembly */}
          <div
            className="absolute top-6 right-7 origin-[50%_0%] transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)]"
            style={{
              transform: isPlaying ? 'rotate(-6deg)' : 'rotate(-32deg)',
            }}
          >
            {/* Counterweight */}
            <div className="absolute -top-6 -left-[6px] w-3.5 h-5 rounded-sm bg-gradient-to-r from-[#5a5f69] via-[#b8bec9] to-[#4a4f59] border border-black/40 shadow" />
            {/* Brushed Metallic Arm Wand */}
            <div className="w-[3.5px] h-32 mx-auto rounded-full bg-gradient-to-r from-[#7d828c] via-[#e4e7ed] to-[#686d78] shadow-[2px_4px_10px_rgba(0,0,0,0.65)]" />
            {/* Angled Headshell & Cartridge */}
            <div
              className="w-3.5 h-6 -mt-1 -ml-[3px] rounded-[2px] bg-gradient-to-b from-[#2f3239] to-[#121316] border border-white/20 shadow-lg flex flex-col items-center justify-end pb-0.5"
              style={{ transform: 'rotate(24deg)' }}
            >
              <span
                className="w-1.5 h-1.5 rounded-full transition-colors duration-300"
                style={{ backgroundColor: isPlaying ? '#1ed760' : '#7c7c7c' }}
              />
            </div>
          </div>
        </div>

        {/* Outer Jacket Depth Edge */}
        <div
          className="absolute inset-0 rounded-xl bg-[#181818] border border-white/[0.14]"
          style={{
            transform: 'translateZ(-6px) translateX(-4px)',
            boxShadow: '0 26px 56px rgba(0,0,0,0.72)',
          }}
        />

        {/* Metallic Spine Strip */}
        <div
          className="absolute left-0 top-0 bottom-0 w-[6px] rounded-l-xl pointer-events-none z-20"
          style={{
            background:
              'linear-gradient(180deg, rgba(255,255,255,0.22) 0%, rgba(255,255,255,0.06) 50%, rgba(255,255,255,0.18) 100%)',
            transform: 'translateZ(20px)',
          }}
        />

        {/* FRONT FACE: Album Sleeve Artwork */}
        <div
          onClick={onTogglePlay}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onTogglePlay();
            }
          }}
          aria-label={isPlaying ? `Pause ${track.title}` : `Play ${track.title}`}
          className="absolute inset-0 rounded-xl overflow-hidden bg-[#1a1a1d] shadow-[0_18px_48px_rgba(0,0,0,0.65)] ring-1 ring-white/[0.14] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1ed760]"
          style={{
            transform: 'translateZ(18px)',
            backfaceVisibility: 'hidden',
            WebkitBackfaceVisibility: 'hidden',
          }}
        >
          <img
            src={track.coverImage}
            alt={track.title}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />

          {/* Pointer-tracked Specular Light Glint */}
          <div ref={sheenRef} className="pointer-events-none absolute inset-0" />

          {/* Hover Play/Pause Overlay */}
          <div
            className={`absolute inset-0 flex items-center justify-center bg-black/25 transition-opacity duration-200 ${
              hovered && !isFlipped ? 'opacity-100' : 'opacity-0'
            }`}
          >
            <span className="w-14 h-14 rounded-full bg-[#1ed760] text-[#121212] flex items-center justify-center velt-shadow-heavy">
              {isPlaying ? (
                <Pause className="w-6 h-6 fill-current" />
              ) : (
                <Play className="w-6 h-6 fill-current ml-0.5" />
              )}
            </span>
          </div>
        </div>

        {/* BACK FACE: Embossed Liner Notes & Clickable Tracklist */}
        <div
          className="absolute inset-0 rounded-xl overflow-hidden bg-[#17171a] border border-white/[0.14] shadow-[0_18px_48px_rgba(0,0,0,0.72)] p-4 flex flex-col justify-between"
          style={{
            transform: 'rotateY(180deg) translateZ(18px)',
            backfaceVisibility: 'hidden',
            WebkitBackfaceVisibility: 'hidden',
          }}
        >
          {/* Embossed accent edge */}
          <div
            className="pointer-events-none absolute inset-0 opacity-20"
            style={{
              background: `linear-gradient(155deg, ${track.accentHex}55 0%, transparent 45%, #000000aa 100%)`,
            }}
          />

          <div className="relative z-10 flex items-start justify-between gap-2 pb-2 border-b border-white/[0.08]">
            <div className="min-w-0">
              <p className="font-mono text-[10px] font-bold tracking-wider uppercase text-[#8a8a8a]">
                Side A · {credits.catalogNo}
              </p>
              <h3 className="text-sm font-extrabold text-white truncate mt-0.5">{track.albumTitle}</h3>
            </div>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleFlip();
              }}
              className="w-7 h-7 rounded-full bg-white/[0.08] hover:bg-white/[0.16] text-white flex items-center justify-center shrink-0 cursor-pointer"
              aria-label="Flip back to cover"
              title="Flip to front (F)"
            >
              <RotateCw className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="relative z-10 flex-1 min-h-0 overflow-y-auto my-2 space-y-0.5 pr-1">
            {albumTracks.map((t, idx) => {
              const active = t.id === track.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectTrack(t);
                  }}
                  className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-md text-left text-xs transition-colors cursor-pointer ${
                    active ? 'bg-white/[0.12] text-[#1ed760] font-bold' : 'text-[#cbcbcb] hover:bg-white/[0.06] hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <span className="font-mono text-[10px] text-[#7c7c7c] tabular-nums w-4">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <span className="truncate">{t.title}</span>
                  </span>
                  <span className="font-mono text-[10px] text-[#8a8a8a] tabular-nums shrink-0">
                    {formatDuration(t.durationSec)}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="relative z-10 pt-2 border-t border-white/[0.08] text-[10px] text-[#8a8a8a] space-y-0.5">
            <p className="truncate">
              <span className="text-[#cbcbcb] font-semibold">Mastered:</span> {credits.masteredBy}
            </p>
            <p className="flex items-center justify-between gap-2 font-mono tabular-nums">
              <span className="truncate">{albumLabel} · {albumYear}</span>
              <span className="shrink-0 text-[#cbcbcb]">{track.bpm} BPM</span>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
