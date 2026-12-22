import DOMPurify from 'dompurify';
import {
  ArrowDown,
  ArrowUp,
  Download,
  Eye,
  EyeOff,
  Save,
  Upload,
} from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useVelt } from '../context/VeltContext';

interface SvgLayerInfo {
  id: string;
  label: string;
  visible: boolean;
  color: string;
  texts: Array<{ index: number; value: string }>;
}

interface CoverTemplate {
  id: string;
  name: string;
  accentHex: string;
  svg: string;
}

const COVER_TEMPLATES: CoverTemplate[] = [
  {
    id: 'obsidian-pulse',
    name: 'Obsidian Pulse',
    accentHex: '#1ed760',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600" width="100%" height="100%">
  <g id="layer-backdrop" data-label="Backdrop">
    <rect width="600" height="600" fill="#121212"/>
  </g>
  <g id="layer-aura" data-label="Ambient Glow">
    <circle cx="300" cy="270" r="210" fill="#1ed760" opacity="0.24"/>
  </g>
  <g id="layer-rings" data-label="Acoustic Rings">
    <circle cx="300" cy="270" r="175" fill="none" stroke="#1ed760" stroke-width="2" opacity="0.7"/>
    <circle cx="300" cy="270" r="130" fill="none" stroke="#ffffff" stroke-width="1.5" opacity="0.45"/>
    <circle cx="300" cy="270" r="82" fill="none" stroke="#1ed760" stroke-width="3"/>
  </g>
  <g id="layer-core" data-label="Vinyl Core">
    <circle cx="300" cy="270" r="46" fill="#1f1f1f" stroke="#ffffff" stroke-width="2"/>
    <circle cx="300" cy="270" r="10" fill="#1ed760"/>
  </g>
  <g id="layer-title" data-label="Title Text">
    <text x="48" y="516" fill="#ffffff" font-family="Plus Jakarta Sans, sans-serif" font-size="48" font-weight="800">MIDNIGHT LOOP</text>
  </g>
  <g id="layer-subtitle" data-label="Artist Label">
    <text x="50" y="554" fill="#b3b3b3" font-family="DM Sans, sans-serif" font-size="20" letter-spacing="3">VELT STUDIO SESSIONS</text>
  </g>
</svg>`,
  },
  {
    id: 'amber-monolith',
    name: 'Amber Monolith',
    accentHex: '#e88c3a',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600" width="100%" height="100%">
  <g id="layer-backdrop" data-label="Backdrop">
    <rect width="600" height="600" fill="#141110"/>
  </g>
  <g id="layer-beam" data-label="Light Beam">
    <polygon points="360,0 560,0 260,600 100,600" fill="#e88c3a" opacity="0.28"/>
  </g>
  <g id="layer-slab" data-label="Obsidian Slab">
    <rect x="130" y="100" width="340" height="310" rx="16" fill="#1e1c1a" stroke="#e88c3a" stroke-width="2"/>
  </g>
  <g id="layer-lines" data-label="Horizon Lines">
    <rect x="170" y="210" width="260" height="4" fill="#e88c3a"/>
    <rect x="170" y="232" width="190" height="3" fill="#ffffff" opacity="0.6"/>
    <rect x="170" y="252" width="120" height="3" fill="#ffffff" opacity="0.35"/>
  </g>
  <g id="layer-title" data-label="Title Text">
    <text x="130" y="485" fill="#ffffff" font-family="Plus Jakarta Sans, sans-serif" font-size="44" font-weight="800">WARM KILN</text>
  </g>
  <g id="layer-subtitle" data-label="Subtitle Text">
    <text x="132" y="522" fill="#e88c3a" font-family="JetBrains Mono, monospace" font-size="17" letter-spacing="2">VOL. 04 · ANALOG</text>
  </g>
</svg>`,
  },
  {
    id: 'cobalt-arch',
    name: 'Cobalt Arch',
    accentHex: '#4f8df5',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600" width="100%" height="100%">
  <g id="layer-backdrop" data-label="Backdrop">
    <rect width="600" height="600" fill="#11141a"/>
  </g>
  <g id="layer-outer-arch" data-label="Outer Arch">
    <rect x="90" y="70" width="420" height="380" rx="210" fill="#1a2433"/>
  </g>
  <g id="layer-inner-arch" data-label="Cobalt Glow">
    <rect x="160" y="140" width="280" height="310" rx="140" fill="#4f8df5" opacity="0.72"/>
  </g>
  <g id="layer-horizon" data-label="Fog Horizon">
    <rect x="90" y="340" width="420" height="110" fill="#11141a" opacity="0.82"/>
  </g>
  <g id="layer-title" data-label="Title Text">
    <text x="90" y="514" fill="#ffffff" font-family="Plus Jakarta Sans, sans-serif" font-size="46" font-weight="800">COBALT DRIFT</text>
  </g>
  <g id="layer-subtitle" data-label="Subtitle Text">
    <text x="92" y="550" fill="#8fb7ff" font-family="DM Sans, sans-serif" font-size="18" letter-spacing="3">DUB ARCHITECTURES</text>
  </g>
</svg>`,
  },
  {
    id: 'violet-wave',
    name: 'Violet Wave',
    accentHex: '#9673f2',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600" width="100%" height="100%">
  <g id="layer-backdrop" data-label="Backdrop">
    <rect width="600" height="600" fill="#131118"/>
  </g>
  <g id="layer-band" data-label="Twilight Band">
    <rect x="0" y="180" width="600" height="190" fill="#9673f2" opacity="0.28"/>
  </g>
  <g id="layer-wave-a" data-label="Upper Wave">
    <path d="M0 265 Q150 175 300 265 T600 265" fill="none" stroke="#9673f2" stroke-width="5"/>
  </g>
  <g id="layer-wave-b" data-label="Lower Wave">
    <path d="M0 305 Q150 385 300 305 T600 305" fill="none" stroke="#ffffff" stroke-width="2" opacity="0.7"/>
  </g>
  <g id="layer-title" data-label="Title Text">
    <text x="52" y="505" fill="#ffffff" font-family="Plus Jakarta Sans, sans-serif" font-size="46" font-weight="800">DUSK MIRROR</text>
  </g>
  <g id="layer-subtitle" data-label="Subtitle Text">
    <text x="54" y="542" fill="#cbcbcb" font-family="JetBrains Mono, monospace" font-size="16" letter-spacing="2">NIGHT EDITION · 2026</text>
  </g>
</svg>`,
  },
];

function extractColorFromGroup(group: Element): string {
  const shape = group.querySelector('rect, circle, ellipse, polygon, path, text');
  if (!shape) return '#1ed760';
  const fill = shape.getAttribute('fill');
  const stroke = shape.getAttribute('stroke');
  const candidate = fill && fill !== 'none' ? fill : stroke;
  if (candidate && /^#[0-9a-fA-F]{6}$/.test(candidate)) return candidate;
  return '#1ed760';
}

function parseSvgLayers(doc: Document): SvgLayerInfo[] {
  const svg = doc.querySelector('svg');
  if (!svg) return [];
  const groups = Array.from(svg.querySelectorAll(':scope > g'));
  return groups.map((g, idx) => {
    const id = g.getAttribute('id') || `layer-${idx + 1}`;
    const label = g.getAttribute('data-label') || id.replace(/^layer-/, '').replace(/-/g, ' ');
    const styleAttr = (g.getAttribute('style') || '').replace(/\s+/g, '');
    const visible = g.getAttribute('display') !== 'none' && !styleAttr.includes('display:none');
    const textEls = Array.from(g.querySelectorAll('text'));
    return {
      id,
      label: label.charAt(0).toUpperCase() + label.slice(1),
      visible,
      color: extractColorFromGroup(g),
      texts: textEls.map((t, ti) => ({ index: ti, value: t.textContent || '' })),
    };
  });
}

function serializeSvg(doc: Document): string {
  const svg = doc.querySelector('svg');
  if (!svg) return '';
  return new XMLSerializer().serializeToString(svg);
}

export function CoverStudioPage() {
  const { playlists, saveSvgCover, updatePlaylist, notify } = useVelt();

  const [activeTemplateId, setActiveTemplateId] = useState(COVER_TEMPLATES[0].id);
  const [coverTitle, setCoverTitle] = useState('Midnight Loop');
  const [accentHex, setAccentHex] = useState(COVER_TEMPLATES[0].accentHex);
  const [svgMarkup, setSvgMarkup] = useState(COVER_TEMPLATES[0].svg);
  const [layers, setLayers] = useState<SvgLayerInfo[]>([]);
  const [selectedPlaylistId, setSelectedPlaylistId] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const sanitizedSvg = useMemo(
    () => DOMPurify.sanitize(svgMarkup, { USE_PROFILES: { svg: true } }),
    [svgMarkup],
  );

  // Sync layer inspector list whenever markup changes
  useEffect(() => {
    const parser = new DOMParser();
    const doc = parser.parseFromString(sanitizedSvg, 'image/svg+xml');
    setLayers(parseSvgLayers(doc));
  }, [sanitizedSvg]);

  const mutateSvg = (mutator: (doc: Document) => void) => {
    const parser = new DOMParser();
    const doc = parser.parseFromString(sanitizedSvg, 'image/svg+xml');
    const svgEl = doc.querySelector('svg');
    if (!svgEl) return;
    mutator(doc);
    setSvgMarkup(serializeSvg(doc));
  };

  const applyTemplate = (tpl: CoverTemplate) => {
    setActiveTemplateId(tpl.id);
    setCoverTitle(tpl.name);
    setAccentHex(tpl.accentHex);
    setSvgMarkup(tpl.svg);
  };

  const handleToggleLayer = (layerId: string) => {
    mutateSvg((doc) => {
      const g = doc.querySelector(`svg > g[id="${layerId}"]`);
      if (!g) return;
      const isHidden = g.getAttribute('display') === 'none';
      if (isHidden) g.removeAttribute('display');
      else g.setAttribute('display', 'none');
    });
  };

  const handleMoveLayer = (idx: number, dir: -1 | 1) => {
    mutateSvg((doc) => {
      const svg = doc.querySelector('svg');
      if (!svg) return;
      const groups = Array.from(svg.querySelectorAll(':scope > g'));
      const targetIdx = idx + dir;
      if (targetIdx < 0 || targetIdx >= groups.length) return;
      const node = groups[idx];
      const sibling = groups[targetIdx];
      if (dir === -1) svg.insertBefore(node, sibling);
      else svg.insertBefore(sibling, node);
    });
  };

  const handleLayerColor = (layerId: string, color: string) => {
    mutateSvg((doc) => {
      const g = doc.querySelector(`svg > g[id="${layerId}"]`);
      if (!g) return;
      g.querySelectorAll('rect, circle, ellipse, polygon, path, text').forEach((el) => {
        const fill = el.getAttribute('fill');
        const stroke = el.getAttribute('stroke');
        if (fill && fill !== 'none') el.setAttribute('fill', color);
        if (stroke && stroke !== 'none') el.setAttribute('stroke', color);
      });
    });
    setAccentHex(color);
  };

  const handleTextChange = (layerId: string, textIndex: number, value: string) => {
    mutateSvg((doc) => {
      const g = doc.querySelector(`svg > g[id="${layerId}"]`);
      if (!g) return;
      const texts = g.querySelectorAll('text');
      if (texts[textIndex]) texts[textIndex].textContent = value;
    });
  };

  const handleImportSvg = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 120000) {
      notify('Choose an SVG smaller than 120 KB.', 'warning');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const raw = String(reader.result || '');
      const clean = DOMPurify.sanitize(raw, { USE_PROFILES: { svg: true } });
      if (!clean.includes('<svg')) {
        notify('Invalid SVG file.', 'error');
        return;
      }
      setSvgMarkup(clean);
      setCoverTitle(file.name.replace(/\.svg$/i, '').slice(0, 80) || 'Imported Cover');
      notify('SVG imported and sanitized.', 'success');
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleExport = () => {
    const blob = new Blob([sanitizedSvg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${coverTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'velt-cover'}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSaveToCloud = async () => {
    const coverId = await saveSvgCover(coverTitle, sanitizedSvg, accentHex);
    if (coverId && selectedPlaylistId) {
      await updatePlaylist(selectedPlaylistId, { svgCoverId: coverId, accentHex });
    }
  };

  return (
    <div className="max-w-[1280px] mx-auto space-y-6 pb-10 pt-2">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">Layered SVG Cover Studio</h1>
          <p className="text-sm text-[#b3b3b3] mt-1">
            Toggle and reorder vector layers, edit cover typography live, restyle accents, export `.svg`, or bind to a playlist.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".svg,image/svg+xml"
            onChange={handleImportSvg}
            className="hidden"
          />
          <button
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#1f1f1f] hover:bg-[#2c2c2c] text-white px-4 py-2 velt-pill-label cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            Import SVG
          </button>
          <button
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#1f1f1f] hover:bg-[#2c2c2c] text-white px-4 py-2 velt-pill-label cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Export .svg
          </button>
        </div>
      </div>

      {/* Template Selector */}
      <div className="flex flex-wrap items-center gap-2">
        {COVER_TEMPLATES.map((tpl) => {
          const active = activeTemplateId === tpl.id;
          return (
            <button
              key={tpl.id}
              onClick={() => applyTemplate(tpl)}
              className={`rounded-full px-4 py-2 text-xs font-bold transition-colors cursor-pointer ${
                active ? 'bg-white text-[#121212]' : 'bg-[#1f1f1f] text-[#cbcbcb] hover:bg-[#2a2a2a] hover:text-white'
              }`}
            >
              {tpl.name}
            </button>
          );
        })}
      </div>

      {/* Studio Workspace Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_380px] gap-6 items-start">
        {/* Live Sanitized SVG Canvas */}
        <div className="bg-[#181818] rounded-2xl p-4 sm:p-6 velt-shadow-heavy flex flex-col items-center gap-5">
          <div
            className="w-full max-w-[460px] aspect-square rounded-xl overflow-hidden bg-[#121212] velt-shadow-heavy"
            dangerouslySetInnerHTML={{ __html: sanitizedSvg }}
          />

          <div className="w-full max-w-[460px] flex flex-col sm:flex-row gap-2.5">
            <input
              value={coverTitle}
              onChange={(e) => setCoverTitle(e.target.value)}
              placeholder="Cover title"
              maxLength={80}
              className="flex-1 min-w-0 bg-[#1f1f1f] text-white text-xs px-4 py-2.5 rounded-full velt-input-inset focus:outline-none focus:ring-1 focus:ring-[#1ed760]"
            />
            {playlists.length > 0 && (
              <select
                value={selectedPlaylistId}
                onChange={(e) => setSelectedPlaylistId(e.target.value)}
                className="bg-[#1f1f1f] text-white text-xs px-3 py-2.5 rounded-full velt-input-inset focus:outline-none"
                aria-label="Bind to playlist"
              >
                <option value="">Save only</option>
                {playlists.map((pl) => (
                  <option key={pl.id} value={pl.id}>
                    Apply to: {pl.title}
                  </option>
                ))}
              </select>
            )}
            <button
              onClick={handleSaveToCloud}
              className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#1ed760] hover:bg-[#3be477] text-[#121212] px-5 py-2.5 velt-pill-label cursor-pointer shrink-0"
            >
              <Save className="w-3.5 h-3.5" />
              Save
            </button>
          </div>
        </div>

        {/* Layer Inspector */}
        <div className="bg-[#181818] rounded-2xl p-5 velt-shadow-medium space-y-3">
          <div className="flex items-center justify-between border-b border-white/[0.06] pb-3">
            <h2 className="text-sm font-bold">Vector Layers</h2>
            <span className="font-mono text-xs text-[#8a8a8a] tabular-nums">{layers.length} groups</span>
          </div>

          {layers.length === 0 ? (
            <p className="text-xs text-[#b3b3b3] py-6 text-center">
              This SVG does not contain top-level `&lt;g&gt;` layer groups. Select a studio template above to edit individual layers.
            </p>
          ) : (
            <div className="space-y-2.5 max-h-[540px] overflow-y-auto pr-1">
              {layers.map((layer, idx) => (
                <div key={layer.id} className="bg-[#1f1f1f] rounded-xl p-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className={`text-xs font-bold truncate ${layer.visible ? 'text-white' : 'text-[#7c7c7c] line-through'}`}>
                      {layer.label}
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      <input
                        type="color"
                        value={layer.color}
                        onChange={(e) => handleLayerColor(layer.id, e.target.value)}
                        className="w-6 h-6 rounded border-0 bg-transparent cursor-pointer"
                        aria-label={`Color for ${layer.label}`}
                      />
                      <button
                        onClick={() => handleMoveLayer(idx, -1)}
                        disabled={idx === 0}
                        className="p-1 text-[#b3b3b3] hover:text-white disabled:opacity-30 cursor-pointer"
                        aria-label="Send layer backward"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => handleMoveLayer(idx, 1)}
                        disabled={idx === layers.length - 1}
                        className="p-1 text-[#b3b3b3] hover:text-white disabled:opacity-30 cursor-pointer"
                        aria-label="Bring layer forward"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => handleToggleLayer(layer.id)}
                        className="p-1 text-[#b3b3b3] hover:text-white cursor-pointer"
                        aria-label={layer.visible ? 'Hide layer' : 'Show layer'}
                      >
                        {layer.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>

                  {layer.texts.map((txt) => (
                    <input
                      key={txt.index}
                      type="text"
                      value={txt.value}
                      onChange={(e) => handleTextChange(layer.id, txt.index, e.target.value)}
                      className="w-full bg-[#121212] text-white text-xs px-3 py-1.5 rounded-lg border border-white/[0.08] focus:outline-none focus:border-[#1ed760]"
                      aria-label={`Edit text in ${layer.label}`}
                    />
                  ))}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
