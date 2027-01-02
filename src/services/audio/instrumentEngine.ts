import { pianoEngine } from './pianoEngine';
import { DEFAULT_INSTRUMENT_SAMPLES } from './instrumentSamples';

export type InstrumentCategory = 'Indian' | 'Western' | 'Percussion';

export type InstrumentId =
  // Indian (8)
  | 'sitar'
  | 'santoor'
  | 'tabla'
  | 'ghatam'
  | 'mridangam'
  | 'harmonium'
  | 'flute'
  | 'sarangi'
  // Western (7)
  | 'piano'
  | 'guitar'
  | 'bass'
  | 'violin'
  | 'strings'
  | 'saxophone'
  | 'brass'
  // Percussion / Drums (4)
  | 'kick'
  | 'snare'
  | 'cymbals'
  | 'clap';

export interface InstrumentDefinition {
  id: InstrumentId;
  name: string;
  category: InstrumentCategory;
  family: string;
  shortHint: string;
  /** Quiz-eligible authentic WAV recordings served on demand from github.com/kaustubhmfd/samples. */
  samples: readonly string[];
}

/**
 * Complete 19-instrument quiz roster drawn from the full 2,008-file audio catalogue
 * at https://github.com/kaustubhmfd/samples (branch: main).
 * Non-musical Foley, Horror/String FX, snaps, 808s, and oversized >3.5 MB loops remain
 * indexed inside samplesCatalog.json while clearly recognizable recordings power the game.
 */
export const INSTRUMENTS: readonly InstrumentDefinition[] = [
  // Indian (8)
  {
    id: 'sitar',
    name: 'Sitar',
    category: 'Indian',
    family: 'Plucked String (Indian)',
    shortHint: 'Shimmering plucked melody with resonant sympathetic strings.',
    samples: DEFAULT_INSTRUMENT_SAMPLES.sitar,
  },
  {
    id: 'santoor',
    name: 'Santoor',
    category: 'Indian',
    family: 'Hammered Dulcimer (Indian)',
    shortHint: 'Bright, sparkling cascade of strings struck lightly with wooden mallets.',
    samples: DEFAULT_INSTRUMENT_SAMPLES.santoor,
  },
  {
    id: 'tabla',
    name: 'Tabla',
    category: 'Indian',
    family: 'Hand Percussion (Indian)',
    shortHint: 'Paired Indian hand drums blending crisp treble taps and warm bass glides.',
    samples: DEFAULT_INSTRUMENT_SAMPLES.tabla,
  },
  {
    id: 'ghatam',
    name: 'Ghatam',
    category: 'Percussion',
    family: 'Clay Pot Percussion (Indian)',
    shortHint: 'Resonant earthen clay pot played with brisk fingers, palms, and tonal dips.',
    samples: DEFAULT_INSTRUMENT_SAMPLES.ghatam,
  },
  {
    id: 'mridangam',
    name: 'Mridangam',
    category: 'Percussion',
    family: 'Double-Headed Drum (Indian)',
    shortHint: 'Classical South Indian barrel drum blending crisp right-hand strokes with deep bass.',
    samples: DEFAULT_INSTRUMENT_SAMPLES.mridangam,
  },
  {
    id: 'harmonium',
    name: 'Harmonium',
    category: 'Indian',
    family: 'Free-Reed Keyboard (Indian)',
    shortHint: 'Bellows-driven reed organ producing rich, steady sustained tones and chords.',
    samples: DEFAULT_INSTRUMENT_SAMPLES.harmonium,
  },
  {
    id: 'flute',
    name: 'Flute',
    category: 'Indian',
    family: 'Woodwind / Bamboo Flute',
    shortHint: 'Warm, breathy melodic phrasing floating smoothly across the mid-upper register.',
    samples: DEFAULT_INSTRUMENT_SAMPLES.flute,
  },
  {
    id: 'sarangi',
    name: 'Sarangi',
    category: 'Indian',
    family: 'Bowed String (Indian)',
    shortHint: 'Expressive bowed string voice closely echoing the nuance of human singing.',
    samples: DEFAULT_INSTRUMENT_SAMPLES.sarangi,
  },

  // Western (7)
  {
    id: 'piano',
    name: 'Piano',
    category: 'Western',
    family: 'Keyboard',
    shortHint: 'Clear hammered strings playing expressive chords and melodic phrasing.',
    samples: DEFAULT_INSTRUMENT_SAMPLES.piano,
  },
  {
    id: 'guitar',
    name: 'Guitar',
    category: 'Western',
    family: 'Plucked String',
    shortHint: 'Picked and strummed guitar riffs with warm harmonic resonance.',
    samples: DEFAULT_INSTRUMENT_SAMPLES.guitar,
  },
  {
    id: 'bass',
    name: 'Bass',
    category: 'Western',
    family: 'Low Plucked String',
    shortHint: 'Deep low-end grooves and slides anchoring the foundation of a track.',
    samples: DEFAULT_INSTRUMENT_SAMPLES.bass,
  },
  {
    id: 'violin',
    name: 'Violin',
    category: 'Western',
    family: 'Bowed String',
    shortHint: 'Lyrical, bright upper-register melody drawn smoothly with a bow.',
    samples: DEFAULT_INSTRUMENT_SAMPLES.violin,
  },
  {
    id: 'strings',
    name: 'Strings',
    category: 'Western',
    family: 'String Ensemble',
    shortHint: 'Lush orchestral or layered string lines sweeping across chords and rhythms.',
    samples: DEFAULT_INSTRUMENT_SAMPLES.strings,
  },
  {
    id: 'saxophone',
    name: 'Saxophone',
    category: 'Western',
    family: 'Woodwind (Reed)',
    shortHint: 'Smooth, soulful reed tone with warm brassy presence.',
    samples: DEFAULT_INSTRUMENT_SAMPLES.saxophone,
  },
  {
    id: 'brass',
    name: 'Brass',
    category: 'Western',
    family: 'Brass Section',
    shortHint: 'Bold, bright horn stabs and fanfares projecting punchy metallic energy.',
    samples: DEFAULT_INSTRUMENT_SAMPLES.brass,
  },

  // Percussion / Drums (4)
  {
    id: 'kick',
    name: 'Kick Drum',
    category: 'Percussion',
    family: 'Low Percussion',
    shortHint: 'Punchy low-frequency drum thump driving the downbeat.',
    samples: DEFAULT_INSTRUMENT_SAMPLES.kick,
  },
  {
    id: 'snare',
    name: 'Snare Drum',
    category: 'Percussion',
    family: 'Percussion',
    shortHint: 'Crisp drum crack with bright rattling snare wires on top.',
    samples: DEFAULT_INSTRUMENT_SAMPLES.snare,
  },
  {
    id: 'cymbals',
    name: 'Cymbals',
    category: 'Percussion',
    family: 'Metallic Percussion',
    shortHint: 'Shimmering crash, ride, or open hi-hat metallic ring.',
    samples: DEFAULT_INSTRUMENT_SAMPLES.cymbals,
  },
  {
    id: 'clap',
    name: 'Clap',
    category: 'Percussion',
    family: 'Hand Percussion',
    shortHint: 'Tight layered handclap burst with crisp mid-high snap.',
    samples: DEFAULT_INSTRUMENT_SAMPLES.clap,
  },
];

export const INSTRUMENT_MAP: Readonly<Record<InstrumentId, InstrumentDefinition>> =
  INSTRUMENTS.reduce(
    (acc, item) => {
      acc[item.id] = item;
      return acc;
    },
    {} as Record<InstrumentId, InstrumentDefinition>
  );

export type PlaybackResult = 'completed' | 'cancelled' | 'error';

/**
 * Real-sample audio engine for Mini Games.
 *
 * - Guess the Instrument: loads, caches, and plays authentic recorded WAV clips
 *   on demand from github.com/kaustubhmfd/samples via Web Audio AudioBufferSourceNode
 *   through a clarity chain, peak limiter, and master gain bus. Zero synthesized
 *   fallbacks or wrong-instrument substitutions.
 * - Guess the Note: continues delegating exclusively to pianoEngine so the piano
 *   note ear-training game remains completely unchanged.
 *
 * Zero mutable game state lives here — only immutable audio caches, volume, and
 * active-playback cancellation guards so two sounds can never overlap.
 */
interface BufferPlaybackMeta {
  /** Per-clip loudness trim multiplier targeting consistent perceived volume (-15.8 dBFS active RMS). */
  gainTrim: number;
  /** Non-destructive start offset skipping silent/near-silent intros. */
  trimStartSec: number;
  /** Playable duration ending before dead silent tails. */
  trimDurationSec: number;
}

const TARGET_ACTIVE_RMS = Math.pow(10, -16.8 / 20); // ~0.1445
const MAX_SAFE_PEAK = Math.pow(10, -1.2 / 20); // ~0.871
const MIN_GAIN_TRIM = Math.pow(10, -10 / 20); // -10 dB (handles hot Flute/Sax WAVs)
const MAX_GAIN_TRIM = Math.pow(10, 14 / 20); // +14 dB (handles quiet Sitar/Santoor alaps)
const MAX_CLIP_PLAYBACK_SEC = 4.8; // keeps 6s alaps snappy while preserving full melody
const ONSET_THRESHOLD = Math.pow(10, -38 / 20); // ~0.0126
const TAIL_THRESHOLD = Math.pow(10, -42 / 20); // ~0.0079
const SILENCE_GATE_SQ = Math.pow(10, -40 / 20) ** 2;

function analyzeBuffer(buffer: AudioBuffer): BufferPlaybackMeta {
  const sr = buffer.sampleRate;
  const len = buffer.length;
  const chCount = buffer.numberOfChannels;
  if (len <= 0 || chCount <= 0 || sr <= 0) {
    return { gainTrim: 1, trimStartSec: 0, trimDurationSec: buffer.duration };
  }

  // Analyze in 10ms hops for fast, accurate onset/tail and active RMS calculation
  const hop = Math.max(1, Math.floor(sr * 0.01));
  const channels: Float32Array[] = [];
  for (let c = 0; c < chCount; c++) {
    channels.push(buffer.getChannelData(c));
  }

  let peak = 0;
  let activeSumSq = 0;
  let activeCount = 0;
  let firstActiveIdx = -1;
  let lastActiveIdx = -1;

  for (let i = 0; i < len; i += hop) {
    const end = Math.min(len, i + hop);
    let blockSumSq = 0;
    let blockCount = 0;
    let blockPeak = 0;

    for (let c = 0; c < chCount; c++) {
      const data = channels[c];
      for (let j = i; j < end; j++) {
        const s = data[j];
        const a = Math.abs(s);
        if (a > blockPeak) blockPeak = a;
        blockSumSq += s * s;
        blockCount++;
      }
    }

    if (blockPeak > peak) peak = blockPeak;
    const blockMeanSq = blockSumSq / Math.max(1, blockCount);

    if (blockMeanSq >= SILENCE_GATE_SQ) {
      activeSumSq += blockSumSq;
      activeCount += blockCount;
    }
    if (firstActiveIdx === -1 && blockPeak >= ONSET_THRESHOLD) {
      firstActiveIdx = i;
    }
    if (blockPeak >= TAIL_THRESHOLD) {
      lastActiveIdx = end;
    }
  }

  const activeRms = activeCount > 0 ? Math.sqrt(activeSumSq / activeCount) : 0;
  let gainTrim = activeRms > 1e-4 ? TARGET_ACTIVE_RMS / activeRms : 1;
  gainTrim = Math.max(MIN_GAIN_TRIM, Math.min(MAX_GAIN_TRIM, gainTrim));
  // Cap gain so the loudest transient never clips before the clarity bus
  if (peak > 1e-4 && peak * gainTrim > MAX_SAFE_PEAK) {
    gainTrim = MAX_SAFE_PEAK / peak;
  }

  const preRollSec = 0.012;
  const releaseTailSec = 0.16;
  const rawStart = firstActiveIdx >= 0 ? Math.max(0, firstActiveIdx / sr - preRollSec) : 0;
  const rawEnd = lastActiveIdx > 0 ? Math.min(buffer.duration, lastActiveIdx / sr + releaseTailSec) : buffer.duration;
  const candidateDur = rawEnd - rawStart;

  const minPlayable = Math.min(buffer.duration, 1.2);
  if (candidateDur >= minPlayable) {
    return {
      gainTrim,
      trimStartSec: rawStart,
      trimDurationSec: Math.min(MAX_CLIP_PLAYBACK_SEC, candidateDur),
    };
  }
  return {
    gainTrim,
    trimStartSec: 0,
    trimDurationSec: Math.min(MAX_CLIP_PLAYBACK_SEC, buffer.duration),
  };
}

class InstrumentAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private outputBus: AudioNode | null = null;
  private volume = 0.82;

  private rawCache = new Map<string, ArrayBuffer>();
  private decodedCache = new Map<string, AudioBuffer>();
  private metaCache = new Map<string, BufferPlaybackMeta>();
  private readonly maxCachedItems = 24;
  private fetchInFlight = new Map<string, Promise<ArrayBuffer>>();
  private decodeInFlight = new Map<string, Promise<AudioBuffer>>();
  private customSamples = new Map<InstrumentId, readonly string[]>();

  private lruGet<T>(map: Map<string, T>, key: string): T | undefined {
    const val = map.get(key);
    if (val !== undefined) {
      map.delete(key);
      map.set(key, val);
    }
    return val;
  }

  private lruSet<T>(map: Map<string, T>, key: string, val: T): void {
    if (map.has(key)) {
      map.delete(key);
    }
    map.set(key, val);
    while (map.size > this.maxCachedItems) {
      const oldestKey = map.keys().next().value;
      if (oldestKey === undefined) break;
      map.delete(oldestKey);
    }
  }

  private activeSource: AudioBufferSourceNode | null = null;
  private activeEnvGain: GainNode | null = null;
  private activeTimers: number[] = [];
  private playGeneration = 0;

  private preloadQueue: string[] = [];
  private preloadActiveCount = 0;
  private readonly maxConcurrentPreloads = 2;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();

      // Transparent acoustic clarity chain: removes sub-rumble, clears low-mid mud,
      // and brings forward instrument articulation so clips read clearly on phone/laptop speakers.
      const highPass = this.ctx.createBiquadFilter();
      highPass.type = 'highpass';
      highPass.frequency.setValueAtTime(45, this.ctx.currentTime);
      highPass.Q.setValueAtTime(0.707, this.ctx.currentTime);

      const mudCut = this.ctx.createBiquadFilter();
      mudCut.type = 'peaking';
      mudCut.frequency.setValueAtTime(260, this.ctx.currentTime);
      mudCut.Q.setValueAtTime(1.0, this.ctx.currentTime);
      mudCut.gain.setValueAtTime(-1.2, this.ctx.currentTime);

      const presenceLift = this.ctx.createBiquadFilter();
      presenceLift.type = 'peaking';
      presenceLift.frequency.setValueAtTime(2400, this.ctx.currentTime);
      presenceLift.Q.setValueAtTime(0.85, this.ctx.currentTime);
      presenceLift.gain.setValueAtTime(1.6, this.ctx.currentTime);

      const airShelf = this.ctx.createBiquadFilter();
      airShelf.type = 'highshelf';
      airShelf.frequency.setValueAtTime(7000, this.ctx.currentTime);
      airShelf.gain.setValueAtTime(0.8, this.ctx.currentTime);

      // Soft transparent safety limiter — prevents crackling/clipping without pumping
      const limiter = this.ctx.createDynamicsCompressor();
      limiter.threshold.setValueAtTime(-1.2, this.ctx.currentTime);
      limiter.knee.setValueAtTime(4, this.ctx.currentTime);
      limiter.ratio.setValueAtTime(10.0, this.ctx.currentTime);
      limiter.attack.setValueAtTime(0.002, this.ctx.currentTime);
      limiter.release.setValueAtTime(0.06, this.ctx.currentTime);

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.setValueAtTime(this.volume, this.ctx.currentTime);

      highPass.connect(mudCut);
      mudCut.connect(presenceLift);
      presenceLift.connect(airShelf);
      airShelf.connect(limiter);
      limiter.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);
      this.outputBus = highPass;
    }
    const state = this.ctx.state as string;
    if (state === 'suspended' || state === 'interrupted') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  /** Returns the active sample URL list for an instrument (custom override if registered, else default). */
  public getSampleUrls(id: InstrumentId): readonly string[] {
    return this.customSamples.get(id) ?? INSTRUMENT_MAP[id]?.samples ?? [];
  }

  /**
   * Registers user-uploaded or custom sample URLs for any subset of instruments.
   * Invalidates cached buffers for those URLs so new recordings take effect immediately.
   */
  public registerCustomSamples(overrides: Partial<Record<InstrumentId, readonly string[]>>): void {
    (Object.entries(overrides) as [InstrumentId, readonly string[] | undefined][]).forEach(
      ([id, urls]) => {
        if (!urls || urls.length === 0) return;
        const cleanUrls = urls.filter((u) => typeof u === 'string' && u.trim().length > 0);
        if (cleanUrls.length === 0) return;
        const prev = this.customSamples.get(id) ?? [];
        prev.forEach((u) => {
          this.rawCache.delete(u);
          this.decodedCache.delete(u);
          this.metaCache.delete(u);
        });
        this.customSamples.set(id, cleanUrls);
      }
    );
  }

  /** Restores default sample mappings from instrumentSamples.ts. */
  public resetCustomSamples(): void {
    this.customSamples.clear();
  }

  /** Clears cached audio payloads & decoded buffers (useful after hot-swapping sample files). */
  public clearCache(): void {
    this.rawCache.clear();
    this.decodedCache.clear();
    this.metaCache.clear();
    this.preloadQueue = [];
  }

  public setVolume(vol: number) {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.02);
    }
  }

  public getVolume(): number {
    return this.volume;
  }

  private clearTimers() {
    this.activeTimers.forEach((id) => window.clearTimeout(id));
    this.activeTimers = [];
  }

  /** Stops all currently playing instrument recordings and piano notes immediately. */
  public stopAll() {
    this.playGeneration += 1;
    this.clearTimers();
    pianoEngine.stopAll();

    const prevSource = this.activeSource;
    const prevGain = this.activeEnvGain;
    this.activeSource = null;
    this.activeEnvGain = null;

    if (prevSource && prevGain && this.ctx) {
      const now = this.ctx.currentTime;
      try {
        // Hold current automated value cleanly to prevent mid-ramp clicks/pops
        const gainParam = prevGain.gain as AudioParam & {
          cancelAndHoldAtTime?: (time: number) => AudioParam;
        };
        if (typeof gainParam.cancelAndHoldAtTime === 'function') {
          gainParam.cancelAndHoldAtTime(now);
          gainParam.linearRampToValueAtTime(0, now + 0.018);
        } else {
          gainParam.cancelScheduledValues(now);
          gainParam.setTargetAtTime(0, now, 0.006);
        }
        prevSource.stop(now + 0.028);
      } catch {
        try {
          prevSource.stop();
        } catch {
          // Already stopped
        }
      }
      window.setTimeout(() => {
        try {
          prevSource.disconnect();
          prevGain.disconnect();
        } catch {
          // Already disconnected
        }
      }, 60);
    } else if (prevSource) {
      try {
        prevSource.stop();
        prevSource.disconnect();
      } catch {
        // Already stopped
      }
    }
  }

  private async fetchRaw(url: string): Promise<ArrayBuffer> {
    const cached = this.lruGet(this.rawCache, url);
    if (cached) return cached;

    const pending = this.fetchInFlight.get(url);
    if (pending) return pending;

    const promise = fetch(url, { mode: 'cors', cache: 'default' })
      .then((res) => {
        if (!res.ok) {
          throw new Error(`HTTP ${res.status} while loading ${url}`);
        }
        return res.arrayBuffer();
      })
      .then((buf) => {
        if (buf.byteLength < 512) {
          throw new Error(`Invalid audio payload for ${url}`);
        }
        this.lruSet(this.rawCache, url, buf);
        this.fetchInFlight.delete(url);
        return buf;
      })
      .catch((err) => {
        this.fetchInFlight.delete(url);
        throw err;
      });

    this.fetchInFlight.set(url, promise);
    return promise;
  }

  private async loadBuffer(url: string): Promise<AudioBuffer> {
    const cached = this.lruGet(this.decodedCache, url);
    if (cached) return cached;

    const pending = this.decodeInFlight.get(url);
    if (pending) return pending;

    const ctx = this.ensureContext();
    if (!ctx) {
      throw new Error('Web Audio API is unavailable in this browser.');
    }

    const promise = this.fetchRaw(url)
      .then((raw) => ctx.decodeAudioData(raw.slice(0)))
      .then((decoded) => {
        if (!decoded || decoded.duration < 0.08) {
          throw new Error(`Decoded sample too short for ${url}`);
        }
        this.lruSet(this.decodedCache, url, decoded);
        this.lruSet(this.metaCache, url, analyzeBuffer(decoded));
        this.decodeInFlight.delete(url);
        return decoded;
      })
      .catch((err) => {
        this.decodeInFlight.delete(url);
        throw err;
      });

    this.decodeInFlight.set(url, promise);
    return promise;
  }

  private pumpPreloadQueue() {
    while (
      this.preloadActiveCount < this.maxConcurrentPreloads &&
      this.preloadQueue.length > 0
    ) {
      const nextUrl = this.preloadQueue.shift();
      if (!nextUrl || this.rawCache.has(nextUrl) || this.decodedCache.has(nextUrl)) {
        continue;
      }
      this.preloadActiveCount += 1;
      void this.fetchRaw(nextUrl)
        .catch(() => {
          // Background warm-up failures are retried cleanly when actually played
        })
        .finally(() => {
          this.preloadActiveCount -= 1;
          this.pumpPreloadQueue();
        });
    }
  }

  /** Queues a specific sample URL for gentle background HTTP caching. */
  public preloadSample(url: string): void {
    if (typeof window === 'undefined' || !url) return;
    if (this.rawCache.has(url) || this.decodedCache.has(url)) return;
    if (this.preloadQueue.includes(url)) return;
    this.preloadQueue.push(url);
    this.pumpPreloadQueue();
  }

  /** Lazily warm up one or all variations of an instrument in the background. */
  public preloadInstrument(id: InstrumentId, includeAllVariations = false): void {
    if (typeof window === 'undefined') return;
    const samples = this.getSampleUrls(id);
    if (samples.length === 0) return;
    if (includeAllVariations) {
      samples.forEach((url) => this.preloadSample(url));
    } else {
      this.preloadSample(samples[0]);
    }
  }

  /**
   * Plays a single accurate middle-octave grand piano note (C4=60 to B4=71)
   * using the clean MF concert grand layer with strict anti-overlap cancellation.
   */
  public playSinglePianoNote(
    midi: number,
    options?: { durationSec?: number; velocity?: number; onDone?: () => void }
  ): void {
    this.stopAll();
    const gen = this.playGeneration;
    const durationSec = options?.durationSec ?? 1.45;
    // Default 0.74 triggers the warm, well-tuned MF concert grand layer cleanly without peaking
    pianoEngine.playSoloNote(midi, options?.velocity ?? 0.74, durationSec);

    if (options?.onDone) {
      const doneTimer = window.setTimeout(() => {
        if (this.playGeneration === gen) {
          options.onDone?.();
        }
      }, Math.round((durationSec + 0.18) * 1000));
      this.activeTimers.push(doneTimer);
    }
  }

  /**
   * Plays a specific verified recorded sample for the given instrument.
   * Stops any prior sound immediately so overlapping playback never happens.
   */
  public async playInstrumentSample(
    id: InstrumentId,
    sampleUrl: string,
    callbacks?: { onLoadStart?: () => void; onPlaying?: () => void; onDone?: () => void }
  ): Promise<PlaybackResult> {
    this.stopAll();
    const gen = this.playGeneration;
    const activeSamples = this.getSampleUrls(id);
    if (!sampleUrl || !activeSamples.includes(sampleUrl)) {
      callbacks?.onDone?.();
      return 'error';
    }

    try {
      if (!this.decodedCache.has(sampleUrl)) {
        callbacks?.onLoadStart?.();
      }

      const buffer = await this.loadBuffer(sampleUrl);
      if (this.playGeneration !== gen) return 'cancelled';

      const ctx = this.ensureContext();
      if (!ctx || !this.outputBus) {
        callbacks?.onDone?.();
        return 'error';
      }

      const ctxState = ctx.state as string;
      if (ctxState === 'suspended' || ctxState === 'interrupted') {
        await ctx.resume().catch(() => {});
        if (this.playGeneration !== gen) return 'cancelled';
      }

      const meta = this.lruGet(this.metaCache, sampleUrl) ?? {
        gainTrim: 1,
        trimStartSec: 0,
        trimDurationSec: buffer.duration,
      };

      const source = ctx.createBufferSource();
      source.buffer = buffer;

      const envGain = ctx.createGain();
      const startAt = ctx.currentTime + 0.006;
      const playDuration = Math.max(0.08, Math.min(meta.trimDurationSec, buffer.duration - meta.trimStartSec));
      const endAt = startAt + playDuration;
      const fadeInEnd = Math.min(endAt, startAt + 0.003);
      const targetGain = meta.gainTrim;

      // Crisp 3ms click-free onset preserves pluck/drum transients; smooth musical fade-out prevents tail pops
      const fadeOutLen =
        playDuration >= MAX_CLIP_PLAYBACK_SEC - 0.05
          ? 0.3
          : Math.min(0.08, playDuration * 0.25);
      const fadeOutStart = Math.max(fadeInEnd + 0.005, endAt - fadeOutLen);
      envGain.gain.setValueAtTime(0.0001, startAt);
      envGain.gain.linearRampToValueAtTime(targetGain, fadeInEnd);
      envGain.gain.setValueAtTime(targetGain, fadeOutStart);
      envGain.gain.linearRampToValueAtTime(0.0001, endAt);

      source.connect(envGain);
      envGain.connect(this.outputBus);

      this.activeSource = source;
      this.activeEnvGain = envGain;

      callbacks?.onPlaying?.();

      source.onended = () => {
        try {
          source.disconnect();
          envGain.disconnect();
        } catch {
          // Ignore cleanup errors
        }
        if (this.activeSource === source) {
          this.activeSource = null;
          this.activeEnvGain = null;
        }
        if (this.playGeneration === gen) {
          this.clearTimers();
          callbacks?.onDone?.();
        }
      };

      source.start(startAt, meta.trimStartSec, playDuration);

      // Safety fallback timer in case a mobile browser skips onended
      const fallbackTimer = window.setTimeout(() => {
        if (this.playGeneration === gen) {
          callbacks?.onDone?.();
        }
      }, Math.round((playDuration + 0.35) * 1000));
      this.activeTimers.push(fallbackTimer);

      return 'completed';
    } catch {
      if (this.playGeneration !== gen) return 'cancelled';
      callbacks?.onDone?.();
      return 'error';
    }
  }

  /** Convenience helper that plays the first verified sample of an instrument. */
  public async playInstrumentPhrase(
    id: InstrumentId,
    callbacks?: { onLoadStart?: () => void; onPlaying?: () => void; onDone?: () => void }
  ): Promise<PlaybackResult> {
    const url = this.getSampleUrls(id)[0];
    if (!url) {
      callbacks?.onDone?.();
      return 'error';
    }
    return this.playInstrumentSample(id, url, callbacks);
  }
}

export const instrumentEngine = new InstrumentAudioEngine();
