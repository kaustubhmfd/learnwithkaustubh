/// <reference lib="webworker" />
/**
 * Dedicated Web Worker executing WSOLA time-stretching & pitch-shifting off the UI thread.
 */
import {
  PitchTempoOptions,
  RawAudioChannels,
  processPitchAndTempo,
} from './pitchTempoProcessor';

export interface PitchTempoWorkerRequest {
  id: number;
  input: RawAudioChannels;
  options: PitchTempoOptions;
}

export type PitchTempoWorkerResponse =
  | { id: number; type: 'progress'; pct: number }
  | { id: number; type: 'result'; output: RawAudioChannels }
  | { id: number; type: 'error'; error: string };

const ctx: DedicatedWorkerGlobalScope = self as unknown as DedicatedWorkerGlobalScope;

ctx.onmessage = (event: MessageEvent<PitchTempoWorkerRequest>) => {
  const { id, input, options } = event.data;
  try {
    const output = processPitchAndTempo(input, options, (pct) => {
      ctx.postMessage({ id, type: 'progress', pct } satisfies PitchTempoWorkerResponse);
    });
    const transfer = output.channels.map((ch) => ch.buffer);
    ctx.postMessage({ id, type: 'result', output } satisfies PitchTempoWorkerResponse, transfer);
  } catch (err) {
    ctx.postMessage({
      id,
      type: 'error',
      error: err instanceof Error ? err.message : 'Pitch/tempo processing failed.',
    } satisfies PitchTempoWorkerResponse);
  }
};
