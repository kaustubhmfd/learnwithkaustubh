/**
 * Sample-accurate lookahead Web Audio metronome engine (30–300 BPM).
 * Synthesizes a warm, punchy studio woodblock click (body resonance + crisp stick transient)
 * inspired by modern DAW metronomes, with hardware AudioContext scheduling for zero drift.
 */
class MetronomeEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private timerId: number | null = null;
  private isRunning = false;
  private bpm = 120;
  private beatsPerBar = 4;
  private currentBeat = 0;
  private nextNoteTime = 0;
  private volume = 0.75;
  private onBeatCallback: ((beatIndex: number, isAccent: boolean) => void) | null = null;
  private uiTimers: number[] = [];

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    if (!this.noiseBuffer) {
      const len = Math.floor(this.ctx.sampleRate * 0.04);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        // Slightly shaped short impulse burst for natural wooden stick attack
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.16));
      }
      this.noiseBuffer = buf;
    }
    return this.ctx;
  }

  private scheduleClick(time: number, isAccent: boolean, beatIndex: number) {
    if (!this.ctx) return;
    const ctx = this.ctx;

    const masterGain = ctx.createGain();
    const masterLevel = (isAccent ? 0.92 : 0.62) * this.volume;
    masterGain.gain.setValueAtTime(masterLevel, time);
    masterGain.connect(ctx.destination);

    // 1. Primary woodblock body resonance (punchy pitch-drop sine)
    const bodyOsc = ctx.createOscillator();
    const bodyGain = ctx.createGain();
    bodyOsc.type = 'sine';
    const baseFreq = isAccent ? 1560 : 1040;
    bodyOsc.frequency.setValueAtTime(baseFreq * 1.18, time);
    bodyOsc.frequency.exponentialRampToValueAtTime(baseFreq, time + 0.008);
    bodyOsc.frequency.exponentialRampToValueAtTime(baseFreq * 0.86, time + 0.048);

    bodyGain.gain.setValueAtTime(0.0001, time);
    bodyGain.gain.linearRampToValueAtTime(0.75, time + 0.0012);
    bodyGain.gain.exponentialRampToValueAtTime(0.0001, time + (isAccent ? 0.068 : 0.052));

    bodyOsc.connect(bodyGain);
    bodyGain.connect(masterGain);
    bodyOsc.start(time);
    bodyOsc.stop(time + 0.075);

    // 2. Warm hollow wood overtone (minor-ish woodblock cavity partial)
    const overtoneOsc = ctx.createOscillator();
    const overtoneGain = ctx.createGain();
    overtoneOsc.type = 'sine';
    const overFreq = isAccent ? 2860 : 1960;
    overtoneOsc.frequency.setValueAtTime(overFreq, time);
    overtoneOsc.frequency.exponentialRampToValueAtTime(overFreq * 0.94, time + 0.025);

    overtoneGain.gain.setValueAtTime(0.0001, time);
    overtoneGain.gain.linearRampToValueAtTime(isAccent ? 0.28 : 0.17, time + 0.0008);
    overtoneGain.gain.exponentialRampToValueAtTime(0.0001, time + 0.024);

    overtoneOsc.connect(overtoneGain);
    overtoneGain.connect(masterGain);
    overtoneOsc.start(time);
    overtoneOsc.stop(time + 0.03);

    // 3. Crisp filtered stick-transient click (helps cut through mixes cleanly)
    if (this.noiseBuffer) {
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(isAccent ? 3600 : 2650, time);
      filter.Q.setValueAtTime(2.6, time);

      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime(0.0001, time);
      noiseGain.gain.linearRampToValueAtTime(isAccent ? 0.65 : 0.42, time + 0.0005);
      noiseGain.gain.exponentialRampToValueAtTime(0.0001, time + 0.014);

      noise.connect(filter);
      filter.connect(noiseGain);
      noiseGain.connect(masterGain);
      noise.start(time);
      noise.stop(time + 0.022);
    }

    const delayMs = Math.max(0, Math.round((time - ctx.currentTime) * 1000));
    const tId = window.setTimeout(() => {
      if (this.isRunning) {
        this.onBeatCallback?.(beatIndex, isAccent);
      }
    }, delayMs);
    this.uiTimers.push(tId);
  }

  private scheduler = () => {
    if (!this.ctx || !this.isRunning) return;
    const lookaheadSec = 0.1;
    while (this.nextNoteTime < this.ctx.currentTime + lookaheadSec) {
      const beatIdx = this.currentBeat;
      const isAccent = beatIdx === 0;
      this.scheduleClick(this.nextNoteTime, isAccent, beatIdx);

      const secondsPerBeat = 60 / this.bpm;
      this.nextNoteTime += secondsPerBeat;
      this.currentBeat = (this.currentBeat + 1) % Math.max(1, this.beatsPerBar);
    }
  };

  public start(
    bpm: number,
    options?: {
      beatsPerBar?: number;
      volume?: number;
      onBeat?: (beatIndex: number, isAccent: boolean) => void;
    }
  ) {
    const ctx = this.ensureContext();
    if (!ctx) return;

    this.stop();
    this.bpm = Math.max(30, Math.min(300, bpm));
    this.beatsPerBar = options?.beatsPerBar ?? 4;
    if (options?.volume !== undefined) this.volume = Math.max(0, Math.min(1, options.volume));
    this.onBeatCallback = options?.onBeat ?? null;
    this.currentBeat = 0;
    this.nextNoteTime = ctx.currentTime + 0.04;
    this.isRunning = true;

    this.scheduler();
    this.timerId = window.setInterval(this.scheduler, 25);
  }

  public setBpm(bpm: number) {
    this.bpm = Math.max(30, Math.min(300, bpm));
  }

  public setBeatsPerBar(beatsPerBar: number) {
    this.beatsPerBar = Math.max(1, Math.min(16, beatsPerBar));
    if (this.currentBeat >= this.beatsPerBar) this.currentBeat = 0;
  }

  public setVolume(vol: number) {
    this.volume = Math.max(0, Math.min(1, vol));
  }

  public stop() {
    this.isRunning = false;
    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
    this.uiTimers.forEach((id) => window.clearTimeout(id));
    this.uiTimers = [];
  }
}

export const metronomeEngine = new MetronomeEngine();
