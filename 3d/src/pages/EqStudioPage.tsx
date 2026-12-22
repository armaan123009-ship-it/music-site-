import { Play, Power, RotateCcw, Save, Trash2 } from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { audioEngine, EQ_FREQUENCIES, EQ_PRESETS, type RoomMode } from '../audio/audioEngine';
import { useVelt } from '../context/VeltContext';

const ROOM_OPTIONS: Array<{ id: RoomMode; label: string; desc: string }> = [
  { id: 'booth', label: 'Dry Booth', desc: 'Tight near-field acoustic damping.' },
  { id: 'lounge', label: 'Vinyl Lounge', desc: 'Warm timber room reflections.' },
  { id: 'chamber', label: 'Chamber', desc: 'Balanced studio stone ambience.' },
  { id: 'hall', label: 'Concert Hall', desc: 'Wide tail for ambient depth.' },
];

export function EqStudioPage() {
  const {
    currentTrack,
    isPlaying,
    togglePlay,
    eqSettings,
    updateEq,
    applyEqPreset,
    resetEq,
    eqPresets,
    saveEqPreset,
    deleteEqPreset,
  } = useVelt();

  const [presetName, setPresetName] = useState('');
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Live FFT spectrum canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    const render = () => {
      const w = canvas.width;
      const h = canvas.height;
      const data = audioEngine.getFrequencyData();
      ctx.clearRect(0, 0, w, h);

      // Subtle reference horizontal lines
      ctx.strokeStyle = 'rgba(255,255,255,0.06)';
      ctx.lineWidth = 1;
      for (let i = 1; i < 4; i++) {
        const y = (h / 4) * i;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }

      const barCount = 48;
      const gap = 4;
      const barW = (w - gap * (barCount - 1)) / barCount;
      for (let i = 0; i < barCount; i++) {
        const val = data[i % data.length] / 255;
        const barH = Math.max(4, val * (h - 14));
        const x = i * (barW + gap);
        const y = h - barH;
        ctx.fillStyle = eqSettings.bypass ? 'rgba(179,179,179,0.45)' : currentTrack.accentHex;
        ctx.beginPath();
        ctx.roundRect(x, y, barW, barH, 3);
        ctx.fill();
      }
      raf = requestAnimationFrame(render);
    };
    raf = requestAnimationFrame(render);
    return () => cancelAnimationFrame(raf);
  }, [currentTrack.accentHex, eqSettings.bypass]);

  const handleBandChange = (idx: number, val: number) => {
    const next = [...eqSettings.bands] as [number, number, number, number, number];
    next[idx] = val;
    updateEq({ bands: next });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!presetName.trim()) return;
    await saveEqPreset(presetName);
    setPresetName('');
  };

  // Compute SVG EQ response curve path
  const curvePoints = eqSettings.bands.map((db, idx) => {
    const x = 40 + idx * 110;
    const y = 50 - (eqSettings.bypass ? 0 : db) * 2.8;
    return `${x},${y}`;
  });
  const curvePath = `M 0,50 L ${curvePoints.join(' L ')} L 520,50`;

  return (
    <div className="max-w-[1160px] mx-auto space-y-8 pb-10 pt-2">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">Equalizer & Spatial Room</h1>
          <p className="text-sm text-[#b3b3b3] mt-1">
            Live Web Audio 5-band parametric EQ and procedural convolution acoustics.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!isPlaying && (
            <button
              onClick={togglePlay}
              className="inline-flex items-center gap-2 rounded-full bg-[#1ed760] hover:bg-[#3be477] text-[#121212] px-4 py-2 velt-pill-label cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              Play to Audition
            </button>
          )}
          <button
            onClick={() => updateEq({ bypass: !eqSettings.bypass })}
            className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 velt-pill-label transition-colors cursor-pointer ${
              eqSettings.bypass ? 'bg-[#ffa42b] text-[#121212]' : 'bg-[#1f1f1f] text-white hover:bg-[#2c2c2c]'
            }`}
          >
            <Power className="w-3.5 h-3.5" />
            {eqSettings.bypass ? 'Bypassed' : 'Active'}
          </button>
          <button
            onClick={resetEq}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#1f1f1f] hover:bg-[#2c2c2c] text-[#cbcbcb] hover:text-white px-4 py-2 velt-pill-label cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset
          </button>
        </div>
      </div>

      {/* Live Spectrum Analyzer */}
      <div className="bg-[#181818] rounded-2xl p-5 velt-shadow-heavy border border-white/[0.06]">
        <div className="flex items-center justify-between mb-3">
          <span className="text-xs font-bold text-[#cbcbcb]">
            Output Spectrum · {currentTrack.title}
          </span>
          <span className="font-mono text-xs text-[#8a8a8a] tabular-nums">
            {currentTrack.bpm} BPM · {currentTrack.musicalKey}
          </span>
        </div>
        <canvas ref={canvasRef} width={960} height={140} className="w-full h-[120px] block" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[1.35fr_1fr] gap-6">
        {/* 5-Band Parametric EQ Faders */}
        <div className="bg-[#181818] rounded-2xl p-6 velt-shadow-medium space-y-6">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold">5-Band Equalizer</h2>
            <span className="font-mono text-xs text-[#8a8a8a] tabular-nums">±12 dB</span>
          </div>

          {/* Smooth curve visualizer */}
          <svg viewBox="0 0 520 100" className="w-full h-24 overflow-visible" aria-hidden="true">
            <line x1="0" y1="50" x2="520" y2="50" stroke="rgba(255,255,255,0.12)" strokeDasharray="4 4" />
            <path
              d={curvePath}
              fill="none"
              stroke={eqSettings.bypass ? '#7c7c7c' : '#1ed760'}
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {eqSettings.bands.map((db, idx) => {
              const cx = 40 + idx * 110;
              const cy = 50 - (eqSettings.bypass ? 0 : db) * 2.8;
              return (
                <circle
                  key={idx}
                  cx={cx}
                  cy={cy}
                  r="4.5"
                  fill={eqSettings.bypass ? '#7c7c7c' : '#1ed760'}
                  stroke="#181818"
                  strokeWidth="2"
                />
              );
            })}
          </svg>

          <div className="grid grid-cols-5 gap-2 pt-2">
            {EQ_FREQUENCIES.map((freq, idx) => {
              const val = eqSettings.bands[idx];
              const label = freq >= 1000 ? `${(freq / 1000).toFixed(freq === 14000 ? 0 : 1)}k` : `${freq}`;
              return (
                <div key={freq} className="flex flex-col items-center gap-3">
                  <span className="font-mono text-xs font-semibold text-white tabular-nums">
                    {val > 0 ? `+${val}` : val}
                  </span>
                  <input
                    type="range"
                    min={-12}
                    max={12}
                    step={0.5}
                    value={val}
                    onChange={(e) => handleBandChange(idx, Number(e.target.value))}
                    className="velt-fader"
                    aria-label={`${label} Hz gain`}
                  />
                  <span className="font-mono text-[11px] text-[#b3b3b3] tabular-nums">{label} Hz</span>
                </div>
              );
            })}
          </div>

          {/* Built-in Presets */}
          <div className="pt-4 border-t border-white/[0.06]">
            <p className="text-xs font-bold text-[#b3b3b3] mb-2.5">Studio Presets</p>
            <div className="flex flex-wrap gap-2">
              {EQ_PRESETS.map((p) => (
                <button
                  key={p.id}
                  onClick={() => applyEqPreset(p.settings)}
                  className="rounded-full bg-[#1f1f1f] hover:bg-[#2c2c2c] text-white px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer"
                >
                  {p.name}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Spatial Room & Saved Presets */}
        <div className="space-y-6">
          <div className="bg-[#181818] rounded-2xl p-6 velt-shadow-medium space-y-5">
            <h2 className="text-lg font-bold">Spatial Room Acoustics</h2>
            <div className="grid grid-cols-2 gap-2.5">
              {ROOM_OPTIONS.map((room) => {
                const active = eqSettings.roomMode === room.id;
                return (
                  <button
                    key={room.id}
                    onClick={() => updateEq({ roomMode: room.id })}
                    className={`rounded-xl p-3 text-left transition-colors cursor-pointer border ${
                      active
                        ? 'bg-[#252525] border-[#1ed760] text-white'
                        : 'bg-[#1f1f1f] border-transparent text-[#cbcbcb] hover:bg-[#272727]'
                    }`}
                  >
                    <p className="text-xs font-bold">{room.label}</p>
                    <p className="text-[11px] text-[#b3b3b3] mt-0.5 leading-snug">{room.desc}</p>
                  </button>
                );
              })}
            </div>

            <div className="space-y-4 pt-2">
              <div>
                <div className="flex justify-between text-xs mb-1.5">
                  <span className="font-semibold text-[#cbcbcb]">Room Depth (Reverb Mix)</span>
                  <span className="font-mono text-[#b3b3b3] tabular-nums">
                    {Math.round(eqSettings.reverbMix * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.02}
                  value={eqSettings.reverbMix}
                  onChange={(e) => updateEq({ reverbMix: Number(e.target.value) })}
                  className="velt-slider w-full"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1.5">
                  <span className="font-semibold text-[#cbcbcb]">Stereo Pan</span>
                  <span className="font-mono text-[#b3b3b3] tabular-nums">
                    {eqSettings.stereoPan === 0
                      ? 'Center'
                      : eqSettings.stereoPan < 0
                        ? `L ${Math.abs(Math.round(eqSettings.stereoPan * 100))}%`
                        : `R ${Math.round(eqSettings.stereoPan * 100)}%`}
                  </span>
                </div>
                <input
                  type="range"
                  min={-1}
                  max={1}
                  step={0.05}
                  value={eqSettings.stereoPan}
                  onChange={(e) => updateEq({ stereoPan: Number(e.target.value) })}
                  className="velt-slider w-full"
                />
              </div>
            </div>
          </div>

          {/* Save Custom Preset to Firestore */}
          <div className="bg-[#181818] rounded-2xl p-6 velt-shadow-medium space-y-4">
            <h2 className="text-sm font-bold">Saved Cloud Presets</h2>
            <form onSubmit={handleSave} className="flex gap-2">
              <input
                value={presetName}
                onChange={(e) => setPresetName(e.target.value)}
                placeholder="Preset name"
                maxLength={48}
                className="flex-1 min-w-0 bg-[#1f1f1f] text-white text-xs px-3.5 py-2.5 rounded-full velt-input-inset focus:outline-none focus:ring-1 focus:ring-[#1ed760]"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-full bg-[#1ed760] hover:bg-[#3be477] text-[#121212] px-4 py-2 velt-pill-label cursor-pointer shrink-0"
              >
                <Save className="w-3.5 h-3.5" />
                Save
              </button>
            </form>

            {eqPresets.length === 0 ? (
              <p className="text-xs text-[#8a8a8a]">No custom presets saved yet.</p>
            ) : (
              <div className="space-y-1.5">
                {eqPresets.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between gap-2 bg-[#1f1f1f] hover:bg-[#272727] rounded-lg px-3 py-2"
                  >
                    <button
                      onClick={() =>
                        applyEqPreset({
                          bands: p.bands,
                          roomMode: p.roomMode,
                          reverbMix: p.reverbMix,
                          stereoPan: p.stereoPan,
                          bypass: false,
                        })
                      }
                      className="text-xs font-semibold text-white text-left flex-1 truncate cursor-pointer"
                    >
                      {p.name}
                    </button>
                    <span className="font-mono text-[10px] text-[#8a8a8a] uppercase">{p.roomMode}</span>
                    <button
                      onClick={() => deleteEqPreset(p.id)}
                      className="text-[#8a8a8a] hover:text-[#f3727f] cursor-pointer p-1"
                      aria-label={`Delete ${p.name}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
