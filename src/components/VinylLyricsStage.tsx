"use client"

import * as React from "react"
import {
  Disc3,
  Music2,
  Pause,
  Play,
  RotateCcw,
  Plus,
  Minus,
  Search,
  Sparkles,
  Volume2,
  X,
} from "lucide-react"
import VinylHalftonePreloader, { type VinylPreset } from "@/components/ui/vinyl-halftone-preloader"
import { fetchLyrics, searchSongs } from "@/lib/api"

export interface TrackInfo {
  id: string
  title: string
  artist: string
  artwork?: string
  image?: string
  duration?: string
}

interface LyricLine {
  time: number
  text: string
}

const PRESET_THEMES: Record<
  VinylPreset,
  {
    name: string
    paper: string
    ink: string
    glow: string
    edge: string
    badgeBg: string
    badgeText: string
    highlightBg: string
    highlightText: string
    ringAccent: string
  }
> = {
  rhythm: {
    name: "Rhythm",
    paper: "#f2687c",
    ink: "#1d070b",
    glow: "#fff6c4",
    edge: "#d63250",
    badgeBg: "#1d070b",
    badgeText: "#fff6c4",
    highlightBg: "#f2687c",
    highlightText: "#1d070b",
    ringAccent: "#d63250",
  },
  cobalt: {
    name: "Cobalt",
    paper: "#5370ff",
    ink: "#05081f",
    glow: "#f2f5ff",
    edge: "#1f2fc4",
    badgeBg: "#05081f",
    badgeText: "#f2f5ff",
    highlightBg: "#5370ff",
    highlightText: "#ffffff",
    ringAccent: "#1f2fc4",
  },
  citrus: {
    name: "Citrus",
    paper: "#ffb21a",
    ink: "#1c0e00",
    glow: "#fffbea",
    edge: "#e2531a",
    badgeBg: "#1c0e00",
    badgeText: "#fffbea",
    highlightBg: "#FFF44F",
    highlightText: "#000000",
    ringAccent: "#e2531a",
  },
  newsprint: {
    name: "Newsprint",
    paper: "#ebe5d8",
    ink: "#151311",
    glow: "#ffffff",
    edge: "#e3402a",
    badgeBg: "#151311",
    badgeText: "#ebe5d8",
    highlightBg: "#151311",
    highlightText: "#ffffff",
    ringAccent: "#e3402a",
  },
}

const SAMPLE_TRACKS: TrackInfo[] = [
  { id: "xTvyyoF_LZY", title: "Shape of You", artist: "Ed Sheeran", artwork: "https://i.ytimg.com/vi/xTvyyoF_LZY/hqdefault.jpg" },
  { id: "ORrFJ63nlcA", title: "Perfect", artist: "Ed Sheeran", artwork: "https://i.ytimg.com/vi/ORrFJ63nlcA/hqdefault.jpg" },
  { id: "kOn-HdEg6AQ", title: "Beat It", artist: "Michael Jackson", artwork: "https://i.ytimg.com/vi/kOn-HdEg6AQ/hqdefault.jpg" },
  { id: "1f5dO89GtuE", title: "Runaway", artist: "AURORA", artwork: "https://i.ytimg.com/vi/1f5dO89GtuE/hqdefault.jpg" },
]

function pickPresetForTrack(seed: string): VinylPreset {
  const presets: VinylPreset[] = ["rhythm", "cobalt", "citrus", "newsprint"]
  let hash = 0
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0
  }
  return presets[Math.abs(hash) % presets.length]
}

function parseLRC(lrc: string): LyricLine[] {
  const lines = lrc.split("\n")
  const out: LyricLine[] = []
  const regex = /\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]/g
  for (const raw of lines) {
    const matches = [...raw.matchAll(regex)]
    if (!matches.length) continue
    const text = raw.replace(regex, "").trim()
    for (const m of matches) {
      const min = parseInt(m[1], 10)
      const sec = parseInt(m[2], 10)
      const ms = m[3] ? parseInt(m[3].padEnd(3, "0"), 10) : 0
      out.push({ time: min * 60 + sec + ms / 1000, text: text || "♪" })
    }
  }
  return out.sort((a, b) => a.time - b.time)
}

function formatTimestamp(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return "0:00"
  const m = Math.floor(sec / 60)
  const s = Math.floor(sec % 60)
  return `${m}:${s < 10 ? "0" : ""}${s}`
}

function readTrackFromContext(): TrackInfo | null {
  if (typeof window === "undefined") return null
  const params = new URLSearchParams(window.location.search)
  const qId = params.get("id")
  if (qId) {
    return {
      id: qId,
      title: params.get("title") || "Unknown Track",
      artist: params.get("artist") || "Unknown Artist",
      artwork: params.get("artwork") || `https://i.ytimg.com/vi/${qId}/hqdefault.jpg`,
    }
  }

  try {
    const raw = localStorage.getItem("premium_music_state")
    if (raw) {
      const parsed = JSON.parse(raw)
      const queue = parsed?.queue || parsed?.currentQueue || []
      const idx = parsed?.index ?? parsed?.currentIndex ?? 0
      if (queue[idx]?.id) return queue[idx]
    }
  } catch {}

  return null
}

function getPersistentAudio(): HTMLAudioElement | null {
  if (typeof document === "undefined") return null
  return (
    (document.getElementById("main-audio") as HTMLAudioElement | null) ||
    (document.querySelector("#persistent-player-shell audio") as HTMLAudioElement | null)
  )
}

export default function VinylLyricsStage() {
  const [track, setTrack] = React.useState<TrackInfo | null>(null)
  const [preset, setPreset] = React.useState<VinylPreset>("citrus")
  const [manualPreset, setManualPreset] = React.useState<VinylPreset | null>(null)
  const [isPlaying, setIsPlaying] = React.useState(false)
  const [currentTime, setCurrentTime] = React.useState(0)
  const [duration, setDuration] = React.useState(0)

  const [loadingLyrics, setLoadingLyrics] = React.useState(false)
  const [lyricsError, setLyricsError] = React.useState<string | null>(null)
  const [syncedLines, setSyncedLines] = React.useState<LyricLine[]>([])
  const [plainLyrics, setPlainLyrics] = React.useState<string>("")
  const [offsetMs, setOffsetMs] = React.useState(0)
  const [activeIdx, setActiveIdx] = React.useState(-1)

  const [searchQuery, setSearchQuery] = React.useState("")
  const [searching, setSearching] = React.useState(false)
  const [searchResults, setSearchResults] = React.useState<TrackInfo[]>([])
  const [showSearchResults, setShowSearchResults] = React.useState(false)

  // Key to replay the halftone preloader sleeve animation when track changes
  const [gateKey, setGateKey] = React.useState(0)
  const [gateDone, setGateDone] = React.useState(false)

  const activeLineRef = React.useRef<HTMLButtonElement | null>(null)
  const lyricsViewportRef = React.useRef<HTMLDivElement | null>(null)
  const requestSeqRef = React.useRef(0)

  const activePreset = manualPreset ?? preset
  const theme = PRESET_THEMES[activePreset]

  // Load lyrics whenever track changes
  const loadLyrics = React.useCallback(async (t: TrackInfo) => {
    const seq = ++requestSeqRef.current
    setLoadingLyrics(true)
    setLyricsError(null)
    setSyncedLines([])
    setPlainLyrics("")
    setActiveIdx(-1)

    try {
      const data = await fetchLyrics(t.id, t.title || "", t.artist || "", t.duration || "")
      if (seq !== requestSeqRef.current) return

      const raw = data?.lyrics || ""
      if (!raw || raw === "No lyrics found.") {
        setLyricsError("No lyrics found for this track yet.")
        setLoadingLyrics(false)
        return
      }

      const isSynced = Boolean(data?.synced) || /\[\d{1,2}:\d{2}/.test(raw)
      if (isSynced) {
        const parsed = parseLRC(raw)
        if (parsed.length > 0) {
          setSyncedLines(parsed)
          setLoadingLyrics(false)
          return
        }
      }

      setPlainLyrics(raw)
      setLoadingLyrics(false)
    } catch {
      if (seq !== requestSeqRef.current) return
      setLyricsError("Unable to fetch lyrics right now.")
      setLoadingLyrics(false)
    }
  }, [])

  const activateTrack = React.useCallback(
    (t: TrackInfo, replayGate = false) => {
      setTrack(t)
      setPreset(pickPresetForTrack(`${t.id}-${t.title}`))
      if (replayGate) {
        setGateDone(false)
        setGateKey((k) => k + 1)
      }
      loadLyrics(t)
    },
    [loadLyrics],
  )

  // Initial context load + listen for global play-track & state changes
  React.useEffect(() => {
    const initial = readTrackFromContext()
    if (initial) {
      activateTrack(initial, true)
    }

    const onPlayTrack = (e: Event) => {
      const detail = (e as CustomEvent<TrackInfo>).detail
      if (detail?.id) {
        activateTrack(detail, false)
      }
    }

    const onPageLoad = () => {
      const ctx = readTrackFromContext()
      if (ctx?.id && ctx.id !== track?.id) {
        activateTrack(ctx, false)
      }
    }

    window.addEventListener("play-track", onPlayTrack)
    document.addEventListener("astro:page-load", onPageLoad)
    return () => {
      window.removeEventListener("play-track", onPlayTrack)
      document.removeEventListener("astro:page-load", onPageLoad)
    }
  }, [activateTrack, track?.id])

  // Real-time sync loop with the persistent <audio> element
  React.useEffect(() => {
    let raf = 0
    let lastTick = 0

    const syncFromAudio = (now: number) => {
      const audio = getPersistentAudio()
      if (audio) {
        const playingNow = !audio.paused && !audio.ended
        setIsPlaying((prev) => (prev !== playingNow ? playingNow : prev))
        if (now - lastTick > 100) {
          lastTick = now
          const t = audio.currentTime || 0
          const d = Number.isFinite(audio.duration) ? audio.duration : 0
          setCurrentTime(t)
          setDuration(d)

          if (syncedLines.length > 0) {
            const shifted = t + offsetMs / 1000
            let idx = -1
            for (let i = 0; i < syncedLines.length; i++) {
              if (shifted >= syncedLines[i].time) idx = i
              else break
            }
            setActiveIdx((prev) => (prev !== idx ? idx : prev))
          }
        }
      }
      raf = requestAnimationFrame(syncFromAudio)
    }

    raf = requestAnimationFrame(syncFromAudio)
    return () => cancelAnimationFrame(raf)
  }, [syncedLines, offsetMs])

  // Auto-scroll active lyric line smoothly inside the lyrics container (without hijacking page scroll)
  React.useEffect(() => {
    const el = activeLineRef.current
    const container = lyricsViewportRef.current
    if (!el || !container) return
    const targetTop = el.offsetTop - container.clientHeight / 2 + el.clientHeight / 2
    container.scrollTo({ top: Math.max(0, targetTop), behavior: "smooth" })
  }, [activeIdx])

  const handlePlaySampleOrResult = (t: TrackInfo) => {
    // Dispatch to persistent AudioPlayer so playback never reloads the page
    window.dispatchEvent(new CustomEvent("play-track", { detail: t }))
    activateTrack(t, true)
    setShowSearchResults(false)
  }

  const handleTogglePlayPause = () => {
    const miniPlay = document.getElementById("mini-play-btn") as HTMLButtonElement | null
    if (miniPlay) {
      miniPlay.click()
      return
    }
    const audio = getPersistentAudio()
    if (!audio) return
    if (audio.paused) audio.play().catch(() => {})
    else audio.pause()
  }

  const handleSeekToLine = (timeSec: number) => {
    const audio = getPersistentAudio()
    if (!audio || !Number.isFinite(timeSec)) return
    audio.currentTime = Math.max(0, timeSec - offsetMs / 1000)
    if (audio.paused) {
      audio.play().catch(() => {})
    }
  }

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault()
    const q = searchQuery.trim()
    if (!q) return
    setSearching(true)
    setShowSearchResults(true)
    try {
      const results = await searchSongs(q)
      setSearchResults(Array.isArray(results) ? results.slice(0, 8) : [])
    } catch {
      setSearchResults([])
    } finally {
      setSearching(false)
    }
  }

  const artworkUrl =
    track?.artwork ||
    track?.image ||
    (track?.id ? `https://i.ytimg.com/vi/${track.id}/hqdefault.jpg` : "/favicon.svg")

  return (
    <div className="px-4 py-5 sm:px-8 sm:py-6 max-w-[1380px] mx-auto space-y-5">
      {/* Header Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-white/10 pb-4">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className="w-10 h-10 rounded-full flex items-center justify-center shrink-0 border border-white/15 transition-colors"
            style={{ background: theme.paper, color: theme.ink }}
          >
            <Disc3 className={`w-5 h-5 ${isPlaying ? "animate-spin" : ""}`} style={{ animationDuration: "4s" }} />
          </div>
          <div className="min-w-0">
            <p className="font-mono-tabular text-[10px] font-bold uppercase tracking-[0.2em] text-[#b3b3b3]">
              Vinyl Cassette Sleeve & Time-Synced Lyrics
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-extrabold uppercase tracking-tight text-white leading-none truncate">
              {track ? track.title : "Lyrics Stage"}
            </h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Theme Preset Switcher */}
          <div className="flex items-center gap-1 bg-[#181818] border border-white/10 rounded-full p-1">
            {(Object.keys(PRESET_THEMES) as VinylPreset[]).map((key) => {
              const p = PRESET_THEMES[key]
              const active = activePreset === key
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setManualPreset(key)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold uppercase tracking-wider cursor-pointer transition-all flex items-center gap-1.5 ${
                    active ? "bg-[#1ed760] text-black shadow-xs" : "text-[#b3b3b3] hover:text-white"
                  }`}
                  title={`Switch cassette color theme to ${p.name}`}
                >
                  <span
                    className="w-2.5 h-2.5 rounded-full border border-black/25"
                    style={{ background: p.paper }}
                  />
                  <span className="hidden sm:inline">{p.name}</span>
                </button>
              )
            })}
          </div>

          {/* Search Form */}
          <form onSubmit={handleSearch} className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-[#b3b3b3] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search song for lyrics..."
              className="disco-search-pill w-full py-2 pl-10 pr-16 text-xs sm:text-sm font-medium focus:outline-none text-white placeholder:text-[#b3b3b3]"
            />
            <button
              type="submit"
              className="disco-pill absolute right-1.5 top-1/2 -translate-y-1/2 px-3 py-1 bg-[#1ed760] text-black hover:brightness-110 text-[10px] font-extrabold uppercase tracking-wider cursor-pointer"
            >
              Go
            </button>
          </form>
        </div>
      </div>

      {/* Inline Search Results Drawer */}
      {showSearchResults && (
        <section className="bg-[#181818] border border-white/10 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-extrabold uppercase tracking-tight text-white">
              {searching ? "Searching tracks..." : "Pick a track for cassette & lyrics"}
            </h2>
            <button
              type="button"
              onClick={() => setShowSearchResults(false)}
              className="w-7 h-7 rounded-full bg-white/10 hover:bg-[#1ed760] hover:text-black text-white flex items-center justify-center cursor-pointer transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          {searching ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-14 rounded-lg bg-white/10 animate-pulse" />
              ))}
            </div>
          ) : searchResults.length === 0 ? (
            <p className="text-xs text-[#b3b3b3]">No matching tracks found. Try another title or artist.</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {searchResults.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handlePlaySampleOrResult(item)}
                  className="text-left bg-[#252525] hover:bg-[#272727] border border-white/10 rounded-lg p-2.5 flex items-center gap-3 cursor-pointer transition-colors group"
                >
                  <img
                    src={item.artwork || item.image || `https://i.ytimg.com/vi/${item.id}/hqdefault.jpg`}
                    alt={item.title}
                    className="w-10 h-10 rounded-md object-cover shrink-0 border border-white/10"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-white truncate">{item.title}</p>
                    <p className="text-[11px] text-[#b3b3b3] truncate">{item.artist}</p>
                  </div>
                  <Play className="w-3.5 h-3.5 text-[#1ed760] shrink-0" />
                </button>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Main Split Stage: Left = Vinyl/Cassette Theme Sleeve, Right = Vacant Space Synced Lyrics */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* LEFT COLUMN: Cassette / Vinyl Sleeve with Song Name & Color Theme */}
        <div className="lg:col-span-5 flex flex-col gap-3">
          <div
            className="relative rounded-2xl overflow-hidden border border-black/15 shadow-sm"
            style={{ background: theme.ink, minHeight: "430px" }}
          >
            <VinylHalftonePreloader
              key={`${gateKey}-${activePreset}`}
              preset={activePreset}
              enter="auto"
              durationMs={1500}
              height="430px"
              title={track ? track.title.slice(0, 26) : "DISCO Audio"}
              subtitle={track ? track.artist.slice(0, 28) : "Select any song"}
              loadingWord={loadingLyrics ? "Syncing" : "Pressing"}
              readyWord={isPlaying ? "Playing" : "Ready"}
              credits={[
                track ? `Theme · ${theme.name}` : "Side A · Stereo",
                duration > 0 ? `${formatTimestamp(currentTime)} / ${formatTimestamp(duration)}` : "33⅓ RPM · Hi-Res",
              ]}
              stages={["Cue", "Groove", "Lyrics", "Listen"]}
              hint="Drag the record to scratch"
              onComplete={() => setGateDone(true)}
            >
              {/* Revealed Interactive Cassette + Vinyl Sleeve */}
              <div
                className="absolute inset-0 flex flex-col justify-between p-5 sm:p-6 transition-colors duration-300"
                style={{
                  background: `radial-gradient(circle at 18% 22%, ${theme.paper} 0%, ${theme.edge} 52%, ${theme.ink} 100%)`,
                  color: theme.glow,
                }}
              >
                {/* Top cassette label strip */}
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="px-3 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-[0.2em]"
                    style={{ background: theme.ink, color: theme.paper }}
                  >
                    Side A · {theme.name}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setGateDone(false)
                      setGateKey((k) => k + 1)
                    }}
                    className="px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wider cursor-pointer border border-white/25 hover:bg-black/40 transition-colors"
                    title="Replay halftone vinyl sleeve"
                  >
                    <Sparkles className="w-3 h-3 inline mr-1" />
                    Vinyl FX
                  </button>
                </div>

                {/* Center Spinning Vinyl + Cassette Label */}
                <div className="flex flex-col items-center text-center my-auto py-3 gap-4">
                  <div className="relative w-44 h-44 sm:w-48 sm:h-48">
                    <div
                      className={`w-full h-full rounded-full p-2.5 shadow-2xl border-4 flex items-center justify-center ${
                        isPlaying ? "animate-spin" : ""
                      }`}
                      style={{
                        animationDuration: "6s",
                        background: `repeating-radial-gradient(circle, ${theme.ink} 0px, ${theme.ink} 4px, #2b2b2b 5px, ${theme.ink} 6px)`,
                        borderColor: theme.paper,
                      }}
                    >
                      <div
                        className="w-24 h-24 rounded-full overflow-hidden border-4 relative flex items-center justify-center shadow-inner"
                        style={{ borderColor: theme.paper, background: theme.paper }}
                      >
                        {track ? (
                          <img
                            src={artworkUrl}
                            alt={track.title}
                            className="w-full h-full object-cover opacity-90"
                          />
                        ) : (
                          <Music2 className="w-8 h-8" style={{ color: theme.ink }} />
                        )}
                        <div
                          className="absolute w-5 h-5 rounded-full border-2"
                          style={{ background: theme.ink, borderColor: theme.glow }}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Cassette Title Plate */}
                  <div
                    className="w-full rounded-xl px-4 py-3 border border-black/25 shadow-md text-left"
                    style={{ background: theme.paper, color: theme.ink }}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-[10px] font-extrabold uppercase tracking-[0.2em] opacity-70">
                          Now Spinning
                        </p>
                        <h2 className="font-display text-xl sm:text-2xl font-extrabold uppercase tracking-tight truncate leading-tight">
                          {track ? track.title : "Select a Song"}
                        </h2>
                        <p className="text-xs font-bold opacity-80 truncate">
                          {track ? track.artist : "Pick any track to spin its vinyl sleeve"}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={handleTogglePlayPause}
                        disabled={!track}
                        className="w-11 h-11 rounded-full flex items-center justify-center shrink-0 cursor-pointer transition-transform active:scale-95 disabled:opacity-40"
                        style={{ background: theme.ink, color: theme.glow }}
                        title={isPlaying ? "Pause" : "Play"}
                      >
                        {isPlaying ? (
                          <Pause className="w-5 h-5 fill-current" />
                        ) : (
                          <Play className="w-5 h-5 fill-current translate-x-[1px]" />
                        )}
                      </button>
                    </div>
                  </div>
                </div>

                {/* Bottom progress + cassette spool indicator */}
                <div className="flex items-center justify-between text-[11px] font-mono-tabular font-bold opacity-90">
                  <span className="flex items-center gap-1.5">
                    <Volume2 className="w-3.5 h-3.5" />
                    {isPlaying ? "Background Audio Active" : "Paused"}
                  </span>
                  <span>
                    {formatTimestamp(currentTime)} / {formatTimestamp(duration)}
                  </span>
                </div>
              </div>
            </VinylHalftonePreloader>
          </div>

          {!gateDone && (
            <p className="text-[11px] font-semibold text-[#b3b3b3] text-center">
              Halftone vinyl sleeve active — music keeps playing continuously in the background.
            </p>
          )}
        </div>

        {/* RIGHT COLUMN: Time-Synced Highlighted Lyrics in the Vacant Space */}
        <div className="lg:col-span-7 bg-[#181818] border border-white/10 rounded-2xl p-5 sm:p-7 flex flex-col shadow-[0_8px_24px_rgba(0,0,0,0.4)] min-h-[430px] max-h-[640px]">
          {/* Lyrics Panel Top Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/10 shrink-0">
            <div className="flex items-center gap-2.5">
              <span
                className="px-3 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-widest"
                style={{ background: theme.badgeBg, color: theme.badgeText }}
              >
                {syncedLines.length > 0
                  ? "Time-Synced"
                  : plainLyrics
                    ? "Lyrics"
                    : loadingLyrics
                      ? "Loading..."
                      : "Standby"}
              </span>
              {syncedLines.length > 0 && (
                <span className="font-mono-tabular text-xs font-bold text-[#b3b3b3]">
                  {formatTimestamp(currentTime)} · Tap any line to jump
                </span>
              )}
            </div>

            {syncedLines.length > 0 && (
              <div className="flex items-center gap-1.5 bg-[#252525] border border-white/10 rounded-full px-2.5 py-1">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#b3b3b3] mr-1">
                  Sync
                </span>
                <button
                  type="button"
                  onClick={() => setOffsetMs((v) => v - 500)}
                  className="w-6 h-6 rounded-full bg-[#1f1f1f] hover:bg-[#1ed760] hover:text-black flex items-center justify-center text-white cursor-pointer transition-colors"
                  title="Shift lyrics earlier (-0.5s)"
                >
                  <Minus className="w-3 h-3" />
                </button>
                <span className="font-mono-tabular text-xs font-extrabold text-white min-w-[2.75rem] text-center">
                  {(offsetMs / 1000).toFixed(1)}s
                </span>
                <button
                  type="button"
                  onClick={() => setOffsetMs((v) => v + 500)}
                  className="w-6 h-6 rounded-full bg-[#1f1f1f] hover:bg-[#1ed760] hover:text-black flex items-center justify-center text-white cursor-pointer transition-colors"
                  title="Shift lyrics later (+0.5s)"
                >
                  <Plus className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() => setOffsetMs(0)}
                  className="w-6 h-6 rounded-full bg-[#1f1f1f] hover:bg-[#1ed760] hover:text-black flex items-center justify-center text-white cursor-pointer transition-colors"
                  title="Reset sync offset"
                >
                  <RotateCcw className="w-3 h-3" />
                </button>
              </div>
            )}
          </div>

          {/* Scrollable Lyrics Viewport */}
          <div
            ref={lyricsViewportRef}
            className="flex-1 overflow-y-auto py-5 pr-1 space-y-2.5 scroll-smooth"
          >
            {!track ? (
              <div className="py-6 space-y-5 text-center">
                <div className="space-y-1">
                  <h3 className="font-display text-2xl font-extrabold uppercase tracking-tight text-white">
                    Pick a Song to Start
                  </h3>
                  <p className="text-sm text-[#b3b3b3] max-w-md mx-auto">
                    Choose a track below or play from Home/Explore — your music keeps playing across every click.
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-left">
                  {SAMPLE_TRACKS.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => handlePlaySampleOrResult(t)}
                      className="disco-card p-3 flex items-center justify-between gap-3 cursor-pointer text-left transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <img
                          src={t.artwork}
                          alt={t.title}
                          className="w-11 h-11 rounded-lg object-cover border border-white/10 shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="font-bold text-sm text-white truncate">{t.title}</p>
                          <p className="text-xs text-[#b3b3b3] truncate">{t.artist}</p>
                        </div>
                      </div>
                      <div className="disco-play-circle w-8 h-8 flex items-center justify-center shrink-0">
                        <Play className="w-3.5 h-3.5 fill-current translate-x-[1px]" />
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            ) : loadingLyrics ? (
              <div className="flex flex-col items-center justify-center py-20 gap-3">
                <div
                  className="w-7 h-7 rounded-full border-3 border-t-transparent animate-spin"
                  style={{ borderColor: theme.paper, borderTopColor: "transparent" }}
                />
                <p className="text-xs font-extrabold uppercase tracking-widest text-[#b3b3b3]">
                  Loading synced lyrics...
                </p>
              </div>
            ) : lyricsError ? (
              <div className="text-center py-16 space-y-2">
                <p className="font-display text-2xl font-extrabold uppercase text-white">
                  Lyrics Unavailable
                </p>
                <p className="text-sm text-[#b3b3b3]">{lyricsError}</p>
              </div>
            ) : syncedLines.length > 0 ? (
              <div className="space-y-2">
                {syncedLines.map((line, idx) => {
                  const isActive = idx === activeIdx
                  const isPast = activeIdx !== -1 && idx < activeIdx
                  return (
                    <button
                      key={`${line.time}-${idx}`}
                      ref={isActive ? activeLineRef : undefined}
                      type="button"
                      onClick={() => handleSeekToLine(line.time)}
                      className={`w-full text-left px-4 py-2.5 rounded-xl transition-all duration-200 flex items-baseline gap-3 cursor-pointer ${
                        isActive
                          ? "font-extrabold text-lg sm:text-2xl shadow-xs scale-[1.01] border border-white/20"
                          : isPast
                            ? "text-white/35 hover:text-white/80 text-base sm:text-lg font-semibold"
                            : "text-[#b3b3b3] hover:text-white text-base sm:text-lg font-semibold"
                      }`}
                      style={
                        isActive
                          ? { background: theme.highlightBg, color: theme.highlightText }
                          : undefined
                      }
                    >
                      <span className="font-mono-tabular text-[11px] font-bold opacity-60 shrink-0 w-10">
                        {formatTimestamp(line.time)}
                      </span>
                      <span className="leading-snug">{line.text}</span>
                    </button>
                  )
                })}
              </div>
            ) : (
              <div className="text-base sm:text-lg font-medium leading-loose text-[#cbcbcb] whitespace-pre-line px-2 py-2">
                {plainLyrics}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
