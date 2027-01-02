/**
 * Client-side multi-track Web Audio studio engine for Stem Separator & Audio Studio.
 *
 * - Sample-accurate synchronized multi-stem playback (Play / Pause / Seek / Loop)
 * - Master volume + per-stem Volume / Mute / Solo
 * - Instant A/B comparison between Original mix and separated/processed stems
 * - Non-destructive per-stem pitch shift (-12..+12 st) and tempo stretch (50..200%)
 *   dispatched to a dedicated Web Worker with fallback to main thread if needed
 * - Cached processed AudioBuffers keyed by `${trackId}:${pitch}:${tempo}` so
 *   Reset to Original restores clean originals immediately
 */

import {
  PitchTempoOptions,
  RawAudioChannels,
  processPitchAndTempo,
} from './pitchTempoProcessor';
import {
  audioBufferToRaw,
  mixRawStems,
  rawToAudioBuffer,
} from './audioExporter';
import type {
  PitchTempoWorkerRequest,
  PitchTempoWorkerResponse,
} from './pitchTempoWorker';

export type StemId = 'original' | 'vocals' | 'instrumental' | 'drums' | 'bass' | 'other';

export interface TrackSettings {
  volume: number; // 0 .. 1.5
  muted: boolean;
  solo: boolean;
  pitchSemitones: number; // -12 .. +12
  tempoPct: number; // 50 .. 200
}

export const DEFAULT_TRACK_SETTINGS: TrackSettings = {
  volume: 1,
  muted: false,
  solo: false,
  pitchSemitones: 0,
  tempoPct: 100,
};

export interface TrackData {
  id: StemId;
  label: string;
  originalBuffer: AudioBuffer;
  processedBuffer: AudioBuffer;
  processedKey: string;
  settings: TrackSettings;
}

export type CompareMode = 'original' | 'mix';

function makeKey(id: StemId, pitch: number, tempo: number): string {
  return `${id}:${pitch.toFixed(1)}:${Math.round(tempo)}`;
}

export class StemStudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private trackGains = new Map<StemId, GainNode>();
  private activeSources = new Map<StemId, AudioBufferSourceNode>();
  private tracks = new Map<StemId, TrackData>();
  private bufferCache = new Map<string, AudioBuffer>();

  private worker: Worker | null = null;
  private workerReqSeq = 0;
  private pendingWorker = new Map<
    number,
    {
      resolve: (raw: RawAudioChannels) => void;
      reject: (err: Error) => void;
      onProgress?: (pct: number) => void;
    }
  >();

  private isPlaying = false;
  private loop = false;
  private compareMode: CompareMode = 'original';
  private masterVolume = 1;
  private startCtxTime = 0;
  private pauseOffsetSec = 0;
  private rafId: number | null = null;
  private onTimeUpdate: ((timeSec: number, isPlaying: boolean) => void) | null = null;
  private previewSoloId: StemId | null = null;

  public ensureContext(): AudioContext {
    if (!this.ctx || this.ctx.state === 'closed') {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.masterVolume;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public setTimeListener(cb: ((timeSec: number, isPlaying: boolean) => void) | null): void {
    this.onTimeUpdate = cb;
  }

  public setOriginalBuffer(buffer: AudioBuffer): void {
    this.stop();
    this.clearCacheForTrack('original');
    const track: TrackData = {
      id: 'original',
      label: 'Original Mix',
      originalBuffer: buffer,
      processedBuffer: buffer,
      processedKey: makeKey('original', 0, 100),
      settings: { ...DEFAULT_TRACK_SETTINGS },
    };
    this.tracks.clear();
    this.trackGains.clear();
    this.bufferCache.clear();
    this.tracks.set('original', track);
    this.bufferCache.set(track.processedKey, buffer);
    this.compareMode = 'original';
    this.pauseOffsetSec = 0;
    this.previewSoloId = null;
    this.emitTime();
  }

  public setStems(stems: Array<{ id: StemId; label: string; buffer: AudioBuffer }>): void {
    this.pause();
    const original = this.tracks.get('original');
    this.tracks.clear();
    this.trackGains.clear();
    this.bufferCache.clear();

    if (original) {
      this.tracks.set('original', original);
      this.bufferCache.set(original.processedKey, original.processedBuffer);
    }

    for (const s of stems) {
      const key = makeKey(s.id, 0, 100);
      this.tracks.set(s.id, {
        id: s.id,
        label: s.label,
        originalBuffer: s.buffer,
        processedBuffer: s.buffer,
        processedKey: key,
        settings: { ...DEFAULT_TRACK_SETTINGS },
      });
      this.bufferCache.set(key, s.buffer);
    }

    this.compareMode = stems.length > 0 ? 'mix' : 'original';
    this.pauseOffsetSec = 0;
    this.previewSoloId = null;
    this.emitTime();
  }

  public hasStems(): boolean {
    for (const id of this.tracks.keys()) {
      if (id !== 'original') return true;
    }
    return false;
  }

  public getTrackIds(includeOriginal = false): StemId[] {
    const out: StemId[] = [];
    for (const id of this.tracks.keys()) {
      if (id === 'original' && !includeOriginal) continue;
      out.push(id);
    }
    return out;
  }

  public getTrack(id: StemId): TrackData | undefined {
    return this.tracks.get(id);
  }

  public getCompareMode(): CompareMode {
    return this.compareMode;
  }

  public setCompareMode(mode: CompareMode): void {
    if (mode === 'mix' && !this.hasStems()) {
      this.compareMode = 'original';
    } else {
      this.compareMode = mode;
    }
    this.previewSoloId = null;
    this.syncGains();
  }

  public setMasterVolume(vol: number): void {
    this.masterVolume = Math.max(0, Math.min(1.5, vol));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.masterVolume, this.ctx.currentTime, 0.015);
    }
  }

  public setLoop(loop: boolean): void {
    this.loop = loop;
    if (this.isPlaying) {
      const pos = this.getCurrentTime();
      this.stopSources();
      this.startSources(pos);
    }
  }

  public updateTrackSettings(id: StemId, patch: Partial<TrackSettings>): void {
    const track = this.tracks.get(id);
    if (!track) return;
    track.settings = { ...track.settings, ...patch };
    if (patch.solo === true && this.previewSoloId && this.previewSoloId !== id) {
      this.previewSoloId = null;
    }
    this.syncGains();
  }

  public getDuration(): number {
    if (this.previewSoloId) {
      return this.tracks.get(this.previewSoloId)?.processedBuffer.duration ?? 0;
    }
    if (this.compareMode === 'original' || !this.hasStems()) {
      return this.tracks.get('original')?.processedBuffer.duration ?? 0;
    }
    let maxDur = 0;
    for (const [id, t] of this.tracks.entries()) {
      if (id === 'original') continue;
      if (t.processedBuffer.duration > maxDur) maxDur = t.processedBuffer.duration;
    }
    return maxDur;
  }

  public getCurrentTime(): number {
    const dur = this.getDuration();
    if (!this.isPlaying || !this.ctx) {
      return Math.min(dur, Math.max(0, this.pauseOffsetSec));
    }
    const elapsed = Math.max(0, this.ctx.currentTime - this.startCtxTime);
    if (dur <= 0) return 0;
    if (this.loop) return elapsed % dur;
    return Math.min(dur, elapsed);
  }

  private getEffectiveGain(id: StemId, anySolo: boolean): number {
    const track = this.tracks.get(id);
    if (!track) return 0;

    if (this.previewSoloId) {
      return id === this.previewSoloId ? track.settings.volume : 0;
    }

    if (this.compareMode === 'original' || !this.hasStems()) {
      return id === 'original' ? (track.settings.muted ? 0 : track.settings.volume) : 0;
    }

    if (id === 'original') return 0;
    if (anySolo) {
      return track.settings.solo ? track.settings.volume : 0;
    }
    return track.settings.muted ? 0 : track.settings.volume;
  }

  private hasAnyStemSolo(): boolean {
    for (const [id, t] of this.tracks.entries()) {
      if (id !== 'original' && t.settings.solo) return true;
    }
    return false;
  }

  private syncGains(): void {
    if (!this.ctx || !this.masterGain) return;
    const anySolo = this.hasAnyStemSolo();
    const now = this.ctx.currentTime;
    for (const id of this.tracks.keys()) {
      const node = this.trackGains.get(id);
      if (node) {
        node.gain.setTargetAtTime(this.getEffectiveGain(id, anySolo), now, 0.015);
      }
    }
  }

  private stopSources(): void {
    for (const src of this.activeSources.values()) {
      try {
        src.onended = null;
        src.stop();
        src.disconnect();
      } catch {
        // already stopped
      }
    }
    this.activeSources.clear();
  }

  private startSources(offsetSec: number): void {
    const ctx = this.ensureContext();
    if (!this.masterGain) return;
    this.stopSources();

    const duration = this.getDuration();
    if (duration <= 0) return;

    const clampedOffset = this.loop
      ? ((offsetSec % duration) + duration) % duration
      : Math.max(0, Math.min(duration - 0.005, offsetSec));

    const startAt = ctx.currentTime + 0.025;
    this.startCtxTime = startAt - clampedOffset;
    this.pauseOffsetSec = clampedOffset;

    const anySolo = this.hasAnyStemSolo();
    let longestId: StemId | null = null;
    let longestDur = -1;

    for (const [id, track] of this.tracks.entries()) {
      const buf = track.processedBuffer;
      if (clampedOffset >= buf.duration && !this.loop) continue;

      let gainNode = this.trackGains.get(id);
      if (!gainNode) {
        gainNode = ctx.createGain();
        gainNode.connect(this.masterGain);
        this.trackGains.set(id, gainNode);
      }
      gainNode.gain.setValueAtTime(this.getEffectiveGain(id, anySolo), startAt);

      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = this.loop;
      if (this.loop) {
        src.loopStart = 0;
        src.loopEnd = duration;
      }
      src.connect(gainNode);
      const startOffset = this.loop ? clampedOffset % buf.duration : clampedOffset;
      src.start(startAt, startOffset);
      this.activeSources.set(id, src);

      if (buf.duration > longestDur) {
        longestDur = buf.duration;
        longestId = id;
      }
    }

    if (!this.loop && longestId) {
      const src = this.activeSources.get(longestId);
      if (src) {
        src.onended = () => {
          if (this.isPlaying && !this.loop) {
            this.isPlaying = false;
            this.pauseOffsetSec = 0;
            this.stopRaf();
            this.emitTime();
          }
        };
      }
    }

    this.isPlaying = true;
    this.startRaf();
    this.emitTime();
  }

  public play(): void {
    const dur = this.getDuration();
    if (dur <= 0) return;
    if (this.isPlaying) return;
    if (this.pauseOffsetSec >= dur - 0.02) {
      this.pauseOffsetSec = 0;
    }
    this.startSources(this.pauseOffsetSec);
  }

  public playPreviewTrack(id: StemId): void {
    if (!this.tracks.has(id)) return;
    if (this.isPlaying && this.previewSoloId === id) {
      this.pause();
      this.previewSoloId = null;
      this.syncGains();
      return;
    }
    const pos = this.getCurrentTime();
    this.previewSoloId = id;
    if (this.isPlaying) {
      this.syncGains();
      this.emitTime();
    } else {
      this.startSources(pos);
    }
  }

  public getPreviewSoloId(): StemId | null {
    return this.isPlaying ? this.previewSoloId : null;
  }

  public pause(): void {
    if (!this.isPlaying) return;
    this.pauseOffsetSec = this.getCurrentTime();
    this.isPlaying = false;
    this.stopSources();
    this.stopRaf();
    this.emitTime();
  }

  public stop(): void {
    this.isPlaying = false;
    this.previewSoloId = null;
    this.pauseOffsetSec = 0;
    this.stopSources();
    this.stopRaf();
    this.emitTime();
  }

  public seek(timeSec: number): void {
    const dur = this.getDuration();
    const clamped = Math.max(0, Math.min(dur, timeSec));
    this.pauseOffsetSec = clamped;
    if (this.isPlaying) {
      this.startSources(clamped);
    } else {
      this.emitTime();
    }
  }

  private startRaf(): void {
    this.stopRaf();
    const tick = () => {
      if (!this.isPlaying) return;
      this.emitTime();
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private stopRaf(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private emitTime(): void {
    this.onTimeUpdate?.(this.getCurrentTime(), this.isPlaying);
  }

  private getWorker(): Worker | null {
    if (typeof Worker === 'undefined') return null;
    if (!this.worker) {
      try {
        this.worker = new Worker(new URL('./pitchTempoWorker.ts', import.meta.url), {
          type: 'module',
        });
        this.worker.onmessage = (event: MessageEvent<PitchTempoWorkerResponse>) => {
          const msg = event.data;
          const pending = this.pendingWorker.get(msg.id);
          if (!pending) return;
          if (msg.type === 'progress') {
            pending.onProgress?.(msg.pct);
          } else if (msg.type === 'result') {
            this.pendingWorker.delete(msg.id);
            pending.resolve(msg.output);
          } else if (msg.type === 'error') {
            this.pendingWorker.delete(msg.id);
            pending.reject(new Error(msg.error));
          }
        };
        this.worker.onerror = (ev) => {
          for (const [, p] of this.pendingWorker.entries()) {
            p.reject(new Error(ev.message || 'Audio processing worker crashed.'));
          }
          this.pendingWorker.clear();
          this.worker?.terminate();
          this.worker = null;
        };
      } catch {
        this.worker = null;
      }
    }
    return this.worker;
  }

  private runPitchTempo(
    raw: RawAudioChannels,
    options: PitchTempoOptions,
    onProgress?: (pct: number) => void
  ): Promise<RawAudioChannels> {
    const worker = this.getWorker();
    if (!worker) {
      return Promise.resolve(processPitchAndTempo(raw, options, onProgress));
    }

    // Clone buffers before transfer so originals remain untouched
    const clonedChannels = raw.channels.map((ch) => new Float32Array(ch));
    const transfer = clonedChannels.map((ch) => ch.buffer);
    const id = ++this.workerReqSeq;

    return new Promise<RawAudioChannels>((resolve, reject) => {
      this.pendingWorker.set(id, { resolve, reject, onProgress });
      const req: PitchTempoWorkerRequest = {
        id,
        input: { sampleRate: raw.sampleRate, channels: clonedChannels },
        options,
      };
      worker.postMessage(req, transfer);
    });
  }

  public async applyPitchTempoToTrack(
    id: StemId,
    pitchSemitones: number,
    tempoPct: number,
    onProgress?: (pct: number) => void
  ): Promise<AudioBuffer | null> {
    const track = this.tracks.get(id);
    if (!track) return null;

    const clampedPitch = Math.max(-12, Math.min(12, Math.round(pitchSemitones)));
    const clampedTempo = Math.max(50, Math.min(200, Math.round(tempoPct)));
    const key = makeKey(id, clampedPitch, clampedTempo);

    track.settings.pitchSemitones = clampedPitch;
    track.settings.tempoPct = clampedTempo;

    const cached = this.bufferCache.get(key);
    if (cached) {
      track.processedBuffer = cached;
      track.processedKey = key;
      if (this.isPlaying) {
        const pos = Math.min(this.getCurrentTime(), Math.max(0, this.getDuration() - 0.02));
        this.startSources(pos);
      }
      onProgress?.(100);
      return cached;
    }

    if (clampedPitch === 0 && clampedTempo === 100) {
      track.processedBuffer = track.originalBuffer;
      track.processedKey = key;
      if (this.isPlaying) {
        this.startSources(Math.min(this.getCurrentTime(), Math.max(0, this.getDuration() - 0.02)));
      }
      onProgress?.(100);
      return track.originalBuffer;
    }

    const wasPlaying = this.isPlaying;
    const oldDur = this.getDuration() || 1;
    const normPos = this.getCurrentTime() / oldDur;

    const raw = audioBufferToRaw(track.originalBuffer);
    const processedRaw = await this.runPitchTempo(
      raw,
      { pitchSemitones: clampedPitch, tempoPct: clampedTempo },
      onProgress
    );

    const ctx = this.ensureContext();
    const outBuffer = rawToAudioBuffer(ctx, processedRaw);
    this.bufferCache.set(key, outBuffer);

    // Keep cache bounded to avoid excessive memory on long tracks
    if (this.bufferCache.size > 24) {
      for (const oldKey of this.bufferCache.keys()) {
        if (!oldKey.endsWith(':0.0:100') && oldKey !== key) {
          this.bufferCache.delete(oldKey);
          break;
        }
      }
    }

    track.processedBuffer = outBuffer;
    track.processedKey = key;

    if (wasPlaying) {
      const nextPos = normPos * (this.getDuration() || 0);
      this.startSources(nextPos);
    } else {
      this.pauseOffsetSec = normPos * (this.getDuration() || 0);
      this.emitTime();
    }

    return outBuffer;
  }

  public async applyPitchTempoToAll(
    pitchSemitones: number,
    tempoPct: number,
    onProgress?: (label: string, pct: number) => void
  ): Promise<void> {
    const targets: StemId[] = this.hasStems()
      ? this.getTrackIds(true)
      : ['original'];
    for (let i = 0; i < targets.length; i++) {
      const id = targets[i];
      const track = this.tracks.get(id);
      if (!track) continue;
      await this.applyPitchTempoToTrack(id, pitchSemitones, tempoPct, (pct) => {
        onProgress?.(track.label, pct);
      });
    }
  }

  public resetAllToOriginal(): void {
    const wasPlaying = this.isPlaying;
    const prevNorm = this.getDuration() > 0 ? this.getCurrentTime() / this.getDuration() : 0;

    for (const track of this.tracks.values()) {
      track.settings = { ...DEFAULT_TRACK_SETTINGS };
      track.processedBuffer = track.originalBuffer;
      track.processedKey = makeKey(track.id, 0, 100);
    }
    this.masterVolume = 1;
    this.previewSoloId = null;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(1, this.ctx.currentTime, 0.015);
    }
    if (this.hasStems()) {
      this.compareMode = 'mix';
    } else {
      this.compareMode = 'original';
    }

    const nextDur = this.getDuration();
    this.pauseOffsetSec = prevNorm * nextDur;
    if (wasPlaying) {
      this.startSources(this.pauseOffsetSec);
    } else {
      this.syncGains();
      this.emitTime();
    }
  }

  public getTrackRawForExport(id: StemId): RawAudioChannels | null {
    const track = this.tracks.get(id);
    if (!track) return null;
    return audioBufferToRaw(track.processedBuffer);
  }

  public getOriginalRawForExport(id: StemId): RawAudioChannels | null {
    const track = this.tracks.get(id);
    if (!track) return null;
    return audioBufferToRaw(track.originalBuffer);
  }

  public getCombinedMixRawForExport(): RawAudioChannels | null {
    if (!this.hasStems()) {
      const orig = this.tracks.get('original');
      return orig ? audioBufferToRaw(orig.processedBuffer) : null;
    }

    const anySolo = this.hasAnyStemSolo();
    const active: Array<{ audio: RawAudioChannels; gain: number }> = [];
    for (const [id, track] of this.tracks.entries()) {
      if (id === 'original') continue;
      const gain = anySolo
        ? track.settings.solo
          ? track.settings.volume
          : 0
        : track.settings.muted
          ? 0
          : track.settings.volume;
      if (gain <= 0.0001) continue;
      active.push({
        audio: audioBufferToRaw(track.processedBuffer),
        gain,
      });
    }

    if (active.length === 0) return null;
    return mixRawStems(active, this.masterVolume);
  }

  private clearCacheForTrack(id: StemId): void {
    for (const k of this.bufferCache.keys()) {
      if (k.startsWith(`${id}:`)) this.bufferCache.delete(k);
    }
  }

  public dispose(): void {
    this.stop();
    this.worker?.terminate();
    this.worker = null;
    this.pendingWorker.clear();
    this.trackGains.clear();
    this.tracks.clear();
    this.bufferCache.clear();
    if (this.ctx && this.ctx.state !== 'closed') {
      void this.ctx.close();
    }
    this.ctx = null;
    this.masterGain = null;
  }
}

export function computeBufferPeaks(buffer: AudioBuffer, bars = 420): number[] {
  const numCh = buffer.numberOfChannels;
  const len = buffer.length;
  if (len === 0 || numCh === 0) return new Array(bars).fill(0);

  const blockSize = Math.max(1, Math.floor(len / bars));
  const peaks: number[] = new Array(bars).fill(0);
  const channels: Float32Array[] = [];
  for (let c = 0; c < Math.min(2, numCh); c++) {
    channels.push(buffer.getChannelData(c));
  }

  let globalMax = 0.001;
  for (let i = 0; i < bars; i++) {
    const start = i * blockSize;
    const end = Math.min(len, start + blockSize);
    const step = Math.max(1, Math.floor((end - start) / 256));
    let localPeak = 0;
    for (let s = start; s < end; s += step) {
      let sumAbs = 0;
      for (let c = 0; c < channels.length; c++) {
        sumAbs += Math.abs(channels[c][s]);
      }
      const val = sumAbs / channels.length;
      if (val > localPeak) localPeak = val;
    }
    peaks[i] = localPeak;
    if (localPeak > globalMax) globalMax = localPeak;
  }

  const inv = 1 / globalMax;
  for (let i = 0; i < bars; i++) {
    peaks[i] = Math.min(1, peaks[i] * inv);
  }
  return peaks;
}
