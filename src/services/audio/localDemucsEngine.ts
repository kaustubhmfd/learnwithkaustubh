/**
 * Zero-configuration, 100% browser-based AI audio source separation engine.
 *
 * Uses Meta HTDemucs v4 (`htdemucs_embedded.onnx`, MIT License) running locally
 * on the user's device via ONNX Runtime Web (`onnxruntime-web`):
 *   - WebGPU acceleration when available (fast on modern Chrome/Edge/Safari GPUs)
 *   - WebAssembly (WASM) automatic fallback when WebGPU is unavailable or fails
 *   - Browser Cache API stores the ~172 MB model after its first download so
 *     repeat runs load instantaneously offline without re-downloading
 *   - Zero API keys, zero Replicate credentials, zero environment variables,
 *     and audio files never leave the user's device during separation.
 */

import { CONSTANTS, DemucsProcessor } from 'demucs-web';
import type { DemucsSeparationOutput } from 'demucs-web';
import { resampleCubic } from './pitchTempoProcessor';
import type { SeparationMode } from '../firebase/stemJobsService';

export type LocalExecutionBackend = 'webgpu' | 'wasm';

export interface LocalSeparationStem {
  id: 'vocals' | 'instrumental' | 'drums' | 'bass' | 'other';
  label: string;
  buffer: AudioBuffer;
}

export interface LocalSeparationProgress {
  phase: 'checking' | 'downloading' | 'initializing' | 'separating' | 'finalizing';
  pct: number; // 0..100
  message: string;
  loadedBytes?: number;
  totalBytes?: number;
  currentSegment?: number;
  totalSegments?: number;
  backend?: LocalExecutionBackend;
}

const ORT_VERSION = '1.31.1';
const ORT_WASM_CDN = `https://cdn.jsdelivr.net/npm/onnxruntime-web@${ORT_VERSION}/dist/`;
const MODEL_CACHE_NAME = 'lwk-demucs-model-v1';
const MODEL_URL = CONSTANTS.DEFAULT_MODEL_URL;
const MODEL_APPROX_BYTES = 180534758; // ~172.2 MB

let cachedModelBuffer: ArrayBuffer | null = null;
let activeProcessor: DemucsProcessor | null = null;
let activeBackend: LocalExecutionBackend | null = null;

/**
 * Checks whether the browser supports a usable WebGPU adapter.
 */
export async function detectWebGpuSupport(): Promise<boolean> {
  if (typeof navigator === 'undefined') return false;
  const gpu = (navigator as Navigator & { gpu?: { requestAdapter: () => Promise<unknown> } }).gpu;
  if (!gpu || typeof gpu.requestAdapter !== 'function') return false;
  try {
    const adapter = await gpu.requestAdapter();
    return Boolean(adapter);
  } catch {
    return false;
  }
}

/**
 * Returns true if the ~172 MB HTDemucs ONNX weights are already cached locally.
 */
export async function isDemucsModelCached(): Promise<boolean> {
  if (cachedModelBuffer) return true;
  if (typeof caches === 'undefined') return false;
  try {
    const cache = await caches.open(MODEL_CACHE_NAME);
    const match = await cache.match(MODEL_URL);
    return Boolean(match);
  } catch {
    return false;
  }
}

/**
 * Removes the cached HTDemucs ONNX model from browser storage and memory.
 */
export async function clearCachedDemucsModel(): Promise<void> {
  cachedModelBuffer = null;
  activeProcessor = null;
  activeBackend = null;
  if (typeof caches !== 'undefined') {
    try {
      await caches.delete(MODEL_CACHE_NAME);
    } catch {
      // ignore storage errors
    }
  }
}

/**
 * Queries Express solely to check whether server-side ffmpeg MP3 export is available.
 * Never throws; returns false cleanly if offline or static-only.
 */
export async function checkMp3ExportAvailable(): Promise<boolean> {
  try {
    const res = await fetch('/api/stems/status', {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return false;
    const data = (await res.json()) as { ffmpegMp3Available?: boolean };
    return Boolean(data.ffmpegMp3Available);
  } catch {
    return false;
  }
}

/**
 * Downloads (or reads from browser Cache API) the HTDemucs ONNX model weights.
 */
async function loadModelBuffer(
  onProgress: (p: LocalSeparationProgress) => void,
  signal?: AbortSignal
): Promise<ArrayBuffer> {
  if (cachedModelBuffer) return cachedModelBuffer;

  // 1. Check Cache API first for instant repeat runs
  if (typeof caches !== 'undefined') {
    try {
      const cache = await caches.open(MODEL_CACHE_NAME);
      const cached = await cache.match(MODEL_URL);
      if (cached) {
        onProgress({
          phase: 'initializing',
          pct: 18,
          message: 'Loading cached Meta HTDemucs v4 model from browser storage...',
        });
        const buf = await cached.arrayBuffer();
        if (buf.byteLength > 100_000_000) {
          cachedModelBuffer = buf;
          return buf;
        }
      }
    } catch {
      // proceed to network download
    }
  }

  // 2. Download once from Hugging Face public CDN (MIT License, CORS `*`, no API key)
  onProgress({
    phase: 'downloading',
    pct: 2,
    message: 'Downloading Meta HTDemucs v4 AI model (one-time ~172 MB)...',
    loadedBytes: 0,
    totalBytes: MODEL_APPROX_BYTES,
  });

  const res = await fetch(MODEL_URL, { signal, mode: 'cors' });
  if (!res.ok || !res.body) {
    throw new Error(
      `Failed to download the HTDemucs browser model (HTTP ${res.status}). Check your internet connection and try again.`
    );
  }

  const contentLengthHeader = res.headers.get('content-length');
  const totalBytes = contentLengthHeader ? parseInt(contentLengthHeader, 10) : MODEL_APPROX_BYTES;
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let loadedBytes = 0;

  while (true) {
    if (signal?.aborted) {
      await reader.cancel().catch(() => undefined);
      throw new DOMException('Model download cancelled.', 'AbortError');
    }
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    loadedBytes += value.byteLength;
    const ratio = totalBytes > 0 ? Math.min(1, loadedBytes / totalBytes) : 0;
    onProgress({
      phase: 'downloading',
      pct: Math.round(2 + ratio * 38),
      message: `Downloading Meta HTDemucs v4 model (${(loadedBytes / (1024 * 1024)).toFixed(1)} / ${(totalBytes / (1024 * 1024)).toFixed(1)} MB)...`,
      loadedBytes,
      totalBytes,
    });
  }

  const combined = new Uint8Array(loadedBytes);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }

  // Cache for offline/instant subsequent visits (best-effort; storage quotas vary)
  if (typeof caches !== 'undefined') {
    try {
      const cache = await caches.open(MODEL_CACHE_NAME);
      await cache.put(
        MODEL_URL,
        new Response(combined.slice().buffer, {
          headers: {
            'Content-Type': 'application/octet-stream',
            'Content-Length': String(combined.byteLength),
          },
        })
      );
    } catch {
      // quota exceeded or private browsing — model still works for this session
    }
  }

  cachedModelBuffer = combined.buffer;
  return combined.buffer;
}

async function getOrInitProcessor(
  modelBuffer: ArrayBuffer,
  onProgress: (p: LocalSeparationProgress) => void
): Promise<{ processor: DemucsProcessor; backend: LocalExecutionBackend }> {
  if (activeProcessor && activeBackend) {
    return { processor: activeProcessor, backend: activeBackend };
  }

  const ortModule = await import('onnxruntime-web');
  const ort = (ortModule.default ?? ortModule) as typeof import('onnxruntime-web');

  // Configure WASM runtime cleanly for browser/iframe compatibility
  ort.env.wasm.wasmPaths = ORT_WASM_CDN;
  ort.env.wasm.proxy = false;
  // Multi-threaded WASM requires crossOriginIsolated (SharedArrayBuffer); keep 1 thread safely otherwise
  const canThread = typeof self !== 'undefined' && Boolean(self.crossOriginIsolated);
  ort.env.wasm.numThreads = canThread
    ? Math.min(4, typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 2 : 2)
    : 1;

  const hasWebGpu = await detectWebGpuSupport();
  const tryOrder: LocalExecutionBackend[] = hasWebGpu ? ['webgpu', 'wasm'] : ['wasm'];

  let lastErr: unknown = null;
  for (const candidate of tryOrder) {
    try {
      onProgress({
        phase: 'initializing',
        pct: 44,
        message:
          candidate === 'webgpu'
            ? 'Initializing HTDemucs v4 on WebGPU...'
            : 'Initializing HTDemucs v4 on WebAssembly (CPU)...',
        backend: candidate,
      });

      const processor = new DemucsProcessor({
        ort,
        sessionOptions: {
          executionProviders: [candidate],
          graphOptimizationLevel: 'basic',
        },
      });

      await processor.loadModel(modelBuffer.slice(0));
      activeProcessor = processor;
      activeBackend = candidate;
      return { processor, backend: candidate };
    } catch (err) {
      lastErr = err;
      // If WebGPU fails to compile shaders or allocates too much VRAM, transparently fall back to WASM
      activeProcessor = null;
      activeBackend = null;
    }
  }

  throw new Error(
    lastErr instanceof Error
      ? `Unable to initialize local AI runtime: ${lastErr.message}`
      : 'Unable to initialize WebGPU or WebAssembly runtime in this browser.'
  );
}

/**
 * Converts any decoded AudioBuffer into 44.1 kHz stereo Float32Arrays expected by HTDemucs.
 */
function prepareStereo44100(buffer: AudioBuffer): {
  left: Float32Array;
  right: Float32Array;
  originalLengthAt44k: number;
} {
  const srcL = buffer.getChannelData(0);
  const srcR = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : srcL;

  const targetSr = CONSTANTS.SAMPLE_RATE; // 44100
  const targetLen =
    buffer.sampleRate === targetSr
      ? srcL.length
      : Math.max(1, Math.round((srcL.length * targetSr) / buffer.sampleRate));

  const resampled =
    buffer.sampleRate === targetSr
      ? [new Float32Array(srcL), new Float32Array(srcR)]
      : resampleCubic([srcL, srcR], targetLen);

  // Guard against demucs-web short-clip edge case (< 7.8s => 343980 samples)
  const minLen = CONSTANTS.TRAINING_SAMPLES;
  if (resampled[0].length < minLen) {
    const padL = new Float32Array(minLen);
    const padR = new Float32Array(minLen);
    padL.set(resampled[0]);
    padR.set(resampled[1]);
    return { left: padL, right: padR, originalLengthAt44k: resampled[0].length };
  }

  return { left: resampled[0], right: resampled[1], originalLengthAt44k: resampled[0].length };
}

function stereoToAudioBuffer(
  ctx: AudioContext,
  left: Float32Array,
  right: Float32Array,
  trimLength: number
): AudioBuffer {
  const len = Math.max(1, Math.min(trimLength, left.length));
  const out = ctx.createBuffer(2, len, CONSTANTS.SAMPLE_RATE);
  const L = new Float32Array(len);
  const R = new Float32Array(len);
  for (let i = 0; i < len; i++) {
    let lv = left[i];
    let rv = right[i];
    if (!Number.isFinite(lv)) lv = 0;
    if (!Number.isFinite(rv)) rv = 0;
    if (lv > 1) lv = 1;
    else if (lv < -1) lv = -1;
    if (rv > 1) rv = 1;
    else if (rv < -1) rv = -1;
    L[i] = lv;
    R[i] = rv;
  }
  out.copyToChannel(L, 0);
  out.copyToChannel(R, 1);
  return out;
}

/**
 * Runs genuine Meta HTDemucs v4 stem separation locally in the browser (zero API keys).
 */
export async function separateAudioLocally(options: {
  audioBuffer: AudioBuffer;
  mode: SeparationMode;
  audioCtx: AudioContext;
  onProgress: (p: LocalSeparationProgress) => void;
  signal?: AbortSignal;
}): Promise<{ stems: LocalSeparationStem[]; backend: LocalExecutionBackend }> {
  const { audioBuffer, mode, audioCtx, onProgress, signal } = options;

  onProgress({
    phase: 'checking',
    pct: 1,
    message: 'Checking WebGPU availability and local model cache...',
  });

  const modelBuffer = await loadModelBuffer(onProgress, signal);
  if (signal?.aborted) {
    throw new DOMException('Separation cancelled.', 'AbortError');
  }

  const init = await getOrInitProcessor(modelBuffer, onProgress);
  const { left, right, originalLengthAt44k } = prepareStereo44100(audioBuffer);

  // Build fresh processor instance per run so progress callback stays bound cleanly
  const ortModule = await import('onnxruntime-web');
  const ort = (ortModule.default ?? ortModule) as typeof import('onnxruntime-web');
  const runner = init.processor as DemucsProcessor & {
    onProgress: (ev: { progress: number; currentSegment: number; totalSegments: number }) => void;
  };
  runner.onProgress = (ev) => {
    const pct = Math.min(96, Math.round(48 + ev.progress * 48));
    onProgress({
      phase: 'separating',
      pct,
      message: `Separating stems locally on ${init.backend.toUpperCase()} (segment ${ev.currentSegment} of ${ev.totalSegments})...`,
      currentSegment: ev.currentSegment,
      totalSegments: ev.totalSegments,
      backend: init.backend,
    });
  };

  let rawOutput: DemucsSeparationOutput;
  try {
    onProgress({
      phase: 'separating',
      pct: 48,
      message: `Starting HTDemucs v4 separation on ${init.backend.toUpperCase()}...`,
      backend: init.backend,
    });
    rawOutput = await init.processor.separate(left, right);
  } catch (err) {
    // If WebGPU inference crashed mid-run (e.g. VRAM limit), automatically retry on WASM once
    if (init.backend === 'webgpu') {
      activeProcessor = null;
      activeBackend = null;
      onProgress({
        phase: 'initializing',
        pct: 45,
        message: 'WebGPU ran out of memory — switching automatically to WebAssembly (CPU)...',
        backend: 'wasm',
      });
      const fallback = new DemucsProcessor({
        ort,
        sessionOptions: {
          executionProviders: ['wasm'],
          graphOptimizationLevel: 'basic',
        },
        onProgress: (ev) => {
          const pct = Math.min(96, Math.round(48 + ev.progress * 48));
          onProgress({
            phase: 'separating',
            pct,
            message: `Separating stems locally on WASM (segment ${ev.currentSegment} of ${ev.totalSegments})...`,
            currentSegment: ev.currentSegment,
            totalSegments: ev.totalSegments,
            backend: 'wasm',
          });
        },
      });
      await fallback.loadModel(modelBuffer.slice(0));
      activeProcessor = fallback;
      activeBackend = 'wasm';
      rawOutput = await fallback.separate(left, right);
      init.backend = 'wasm';
    } else {
      throw err;
    }
  }

  onProgress({
    phase: 'finalizing',
    pct: 98,
    message: 'Assembling stereo stems...',
    backend: init.backend,
  });

  if (mode === 'two_stem') {
    const instL = new Float32Array(originalLengthAt44k);
    const instR = new Float32Array(originalLengthAt44k);
    for (let i = 0; i < originalLengthAt44k; i++) {
      instL[i] =
        rawOutput.drums.left[i] + rawOutput.bass.left[i] + rawOutput.other.left[i];
      instR[i] =
        rawOutput.drums.right[i] + rawOutput.bass.right[i] + rawOutput.other.right[i];
    }
    const stems: LocalSeparationStem[] = [
      {
        id: 'vocals',
        label: 'Vocals',
        buffer: stereoToAudioBuffer(
          audioCtx,
          rawOutput.vocals.left,
          rawOutput.vocals.right,
          originalLengthAt44k
        ),
      },
      {
        id: 'instrumental',
        label: 'Instrumental',
        buffer: stereoToAudioBuffer(audioCtx, instL, instR, originalLengthAt44k),
      },
    ];
    return { stems, backend: init.backend };
  }

  const stems: LocalSeparationStem[] = [
    {
      id: 'vocals',
      label: 'Vocals',
      buffer: stereoToAudioBuffer(
        audioCtx,
        rawOutput.vocals.left,
        rawOutput.vocals.right,
        originalLengthAt44k
      ),
    },
    {
      id: 'drums',
      label: 'Drums',
      buffer: stereoToAudioBuffer(
        audioCtx,
        rawOutput.drums.left,
        rawOutput.drums.right,
        originalLengthAt44k
      ),
    },
    {
      id: 'bass',
      label: 'Bass',
      buffer: stereoToAudioBuffer(
        audioCtx,
        rawOutput.bass.left,
        rawOutput.bass.right,
        originalLengthAt44k
      ),
    },
    {
      id: 'other',
      label: 'Other Instruments',
      buffer: stereoToAudioBuffer(
        audioCtx,
        rawOutput.other.left,
        rawOutput.other.right,
        originalLengthAt44k
      ),
    },
  ];
  return { stems, backend: init.backend };
}
