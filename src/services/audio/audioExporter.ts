/**
 * Audio export & offline mixdown utilities for Stem Separator & Audio Studio.
 *
 * - Pure TypeScript 16-bit PCM RIFF/WAVE encoder (works offline, lossless).
 * - Server-backed MP3 encoding via `/api/stems/convert-mp3` (real LAME via ffmpeg).
 * - Non-destructive mixdown combining multiple active stems with volume/mute/solo.
 */

import { RawAudioChannels } from './pitchTempoProcessor';

export type ExportFormat = 'wav' | 'mp3';

function writeAscii(view: DataView, offset: number, str: string): void {
  for (let i = 0; i < str.length; i++) {
    view.setUint8(offset + i, str.charCodeAt(i));
  }
}

/**
 * Encodes float audio channels (-1..+1) into a standard 16-bit PCM WAV Blob.
 */
export function encodeWavBlob(audio: RawAudioChannels): Blob {
  const numCh = Math.min(2, Math.max(1, audio.channels.length));
  const sampleRate = Math.round(audio.sampleRate);
  const numSamples = audio.channels[0]?.length ?? 0;
  const bytesPerSample = 2; // 16-bit signed PCM
  const blockAlign = numCh * bytesPerSample;
  const byteRate = sampleRate * blockAlign;
  const dataSize = numSamples * blockAlign;

  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  writeAscii(view, 0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeAscii(view, 8, 'WAVE');
  writeAscii(view, 12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // AudioFormat = 1 (PCM)
  view.setUint16(22, numCh, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true); // BitsPerSample
  writeAscii(view, 36, 'data');
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    for (let c = 0; c < numCh; c++) {
      let s = audio.channels[c][i];
      if (!Number.isFinite(s)) s = 0;
      if (s > 1) s = 1;
      else if (s < -1) s = -1;
      const int16 = s < 0 ? Math.round(s * 0x8000) : Math.round(s * 0x7fff);
      view.setInt16(offset, int16, true);
      offset += 2;
    }
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

export function audioBufferToRaw(buffer: AudioBuffer): RawAudioChannels {
  const numCh = Math.min(2, buffer.numberOfChannels);
  const channels: Float32Array[] = [];
  for (let c = 0; c < numCh; c++) {
    channels.push(new Float32Array(buffer.getChannelData(c)));
  }
  return { sampleRate: buffer.sampleRate, channels };
}

export function rawToAudioBuffer(
  ctx: BaseAudioContext,
  raw: RawAudioChannels
): AudioBuffer {
  const numCh = Math.max(1, raw.channels.length);
  const len = Math.max(1, raw.channels[0]?.length ?? 1);
  const out = ctx.createBuffer(numCh, len, Math.round(raw.sampleRate));
  for (let c = 0; c < numCh; c++) {
    out.copyToChannel(new Float32Array(raw.channels[c]), c);
  }
  return out;
}

export interface MixStemInput {
  audio: RawAudioChannels;
  gain: number; // 0..1.5
}

/**
 * Sums multiple stem buffers into one stereo mixdown with soft peak protection
 * so combined output never clips harshly.
 */
export function mixRawStems(stems: MixStemInput[], masterGain = 1): RawAudioChannels {
  if (stems.length === 0) {
    return { sampleRate: 44100, channels: [new Float32Array(0), new Float32Array(0)] };
  }
  const sampleRate = stems[0].audio.sampleRate;
  const maxLen = Math.max(...stems.map((s) => s.audio.channels[0]?.length ?? 0));
  const outL = new Float32Array(maxLen);
  const outR = new Float32Array(maxLen);

  for (const s of stems) {
    const chL = s.audio.channels[0];
    const chR = s.audio.channels[1] ?? chL;
    const g = s.gain * masterGain;
    if (g <= 0.0001) continue;
    for (let i = 0; i < chL.length; i++) {
      outL[i] += chL[i] * g;
      outR[i] += chR[i] * g;
    }
  }

  let peak = 0;
  for (let i = 0; i < maxLen; i++) {
    const a = Math.abs(outL[i]);
    const b = Math.abs(outR[i]);
    if (a > peak) peak = a;
    if (b > peak) peak = b;
  }
  if (peak > 0.99) {
    const scale = 0.985 / peak;
    for (let i = 0; i < maxLen; i++) {
      outL[i] *= scale;
      outR[i] *= scale;
    }
  }

  return { sampleRate, channels: [outL, outR] };
}

/**
 * Converts a WAV Blob into a genuine MP3 Blob via the Express ffmpeg endpoint.
 */
export async function convertWavBlobToMp3(wavBlob: Blob, baseName: string): Promise<Blob> {
  const safeName = baseName.replace(/[^a-zA-Z0-9._-]+/g, '_').slice(0, 64) || 'audio';
  const res = await fetch('/api/stems/convert-mp3', {
    method: 'POST',
    headers: {
      'Content-Type': 'audio/wav',
      'X-Export-Filename': safeName,
    },
    body: wavBlob,
  });

  if (!res.ok) {
    let msg = 'MP3 encoding service is unavailable.';
    try {
      const data = (await res.json()) as { error?: string };
      if (data.error) msg = data.error;
    } catch {
      // ignore non-JSON error
    }
    throw new Error(msg);
  }
  return res.blob();
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export function sanitizeBaseFilename(name: string): string {
  const stripped = name.replace(/\.[^.]+$/, '');
  return stripped.replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 48) || 'track';
}
