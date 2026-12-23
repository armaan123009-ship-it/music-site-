import type { Track } from '../data/catalog';

export type RoomMode = 'booth' | 'lounge' | 'chamber' | 'hall';

export interface EqSettings {
  bands: [number, number, number, number, number]; // dB -12..+12 for 60, 230, 910, 3600, 14000 Hz
  roomMode: RoomMode;
  reverbMix: number; // 0..1
  stereoPan: number; // -1..1
  bypass: boolean;
}

export const EQ_FREQUENCIES = [60, 230, 910, 3600, 14000] as const;

export const EQ_PRESETS: Array<{ id: string; name: string; settings: EqSettings }> = [
  {
    id: 'flat',
    name: 'Flat',
    settings: { bands: [0, 0, 0, 0, 0], roomMode: 'booth', reverbMix: 0.14, stereoPan: 0, bypass: false },
  },
  {
    id: 'studio',
    name: 'Studio Reference',
    settings: { bands: [1.5, -0.5, 0.5, 2, 2.5], roomMode: 'booth', reverbMix: 0.2, stereoPan: 0, bypass: false },
  },
  {
    id: 'bass',
    name: 'Sub Lift',
    settings: { bands: [6, 3.5, -1, 0.5, 1.5], roomMode: 'lounge', reverbMix: 0.28, stereoPan: 0, bypass: false },
  },
  {
    id: 'vinyl',
    name: 'Vinyl Warmth',
    settings: { bands: [3, 2, 1.5, -1, -2.5], roomMode: 'lounge', reverbMix: 0.34, stereoPan: 0, bypass: false },
  },
  {
    id: 'vocal',
    name: 'Air & Detail',
    settings: { bands: [-1.5, -0.5, 2.5, 4, 4.5], roomMode: 'chamber', reverbMix: 0.42, stereoPan: 0, bypass: false },
  },
  {
    id: 'night',
    name: 'Late Night',
    settings: { bands: [2.5, 0.5, -1.5, -1.5, 0.5], roomMode: 'hall', reverbMix: 0.55, stereoPan: 0, bypass: false },
  },
];

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function createImpulseResponse(ctx: AudioContext, mode: RoomMode): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const spec = {
    booth: { duration: 0.45, decay: 4.5, preDelay: 0.008, tone: 0.65 },
    lounge: { duration: 1.15, decay: 2.9, preDelay: 0.016, tone: 0.5 },
    chamber: { duration: 1.9, decay: 2.1, preDelay: 0.024, tone: 0.45 },
    hall: { duration: 3.1, decay: 1.5, preDelay: 0.036, tone: 0.38 },
  }[mode];

  const length = Math.floor(sampleRate * spec.duration);
  const preDelaySamples = Math.floor(sampleRate * spec.preDelay);
  const buffer = ctx.createBuffer(2, length, sampleRate);

  for (let ch = 0; ch < 2; ch++) {
    const channelData = buffer.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < length; i++) {
      if (i < preDelaySamples) {
        channelData[i] = 0;
        continue;
      }
      const n = (i - preDelaySamples) / (length - preDelaySamples);
      const env = Math.pow(1 - n, spec.decay);
      const white = Math.random() * 2 - 1;
      lp = lp + spec.tone * (white - lp);
      channelData[i] = lp * env * 0.72;
    }
  }
  return buffer;
}

class VeltAudioEngine {
  private ctx: AudioContext | null = null;
  private sourceBus: GainNode | null = null;
  private mediaEl: HTMLAudioElement | null = null;
  private streamEl: HTMLAudioElement | null = null;
  private nextStreamEl: HTMLAudioElement | null = null;
  private preloadedTrack: Track | null = null;
  private preloadedUrl: string | null = null;
  private preloadTriggeredForId: string | null = null;
  private handoffTriggeredForId: string | null = null;
  private mediaSource: MediaElementAudioSourceNode | null = null;
  private loadedMediaUrl: string | null = null;
  private retriedMediaForId: string | null = null;
  private usingYoutubeFallback = false;
  private ytPlayer: {
    loadVideoById: (id: string, startSeconds?: number) => void;
    playVideo: () => void;
    pauseVideo: () => void;
    stopVideo: () => void;
    seekTo: (sec: number, allowSeekAhead?: boolean) => void;
    setVolume: (vol: number) => void;
    getCurrentTime: () => number;
    getDuration: () => number;
  } | null = null;
  private ytReady = false;
  private ytPendingVideoId: string | null = null;
  private onEndedCb: (() => void) | null = null;
  private onErrorCb: ((msg: string) => void) | null = null;
  private onPreloadSoonCb: (() => void) | null = null;
  private onGaplessAdvanceCb: ((track: Track) => void) | null = null;
  private eqFilters: BiquadFilterNode[] = [];
  private dryGain: GainNode | null = null;
  private wetGain: GainNode | null = null;
  private convolver: ConvolverNode | null = null;
  private panner: StereoPannerNode | null = null;
  private analyser: AnalyserNode | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private activeTrack: Track | null = null;
  private isPlaying = false;
  private stepIndex = 0;
  private schedulerId: number | null = null;
  private volume = 0.72;
  private currentRoom: RoomMode = 'booth';
  private eqSettings: EqSettings = { ...EQ_PRESETS[0].settings };
  private spectrumData = new Uint8Array(64);
  private levelSmooth = 0;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;

      this.ctx = new AudioCtx();
      this.sourceBus = this.ctx.createGain();
      this.sourceBus.gain.value = 0.55;

      // 5-band equalizer chain
      this.eqFilters = EQ_FREQUENCIES.map((freq, idx) => {
        const filter = this.ctx!.createBiquadFilter();
        filter.frequency.value = freq;
        filter.type = idx === 0 ? 'lowshelf' : idx === 4 ? 'highshelf' : 'peaking';
        filter.Q.value = idx === 0 || idx === 4 ? 0.7 : 1.2;
        filter.gain.value = this.eqSettings.bypass ? 0 : this.eqSettings.bands[idx];
        return filter;
      });

      this.dryGain = this.ctx.createGain();
      this.wetGain = this.ctx.createGain();
      this.convolver = this.ctx.createConvolver();
      this.convolver.buffer = createImpulseResponse(this.ctx, this.currentRoom);

      this.panner = this.ctx.createStereoPanner();
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 128;
      this.analyser.smoothingTimeConstant = 0.82;
      this.spectrumData = new Uint8Array(this.analyser.frequencyBinCount);

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.volume;

      // Chain: sourceBus -> eq[0..4] -> (dryGain + convolver->wetGain) -> panner -> analyser -> master -> destination
      let prev: AudioNode = this.sourceBus;
      for (const f of this.eqFilters) {
        prev.connect(f);
        prev = f;
      }
      prev.connect(this.dryGain);
      prev.connect(this.convolver);
      this.convolver.connect(this.wetGain);

      this.dryGain.connect(this.panner);
      this.wetGain.connect(this.panner);
      this.panner.connect(this.analyser);
      this.analyser.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      // Prebuild short noise buffer for soft percussion
      const nb = this.ctx.createBuffer(1, this.ctx.sampleRate * 0.25, this.ctx.sampleRate);
      const nd = nb.getChannelData(0);
      for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
      this.noiseBuffer = nb;

      // Single reusable HTMLAudioElement routed into sourceBus for streamed/local real audio files
      const el = new Audio();
      el.crossOrigin = 'anonymous';
      el.preload = 'auto';
      el.setAttribute('playsinline', 'true');
      el.addEventListener('ended', () => {
        if (this.activeTrack?.audioUrl && this.onEndedCb) {
          this.onEndedCb();
        }
      });
      el.addEventListener('error', () => {
        if (!this.activeTrack?.audioUrl) return;
        const baseUrl = this.activeTrack.audioUrl;
        if (!this.activeTrack.isLocal && this.retriedMediaForId !== this.activeTrack.id) {
          this.retriedMediaForId = this.activeTrack.id;
          const retryUrl = `${baseUrl}${baseUrl.includes('?') ? '&' : '?'}retry=${Date.now()}`;
          this.loadedMediaUrl = retryUrl;
          el.src = retryUrl;
          el.play().catch(() => {});
          return;
        }
        if (this.onErrorCb) {
          this.onErrorCb('Unable to load audio stream right now. Try again or pick another song.');
        }
      });
      this.mediaEl = el;
      this.mediaSource = this.ctx.createMediaElementSource(el);
      this.mediaSource.connect(this.sourceBus);

      // Plain HTMLAudioElement without crossOrigin='anonymous' for remote streams
      // so CORS quirks on proxy/upstream redirects never mute or block playback.
      // Pair with a standby element for gapless 5-second-ahead preload (keeps Brave
      // Android MediaSession notification alive across track boundaries).
      const attachStreamListeners = (audio: HTMLAudioElement) => {
        audio.addEventListener('timeupdate', () => {
          if (audio !== this.streamEl) return;
          if (!this.activeTrack?.audioUrl || this.activeTrack.isLocal || this.usingYoutubeFallback) return;
          const dur = audio.duration;
          const cur = audio.currentTime;
          if (!Number.isFinite(dur) || dur <= 8) return;
          const remaining = dur - cur;

          // 5 seconds before ending: preload next track into standby element
          if (remaining <= 5.0 && remaining > 0.6 && this.preloadTriggeredForId !== this.activeTrack.id) {
            this.preloadTriggeredForId = this.activeTrack.id;
            this.onPreloadSoonCb?.();
          }

          // ~0.45s before ending: seamlessly hand off to preloaded standby element
          // before Brave/Android revokes the MediaSession notification on `ended`.
          if (
            remaining <= 0.45 &&
            this.handoffTriggeredForId !== this.activeTrack.id &&
            this.preloadedTrack?.audioUrl &&
            this.nextStreamEl &&
            this.preloadedUrl === this.preloadedTrack.audioUrl
          ) {
            this.handoffTriggeredForId = this.activeTrack.id;
            this.performGaplessSwap();
          }
        });

        audio.addEventListener('ended', () => {
          if (audio !== this.streamEl) return;
          if (!this.activeTrack?.audioUrl || this.activeTrack.isLocal || this.usingYoutubeFallback) return;
          if (this.handoffTriggeredForId === this.activeTrack.id) return;
          if (this.preloadedTrack?.audioUrl && this.nextStreamEl && this.preloadedUrl === this.preloadedTrack.audioUrl) {
            this.handoffTriggeredForId = this.activeTrack.id;
            this.performGaplessSwap();
            return;
          }
          if (this.onEndedCb) {
            this.onEndedCb();
          }
        });

        audio.addEventListener('error', () => {
          if (audio !== this.streamEl) return;
          if (!this.activeTrack?.audioUrl || this.activeTrack.isLocal) return;
          const baseUrl = this.activeTrack.audioUrl;
          if (this.retriedMediaForId !== this.activeTrack.id) {
            this.retriedMediaForId = this.activeTrack.id;
            const retryUrl = `${baseUrl}${baseUrl.includes('?') ? '&' : '?'}retry=${Date.now()}`;
            this.loadedMediaUrl = retryUrl;
            audio.src = retryUrl;
            audio.play().catch(() => {});
            return;
          }
          // Automatic YouTube IFrame Player fallback when backend proxy fails
          this.startYoutubeFallback(this.activeTrack.id);
        });
      };

      const sEl = new Audio();
      sEl.preload = 'auto';
      sEl.setAttribute('playsinline', 'true');
      sEl.volume = this.volume;
      attachStreamListeners(sEl);
      this.streamEl = sEl;

      const nEl = new Audio();
      nEl.preload = 'auto';
      nEl.setAttribute('playsinline', 'true');
      nEl.volume = this.volume;
      attachStreamListeners(nEl);
      this.nextStreamEl = nEl;

      this.applyEqSettings(this.eqSettings);
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private ensureYoutubePlayer(): void {
    if (typeof window === 'undefined' || this.ytPlayer) return;
    const w = window as unknown as {
      YT?: {
        Player: new (
          elId: string,
          opts: {
            height: string;
            width: string;
            videoId?: string;
            playerVars?: Record<string, number | string>;
            events?: {
              onReady?: () => void;
              onStateChange?: (e: { data: number }) => void;
              onError?: () => void;
            };
          },
        ) => VeltAudioEngine['ytPlayer'];
      };
      onYouTubeIframeAPIReady?: () => void;
    };

    const mountPlayer = () => {
      if (!w.YT?.Player || this.ytPlayer) return;
      let host = document.getElementById('velt-yt-fallback-host');
      if (!host) {
        host = document.createElement('div');
        host.id = 'velt-yt-fallback-host';
        host.style.cssText =
          'position:fixed;bottom:0;right:0;width:1px;height:1px;opacity:0.001;pointer-events:none;z-index:-1;overflow:hidden;';
        document.body.appendChild(host);
      }
      this.ytPlayer = new w.YT.Player('velt-yt-fallback-host', {
        height: '1',
        width: '1',
        playerVars: { autoplay: 1, controls: 0, playsinline: 1, origin: window.location.origin },
        events: {
          onReady: () => {
            this.ytReady = true;
            this.ytPlayer?.setVolume(Math.round(this.volume * 100));
            if (this.ytPendingVideoId && this.usingYoutubeFallback) {
              const id = this.ytPendingVideoId;
              this.ytPendingVideoId = null;
              this.ytPlayer?.loadVideoById(id, 0);
            }
          },
          onStateChange: (e: { data: number }) => {
            if (e.data === 0 && this.usingYoutubeFallback && this.onEndedCb) {
              this.onEndedCb();
            }
          },
          onError: () => {
            if (this.usingYoutubeFallback) {
              this.onErrorCb?.('Unable to play this track. Please try another song.');
            }
          },
        },
      });
    };

    if (w.YT?.Player) {
      mountPlayer();
      return;
    }

    const prevReady = w.onYouTubeIframeAPIReady;
    w.onYouTubeIframeAPIReady = () => {
      prevReady?.();
      mountPlayer();
    };
    if (!document.querySelector('script[src*="youtube.com/iframe_api"]')) {
      const tag = document.createElement('script');
      tag.src = 'https://www.youtube.com/iframe_api';
      tag.async = true;
      document.head.appendChild(tag);
    }
  }

  private startYoutubeFallback(videoId: string, startSec = 0): void {
    this.usingYoutubeFallback = true;
    this.ensureYoutubePlayer();
    if (this.ytReady && this.ytPlayer) {
      try {
        this.ytPlayer.setVolume(Math.round(this.volume * 100));
        this.ytPlayer.loadVideoById(videoId, startSec);
      } catch {
        this.ytPendingVideoId = videoId;
      }
    } else {
      this.ytPendingVideoId = videoId;
    }
  }

  public setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.streamEl) {
      this.streamEl.volume = this.volume;
    }
    if (this.nextStreamEl) {
      this.nextStreamEl.volume = this.volume;
    }
    if (this.ytReady && this.ytPlayer) {
      try {
        this.ytPlayer.setVolume(Math.round(this.volume * 100));
      } catch {}
    }
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.03);
    }
  }

  public applyEqSettings(settings: EqSettings): void {
    this.eqSettings = {
      ...settings,
      bands: [...settings.bands] as [number, number, number, number, number],
    };
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    this.eqFilters.forEach((filter, idx) => {
      const target = settings.bypass ? 0 : settings.bands[idx];
      filter.gain.setTargetAtTime(target, now, 0.04);
    });

    if (this.currentRoom !== settings.roomMode && this.convolver) {
      this.currentRoom = settings.roomMode;
      this.convolver.buffer = createImpulseResponse(this.ctx, settings.roomMode);
    }

    const mix = settings.bypass ? 0.06 : settings.reverbMix;
    if (this.dryGain && this.wetGain) {
      this.dryGain.gain.setTargetAtTime(1 - mix * 0.55, now, 0.05);
      this.wetGain.gain.setTargetAtTime(mix * 0.9, now, 0.05);
    }
    if (this.panner) {
      this.panner.pan.setTargetAtTime(settings.bypass ? 0 : settings.stereoPan, now, 0.04);
    }
  }

  public setOnEnded(cb: (() => void) | null): void {
    this.onEndedCb = cb;
  }

  public setOnError(cb: ((msg: string) => void) | null): void {
    this.onErrorCb = cb;
  }

  public setOnPreloadSoon(cb: (() => void) | null): void {
    this.onPreloadSoonCb = cb;
  }

  public setOnGaplessAdvance(cb: ((track: Track) => void) | null): void {
    this.onGaplessAdvanceCb = cb;
  }

  public preloadNext(track: Track | null): void {
    if (!track?.audioUrl || track.isLocal || !this.nextStreamEl) return;
    if (this.preloadedUrl === track.audioUrl && this.preloadedTrack?.id === track.id) return;
    this.preloadedTrack = track;
    this.preloadedUrl = track.audioUrl;
    try {
      this.nextStreamEl.src = track.audioUrl;
      this.nextStreamEl.volume = this.volume;
      this.nextStreamEl.load();
    } catch {
      // ignore preload error
    }
  }

  private performGaplessSwap(): void {
    const nextTrack = this.preloadedTrack;
    const oldEl = this.streamEl;
    const newEl = this.nextStreamEl;
    if (!nextTrack || !oldEl || !newEl) {
      this.onEndedCb?.();
      return;
    }

    // Swap active and standby elements so playback continues with zero idle gap
    this.streamEl = newEl;
    this.nextStreamEl = oldEl;
    this.activeTrack = nextTrack;
    this.loadedMediaUrl = this.preloadedUrl;
    this.retriedMediaForId = null;
    this.preloadTriggeredForId = null;
    this.handoffTriggeredForId = null;
    this.preloadedTrack = null;
    this.preloadedUrl = null;
    this.isPlaying = true;
    this.usingYoutubeFallback = false;

    try {
      newEl.volume = this.volume;
      newEl.currentTime = 0;
    } catch {
      // ignore
    }

    // Start next element BEFORE pausing old element so Brave keeps MediaSession active
    newEl.play().catch(() => {
      this.startYoutubeFallback(nextTrack.id, 0);
    });
    try {
      oldEl.pause();
    } catch {
      // ignore
    }

    this.onGaplessAdvanceCb?.(nextTrack);
  }

  public isRealAudio(): boolean {
    return Boolean(this.activeTrack?.audioUrl && (this.mediaEl || this.streamEl));
  }

  private activeMediaEl(): HTMLAudioElement | null {
    if (!this.activeTrack?.audioUrl) return null;
    return this.activeTrack.isLocal ? this.mediaEl : this.streamEl;
  }

  public getCurrentTime(): number {
    if (this.usingYoutubeFallback && this.ytReady && this.ytPlayer) {
      try {
        const t = this.ytPlayer.getCurrentTime();
        return Number.isFinite(t) ? t : 0;
      } catch {
        return 0;
      }
    }
    const el = this.activeMediaEl();
    if (el) {
      return Number.isFinite(el.currentTime) ? el.currentTime : 0;
    }
    return 0;
  }

  public getDuration(): number {
    if (this.usingYoutubeFallback && this.ytReady && this.ytPlayer) {
      try {
        const d = this.ytPlayer.getDuration();
        if (Number.isFinite(d) && d > 0) return d;
      } catch {}
    }
    const el = this.activeMediaEl();
    if (el && Number.isFinite(el.duration) && el.duration > 0) {
      return el.duration;
    }
    return this.activeTrack?.durationSec ?? 0;
  }

  public seek(sec: number): void {
    if (this.usingYoutubeFallback && this.ytReady && this.ytPlayer) {
      const target = Math.max(0, Math.min(this.getDuration() || sec, sec));
      try {
        this.ytPlayer.seekTo(target, true);
      } catch {}
      return;
    }
    const el = this.activeMediaEl();
    if (el) {
      const target = Math.max(0, Math.min(this.getDuration() || sec, sec));
      try {
        el.currentTime = target;
      } catch {
        // Ignore seek errors before metadata is ready
      }
    }
  }

  public start(track: Track, startSec?: number): void {
    const switchingTrack = this.activeTrack?.id !== track.id;
    this.activeTrack = track;
    this.isPlaying = true;
    const ctx = this.ensureContext();
    if (!ctx) return;

    this.stopScheduler();

    if (switchingTrack) {
      this.usingYoutubeFallback = false;
      this.retriedMediaForId = null;
      this.preloadTriggeredForId = null;
      this.handoffTriggeredForId = null;
      if (this.ytReady && this.ytPlayer) {
        try {
          this.ytPlayer.stopVideo();
        } catch {}
      }
    }

    if (track.audioUrl) {
      const el = track.isLocal ? this.mediaEl : this.streamEl;
      const otherEl = track.isLocal ? this.streamEl : this.mediaEl;
      if (otherEl && !otherEl.paused) otherEl.pause();

      if (this.usingYoutubeFallback && !switchingTrack && this.ytReady && this.ytPlayer) {
        try {
          this.ytPlayer.playVideo();
        } catch {}
        return;
      }

      if (el) {
        if (this.loadedMediaUrl !== track.audioUrl) {
          el.src = track.audioUrl;
          this.loadedMediaUrl = track.audioUrl;
          el.currentTime = startSec ?? 0;
        } else if (typeof startSec === 'number') {
          try {
            el.currentTime = Math.max(0, startSec);
          } catch {
            // Ignore seek errors before metadata ready
          }
        } else if (switchingTrack) {
          el.currentTime = 0;
        }
        el.play().catch((err) => {
          if (err && err.name === 'NotAllowedError') {
            this.onErrorCb?.('Tap Play to start audio playback.');
          } else if (!track.isLocal && switchingTrack) {
            this.startYoutubeFallback(track.id, startSec ?? 0);
          }
        });
        return;
      }
    }

    if (this.mediaEl && !this.mediaEl.paused) {
      this.mediaEl.pause();
    }
    if (this.streamEl && !this.streamEl.paused) {
      this.streamEl.pause();
    }

    if (switchingTrack) {
      this.stepIndex = 0;
    }
    const stepMs = ((60 / track.bpm) * 1000) / 2; // eighth notes
    this.triggerStep();
    this.schedulerId = window.setInterval(() => {
      if (this.isPlaying && this.activeTrack && !this.activeTrack.audioUrl) {
        this.triggerStep();
      }
    }, stepMs);
  }

  public pause(): void {
    this.isPlaying = false;
    this.stopScheduler();
    if (this.usingYoutubeFallback && this.ytReady && this.ytPlayer) {
      try {
        this.ytPlayer.pauseVideo();
      } catch {}
    }
    if (this.mediaEl && !this.mediaEl.paused) {
      this.mediaEl.pause();
    }
    if (this.streamEl && !this.streamEl.paused) {
      this.streamEl.pause();
    }
  }

  public stop(): void {
    this.isPlaying = false;
    this.stepIndex = 0;
    this.stopScheduler();
    this.usingYoutubeFallback = false;
    if (this.ytReady && this.ytPlayer) {
      try {
        this.ytPlayer.stopVideo();
      } catch {}
    }
    if (this.mediaEl) {
      this.mediaEl.pause();
      try {
        this.mediaEl.currentTime = 0;
      } catch {
        // Ignore reset error
      }
    }
    if (this.streamEl) {
      this.streamEl.pause();
      try {
        this.streamEl.currentTime = 0;
      } catch {
        // Ignore reset error
      }
    }
  }

  private stopScheduler(): void {
    if (this.schedulerId !== null) {
      window.clearInterval(this.schedulerId);
      this.schedulerId = null;
    }
  }

  private triggerStep(): void {
    if (!this.ctx || !this.sourceBus || !this.activeTrack) return;
    const ctx = this.ctx;
    const track = this.activeTrack;
    const now = ctx.currentTime;
    const step = this.stepIndex % 32;
    const bar = Math.floor(step / 8);
    const beatInBar = step % 8;
    const chordRoot = track.rootMidi + track.progression[bar % track.progression.length];
    const isMajor = track.musicalKey.includes('maj');
    const third = isMajor ? 4 : 3;
    const chordIntervals = [0, third, 7, isMajor ? 11 : 10];
    const stepDur = 60 / track.bpm / 2;

    // 1. Warm chord pad on bar downbeat
    if (beatInBar === 0) {
      const padFilter = ctx.createBiquadFilter();
      padFilter.type = 'lowpass';
      padFilter.frequency.setValueAtTime(
        track.synthStyle === 'crimson' ? 1400 : track.synthStyle === 'cobalt' ? 920 : 1150,
        now,
      );
      const padGain = ctx.createGain();
      padGain.gain.setValueAtTime(0.0001, now);
      padGain.gain.exponentialRampToValueAtTime(0.11, now + 0.18);
      padGain.gain.exponentialRampToValueAtTime(0.0001, now + stepDur * 7.8);

      padFilter.connect(padGain);
      padGain.connect(this.sourceBus);

      chordIntervals.forEach((interval, idx) => {
        const osc = ctx.createOscillator();
        osc.type = idx === 0 ? 'sine' : track.waveform;
        osc.frequency.value = midiToFreq(chordRoot + 12 + interval);
        osc.detune.value = (idx - 1.5) * 6;
        osc.connect(padFilter);
        osc.start(now);
        osc.stop(now + stepDur * 8);
      });
    }

    // 2. Sub bass line
    if (beatInBar === 0 || beatInBar === 3 || (track.energy > 0.65 && beatInBar === 6)) {
      const bassOsc = ctx.createOscillator();
      const bassGain = ctx.createGain();
      const bassFilter = ctx.createBiquadFilter();
      bassOsc.type = track.energy > 0.78 ? 'sawtooth' : 'triangle';
      const octaveDrop = beatInBar === 6 ? 12 : 0;
      bassOsc.frequency.value = midiToFreq(chordRoot - 12 + octaveDrop);
      bassFilter.type = 'lowpass';
      bassFilter.frequency.setValueAtTime(360 + track.energy * 260, now);
      bassFilter.frequency.exponentialRampToValueAtTime(110, now + stepDur * 1.4);

      bassGain.gain.setValueAtTime(0.0001, now);
      bassGain.gain.exponentialRampToValueAtTime(0.24, now + 0.02);
      bassGain.gain.exponentialRampToValueAtTime(0.0001, now + stepDur * 1.8);

      bassOsc.connect(bassFilter);
      bassFilter.connect(bassGain);
      bassGain.connect(this.sourceBus);
      bassOsc.start(now);
      bassOsc.stop(now + stepDur * 2);
    }

    // 3. Delicate melodic motif / arpeggio
    const shouldPlayLead =
      track.synthStyle === 'crimson'
        ? beatInBar % 2 === 1 || beatInBar === 4
        : track.synthStyle === 'violet'
          ? beatInBar === 2 || beatInBar === 6
          : beatInBar === 2 || beatInBar === 5 || (beatInBar === 7 && bar % 2 === 1);

    if (shouldPlayLead) {
      const noteIdx = (step + bar) % chordIntervals.length;
      const leadOsc = ctx.createOscillator();
      const leadGain = ctx.createGain();
      const leadFilter = ctx.createBiquadFilter();
      leadOsc.type = track.synthStyle === 'jade' || track.synthStyle === 'silver' ? 'sine' : 'triangle';
      leadOsc.frequency.value = midiToFreq(chordRoot + 24 + chordIntervals[noteIdx]);
      leadFilter.type = 'lowpass';
      leadFilter.frequency.value = 2600;

      leadGain.gain.setValueAtTime(0.0001, now);
      leadGain.gain.exponentialRampToValueAtTime(0.095, now + 0.015);
      leadGain.gain.exponentialRampToValueAtTime(0.0001, now + stepDur * 2.2);

      leadOsc.connect(leadFilter);
      leadFilter.connect(leadGain);
      leadGain.connect(this.sourceBus);
      leadOsc.start(now);
      leadOsc.stop(now + stepDur * 2.4);
    }

    // 4. Soft studio kick on pulse tracks
    if (track.energy > 0.5 && (beatInBar === 0 || beatInBar === 4)) {
      const kickOsc = ctx.createOscillator();
      const kickGain = ctx.createGain();
      kickOsc.type = 'sine';
      kickOsc.frequency.setValueAtTime(118, now);
      kickOsc.frequency.exponentialRampToValueAtTime(38, now + 0.14);
      kickGain.gain.setValueAtTime(0.28 * track.energy, now);
      kickGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
      kickOsc.connect(kickGain);
      kickGain.connect(this.sourceBus);
      kickOsc.start(now);
      kickOsc.stop(now + 0.26);
    }

    // 5. Crisp brushed hat texture
    if (this.noiseBuffer && track.energy > 0.55 && beatInBar % 2 === 1) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 6800;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.025 * track.energy, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);
      src.connect(hp);
      hp.connect(g);
      g.connect(this.sourceBus);
      src.start(now);
      src.stop(now + 0.06);
    }

    this.stepIndex++;
  }

  public getFrequencyData(): Uint8Array {
    if (this.analyser && this.isPlaying) {
      this.analyser.getByteFrequencyData(this.spectrumData);
    } else {
      for (let i = 0; i < this.spectrumData.length; i++) {
        this.spectrumData[i] = Math.max(0, Math.floor(this.spectrumData[i] * 0.88));
      }
    }
    return this.spectrumData;
  }

  public getEnergyLevel(): number {
    const data = this.getFrequencyData();
    let sum = 0;
    const count = Math.min(20, data.length);
    for (let i = 0; i < count; i++) sum += data[i];
    const target = count > 0 ? sum / (count * 255) : 0;
    this.levelSmooth += (target - this.levelSmooth) * 0.22;
    return this.levelSmooth;
  }
}

export const audioEngine = new VeltAudioEngine();

export async function decodeAudioFile(
  file: File,
  bars = 120,
): Promise<{ durationSec: number; peaks: number[] }> {
  const AudioCtx =
    window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;

  const fallback = async (): Promise<{ durationSec: number; peaks: number[] }> => {
    const durationSec = await new Promise<number>((resolve) => {
      const probe = document.createElement('audio');
      const url = URL.createObjectURL(file);
      probe.preload = 'metadata';
      probe.onloadedmetadata = () => {
        const d = Number.isFinite(probe.duration) && probe.duration > 0 ? Math.round(probe.duration) : 180;
        URL.revokeObjectURL(url);
        resolve(d);
      };
      probe.onerror = () => {
        URL.revokeObjectURL(url);
        resolve(180);
      };
      probe.src = url;
    });

    const peaks: number[] = [];
    for (let i = 0; i < bars; i++) {
      const t = i / Math.max(1, bars - 1);
      peaks.push(Math.max(0.14, Math.min(0.92, 0.35 + 0.45 * Math.abs(Math.sin(t * Math.PI * 9 + file.size % 7)))));
    }
    return { durationSec, peaks };
  };

  if (!AudioCtx) return fallback();

  let tempCtx: AudioContext | null = null;
  try {
    const arrayBuffer = await file.arrayBuffer();
    tempCtx = new AudioCtx();
    const audioBuffer = await tempCtx.decodeAudioData(arrayBuffer.slice(0));
    const durationSec = Math.max(1, Math.round(audioBuffer.duration));
    const ch0 = audioBuffer.getChannelData(0);
    const ch1 = audioBuffer.numberOfChannels > 1 ? audioBuffer.getChannelData(1) : null;
    const blockSize = Math.max(1, Math.floor(ch0.length / bars));
    const raw: number[] = [];
    let maxPeak = 0.001;

    for (let i = 0; i < bars; i++) {
      const start = i * blockSize;
      const end = Math.min(ch0.length, start + blockSize);
      const stride = Math.max(1, Math.floor((end - start) / 160));
      let peak = 0;
      for (let j = start; j < end; j += stride) {
        const s0 = Math.abs(ch0[j]);
        const s1 = ch1 ? Math.abs(ch1[j]) : s0;
        const amp = (s0 + s1) * 0.5;
        if (amp > peak) peak = amp;
      }
      raw.push(peak);
      if (peak > maxPeak) maxPeak = peak;
    }

    const peaks = raw.map((v) => {
      const normalized = v / maxPeak;
      return Number(Math.max(0.08, Math.min(1, Math.pow(normalized, 0.85))).toFixed(3));
    });

    return { durationSec, peaks };
  } catch {
    return fallback();
  } finally {
    if (tempCtx && tempCtx.state !== 'closed') {
      tempCtx.close().catch(() => {});
    }
  }
}
