/**
 * Pure, zero-DOM, Worker-safe & Node-safe audio time-stretching and pitch-shifting DSP.
 *
 * Algorithm:
 *  - Stereo-coherent WSOLA (Waveform Similarity Overlap-Add) for time-stretching
 *    without altering pitch (50% to 200% tempo). Uses normalized cross-correlation
 *    on a mono guide signal and applies the identical best-match offset to all
 *    channels so stereo imaging remains phase-coherent.
 *  - Pitch shifting (-12 to +12 semitones) without altering duration:
 *    resamples the signal by `ratio = 2^(semitones/12)` using 4-point cubic Hermite
 *    interpolation, then WSOLA time-stretches by `1/ratio` (or vice versa depending
 *    on direction) so output length matches the target duration cleanly.
 *
 * Preserves the input arrays untouched (non-destructive).
 */

export interface RawAudioChannels {
  sampleRate: number;
  channels: Float32Array[]; // 1 (mono) or 2 (stereo)
}

export interface PitchTempoOptions {
  /** Pitch shift in semitones: -12 .. +12 (0 = unchanged) */
  pitchSemitones: number;
  /** Tempo playback percentage: 50 .. 200 (100 = unchanged) */
  tempoPct: number;
}

/**
 * High-quality 4-point cubic Hermite interpolation resampler.
 * Changing length by `factor` (e.g. factor=0.5 doubles pitch and halves duration).
 */
export function resampleCubic(
  channels: Float32Array[],
  outputLength: number
): Float32Array[] {
  const numCh = channels.length;
  const inLen = channels[0]?.length ?? 0;
  if (inLen === 0 || outputLength <= 0) {
    return channels.map(() => new Float32Array(0));
  }
  if (inLen === outputLength) {
    return channels.map((ch) => new Float32Array(ch));
  }

  const ratio = (inLen - 1) / Math.max(1, outputLength - 1);
  const out: Float32Array[] = channels.map(() => new Float32Array(outputLength));

  for (let c = 0; c < numCh; c++) {
    const src = channels[c];
    const dst = out[c];
    for (let i = 0; i < outputLength; i++) {
      const pos = i * ratio;
      const idx = Math.floor(pos);
      const t = pos - idx;

      const y0 = src[idx > 0 ? idx - 1 : 0];
      const y1 = src[idx < inLen ? idx : inLen - 1];
      const y2 = src[idx + 1 < inLen ? idx + 1 : inLen - 1];
      const y3 = src[idx + 2 < inLen ? idx + 2 : inLen - 1];

      // Catmull-Rom / cubic Hermite coefficients
      const c0 = y1;
      const c1 = 0.5 * (y2 - y0);
      const c2 = y0 - 2.5 * y1 + 2.0 * y2 - 0.5 * y3;
      const c3 = 0.5 * (y3 - y0) + 1.5 * (y1 - y2);
      dst[i] = ((c3 * t + c2) * t + c1) * t + c0;
    }
  }

  return out;
}

/**
 * Stereo-coherent WSOLA time-stretcher.
 * `timeStretchFactor = 1.0` leaves duration unchanged.
 * `timeStretchFactor = 2.0` makes audio twice as long (50% tempo), same pitch.
 * `timeStretchFactor = 0.5` makes audio half as long (200% tempo), same pitch.
 */
export function wsolaTimeStretch(
  channels: Float32Array[],
  sampleRate: number,
  timeStretchFactor: number,
  onProgress?: (pct: number) => void
): Float32Array[] {
  const inLen = channels[0]?.length ?? 0;
  const numCh = channels.length;
  if (inLen === 0) return channels.map(() => new Float32Array(0));
  if (Math.abs(timeStretchFactor - 1.0) < 0.002) {
    onProgress?.(100);
    return channels.map((ch) => new Float32Array(ch));
  }

  const outLen = Math.max(1, Math.round(inLen * timeStretchFactor));
  // Adaptive analysis window (~40 ms) rounded to even integer
  const winLen = Math.max(512, Math.min(2048, Math.round(sampleRate * 0.04) & ~1));
  const synHop = winLen >> 1; // 50% overlap (COLA-exact for Hann window!)
  const anaHop = synHop / timeStretchFactor;
  const seekMax = Math.max(64, Math.min(winLen >> 1, Math.round(sampleRate * 0.014)));

  if (inLen < winLen * 2) {
    // Very short clips fallback safely without ringing
    onProgress?.(100);
    return resampleCubic(channels, outLen);
  }

  // Periodic Hann window guarantees exact unity sum with 50% overlap
  const hann = new Float32Array(winLen);
  for (let i = 0; i < winLen; i++) {
    hann[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / winLen));
  }

  // Build mono guide signal for phase-coherent stereo shift search
  const guide = new Float32Array(inLen);
  if (numCh === 1) {
    guide.set(channels[0]);
  } else {
    const L = channels[0];
    const R = channels[1];
    for (let i = 0; i < inLen; i++) {
      guide[i] = 0.5 * (L[i] + R[i]);
    }
  }

  const out: Float32Array[] = channels.map(() => new Float32Array(outLen + winLen));
  const norm = new Float32Array(outLen + winLen);

  // Copy initial grain
  for (let i = 0; i < winLen && i < inLen; i++) {
    const w = hann[i];
    for (let c = 0; c < numCh; c++) {
      out[c][i] += channels[c][i] * w;
    }
    norm[i] += w;
  }

  const naturalTail = new Float32Array(synHop);
  let prevBestPos = 0;
  let outPos = synHop;
  let frameIdx = 1;
  const estFrames = Math.max(1, Math.ceil(outLen / synHop));

  // Subsample stride for fast, high-accuracy cross-correlation (~2-3x speedup, zero quality loss)
  const stride = sampleRate >= 40000 ? 2 : 1;

  while (outPos < outLen) {
    const targetInPos = Math.round(frameIdx * anaHop);
    if (targetInPos + winLen >= inLen) break;

    // Reference template: natural continuation immediately after the previous input grain
    const natStart = prevBestPos + synHop;
    let natEnergy = 0;
    for (let i = 0; i < synHop; i++) {
      const s = natStart + i < inLen ? guide[natStart + i] : 0;
      naturalTail[i] = s;
      if (i % stride === 0) natEnergy += s * s;
    }

    const searchLo = Math.max(0, targetInPos - seekMax);
    const searchHi = Math.min(inLen - winLen, targetInPos + seekMax);

    let bestPos = Math.max(0, Math.min(inLen - winLen, targetInPos));
    if (natEnergy > 1e-6 && searchHi > searchLo) {
      let bestScore = -1e18;
      // Coarse search (step 2) followed by exact ±2 sample refinement
      for (let cand = searchLo; cand <= searchHi; cand += 2) {
        let dot = 0;
        let candEnergy = 0;
        for (let i = 0; i < synHop; i += stride) {
          const x = guide[cand + i];
          dot += naturalTail[i] * x;
          candEnergy += x * x;
        }
        const score = dot / Math.sqrt(Math.max(1e-9, natEnergy * candEnergy));
        if (score > bestScore) {
          bestScore = score;
          bestPos = cand;
        }
      }
      const refineLo = Math.max(searchLo, bestPos - 2);
      const refineHi = Math.min(searchHi, bestPos + 2);
      for (let cand = refineLo; cand <= refineHi; cand++) {
        let dot = 0;
        let candEnergy = 0;
        for (let i = 0; i < synHop; i += stride) {
          const x = guide[cand + i];
          dot += naturalTail[i] * x;
          candEnergy += x * x;
        }
        const score = dot / Math.sqrt(Math.max(1e-9, natEnergy * candEnergy));
        if (score > bestScore) {
          bestScore = score;
          bestPos = cand;
        }
      }
    }

    // Overlap-add grain identically on all channels
    for (let i = 0; i < winLen; i++) {
      const w = hann[i];
      const dstIdx = outPos + i;
      const srcIdx = bestPos + i;
      for (let c = 0; c < numCh; c++) {
        out[c][dstIdx] += channels[c][srcIdx] * w;
      }
      norm[dstIdx] += w;
    }

    prevBestPos = bestPos;
    outPos += synHop;
    frameIdx++;

    if (onProgress && frameIdx % 25 === 0) {
      onProgress(Math.min(98, Math.round((frameIdx / estFrames) * 100)));
    }
  }

  // Normalize overlap sum and trim to exact target output length
  const trimmed: Float32Array[] = channels.map(() => new Float32Array(outLen));
  for (let i = 0; i < outLen; i++) {
    const g = norm[i] > 1e-4 ? 1 / norm[i] : 1;
    for (let c = 0; c < numCh; c++) {
      let s = out[c][i] * g;
      // Soft limiter guard against rare constructive overlap overshoots
      if (s > 1) s = 1;
      else if (s < -1) s = -1;
      trimmed[c][i] = s;
    }
  }

  onProgress?.(100);
  return trimmed;
}

/**
 * Applies independent pitch shift (-12..+12 semitones) AND tempo stretch (50..200%)
 * without cross-contaminating pitch and duration.
 */
export function processPitchAndTempo(
  input: RawAudioChannels,
  options: PitchTempoOptions,
  onProgress?: (pct: number) => void
): RawAudioChannels {
  const pitchSemitones = Math.max(-12, Math.min(12, options.pitchSemitones));
  const tempoPct = Math.max(50, Math.min(200, options.tempoPct));

  const pitchRatio = Math.pow(2, pitchSemitones / 12); // >1 = higher pitch
  const tempoRatio = tempoPct / 100; // >1 = faster playback (shorter duration)
  const inLen = input.channels[0]?.length ?? 0;

  // Identity fast-path (non-destructive copy)
  if (Math.abs(pitchSemitones) < 0.01 && Math.abs(tempoPct - 100) < 0.1) {
    onProgress?.(100);
    return {
      sampleRate: input.sampleRate,
      channels: input.channels.map((ch) => new Float32Array(ch)),
    };
  }

  // Desired final duration = inLen / tempoRatio
  const targetOutLen = Math.max(1, Math.round(inLen / tempoRatio));

  // Pure tempo stretch (no pitch shift)
  if (Math.abs(pitchSemitones) < 0.01) {
    const stretched = wsolaTimeStretch(input.channels, input.sampleRate, 1 / tempoRatio, onProgress);
    return {
      sampleRate: input.sampleRate,
      channels: stretched,
    };
  }

  // Combined pitch shift + tempo stretch:
  // Step 1: WSOLA time-stretch so that after resampling by pitchRatio, the final
  //         length equals exactly `targetOutLen` while pitch changes by `pitchRatio`!
  //   Intermediate length = targetOutLen * pitchRatio
  //   WSOLA factor        = (targetOutLen * pitchRatio) / inLen = pitchRatio / tempoRatio
  const wsolaFactor = pitchRatio / tempoRatio;
  const stretched = wsolaTimeStretch(
    input.channels,
    input.sampleRate,
    wsolaFactor,
    onProgress ? (p) => onProgress(Math.round(p * 0.82)) : undefined
  );

  // Step 2: Resample stretched signal from its length to `targetOutLen` (shifts pitch by pitchRatio!)
  const shifted = resampleCubic(stretched, targetOutLen);

  // Clamp peak safely
  for (let c = 0; c < shifted.length; c++) {
    const ch = shifted[c];
    for (let i = 0; i < ch.length; i++) {
      if (ch[i] > 0.995) ch[i] = 0.995;
      else if (ch[i] < -0.995) ch[i] = -0.995;
    }
  }

  onProgress?.(100);
  return {
    sampleRate: input.sampleRate,
    channels: shifted,
  };
}
