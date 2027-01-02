/// <reference lib="webworker" />
/**
 * Dedicated Web Worker executing pure MIR DSP analysis off the main UI thread.
 */
import {
  AnalysisOptions,
  AnalysisRange,
  AudioChannelData,
  analyzeBpmCore,
  analyzeMusicalKeyCore,
  analyzeTimeSignatureCore,
} from './dspCore';

export type WorkerRequestMessage = {
  id: number;
  task: 'key' | 'bpm' | 'timesig';
  audio: AudioChannelData;
  range?: AnalysisRange;
  options?: AnalysisOptions;
};

export type WorkerResponseMessage =
  | { id: number; type: 'progress'; pct: number }
  | { id: number; type: 'result'; payload: unknown }
  | { id: number; type: 'error'; error: string };

const ctx: DedicatedWorkerGlobalScope = self as unknown as DedicatedWorkerGlobalScope;

ctx.onmessage = (event: MessageEvent<WorkerRequestMessage>) => {
  const { id, task, audio, range, options } = event.data;
  const onProgress = (pct: number) => {
    const msg: WorkerResponseMessage = { id, type: 'progress', pct };
    ctx.postMessage(msg);
  };

  try {
    let payload: unknown;
    if (task === 'key') {
      payload = analyzeMusicalKeyCore(audio, range, onProgress, options);
    } else if (task === 'bpm') {
      payload = analyzeBpmCore(audio, range, onProgress, options);
    } else {
      payload = analyzeTimeSignatureCore(audio, range, onProgress, options);
    }
    const msg: WorkerResponseMessage = { id, type: 'result', payload };
    ctx.postMessage(msg);
  } catch (err) {
    const msg: WorkerResponseMessage = {
      id,
      type: 'error',
      error: err instanceof Error ? err.message : 'Audio analysis failed.',
    };
    ctx.postMessage(msg);
  }
};
