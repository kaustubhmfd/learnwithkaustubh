/**
 * Pure, zero-DOM, Worker-safe & Node-safe Music Information Retrieval (MIR) DSP core
 * for Learn With Kaustubh.
 *
 * Implements established MIT-clean MIR algorithms (no AGPLv3 Essentia WASM dependency,
 * no Python/Librosa server round-trips):
 *  - Full-song coverage (100% of track up to 300s default, evenly sampled overlapping
 *    multi-section coverage for longer tracks, configurable via AnalysisOptions)
 *  - Automatic silence / fade-in / fade-out / count-in activity gating
 *  - Anti-aliased resampling (4th-order zero-phase Butterworth LPF + linear interpolation)
 *  - Cancellation-safe stereo handling (power-spectrum fusion for anti-phase/wide stereo)
 *  - Cached Radix-2 Cooley-Tukey FFT
 *  - Median-filter Harmonic-Percussive Source Separation (Fitzgerald 2010) with
 *    time-scale-consistent soft Wiener masking
 *  - Key Finder:
 *      * Always-overlapping (50% Hann) STFT at 11.025 kHz (2.69 Hz/bin) +
 *        timestamp-locked 5.5125 kHz bass STFT (1.35 Hz/bin)
 *      * 36-bin HPCP with parabolic peak interpolation, circular tuning correction,
 *        CQT-like frequency weighting & adaptive monophonic-only overtone control
 *      * Per-frame spectral-flatness tonality weighting + robust 90th-percentile loudness cap
 *      * Ensemble profiles (Krumhansl-Schmuckler, Temperley, Shaath, Natural Minor)
 *      * Full-song relative major/minor disambiguation (recurring chord-loop periodicity,
 *        V->I / V->i / VII->i cadences, bass dwell, raised leading tone, final cadence —
 *        NO blind bias on the opening chord!)
 *      * Overlapping 8s section consensus, outlier-section rejection & sustained modulation detection
 *  - BPM Finder:
 *      * Librosa-style log-compressed 4-band SuperFlux onset strength (O(n) local mean removal)
 *      * Full-track + overlapping 14s multi-window tempogram across active sections
 *      * Unbiased FFT autocorrelation (1x/2x/3x/4x comb) + Ellis (2007) log-Gaussian tempo prior
 *      * Multi-band (kick vs hat) octave disambiguation to avoid doubling syncopated tracks
 *      * Contiguous-regime tempo-change detection (immune to brief drum fills & intros)
 *      * Segment-aware Ellis (2007) Dynamic Programming beat tracker
 *  - Time Signature Finder:
 *      * Aligns multi-feature accents (onset, sub-kick, harmonic chroma novelty) directly to
 *        actual DP-tracked beat timestamps (never a rigid drifting fixed grid!)
 *      * Proper downbeat-minus-rest contrast phase selection (handles pickups & anacrusis)
 *      * Beat-synchronous duple (1/2, 1/4) vs triple (1/3, 2/3) subdivision ratio
 *      * Explicit dotted-quarter (1.5x) harmonic pulse check for 12/8, 9/8, 6/8 piano tracks
 *      * True eighth-note grid detection for asymmetric 7/8 (2+2+3, 3+2+2, 2+3+2) & 5/4 (3+2, 2+3)
 *      * Section-by-section meter agreement & honest flat-pulse ambiguity detection
 */

import { ALL_PITCH_CLASSES, FLAT_NAMES, SHARP_NAMES } from '../../theory/notes';
import { NotationMode, PitchClass } from '../../types/theory';
import {
  ScaleCompatibility,
  ScaleSuggestion,
  buildScaleSuggestions,
} from './scaleSuggestions';

export type { ScaleCompatibility, ScaleSuggestion };
export { buildScaleSuggestions };

export interface AnalysisRange {
  startSec: number;
  endSec: number;
}

export interface AnalysisOptions {
  /**
   * Maximum total audio duration (in seconds) to analyse directly.
   * Defaults to 300s (5 minutes = full track for virtually all songs).
   * Set to 0 to always cover the entire selected range; tracks longer than
   * maxDurationSec are analysed via evenly spaced overlapping sections spanning
   * from intro through outro rather than cutting off after the opening!
   */
  maxDurationSec?: number;
}

export type AnalysisCoverageMode = 'full' | 'sampled' | 'section';

export interface AudioChannelData {
  sampleRate: number;
  channels: Float32Array[];
  durationSec: number;
}

export interface KeyCandidate {
  rootPc: PitchClass;
  mode: 'major' | 'minor';
  correlation: number;
  relativeRootPc: PitchClass;
  relativeMode: 'major' | 'minor';
  confidenceScore: number; // 0..100
}

export interface KeyAnalysisResult {
  primary: KeyCandidate;
  alternatives: KeyCandidate[];
  scaleSuggestions: ScaleSuggestion[];
  chroma: number[]; // 12 values normalized 0..1 (C..B)
  dominantPitchClasses: { pc: PitchClass; weight: number }[];
  confidenceLabel: 'High' | 'Moderate' | 'Low';
  confidenceScore: number;
  isAmbiguous: boolean;
  ambiguityReasons: string[];
  possibleModulation: boolean;
  segmentKeys: {
    startSec: number;
    endSec: number;
    rootPc: PitchClass;
    mode: 'major' | 'minor';
    correlation: number;
  }[];
  analyzedDurationSec: number;
  framesAnalyzed: number;
  tuningHz?: number;
  keyAgreementPct?: number;
  openingDiffersFromMain?: boolean;
  sectionsAnalyzed?: number;
  coverageMode?: AnalysisCoverageMode;
  totalTrackDurationSec?: number;
}

export interface BpmCandidate {
  bpm: number;
  score: number;
  label: string;
}

export interface TempoSegment {
  startSec: number;
  endSec: number;
  bpm: number;
  confidence: number;
}

export interface BpmAnalysisResult {
  estimatedBpm: number;
  roundedBpm: number;
  confidenceLabel: 'High' | 'Moderate' | 'Low';
  confidenceScore: number;
  beatTimesSec: number[];
  alternatives: BpmCandidate[];
  onsetCount: number;
  analyzedDurationSec: number;
  isLowConfidence: boolean;
  beatConsistency?: number; // 0..1 (1 = perfectly steady)
  tempoChangeDetected?: boolean;
  tempoStable?: boolean;
  tempoStabilityNote?: string;
  segmentTempos?: TempoSegment[];
  coverageMode?: AnalysisCoverageMode;
  totalTrackDurationSec?: number;
}

export interface TimeSignatureSpec {
  id: string;
  numerator: number;
  denominator: number;
  label: string;
  feel: 'simple' | 'compound' | 'irregular';
  groupings: number[];
}

export interface TimeSignatureCandidate {
  spec: TimeSignatureSpec;
  confidenceScore: number; // 0..100
  accentFit: number; // 0..1
  subdivisionFit: number; // 0..1
  beatWeights: number[];
  strongBeatIndices: number[];
  rationale: string;
}

export interface TimeSignatureAnalysisResult {
  estimated: TimeSignatureCandidate;
  alternatives: TimeSignatureCandidate[];
  confidenceLabel: 'High' | 'Moderate' | 'Low';
  confidenceScore: number;
  estimatedBpm: number;
  beatCountAnalyzed: number;
  dupleSubdivisionScore: number;
  tripleSubdivisionScore: number;
  detectedFeel: 'duple' | 'triple' | 'mixed';
  beatEnergies: number[];
  beatTimesSec: number[];
  analyzedDurationSec: number;
  isAmbiguous: boolean;
  ambiguityNote?: string;
  barsAnalyzed?: number;
  sectionAgreementPct?: number;
  pickupOrIntroSkipped?: boolean;
  possibleMeterChange?: boolean;
  coverageMode?: AnalysisCoverageMode;
  totalTrackDurationSec?: number;
}

export const COMMON_TIME_SIGNATURES: TimeSignatureSpec[] = [
  { id: '2/4', numerator: 2, denominator: 4, label: '2/4', feel: 'simple', groupings: [2] },
  { id: '3/4', numerator: 3, denominator: 4, label: '3/4', feel: 'simple', groupings: [3] },
  { id: '4/4', numerator: 4, denominator: 4, label: '4/4', feel: 'simple', groupings: [2, 2] },
  { id: '5/4', numerator: 5, denominator: 4, label: '5/4', feel: 'irregular', groupings: [3, 2] },
  { id: '6/4', numerator: 6, denominator: 4, label: '6/4', feel: 'simple', groupings: [3, 3] },
  { id: '7/4', numerator: 7, denominator: 4, label: '7/4', feel: 'irregular', groupings: [4, 3] },
  { id: '6/8', numerator: 6, denominator: 8, label: '6/8', feel: 'compound', groupings: [3, 3] },
  { id: '9/8', numerator: 9, denominator: 8, label: '9/8', feel: 'compound', groupings: [3, 3, 3] },
  { id: '12/8', numerator: 12, denominator: 8, label: '12/8', feel: 'compound', groupings: [3, 3, 3, 3] },
  { id: '5/8', numerator: 5, denominator: 8, label: '5/8', feel: 'irregular', groupings: [3, 2] },
  { id: '7/8', numerator: 7, denominator: 8, label: '7/8', feel: 'irregular', groupings: [2, 2, 3] },
];

export const DEFAULT_MAX_ANALYSIS_DURATION_SEC = 300;

export function formatKeyName(
  rootPc: PitchClass,
  mode: 'major' | 'minor',
  notation: NotationMode
): string {
  const names = notation === 'flat' ? FLAT_NAMES : SHARP_NAMES;
  if (notation === 'both' && SHARP_NAMES[rootPc] !== FLAT_NAMES[rootPc]) {
    return `${SHARP_NAMES[rootPc]}/${FLAT_NAMES[rootPc]} ${mode === 'major' ? 'Major' : 'Minor'}`;
  }
  return `${names[rootPc]} ${mode === 'major' ? 'Major' : 'Minor'}`;
}

export function formatPitchName(pc: PitchClass, notation: NotationMode): string {
  if (notation === 'flat') return FLAT_NAMES[pc];
  if (notation === 'both' && SHARP_NAMES[pc] !== FLAT_NAMES[pc]) {
    return `${SHARP_NAMES[pc]}/${FLAT_NAMES[pc]}`;
  }
  return SHARP_NAMES[pc];
}

export function getRelativeKey(
  rootPc: PitchClass,
  mode: 'major' | 'minor'
): { rootPc: PitchClass; mode: 'major' | 'minor' } {
  if (mode === 'major') {
    return { rootPc: ((rootPc + 9) % 12) as PitchClass, mode: 'minor' };
  }
  return { rootPc: ((rootPc + 3) % 12) as PitchClass, mode: 'major' };
}

// =============================================================================
// 1. FFT Cache & Fast Radix-2 Cooley-Tukey
// =============================================================================

interface FftPlan {
  n: number;
  bitRev: Uint32Array;
  cos: Float64Array;
  sin: Float64Array;
  hann: Float32Array;
}

const fftPlanCache = new Map<number, FftPlan>();

function getFftPlan(n: number): FftPlan {
  const cached = fftPlanCache.get(n);
  if (cached) return cached;

  const bits = Math.round(Math.log2(n));
  const bitRev = new Uint32Array(n);
  for (let i = 0; i < n; i++) {
    let x = i;
    let r = 0;
    for (let b = 0; b < bits; b++) {
      r = (r << 1) | (x & 1);
      x >>= 1;
    }
    bitRev[i] = r;
  }

  const half = n >> 1;
  const cos = new Float64Array(half);
  const sin = new Float64Array(half);
  for (let i = 0; i < half; i++) {
    const angle = (-2 * Math.PI * i) / n;
    cos[i] = Math.cos(angle);
    sin[i] = Math.sin(angle);
  }

  const hann = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    hann[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (n - 1)));
  }

  const plan: FftPlan = { n, bitRev, cos, sin, hann };
  fftPlanCache.set(n, plan);
  return plan;
}

function fftInPlace(re: Float64Array, im: Float64Array, inverse = false): void {
  const n = re.length;
  const plan = getFftPlan(n);
  const bitRev = plan.bitRev;

  for (let i = 0; i < n; i++) {
    const j = bitRev[i];
    if (j > i) {
      const tr = re[i];
      re[i] = re[j];
      re[j] = tr;
      const ti = im[i];
      im[i] = im[j];
      im[j] = ti;
    }
  }

  const sign = inverse ? -1 : 1;
  for (let size = 2; size <= n; size <<= 1) {
    const half = size >> 1;
    const step = n / size;
    for (let i = 0; i < n; i += size) {
      for (let j = 0; j < half; j++) {
        const k = j * step;
        const wr = plan.cos[k];
        const wi = sign * plan.sin[k];
        const idx1 = i + j;
        const idx2 = idx1 + half;
        const tr = wr * re[idx2] - wi * im[idx2];
        const ti = wr * im[idx2] + wi * re[idx2];
        re[idx2] = re[idx1] - tr;
        im[idx2] = im[idx1] - ti;
        re[idx1] += tr;
        im[idx1] += ti;
      }
    }
  }

  if (inverse) {
    const inv = 1 / n;
    for (let i = 0; i < n; i++) {
      re[i] *= inv;
      im[i] *= inv;
    }
  }
}

function nextPow2(x: number): number {
  let p = 1;
  while (p < x) p <<= 1;
  return p;
}

function percentile(values: number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.floor(p * (sorted.length - 1))));
  return sorted[idx];
}

// =============================================================================
// 2. Anti-Aliased Resampling, Stereo Handling & Full-Track Section Sampling
// =============================================================================

interface BiquadCoeffs {
  b0: number;
  b1: number;
  b2: number;
  a1: number;
  a2: number;
}

function designLowPassBiquad(cutoffHz: number, sampleRate: number, Q: number): BiquadCoeffs {
  const omega = (2 * Math.PI * Math.min(cutoffHz, sampleRate * 0.45)) / sampleRate;
  const sinW = Math.sin(omega);
  const cosW = Math.cos(omega);
  const alpha = sinW / (2 * Q);
  const b0 = (1 - cosW) / 2;
  const b1 = 1 - cosW;
  const b2 = (1 - cosW) / 2;
  const a0 = 1 + alpha;
  const a1 = -2 * cosW;
  const a2 = 1 - alpha;
  return {
    b0: b0 / a0,
    b1: b1 / a0,
    b2: b2 / a0,
    a1: a1 / a0,
    a2: a2 / a0,
  };
}

function runBiquadForward(data: Float32Array, c: BiquadCoeffs): void {
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < data.length; i++) {
    const x0 = data[i];
    const y0 = c.b0 * x0 + c.b1 * x1 + c.b2 * x2 - c.a1 * y1 - c.a2 * y2;
    x2 = x1;
    x1 = x0;
    y2 = y1;
    y1 = y0;
    data[i] = y0;
  }
}

/**
 * Zero-phase 4th-order Butterworth low-pass filter (cascaded biquads forward + backward).
 * Eliminates aliasing before downsampling WITHOUT shifting onset timestamps in time.
 */
function applyZeroPhaseAntiAlias(signal: Float32Array, srcRate: number, targetRate: number): Float32Array {
  const out = new Float32Array(signal);
  if (targetRate >= srcRate * 0.98) return out;

  const cutoff = targetRate * 0.43;
  const s1 = designLowPassBiquad(cutoff, srcRate, 0.5411961);
  const s2 = designLowPassBiquad(cutoff, srcRate, 1.3065630);

  runBiquadForward(out, s1);
  runBiquadForward(out, s2);
  out.reverse();
  runBiquadForward(out, s1);
  runBiquadForward(out, s2);
  out.reverse();
  return out;
}

function resampleLinear(filtered: Float32Array, srcRate: number, targetRate: number): Float32Array {
  if (Math.abs(srcRate - targetRate) < 1) return filtered;
  const ratio = srcRate / targetRate;
  const outLen = Math.max(1, Math.floor(filtered.length / ratio));
  const out = new Float32Array(outLen);
  const maxIdx = filtered.length - 1;
  for (let i = 0; i < outLen; i++) {
    const pos = i * ratio;
    const idx = Math.floor(pos);
    const frac = pos - idx;
    const a = filtered[idx];
    const b = idx < maxIdx ? filtered[idx + 1] : a;
    out[i] = a + (b - a) * frac;
  }
  return out;
}

interface PreparedChunk {
  mono: Float32Array;
  stereoSplit?: [Float32Array, Float32Array];
  startSec: number; // real timestamp in original audio
  durationSec: number;
}

interface PreparedSignal {
  mono: Float32Array;
  stereoSplit?: [Float32Array, Float32Array];
  sampleRate: number;
  startSec: number;
  durationSec: number;
  totalTrackDurationSec: number;
  coverageMode: AnalysisCoverageMode;
  hasAntiPhaseStereo: boolean;
  /** Real spans (in original track seconds) covered by this prepared signal */
  sourceSpans: { startSec: number; endSec: number; offsetSec: number }[];
  chunks: PreparedChunk[];
}

function buildMonoAndDetectStereo(
  chL: Float32Array,
  chR: Float32Array | null
): { midRaw: Float32Array; hasAntiPhaseStereo: boolean } {
  const len = chL.length;
  let hasAntiPhaseStereo = false;
  const midRaw = new Float32Array(len);

  if (chR) {
    const sampleStep = Math.max(1, Math.floor(len / 40000));
    let sumLL = 0, sumRR = 0, sumLR = 0, sumMM = 0;
    for (let i = 0; i < len; i += sampleStep) {
      const l = chL[i];
      const r = chR[i];
      const m = 0.5 * (l + r);
      sumLL += l * l;
      sumRR += r * r;
      sumLR += l * r;
      sumMM += m * m;
    }
    const maxChPow = Math.max(sumLL, sumRR, 1e-12);
    const denom = Math.sqrt(Math.max(1e-12, sumLL * sumRR));
    const corr = sumLR / denom;
    if (corr < -0.15 || sumMM < 0.45 * maxChPow) {
      hasAntiPhaseStereo = true;
    }
    if (corr < -0.5) {
      // Strictly out-of-phase stereo cancels in L+R; pick the stronger channel for time-domain mono
      // while STFT frames fuse L/R power spectra directly.
      const wL = sumLL >= sumRR ? 1 : 0;
      const wR = sumLL >= sumRR ? 0 : 1;
      for (let i = 0; i < len; i++) midRaw[i] = wL * chL[i] + wR * chR[i];
    } else if (hasAntiPhaseStereo) {
      // Mild wide stereo: gently favor stronger channel while retaining 35% of the opposite channel
      // so hard-panned instruments are never completely dropped from onset/beat detection.
      const wL = sumLL >= sumRR ? 0.65 : 0.35;
      const wR = sumLL >= sumRR ? 0.35 : 0.65;
      for (let i = 0; i < len; i++) midRaw[i] = wL * chL[i] + wR * chR[i];
    } else {
      for (let i = 0; i < len; i++) midRaw[i] = 0.5 * (chL[i] + chR[i]);
    }
  } else {
    midRaw.set(chL);
  }

  let dc = 0;
  for (let i = 0; i < len; i++) dc += midRaw[i];
  dc /= Math.max(1, len);
  if (Math.abs(dc) > 1e-5) {
    for (let i = 0; i < len; i++) midRaw[i] -= dc;
  }

  return { midRaw, hasAntiPhaseStereo };
}

/**
 * Prepares audio for full-song MIR analysis.
 * - Up to maxDurationSec (default 300s = 5 min): analyses 100% of the selected span.
 * - Longer than maxDurationSec: selects 6 evenly spaced representative sections across
 *   the ENTIRE recording (intro-after-fade, verse, chorus, bridge, late chorus, outro)
 *   so we never ignore the second half of a long track.
 */
function prepareSignal(
  audio: AudioChannelData,
  range: AnalysisRange | undefined,
  targetRate: number,
  options?: AnalysisOptions
): PreparedSignal {
  const sr = audio.sampleRate;
  const numCh = audio.channels.length;
  const ch0 = audio.channels[0];
  const totalLen = ch0.length;
  const totalTrackDurationSec = totalLen / sr;

  const isCustomSection =
    range !== undefined &&
    (range.startSec > 0.25 || (range.endSec > 0 && range.endSec < totalTrackDurationSec - 0.25));

  const rawStart = range ? Math.max(0, Math.floor(range.startSec * sr)) : 0;
  const rawEnd =
    range && range.endSec > (range.startSec ?? 0)
      ? Math.min(totalLen, Math.floor(range.endSec * sr))
      : totalLen;

  const spanLen = Math.max(1, rawEnd - rawStart);
  const maxDurOpt = options?.maxDurationSec;
  const effectiveMaxDur =
    maxDurOpt === 0 ? Infinity : maxDurOpt ?? DEFAULT_MAX_ANALYSIS_DURATION_SEC;
  const maxSrcSamples = Number.isFinite(effectiveMaxDur)
    ? Math.floor(effectiveMaxDur * sr)
    : spanLen;

  const outRate = Math.min(sr, targetRate);

  // Full contiguous path (covers 99%+ of songs under 5 minutes without dropping a single second!)
  if (spanLen <= maxSrcSamples) {
    const chL = ch0.subarray(rawStart, rawEnd);
    const chR = numCh > 1 ? audio.channels[1].subarray(rawStart, rawEnd) : null;
    const { midRaw, hasAntiPhaseStereo } = buildMonoAndDetectStereo(chL, chR);
    const mono = resampleLinear(applyZeroPhaseAntiAlias(midRaw, sr, outRate), sr, outRate);

    let stereoSplit: [Float32Array, Float32Array] | undefined;
    if (hasAntiPhaseStereo && chR) {
      stereoSplit = [
        resampleLinear(applyZeroPhaseAntiAlias(chL, sr, outRate), sr, outRate),
        resampleLinear(applyZeroPhaseAntiAlias(chR, sr, outRate), sr, outRate),
      ];
    }

    const startSec = rawStart / sr;
    const durationSec = mono.length / outRate;
    return {
      mono,
      stereoSplit,
      sampleRate: outRate,
      startSec,
      durationSec,
      totalTrackDurationSec,
      coverageMode: isCustomSection ? 'section' : 'full',
      hasAntiPhaseStereo,
      sourceSpans: [{ startSec, endSec: startSec + durationSec, offsetSec: 0 }],
      chunks: [{ mono, stereoSplit, startSec, durationSec }],
    };
  }

  // Multi-section representative sampling across the ENTIRE recording (for tracks > maxDurationSec)
  const numChunks = 6;
  const chunkSrcLen = Math.max(sr * 10, Math.floor(maxSrcSamples / numChunks));
  const usableSpan = Math.max(chunkSrcLen, spanLen);
  const chunks: PreparedChunk[] = [];
  const sourceSpans: { startSec: number; endSec: number; offsetSec: number }[] = [];
  let totalOutLen = 0;
  let anyAntiPhase = false;

  for (let i = 0; i < numChunks; i++) {
    const frac = numChunks > 1 ? i / (numChunks - 1) : 0;
    // Slight inset (2%..98%) avoids dead leading/trailing file silence on very long mixes
    const posFrac = 0.02 + frac * 0.96;
    const cStart = Math.max(
      rawStart,
      Math.min(rawEnd - chunkSrcLen, rawStart + Math.floor(posFrac * (usableSpan - chunkSrcLen)))
    );
    const cEnd = Math.min(rawEnd, cStart + chunkSrcLen);
    const chL = ch0.subarray(cStart, cEnd);
    const chR = numCh > 1 ? audio.channels[1].subarray(cStart, cEnd) : null;
    const { midRaw, hasAntiPhaseStereo } = buildMonoAndDetectStereo(chL, chR);
    if (hasAntiPhaseStereo) anyAntiPhase = true;
    const mono = resampleLinear(applyZeroPhaseAntiAlias(midRaw, sr, outRate), sr, outRate);
    let stereoSplit: [Float32Array, Float32Array] | undefined;
    if (hasAntiPhaseStereo && chR) {
      stereoSplit = [
        resampleLinear(applyZeroPhaseAntiAlias(chL, sr, outRate), sr, outRate),
        resampleLinear(applyZeroPhaseAntiAlias(chR, sr, outRate), sr, outRate),
      ];
    }
    const startSec = cStart / sr;
    const durationSec = mono.length / outRate;
    sourceSpans.push({ startSec, endSec: startSec + durationSec, offsetSec: totalOutLen / outRate });
    chunks.push({ mono, stereoSplit, startSec, durationSec });
    totalOutLen += mono.length;
  }

  // Concatenate mono/stereo into flat buffers for envelope compatibility while preserving chunks
  const mono = new Float32Array(totalOutLen);
  let stereoSplit: [Float32Array, Float32Array] | undefined;
  let Lcat: Float32Array | undefined;
  let Rcat: Float32Array | undefined;
  if (anyAntiPhase && numCh > 1) {
    Lcat = new Float32Array(totalOutLen);
    Rcat = new Float32Array(totalOutLen);
    stereoSplit = [Lcat, Rcat];
  }
  let write = 0;
  for (const ch of chunks) {
    mono.set(ch.mono, write);
    if (Lcat && Rcat) {
      if (ch.stereoSplit) {
        Lcat.set(ch.stereoSplit[0], write);
        Rcat.set(ch.stereoSplit[1], write);
      } else {
        Lcat.set(ch.mono, write);
        Rcat.set(ch.mono, write);
      }
    }
    write += ch.mono.length;
  }

  return {
    mono,
    stereoSplit,
    sampleRate: outRate,
    startSec: chunks[0].startSec,
    durationSec: totalOutLen / outRate,
    totalTrackDurationSec,
    coverageMode: isCustomSection ? 'section' : 'sampled',
    hasAntiPhaseStereo: anyAntiPhase,
    sourceSpans,
    chunks,
  };
}

/**
 * Maps a signal-local time offset back to real wall-clock timestamp in the source audio.
 */
function mapOffsetToRealSec(sig: PreparedSignal, offsetSec: number): number {
  if (sig.sourceSpans.length === 1) {
    return sig.sourceSpans[0].startSec + offsetSec;
  }
  for (let i = sig.sourceSpans.length - 1; i >= 0; i--) {
    const sp = sig.sourceSpans[i];
    if (offsetSec >= sp.offsetSec) {
      return sp.startSec + (offsetSec - sp.offsetSec);
    }
  }
  return sig.startSec + offsetSec;
}

/**
 * Computes active (non-silent, non-fade) mask across time indices at 1-second resolution
 * so silence, fade-ins, fade-outs, and quiet count-ins don't bias global statistics.
 */
function computeActiveSampleBounds(mono: Float32Array, sampleRate: number): {
  activeStartSec: number;
  activeEndSec: number;
  trimmedStart: boolean;
} {
  const win = Math.max(256, Math.round(0.25 * sampleRate));
  const numWins = Math.floor(mono.length / win);
  if (numWins < 8) {
    return { activeStartSec: 0, activeEndSec: mono.length / sampleRate, trimmedStart: false };
  }
  const rms: number[] = new Array(numWins);
  for (let w = 0; w < numWins; w++) {
    const s = w * win;
    let sum = 0;
    for (let i = 0; i < win; i++) {
      const v = mono[s + i];
      sum += v * v;
    }
    rms[w] = Math.sqrt(sum / win);
  }
  const p85 = percentile(rms, 0.85);
  const thr = Math.max(1e-4, p85 * 0.14);

  let first = 0;
  while (first < numWins - 1 && rms[first] < thr) first++;
  let last = numWins - 1;
  while (last > first && rms[last] < thr) last--;

  return {
    activeStartSec: first * 0.25,
    activeEndSec: Math.min(mono.length / sampleRate, (last + 1) * 0.25),
    trimmedStart: first >= 2,
  };
}

// =============================================================================
// 3. STFT & Time-Scale-Consistent Median-Filter HPSS
// =============================================================================

function computeStftMagnitudes(
  mono: Float32Array,
  stereoSplit: [Float32Array, Float32Array] | undefined,
  sampleRate: number,
  fftSize: number,
  hopSize: number,
  maxBinOverride?: number
): { frames: Float32Array[]; numBins: number; frameRate: number } {
  const plan = getFftPlan(fftSize);
  const win = plan.hann;
  const numBins = maxBinOverride ?? (fftSize >> 1);
  const srcL = stereoSplit ? stereoSplit[0] : mono;
  const srcR = stereoSplit ? stereoSplit[1] : null;
  const len = srcL.length;

  const reL = new Float64Array(fftSize);
  const imL = new Float64Array(fftSize);
  const reR = srcR ? new Float64Array(fftSize) : null;
  const imR = srcR ? new Float64Array(fftSize) : null;

  const frames: Float32Array[] = [];
  for (let start = 0; start + fftSize <= len; start += hopSize) {
    for (let i = 0; i < fftSize; i++) {
      reL[i] = srcL[start + i] * win[i];
      imL[i] = 0;
    }
    fftInPlace(reL, imL, false);

    const mag = new Float32Array(numBins);
    if (srcR && reR && imR) {
      for (let i = 0; i < fftSize; i++) {
        reR[i] = srcR[start + i] * win[i];
        imR[i] = 0;
      }
      fftInPlace(reR, imR, false);
      for (let b = 0; b < numBins; b++) {
        const pL = reL[b] * reL[b] + imL[b] * imL[b];
        const pR = reR[b] * reR[b] + imR[b] * imR[b];
        mag[b] = Math.sqrt(0.5 * (pL + pR));
      }
    } else {
      for (let b = 0; b < numBins; b++) {
        mag[b] = Math.hypot(reL[b], imL[b]);
      }
    }
    frames.push(mag);
  }

  return { frames, numBins, frameRate: sampleRate / hopSize };
}

function quickMedian(arr: number[], count: number): number {
  if (count === 0) return 0;
  for (let i = 1; i < count; i++) {
    const key = arr[i];
    let j = i - 1;
    while (j >= 0 && arr[j] > key) {
      arr[j + 1] = arr[j];
      j--;
    }
    arr[j + 1] = key;
  }
  const mid = count >> 1;
  return count & 1 ? arr[mid] : 0.5 * (arr[mid - 1] + arr[mid]);
}

/**
 * Median-filter Harmonic-Percussive Source Separation (Fitzgerald 2010)
 * using soft Wiener masking (p = 2).
 */
function separateHarmonic(
  frames: Float32Array[],
  numBins: number,
  halfTime: number,
  halfFreq: number
): Float32Array[] {
  const numFrames = frames.length;
  if (numFrames < 3) return frames;

  const winT = halfTime * 2 + 1;
  const winF = halfFreq * 2 + 1;
  const bufT = new Array<number>(winT);
  const bufF = new Array<number>(winF);

  const harmOut: Float32Array[] = Array.from({ length: numFrames }, () => new Float32Array(numBins));
  const percFreq = new Float32Array(numBins);

  for (let t = 0; t < numFrames; t++) {
    const cur = frames[t];
    for (let b = 0; b < numBins; b++) {
      const f0 = Math.max(0, b - halfFreq);
      const f1 = Math.min(numBins - 1, b + halfFreq);
      let cnt = 0;
      for (let f = f0; f <= f1; f++) bufF[cnt++] = cur[f];
      percFreq[b] = quickMedian(bufF, cnt);
    }

    const t0 = Math.max(0, t - halfTime);
    const t1 = Math.min(numFrames - 1, t + halfTime);
    const out = harmOut[t];
    for (let b = 0; b < numBins; b++) {
      let cnt = 0;
      for (let tt = t0; tt <= t1; tt++) bufT[cnt++] = frames[tt][b];
      const h = quickMedian(bufT, cnt);
      const p = percFreq[b];
      const h2 = h * h;
      const p2 = p * p;
      const mask = h2 / (h2 + p2 + 1e-12);
      out[b] = cur[b] * mask;
    }
  }

  return harmOut;
}

// =============================================================================
// 4. KEY FINDER — Full-Song 50%-Overlap HPCP + Ensemble Profiles + Modulation
// =============================================================================

const KS_MAJOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const KS_MINOR = [6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];

const TEMP_MAJOR = [5.0, 2.0, 3.5, 2.0, 4.5, 4.0, 2.0, 4.5, 2.0, 3.5, 1.5, 4.0];
const TEMP_MINOR = [5.0, 2.0, 3.5, 4.5, 2.0, 4.0, 2.0, 4.5, 3.5, 2.0, 1.5, 4.0];

const SHAATH_MAJOR = [6.6, 2.0, 3.5, 2.3, 4.6, 4.0, 2.0, 4.8, 2.3, 3.7, 2.0, 3.4];
const SHAATH_MINOR = [6.5, 2.7, 3.5, 5.4, 2.2, 3.5, 2.5, 4.8, 4.0, 2.5, 3.5, 3.0];

const AEOLIAN_MINOR = [6.35, 1.9, 3.45, 5.1, 1.9, 3.95, 1.9, 5.15, 3.85, 1.9, 4.35, 2.05];

// Faraldo et al. (2016) EDMA & Gómez/Essentia BGATE profiles — significantly stronger on
// modern pop, rock, hip-hop, electronic, and bass-heavy commercial recordings than 1982 KS alone.
const EDMA_MAJOR = [1.0, 0.29, 0.50, 0.40, 0.60, 0.56, 0.32, 0.80, 0.31, 0.45, 0.42, 0.39];
const EDMA_MINOR = [1.0, 0.31, 0.44, 0.69, 0.33, 0.56, 0.34, 0.77, 0.48, 0.31, 0.57, 0.37];

const BGATE_MAJOR = [1.0, 0.20, 0.48, 0.19, 0.65, 0.52, 0.22, 0.80, 0.20, 0.48, 0.20, 0.39];
const BGATE_MINOR = [1.0, 0.19, 0.45, 0.72, 0.22, 0.52, 0.22, 0.75, 0.48, 0.22, 0.53, 0.28];

function pearsonCorr(a: number[], b: number[], shift = 0): number {
  let ma = 0, mb = 0;
  for (let i = 0; i < 12; i++) {
    ma += a[(i + shift) % 12];
    mb += b[i];
  }
  ma /= 12;
  mb /= 12;
  let num = 0, da = 0, db = 0;
  for (let i = 0; i < 12; i++) {
    const xa = a[(i + shift) % 12] - ma;
    const xb = b[i] - mb;
    num += xa * xb;
    da += xa * xa;
    db += xb * xb;
  }
  const denom = Math.sqrt(da * db);
  return denom > 1e-12 ? num / denom : 0;
}

function normalizeL2(v: number[]): number[] {
  let sumSq = 0;
  for (let i = 0; i < v.length; i++) sumSq += v[i] * v[i];
  const norm = Math.sqrt(sumSq);
  if (norm <= 1e-12) return v.map(() => 0);
  return v.map((x) => x / norm);
}

function normalizeMax(v: number[]): number[] {
  let max = 0;
  for (let i = 0; i < v.length; i++) if (v[i] > max) max = v[i];
  if (max <= 1e-12) return v.map(() => 0);
  return v.map((x) => x / max);
}

/**
 * Perceptual frequency weighting favoring the musical chord/harmony core (130–1400 Hz)
 * while attenuating sub-rumble and harsh upper sibilance/overtone clutter.
 */
function harmonicFreqWeight(freq: number): number {
  if (freq < 60) return 0.35;
  if (freq < 130) return 0.65 + 0.35 * ((freq - 60) / 70);
  if (freq <= 1400) return 1.0;
  if (freq <= 3600) return 1.0 - 0.55 * ((freq - 1400) / 2200);
  return 0.45;
}

/**
 * Extracts parabolic-interpolated spectral peaks into a 36-bin HPCP vector,
 * computing spectral-flatness tonality and applying ADAPTIVE overtone control
 * (strong on sparse monophonic vocal/lead frames, gentle on dense polyphonic chords
 * so the 3rd & 5th harmonics never strip out major/minor thirds or fifths!).
 */
function buildFrameHpcp36(
  mag: Float32Array,
  sampleRate: number,
  fftSize: number,
  minHz: number,
  maxHz: number,
  enableOvertoneControl: boolean,
  extraLowPeaks?: { freq: number; amp: number }[]
): { hpcp36: Float64Array; bass12: Float64Array; tonalEnergy: number; tonality: number; peaks: { freq: number; amp: number }[] } {
  const hpcp36 = new Float64Array(36);
  const bass12 = new Float64Array(12);
  const binHz = sampleRate / fftSize;
  const minBin = Math.max(2, Math.floor(minHz / binHz));
  const maxBin = Math.min(mag.length - 3, Math.ceil(maxHz / binHz));

  let maxMag = 0;
  let sumMag = 0;
  let logSum = 0;
  let cnt = 0;
  for (let b = minBin; b <= maxBin; b++) {
    const v = mag[b];
    if (v > maxMag) maxMag = v;
    sumMag += v;
    logSum += Math.log(v + 1e-10);
    cnt++;
  }
  const meanMag = sumMag / Math.max(1, cnt);
  const geoMean = Math.exp(logSum / Math.max(1, cnt));
  const flatness = meanMag > 1e-9 ? geoMean / meanMag : 1;
  const tonality = Math.max(0, Math.min(1, 1 - flatness * 1.35));

  // Estimate robust background noise floor so reverb/brass/drum wash does not lift all 12 pitch classes
  const peakFloor = Math.max(maxMag * 0.055, meanMag * 2.1);
  const peaks: { freq: number; amp: number }[] = [];
  if (extraLowPeaks && extraLowPeaks.length > 0) {
    for (const lp of extraLowPeaks) {
      if (lp.freq < minHz && lp.amp > 0) peaks.push({ freq: lp.freq, amp: lp.amp });
    }
  }
  for (let b = minBin; b <= maxBin; b++) {
    const v = mag[b];
    if (v < peakFloor) continue;
    if (v >= mag[b - 1] && v > mag[b + 1]) {
      const a = Math.log(mag[b - 1] + 1e-12);
      const c = Math.log(v + 1e-12);
      const d = Math.log(mag[b + 1] + 1e-12);
      const denom = a - 2 * c + d;
      const offset =
        Math.abs(denom) > 1e-12
          ? Math.max(-0.5, Math.min(0.5, (0.5 * (a - d)) / denom))
          : 0;
      const freq = (b + offset) * binHz;
      if (freq >= minHz && freq <= maxHz) {
        // Subtract ambient spectral floor so real tonal peaks stand out cleanly
        const cleanAmp = Math.max(0, v - meanMag * 0.9);
        if (cleanAmp > 0) peaks.push({ freq, amp: cleanAmp });
      }
    }
  }
  if (extraLowPeaks && extraLowPeaks.length > 0 && peaks.length > 1) {
    peaks.sort((a, b) => a.freq - b.freq);
  }

  if (peaks.length === 0) {
    return { hpcp36, bass12, tonalEnergy: 0, tonality: 0, peaks };
  }

  // Klapuri-style fundamental-relative overtone subtraction:
  // Suppresses ONLY the portion of a peak explained by a strong lower fundamental's
  // harmonic series (h=2..6), so passive brass/string/guitar overtones (esp. 3rd=5th,
  // 5th=major 3rd!) don't trigger fifth errors or flip minor chords to major, while
  // genuinely played chord thirds and fifths remain strong!
  const strongThreshold = maxMag * 0.12;
  let strongCount = 0;
  for (const p of peaks) if (p.amp >= strongThreshold) strongCount++;
  const isSparseMono = enableOvertoneControl && strongCount <= 6;
  // Calibrated Klapuri harmonic attenuation (suppresses 2nd..6th harmonics of strong bass/lead
  // fundamentals — esp. 3rd=perfect 5th and 5th=major 3rd — while preserving real chord tones).
  const harmonicExpectedScale = isSparseMono
    ? [0, 0, 0.78, 0.62, 0.46, 0.38, 0.28, 0.20, 0.14]
    : enableOvertoneControl
    ? [0, 0, 0.60, 0.46, 0.34, 0.28, 0.20, 0.14, 0.10]
    : [0, 0, 0, 0, 0, 0, 0, 0, 0];

  // Work on residual amplitudes sorted from lowest frequency upward
  const residualAmps = peaks.map((p) => p.amp);
  if (enableOvertoneControl) {
    for (let i = 0; i < peaks.length; i++) {
      const f = peaks[i].freq;
      const lowerAmp = residualAmps[i];
      if (lowerAmp < peakFloor * 0.75) continue;
      for (let j = i + 1; j < peaks.length; j++) {
        const ratio = peaks[j].freq / f;
        if (ratio > 8.35) break;
        if (ratio < 1.92) continue;
        const h = Math.round(ratio);
        if (h >= 2 && h <= 8 && Math.abs(ratio - h) < 0.035) {
          const maxAtten = lowerAmp * harmonicExpectedScale[h];
          // Cap subtraction at 78% (polyphonic) / 90% (mono) so unison/doubled notes survive
          const cap = peaks[j].amp * (isSparseMono ? 0.90 : 0.78);
          const sub = Math.min(maxAtten, cap);
          residualAmps[j] = Math.max(0, residualAmps[j] - sub);
        }
      }
    }
  }

  let tonalEnergy = 0;
  for (let i = 0; i < peaks.length; i++) {
    const p = peaks[i];
    const cleanAmp = residualAmps[i];
    if (cleanAmp <= 1e-9) continue;

    // Clean linear amplitude weighting preserves true chord/fundamental contrast over quiet bleed
    const weight = cleanAmp * harmonicFreqWeight(p.freq);
    const midi = 69 + 12 * Math.log2(p.freq / 440);
    const bin36 = (((midi % 12) + 12) % 12) * 3;
    const baseIdx = Math.floor(bin36);
    const frac = bin36 - baseIdx;
    const w0 = Math.cos((frac * Math.PI) / 2);
    const w1 = Math.sin((frac * Math.PI) / 2);
    hpcp36[baseIdx % 36] += weight * w0 * w0;
    hpcp36[(baseIdx + 1) % 36] += weight * w1 * w1;

    if (p.freq >= 46 && p.freq <= 220) {
      const pc = ((Math.round(midi) % 12) + 12) % 12;
      bass12[pc] += cleanAmp * (p.freq <= 155 ? 1.15 : 0.85);
    }
    tonalEnergy += weight * weight;
  }

  return { hpcp36, bass12, tonalEnergy: Math.sqrt(tonalEnergy), tonality, peaks };
}

function estimateTuningOffset36(globalHpcp36: Float64Array): number {
  let re = 0;
  let im = 0;
  let total = 0;
  for (let k = 0; k < 36; k++) {
    const sub = k % 3;
    const angle = (2 * Math.PI * sub) / 3;
    re += globalHpcp36[k] * Math.cos(angle);
    im += globalHpcp36[k] * Math.sin(angle);
    total += globalHpcp36[k];
  }
  const mag = Math.hypot(re, im);
  if (total <= 1e-9 || mag / total < 0.08) return 0;
  let angle = Math.atan2(im, re);
  if (angle > Math.PI) angle -= 2 * Math.PI;
  return angle / (2 * Math.PI);
}

/**
 * Tuning-aligned HPCP-36 to Chroma-12 folding using nearest-semitone cosine weighting.
 * Unlike linear interpolation, bins at ±1/3 semitone from a note center map cleanly to
 * their true pitch class instead of leaking 33% energy into adjacent wrong semitones!
 */
function foldHpcp36ToChroma12(hpcp36: Float64Array, tuningSemitones: number): number[] {
  const chroma = new Array<number>(12).fill(0);
  const shiftBins = tuningSemitones * 3;
  for (let k = 0; k < 36; k++) {
    const v = hpcp36[k];
    if (v <= 0) continue;
    let aligned = (k - shiftBins) % 36;
    if (aligned < 0) aligned += 36;
    const pcFloat = aligned / 3;
    const nearest = Math.round(pcFloat) % 12;
    let diff = pcFloat - Math.round(pcFloat);
    if (diff > 6) diff -= 12;
    if (diff < -6) diff += 12;
    const absDiff = Math.abs(diff);
    // Focus tightly on true semitone center: bins within ±0.36 semitones map 100% cleanly;
    // only bins very close to a quarter-tone boundary (±0.36..0.5) share weight.
    if (absDiff <= 0.36) {
      const w = Math.cos(absDiff * Math.PI * 0.65);
      chroma[nearest] += v * w * w;
    } else {
      const pc0 = Math.floor(pcFloat) % 12;
      const pc1 = (pc0 + 1) % 12;
      const frac = pcFloat - Math.floor(pcFloat);
      chroma[pc0] += v * (1 - frac);
      chroma[pc1] += v * frac;
    }
  }
  return chroma;
}

function scoreKeyProfiles(chroma: number[], rootPc: number, mode: 'major' | 'minor'): number {
  if (mode === 'major') {
    const cKS = pearsonCorr(chroma, KS_MAJOR, rootPc);
    const cT = pearsonCorr(chroma, TEMP_MAJOR, rootPc);
    const cS = pearsonCorr(chroma, SHAATH_MAJOR, rootPc);
    const cE = pearsonCorr(chroma, EDMA_MAJOR, rootPc);
    const cB = pearsonCorr(chroma, BGATE_MAJOR, rootPc);
    return 0.12 * cKS + 0.24 * cT + 0.12 * cS + 0.22 * cE + 0.30 * cB;
  }
  const cKS = pearsonCorr(chroma, KS_MINOR, rootPc);
  const cT = pearsonCorr(chroma, TEMP_MINOR, rootPc);
  const cS = pearsonCorr(chroma, SHAATH_MINOR, rootPc);
  const cA = pearsonCorr(chroma, AEOLIAN_MINOR, rootPc);
  const cE = pearsonCorr(chroma, EDMA_MINOR, rootPc);
  const cB = pearsonCorr(chroma, BGATE_MINOR, rootPc);
  return 0.10 * cKS + 0.20 * cT + 0.10 * cS + 0.12 * cA + 0.20 * cE + 0.28 * cB;
}

interface RecognizedChordRun {
  rootPc: number;
  mode: 'major' | 'minor';
  frames: number;
  weight: number;
  isStrong: boolean;
}

/**
 * Lightweight frame-level 24-triad chord recognizer using both harmonic chroma
 * and bass pitch-class compatibility (distinguishing chord root, fifth, and third
 * in bass so alternating root-fifth bass lines NEVER double-count the fifth as a new chord!).
 */
function recognizeChordSequence(
  activeIndices: number[],
  frameChromas: number[][],
  frameBass: number[][],
  frameWeights: number[],
  inKeyMajPc: number
): { runs: RecognizedChordRun[]; hasBass: boolean } {
  // Diatonic chords belonging to the shared major/relative-minor key signature
  // plus harmonic minor V (major triad on (minRoot + 7) = (majRoot + 4)).
  const minRoot = (inKeyMajPc + 9) % 12;
  const diatonicChords: { rootPc: number; mode: 'major' | 'minor'; isHarmonicMinorV: boolean }[] = [
    { rootPc: inKeyMajPc, mode: 'major', isHarmonicMinorV: false }, // I / III
    { rootPc: (inKeyMajPc + 2) % 12, mode: 'minor', isHarmonicMinorV: false }, // ii / iv
    { rootPc: (inKeyMajPc + 4) % 12, mode: 'minor', isHarmonicMinorV: false }, // iii / v
    { rootPc: (inKeyMajPc + 5) % 12, mode: 'major', isHarmonicMinorV: false }, // IV / VI
    { rootPc: (inKeyMajPc + 7) % 12, mode: 'major', isHarmonicMinorV: false }, // V / VII
    { rootPc: minRoot, mode: 'minor', isHarmonicMinorV: false }, // vi / i
    { rootPc: (minRoot + 7) % 12, mode: 'major', isHarmonicMinorV: true }, // V/vi (harmonic minor V!)
  ];

  // Build bass presence check
  let bassFrames = 0;
  for (const idx of activeIndices) {
    let s = 0;
    for (let pc = 0; pc < 12; pc++) s += frameBass[idx][pc];
    if (s > 1e-6) bassFrames++;
  }
  const hasBass = activeIndices.length > 0 && bassFrames / activeIndices.length >= 0.25;

  // Score each frame against the 7 harmonic chords + slight transition smoothing (sticky Viterbi-lite)
  const numC = diatonicChords.length;
  const frameChordIdx: number[] = new Array(activeIndices.length).fill(-1);
  const frameConf: number[] = new Array(activeIndices.length).fill(0);

  let prevChoice = -1;
  for (let k = 0; k < activeIndices.length; k++) {
    const idx = activeIndices[k];
    const c = frameChromas[idx];
    const b = frameBass[idx];
    let cSum = 0;
    for (let pc = 0; pc < 12; pc++) cSum += c[pc];
    if (cSum <= 1e-6) continue;

    let bSum = 0;
    let bWinner = -1;
    let bMax = 0;
    for (let pc = 0; pc < 12; pc++) {
      bSum += b[pc];
      if (b[pc] > bMax) {
        bMax = b[pc];
        bWinner = pc;
      }
    }
    const hasReliableBass = bSum > 1e-6 && bMax / bSum > 0.24;

    let bestScore = -999;
    let secondScore = -999;
    let bestC = -1;

    for (let ci = 0; ci < numC; ci++) {
      const ch = diatonicChords[ci];
      const r = ch.rootPc;
      const th = (r + (ch.mode === 'major' ? 4 : 3)) % 12;
      const fi = (r + 7) % 12;

      const inTriad = c[r] * 1.1 + c[th] * 0.85 + c[fi] * 0.78;
      const outTriad = cSum - (c[r] + c[th] + c[fi]);
      // Penalize non-chord tones so Ab-C-Eb never gets confused with Cm or Eb
      let score = inTriad - 0.14 * outTriad;

      // Require harmonic minor V (e.g. E major in A minor) to clearly contain its raised 3rd (G#)
      if (ch.isHarmonicMinorV) {
        const minorThirdPc = (r + 3) % 12;
        if (c[th] < c[minorThirdPc] * 1.15 || c[th] / cSum < 0.08) {
          score -= 0.45;
        }
      }

      if (hasReliableBass) {
        const rShare = b[r] / bSum;
        const fiShare = b[fi] / bSum;
        const thShare = b[th] / bSum;
        // Root in bass is strongest signal; 5th/3rd in bass keeps the SAME chord active!
        if (bWinner === r) score += 0.38 * rShare + 0.16;
        else if (bWinner === fi) score += 0.22 * fiShare + 0.06;
        else if (bWinner === th) score += 0.18 * thShare + 0.04;
        else score -= 0.18;
      }

      // Strong temporal continuity when bass moves to the chord's own 5th or 3rd
      // (prevents Em7/B, A7/E, Dmaj7/A, Bm7/F# from falsely splitting into new chords!)
      if (ci === prevChoice) {
        score += hasReliableBass && (bWinner === fi || bWinner === th) ? 0.28 : 0.16;
      }

      if (score > bestScore) {
        secondScore = bestScore;
        bestScore = score;
        bestC = ci;
      } else if (score > secondScore) {
        secondScore = score;
      }
    }

    frameChordIdx[k] = bestC;
    frameConf[k] = Math.max(0, bestScore - secondScore);
    prevChoice = bestC;
  }

  // Collapse into runs, then drop 1-frame glitches inside sustained chords
  const rawRuns: RecognizedChordRun[] = [];
  for (let k = 0; k < activeIndices.length; k++) {
    const ci = frameChordIdx[k];
    if (ci < 0) continue;
    const ch = diatonicChords[ci];
    const w = frameWeights[activeIndices[k]];
    const last = rawRuns[rawRuns.length - 1];
    if (last && last.rootPc === ch.rootPc && last.mode === ch.mode) {
      last.frames++;
      last.weight += w;
    } else {
      rawRuns.push({
        rootPc: ch.rootPc,
        mode: ch.mode,
        frames: 1,
        weight: w,
        isStrong: frameConf[k] >= 0.05,
      });
    }
  }

  // Smooth out brief transient passing-chord blips (e.g. a 2-frame vocal note at a barline)
  // using an adaptive minimum duration relative to the track's sustained chord length.
  const merged: RecognizedChordRun[] = [];
  const multiFrameLens = rawRuns.filter((r) => r.frames >= 2).map((r) => r.frames);
  const medianLen = multiFrameLens.length >= 4 ? percentile(multiFrameLens, 0.5) : 0;
  const minRunFrames = medianLen >= 6 ? Math.max(2, Math.floor(medianLen * 0.42)) : 2;
  const adaptiveFiltered = rawRuns.filter((r) => r.frames >= minRunFrames);
  const filtered =
    adaptiveFiltered.length >= 4
      ? adaptiveFiltered
      : rawRuns.filter((r) => r.frames >= 2).length >= 3
      ? rawRuns.filter((r) => r.frames >= 2)
      : rawRuns;
  for (const r of filtered) {
    const last = merged[merged.length - 1];
    if (last && last.rootPc === r.rootPc && last.mode === r.mode) {
      last.frames += r.frames;
      last.weight += r.weight;
      last.isStrong = last.isStrong || r.isStrong;
    } else {
      merged.push({ ...r });
    }
  }

  return { runs: merged, hasBass };
}

/**
 * Full-song relative major/minor disambiguation WITHOUT blindly trusting the opening chord
 * or raw note-count histograms!
 *
 * Evaluates 5 independent harmonic & structural cues on the recognized chord progression:
 *  1. Chord duration occupancy on the I major chord vs i minor chord (immune to root+5th bass doubling!)
 *  2. Functional harmonic cadences across the entire song (ii-V-I, IV-V-I, V-I, IV-I vs V(maj)-i, iv-V-i, VI-VII-i, iv-i)
 *  3. Interior repeating chord-cycle phase anchor (skips one-time major/minor/off-key intros!)
 *  4. Raised harmonic-minor leading tone evidence (e.g. G# inside A minor)
 *  5. Phrase-ending resolution & monophonic melodic tonic emphasis (for bass-free vocal clips)
 */
function computeRelativeMinorPreference(
  majRootPc: number,
  minRootPc: number,
  frameChromas: number[][],
  frameBass: number[][],
  frameWeights: number[],
  frameInConsensus: boolean[],
  globalChroma: number[]
): number {
  const majDom = (majRootPc + 7) % 12;
  const majSub = (majRootPc + 5) % 12;
  const majII = (majRootPc + 2) % 12;
  const minDom = (minRootPc + 7) % 12;
  const minSub = (minRootPc + 5) % 12;
  const minVI = (minRootPc + 8) % 12;
  const minIII = (minRootPc + 3) % 12; // same pc as majRootPc
  const minVII = (minRootPc + 10) % 12;
  const minLeading = (minRootPc + 11) % 12;

  const activeWeights = frameWeights.filter((w) => w > 1e-6);
  if (activeWeights.length < 4) return 0;
  const floorW = percentile(activeWeights, 0.2);

  const activeIndices: number[] = [];
  for (let i = 0; i < frameWeights.length; i++) {
    if (frameWeights[i] >= floorW && frameInConsensus[i]) activeIndices.push(i);
  }
  if (activeIndices.length < 4) {
    for (let i = 0; i < frameWeights.length; i++) {
      if (frameWeights[i] >= floorW) activeIndices.push(i);
    }
  }
  if (activeIndices.length < 4) return 0;

  // Detect monophonic/vocal-only texture (sparse single notes, no bass, low simultaneous triad density)
  let polyFrames = 0;
  let totalBassE = 0;
  for (const idx of activeIndices) {
    const c = frameChromas[idx];
    let maxC = 0;
    for (let pc = 0; pc < 12; pc++) if (c[pc] > maxC) maxC = c[pc];
    let activePcs = 0;
    if (maxC > 1e-6) {
      for (let pc = 0; pc < 12; pc++) if (c[pc] >= maxC * 0.42) activePcs++;
    }
    if (activePcs >= 3) polyFrames++;
    for (let pc = 0; pc < 12; pc++) totalBassE += frameBass[idx][pc];
  }
  const isMonophonic = totalBassE <= 1e-5 && polyFrames / activeIndices.length < 0.22;

  // Special path for bass-free monophonic/solo vocal melodies: use pitch-class anchors,
  // phrase endings, dominant-to-tonic leaps, and raised leading-tone steps (NOT fake chord runs!).
  if (isMonophonic) {
    const framePitch: number[] = activeIndices.map((idx) => {
      const c = frameChromas[idx];
      let best = 0;
      for (let pc = 1; pc < 12; pc++) if (c[pc] > c[best]) best = pc;
      return best;
    });
    const lastPc = framePitch[framePitch.length - 1];
    const firstPc = framePitch[0];
    const minLeadRatio = globalChroma[minLeading] / Math.max(0.05, globalChroma[minRootPc]);
    const leadStep = minLeadRatio > 0.22 ? Math.min(1, (minLeadRatio - 0.16) * 2.2) : 0;

    let minEnd = 0, majEnd = 0;
    if (lastPc === minRootPc) minEnd += 1.0;
    else if (lastPc === majRootPc) majEnd += 1.0;
    if (firstPc === minRootPc) minEnd += 0.45;
    else if (firstPc === majRootPc) majEnd += 0.45;

    // Count melodic resolutions: leading->tonic and dominant->tonic
    let minRes = 0, majRes = 0;
    for (let i = 1; i < framePitch.length; i++) {
      const p = framePitch[i - 1];
      const q = framePitch[i];
      if (q === minRootPc && (p === minLeading || p === minDom)) minRes += 1;
      if (q === majRootPc && (p === (majRootPc + 11) % 12 || p === majDom)) majRes += 1;
    }
    const endDiff = (minEnd - majEnd) / (minEnd + majEnd + 0.8);
    const resDiff = (minRes - majRes) / (minRes + majRes + 1.5);
    return Math.max(-1, Math.min(1, 0.42 * endDiff + 0.26 * resDiff + 0.52 * leadStep));
  }

  // Polyphonic path: full 24-triad-aware chord recognition!
  const { runs, hasBass } = recognizeChordSequence(
    activeIndices,
    frameChromas,
    frameBass,
    frameWeights,
    majRootPc
  );
  if (runs.length === 0) return 0;

  // 1) Chord-duration occupancy on tonic I vs tonic i (NOT raw note counts!)
  let majDur = 0, minDur = 0;
  for (const r of runs) {
    if (r.rootPc === majRootPc && r.mode === 'major') majDur += r.weight;
    else if (r.rootPc === minRootPc && r.mode === 'minor') minDur += r.weight;
  }
  const chordDiff = (minDur - majDur) / Math.max(0.25, minDur + majDur);

  // 2) Interior repeating chord-loop phase anchor (lag 3, 4, 6, 8)
  //    Detect loop structure BEFORE scoring ambiguous cadences so a mid-loop
  //    VII -> III move inside a confirmed i-VI-III-VII minor loop is NOT
  //    misclassified as an authentic major V -> I cadence!
  let majAnchor = 0, minAnchor = 0, anchorW = 0;
  let loopFound = false;
  let loopLag = 0;
  let loopStart = -1;
  let loopLastChord: RecognizedChordRun | null = null;
  let loopAnchoredMinor = false;
  let loopAnchoredMajor = false;

  if (runs.length >= 6) {
    let bestLag = 4;
    let bestRate = 0;
    for (const lag of [4, 3, 8, 6]) {
      if (runs.length <= lag + 1) continue;
      let matches = 0;
      const total = runs.length - lag;
      for (let i = 0; i < total; i++) {
        if (runs[i].rootPc === runs[i + lag].rootPc && runs[i].mode === runs[i + lag].mode) {
          matches++;
        }
      }
      const rate = matches / total;
      if (rate > bestRate) {
        bestRate = rate;
        bestLag = lag;
      }
    }

    if (bestRate >= 0.5 && bestLag >= 3) {
      // Find start of first repeated pair (skips non-repeating intros!)
      for (let i = 0; i <= runs.length - bestLag - 2; i++) {
        if (
          runs[i].rootPc === runs[i + bestLag].rootPc &&
          runs[i].mode === runs[i + bestLag].mode &&
          runs[i + 1].rootPc === runs[i + bestLag + 1].rootPc &&
          runs[i + 1].mode === runs[i + bestLag + 1].mode
        ) {
          loopFound = true;
          loopLag = bestLag;
          loopStart = i;
          break;
        }
      }

      if (loopFound && loopStart >= 0) {
        const cycle = runs.slice(loopStart, loopStart + loopLag);
        const startChord = cycle[0];
        const endChord = cycle[cycle.length - 1];
        loopLastChord = endChord;

        if (startChord.rootPc === minRootPc && startChord.mode === 'minor') {
          loopAnchoredMinor = true;
          minAnchor += 3.4;
          anchorW += 3.4;
          if (endChord.rootPc === minVII || endChord.rootPc === minDom || endChord.rootPc === minSub) {
            minAnchor += 1.8;
            anchorW += 1.8;
          }
        } else if (startChord.rootPc === majRootPc && startChord.mode === 'major') {
          loopAnchoredMajor = true;
          majAnchor += 3.4;
          anchorW += 3.4;
          if (endChord.rootPc === majDom || endChord.rootPc === majSub) {
            majAnchor += 1.8;
            anchorW += 1.8;
          }
        }
      }
    }
  }

  // 3) Functional harmonic cadences on the clean chord progression
  let majCad = 0, minCad = 0;
  for (let i = 1; i < runs.length; i++) {
    const prev = runs[i - 1];
    const cur = runs[i];
    // Genuine harmonic-minor dominant V(major) -> i(minor) is extremely strong proof of minor!
    if (cur.rootPc === minRootPc && cur.mode === 'minor' && prev.rootPc === minDom && prev.mode === 'major') {
      minCad += 3.0;
    } else if (cur.rootPc === minRootPc && cur.mode === 'minor' && prev.rootPc === minDom && prev.mode === 'minor') {
      minCad += 1.3; // modal v -> i
    }
    // Authentic major cadence V -> I (in a confirmed minor-anchored loop, VII -> III
    // shares the exact same two chords and is a mid-loop move, NOT a major cadence!)
    if (
      cur.rootPc === majRootPc &&
      cur.mode === 'major' &&
      prev.rootPc === majDom &&
      prev.mode === 'major' &&
      !loopAnchoredMinor
    ) {
      majCad += 2.0;
    }
    // Plagal IV -> I / iv -> i (IV -> I shares identical roots with VI -> III in natural minor)
    if (
      cur.rootPc === majRootPc &&
      cur.mode === 'major' &&
      prev.rootPc === majSub &&
      prev.mode === 'major' &&
      !loopAnchoredMinor
    ) {
      majCad += 0.30;
    }
    if (
      cur.rootPc === minRootPc &&
      cur.mode === 'minor' &&
      prev.rootPc === minSub &&
      prev.mode === 'minor' &&
      !loopAnchoredMajor
    ) {
      minCad += 0.65;
    }
    // 3-chord functional cadences
    if (i >= 2) {
      const p2 = runs[i - 2];
      // ii -> V -> I or IV -> V -> I (authentic major cadence)
      if (
        cur.rootPc === majRootPc && cur.mode === 'major' &&
        prev.rootPc === majDom && prev.mode === 'major' &&
        (p2.rootPc === majII || p2.rootPc === majSub)
      ) {
        majCad += 1.6;
      }
      // iv -> V(maj) -> i (authentic harmonic minor cadence)
      if (
        cur.rootPc === minRootPc && cur.mode === 'minor' &&
        prev.rootPc === minDom && prev.mode === 'major' &&
        p2.rootPc === minSub
      ) {
        minCad += 1.6;
      }
      // Aeolian VI -> VII -> i OR III -> VII -> i (classic pop natural-minor loop closure!)
      if (
        cur.rootPc === minRootPc && cur.mode === 'minor' &&
        prev.rootPc === minVII && prev.mode === 'major' &&
        (p2.rootPc === minVI || p2.rootPc === minIII) &&
        !loopAnchoredMajor
      ) {
        minCad += 1.5;
      }
    }
  }
  const cadDiff = (minCad - majCad) / (minCad + majCad + 1.5);

  // 4) Final chord resolution — ONLY if the last chord is NOT merely the trailing chord
  //    of an unresolved repeating loop (prevents jazz ii-V-I-vi7 ending on vi7 from flipping to minor!)
  if (runs.length >= 2) {
    const last = runs[runs.length - 1];
    const prev = runs[runs.length - 2];
    const isUnresolvedLoopEnd =
      loopFound &&
      loopLastChord !== null &&
      last.rootPc === loopLastChord.rootPc &&
      last.mode === loopLastChord.mode;

    if (!isUnresolvedLoopEnd) {
      if (last.rootPc === minRootPc && last.mode === 'minor') {
        const bonus = prev.rootPc === minDom || prev.rootPc === minVII || prev.rootPc === minSub ? 1.5 : 0.8;
        minAnchor += bonus;
        anchorW += bonus;
      } else if (last.rootPc === majRootPc && last.mode === 'major') {
        const bonus = prev.rootPc === majDom || prev.rootPc === majSub ? 1.5 : 0.8;
        majAnchor += bonus;
        anchorW += bonus;
      }
    }
  }

  const anchorDiff = (minAnchor - majAnchor) / (anchorW + 1.2);

  // 5) Harmonic-minor leading tone evidence (e.g. G# in A minor) — guarded against tiny
  //    noise/bleed in clean major tracks so Major never flips falsely to relative Minor.
  const minLeadingRatio = globalChroma[minLeading] / Math.max(0.05, globalChroma[minRootPc]);
  const leadingBonus =
    minLeadingRatio > 0.28 && globalChroma[minLeading] > globalChroma[minVII] * 0.42
      ? Math.min(1.0, (minLeadingRatio - 0.22) * 2.1)
      : 0;

  // Combine signals with strong weight on genuine structural anchors & functional cadences
  // so I-V-vi-IV, ii7-V7-Imaj7-vi7, i-VI-III-VII, and harmonic minor ALL resolve accurately!
  const combined = loopFound && anchorW > 0
    ? 0.64 * anchorDiff + 0.30 * cadDiff + 0.10 * chordDiff + 0.52 * leadingBonus
    : hasBass
    ? 0.28 * anchorDiff + 0.44 * cadDiff + 0.26 * chordDiff + 0.55 * leadingBonus
    : 0.24 * anchorDiff + 0.42 * cadDiff + 0.22 * chordDiff + 0.55 * leadingBonus;

  return Math.max(-1, Math.min(1, combined));
}

export function analyzeMusicalKeyCore(
  audio: AudioChannelData,
  range?: AnalysisRange,
  onProgress?: (pct: number) => void,
  options?: AnalysisOptions
): KeyAnalysisResult {
  onProgress?.(5);
  // 11.025 kHz gives 2.69 Hz/bin with fftSize=4096 (4x sharper pitch resolution in low-mids!)
  // and keeps FULL 50% overlap across entire 5-minute songs quickly in the Web Worker.
  const sig = prepareSignal(audio, range, 11025, options);
  const fftSize = sig.mono.length >= 16384 ? 4096 : 2048;
  const hopSize = Math.floor(fftSize / 2); // ALWAYS 50% overlap!
  const secPerFrame = hopSize / sig.sampleRate;

  const midMaxBin = Math.min((fftSize >> 1) - 1, Math.ceil((3800 * fftSize) / sig.sampleRate) + 4);
  const midStft = computeStftMagnitudes(sig.mono, sig.stereoSplit, sig.sampleRate, fftSize, hopSize, midMaxBin);
  onProgress?.(20);

  // Dedicated high-resolution bass STFT at 5512.5 Hz (1.35 Hz/bin), exact timestamp-locked!
  const bassRate = Math.min(sig.sampleRate, 5512.5);
  const bassMono = resampleLinear(applyZeroPhaseAntiAlias(sig.mono, sig.sampleRate, bassRate), sig.sampleRate, bassRate);
  const bassStereo = sig.stereoSplit
    ? ([
        resampleLinear(applyZeroPhaseAntiAlias(sig.stereoSplit[0], sig.sampleRate, bassRate), sig.sampleRate, bassRate),
        resampleLinear(applyZeroPhaseAntiAlias(sig.stereoSplit[1], sig.sampleRate, bassRate), sig.sampleRate, bassRate),
      ] as [Float32Array, Float32Array])
    : undefined;
  const bassFft = fftSize === 4096 ? 4096 : 2048;
  const bassHop = Math.max(128, Math.round(secPerFrame * bassRate));
  const bassSecPerFrame = bassHop / bassRate;
  const bassMaxBin = Math.min((bassFft >> 1) - 1, Math.ceil((250 * bassFft) / bassRate) + 4);
  const bassStft = computeStftMagnitudes(bassMono, bassStereo, bassRate, bassFft, bassHop, bassMaxBin);
  onProgress?.(35);

  // Short HPSS median window (~0.35s) suppresses drum transients while preserving fast
  // plucked melodies and chord changes (avoids erasing short melody notes behind drones!)
  const hpssHalfTime = Math.max(1, Math.min(2, Math.round(0.22 / Math.max(0.08, secPerFrame))));
  const midHarm = separateHarmonic(midStft.frames, midStft.numBins, hpssHalfTime, 4);
  const bassHarm = separateHarmonic(bassStft.frames, bassStft.numBins, hpssHalfTime, 3);
  onProgress?.(55);

  const globalHpcp36 = new Float64Array(36);
  const frameHpcp36s: Float64Array[] = [];
  const frameBassRaw: Float64Array[] = [];
  const frameWeights: number[] = [];
  const frameTonalities: number[] = [];
  const frameEnergies: number[] = [];
  const frameTimesReal: number[] = [];

  for (let t = 0; t < midHarm.length; t++) {
    const timeOffsetSec = t * secPerFrame + (fftSize / 2) / sig.sampleRate;
    frameTimesReal.push(mapOffsetToRealSec(sig, t * secPerFrame));

    // Exact timestamp alignment between mid STFT frame and high-res bass STFT frame
    const bIdx = Math.min(
      Math.max(0, bassHarm.length - 1),
      Math.max(0, Math.round((timeOffsetSec - (bassFft / 2) / bassRate) / bassSecPerFrame))
    );
    const { bass12, tonalEnergy: bassEnergy, peaks: bassPeaks } = buildFrameHpcp36(
      bassHarm[bIdx],
      bassRate,
      bassFft,
      42,
      225,
      false
    );

    // Inject high-resolution bass fundamentals (< 72 Hz, 1.35 Hz/bin) into the mid frame
    // before Klapuri overtone control, eliminating Hann mainlobe smearing below 72 Hz while
    // accurately suppressing the 3rd (perfect 5th) and 5th (major 3rd) harmonics of bass roots!
    const lowSeeds = bassPeaks.filter((p) => p.freq >= 42 && p.freq < 72);
    const { hpcp36, tonalEnergy, tonality } = buildFrameHpcp36(
      midHarm[t],
      sig.sampleRate,
      fftSize,
      70,
      3600,
      true,
      lowSeeds
    );

    const energy = tonalEnergy + 0.5 * bassEnergy;
    // Tonality-weighted contribution strongly downweights drum breaks, noise, and silence
    const w = energy * (0.2 + 0.8 * tonality);
    frameHpcp36s.push(hpcp36);
    frameBassRaw.push(bass12);
    frameEnergies.push(energy);
    frameTonalities.push(tonality);
    frameWeights.push(w);

    for (let k = 0; k < 36; k++) globalHpcp36[k] += hpcp36[k] * (tonality > 0.12 ? tonality : 0);
  }
  onProgress?.(72);

  // Robust global tuning estimation (handles A4 = 432, 444, 448 Hz)
  const tuningSemitones = estimateTuningOffset36(globalHpcp36);
  const tuningHz = Number((440 * Math.pow(2, tuningSemitones / 12)).toFixed(1));

  // Robust 90th-percentile loudness cap so loud choruses NEVER crush quiet verses/bridges!
  const p90Energy = Math.max(1e-6, percentile(frameEnergies.filter((e) => e > 1e-6), 0.9));
  const activeFloor = Math.max(1e-6, p90Energy * 0.11);

  const frameChromas: number[][] = [];
  const frameBass: number[][] = [];
  const effectiveWeights: number[] = [];
  const globalChroma = new Array<number>(12).fill(0);
  let totalWeight = 0;

  for (let t = 0; t < frameHpcp36s.length; t++) {
    const raw12 = foldHpcp36ToChroma12(frameHpcp36s[t], tuningSemitones);
    const b12 = Array.from(frameBassRaw[t]);
    const rSum = raw12.reduce((a, b) => a + b, 0);
    // Preserve clean linear contrast between true chord roots/tones and weak bleed/overtones
    const norm12 = rSum > 1e-9 ? normalizeL2(raw12) : raw12;
    frameChromas.push(norm12);
    frameBass.push(b12);

    const isActive = frameEnergies[t] >= activeFloor && frameTonalities[t] >= 0.08;
    const cappedLoudness = Math.min(1.15, frameEnergies[t] / p90Energy);
    const w = isActive ? cappedLoudness * (0.25 + 0.75 * frameTonalities[t]) : 0;
    effectiveWeights.push(w);

    if (w > 0) {
      const bSum = b12.reduce((a, b) => a + b, 0);
      for (let pc = 0; pc < 12; pc++) {
        const bassBoost = bSum > 1e-6 ? 0.30 * (b12[pc] / bSum) : 0;
        globalChroma[pc] += (norm12[pc] + bassBoost) * w;
      }
      totalWeight += w;
    }
  }

  if (totalWeight <= 1e-9) {
    const fallbackRoot: PitchClass = 0;
    return {
      primary: {
        rootPc: fallbackRoot,
        mode: 'major',
        correlation: 0,
        relativeRootPc: 9,
        relativeMode: 'minor',
        confidenceScore: 10,
      },
      alternatives: [],
      scaleSuggestions: buildScaleSuggestions(fallbackRoot, 'major', new Array(12).fill(0)),
      chroma: new Array(12).fill(0),
      dominantPitchClasses: [],
      confidenceLabel: 'Low',
      confidenceScore: 10,
      isAmbiguous: true,
      ambiguityReasons: ['Audio appears silent or contains insufficient harmonic content.'],
      possibleModulation: false,
      segmentKeys: [],
      analyzedDurationSec: sig.durationSec,
      framesAnalyzed: midHarm.length,
      tuningHz,
      keyAgreementPct: 0,
      openingDiffersFromMain: false,
      sectionsAnalyzed: 0,
      coverageMode: sig.coverageMode,
      totalTrackDurationSec: sig.totalTrackDurationSec,
    };
  }

  // Overlapping section analysis across the ENTIRE song (8s sections, 4s hop; adapts to short clips!)
  const segDurationSec = sig.durationSec < 16 ? Math.max(3.5, sig.durationSec * 0.4) : 8.0;
  const segFrames = Math.max(4, Math.round(segDurationSec / Math.max(0.05, secPerFrame)));
  const segStep = Math.max(2, Math.round(segFrames / 2));

  interface RawSegment {
    startIdx: number;
    endIdx: number;
    startSec: number;
    endSec: number;
    rootPc: PitchClass;
    mode: 'major' | 'minor';
    bestKey: number;
    correlation: number;
    chroma: number[];
    weight: number;
  }
  const rawSegments: RawSegment[] = [];
  const segVotes = new Array<number>(24).fill(0);

  for (let start = 0; start < frameChromas.length; start += segStep) {
    const end = Math.min(frameChromas.length, start + segFrames);
    if (end - start < Math.max(3, Math.floor(segFrames * 0.45))) continue;

    const segC = new Array<number>(12).fill(0);
    let segW = 0;
    for (let t = start; t < end; t++) {
      const w = effectiveWeights[t];
      if (w <= 0) continue;
      for (let pc = 0; pc < 12; pc++) segC[pc] += frameChromas[t][pc] * w;
      segW += w;
    }
    if (segW <= 1e-6) continue;

    let bestScore = -2;
    let bestKey = 0;
    for (let root = 0; root < 12; root++) {
      const mMaj = scoreKeyProfiles(segC, root, 'major');
      if (mMaj > bestScore) { bestScore = mMaj; bestKey = root; }
      const mMin = scoreKeyProfiles(segC, root, 'minor');
      if (mMin > bestScore) { bestScore = mMin; bestKey = 12 + root; }
    }
    if (bestScore > 0.34) {
      segVotes[bestKey] += bestScore * segW;
      rawSegments.push({
        startIdx: start,
        endIdx: end,
        startSec: frameTimesReal[start] ?? sig.startSec,
        endSec: (frameTimesReal[end - 1] ?? sig.startSec) + secPerFrame,
        rootPc: (bestKey % 12) as PitchClass,
        mode: bestKey < 12 ? 'major' : 'minor',
        bestKey,
        correlation: Number(bestScore.toFixed(3)),
        chroma: normalizeMax(segC),
        weight: segW,
      });
    }
  }

  // Group votes by diatonic key signature (major + relative minor combined) so we don't split votes
  // across relative pairs when identifying outlier distraction intros!
  const majSigVotes = new Array<number>(12).fill(0);
  for (let k = 0; k < 24; k++) {
    const majPc = k < 12 ? k : ((k - 12) + 3) % 12;
    majSigVotes[majPc] += segVotes[k];
  }
  let consensusMajPc = 0;
  for (let p = 1; p < 12; p++) if (majSigVotes[p] > majSigVotes[consensusMajPc]) consensusMajPc = p;
  const consensusMinPc = ((consensusMajPc + 9) % 12) as PitchClass;

  // Section-level outlier filtering (NEVER discards single valid V, IV, or ii chord frames!)
  const frameInConsensus = new Array<boolean>(frameChromas.length).fill(true);
  let totalSigVote = majSigVotes.reduce((a, b) => a + b, 0);
  let hasRealModulation = false;
  let openingDiffersFromMain = false;

  if (rawSegments.length >= 3 && totalSigVote > 0) {
    const consensusShare = majSigVotes[consensusMajPc] / totalSigVote;
    // Detect whether the OPENING section disagrees with the rest of the track (e.g. off-key intro)
    const firstMajPc = rawSegments[0].mode === 'major' ? rawSegments[0].rootPc : (rawSegments[0].rootPc + 3) % 12;
    if (firstMajPc !== consensusMajPc && consensusShare >= 0.62) {
      openingDiffersFromMain = true;
    }

    // Check for sustained modulation: >= 2 consecutive strong segments sharing a DIFFERENT
    // non-relative key signature (distinguishes real key changes from 1-section intros/bridges!)
    let runDiffMaj = -1;
    let runLen = 0;
    for (const seg of rawSegments) {
      const segMaj = seg.mode === 'major' ? seg.rootPc : (seg.rootPc + 3) % 12;
      if (segMaj !== consensusMajPc && seg.correlation >= 0.56) {
        if (segMaj === runDiffMaj) {
          runLen++;
          if (runLen >= 2) hasRealModulation = true;
        } else {
          runDiffMaj = segMaj;
          runLen = 1;
        }
      } else {
        runDiffMaj = -1;
        runLen = 0;
      }
    }

    // Only downweight stark outlier sections (correlation < 0.25 with BOTH consensus major & minor)
    // when the rest of the song actually agrees strongly!
    if (consensusShare >= 0.55) {
      const frameKeepCount = new Float32Array(frameChromas.length);
      const frameOutlierCount = new Float32Array(frameChromas.length);
      for (const seg of rawSegments) {
        const sMaj = scoreKeyProfiles(seg.chroma, consensusMajPc, 'major');
        const sMin = scoreKeyProfiles(seg.chroma, consensusMinPc, 'minor');
        const bestCons = Math.max(sMaj, sMin);
        const segMajPc = seg.mode === 'major' ? seg.rootPc : (seg.rootPc + 3) % 12;
        const isOutlier = segMajPc !== consensusMajPc && bestCons < 0.30;
        for (let t = seg.startIdx; t < seg.endIdx; t++) {
          if (isOutlier) frameOutlierCount[t]++;
          else frameKeepCount[t]++;
        }
      }

      const cleanChroma = new Array<number>(12).fill(0);
      let cleanW = 0;
      for (let t = 0; t < frameChromas.length; t++) {
        const w = effectiveWeights[t];
        if (w <= 0) continue;
        const onlyOutlier = frameOutlierCount[t] > 0 && frameKeepCount[t] === 0;
        const keepW = onlyOutlier ? 0.08 : 1.0;
        if (onlyOutlier) frameInConsensus[t] = false;
        const b12 = frameBass[t];
        const bSum = b12.reduce((a, b) => a + b, 0);
        for (let pc = 0; pc < 12; pc++) {
          const bassBoost = bSum > 1e-6 ? 0.30 * (b12[pc] / bSum) : 0;
          cleanChroma[pc] += (frameChromas[t][pc] + bassBoost) * w * keepW;
        }
        cleanW += w * keepW;
      }
      if (cleanW > totalWeight * 0.42) {
        for (let pc = 0; pc < 12; pc++) globalChroma[pc] = cleanChroma[pc];
      }
    }
  }

  const rawChroma = normalizeMax(globalChroma);

  // Score all 24 keys (pure ensemble correlation in [-1, 1])
  const candidates: KeyCandidate[] = [];
  for (let root = 0; root < 12; root++) {
    for (const mode of ['major', 'minor'] as const) {
      const corr = scoreKeyProfiles(rawChroma, root, mode);
      const rel = getRelativeKey(root as PitchClass, mode);
      candidates.push({
        rootPc: root as PitchClass,
        mode,
        correlation: Math.max(-1, Math.min(1, corr)),
        relativeRootPc: rel.rootPc,
        relativeMode: rel.mode,
        confidenceScore: 0,
      });
    }
  }
  candidates.sort((a, b) => b.correlation - a.correlation);

  // Principled relative major/minor disambiguation across the FULL song
  const top = candidates[0];
  const topRel = candidates.find(
    (c) => c.rootPc === top.relativeRootPc && c.mode === top.relativeMode
  );
  let relativeTieBroken = false;
  if (topRel && top.correlation - topRel.correlation < 0.28) {
    const majCand = top.mode === 'major' ? top : topRel;
    const minCand = top.mode === 'minor' ? top : topRel;
    const minPref = computeRelativeMinorPreference(
      majCand.rootPc,
      minCand.rootPc,
      frameChromas,
      frameBass,
      effectiveWeights,
      frameInConsensus,
      rawChroma
    );
    const majAdj = majCand.correlation - minPref * 0.26;
    const minAdj = minCand.correlation + minPref * 0.26;
    if (minAdj > majAdj && top !== minCand) {
      const idx = candidates.indexOf(minCand);
      candidates.splice(idx, 1);
      candidates.unshift(minCand);
      relativeTieBroken = true;
    } else if (majAdj > minAdj && top !== majCand) {
      const idx = candidates.indexOf(majCand);
      candidates.splice(idx, 1);
      candidates.unshift(majCand);
      relativeTieBroken = true;
    }
  }

  const primary = candidates[0];
  const runnerUp = candidates[1];
  const margin = Math.max(0, primary.correlation - (runnerUp?.correlation ?? 0));

  // Trim displayed segmentKeys cleanly (keep representative timeline up to 12 items for long songs)
  const displaySegments = rawSegments.map((s) => ({
    startSec: s.startSec,
    endSec: s.endSec,
    rootPc: s.rootPc,
    mode: s.mode,
    correlation: s.correlation,
  }));

  let exactAgree = 0;
  let relAgree = 0;
  for (const sk of displaySegments) {
    if (sk.rootPc === primary.rootPc && sk.mode === primary.mode) {
      exactAgree++;
      relAgree++;
    } else if (sk.rootPc === primary.relativeRootPc && sk.mode === primary.relativeMode) {
      relAgree++;
    }
  }
  const agreePct = displaySegments.length > 0 ? Math.round((exactAgree / displaySegments.length) * 100) : 70;
  const relAgreePct = displaySegments.length > 0 ? Math.round((relAgree / displaySegments.length) * 100) : 70;
  const possibleModulation =
    displaySegments.length >= 4 && (hasRealModulation || relAgreePct < 60);

  // Calibrated confidence reflecting real correlation, margin, AND section agreement
  const baseConf = Math.max(0, Math.min(1, (primary.correlation - 0.28) / 0.62));
  const marginConf = Math.max(0, Math.min(1, margin / 0.16));
  const agreeConf = displaySegments.length >= 2 ? relAgree / displaySegments.length : 0.65;
  let overallConfidence = Math.round(
    Math.max(15, Math.min(96, (0.44 * baseConf + 0.28 * marginConf + 0.28 * agreeConf) * 100))
  );
  if (relativeTieBroken) {
    overallConfidence = Math.min(overallConfidence, 78);
  }
  if (possibleModulation) {
    overallConfidence = Math.min(overallConfidence, 64);
  }

  for (let i = 0; i < candidates.length; i++) {
    const c = candidates[i];
    const relScore = Math.max(0, Math.min(1, (c.correlation - 0.2) / 0.7));
    c.confidenceScore =
      i === 0
        ? overallConfidence
        : Math.round(Math.max(8, Math.min(overallConfidence - 3, relScore * 88)));
  }

  const ambiguityReasons: string[] = [];
  if (primary.correlation < 0.62) {
    ambiguityReasons.push('Low harmonic correlation with standard major/minor key profiles.');
  }
  if (margin < 0.04) {
    ambiguityReasons.push(
      `Very close match with ${formatKeyName(runnerUp.rootPc, runnerUp.mode, 'sharp')}.`
    );
  }
  if (openingDiffersFromMain && !possibleModulation) {
    ambiguityReasons.push(
      'The opening section differs from the rest of the recording; the primary key reflects the consensus across the full track.'
    );
  }
  if (possibleModulation) {
    ambiguityReasons.push(
      'Sustained sections of the recording point to different keys, suggesting a possible modulation or key change.'
    );
  }

  const confidenceLabel: 'High' | 'Moderate' | 'Low' =
    overallConfidence >= 72 && margin >= 0.035 && !possibleModulation
      ? 'High'
      : overallConfidence >= 48
      ? 'Moderate'
      : 'Low';

  const isAmbiguous = confidenceLabel === 'Low' || margin < 0.03 || possibleModulation;

  const dominantPitchClasses = ALL_PITCH_CLASSES.map((pc) => ({
    pc,
    weight: rawChroma[pc],
  }))
    .sort((a, b) => b.weight - a.weight)
    .slice(0, 5);

  onProgress?.(100);

  // Downsample timeline display only if > 12 segments on very long tracks
  const compactSegments =
    displaySegments.length <= 12
      ? displaySegments
      : displaySegments.filter((_, idx) => idx % Math.ceil(displaySegments.length / 12) === 0).slice(0, 12);

  return {
    primary,
    alternatives: candidates.slice(1, 5),
    scaleSuggestions: buildScaleSuggestions(primary.rootPc, primary.mode, rawChroma),
    chroma: rawChroma,
    dominantPitchClasses,
    confidenceLabel,
    confidenceScore: overallConfidence,
    isAmbiguous,
    ambiguityReasons,
    possibleModulation,
    segmentKeys: compactSegments,
    analyzedDurationSec: sig.durationSec,
    framesAnalyzed: midHarm.length,
    tuningHz,
    keyAgreementPct: agreePct,
    openingDiffersFromMain,
    sectionsAnalyzed: displaySegments.length,
    coverageMode: sig.coverageMode,
    totalTrackDurationSec: sig.totalTrackDurationSec,
  };
}

// =============================================================================
// 5. Multi-Band SuperFlux Onset Envelope (Shared by BPM & Time Signature)
// =============================================================================

export interface OnsetEnvelopeData {
  env: Float32Array;
  lowEnv: Float32Array; // 40–135 Hz (kick / sub-bass, below snare fundamental!)
  midEnv: Float32Array; // 135–2400 Hz (snare body / piano / vocal attacks)
  highEnv: Float32Array; // 2400–6500 Hz (hi-hats / cymbals / snare crack)
  chromaFluxEnv: Float32Array; // Harmonic chord-change novelty
  envRate: number;
  startSec: number;
  durationSec: number;
  totalTrackDurationSec: number;
  coverageMode: AnalysisCoverageMode;
  activeStartSec: number; // local offset after leading silence/fade
  activeEndSec: number;
  trimmedStart: boolean;
  onsetCount: number;
  hasPercussion: boolean;
  sourceSpans: { startSec: number; endSec: number; offsetSec: number }[];
}

/**
 * O(n) prefix-sum local mean subtraction (1.0 * mean) + half-wave rectification +
 * gentle temporal smoothing + robust 98.5th-percentile normalization.
 */
function normalizeBandEnvelope(raw: Float32Array): Float32Array {
  const n = raw.length;
  const out = new Float32Array(n);
  if (n === 0) return out;

  const prefix = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) prefix[i + 1] = prefix[i] + raw[i];

  const halfWin = 16; // ~0.37s window at 86.13 Hz
  const tmp = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const lo = Math.max(0, i - halfWin);
    const hi = Math.min(n - 1, i + halfWin);
    const mean = (prefix[hi + 1] - prefix[lo]) / (hi - lo + 1);
    tmp[i] = Math.max(0, raw[i] - mean);
  }

  // Light 3-tap smoothing reduces single-frame STFT jitter
  for (let i = 0; i < n; i++) {
    const prev = i > 0 ? tmp[i - 1] : tmp[i];
    const next = i < n - 1 ? tmp[i + 1] : tmp[i];
    out[i] = 0.2 * prev + 0.6 * tmp[i] + 0.2 * next;
  }

  const sorted = Array.from(out).sort((a, b) => a - b);
  const p985 = sorted[Math.min(n - 1, Math.floor(n * 0.985))] || 1e-6;
  const p999 = sorted[Math.min(n - 1, Math.floor(n * 0.999))] || p985;
  const scale = Math.max(1e-6, 0.72 * p985 + 0.28 * p999);
  for (let i = 0; i < n; i++) {
    out[i] = Math.min(1.6, out[i] / scale);
  }
  return out;
}

export function computeOnsetEnvelopeCore(
  audio: AudioChannelData,
  range?: AnalysisRange,
  onProgress?: (pct: number) => void,
  options?: AnalysisOptions
): OnsetEnvelopeData {
  onProgress?.(5);
  const sig = prepareSignal(audio, range, 22050, options);
  const fftSize = 1024;
  const hopSize = 256; // 86.13 Hz envelope rate (11.6 ms resolution)
  const envRate = sig.sampleRate / hopSize;
  const binHz = sig.sampleRate / fftSize;

  const { activeStartSec, activeEndSec, trimmedStart } = computeActiveSampleBounds(
    sig.mono,
    sig.sampleRate
  );

  const maxBin = Math.min((fftSize >> 1) - 1, Math.ceil((7000 * fftSize) / sig.sampleRate) + 3);
  const { frames } = computeStftMagnitudes(sig.mono, sig.stereoSplit, sig.sampleRate, fftSize, hopSize, maxBin);
  const nFrames = frames.length;
  onProgress?.(38);

  const b0 = Math.max(1, Math.floor(40 / binHz));
  const b1 = Math.min(frames[0]?.length ?? 1, Math.max(b0 + 2, Math.floor(135 / binHz)));
  const b2 = Math.min(frames[0]?.length ?? 1, Math.ceil(700 / binHz));
  const b3 = Math.min(frames[0]?.length ?? 1, Math.ceil(2400 / binHz));
  const b4 = Math.min(frames[0]?.length ?? 1, Math.ceil(6500 / binHz));

  const rawLow = new Float32Array(nFrames);
  const rawMid1 = new Float32Array(nFrames);
  const rawMid2 = new Float32Array(nFrames);
  const rawHigh = new Float32Array(nFrames);
  const rawChroma = new Float32Array(nFrames);

  const prevChroma = new Float32Array(12);
  const curChroma = new Float32Array(12);
  const gamma = 18;
  const superFluxLag = 2;

  const binToPc: number[] = [];
  for (let b = 0; b < b3; b++) {
    const f = b * binHz;
    binToPc.push(
      f >= 60 && f <= 2100 ? ((Math.round(69 + 12 * Math.log2(f / 440)) % 12) + 12) % 12 : -1
    );
  }

  for (let t = 0; t < nFrames; t++) {
    const cur = frames[t];
    if (t >= superFluxLag) {
      const ref = frames[t - superFluxLag];
      const maxB = cur.length - 1;
      for (let b = b0; b < b4; b++) {
        const rMax = Math.max(ref[Math.max(0, b - 1)], ref[b], ref[Math.min(maxB, b + 1)]);
        const diff = Math.log(1 + gamma * cur[b]) - Math.log(1 + gamma * rMax);
        if (diff > 0) {
          if (b < b1) rawLow[t] += diff;
          else if (b < b2) rawMid1[t] += diff;
          else if (b < b3) rawMid2[t] += diff;
          else rawHigh[t] += diff;
        }
      }
    }

    curChroma.fill(0);
    for (let b = b0; b < b3; b++) {
      const pc = binToPc[b];
      if (pc >= 0) curChroma[pc] += Math.log(1 + 6 * cur[b]);
    }
    let cNorm = 0;
    for (let pc = 0; pc < 12; pc++) cNorm += curChroma[pc] * curChroma[pc];
    cNorm = Math.sqrt(cNorm);
    if (cNorm > 1e-6) {
      let flux = 0;
      for (let pc = 0; pc < 12; pc++) {
        const v = curChroma[pc] / cNorm;
        const d = v - prevChroma[pc];
        if (d > 0) flux += d * d;
        prevChroma[pc] = prevChroma[pc] * 0.72 + v * 0.28;
      }
      rawChroma[t] = Math.sqrt(flux);
    }
  }

  // Mute artificial onset spikes across non-contiguous chunk splice boundaries (tracks > 5 min)
  if (sig.sourceSpans.length > 1) {
    for (let s = 1; s < sig.sourceSpans.length; s++) {
      const spFrame = Math.round(sig.sourceSpans[s].offsetSec * envRate);
      for (let d = -3; d <= 3; d++) {
        const idx = spFrame + d;
        if (idx >= 0 && idx < nFrames) {
          rawLow[idx] = 0;
          rawMid1[idx] = 0;
          rawMid2[idx] = 0;
          rawHigh[idx] = 0;
          rawChroma[idx] = 0;
        }
      }
    }
  }
  onProgress?.(72);

  // Normalize band energy by bin count so high band (~190 bins) doesn't automatically dwarf low band (~5 bins)!
  const a0 = Math.max(0, Math.floor(activeStartSec * envRate));
  const a1 = Math.min(nFrames, Math.ceil(activeEndSec * envRate));
  const lowBins = Math.max(1, b1 - b0);
  const highBins = Math.max(1, b4 - b3);
  let lowEnergy = 0, highEnergy = 0;
  let activeCount = Math.max(1, a1 - a0);
  for (let i = a0; i < a1; i++) {
    lowEnergy += rawLow[i] / lowBins;
    highEnergy += rawHigh[i] / highBins;
  }
  const hasPercussion = highEnergy > lowEnergy * 0.16 && highEnergy / activeCount > 0.008;

  const lowEnv = normalizeBandEnvelope(rawLow);
  const mid1Env = normalizeBandEnvelope(rawMid1);
  const mid2Env = normalizeBandEnvelope(rawMid2);
  const highEnv = normalizeBandEnvelope(rawHigh);
  const chromaFluxEnv = normalizeBandEnvelope(rawChroma);

  const midEnv = new Float32Array(nFrames);
  const env = new Float32Array(nFrames);
  for (let i = 0; i < nFrames; i++) {
    midEnv[i] = 0.55 * mid1Env[i] + 0.45 * mid2Env[i];
    if (hasPercussion) {
      env[i] = 0.34 * lowEnv[i] + 0.26 * mid1Env[i] + 0.22 * mid2Env[i] + 0.18 * highEnv[i];
    } else {
      env[i] = 0.28 * lowEnv[i] + 0.36 * mid1Env[i] + 0.26 * mid2Env[i] + 0.10 * chromaFluxEnv[i];
    }
  }

  let onsetCount = 0;
  let sumE = 0;
  for (let i = a0; i < a1; i++) sumE += env[i];
  const meanEnv = sumE / activeCount;
  const thr = Math.max(0.24, meanEnv * 1.9);
  let lastOnset = -10;
  for (let i = Math.max(1, a0); i < Math.min(nFrames - 1, a1); i++) {
    if (env[i] > thr && env[i] >= env[i - 1] && env[i] > env[i + 1] && i - lastOnset >= 5) {
      onsetCount++;
      lastOnset = i;
    }
  }

  onProgress?.(100);

  return {
    env,
    lowEnv,
    midEnv,
    highEnv,
    chromaFluxEnv,
    envRate,
    startSec: sig.startSec,
    durationSec: sig.durationSec,
    totalTrackDurationSec: sig.totalTrackDurationSec,
    coverageMode: sig.coverageMode,
    activeStartSec,
    activeEndSec,
    trimmedStart,
    onsetCount,
    hasPercussion,
    sourceSpans: sig.sourceSpans,
  };
}

// =============================================================================
// 6. BPM FINDER — Full-Song Multi-Window Tempogram + Ellis DP Beat Tracker
// =============================================================================

function computeAcfFft(sig: Float32Array, maxLag: number): Float64Array {
  const n = sig.length;
  const fftLen = nextPow2(n + maxLag + 1);
  const re = new Float64Array(fftLen);
  const im = new Float64Array(fftLen);

  let mean = 0;
  for (let i = 0; i < n; i++) mean += sig[i];
  mean /= Math.max(1, n);
  for (let i = 0; i < n; i++) re[i] = sig[i] - mean;

  fftInPlace(re, im, false);
  for (let i = 0; i < fftLen; i++) {
    re[i] = re[i] * re[i] + im[i] * im[i];
    im[i] = 0;
  }
  fftInPlace(re, im, true);

  const out = new Float64Array(maxLag + 1);
  const zero = re[0] || 1e-9;
  for (let lag = 0; lag <= maxLag; lag++) {
    const overlap = Math.max(1, n - lag);
    const biasFix = n / Math.max(n * 0.35, overlap);
    out[lag] = Math.max(0, (re[lag] / zero) * biasFix);
  }
  return out;
}

function interpArray(arr: Float64Array | Float32Array, pos: number): number {
  const idx = Math.floor(pos);
  if (idx < 0 || idx >= arr.length - 1) return 0;
  const frac = pos - idx;
  return arr[idx] + (arr[idx + 1] - arr[idx]) * frac;
}

/**
 * Wide log-Gaussian perceptual tempo prior centered at 116 BPM (sigma = 0.82 octaves).
 * Gentle enough to honor genuine slow ballads (60–72 BPM), compound 6/8 grooves (65–78 BPM),
 * and fast punk/DnB (160–178 BPM) while still breaking genuinely ambiguous octave ties cleanly.
 */
function tempoLogGaussianPrior(bpm: number): number {
  const octaves = Math.log2(bpm / 116);
  return Math.exp(-0.5 * Math.pow(octaves / 0.82, 2));
}

function scoreTempoCandidate(
  bpm: number,
  env: Float32Array,
  lowEnv: Float32Array,
  midEnv: Float32Array,
  acf: Float64Array,
  envRate: number
): { score: number; phase: number; onBeatRatio: number; acfVal: number; offToOn: number; offToOnLow: number } {
  const period = (60 * envRate) / bpm;
  if (period < 10 || period >= acf.length - 2) {
    return { score: -1, phase: 0, onBeatRatio: 0, acfVal: 0, offToOn: 1, offToOnLow: 1 };
  }

  // Balanced multi-level metrical comb (beat=1x, half-bar=2x, full-bar=4x):
  // Syncopated 4/4 loops (e.g. dotted-eighth 3-3-2, trap half-time, Tabla keherwa) can have
  // weak 1x ACF yet massive 2x and 4x bar-repeat ACF, distinguishing true tempo from 4/3x & 2/3x!
  const acf1 = interpArray(acf, period);
  const acf2 = period * 2 < acf.length - 2 ? interpArray(acf, period * 2) : acf1 * 0.6;
  const acf3 = period * 3 < acf.length - 2 ? interpArray(acf, period * 3) : acf2 * 0.55;
  const acf4 = period * 4 < acf.length - 2 ? interpArray(acf, period * 4) : acf2 * 0.55;
  const acfVal = 0.42 * acf1 + 0.26 * acf2 + 0.08 * acf3 + 0.24 * acf4;

  const steps = Math.max(16, Math.min(36, Math.round(period)));
  const tol = Math.max(1, Math.min(3, Math.round(period * 0.055)));
  let bestPhase = 0;
  let bestOn = -1;
  let bestOff = 0;
  let bestOnLow = 0;
  let bestOffLow = 0;
  let bestOnEnv = 0;
  let bestOffEnv = 0;

  for (let s = 0; s < steps; s++) {
    const phase = (s / steps) * period;
    let onSum = 0;
    let offSum = 0;
    let onLowSum = 0;
    let offLowSum = 0;
    let onEnvSum = 0;
    let offEnvSum = 0;
    let count = 0;

    for (let pos = phase; pos < env.length - 2; pos += period) {
      const i0 = Math.round(pos);
      const lo = Math.max(0, i0 - tol);
      const hi = Math.min(env.length - 1, i0 + tol);
      let pkOn = 0, pkOnL = 0, pkOnE = 0;
      for (let i = lo; i <= hi; i++) {
        const e = 0.55 * env[i] + 0.25 * lowEnv[i] + 0.20 * midEnv[i];
        if (e > pkOn) pkOn = e;
        if (lowEnv[i] > pkOnL) pkOnL = lowEnv[i];
        if (env[i] > pkOnE) pkOnE = env[i];
      }
      onSum += pkOn;
      onLowSum += pkOnL;
      onEnvSum += pkOnE;

      const offPos = pos + period * 0.5;
      if (offPos < env.length - 2) {
        const oi = Math.round(offPos);
        const oLo = Math.max(0, oi - tol);
        const oHi = Math.min(env.length - 1, oi + tol);
        let pkOff = 0, pkOffL = 0, pkOffE = 0;
        for (let i = oLo; i <= oHi; i++) {
          const e = 0.55 * env[i] + 0.25 * lowEnv[i] + 0.20 * midEnv[i];
          if (e > pkOff) pkOff = e;
          if (lowEnv[i] > pkOffL) pkOffL = lowEnv[i];
          if (env[i] > pkOffE) pkOffE = env[i];
        }
        offSum += pkOff;
        offLowSum += pkOffL;
        offEnvSum += pkOffE;
      }
      count++;
    }

    if (count > 0) {
      const avgOn = onSum / count;
      if (avgOn > bestOn) {
        bestOn = avgOn;
        bestPhase = phase;
        bestOff = offSum / count;
        bestOnLow = onLowSum / count;
        bestOffLow = offLowSum / count;
        bestOnEnv = onEnvSum / count;
        bestOffEnv = offEnvSum / count;
      }
    }
  }

  const offToOn = bestOn > 1e-6 ? bestOff / bestOn : 1;
  const offToOnLow = bestOnLow > 1e-6 ? bestOffLow / bestOnLow : 0;
  const offToOnEnv = bestOnEnv > 1e-6 ? bestOffEnv / bestOnEnv : 0;

  // Contrast measures how cleanly this tempo separates real beats from mid-beat space
  const beatContrast = Math.max(0, bestOn - 0.35 * bestOff);
  const tempoPrior = tempoLogGaussianPrior(bpm);
  // Only penalize completely unperiodic candidates (remember syncopated 4/4 can have weak a1 but huge a2/a4!)
  const emptyBeatPenalty = Math.max(acf1, acf2, acf4) < 0.10 ? 0.55 : 1.0;

  // Guard against 1/2 subharmonic ONLY when the mid-beat genuinely carries strong kick/snare
  // energy (preserves slow ballads at 60-72 BPM and compound 6/8 with quiet 8th-note hats!)
  let subPenalty = 1.0;
  const halfLag = period * 0.5;
  const doubleAcf = halfLag >= 10 && bpm * 2 <= 210 ? interpArray(acf, halfLag) : 0;
  if (
    bpm < 78 &&
    bpm * 2 <= 160 &&
    doubleAcf > acf1 * 0.72 &&
    (offToOnLow > 0.40 || offToOn > 0.64)
  ) {
    subPenalty *= 0.66;
  }

  // Gentle guard against extreme double-time ONLY when the half-time beat has clean spacing
  // (preserves genuine 160 BPM punk & 174 BPM DnB where half-time traps the snare/kick in the middle!)
  if (bpm > 158 && bpm * 0.5 >= 74 && offToOn < 0.60 && offToOnLow < 0.50) {
    const halfBeat = bpm * 0.5;
    const hP = (60 * envRate) / halfBeat;
    const hTol = Math.max(1, Math.min(3, Math.round(hP * 0.055)));
    let hOn = 0, hOff = 0, hCnt = 0;
    for (let pos = 0; pos < env.length - 2; pos += hP) {
      const oi = Math.round(pos + hP * 0.5);
      const i0 = Math.round(pos);
      let pkO = 0, pkF = 0;
      for (let i = Math.max(0, i0 - hTol); i <= Math.min(env.length - 1, i0 + hTol); i++) {
        if (lowEnv[i] > pkO) pkO = lowEnv[i];
      }
      for (let i = Math.max(0, oi - hTol); i <= Math.min(env.length - 1, oi + hTol); i++) {
        if (lowEnv[i] > pkF) pkF = lowEnv[i];
      }
      hOn += pkO;
      hOff += pkF;
      hCnt++;
    }
    const halfLowRatio = hCnt > 0 && hOn > 1e-6 ? hOff / hOn : 0;
    if (halfLowRatio < 0.45) {
      subPenalty *= 0.84;
    }
  }

  const onBeatRatio = bestOn / Math.max(1e-6, bestOn + bestOff);
  const rawScore = 0.60 * acfVal + 0.40 * Math.min(1.2, beatContrast + 0.32 * bestOn);
  const score = rawScore * tempoPrior * emptyBeatPenalty * subPenalty;

  return { score, phase: bestPhase, onBeatRatio, acfVal, offToOn, offToOnLow };
}

/**
 * Dense 1-BPM multi-harmonic ACF comb scan across 52..202 BPM.
 * Never misses the true beat lag even when 2-bar chord changes dominate top ACF peaks!
 */
function findDenseTempoCandidates(
  acf: Float64Array,
  envRate: number,
  minBpm = 52,
  maxBpm = 202,
  maxCandidates = 14
): number[] {
  const grid: { bpm: number; score: number }[] = [];
  for (let b = minBpm; b <= maxBpm; b += 1) {
    const p = (60 * envRate) / b;
    if (p < 10 || p >= acf.length - 2) continue;
    const a1 = interpArray(acf, p);
    const a2 = p * 2 < acf.length - 2 ? interpArray(acf, p * 2) : a1 * 0.6;
    const a3 = p * 3 < acf.length - 2 ? interpArray(acf, p * 3) : a2 * 0.55;
    const a4 = p * 4 < acf.length - 2 ? interpArray(acf, p * 4) : a2 * 0.55;
    const comb = (0.42 * a1 + 0.26 * a2 + 0.08 * a3 + 0.24 * a4) * tempoLogGaussianPrior(b);
    grid.push({ bpm: b, score: comb });
  }

  // Pick local maxima of the comb spectrum
  const localMax: { bpm: number; score: number }[] = [];
  for (let i = 1; i < grid.length - 1; i++) {
    if (grid[i].score >= grid[i - 1].score && grid[i].score >= grid[i + 1].score && grid[i].score > 0.03) {
      localMax.push(grid[i]);
    }
  }
  localMax.sort((a, b) => b.score - a.score);

  const chosen: number[] = [];
  const pushUnique = (bpm: number) => {
    if (bpm < 48 || bpm > 210) return;
    if (!chosen.some((x) => Math.abs(x - bpm) < 2.2)) chosen.push(bpm);
  };

  for (const m of localMax.slice(0, 8)) {
    pushUnique(m.bpm);
    pushUnique(m.bpm * 2);
    pushUnique(m.bpm * 0.5);
    pushUnique(m.bpm * 1.5);
    pushUnique(m.bpm * (2 / 3));
    pushUnique(m.bpm * 0.75);
    pushUnique(m.bpm * (4 / 3));
    if (chosen.length >= maxCandidates + 10) break;
  }

  return chosen.slice(0, Math.max(maxCandidates, 20));
}

function measureBarCoherence(acf: Float64Array, envRate: number, bpm: number): {
  a1: number;
  a2: number;
  a4: number;
  barMetric: number;
} {
  const p = (60 * envRate) / bpm;
  const a1 = p >= 10 && p < acf.length - 2 ? Math.max(0, interpArray(acf, p)) : 0;
  const a2 = p * 2 < acf.length - 2 ? Math.max(0, interpArray(acf, p * 2)) : a1 * 0.5;
  const a4 = p * 4 < acf.length - 2 ? Math.max(0, interpArray(acf, p * 4)) : a2 * 0.5;
  // Measures true 4/4 / binary-meter coherence (beat, half-bar, full bar)
  const barMetric = 0.28 * a1 + 0.34 * a2 + 0.38 * a4;
  return { a1, a2, a4, barMetric };
}

/**
 * Principled octave & ratio (2x, 0.5x, 0.75x, 1.5x) resolver comparing candidate BPMs
 * directly against their binary-bar metrical coherence (beat, half-bar, full-bar ACF)
 * so dotted-eighth (4/3x) and dotted-quarter (2/3x) syncopations resolve cleanly to the
 * true musical pulse across Western, Pop, Trap, and Indian Tabla/Ghatam rhythms!
 */
function resolveTempoOctaveAndRatio(
  bestBpm: number,
  bestScore: number,
  scoredMap: { bpm: number; score: number; acfVal: number; offToOn: number; offToOnLow: number }[],
  env: Float32Array,
  lowEnv: Float32Array,
  midEnv: Float32Array,
  acf: Float64Array,
  envRate: number
): { bpm: number; score: number; acfVal: number } {
  let curBpm = bestBpm;
  let cur = scoreTempoCandidate(curBpm, env, lowEnv, midEnv, acf, envRate);
  let curBar = measureBarCoherence(acf, envRate, curBpm);

  const evalBpm = (target: number) => {
    if (target < 48 || target > 210) return null;
    const hit = scoredMap.find((s) => Math.abs(s.bpm - target) < 2.2);
    const s = scoreTempoCandidate(target, env, lowEnv, midEnv, acf, envRate);
    const bar = measureBarCoherence(acf, envRate, target);
    return {
      bpm: target,
      score: s.score,
      phase: s.phase,
      onBeatRatio: s.onBeatRatio,
      acfVal: s.acfVal,
      offToOn: s.offToOn,
      offToOnLow: s.offToOnLow,
      bar,
      cached: hit,
    };
  };

  // Evaluate exact target AND small ±1.5% local neighborhood so rounded seed BPMs
  // (e.g. 134.3 * 0.75 = 100.7) don't miss a sharp full-bar ACF peak (at 100.0).
  const bestBarNear = (center: number) => {
    let best = measureBarCoherence(acf, envRate, center);
    let bestB = center;
    for (const d of [-0.015, -0.008, 0.008, 0.015]) {
      const tb = center * (1 + d);
      if (tb < 48 || tb > 210) continue;
      const m = measureBarCoherence(acf, envRate, tb);
      if (m.barMetric > best.barMetric) {
        best = m;
        bestB = tb;
      }
    }
    return { bar: best, bpm: bestB };
  };

  // 1) Guard against half-time collapse (e.g. 50 BPM on 100, 64 on 128, 80 on 160 punk, 87 on 174 DnB)
  //    Only double when the mid-beat genuinely carries strong kick/snare energy (not just light hats),
  //    preserving true slow ballads (60-68 BPM), half-time trap (75 BPM), and compound 6/8 tracks!
  if (curBpm < 74) {
    const dbl = evalBpm(curBpm * 2);
    const strongHalfBeat = cur.offToOn > 0.64 || cur.offToOnLow > 0.45;
    if (dbl && dbl.bpm <= 160 && dbl.bar.barMetric >= curBar.barMetric * 0.72 && strongHalfBeat) {
      curBpm = dbl.bpm;
      cur = dbl;
      curBar = dbl.bar;
    }
  } else if (curBpm >= 74 && curBpm < 98) {
    const dbl = evalBpm(curBpm * 2);
    const unmistakableBackbeatInMiddle = cur.offToOn > 0.74 && cur.offToOnLow > 0.52;
    if (
      dbl &&
      dbl.bpm <= 192 &&
      unmistakableBackbeatInMiddle &&
      dbl.offToOn < cur.offToOn * 0.72 &&
      dbl.bar.barMetric >= curBar.barMetric * 0.52
    ) {
      curBpm = dbl.bpm;
      cur = dbl;
      curBar = dbl.bar;
    }
  }

  // 2) Resolve 4/3 dotted-eighth trap (e.g. 133 -> 100, 120 -> 90, 106.7 -> 80)
  //    In 4/4, the true tempo (0.75x) produces strong half-bar (a2), full-bar (a4), or
  //    primary-beat (a1) ACF compared to the 4/3x syncopation!
  if (curBpm >= 96 && curBpm <= 168) {
    const near34 = bestBarNear(curBpm * 0.75);
    const down34 = evalBpm(near34.bpm);
    if (
      down34 &&
      down34.bpm >= 72 &&
      (near34.bar.barMetric > curBar.barMetric * 1.05 ||
        (near34.bar.a4 > curBar.a4 * 1.45 && near34.bar.a4 > 0.25) ||
        (near34.bar.a4 > curBar.a4 * 1.25 && near34.bar.a2 > curBar.a2 * 1.15) ||
        (near34.bar.a1 > curBar.a1 * 1.15 && near34.bar.barMetric >= curBar.barMetric * 0.96) ||
        (near34.bar.a1 > curBar.a1 * 0.98 && near34.bar.a4 >= curBar.a4 * 0.95))
    ) {
      curBpm = down34.bpm;
      cur = down34;
      curBar = near34.bar;
    }
  }

  // 3) Resolve 2/3 dotted-quarter trap (e.g. 100 -> 150, 93 -> 140, 117 -> 175)
  //    The true tempo (1.5x) aligns with 1-bar (a4) or strong fundamental beat (a1)
  //    far better than the dotted-quarter lag!
  if (curBpm >= 56 && curBpm <= 122) {
    const near32 = bestBarNear(curBpm * 1.5);
    const up32 = evalBpm(near32.bpm);
    if (
      up32 &&
      up32.bpm <= 182 &&
      (near32.bar.barMetric > curBar.barMetric * 1.10 ||
        (near32.bar.a4 > curBar.a4 * 1.65 && near32.bar.a4 > 0.30) ||
        (near32.bar.a1 > curBar.a1 * 1.45 && near32.bar.a1 > 0.35))
    ) {
      curBpm = up32.bpm;
      cur = up32;
      curBar = near32.bar;
    }
  }

  // 4) Guard against double-time jump (e.g. 176..200 BPM on 88..100 BPM loops)
  //    Preserve genuine fast punk (160 BPM) and DnB (174 BPM) unless half-time has
  //    decisively stronger bar coherence AND does not trap a snare/kick in the middle!
  if (curBpm > 158) {
    const half = evalBpm(curBpm * 0.5);
    const halfHasMidBackbeat = half ? half.offToOn > 0.64 || half.offToOnLow > 0.48 : false;
    if (
      half &&
      half.bpm >= 72 &&
      !halfHasMidBackbeat &&
      ((half.bar.barMetric > curBar.barMetric * 1.18 && cur.offToOn < 0.52) ||
        (curBpm >= 184 && half.bar.barMetric >= curBar.barMetric * 0.80))
    ) {
      curBpm = half.bpm;
      cur = half;
    }
  } else if (curBpm >= 112 && curBpm <= 158) {
    // Guard true slow ballads (58..78 BPM) where steady quiet 8th-note hi-hats pull the
    // tempo prior to 2x. Only drop when the half-time mid-beat is purely quiet hats
    // (no kick/snare backbeat!) and the slow pulse has strong bar/beat periodicity.
    const half = evalBpm(curBpm * 0.5);
    if (
      half &&
      half.bpm >= 58 &&
      half.offToOn < 0.42 &&
      half.offToOnLow < 0.16 &&
      half.bar.a4 > 0.42 &&
      half.bar.barMetric >= curBar.barMetric * 0.90
    ) {
      curBpm = half.bpm;
      cur = half;
    }
  }

  void bestScore;
  return { bpm: curBpm, score: cur.score, acfVal: cur.acfVal };
}

function estimateWindowBpm(
  envSlice: Float32Array,
  lowSlice: Float32Array,
  midSlice: Float32Array,
  envRate: number
): { bpm: number; conf: number; score: number } {
  const minBpm = 48;
  const maxBpm = 210;
  const minLag = Math.max(10, Math.floor((60 * envRate) / maxBpm));
  const maxLag = Math.min(Math.floor(envSlice.length * 0.48), Math.ceil((60 * envRate) / minBpm));
  if (maxLag <= minLag + 4) return { bpm: 0, conf: 0, score: 0 };

  // Cover full 4-beat bar lag (up to 65% of window) so a4 works down to slow tempos (60-88 BPM)!
  const acfMaxLag = Math.min(Math.floor(envSlice.length * 0.65), Math.ceil((60 * envRate) / 48) * 4 + 8);
  const acf = computeAcfFft(envSlice, Math.max(maxLag, acfMaxLag));
  const candBpms = findDenseTempoCandidates(acf, envRate, 52, 200, 12);
  if (candBpms.length === 0) return { bpm: 0, conf: 0, score: 0 };

  let bestBpm = candBpms[0] ?? 120;
  let bestScore = -1;
  let bestAcf = 0;
  const scored: { bpm: number; score: number; acfVal: number; offToOn: number; offToOnLow: number }[] = [];

  for (const b of candBpms) {
    const res = scoreTempoCandidate(b, envSlice, lowSlice, midSlice, acf, envRate);
    scored.push({ bpm: b, score: res.score, acfVal: res.acfVal, offToOn: res.offToOn, offToOnLow: res.offToOnLow });
    if (res.score > bestScore) {
      bestScore = res.score;
      bestBpm = b;
      bestAcf = res.acfVal;
    }
  }

  const resolved = resolveTempoOctaveAndRatio(
    bestBpm,
    bestScore,
    scored,
    envSlice,
    lowSlice,
    midSlice,
    acf,
    envRate
  );

  return {
    bpm: resolved.bpm,
    conf: Math.max(0, Math.min(1, resolved.acfVal * 1.45)),
    score: resolved.score,
  };
}

/**
 * Ellis (2007) Dynamic Programming Beat Tracker.
 * Supports arbitrary slice offsets so both steady full tracks AND tempo-changing
 * multi-regime tracks stay tightly locked to actual musical beats!
 */
function trackBeatsDP(
  env: Float32Array,
  lowEnv: Float32Array,
  envRate: number,
  targetBpm: number,
  timeOffsetSec: number,
  activeStartOffsetSec = 0
): { beatTimesSec: number[]; beatConsistency: number; hitRatio: number } {
  const n = env.length;
  const period = (60 * envRate) / targetBpm;
  if (n < period * 2) return { beatTimesSec: [], beatConsistency: 0, hitRatio: 0 };

  const minD = Math.max(4, Math.floor(period * 0.5));
  const maxD = Math.min(n - 1, Math.ceil(period * 1.85));
  const alpha = 14.0;

  const dp = new Float64Array(n);
  const back = new Int32Array(n).fill(-1);

  const localScore = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    localScore[i] = 0.65 * env[i] + 0.35 * lowEnv[i];
  }

  for (let t = 0; t < n; t++) {
    let bestPrevScore = -1e9;
    let bestPrev = -1;
    const dStart = Math.max(minD, 1);
    const dEnd = Math.min(maxD, t);
    for (let d = dStart; d <= dEnd; d++) {
      const prevIdx = t - d;
      const pen = alpha * Math.pow(Math.log(d / period), 2);
      const val = dp[prevIdx] - pen;
      if (val > bestPrevScore) {
        bestPrevScore = val;
        bestPrev = prevIdx;
      }
    }
    if (bestPrev >= 0 && bestPrevScore > 0) {
      dp[t] = localScore[t] + bestPrevScore;
      back[t] = bestPrev;
    } else {
      dp[t] = localScore[t];
      back[t] = -1;
    }
  }

  const tailStart = Math.max(0, Math.floor(n - period * 1.6));
  let cur = tailStart;
  for (let t = tailStart + 1; t < n; t++) {
    if (dp[t] > dp[cur]) cur = t;
  }

  const indices: number[] = [];
  while (cur >= 0) {
    indices.push(cur);
    cur = back[cur];
  }
  indices.reverse();

  const beatTimesSec = indices.map((idx) => timeOffsetSec + idx / envRate);

  let beatConsistency = 0;
  let hitCount = 0;
  let sumE = 0;
  for (let i = 0; i < n; i++) sumE += localScore[i];
  const meanEnv = sumE / Math.max(1, n);
  for (const idx of indices) {
    if (localScore[idx] > meanEnv * 1.12) hitCount++;
  }
  const hitRatio = indices.length > 0 ? hitCount / indices.length : 0;

  if (beatTimesSec.length >= 4) {
    const ibis: number[] = [];
    for (let i = 1; i < beatTimesSec.length; i++) ibis.push(beatTimesSec[i] - beatTimesSec[i - 1]);
    const meanIbi = ibis.reduce((a, b) => a + b, 0) / ibis.length;
    const varIbi = ibis.reduce((a, b) => a + (b - meanIbi) * (b - meanIbi), 0) / ibis.length;
    const cv = Math.sqrt(varIbi) / Math.max(1e-6, meanIbi);
    beatConsistency = Math.max(0, Math.min(1, 1 - cv * 2.2));
  }

  void activeStartOffsetSec;
  return { beatTimesSec, beatConsistency, hitRatio };
}

function mapEnvIdxToRealSec(data: OnsetEnvelopeData, envIdx: number): number {
  const offsetSec = envIdx / data.envRate;
  if (data.sourceSpans.length === 1) {
    return data.sourceSpans[0].startSec + offsetSec;
  }
  for (let i = data.sourceSpans.length - 1; i >= 0; i--) {
    const sp = data.sourceSpans[i];
    if (offsetSec >= sp.offsetSec) {
      return sp.startSec + (offsetSec - sp.offsetSec);
    }
  }
  return data.startSec + offsetSec;
}

export function estimateBpmFromEnvelopeCore(
  data: OnsetEnvelopeData,
  onProgress?: (pct: number) => void
): BpmAnalysisResult {
  const { env, lowEnv, midEnv, envRate, durationSec, onsetCount } = data;
  onProgress?.(18);

  // Use the active (non-silent, non-fade) core of the recording for tempogram & ACF!
  const a0 = Math.max(0, Math.floor(data.activeStartSec * envRate));
  const a1 = Math.min(env.length, Math.max(a0 + 64, Math.ceil(data.activeEndSec * envRate)));
  const actEnv = env.subarray(a0, a1);
  const actLow = lowEnv.subarray(a0, a1);
  const actMid = midEnv.subarray(a0, a1);
  const actLen = actEnv.length;

  // Multi-window tempogram across ENTIRE active song (12s–14s overlapping windows, 4.5s–5s hop)
  // Longer windows eliminate false tempo-change triggers from single drum fills or pickups!
  const winSec = actLen / envRate >= 40 ? 14.0 : 10.0;
  const hopSec = actLen / envRate >= 40 ? 5.0 : 4.0;
  const minWindowSamples = Math.min(actLen, Math.round(winSec * envRate));
  const hopSamples = Math.max(Math.round(hopSec * envRate), Math.floor(minWindowSamples / 3));

  const segmentTempos: TempoSegment[] = [];
  if (actLen >= Math.round(13.0 * envRate)) {
    for (let start = 0; start + minWindowSamples <= actLen; start += hopSamples) {
      const end = Math.min(actLen, start + minWindowSamples);
      const wEnv = actEnv.subarray(start, end);
      const wLow = actLow.subarray(start, end);
      const wMid = actMid.subarray(start, end);

      // Skip near-silent breakdown windows
      let wMean = 0;
      for (let i = 0; i < wEnv.length; i++) wMean += wEnv[i];
      wMean /= Math.max(1, wEnv.length);
      if (wMean < 0.04) continue;

      const wRes = estimateWindowBpm(wEnv, wLow, wMid, envRate);
      if (wRes.bpm > 0 && wRes.conf > 0.14) {
        segmentTempos.push({
          startSec: mapEnvIdxToRealSec(data, a0 + start),
          endSec: mapEnvIdxToRealSec(data, a0 + end),
          bpm: Number(wRes.bpm.toFixed(1)),
          confidence: Number(wRes.conf.toFixed(2)),
        });
      }
    }
  }
  onProgress?.(50);

  // Cluster segment BPMs (folding pure octave flips so 90 vs 180 doesn't falsely flag a tempo change!)
  const clusters: { bpmSum: number; count: number; wSum: number; segIndices: number[] }[] = [];
  segmentTempos.forEach((seg, idx) => {
    const match = clusters.find((cl) => {
      const mean = cl.bpmSum / cl.count;
      const r = seg.bpm / mean;
      return Math.abs(r - 1) < 0.06;
    });
    if (match) {
      match.bpmSum += seg.bpm;
      match.count++;
      match.wSum += seg.confidence;
      match.segIndices.push(idx);
    } else {
      clusters.push({ bpmSum: seg.bpm, count: 1, wSum: seg.confidence, segIndices: [idx] });
    }
  });
  clusters.sort((a, b) => b.wSum - a.wSum);

  // Require real sustained tempo shift (avoid single noisy fill triggering tempoChangeDetected!)
  let tempoChangeDetected = false;
  let secondaryTempoBpm: number | undefined;
  if (clusters.length >= 2) {
    const c1 = clusters[0];
    const c2 = clusters[1];
    const b1 = c1.bpmSum / c1.count;
    const b2 = c2.bpmSum / c2.count;
    const ratio = Math.max(b1, b2) / Math.min(b1, b2);
    const meanIdx1 = c1.segIndices.reduce((a, b) => a + b, 0) / c1.count;
    const meanIdx2 = c2.segIndices.reduce((a, b) => a + b, 0) / c2.count;
    const temporallySeparated =
      c1.count >= 2 && c2.count >= 2 && Math.abs(meanIdx1 - meanIdx2) >= (c1.count + c2.count) * 0.42;
    const notOctave =
      Math.abs(ratio - 2.0) > 0.12 &&
      (temporallySeparated || (Math.abs(ratio - 1.5) > 0.04 && Math.abs(ratio - 4 / 3) > 0.04));
    const bothWellSupported =
      (c1.count >= 2 && c2.count >= 2) ||
      (segmentTempos.length <= 4 && c1.count >= 1 && c2.count >= 1 && c1.wSum >= 0.30 && c2.wSum >= 0.30);
    if (ratio > 1.11 && notOctave && bothWellSupported) {
      const minConf = Math.min(c1.wSum / c1.count, c2.wSum / c2.count);
      if (minConf >= (temporallySeparated ? 0.25 : 0.28)) {
        tempoChangeDetected = true;
        secondaryTempoBpm = Number(b2.toFixed(1));
      }
    }
  }

  // Global FFT autocorrelation across active full track — cover full 4-beat bar lag
  // down to 48 BPM (previously capped at 2.72s, which zeroed out a4 for ALL tempos < 88 BPM!)
  const maxLag = Math.min(
    Math.floor(actLen * 0.65),
    Math.ceil((60 * envRate) / 48) * 4 + 8
  );
  const acf = computeAcfFft(actEnv, Math.max(64, maxLag));

  const candBpms = findDenseTempoCandidates(acf, envRate, 52, 202, 16);
  const addCand = (b: number) => {
    if (b < 48 || b > 210) return;
    if (!candBpms.some((x) => Math.abs(x - b) < 1.8)) candBpms.push(b);
  };
  // Seed dominant tempogram cluster consensus (prevents smeared ACF on long/dynamic tracks!)
  for (const cl of clusters.slice(0, 2)) {
    const b = cl.bpmSum / cl.count;
    addCand(b);
    addCand(b * 2);
    addCand(b * 0.5);
  }

  let bestBpm = clusters[0] ? clusters[0].bpmSum / clusters[0].count : 120;
  let bestScore = -1;
  let bestAcf = 0;
  const scored: { bpm: number; score: number; acfVal: number; offToOn: number; offToOnLow: number }[] = [];

  for (const b of candBpms) {
    const s = scoreTempoCandidate(b, actEnv, actLow, actMid, acf, envRate);
    scored.push({ bpm: b, score: s.score, acfVal: s.acfVal, offToOn: s.offToOn, offToOnLow: s.offToOnLow });
    if (s.score > bestScore) {
      bestScore = s.score;
      bestBpm = b;
      bestAcf = s.acfVal;
    }
  }

  const resolved = resolveTempoOctaveAndRatio(
    bestBpm,
    bestScore,
    scored,
    actEnv,
    actLow,
    actMid,
    acf,
    envRate
  );
  bestBpm = resolved.bpm;
  bestScore = resolved.score;
  bestAcf = resolved.acfVal;

  // If a genuine tempo change splits the track into two regimes, pick the highest-weight cluster
  if (tempoChangeDetected && clusters.length >= 1) {
    const mainBpm = clusters[0].bpmSum / clusters[0].count;
    bestBpm = mainBpm;
    bestAcf = clusters[0].wSum / clusters[0].count;
  }

  // Fine local BPM refinement around bestBpm (±2.4 BPM) using consistent 2-term comb
  let fineBpm = bestBpm;
  let fineAcf = -1;
  for (let delta = -2.4; delta <= 2.4; delta += 0.1) {
    const tb = bestBpm + delta;
    if (tb < 48 || tb > 210) continue;
    const p = (60 * envRate) / tb;
    if (p < acf.length - 2) {
      const a1 = interpArray(acf, p);
      const a2 = p * 2 < acf.length - 2 ? interpArray(acf, p * 2) : a1 * 0.6;
      const comb = 0.72 * a1 + 0.28 * a2;
      if (comb > fineAcf) {
        fineAcf = comb;
        fineBpm = tb;
      }
    }
  }
  if (fineAcf < 0) fineAcf = bestAcf;
  bestBpm = Number(fineBpm.toFixed(1));
  onProgress?.(76);

  // Track beats using Ellis (2007) DP tracker across active span
  const activeStartReal = mapEnvIdxToRealSec(data, a0);
  const dpRes = trackBeatsDP(actEnv, actLow, envRate, bestBpm, activeStartReal, data.activeStartSec);

  // Scored Half-Time & Double-Time + Secondary tempo alternatives
  const halfBpm = Number((bestBpm / 2).toFixed(1));
  const dblBpm = Number((bestBpm * 2).toFixed(1));
  const altList: BpmCandidate[] = [];
  if (halfBpm >= 35) {
    const s = scoreTempoCandidate(Math.max(48, halfBpm), actEnv, actLow, actMid, acf, envRate);
    altList.push({
      bpm: halfBpm,
      score: Math.round(Math.max(15, Math.min(92, (s.score / Math.max(0.1, bestScore)) * 84))),
      label: 'Half-time',
    });
  }
  if (dblBpm <= 260) {
    const s = scoreTempoCandidate(Math.min(210, dblBpm), actEnv, actLow, actMid, acf, envRate);
    altList.push({
      bpm: dblBpm,
      score: Math.round(Math.max(15, Math.min(92, (s.score / Math.max(0.1, bestScore)) * 84))),
      label: 'Double-time',
    });
  }

  if (tempoChangeDetected && secondaryTempoBpm !== undefined) {
    altList.push({
      bpm: secondaryTempoBpm,
      score: Math.round(
        Math.max(25, Math.min(92, (clusters[1].wSum / Math.max(0.1, clusters[0].wSum)) * 88))
      ),
      label: 'Secondary tempo',
    });
  } else {
    const nonOctave = scored
      .filter((s) => {
        const r = s.bpm / bestBpm;
        return Math.abs(r - 1) > 0.14 && Math.abs(r - 2) > 0.16 && Math.abs(r - 0.5) > 0.12;
      })
      .sort((a, b) => b.score - a.score)[0];
    if (nonOctave) {
      altList.push({
        bpm: Number(nonOctave.bpm.toFixed(1)),
        score: Math.round(
          Math.max(12, Math.min(90, (nonOctave.score / Math.max(0.1, bestScore)) * 82))
        ),
        label: 'Alternative',
      });
    }
  }

  const winAgree =
    segmentTempos.length >= 2
      ? segmentTempos.filter((s) => {
          const r = s.bpm / bestBpm;
          return Math.abs(r - 1) < 0.06 || Math.abs(r - 2) < 0.1 || Math.abs(r - 0.5) < 0.06;
        }).length / segmentTempos.length
      : 0.72;

  const acfConf = Math.max(0, Math.min(1, fineAcf / 0.58));
  let confidenceScore = Math.round(
    Math.max(
      12,
      Math.min(
        96,
        (0.36 * acfConf + 0.30 * dpRes.beatConsistency + 0.18 * dpRes.hitRatio + 0.16 * winAgree) * 100
      )
    )
  );
  if (tempoChangeDetected) {
    confidenceScore = Math.min(confidenceScore, 58);
  }
  if (onsetCount < 6) {
    confidenceScore = Math.min(confidenceScore, 28);
  }

  const confidenceLabel: 'High' | 'Moderate' | 'Low' =
    confidenceScore >= 72 && !tempoChangeDetected
      ? 'High'
      : confidenceScore >= 46
      ? 'Moderate'
      : 'Low';

  const tempoStable = !tempoChangeDetected && dpRes.beatConsistency >= 0.74;
  const tempoStabilityNote = tempoChangeDetected
    ? `Two distinct tempo sections detected (${bestBpm.toFixed(0)} BPM and ${secondaryTempoBpm?.toFixed(0) ?? '?'} BPM). Review the section timeline below.`
    : !tempoStable && segmentTempos.length >= 2
    ? 'Noticeable tempo variation or live rubato feel across sections.'
    : undefined;

  onProgress?.(100);

  return {
    estimatedBpm: bestBpm,
    roundedBpm: Math.round(bestBpm),
    confidenceLabel,
    confidenceScore,
    beatTimesSec: dpRes.beatTimesSec,
    alternatives: altList.slice(0, 3),
    onsetCount,
    analyzedDurationSec: durationSec,
    isLowConfidence: confidenceLabel === 'Low',
    beatConsistency: Number(dpRes.beatConsistency.toFixed(3)),
    tempoChangeDetected,
    tempoStable,
    tempoStabilityNote,
    segmentTempos: segmentTempos.length >= 2 ? segmentTempos : undefined,
    coverageMode: data.coverageMode,
    totalTrackDurationSec: data.totalTrackDurationSec,
  };
}

export function analyzeBpmCore(
  audio: AudioChannelData,
  range?: AnalysisRange,
  onProgress?: (pct: number) => void,
  options?: AnalysisOptions
): BpmAnalysisResult {
  const data = computeOnsetEnvelopeCore(
    audio,
    range,
    (p) => onProgress?.(Math.round(p * 0.55)),
    options
  );
  return estimateBpmFromEnvelopeCore(data, (p) => onProgress?.(55 + Math.round(p * 0.45)));
}

// =============================================================================
// 7. TIME SIGNATURE FINDER — Beat-Tracked Bar Accent & Multi-Section Meter Engine
// =============================================================================

function measurePeriodicityCorr(arr: number[], period: number): number {
  const n = arr.length;
  if (n <= period + 2) return 0;
  let mean = 0;
  for (let i = 0; i < n; i++) mean += arr[i];
  mean /= n;
  let num = 0, d1 = 0, d2 = 0;
  for (let i = 0; i < n - period; i++) {
    const a = arr[i] - mean;
    const b = arr[i + period] - mean;
    num += a * b;
    d1 += a * a;
    d2 += b * b;
  }
  const denom = Math.sqrt(d1 * d2);
  return denom > 1e-12 ? num / denom : 0;
}

function measureCycleConsistency(energies: number[], n: number, phase: number): {
  avgWeights: number[];
  consistency: number;
  barCount: number;
} {
  const bars: number[][] = [];
  for (let start = phase; start + n <= energies.length; start += n) {
    bars.push(energies.slice(start, start + n));
  }
  if (bars.length < 2) {
    return { avgWeights: new Array(n).fill(1 / n), consistency: 0, barCount: bars.length };
  }

  const avg = new Array<number>(n).fill(0);
  for (const bar of bars) {
    for (let i = 0; i < n; i++) avg[i] += bar[i];
  }
  for (let i = 0; i < n; i++) avg[i] /= bars.length;

  const avgMean = avg.reduce((a, b) => a + b, 0) / n;
  let avgVar = 0;
  for (let i = 0; i < n; i++) avgVar += (avg[i] - avgMean) * (avg[i] - avgMean);
  if (avgVar <= 1e-9) {
    return { avgWeights: new Array(n).fill(1), consistency: 0, barCount: bars.length };
  }

  let corrSum = 0;
  for (const bar of bars) {
    const bm = bar.reduce((a, b) => a + b, 0) / n;
    let num = 0, bv = 0;
    for (let i = 0; i < n; i++) {
      num += (bar[i] - bm) * (avg[i] - avgMean);
      bv += (bar[i] - bm) * (bar[i] - bm);
    }
    if (bv > 1e-9) corrSum += num / Math.sqrt(bv * avgVar);
  }

  const maxW = Math.max(...avg, 1e-6);
  return {
    avgWeights: avg.map((x) => x / maxW),
    consistency: Math.max(0, Math.min(1, corrSum / bars.length)),
    barCount: bars.length,
  };
}

function scoreGroupingTemplate(beatWeights: number[], strongPattern: number[]): number {
  const n = beatWeights.length;
  if (n !== strongPattern.length) return 0;
  const meanW = beatWeights.reduce((a, b) => a + b, 0) / n;
  const meanP = strongPattern.reduce((a, b) => a + b, 0) / n;
  let num = 0, dw = 0, dp = 0;
  for (let i = 0; i < n; i++) {
    const a = beatWeights[i] - meanW;
    const b = strongPattern[i] - meanP;
    num += a * b;
    dw += a * a;
    dp += b * b;
  }
  const denom = Math.sqrt(dw * dp);
  return denom > 1e-12 ? Math.max(0, num / denom) : 0;
}

interface BeatFeatures {
  beatTimesSec: number[];
  beatIndices: number[]; // envelope indices inside active region
  combined: number[];
  low: number[];
  chroma: number[];
  accentCv: number;
  lowCv: number;
}

/**
 * Samples multi-feature accents directly at ACTUAL DP-tracked beats!
 * Falls back to phase-optimized fixed grid only for arbitrary alternate periods (e.g. 1.5x or eighth-note grid).
 */
function sampleBeatFeaturesAtIndices(
  envData: OnsetEnvelopeData,
  envIndices: number[],
  medianPeriod: number
): BeatFeatures {
  const { env, lowEnv, chromaFluxEnv, hasPercussion } = envData;
  const tol = Math.max(2, Math.min(5, Math.round(medianPeriod * 0.14)));

  const rawComb: number[] = [];
  const rawLow: number[] = [];
  const rawChr: number[] = [];
  const beatTimesSec: number[] = [];
  const beatIndices: number[] = [];

  for (const idx of envIndices) {
    if (idx < 0 || idx >= env.length) continue;
    const lo = Math.max(0, idx - tol);
    const hi = Math.min(env.length - 1, idx + tol);
    let pkE = 0, pkL = 0, pkC = 0;
    for (let i = lo; i <= hi; i++) {
      if (env[i] > pkE) pkE = env[i];
      if (lowEnv[i] > pkL) pkL = lowEnv[i];
      if (chromaFluxEnv[i] > pkC) pkC = chromaFluxEnv[i];
    }
    beatTimesSec.push(mapEnvIdxToRealSec(envData, idx));
    beatIndices.push(idx);
    rawLow.push(pkL);
    rawChr.push(pkC);
    if (hasPercussion) {
      rawComb.push(0.42 * pkE + 0.36 * pkL + 0.22 * pkC);
    } else {
      rawComb.push(0.32 * pkE + 0.18 * pkL + 0.50 * pkC);
    }
  }

  const maxC = Math.max(...rawComb, 1e-6);
  const maxL = Math.max(...rawLow, 1e-6);
  const maxCh = Math.max(...rawChr, 1e-6);
  const combined = rawComb.map((x) => x / maxC);
  const low = rawLow.map((x) => x / maxL);
  const chroma = rawChr.map((x) => x / maxCh);

  const mean = combined.reduce((a, b) => a + b, 0) / Math.max(1, combined.length);
  const varC = combined.reduce((a, b) => a + (b - mean) * (b - mean), 0) / Math.max(1, combined.length);
  const meanL = low.reduce((a, b) => a + b, 0) / Math.max(1, low.length);
  const varL = low.reduce((a, b) => a + (b - meanL) * (b - meanL), 0) / Math.max(1, low.length);

  return {
    beatTimesSec,
    beatIndices,
    combined,
    low,
    chroma,
    accentCv: Math.sqrt(varC) / Math.max(1e-6, mean),
    lowCv: Math.sqrt(varL) / Math.max(1e-6, meanL),
  };
}

function sampleBeatFeaturesOnGrid(envData: OnsetEnvelopeData, period: number): BeatFeatures {
  const { env, envRate } = envData;
  const a0 = Math.max(0, Math.floor(envData.activeStartSec * envRate));
  const a1 = Math.min(env.length, Math.ceil(envData.activeEndSec * envRate));
  const steps = Math.max(16, Math.min(36, Math.round(period)));
  let bestPhase = 0;
  let bestScore = -1;

  for (let s = 0; s < steps; s++) {
    const phase = a0 + (s / steps) * period;
    let sum = 0;
    let cnt = 0;
    for (let pos = phase; pos < a1 - 2; pos += period) {
      const i0 = Math.floor(pos);
      const lo = Math.max(a0, i0 - 1);
      const hi = Math.min(a1 - 1, i0 + 2);
      let pk = 0;
      for (let i = lo; i <= hi; i++) if (env[i] > pk) pk = env[i];
      sum += pk;
      cnt++;
    }
    if (cnt > 0 && sum / cnt > bestScore) {
      bestScore = sum / cnt;
      bestPhase = phase;
    }
  }

  const indices: number[] = [];
  for (let pos = bestPhase; pos < a1 - 2; pos += period) {
    indices.push(Math.round(pos));
  }
  return sampleBeatFeaturesAtIndices(envData, indices, period);
}

/**
 * Beat-synchronous duple (1/2, 1/4) vs triple (1/3, 2/3) subdivision feel estimator.
 * Measures actual onset energy inside every tracked inter-beat interval, combined with
 * autocorrelation — immune to isolated triplet fills and tempo drift!
 */
function measureSubdivisionFeel(
  envData: OnsetEnvelopeData,
  beatIndices: number[],
  period: number
): { dupleScore: number; tripleScore: number; feel: 'duple' | 'triple' | 'mixed' } {
  const { env, highEnv, activeStartSec, activeEndSec, envRate } = envData;
  const a0 = Math.max(0, Math.floor(activeStartSec * envRate));
  const a1 = Math.min(env.length, Math.ceil(activeEndSec * envRate));
  const actEnv = env.subarray(a0, a1);

  const maxLag = Math.min(actEnv.length - 4, Math.ceil(period * 1.2));
  const acf = computeAcfFft(actEnv, Math.max(32, maxLag));
  const acfDuple = 0.68 * interpArray(acf, period / 2) + 0.32 * interpArray(acf, period / 4);
  const acfTriple = 0.52 * interpArray(acf, period / 3) + 0.48 * interpArray(acf, (2 * period) / 3);

  // Measure beat-synchronous LOCAL ONSET PROMINENCE (subtracts monotonic kick/hat decay tails!)
  // so pure quarter-note 3/4 waltzes or 4/4 ballads NEVER look falsely "triple" just because
  // 1/3 of a beat is closer to beat 0 than 1/2 of a beat!
  let syncDuple = 0;
  let syncTri1 = 0;
  let syncTri2 = 0;
  let syncCnt = 0;
  const prominenceAt = (arr: Float32Array, pos: number, gap: number) => {
    const i0 = Math.round(pos);
    const rad = Math.max(1, Math.min(2, Math.round(gap * 0.06)));
    let pk = 0;
    for (let i = Math.max(0, i0 - rad); i <= Math.min(arr.length - 1, i0 + rad); i++) {
      if (arr[i] > pk) pk = arr[i];
    }
    const sideOff = Math.max(3, Math.round(gap * 0.11));
    const leftIdx = Math.max(0, i0 - sideOff);
    const rightIdx = Math.min(arr.length - 1, i0 + sideOff);
    const floor = 0.5 * (arr[leftIdx] + arr[rightIdx]);
    return Math.max(0, pk - floor * 0.92);
  };

  for (let b = 0; b < beatIndices.length - 1; b++) {
    const s = beatIndices[b];
    const e = beatIndices[b + 1];
    const gap = e - s;
    if (gap < period * 0.65 || gap > period * 1.4) continue;
    const p12 = 0.65 * prominenceAt(env, s + gap * 0.5, gap) + 0.35 * prominenceAt(highEnv, s + gap * 0.5, gap);
    const p13 = 0.65 * prominenceAt(env, s + gap / 3, gap) + 0.35 * prominenceAt(highEnv, s + gap / 3, gap);
    const p23 = 0.65 * prominenceAt(env, s + (2 * gap) / 3, gap) + 0.35 * prominenceAt(highEnv, s + (2 * gap) / 3, gap);
    syncDuple += p12;
    syncTri1 += p13;
    syncTri2 += p23;
    syncCnt++;
  }
  if (syncCnt > 0) {
    syncDuple /= syncCnt;
    syncTri1 /= syncCnt;
    syncTri2 /= syncCnt;
  }

  // Distinguish TRUE compound triplets (6/8, 9/8, 12/8 — BOTH 1/3 and 2/3 active!)
  // from JAZZ SWING (2/3 skip-note only) and kick/bass decay bumps (1/3 only, 2/3 empty!).
  const triMin = Math.min(syncTri1, syncTri2);
  const triMax = Math.max(syncTri1, syncTri2, 1e-6);
  const triBalance = triMin / triMax;
  const isSwingSkipOnly =
    syncCnt >= 4 &&
    triBalance < 0.42 &&
    triMax > syncDuple * 0.35 &&
    (syncTri2 > syncTri1 * 2.1 || syncTri1 > syncTri2 * 2.1);
  const syncTriple = isSwingSkipOnly
    ? triMin * 0.55
    : 0.5 * (syncTri1 + syncTri2) * (0.45 + 0.55 * triBalance);

  // If there are NO real inter-beat onset peaks at all (pure quarter-note waltz/ballad/click),
  // report neutral/duple instead of amplifying noise into a false compound meter!
  const hasRealSubOnsets = syncDuple > 0.045 || syncTri1 > 0.045 || syncTri2 > 0.045;
  const hasAcfSub = acfDuple > 0.08 || acfTriple > 0.08;
  if (!hasRealSubOnsets && !hasAcfSub) {
    return { dupleScore: 0.5, tripleScore: 0.5, feel: 'mixed' };
  }
  if (!hasRealSubOnsets) {
    if (acfDuple > acfTriple + 0.06) {
      return { dupleScore: 0.58, tripleScore: 0.42, feel: 'duple' };
    }
    return { dupleScore: 0.52, tripleScore: 0.48, feel: 'mixed' };
  }

  // If swing skip-note (2/3 only) or decay bump (1/3 only), do NOT let ACF force compound 6/8 or 9/8!
  const effAcfTriple = isSwingSkipOnly ? acfTriple * 0.35 : acfTriple;
  const acfSum = acfDuple + effAcfTriple + 1e-6;
  const syncSum = syncDuple + syncTriple + 1e-6;

  const dNorm =
    syncCnt >= 4 && hasRealSubOnsets
      ? 0.42 * (acfDuple / acfSum) + 0.58 * (syncDuple / syncSum)
      : acfDuple / acfSum;
  const tNorm =
    syncCnt >= 4 && hasRealSubOnsets
      ? 0.42 * (effAcfTriple / acfSum) + 0.58 * (syncTriple / syncSum)
      : effAcfTriple / acfSum;

  const feel: 'duple' | 'triple' | 'mixed' = isSwingSkipOnly
    ? 'mixed'
    : tNorm > dNorm + 0.11
    ? 'triple'
    : dNorm > tNorm + 0.09
    ? 'duple'
    : 'mixed';

  return {
    dupleScore: Number(dNorm.toFixed(3)),
    tripleScore: Number(tNorm.toFixed(3)),
    feel,
  };
}

/**
 * Selects optimal bar phase using ACTUAL downbeat-minus-rest contrast
 * in combined onset, low-end kick, AND harmonic chroma novelty (handles pickups/anacrusis!).
 */
function getBestBarPhaseForPeriod(
  combined: number[],
  low: number[],
  chroma: number[],
  n: number
): {
  phase: number;
  barCorr: number;
  lowCorr: number;
  chromaCorr: number;
  avgWeights: number[];
  lowWeights: number[];
  consistency: number;
  contrast: number;
  barCount: number;
} {
  let bestPhase = 0;
  let bestDownScore = -1e9;
  let bestAvg: number[] = new Array(n).fill(1 / n);
  let bestLowAvg: number[] = new Array(n).fill(1 / n);
  let bestCons = 0;
  let bestBarCount = 0;

  for (let p = 0; p < n; p++) {
    const cyc = measureCycleConsistency(combined, n, p);
    if (cyc.barCount < 2) continue;

    let l0 = 0, lRest = 0, c0 = 0, cRest = 0, cntBars = 0;
    const lowSum = new Array<number>(n).fill(0);
    for (let start = p; start + n <= combined.length; start += n) {
      l0 += low[start];
      c0 += chroma[start];
      for (let k = 0; k < n; k++) lowSum[k] += low[start + k];
      for (let k = 1; k < n; k++) {
        lRest += low[start + k];
        cRest += chroma[start + k];
      }
      cntBars++;
    }
    const avgL0 = l0 / Math.max(1, cntBars);
    const avgLRest = n > 1 ? lRest / Math.max(1, cntBars * (n - 1)) : 0;
    const avgC0 = c0 / Math.max(1, cntBars);
    const avgCRest = n > 1 ? cRest / Math.max(1, cntBars * (n - 1)) : 0;
    const avgWRest =
      n > 1 ? cyc.avgWeights.slice(1).reduce((a, b) => a + b, 0) / (n - 1) : 0;

    // Proper downbeat-minus-rest contrast so loud snares on 2/4 cannot hijack bar phase!
    const downScore =
      0.42 * (cyc.avgWeights[0] - 0.65 * avgWRest) +
      0.34 * (avgL0 - 0.72 * avgLRest) +
      0.30 * (avgC0 - 0.75 * avgCRest);

    if (downScore > bestDownScore) {
      bestDownScore = downScore;
      bestPhase = p;
      bestAvg = cyc.avgWeights;
      const maxL = Math.max(...lowSum, 1e-6);
      bestLowAvg = lowSum.map((v) => v / maxL);
      bestCons = cyc.consistency;
      bestBarCount = cyc.barCount;
    }
  }

  const barCorr = Math.max(0, measurePeriodicityCorr(combined, n));
  const lowCorr = Math.max(0, measurePeriodicityCorr(low, n));
  const chromaCorr = Math.max(0, measurePeriodicityCorr(chroma, n));
  const avgRest = n > 1 ? bestAvg.slice(1).reduce((a, b) => a + b, 0) / (n - 1) : bestAvg[0];
  const contrast = Math.max(0, Math.min(1, (bestAvg[0] - avgRest) / Math.max(0.25, bestAvg[0])));

  return {
    phase: bestPhase,
    barCorr,
    lowCorr,
    chromaCorr,
    avgWeights: bestAvg,
    lowWeights: bestLowAvg,
    consistency: bestCons,
    contrast,
    barCount: bestBarCount,
  };
}

function halfCycleDifference(weights: number[]): number {
  const n = weights.length;
  if (n % 2 !== 0 || n < 4) return 1;
  const h = n / 2;
  let diff = 0;
  for (let i = 0; i < h; i++) diff += Math.abs(weights[i] - weights[i + h]);
  return diff / h;
}

/**
 * Checks asymmetric 7/8 and 5/8 directly across true eighth-note pulse candidates
 * (never relies on BPM threshold hacks!).
 */
function detectAsymmetricEighthMeter(
  envData: OnsetEnvelopeData,
  primaryPeriod: number,
  targetCount: 7 | 5
): {
  score: number;
  eighthPeriod: number;
  bestWeights: number[];
  bestGrouping: number[];
} {
  // Include true eighth-note pulse derived directly from fast onset ACF (solves 7/8 even when
  // main BPM tracker locked onto an unusual subharmonic!)
  const candSet: number[] = [];
  const pushUnique = (p: number) => {
    if (p < 9 || p > envData.envRate * 0.55) return;
    if (!candSet.some((x) => Math.abs(x - p) / p < 0.06)) candSet.push(p);
  };
  pushUnique(primaryPeriod / 2);
  pushUnique(primaryPeriod);

  // Discover strongest fast onset periodicity (150ms..360ms = 166..400 eighth-notes/min)
  const a0 = Math.max(0, Math.floor(envData.activeStartSec * envData.envRate));
  const a1 = Math.min(envData.env.length, Math.ceil(envData.activeEndSec * envData.envRate));
  const actEnv = envData.env.subarray(a0, a1);
  const fastMaxLag = Math.min(actEnv.length - 4, Math.ceil(0.38 * envData.envRate));
  const fastMinLag = Math.max(9, Math.floor(0.14 * envData.envRate));
  if (fastMaxLag > fastMinLag + 4) {
    const fastAcf = computeAcfFft(actEnv, fastMaxLag + 2);
    let bestL = fastMinLag;
    let bestV = 0;
    for (let l = fastMinLag + 1; l < fastMaxLag - 1; l++) {
      if (fastAcf[l] > fastAcf[l - 1] && fastAcf[l] >= fastAcf[l + 1] && fastAcf[l] > bestV) {
        bestV = fastAcf[l];
        bestL = l;
      }
    }
    if (bestV > 0.14) pushUnique(bestL);
  }

  const templates =
    targetCount === 7
      ? [
          { grp: [2, 2, 3], pat: [1.0, 0.25, 0.72, 0.25, 0.78, 0.25, 0.25] },
          { grp: [3, 2, 2], pat: [1.0, 0.25, 0.25, 0.76, 0.25, 0.72, 0.25] },
          { grp: [2, 3, 2], pat: [1.0, 0.25, 0.74, 0.25, 0.25, 0.76, 0.25] },
        ]
      : [
          { grp: [3, 2], pat: [1.0, 0.25, 0.25, 0.76, 0.25] },
          { grp: [2, 3], pat: [1.0, 0.25, 0.76, 0.25, 0.25] },
        ];

  let bestScore = 0;
  let bestEighth = primaryPeriod / 2;
  let bestWeights = new Array<number>(targetCount).fill(0.5);
  let bestGrouping = templates[0].grp;

  for (const ePeriod of candSet) {
    const feats = sampleBeatFeaturesOnGrid(envData, ePeriod);
    if (feats.combined.length < targetCount * 3) continue;

    const pT = getBestBarPhaseForPeriod(feats.combined, feats.low, feats.chroma, targetCount);
    const neighbors = targetCount === 7 ? [4, 6, 8] : [3, 4, 6];
    let maxNeighbor = 0;
    for (const nb of neighbors) {
      const pn = getBestBarPhaseForPeriod(feats.combined, feats.low, feats.chroma, nb);
      if (pn.barCorr > maxNeighbor) maxNeighbor = pn.barCorr;
    }

    const isolation = pT.barCorr - maxNeighbor;
    let tplBest = 0;
    let tplGrp = templates[0].grp;
    for (const tpl of templates) {
      const s = scoreGroupingTemplate(pT.avgWeights, tpl.pat);
      if (s > tplBest) {
        tplBest = s;
        tplGrp = tpl.grp;
      }
    }

    const sT =
      0.38 * pT.barCorr +
      0.26 * pT.consistency +
      0.22 * tplBest +
      Math.max(0, Math.min(0.28, isolation * 0.85));

    if (sT > bestScore && pT.barCorr > 0.36 && isolation > 0.12 && tplBest > 0.38) {
      bestScore = sT;
      bestEighth = ePeriod;
      bestWeights = pT.avgWeights;
      bestGrouping = tplGrp;
    }
  }

  return { score: Math.min(1, bestScore), eighthPeriod: bestEighth, bestWeights, bestGrouping };
}

/**
 * Checks whether a piano/compound song's BPM tracker locked at 1.5x dotted-quarter rate
 * (e.g. 102 BPM instead of 68 BPM on a 12/8 track!) by directly evaluating harmonic
 * & subdivision periodicity at period * 1.5.
 */
function checkDottedQuarterCompound(
  envData: OnsetEnvelopeData,
  primaryPeriod: number,
  primarySub: { dupleScore: number; tripleScore: number }
): { bpm: number; tripleGain: number; strongFourBar: boolean; barCorr4: number; chromaCorr4: number; lowCorr4: number; avgWeights4: number[] } | null {
  // Never hijack an already-triple compound meter (6/8, 9/8, 12/8 at the right BPM)!
  if (primarySub.tripleScore > primarySub.dupleScore + 0.04) return null;

  const dottedPeriod = primaryPeriod * 1.5;
  const dottedBpm = (60 * envData.envRate) / dottedPeriod;
  if (dottedBpm < 45 || dottedBpm > 125) return null;

  // Verify the dotted-quarter period (1.5x) actually beats the primary period in ACF & beat energy
  // AND has a genuine hollow duple midpoint (otherwise ANY regular 4/4/2/4/3/4 pulse looks
  // "triple" at 1.5x because 1/3*1.5T = 0.5T and 2/3*1.5T = 1.0T!).
  const a0 = Math.max(0, Math.floor(envData.activeStartSec * envData.envRate));
  const a1 = Math.min(envData.env.length, Math.ceil(envData.activeEndSec * envData.envRate));
  const actEnv = envData.env.subarray(a0, a1);
  if (actEnv.length < dottedPeriod * 10) return null;
  const acf = computeAcfFft(actEnv, Math.min(actEnv.length - 4, Math.ceil(dottedPeriod * 1.2)));
  const acfPrim = interpArray(acf, primaryPeriod);
  const acfDot = interpArray(acf, dottedPeriod);
  if (acfDot < Math.max(0.28, acfPrim * 1.05)) return null;

  const feats = sampleBeatFeaturesOnGrid(envData, dottedPeriod);
  if (feats.combined.length < 10) return null;
  const primFeats = sampleBeatFeaturesOnGrid(envData, primaryPeriod);
  const meanDot = feats.combined.reduce((a, b) => a + b, 0) / Math.max(1, feats.combined.length);
  const meanPrim = primFeats.combined.reduce((a, b) => a + b, 0) / Math.max(1, primFeats.combined.length);

  // Measure actual energy at 1/2 (duple midpoint) vs 1/3 & 2/3 (triple eighth notes) of dottedPeriod
  let eOn = 0, eMid = 0, eTri = 0, cnt = 0;
  for (let b = 0; b < feats.beatIndices.length - 1; b++) {
    const s = feats.beatIndices[b];
    const gap = feats.beatIndices[b + 1] - s;
    if (gap < dottedPeriod * 0.8 || gap > dottedPeriod * 1.2) continue;
    const pk = (pos: number) => {
      const i0 = Math.round(pos);
      let m = 0;
      for (let i = Math.max(0, i0 - 1); i <= Math.min(envData.env.length - 1, i0 + 1); i++) {
        if (envData.env[i] > m) m = envData.env[i];
      }
      return m;
    };
    eOn += pk(s);
    eMid += pk(s + gap * 0.5);
    eTri += 0.5 * (pk(s + gap / 3) + pk(s + (2 * gap) / 3));
    cnt++;
  }
  if (cnt < 8) return null;
  eOn /= cnt;
  eMid /= cnt;
  eTri /= cnt;

  // On a true 12/8 locked at 1.5x, dotted-quarter downbeats dominate intermediate eighths
  // and the 0.5 midpoint is genuinely quiet compared to the triplet eighths!
  if (eOn < eTri * 1.25 || eMid > eTri * 0.42 || meanDot < meanPrim * 0.92) return null;

  const sub = measureSubdivisionFeel(envData, feats.beatIndices, dottedPeriod);
  const p4 = getBestBarPhaseForPeriod(feats.combined, feats.low, feats.chroma, 4);
  const p2 = getBestBarPhaseForPeriod(feats.combined, feats.low, feats.chroma, 2);
  const tripleGain = sub.tripleScore - sub.dupleScore;
  const strongFourBar =
    tripleGain > 0.16 &&
    (p4.chromaCorr > 0.46 || p4.barCorr > 0.50) &&
    p4.barCorr >= p2.barCorr - 0.04;
  if (!strongFourBar) return null;
  return {
    bpm: dottedBpm,
    tripleGain,
    strongFourBar,
    barCorr4: p4.barCorr,
    chromaCorr4: p4.chromaCorr,
    lowCorr4: p4.lowCorr,
    avgWeights4: p4.avgWeights,
  };
}

/**
 * Legacy-compatible export retained for callers that inspect single-meter fits directly.
 */
export function evaluateTimeSignature(
  spec: TimeSignatureSpec,
  beatEnergies: number[],
  dupleSubScore: number,
  tripleSubScore: number,
  estimatedBpm: number
): TimeSignatureCandidate {
  const n = spec.feel === 'compound' ? spec.numerator / 3 : spec.numerator;
  const cyc = measureCycleConsistency(beatEnergies, n, 0);
  const subFit =
    spec.feel === 'compound' ? tripleSubScore : spec.feel === 'simple' ? dupleSubScore : 0.55;
  const score = Math.round(
    Math.max(12, Math.min(95, (0.62 * cyc.consistency + 0.38 * subFit) * 100))
  );
  void estimatedBpm;
  return {
    spec,
    confidenceScore: score,
    accentFit: cyc.consistency,
    subdivisionFit: subFit,
    beatWeights: cyc.avgWeights,
    strongBeatIndices: [0],
    rationale: `${spec.label} accent fit evaluated over ${cyc.barCount} bars.`,
  };
}

export function analyzeTimeSignatureCore(
  audio: AudioChannelData,
  range?: AnalysisRange,
  onProgress?: (pct: number) => void,
  options?: AnalysisOptions
): TimeSignatureAnalysisResult {
  const envData = computeOnsetEnvelopeCore(
    audio,
    range,
    (p) => onProgress?.(Math.round(p * 0.48)),
    options
  );
  const bpmRes = estimateBpmFromEnvelopeCore(
    envData,
    (p) => onProgress?.(48 + Math.round(p * 0.27))
  );

  const { envRate, durationSec } = envData;
  const activeBpm = bpmRes.estimatedBpm;
  const primaryPeriod = (60 * envRate) / activeBpm;

  // Map DP-tracked beat timestamps back to envelope indices so accents follow real musical beats!
  const trackedIndices: number[] = [];
  if (bpmRes.beatTimesSec.length >= 8 && envData.sourceSpans.length === 1) {
    const baseStart = envData.sourceSpans[0].startSec;
    for (const bt of bpmRes.beatTimesSec) {
      const idx = Math.round((bt - baseStart) * envRate);
      if (idx >= 0 && idx < envData.env.length) trackedIndices.push(idx);
    }
  }

  const primaryFeats =
    trackedIndices.length >= 8
      ? sampleBeatFeaturesAtIndices(envData, trackedIndices, primaryPeriod)
      : sampleBeatFeaturesOnGrid(envData, primaryPeriod);

  if (primaryFeats.beatTimesSec.length < 7) {
    throw new Error(
      'Too few beats detected to evaluate meter. Please upload a longer rhythmic section (at least 6–8 seconds).'
    );
  }

  // Also test if a piano/compound track locked at half-time or double-time pulse!
  const sub = measureSubdivisionFeel(envData, primaryFeats.beatIndices, primaryPeriod);
  const { dupleScore: dupleSubScore, tripleScore: tripleSubScore, feel: detectedFeel } = sub;

  // Analyze bar periodicities at n = 2, 3, 4, 5, 6, 7 on ACTUAL tracked beats
  const pByN = new Map<number, ReturnType<typeof getBestBarPhaseForPeriod>>();
  for (const n of [2, 3, 4, 5, 6, 7]) {
    pByN.set(n, getBestBarPhaseForPeriod(primaryFeats.combined, primaryFeats.low, primaryFeats.chroma, n));
  }

  const maxBarCorr = Math.max(
    pByN.get(2)!.barCorr,
    pByN.get(3)!.barCorr,
    pByN.get(4)!.barCorr,
    pByN.get(5)!.barCorr,
    pByN.get(6)!.barCorr
  );
  const chromaCorrMax = Math.max(
    pByN.get(2)!.chromaCorr,
    pByN.get(3)!.chromaCorr,
    pByN.get(4)!.chromaCorr
  );
  const combRange = Math.max(...primaryFeats.combined) - Math.min(...primaryFeats.combined);

  const maxLowCorr = Math.max(
    pByN.get(2)!.lowCorr,
    pByN.get(3)!.lowCorr,
    pByN.get(4)!.lowCorr,
    pByN.get(5)!.lowCorr,
    pByN.get(6)!.lowCorr
  );
  // Honest flat-accent / unaccented click detection using peak-aligned beat features
  // AND recurring low-end/broadband bar periodicity (cleanly catches flat clicks even with
  // slow frame-beating drift, without penalizing real 2/4, 3/4, 6/8, or fast punk grooves!).
  const isFlatPulse =
    (combRange < 0.16 && maxLowCorr < 0.30) ||
    (primaryFeats.accentCv < 0.055 && maxLowCorr < 0.30) ||
    (primaryFeats.accentCv < 0.12 && primaryFeats.lowCv < 0.14 && maxLowCorr < 0.30 && maxBarCorr < 0.35 && chromaCorrMax < 0.38);

  // Check asymmetric 7/8 & 5/8 directly on eighth-note grids (skip when pulse is flat/unaccented!)
  const sevenEightCheck = !isFlatPulse
    ? detectAsymmetricEighthMeter(envData, primaryPeriod, 7)
    : { score: 0, eighthPeriod: primaryPeriod / 2, bestWeights: new Array(7).fill(0.5), bestGrouping: [2, 2, 3] };
  const fiveEightCheck = !isFlatPulse
    ? detectAsymmetricEighthMeter(envData, primaryPeriod, 5)
    : { score: 0, eighthPeriod: primaryPeriod / 2, bestWeights: new Array(5).fill(0.5), bestGrouping: [3, 2] };

  // Check dotted-quarter compound hypothesis (catches 12/8 piano locked at 1.5x BPM!)
  const dottedCompound = !isFlatPulse
    ? checkDottedQuarterCompound(envData, primaryPeriod, sub)
    : null;

  // Check double-time pulse hypothesis for 2/4 vs 4/4 (catches 2/4 locked at half-time!)
  const halfPeriod = primaryPeriod * 0.5;
  let fastDupleHint24 = false;
  if (activeBpm < 95 && halfPeriod >= 10) {
    const fastFeats = sampleBeatFeaturesOnGrid(envData, halfPeriod);
    if (fastFeats.combined.length >= 12) {
      const f2 = getBestBarPhaseForPeriod(fastFeats.combined, fastFeats.low, fastFeats.chroma, 2);
      const f4 = getBestBarPhaseForPeriod(fastFeats.combined, fastFeats.low, fastFeats.chroma, 4);
      if (f2.lowCorr > 0.50 && f2.consistency > 0.65 && f2.barCorr > f4.barCorr + 0.08) {
        fastDupleHint24 = true;
      }
    }
  }

  const isClearlyTripleSub = detectedFeel === 'triple';
  const isClearlyDupleSub = detectedFeel === 'duple';

  const candidates: TimeSignatureCandidate[] = [];

  for (const spec of COMMON_TIME_SIGNATURES) {
    if (spec.id === '7/8') {
      const p7 = pByN.get(7)!;
      const directFast7 = activeBpm >= 162 && p7.barCorr > 0.42 && p7.barCorr > Math.max(pByN.get(4)!.barCorr, pByN.get(6)!.barCorr) + 0.10;
      const effScore = directFast7 ? Math.max(sevenEightCheck.score, Math.min(0.95, 0.55 + p7.barCorr * 0.42)) : sevenEightCheck.score;
      const conf = isFlatPulse
        ? Math.min(28, Math.round(effScore * 40))
        : Math.round(Math.max(10, Math.min(94, effScore * 96)));
      candidates.push({
        spec: { ...spec, groupings: sevenEightCheck.bestGrouping },
        confidenceScore: conf,
        accentFit: effScore,
        subdivisionFit: effScore > 0.55 ? 0.85 : 0.35,
        beatWeights: directFast7 && sevenEightCheck.score < 0.5 ? p7.avgWeights : sevenEightCheck.bestWeights,
        strongBeatIndices:
          sevenEightCheck.bestGrouping.length === 3
            ? [
                0,
                sevenEightCheck.bestGrouping[0],
                sevenEightCheck.bestGrouping[0] + sevenEightCheck.bestGrouping[1],
              ]
            : [0],
        rationale:
          isFlatPulse
            ? 'Unaccented pulse detected — insufficient evidence for asymmetric 7/8.'
            : effScore > 0.55
            ? `Strong 7-unit asymmetric periodicity (${sevenEightCheck.bestGrouping.join('+')}).`
            : 'Weak 7-eighth asymmetric cycle evidence.',
      });
      continue;
    }

    if (spec.id === '5/8') {
      const conf = isFlatPulse
        ? Math.min(26, Math.round(fiveEightCheck.score * 36))
        : Math.round(Math.max(10, Math.min(82, fiveEightCheck.score * 86)));
      candidates.push({
        spec: { ...spec, groupings: fiveEightCheck.bestGrouping },
        confidenceScore: conf,
        accentFit: fiveEightCheck.score,
        subdivisionFit: fiveEightCheck.score > 0.58 ? 0.78 : 0.35,
        beatWeights: fiveEightCheck.bestWeights,
        strongBeatIndices: [0, fiveEightCheck.bestGrouping[0]],
        rationale:
          isFlatPulse
            ? 'Unaccented pulse detected — insufficient evidence for asymmetric 5/8.'
            : fiveEightCheck.score > 0.58
            ? `Asymmetric 5-eighth cycle detected (${fiveEightCheck.bestGrouping.join('+')}).`
            : 'Irregular 5-eighth cycle candidate.',
      });
      continue;
    }

    const n = spec.feel === 'compound' ? spec.numerator / 3 : spec.numerator;
    const pInfo = pByN.get(n)!;
    const halfDiff = halfCycleDifference(pInfo.avgWeights);
    const lowHalfDiff = halfCycleDifference(pInfo.lowWeights);

    let subFit = 0.55;
    if (spec.feel === 'compound') {
      subFit = isClearlyTripleSub
        ? 0.78 + Math.min(0.22, (tripleSubScore - dupleSubScore) * 1.1)
        : tripleSubScore > dupleSubScore
        ? 0.62
        : Math.max(0.14, 0.48 - (dupleSubScore - tripleSubScore) * 1.3);
    } else if (spec.feel === 'simple') {
      subFit = isClearlyDupleSub
        ? 0.76 + Math.min(0.24, (dupleSubScore - tripleSubScore) * 1.0)
        : !isClearlyTripleSub
        ? 0.65
        : Math.max(0.16, 0.50 - (tripleSubScore - dupleSubScore) * 1.35);
    } else {
      subFit = !isClearlyTripleSub ? 0.66 : 0.42;
    }

    let templateScore = pInfo.consistency;
    let chosenGroupings = spec.groupings;
    if (spec.id === '5/4') {
      const s32 = scoreGroupingTemplate(pInfo.avgWeights, [1.0, 0.35, 0.35, 0.74, 0.35]);
      const s23 = scoreGroupingTemplate(pInfo.avgWeights, [1.0, 0.35, 0.74, 0.35, 0.35]);
      if (s23 > s32) {
        templateScore = s23;
        chosenGroupings = [2, 3];
      } else {
        templateScore = s32;
        chosenGroupings = [3, 2];
      }
    } else if (spec.id === '4/4') {
      const s4 = scoreGroupingTemplate(pInfo.avgWeights, [1.0, 0.42, 0.72, 0.42]);
      templateScore = Math.max(pInfo.consistency, s4);
    } else if (spec.id === '3/4') {
      const s3 = scoreGroupingTemplate(pInfo.avgWeights, [1.0, 0.42, 0.42]);
      templateScore = Math.max(pInfo.consistency, s3);
    } else if (spec.id === '2/4') {
      const s2 = scoreGroupingTemplate(pInfo.avgWeights, [1.0, 0.48]);
      templateScore = Math.max(pInfo.consistency, s2);
    } else if (spec.id === '12/8') {
      const s12 = scoreGroupingTemplate(pInfo.avgWeights, [1.0, 0.45, 0.72, 0.45]);
      templateScore = Math.max(pInfo.consistency, s12);
    } else if (spec.id === '6/8') {
      const s6 = scoreGroupingTemplate(pInfo.avgWeights, [1.0, 0.55]);
      templateScore = Math.max(pInfo.consistency, s6);
    }

    const rawScore =
      0.30 * pInfo.barCorr +
      0.20 * pInfo.chromaCorr +
      0.16 * pInfo.lowCorr +
      0.18 * pInfo.consistency +
      0.16 * templateScore;

    let finalScore = 0.58 * rawScore + 0.42 * subFit;

    // Parsimony & musical disambiguation rules
    if (spec.id === '6/4') {
      const p3 = pByN.get(3)!;
      if (halfDiff < 0.24 || p3.barCorr >= pInfo.barCorr - 0.08) finalScore *= 0.72;
      if (!isClearlyDupleSub) finalScore *= 0.80;
      if (isClearlyTripleSub) finalScore *= 0.65;
      if (dottedCompound?.strongFourBar) finalScore *= 0.60;
      const p4 = pByN.get(4)!;
      if (pInfo.barCorr <= p4.barCorr + 0.06) finalScore *= 0.82;
    }

    if (spec.id === '7/4') {
      if (sevenEightCheck.score > 0.50 || activeBpm >= 162) finalScore *= 0.60;
      const p4 = pByN.get(4)!;
      if (pInfo.barCorr < 0.35 || pInfo.barCorr < p4.barCorr) finalScore *= 0.76;
    }

    if (spec.id === '4/4') {
      const p2 = pByN.get(2)!;
      const clearlyFourOverTwo =
        pInfo.barCorr > p2.barCorr + 0.04 ||
        pInfo.lowCorr > p2.lowCorr + 0.02 ||
        pInfo.chromaCorr > p2.chromaCorr + 0.05 ||
        halfDiff > 0.07 ||
        lowHalfDiff > 0.09;
      if (
        !clearlyFourOverTwo &&
        halfDiff < 0.06 &&
        lowHalfDiff < 0.08 &&
        p2.barCorr >= pInfo.barCorr + 0.05 &&
        p2.chromaCorr >= pInfo.chromaCorr - 0.03
      ) {
        finalScore *= 0.82;
      } else if (clearlyFourOverTwo) {
        finalScore += 0.13;
      }
      if (fastDupleHint24) finalScore *= 0.78;
    }

    if (spec.id === '2/4') {
      const p4 = pByN.get(4)!;
      const p5 = pByN.get(5)!;
      if (
        p4.barCorr > pInfo.barCorr + 0.04 ||
        p4.chromaCorr > pInfo.chromaCorr + 0.05 ||
        p4.lowCorr > pInfo.lowCorr + 0.025 ||
        halfCycleDifference(p4.avgWeights) > 0.07 ||
        halfCycleDifference(p4.lowWeights) > 0.09
      ) {
        finalScore *= 0.78;
      }
      if (p5.barCorr > pInfo.barCorr + 0.14 && p5.consistency > 0.42) {
        finalScore *= 0.70;
      }
      if (fastDupleHint24) finalScore += 0.16;
    }

    if (spec.id === '5/4') {
      const p2 = pByN.get(2)!;
      const p4 = pByN.get(4)!;
      if (pInfo.barCorr > Math.max(p2.barCorr, p4.barCorr) + 0.10) {
        finalScore += 0.16;
      }
    }

    if (spec.id === '12/8') {
      const p2 = pByN.get(2)!;
      const beatDiff12 = halfCycleDifference(pInfo.avgWeights);
      const lowDiff12 = halfCycleDifference(pInfo.lowWeights);
      const hasFourBeatStructure =
        pInfo.lowCorr > p2.lowCorr + 0.03 ||
        pInfo.chromaCorr > p2.chromaCorr + 0.04 ||
        beatDiff12 > 0.07 ||
        lowDiff12 > 0.10;
      if (!hasFourBeatStructure && !dottedCompound?.strongFourBar) {
        finalScore *= 0.85;
      } else if (hasFourBeatStructure) {
        finalScore += 0.16;
      }
      if (dottedCompound?.strongFourBar) {
        finalScore = Math.max(finalScore, 0.72 + Math.min(0.16, dottedCompound.tripleGain * 0.42));
      }
    }

    if (spec.id === '6/8') {
      const p4 = pByN.get(4)!;
      const hasFourBeat12 =
        p4.lowCorr > pInfo.lowCorr + 0.03 ||
        p4.chromaCorr > pInfo.chromaCorr + 0.05 ||
        halfCycleDifference(p4.avgWeights) > 0.08 ||
        halfCycleDifference(p4.lowWeights) > 0.11;
      if (hasFourBeat12 || dottedCompound?.strongFourBar) {
        finalScore *= 0.74;
      }
    }

    // If a genuine asymmetric 7/8 eighth-note cycle is clearly present, don't let a
    // mis-locked 3/4 beat override it!
    if (spec.id === '3/4' && sevenEightCheck.score > 0.62) {
      finalScore *= 0.76;
    }

    if (pInfo.barCount < 3) finalScore *= 0.78;
    if (isFlatPulse) finalScore = Math.min(finalScore, 0.30);

    const conf = Math.round(Math.max(10, Math.min(95, finalScore * 100)));
    const strongBeatIndices =
      spec.id === '5/4'
        ? [0, chosenGroupings[0]]
        : spec.id === '4/4' || spec.id === '12/8'
        ? [0, 2]
        : [0];

    candidates.push({
      spec: { ...spec, groupings: chosenGroupings },
      confidenceScore: conf,
      accentFit: Number(pInfo.consistency.toFixed(3)),
      subdivisionFit: Number(subFit.toFixed(3)),
      beatWeights: dottedCompound?.strongFourBar && spec.id === '12/8'
        ? dottedCompound.avgWeights4
        : pInfo.avgWeights,
      strongBeatIndices,
      rationale: `${spec.label} bar periodicity ${(pInfo.barCorr * 100).toFixed(0)}%, consistency ${(pInfo.consistency * 100).toFixed(0)}%, feel match ${(subFit * 100).toFixed(0)}%.`,
    });
  }

  candidates.sort((a, b) => b.confidenceScore - a.confidenceScore);
  const estimated = candidates[0];
  const alternatives = candidates.slice(1, 5);
  const margin = estimated.confidenceScore - (alternatives[0]?.confidenceScore ?? 0);

  // Compute section-by-section bar-meter agreement across the song
  const winBeats =
    estimated.spec.id === '7/8' || estimated.spec.id === '5/8'
      ? primaryFeats.combined.length
      : estimated.spec.feel === 'compound'
      ? Math.max(8, (estimated.spec.numerator / 3) * 3)
      : Math.max(8, estimated.spec.numerator * 3);
  let sectTotal = 0;
  let sectAgree = 0;
  if (
    !isFlatPulse &&
    primaryFeats.combined.length >= winBeats * 2 &&
    estimated.spec.id !== '7/8' &&
    estimated.spec.id !== '5/8'
  ) {
    const step = Math.max(4, Math.floor(winBeats * 0.75));
    const estN =
      estimated.spec.feel === 'compound'
        ? estimated.spec.numerator / 3
        : estimated.spec.numerator;
    for (let s = 0; s + winBeats <= primaryFeats.combined.length; s += step) {
      const slC = primaryFeats.combined.slice(s, s + winBeats);
      const slL = primaryFeats.low.slice(s, s + winBeats);
      const slCh = primaryFeats.chroma.slice(s, s + winBeats);
      const estCorr = getBestBarPhaseForPeriod(slC, slL, slCh, estN).barCorr;
      let bestN = estN;
      let bestCorr = estCorr;
      for (const n of [2, 3, 4, 5]) {
        const c = getBestBarPhaseForPeriod(slC, slL, slCh, n).barCorr;
        if (c > bestCorr + 0.08) {
          bestCorr = c;
          bestN = n;
        }
      }
      sectTotal++;
      if (bestN === estN || (estN === 4 && bestN === 2 && estCorr > 0.35)) sectAgree++;
    }
  }
  const sectionAgreementPct =
    sectTotal >= 2 ? Math.round((sectAgree / sectTotal) * 100) : undefined;

  const estNForBars =
    estimated.spec.id === '7/8'
      ? 3.5
      : estimated.spec.feel === 'compound'
      ? estimated.spec.numerator / 3
      : estimated.spec.numerator;
  const barsAnalyzed = Math.max(1, Math.floor(primaryFeats.beatTimesSec.length / estNForBars));
  const bestPhaseForPickup =
    estimated.spec.id === '7/8' || estimated.spec.id === '5/8'
      ? 0
      : pByN.get(estimated.spec.feel === 'compound' ? estimated.spec.numerator / 3 : estimated.spec.numerator)?.phase ?? 0;
  const pickupOrIntroSkipped = envData.trimmedStart || bestPhaseForPickup > 0;

  const confidenceLabel: 'High' | 'Moderate' | 'Low' =
    !isFlatPulse && estimated.confidenceScore >= 68 && margin >= 5
      ? 'High'
      : !isFlatPulse && estimated.confidenceScore >= 46
      ? 'Moderate'
      : 'Low';

  const possibleMeterChange =
    !isFlatPulse &&
    !bpmRes.tempoChangeDetected &&
    sectionAgreementPct !== undefined &&
    sectionAgreementPct < 60;
  const isAmbiguous = isFlatPulse || confidenceLabel === 'Low' || margin < 5;
  let ambiguityNote: string | undefined;
  if (isFlatPulse) {
    ambiguityNote =
      'Even, unaccented pulse detected — there is no strong recurring bar accent or chord change to reliably identify a single time signature.';
  } else if (isAmbiguous) {
    ambiguityNote =
      'Multiple meters share similar accent strength here. Review the alternative interpretations above before locking in a meter.';
  } else if (possibleMeterChange) {
    ambiguityNote =
      'Accent strength varies across sections (possible meter change, rubato, or breakdown). Review the top alternatives.';
  } else if (detectedFeel === 'mixed') {
    ambiguityNote =
      'Both duple and triple subdivision energy are similar (possible swing, sparse rhythm, or mixed feel).';
  }

  onProgress?.(100);

  return {
    estimated,
    alternatives,
    confidenceLabel,
    confidenceScore: estimated.confidenceScore,
    estimatedBpm: dottedCompound?.strongFourBar ? Number(dottedCompound.bpm.toFixed(1)) : activeBpm,
    beatCountAnalyzed: primaryFeats.beatTimesSec.length,
    dupleSubdivisionScore: dupleSubScore,
    tripleSubdivisionScore: tripleSubScore,
    detectedFeel,
    beatEnergies: primaryFeats.combined,
    beatTimesSec: primaryFeats.beatTimesSec,
    analyzedDurationSec: durationSec,
    isAmbiguous,
    ambiguityNote,
    barsAnalyzed,
    sectionAgreementPct,
    pickupOrIntroSkipped,
    possibleMeterChange,
    coverageMode: envData.coverageMode,
    totalTrackDurationSec: envData.totalTrackDurationSec,
  };
}
