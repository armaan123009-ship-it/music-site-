# Velt — Unified 3D Studio Stage, Real Audio & Deep Playback Upgrade

This upgrade elevates **Velt** from a polished streaming interface into an all-day personal music studio by unifying the overlapping **3D Stage** and **Music Card** into one seamless full-screen experience (**Focus**, **Crate**, and **Karaoke** modes), adding **real audio file upload** with decoded **live waveform scrubbing** routed through the 5-band EQ and spatial reverb engine, upgrading the 3D card with **beat-reactivity, an articulated tonearm, and a 180° flippable back sleeve**, and saving **editable synced lyrics, timestamp pins, and timestamped personal song notes** to Firestore.

## User Review & Critical Decisions

> [!IMPORTANT]
> **Confirmed Upgrade Direction**
> - **Real Audio Playback**: Upload or drag-and-drop real local audio files (`.mp3`, `.wav`, `.m4a`, `.ogg`, `.flac`) decoded directly into a real interactive waveform scrubber and processed live through Velt's existing 5-band EQ, spatial room reverb, and stereo panner.
> - **Audio-Reactive 3D Vinyl Card**: Live bass-driven glow and subtle Z-pulse, an articulated metallic **tonearm** that physically swings onto the spinning record when playing and parks when paused, and a **180° flip side** revealing back-cover liner notes and clickable tracklist.
> - **Unified Stage Architecture**: Merge the separate 3D Stage page and floating Music Card into **one flagship floating stage** with a crisp **Focus / Crate / Karaoke** switcher—eliminating overlap and giving every mode a distinct, unmistakable purpose.
> - **All-Day Studio Features**: Beat-synced glow & waveform bar beneath lyrics, full-screen distraction-free **Karaoke mode**, global **keyboard shortcuts** (`Space`, `←/→`, `Shift+←/→`, `L`, `M`, `F`, `K`, `Esc`), **editable synced lyrics & live timestamp pins** saved to Firestore, and **timestamped song notes & mood markers** plotted directly on the waveform and saved to Firestore.

> [!NOTE]
> **Firestore Rules Update During Build**
> Because custom lyrics/timestamp pins and timestamped song notes persist to your Google account across sessions, the build will add two strictly owner-scoped subcollections (`trackCustomizations` and `trackNotes`) to the schema blueprint, re-verify them with the Firebase security rules linter, and redeploy the rules automatically.

---

## 1. Overview & Core Concept

- **What It Delivers**: A cohesive dark-studio listening instrument where both bundled demo tracks and your own uploaded audio files share the exact same pro-grade playback pipeline: real-time EQ and room acoustics, waveform scrubbing with personal mood pins, beat-reactive 3D vinyl hardware, editable synchronized lyrics, and full-screen karaoke immersion.
- **Zero Overlap, Clear Mental Model**:
  - **Focus Mode**: Intimate split view pairing the audio-reactive 3D vinyl card (with tonearm and flip side) with synced lyrics, queue, artist profile, timestamped notes, and liner-note details.
  - **Crate Mode**: Full-viewport Three.js floating 3D album carousel for visual crate-digging across dark studio space, housed in the exact same floating stage with a collapsible bottom dock.
  - **Karaoke Mode**: Strips away all chrome, panels, and borders so oversized, beat-reactive synced lyrics float over a breathing album-art aura with minimal auto-fading controls.

---

## 2. User Experience & Visual Design

### Key User Flows

1. **Upload Real Audio & Scrub True Waveforms**: Drag and drop an audio file onto the app (or click **Import Audio** in Library or the player bar). Velt decodes the real waveform peaks, adds the track straight into your session queue and **Imported Tracks** library view, routes the live audio element through your active 5-band EQ and spatial room reverb, and lets you click/drag anywhere along the waveform to seek accurately.
2. **Switch Between Focus, Crate & Karaoke**:
   - Clicking the bottom player thumbnail, song title, or expand button opens the unified floating stage in **Focus** mode.
   - Clicking **Stage** in the sidebar opens the exact same stage in **Crate** mode (the Three.js 3D vinyl carousel).
   - Inside the header, a single clean segmented control flips effortlessly between **Focus**, **Crate**, and **Karaoke** (or press `K` for Karaoke) without restarting playback or interrupting audio.
3. **Interact with the Audio-Reactive 3D Vinyl Card**:
   - Real-time low-frequency energy from the `AnalyserNode` breathes subtly into the sleeve rim glow, vinyl sheen, and card elevation.
   - Playing smoothly rotates the grooved vinyl record outward while swinging a multi-part brushed **tonearm** (counterweight, pivot housing, tubular arm wand, angled headshell) down onto the outer groove; pausing lifts and parks it back on its rest.
   - Clicking **Flip Sleeve** (or pressing `F`) smoothly rotates the entire 3D card `180°` to reveal the embossed back cover showing the full album tracklist (click any song to play immediately), mastering credits, catalog stamp, and side A/B label.
4. **Edit Lyrics & Pin Timestamps Live**:
   - In the **Lyrics** tab, click **Edit** to tweak any lyric line, add/remove lines, or press **Pin Now** beside any line while the song plays to stamp the exact current playback second.
   - Click **Save to Cloud** to persist your custom synced lyrics to Firestore for that track, or **Reset Default** to restore the original studio lyrics anytime.
5. **Drop Timestamped Notes & Mood Markers**:
   - In the **Notes** tab, type a quick listening thought or production cue, choose a clean mood marker (`Chill`, `Energy`, `Focus`, `Inspo`, `Favorite`), and press **Pin at M:SS**.
   - Saved notes appear both in the scrollable chronological list and as tiny subtle interactive tick markers directly along the live **waveform scrubber**—hover to preview, click to seek straight to that exact second.
6. **Live Beat-Synced Glow & Keyboard Flow**:
   - A compact **live waveform scrubber** sits beneath the lyrics pane (and bottom transport of Focus/Karaoke), combining real peak amplitude bars with subtle active playhead glow and pinned note markers.
   - Global shortcuts (`Space` play/pause, `ArrowLeft/Right` seek ±5s, `Shift+ArrowLeft/Right` prev/next track, `L` like, `M` mute, `F` flip 3D sleeve, `K` toggle Karaoke, `Esc` exit Karaoke or minimize stage) stay automatically disabled while typing in any input or textarea.

### Visual Identity & Discipline

- Preserves Velt's dark-cocoon hardware aesthetic (`#121212` / `#181818` / `#1f1f1f`), dynamic album-art ambient glow breathing smoothly with live bass energy, `#1ed760` reserved for active functional playback controls, heavy dark shadows, `Plus Jakarta Sans` + `DM Sans` + `JetBrains Mono tabular-nums`, and zero static pill-badge clutter or decorative pulsing dots.
- No CSS `backdrop-filter` layered over the Three.js WebGL canvas in **Crate** mode so frame pacing stays fast on both GPU and software WebGL.

---

## 3. Key Product Decisions & Trade-Offs

- **Single Unified Audio DSP Pipeline for Both Real & Synth Tracks**
  - *Chosen Approach*: Extend the existing `VeltAudioEngine` so both the procedural synth scheduler and a real `HTMLAudioElement` (`MediaElementAudioSourceNode`) feed directly into the exact same `sourceBus` → 5-band `BiquadFilterNode` EQ → `ConvolverNode` room reverb → `StereoPannerNode` → `AnalyserNode` → master gain chain.
  - *Why*: Users hear genuine EQ/reverb shaping on their own uploaded MP3/WAV files, real seeking works instantaneously to millisecond precision, and all FFT visualizations/beat-glow react identically regardless of audio source.
- **Session-Scoped Real Audio Blobs + Cloud Metadata Safety**
  - *Chosen Approach*: Real uploaded audio files decode locally in-browser via `ObjectURL` + `decodeAudioData` (zero server upload cost, zero Firestore 1 MB document limit violations, instant offline-speed scrubbing), while custom lyrics, timestamp pins, and timestamped notes persist reliably in Firestore.
  - *Why*: Instantaneous, private, zero-latency real audio playback with clean, lightweight cloud documents.
- **True Back-Face 3D Card Architecture**
  - *Chosen Approach*: Use a double-sided `preserve-3d` card shell with `backface-visibility: hidden` faces so front cover art, sliding grooved vinyl + articulated tonearm, and embossed back-cover tracklist/credits occupy exact opposite Z-planes during the `180°` flip transition.
  - *Why*: Instantaneous load, razor-sharp typography on the back cover tracklist, zero WebGL context contention with Crate mode, and tactile physicality.
- **Unified Floating Stage Overlay (`Focus` | `Crate` | `Karaoke`)**
  - *Chosen Approach*: Promote the existing floating sheet into the single destination for active listening and 3D crate browsing (`stageMode: 'focus' | 'crate' | 'karaoke'`), removing the split mental model between sidebar `3D Stage` and footer `Music Card`.
  - *Why*: Every listening trigger opens one cohesive instrument instead of two competing views.

---

## 4. Technical Architecture & Data Strategy

### Unified Stage & Audio Engine Diagram

```text
┌───────────────────────────────────────────────────────────────────────────┐
│                         Unified Audio Engine (DSP)                        │
│  [Uploaded Audio File]──┐                                                 │
│  (ObjectURL + Peaks)    ├──► sourceBus ──► 5-Band EQ ──► Room Convolver   │
│  [Procedural Synth]─────┘        │                          │             │
│                                  ▼                          ▼             │
│                          Stereo Panner ──► Analyser (FFT) ──► Master Out  │
└────────────────────────────────────┬──────────────────────────────────────┘
                                     │ Real-time Energy & Waveform Peaks
                                     ▼
┌───────────────────────────────────────────────────────────────────────────┐
│                Floating Unified Stage (Focus / Crate / Karaoke)           │
│  Header: [Minimize]   [ Focus | Crate | Karaoke ]   [Import] [Copy] [Esc] │
│  ┌─────────────────────────────────────────────────────────────────────┐  │
│  │ Focus Mode:                                                         │  │
│  │  Left: Audio-Reactive 3D Vinyl Card (Tonearm + 180° Flip Back)      │  │
│  │        + Transport + Next-Song Preview                              │  │
│  │  Right: Tabs [ Lyrics (Edit & Pin) | Queue | Artist | Notes | Info ]│  │
│  │         + Beat-Synced Live Waveform Scrubber (w/ Note Pin Markers)  │  │
│  ├─────────────────────────────────────────────────────────────────────┤  │
│  │ Crate Mode:                                                         │  │
│  │  Full-Viewport Three.js Floating 3D Album Carousel + Bottom Dock    │  │
│  ├─────────────────────────────────────────────────────────────────────┤  │
│  │ Karaoke Mode:                                                       │  │
│  │  Distraction-Free Giant Synced Lyrics + Beat Aura + Fade Controls   │  │
│  └─────────────────────────────────────────────────────────────────────┘  │
└───────────────────────────────────────────────────────────────────────────┘
```

### Firestore Schema Additions (Owner-Scoped, Verified & Hardened)

- **`/users/{userId}/trackCustomizations/{trackId}`** (`TrackCustomization`):
  - `ownerId`, `trackId`, bounded `lyrics` array (up to 60 `{ timeSec, text }` objects, strict size check), `updatedAt` server timestamp.
- **`/users/{userId}/trackNotes/{noteId}`** (`TrackNote`):
  - `ownerId`, `trackId`, `timeSec` (number `>= 0`), `text` (`1..240` chars), `mood` enum (`chill`, `energy`, `focus`, `inspo`, `favorite`), `createdAt` server timestamp.

### Interactive Component & State Mapping

- **Audio Import & Drag-Drop**: File input button (Library + Stage header + Player bar) and window drag-drop overlay → decodes duration & 120 normalized waveform peak bars → registers local `Track` in `VeltContext.localTracks` → loads and plays immediately through the shared DSP chain.
- **Waveform Scrubber**: Renders decoded real peaks (or deterministic envelope + live FFT overlay for catalog tracks) on an interactive canvas/SVG strip with hovered timestamp preview, click/drag seeking, and clickable mood marker pins linking directly to matching **Notes**.
- **3D Vinyl Card & Tonearm**: Reads live low-frequency energy from `audioEngine.getEnergyLevel()` inside its `requestAnimationFrame` loop to animate rim glow, micro-elevation, record rotation, and tonearm angle (resting `-32°` → groove `-6°`), plus `isFlipped` toggle (`rotateY(180deg)`).
- **Lyrics Editor**: Local draft array lets users edit text, add/delete lines, click **Pin Now** to stamp `Math.floor(progressSec)`, save atomically to Firestore, or revert to studio defaults.
- **Song Notes**: Chronological list sorted by `timeSec` with instant click-to-seek, mood selector, inline creation pinned at the current playback second, and one-click delete.
- **Global Shortcuts Listener**: Single keyboard handler registered in the app shell (guarded when focus is inside `<input>`, `<textarea>`, `<select>`, or `contentEditable`) managing `Space`, arrows, `L`, `M`, `F`, `K`, and `Escape`.
