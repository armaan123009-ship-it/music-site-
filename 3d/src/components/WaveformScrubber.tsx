import React, { useEffect, useMemo, useRef, useState } from 'react';
import { audioEngine } from '../audio/audioEngine';
import type { NoteMood, TrackNote } from '../context/VeltContext';
import { formatDuration, generateFallbackWaveform, type Track } from '../data/catalog';

export const MOOD_COLORS: Record<NoteMood, string> = {
  chill: '#4f8df5',
  energy: '#e88c3a',
  focus: '#9673f2',
  inspo: '#e05368',
  favorite: '#1ed760',
};

export const MOOD_LABELS: Record<NoteMood, string> = {
  chill: 'Chill',
  energy: 'Energy',
  focus: 'Focus',
  inspo: 'Inspo',
  favorite: 'Favorite',
};

interface WaveformScrubberProps {
  track: Track;
  progressSec: number;
  isPlaying: boolean;
  notes?: TrackNote[];
  onSeek: (sec: number) => void;
  onSelectNote?: (note: TrackNote) => void;
  height?: number;
  className?: string;
}

export function WaveformScrubber({
  track,
  progressSec,
  isPlaying,
  notes = [],
  onSeek,
  onSelectNote,
  height = 56,
  className = '',
}: WaveformScrubberProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [hoverRatio, setHoverRatio] = useState<number | null>(null);
  const [hoveredNote, setHoveredNote] = useState<TrackNote | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const peaks = useMemo(() => {
    if (track.waveformPeaks && track.waveformPeaks.length > 0) {
      return track.waveformPeaks;
    }
    return generateFallbackWaveform(track.id, 120);
  }, [track.id, track.waveformPeaks]);

  const progressRatio = track.durationSec > 0 ? Math.max(0, Math.min(1, progressSec / track.durationSec)) : 0;

  const stateRef = useRef({
    peaks,
    progressRatio,
    hoverRatio,
    isPlaying,
    accentHex: track.accentHex,
    height,
  });
  stateRef.current = {
    peaks,
    progressRatio,
    hoverRatio,
    isPlaying,
    accentHex: track.accentHex,
    height,
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let raf = 0;

    const draw = () => {
      const { peaks: barPeaks, progressRatio: prog, hoverRatio: hov, isPlaying: playing, accentHex, height: h } =
        stateRef.current;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const width = Math.max(120, Math.floor(container.clientWidth));
      if (canvas.width !== Math.floor(width * dpr) || canvas.height !== Math.floor(h * dpr)) {
        canvas.width = Math.floor(width * dpr);
        canvas.height = Math.floor(h * dpr);
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, h);

      const count = barPeaks.length;
      const step = width / count;
      const barWidth = Math.max(1.5, step - Math.min(2, step * 0.36));
      const midY = h * 0.54;
      const maxBarH = h * 0.78;
      const fft = playing && !prefersReduced ? audioEngine.getFrequencyData() : null;
      const energy = playing && !prefersReduced ? audioEngine.getEnergyLevel() : 0;

      for (let i = 0; i < count; i++) {
        const ratio = i / Math.max(1, count - 1);
        let amp = barPeaks[i];

        if (fft && fft.length > 0) {
          const distFromPlayhead = Math.abs(ratio - prog);
          const fftBin = fft[Math.min(fft.length - 1, Math.floor((i % 24) * (fft.length / 24)))] / 255;
          const shimmer = distFromPlayhead < 0.08 ? fftBin * 0.28 : energy * 0.08;
          amp = Math.min(1, amp * (0.94 + shimmer));
        }

        const barH = Math.max(3, amp * maxBarH);
        const x = i * step + (step - barWidth) * 0.5;
        const y = midY - barH * 0.5;

        const isPlayed = ratio <= prog;
        const isInHoverPreview = hov !== null && ((ratio > prog && ratio <= hov) || (ratio < prog && ratio >= hov));

        if (isPlayed) {
          ctx.fillStyle = Math.abs(ratio - prog) < 0.014 ? '#1ed760' : accentHex;
        } else if (isInHoverPreview) {
          ctx.fillStyle = 'rgba(255, 255, 255, 0.52)';
        } else {
          ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
        }

        const r = Math.min(1.5, barWidth / 2);
        ctx.beginPath();
        ctx.roundRect(x, y, barWidth, barH, r);
        ctx.fill();
      }

      // Playhead vertical line
      const px = prog * width;
      ctx.fillStyle = '#1ed760';
      ctx.fillRect(Math.max(0, px - 1), 3, 2, h - 6);

      // Hover scrub line
      if (hov !== null) {
        const hx = hov * width;
        ctx.fillStyle = 'rgba(255,255,255,0.65)';
        ctx.fillRect(hx - 0.5, 4, 1, h - 8);
      }

      if (playing && !prefersReduced) {
        raf = requestAnimationFrame(draw);
      }
    };

    draw();
    const ro = new ResizeObserver(() => {
      if (!stateRef.current.isPlaying) draw();
    });
    ro.observe(container);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [peaks, progressRatio, hoverRatio, isPlaying, track.accentHex, height]);

  const ratioFromClientX = (clientX: number): number => {
    const el = containerRef.current;
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    return Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).dataset.notePin === 'true') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDragging(true);
    const ratio = ratioFromClientX(e.clientX);
    setHoverRatio(ratio);
    onSeek(ratio * track.durationSec);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const ratio = ratioFromClientX(e.clientX);
    setHoverRatio(ratio);
    if (isDragging) {
      onSeek(ratio * track.durationSec);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isDragging) {
      e.currentTarget.releasePointerCapture(e.pointerId);
      setIsDragging(false);
    }
  };

  return (
    <div className={`w-full select-none ${className}`}>
      <div
        ref={containerRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={() => {
          if (!isDragging) setHoverRatio(null);
          setHoveredNote(null);
        }}
        role="slider"
        tabIndex={0}
        aria-label="Interactive waveform scrubber"
        aria-valuemin={0}
        aria-valuemax={Math.round(track.durationSec)}
        aria-valuenow={Math.round(progressSec)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight') {
            e.preventDefault();
            onSeek(Math.min(track.durationSec, progressSec + 5));
          } else if (e.key === 'ArrowLeft') {
            e.preventDefault();
            onSeek(Math.max(0, progressSec - 5));
          }
        }}
        className="relative w-full cursor-pointer rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1ed760]"
        style={{ height }}
      >
        <canvas ref={canvasRef} className="block w-full h-full" />

        {/* Mood-colored clickable note pin markers */}
        {notes.map((note) => {
          const leftPct =
            track.durationSec > 0 ? Math.max(1, Math.min(99, (note.timeSec / track.durationSec) * 100)) : 0;
          const color = MOOD_COLORS[note.mood] || '#1ed760';
          return (
            <button
              key={note.id}
              type="button"
              data-note-pin="true"
              onClick={(e) => {
                e.stopPropagation();
                onSeek(note.timeSec);
                onSelectNote?.(note);
              }}
              onPointerEnter={() => setHoveredNote(note)}
              onPointerLeave={() => setHoveredNote(null)}
              aria-label={`Jump to ${MOOD_LABELS[note.mood]} note at ${formatDuration(note.timeSec)}`}
              className="absolute top-0 -translate-x-1/2 flex flex-col items-center group z-10 cursor-pointer"
              style={{ left: `${leftPct}%`, height: '100%' }}
            >
              <span
                className="w-2.5 h-2.5 rounded-full border border-[#121212] shadow-md transition-transform group-hover:scale-125"
                style={{ backgroundColor: color }}
              />
              <span
                className="w-[1px] flex-1 opacity-65 group-hover:opacity-100"
                style={{ backgroundColor: color }}
              />
            </button>
          );
        })}

        {/* Hover note tooltip */}
        {hoveredNote && (
          <div
            className="pointer-events-none absolute -top-11 z-30 -translate-x-1/2 max-w-[220px] rounded-lg bg-[#252525] border border-white/15 px-2.5 py-1.5 velt-shadow-heavy"
            style={{
              left: `${Math.max(14, Math.min(86, (hoveredNote.timeSec / Math.max(1, track.durationSec)) * 100))}%`,
            }}
          >
            <p className="text-[11px] font-semibold text-white truncate">{hoveredNote.text}</p>
            <p className="font-mono text-[10px] text-[#b3b3b3] tabular-nums">
              {MOOD_LABELS[hoveredNote.mood]} · {formatDuration(hoveredNote.timeSec)}
            </p>
          </div>
        )}

        {/* Hover timestamp tooltip (when not over a note) */}
        {hoverRatio !== null && !hoveredNote && (
          <div
            className="pointer-events-none absolute -top-7 z-20 -translate-x-1/2 rounded bg-[#1f1f1f]/95 border border-white/10 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white tabular-nums"
            style={{ left: `${Math.max(5, Math.min(95, hoverRatio * 100))}%` }}
          >
            {formatDuration(hoverRatio * track.durationSec)}
          </div>
        )}
      </div>

      {/* Time & Source Readout */}
      <div className="flex items-center justify-between mt-1.5 font-mono text-[11px] text-[#b3b3b3] tabular-nums">
        <span>{formatDuration(progressSec)}</span>
        <span className="text-[#8a8a8a]">
          {track.isLocal ? 'Local Audio · Live Waveform' : `${track.bpm} BPM · ${track.musicalKey}`}
        </span>
        <span>{formatDuration(track.durationSec)}</span>
      </div>
    </div>
  );
}
