import { CacheStorage, SplendidGrandPiano } from 'smplr';

const SEQ_STOP_ID = 'lwk_seq';

/**
 * Studio-grade real acoustic grand piano engine powered by SplendidGrandPiano
 * (multi-velocity concert grand microphone recordings via Web Audio API).
 *
 * Loading architecture (Kontakt / Keyscape-style streaming):
 * 1. Stage 1 streams the full 88-key MF concert grand layer (~62 stereo samples)
 *    with persistent browser CacheStorage so sound is ready quickly and instant
 *    on repeat visits.
 * 2. Stage 2 silently streams the remaining velocity layers (PPP, PP, MP, FF)
 *    in the background and upgrades the active instrument seamlessly for full
 *    expressive dynamic range.
 *
 * Zero artificial white-noise reverb tails — all notes play directly through
 * real concert grand room acoustics with a transparent peak limiter and clean
 * natural felt-damper release.
 */
class PianoAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private outputBus: AudioNode | null = null;
  private storage: CacheStorage | null = null;
  private fastPiano: SplendidGrandPiano | null = null;
  private fullPiano: SplendidGrandPiano | null = null;
  private fastReady = false;
  private fullReady = false;
  private initStarted = false;
  private sustainedNotes = new Set<number>();
  private sequenceTimers: number[] = [];
  private volume = 0.78;
  private sustain = false;
  private readyPromise: Promise<void> | null = null;
  private failed = false;
  private seqGeneration = 0;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();

      // Transparent safety peak limiter only (preserves natural piano dynamics, no pumping)
      const limiter = this.ctx.createDynamicsCompressor();
      limiter.threshold.setValueAtTime(-3.5, this.ctx.currentTime);
      limiter.knee.setValueAtTime(6, this.ctx.currentTime);
      limiter.ratio.setValueAtTime(2.4, this.ctx.currentTime);
      limiter.attack.setValueAtTime(0.004, this.ctx.currentTime);
      limiter.release.setValueAtTime(0.1, this.ctx.currentTime);

      // Gentle master gain control
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.setValueAtTime(this.volume, this.ctx.currentTime);

      limiter.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);
      this.outputBus = limiter;
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private getActivePiano(): SplendidGrandPiano | null {
    if (this.fullReady && this.fullPiano) return this.fullPiano;
    if (this.fastReady && this.fastPiano) return this.fastPiano;
    return null;
  }

  private ensurePiano(): Promise<void> {
    if (this.readyPromise) return this.readyPromise;
    const ctx = this.ensureContext();
    if (!ctx || !this.outputBus) {
      this.readyPromise = Promise.resolve();
      return this.readyPromise;
    }

    if (!this.initStarted) {
      this.initStarted = true;
      try {
        this.storage = new CacheStorage();
      } catch {
        this.storage = null;
      }

      const commonConfig = {
        destination: this.outputBus,
        decayTime: 0.22,
        volume: 118,
        ...(this.storage ? { storage: this.storage } : {}),
      };

      // Stage 1: Full 88-key MF concert grand layer for fast initial playback
      this.fastPiano = SplendidGrandPiano(ctx, {
        ...commonConfig,
        notesToLoad: {
          velocityRange: [85, 100],
          fallback: 'nearest',
        },
      });

      this.readyPromise = this.fastPiano.ready
        .then(() => {
          this.fastReady = true;
          this.failed = false;
          // Stage 2: Silently stream all 5 velocity layers (PPP, PP, MP, MF, FF)
          this.startFullLayerUpgrade(ctx, commonConfig);
        })
        .catch(() => {
          this.failed = true;
          this.readyPromise = null;
          this.initStarted = false;
        });
    }

    return this.readyPromise ?? Promise.resolve();
  }

  private startFullLayerUpgrade(
    ctx: AudioContext,
    commonConfig: {
      destination: AudioNode;
      decayTime: number;
      volume: number;
      storage?: CacheStorage;
    }
  ) {
    if (this.fullPiano) return;
    try {
      const upgraded = SplendidGrandPiano(ctx, {
        ...commonConfig,
        notesToLoad: {
          fallback: 'nearest',
        },
      });
      this.fullPiano = upgraded;
      upgraded.ready
        .then(() => {
          this.fullReady = true;
        })
        .catch(() => {
          // Keep Stage 1 MF concert grand active if background upgrade fails
          this.fullPiano = null;
        });
    } catch {
      this.fullPiano = null;
    }
  }

  /** Eagerly begins streaming the real concert grand samples into cache. */
  public preload() {
    if (typeof window === 'undefined') return;
    void this.ensurePiano();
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

  public setSustain(enabled: boolean) {
    this.sustain = enabled;
    if (!enabled) {
      const piano = this.getActivePiano();
      this.sustainedNotes.forEach((midi) => {
        if (piano) piano.stop({ stopId: midi });
      });
      this.sustainedNotes.clear();
    }
  }

  private toMidiVelocity(vel: number): number {
    return Math.max(18, Math.min(127, Math.round(vel * 127)));
  }

  private playWhenReady(
    action: (piano: SplendidGrandPiano, ctx: AudioContext) => void,
    expectedSeqGen?: number
  ) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const piano = this.getActivePiano();
    if (piano) {
      action(piano, ctx);
      return;
    }
    void this.ensurePiano().then(() => {
      if (expectedSeqGen !== undefined && expectedSeqGen !== this.seqGeneration) return;
      const loaded = this.getActivePiano();
      if (loaded && this.ctx) {
        action(loaded, this.ctx);
      } else if (this.failed) {
        // Silent no-op when completely offline without cached samples
      }
    });
  }

  public playNote(midi: number, velocity = 0.78, durationSec?: number) {
    this.playWhenReady((piano) => {
      // Retrigger cleanly if already held
      piano.stop({ stopId: midi });
      piano.start({
        note: midi,
        velocity: this.toMidiVelocity(velocity),
        stopId: midi,
        ampRelease: 0.2,
        ...(durationSec !== undefined ? { duration: durationSec } : {}),
      });
    });
  }

  /**
   * Plays a single isolated note with strict generation-token cancellation so
   * rapid replays while samples are still loading can never stack or overlap.
   */
  public playSoloNote(midi: number, velocity = 0.74, durationSec = 1.45) {
    this.stopAll();
    const gen = this.seqGeneration;
    this.playWhenReady((piano) => {
      piano.stop({ stopId: midi });
      piano.start({
        note: midi,
        velocity: this.toMidiVelocity(velocity),
        stopId: midi,
        ampRelease: 0.25,
        duration: durationSec,
      });
    }, gen);
  }

  public releaseNote(midi: number) {
    if (this.sustain) {
      this.sustainedNotes.add(midi);
      return;
    }
    this.stopNote(midi);
  }

  public stopNote(midi: number) {
    const piano = this.getActivePiano();
    if (piano) piano.stop({ stopId: midi });
    // Also ensure Stage 1 voice stops if swap just happened
    if (this.fastPiano && this.fastPiano !== piano) {
      this.fastPiano.stop({ stopId: midi });
    }
  }

  public clearSequences() {
    this.seqGeneration += 1;
    this.sequenceTimers.forEach((id) => window.clearTimeout(id));
    this.sequenceTimers = [];
    if (this.fastPiano) this.fastPiano.stop({ stopId: SEQ_STOP_ID });
    if (this.fullPiano) this.fullPiano.stop({ stopId: SEQ_STOP_ID });
  }

  public stopAll() {
    this.clearSequences();
    this.sustainedNotes.clear();
    if (this.fastPiano) this.fastPiano.stop();
    if (this.fullPiano) this.fullPiano.stop();
  }

  /**
   * Plays all chord notes simultaneously on the exact same Web Audio sample
   * using real multi-velocity concert grand recordings with clean felt-damper release.
   */
  public playChord(
    midiNotes: number[],
    options?: {
      velocity?: number;
      durationSec?: number;
      strumMs?: number;
      onNote?: (midi: number) => void;
      onComplete?: () => void;
    }
  ) {
    this.clearSequences();
    const vel = options?.velocity ?? 0.78;
    const dur = options?.durationSec ?? 1.5;
    const strum = options?.strumMs ?? 0;
    const unique = Array.from(new Set(midiNotes)).sort((a, b) => a - b);
    if (unique.length === 0) return;

    // Gentle voicing headroom so complex jazz chords stay rich and balanced
    const voicingScale =
      unique.length >= 6 ? 0.7 : unique.length >= 5 ? 0.76 : unique.length >= 4 ? 0.82 : 0.88;
    const midiVel = this.toMidiVelocity(vel * voicingScale);

    const gen = this.seqGeneration;
    this.playWhenReady((piano, ctx) => {
      const startAt = ctx.currentTime + 0.01;
      unique.forEach((midi, idx) => {
        const offsetSec = strum > 0 ? (idx * strum) / 1000 : 0;
        piano.start({
          note: midi,
          velocity: midiVel,
          time: startAt + offsetSec,
          duration: dur,
          ampRelease: 0.2,
          stopId: SEQ_STOP_ID,
        });

        if (options?.onNote) {
          if (offsetSec === 0) {
            options.onNote(midi);
          } else {
            const t = window.setTimeout(() => {
              options.onNote?.(midi);
            }, Math.round(offsetSec * 1000));
            this.sequenceTimers.push(t);
          }
        }
      });

      if (options?.onComplete) {
        const totalMs = Math.round((unique.length - 1) * Math.max(0, strum) + (dur + 0.22) * 1000);
        const doneTimer = window.setTimeout(() => {
          options.onComplete?.();
        }, totalMs);
        this.sequenceTimers.push(doneTimer);
      }
    }, gen);
  }

  /**
   * Plays notes one-by-one locked accurately to the selected BPM
   * (1 note per quarter-note beat = 60 / BPM seconds).
   */
  public playSequence(
    midiNotes: number[],
    options: {
      bpm: number;
      velocity?: number;
      onStep?: (midi: number | null, index: number) => void;
      onComplete?: () => void;
    }
  ) {
    this.clearSequences();
    if (midiNotes.length === 0) {
      options.onComplete?.();
      return;
    }

    const bpm = Math.max(40, Math.min(260, options.bpm));
    const stepSec = 60 / bpm;
    const stepMs = stepSec * 1000;
    const noteDurSec = Math.max(0.18, stepSec * 0.86);
    const releaseSec = Math.min(0.18, stepSec * 0.16);
    const midiVel = this.toMidiVelocity(options.velocity ?? 0.82);

    const gen = this.seqGeneration;
    this.playWhenReady((piano, ctx) => {
      const baseTime = ctx.currentTime + 0.015;
      midiNotes.forEach((midi, idx) => {
        piano.start({
          note: midi,
          velocity: midiVel,
          time: baseTime + idx * stepSec,
          duration: noteDurSec,
          ampRelease: releaseSec,
          stopId: SEQ_STOP_ID,
        });

        const uiTimer = window.setTimeout(() => {
          options.onStep?.(midi, idx);
        }, Math.round(idx * stepMs + 15));
        this.sequenceTimers.push(uiTimer);
      });

      const endTimer = window.setTimeout(() => {
        options.onStep?.(null, -1);
        options.onComplete?.();
      }, Math.round(midiNotes.length * stepMs + 40));
      this.sequenceTimers.push(endTimer);
    }, gen);
  }
}

export const pianoEngine = new PianoAudioEngine();
