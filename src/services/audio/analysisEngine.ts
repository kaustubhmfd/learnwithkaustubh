/**
 * Public Audio Analysis facade for Learn With Kaustubh.
 *
 * - Reuses a single shared AudioContext for decoding (prevents AudioContext leaks).
 * - Copies channel data into transferable Float32Arrays and offloads all heavy
 *   DSP work (HPSS, HPCP Key Finder, SuperFlux/DP BPM Tracker, Meter Engine) to
 *   a dedicated Web Worker so the main UI thread never freezes.
 * - Falls back seamlessly to direct dspCore execution when Web Workers are
 *   unavailable (e.g. Node benchmark scripts or restricted environments).
 * - Both uploaded files and microphone recordings run through the exact same pipeline.
 */

import {
  AnalysisCoverageMode,
  AnalysisOptions,
  AnalysisRange,
  AudioChannelData,
  BpmAnalysisResult,
  COMMON_TIME_SIGNATURES,
  DEFAULT_MAX_ANALYSIS_DURATION_SEC,
  KeyAnalysisResult,
  TimeSignatureAnalysisResult,
  analyzeBpmCore,
  analyzeMusicalKeyCore,
  analyzeTimeSignatureCore,
  buildScaleSuggestions,
  evaluateTimeSignature,
  formatKeyName,
  formatPitchName,
  getRelativeKey,
} from './dspCore';
import { SCALE_TEMPLATES } from '../../theory/scales';
import type { WorkerRequestMessage, WorkerResponseMessage } from './analysisWorker';

export type {
  AnalysisCoverageMode,
  AnalysisOptions,
  AnalysisRange,
  AudioChannelData,
  BpmAnalysisResult,
  BpmCandidate,
  KeyAnalysisResult,
  KeyCandidate,
  ScaleCompatibility,
  ScaleSuggestion,
  TempoSegment,
  TimeSignatureAnalysisResult,
  TimeSignatureCandidate,
  TimeSignatureSpec,
} from './dspCore';

export { formatCharacteristicNote } from './scaleSuggestions';

export {
  COMMON_TIME_SIGNATURES,
  DEFAULT_MAX_ANALYSIS_DURATION_SEC,
  evaluateTimeSignature,
  formatKeyName,
  formatPitchName,
  getRelativeKey,
};

// Shared singleton AudioContext for file/recording decoding (never spawn & leak per upload)
let sharedDecodeCtx: AudioContext | null = null;

function getSharedDecodeContext(): AudioContext {
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) {
    throw new Error('Your browser does not support Web Audio decoding.');
  }
  if (!sharedDecodeCtx || sharedDecodeCtx.state === 'closed') {
    sharedDecodeCtx = new AudioCtx();
  }
  return sharedDecodeCtx;
}

/**
 * Decodes an uploaded or recorded audio Blob/File locally via a reused Web Audio context.
 */
export async function decodeAudioFile(file: Blob): Promise<AudioBuffer> {
  if (!file || file.size === 0) {
    throw new Error('The selected audio file is empty. Please choose a valid recording.');
  }
  const arrayBuffer = await file.arrayBuffer();
  if (arrayBuffer.byteLength === 0) {
    throw new Error('The selected audio file contains no readable data.');
  }
  const ctx = getSharedDecodeContext();
  if (ctx.state === 'suspended') {
    await ctx.resume().catch(() => {});
  }
  try {
    // Pass a defensive copy because decodeAudioData detaches the input ArrayBuffer
    const decoded = await ctx.decodeAudioData(arrayBuffer.slice(0));
    if (
      !decoded ||
      decoded.numberOfChannels < 1 ||
      decoded.length === 0 ||
      !Number.isFinite(decoded.sampleRate) ||
      decoded.sampleRate <= 0 ||
      !Number.isFinite(decoded.duration) ||
      decoded.duration <= 0
    ) {
      throw new Error('Decoded audio buffer is empty or invalid.');
    }
    return decoded;
  } catch {
    throw new Error(
      'Unable to decode this audio file. Please upload a valid MP3, WAV, M4A, OGG, or FLAC recording.'
    );
  }
}

/**
 * Computes normalized waveform peak bars (0..1) for visual waveform rendering.
 */
export function computeWaveformPeaks(buffer: AudioBuffer, bucketCount = 480): number[] {
  const ch0 = buffer.getChannelData(0);
  const ch1 = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : null;
  const totalSamples = ch0.length;
  if (totalSamples === 0 || bucketCount <= 0) return [];

  const samplesPerBucket = Math.max(1, Math.floor(totalSamples / bucketCount));
  const peaks: number[] = new Array(bucketCount);
  let maxPeak = 0;

  for (let i = 0; i < bucketCount; i++) {
    const start = i * samplesPerBucket;
    const end = Math.min(totalSamples, start + samplesPerBucket);
    const step = Math.max(1, Math.floor((end - start) / 128));
    let bucketPeak = 0;
    for (let j = start; j < end; j += step) {
      const s = ch1 ? 0.5 * (Math.abs(ch0[j]) + Math.abs(ch1[j])) : Math.abs(ch0[j]);
      if (s > bucketPeak) bucketPeak = s;
    }
    peaks[i] = bucketPeak;
    if (bucketPeak > maxPeak) maxPeak = bucketPeak;
  }

  if (maxPeak > 1e-6) {
    for (let i = 0; i < bucketCount; i++) {
      peaks[i] = peaks[i] / maxPeak;
    }
  }
  return peaks;
}

/**
 * Extracts defensive copied Float32Array channel buffers so transferring to the
 * Web Worker never detaches or corrupts the live AudioBuffer used for playback.
 * Applies ITU-R style stereo fold-down when given >2 channels (e.g. 5.1 AAC/FLAC)
 * so center vocals and bass are never silently dropped.
 */
function cloneChannelData(buffer: AudioBuffer): {
  audio: AudioChannelData;
  transfer: ArrayBuffer[];
} {
  const numCh = buffer.numberOfChannels;
  const len = buffer.length;
  const channels: Float32Array[] = [];
  const transfer: ArrayBuffer[] = [];

  if (numCh <= 2) {
    for (let c = 0; c < numCh; c++) {
      const copy = new Float32Array(buffer.getChannelData(c));
      channels.push(copy);
      transfer.push(copy.buffer);
    }
  } else {
    // ITU-R BS.775 fold-down for 5.1 / 7.1 / multichannel sources:
    // L' = L + 0.707*C + 0.707*Ls (+ 0.5*LFE), R' = R + 0.707*C + 0.707*Rs (+ 0.5*LFE)
    const outL = new Float32Array(len);
    const outR = new Float32Array(len);
    const chL = buffer.getChannelData(0);
    const chR = buffer.getChannelData(1);
    const chC = buffer.getChannelData(2);
    const chLfe = numCh > 3 ? buffer.getChannelData(3) : null;
    const chLs = numCh > 4 ? buffer.getChannelData(4) : null;
    const chRs = numCh > 5 ? buffer.getChannelData(5) : null;
    const invSqrt2 = Math.SQRT1_2;

    for (let i = 0; i < len; i++) {
      let l = chL[i] + invSqrt2 * chC[i];
      let r = chR[i] + invSqrt2 * chC[i];
      if (chLfe) {
        l += 0.35 * chLfe[i];
        r += 0.35 * chLfe[i];
      }
      if (chLs) l += invSqrt2 * chLs[i];
      if (chRs) r += invSqrt2 * chRs[i];
      for (let c = 6; c < numCh; c++) {
        const extra = buffer.getChannelData(c)[i] * 0.5;
        if (c % 2 === 0) l += extra;
        else r += extra;
      }
      outL[i] = l;
      outR[i] = r;
    }
    // Gentle peak safety scaling so surround fold-down never clips downstream
    let maxAbs = 0;
    for (let i = 0; i < len; i++) {
      const aL = Math.abs(outL[i]);
      const aR = Math.abs(outR[i]);
      if (aL > maxAbs) maxAbs = aL;
      if (aR > maxAbs) maxAbs = aR;
    }
    if (maxAbs > 1.0) {
      const inv = 1 / maxAbs;
      for (let i = 0; i < len; i++) {
        outL[i] *= inv;
        outR[i] *= inv;
      }
    }
    channels.push(outL, outR);
    transfer.push(outL.buffer, outR.buffer);
  }

  return {
    audio: {
      sampleRate: buffer.sampleRate,
      channels,
      durationSec: buffer.duration,
    },
    transfer,
  };
}

let workerInstance: Worker | null = null;
let workerFailed = false;
let nextRequestId = 1;
let analysisEpoch = 0;

interface PendingJob {
  epoch: number;
  resolve: (value: unknown) => void;
  reject: (err: Error) => void;
  onProgress?: (pct: number) => void;
  timer: ReturnType<typeof setTimeout>;
}

const pendingJobs = new Map<number, PendingJob>();

/**
 * Cancels all in-flight analysis jobs (e.g. when a new audio file is uploaded or cleared)
 * so stale Worker results can NEVER leak into or overwrite the newly loaded track.
 */
export function cancelPendingAnalyses(): void {
  analysisEpoch++;
  for (const [, job] of pendingJobs.entries()) {
    clearTimeout(job.timer);
    job.reject(new DOMException('Analysis cancelled because audio changed.', 'AbortError'));
  }
  pendingJobs.clear();
  if (workerInstance) {
    try {
      workerInstance.terminate();
    } catch {
      // ignore termination failure
    }
    workerInstance = null;
  }
}

function getAnalysisWorker(): Worker | null {
  if (workerFailed || typeof Worker === 'undefined') return null;
  if (workerInstance) return workerInstance;

  try {
    const w = new Worker(new URL('./analysisWorker.ts', import.meta.url), {
      type: 'module',
    });
    w.onmessage = (event: MessageEvent<WorkerResponseMessage>) => {
      const msg = event.data;
      const job = pendingJobs.get(msg.id);
      if (!job) return;
      if (job.epoch !== analysisEpoch) {
        clearTimeout(job.timer);
        pendingJobs.delete(msg.id);
        return;
      }

      if (msg.type === 'progress') {
        job.onProgress?.(msg.pct);
      } else if (msg.type === 'result') {
        clearTimeout(job.timer);
        pendingJobs.delete(msg.id);
        job.resolve(msg.payload);
      } else {
        clearTimeout(job.timer);
        pendingJobs.delete(msg.id);
        job.reject(new Error(msg.error));
      }
    };
    w.onerror = () => {
      workerFailed = true;
      workerInstance = null;
      for (const [, job] of pendingJobs.entries()) {
        clearTimeout(job.timer);
        job.reject(new Error('Background audio worker interrupted.'));
      }
      pendingJobs.clear();
    };
    workerInstance = w;
    return w;
  } catch {
    workerFailed = true;
    return null;
  }
}

function isAbortError(err: unknown): boolean {
  return err instanceof DOMException && err.name === 'AbortError';
}

async function runTask<T>(
  task: 'key' | 'bpm' | 'timesig',
  buffer: AudioBuffer,
  range?: AnalysisRange,
  onProgress?: (pct: number) => void,
  options?: AnalysisOptions
): Promise<T> {
  const myEpoch = analysisEpoch;
  const worker = getAnalysisWorker();
  if (worker) {
    try {
      const { audio, transfer } = cloneChannelData(buffer);
      const id = nextRequestId++;
      const result = await new Promise<T>((resolve, reject) => {
        const timer = setTimeout(() => {
          pendingJobs.delete(id);
          reject(new Error('Audio analysis timed out. Please try a shorter section.'));
        }, 90000);

        pendingJobs.set(id, {
          epoch: myEpoch,
          resolve: (val) => resolve(val as T),
          reject,
          onProgress,
          timer,
        });

        const msg: WorkerRequestMessage = { id, task, audio, range, options };
        worker.postMessage(msg, transfer);
      });

      if (myEpoch !== analysisEpoch) {
        throw new DOMException('Analysis cancelled because audio changed.', 'AbortError');
      }

      // The Web Worker runs in an isolated global scope where Firestore-hydrated
      // SCALE_TEMPLATES is empty. Compute scaleSuggestions on the main thread
      // using the live catalog without altering any key detection output.
      if (task === 'key') {
        const keyRes = result as KeyAnalysisResult;
        if (keyRes.scaleSuggestions.length === 0 && SCALE_TEMPLATES.length > 0) {
          return {
            ...keyRes,
            scaleSuggestions: buildScaleSuggestions(
              keyRes.primary.rootPc,
              keyRes.primary.mode,
              keyRes.chroma
            ),
          } as T;
        }
      }
      return result;
    } catch (err) {
      // Never swallow cancellation errors or silently rerun DSP on a replaced track!
      if (isAbortError(err) || myEpoch !== analysisEpoch) {
        throw err;
      }
      // Fall back cleanly if Worker failed to load in this browser context
    }
  }

  if (myEpoch !== analysisEpoch) {
    throw new DOMException('Analysis cancelled because audio changed.', 'AbortError');
  }

  const { audio } = cloneChannelData(buffer);
  if (task === 'key') return analyzeMusicalKeyCore(audio, range, onProgress, options) as T;
  if (task === 'bpm') return analyzeBpmCore(audio, range, onProgress, options) as T;
  return analyzeTimeSignatureCore(audio, range, onProgress, options) as T;
}

export async function analyzeMusicalKey(
  buffer: AudioBuffer,
  range?: AnalysisRange,
  onProgress?: (pct: number) => void,
  options?: AnalysisOptions
): Promise<KeyAnalysisResult> {
  return runTask<KeyAnalysisResult>('key', buffer, range, onProgress, options);
}

export async function analyzeBpm(
  buffer: AudioBuffer,
  range?: AnalysisRange,
  onProgress?: (pct: number) => void,
  options?: AnalysisOptions
): Promise<BpmAnalysisResult> {
  return runTask<BpmAnalysisResult>('bpm', buffer, range, onProgress, options);
}

export async function analyzeTimeSignature(
  buffer: AudioBuffer,
  range?: AnalysisRange,
  onProgress?: (pct: number) => void,
  options?: AnalysisOptions
): Promise<TimeSignatureAnalysisResult> {
  return runTask<TimeSignatureAnalysisResult>('timesig', buffer, range, onProgress, options);
}
