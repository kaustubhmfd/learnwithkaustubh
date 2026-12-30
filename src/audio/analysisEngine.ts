import { ALL_PITCH_CLASSES, FLAT_NAMES, SHARP_NAMES } from '../theory/notes';
import { SCALE_TEMPLATES } from '../theory/scales';
import { NotationMode, PitchClass } from '../theory/types';

export interface AnalysisRange {
  startSec: number;
  endSec: number;
}

export interface KeyCandidate {
  rootPc: PitchClass;
  mode: 'major' | 'minor';
  correlation: number;
  relativeRootPc: PitchClass;
  relativeMode: 'major' | 'minor';
  confidenceScore: number; // 0..100
}

export interface ScaleSuggestion {
  scaleId: string; // e.g. "9:harmonic_minor"
  rootPc: PitchClass;
  templateId: string;
  name: string;
  family: string;
  category: 'primary' | 'harmonic' | 'modal' | 'advanced';
  matchScore: number; // 0..100
  inScaleEnergyPct: number; // 0..100
  characteristicOffset?: number; // Semitone offset from root (e.g. 11 for raised 7th)
  characteristicLabel?: string; // e.g. "Raised 7th"
  characteristicStrength?: number; // 0..1 chroma energy of distinguishing tone
  description: string;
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
  segmentKeys: { startSec: number; endSec: number; rootPc: PitchClass; mode: 'major' | 'minor'; correlation: number }[];
  analyzedDurationSec: number;
  framesAnalyzed: number;
}

export interface BpmCandidate {
  bpm: number;
  score: number;
  label: string;
}

export interface BpmAnalysisResult {
  estimatedBpm: number;
  roundedBpm: number;
  confidenceLabel: 'High' | 'Moderate' | 'Low';
  confidenceScore: number;
  beatTimesSec: number[]; // Absolute timestamps in audio buffer
  alternatives: BpmCandidate[];
  onsetCount: number;
  analyzedDurationSec: number;
  isLowConfidence: boolean;
}

export interface TimeSignatureSpec {
  id: string;
  numerator: number;
  denominator: number;
  label: string;
  feel: 'simple' | 'compound' | 'irregular';
  groupings: number[]; // e.g. [4] or [2, 2] or [3, 2]
}

export interface TimeSignatureCandidate {
  spec: TimeSignatureSpec;
  confidenceScore: number; // 0..100
  accentFit: number; // 0..1
  subdivisionFit: number; // 0..1
  beatWeights: number[]; // Normalized 0..1 average energy per beat in bar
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
  dupleSubdivisionScore: number; // 0..1
  tripleSubdivisionScore: number; // 0..1
  detectedFeel: 'duple' | 'triple' | 'mixed';
  beatEnergies: number[]; // Raw normalized beat energies
  beatTimesSec: number[];
  analyzedDurationSec: number;
  isAmbiguous: boolean;
  ambiguityNote?: string;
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

/**
 * Decodes an uploaded or recorded audio Blob/File locally via Web Audio API.
 */
export async function decodeAudioFile(file: Blob): Promise<AudioBuffer> {
  const arrayBuffer = await file.arrayBuffer();
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) {
    throw new Error('Your browser does not support Web Audio decoding.');
  }
  const ctx = new AudioCtx();
  try {
    return await ctx.decodeAudioData(arrayBuffer);
  } catch {
    throw new Error(
      'Could not decode this audio file. Please upload a valid MP3, WAV, M4A, OGG, or FLAC file.'
    );
  } finally {
    void ctx.close().catch(() => undefined);
  }
}

/**
 * Computes normalized min/max waveform peaks for canvas visualization.
 */
export function computeWaveformPeaks(buffer: AudioBuffer, bucketCount = 480): number[] {
  const channels = buffer.numberOfChannels;
  const totalSamples = buffer.length;
  const step = Math.max(1, Math.floor(totalSamples / bucketCount));
  const peaks = new Array<number>(bucketCount).fill(0);

  const chData: Float32Array[] = [];
  for (let c = 0; c < channels; c++) {
    chData.push(buffer.getChannelData(c));
  }

  let maxPeak = 0.0001;
  for (let i = 0; i < bucketCount; i++) {
    const start = i * step;
    const end = Math.min(totalSamples, start + step);
    // Stride to keep long tracks instantaneous
    const innerStride = Math.max(1, Math.floor((end - start) / 64));
    let sumSq = 0;
    let peak = 0;
    let count = 0;
    for (let s = start; s < end; s += innerStride) {
      let v = 0;
      for (let c = 0; c < channels; c++) v += chData[c][s];
      v /= channels;
      const absV = Math.abs(v);
      if (absV > peak) peak = absV;
      sumSq += v * v;
      count++;
    }
    const rms = count > 0 ? Math.sqrt(sumSq / count) : 0;
    // Blend peak & RMS for natural studio waveform silhouette
    const val = peak * 0.55 + rms * 0.45;
    peaks[i] = val;
    if (val > maxPeak) maxPeak = val;
  }

  return peaks.map((p) => Math.min(1, p / maxPeak));
}

/**
 * Mixes the requested time slice of an AudioBuffer down to mono Float32Array,
 * optionally downsampling by integer factor for faster STFT without losing musical precision.
 */
function extractMonoSlice(
  buffer: AudioBuffer,
  range: AnalysisRange | undefined,
  targetRate: number,
  maxDurationSec: number
): { samples: Float32Array; sampleRate: number; startSec: number; durationSec: number } {
  const sr = buffer.sampleRate;
  const rawStart = Math.max(0, Math.min(buffer.duration, range?.startSec ?? 0));
  const rawEnd = Math.max(rawStart, Math.min(buffer.duration, range?.endSec ?? buffer.duration));
  const sliceDur = Math.min(maxDurationSec, rawEnd - rawStart);

  if (sliceDur < 0.8) {
    throw new Error('Selected audio section is too short. Please select at least 1 second of audio.');
  }

  const startIdx = Math.floor(rawStart * sr);
  const sampleCount = Math.floor(sliceDur * sr);
  const stride = Math.max(1, Math.round(sr / targetRate));
  const outRate = sr / stride;
  const outLen = Math.floor(sampleCount / stride);
  const out = new Float32Array(outLen);
  const channels = buffer.numberOfChannels;

  const chData: Float32Array[] = [];
  for (let c = 0; c < channels; c++) chData.push(buffer.getChannelData(c));

  for (let i = 0; i < outLen; i++) {
    const base = startIdx + i * stride;
    let sum = 0;
    // Simple box average acts as lightweight anti-alias filter during downsampling
    const avgCount = stride;
    for (let k = 0; k < avgCount; k++) {
      const idx = Math.min(buffer.length - 1, base + k);
      for (let c = 0; c < channels; c++) sum += chData[c][idx];
    }
    out[i] = sum / (avgCount * channels);
  }

  return { samples: out, sampleRate: outRate, startSec: rawStart, durationSec: sliceDur };
}

/**
 * In-place iterative Cooley–Tukey radix-2 FFT.
 * `re` and `im` length must be a power of 2.
 */
function fftInPlace(re: Float64Array, im: Float64Array): void {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      const tr = re[i];
      re[i] = re[j];
      re[j] = tr;
      const ti = im[i];
      im[i] = im[j];
      im[j] = ti;
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    const wlenRe = Math.cos(ang);
    const wlenIm = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let wRe = 1;
      let wIm = 0;
      const half = len >> 1;
      for (let j = 0; j < half; j++) {
        const uRe = re[i + j];
        const uIm = im[i + j];
        const vRe = re[i + j + half] * wRe - im[i + j + half] * wIm;
        const vIm = re[i + j + half] * wIm + im[i + j + half] * wRe;
        re[i + j] = uRe + vRe;
        im[i + j] = uIm + vIm;
        re[i + j + half] = uRe - vRe;
        im[i + j + half] = uIm - vIm;
        const nextWRe = wRe * wlenRe - wIm * wlenIm;
        wIm = wRe * wlenIm + wIm * wlenRe;
        wRe = nextWRe;
      }
    }
  }
}

function createHannWindow(size: number): Float64Array {
  const win = new Float64Array(size);
  for (let i = 0; i < size; i++) {
    win[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (size - 1)));
  }
  return win;
}

function pearsonCorrelation(a: number[], b: number[]): number {
  const n = a.length;
  let meanA = 0;
  let meanB = 0;
  for (let i = 0; i < n; i++) {
    meanA += a[i];
    meanB += b[i];
  }
  meanA /= n;
  meanB /= n;
  let num = 0;
  let denA = 0;
  let denB = 0;
  for (let i = 0; i < n; i++) {
    const da = a[i] - meanA;
    const db = b[i] - meanB;
    num += da * db;
    denA += da * da;
    denB += db * db;
  }
  const den = Math.sqrt(denA * denB);
  return den > 0 ? num / den : 0;
}

function rotateProfile(profile: number[], shift: number): number[] {
  const out = new Array<number>(12);
  for (let i = 0; i < 12; i++) {
    out[(i + shift) % 12] = profile[i];
  }
  return out;
}

// Krumhansl–Schmuckler key-finding profiles (psychological probe-tone ratings)
const KS_MAJOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const KS_MINOR = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];

// Temperley improved key-finding profiles (tuned on corpus of Western harmony)
const TEMP_MAJOR = [5.0, 2.0, 3.5, 2.0, 4.5, 4.0, 2.0, 4.5, 2.0, 3.5, 1.5, 4.0];
const TEMP_MINOR = [5.0, 2.0, 3.5, 4.5, 2.0, 4.0, 2.0, 4.5, 3.5, 2.0, 1.5, 4.0];

function scoreChromaAgainstKeys(chroma: number[]): KeyCandidate[] {
  const candidates: KeyCandidate[] = [];
  for (let root = 0; root < 12; root++) {
    const r = root as PitchClass;
    const majCorr =
      pearsonCorrelation(chroma, rotateProfile(KS_MAJOR, root)) * 0.5 +
      pearsonCorrelation(chroma, rotateProfile(TEMP_MAJOR, root)) * 0.5;
    const minCorr =
      pearsonCorrelation(chroma, rotateProfile(KS_MINOR, root)) * 0.5 +
      pearsonCorrelation(chroma, rotateProfile(TEMP_MINOR, root)) * 0.5;

    const majRel = getRelativeKey(r, 'major');
    const minRel = getRelativeKey(r, 'minor');

    candidates.push({
      rootPc: r,
      mode: 'major',
      correlation: majCorr,
      relativeRootPc: majRel.rootPc,
      relativeMode: majRel.mode,
      confidenceScore: Math.max(0, Math.min(100, Math.round(((majCorr + 1) / 2) * 100))),
    });
    candidates.push({
      rootPc: r,
      mode: 'minor',
      correlation: minCorr,
      relativeRootPc: minRel.rootPc,
      relativeMode: minRel.mode,
      confidenceScore: Math.max(0, Math.min(100, Math.round(((minCorr + 1) / 2) * 100))),
    });
  }
  candidates.sort((a, b) => b.correlation - a.correlation);
  return candidates;
}

const ADVANCED_SCALE_SPECS: readonly {
  templateId: string;
  category: 'harmonic' | 'modal' | 'advanced';
  forModes: ('major' | 'minor')[];
  characteristicOffset?: number;
  characteristicLabel?: string;
  contrastOffset?: number; // Compare characteristic tone against this diatonic neighbor
}[] = [
  // Harmonic & Melodic variations
  {
    templateId: 'harmonic_minor',
    category: 'harmonic',
    forModes: ['minor'],
    characteristicOffset: 11,
    characteristicLabel: 'Raised 7th (leading tone)',
    contrastOffset: 10,
  },
  {
    templateId: 'melodic_minor',
    category: 'harmonic',
    forModes: ['minor'],
    characteristicOffset: 9,
    characteristicLabel: 'Raised 6th & 7th',
    contrastOffset: 8,
  },
  {
    templateId: 'harmonic_major',
    category: 'harmonic',
    forModes: ['major'],
    characteristicOffset: 8,
    characteristicLabel: 'Lowered 6th (♭6)',
    contrastOffset: 9,
  },
  {
    templateId: 'double_harmonic_major',
    category: 'advanced',
    forModes: ['major'],
    characteristicOffset: 1,
    characteristicLabel: 'Lowered 2nd & 6th (Bhairav color)',
    contrastOffset: 2,
  },
  // Modal possibilities
  {
    templateId: 'dorian',
    category: 'modal',
    forModes: ['minor'],
    characteristicOffset: 9,
    characteristicLabel: 'Natural 6th',
    contrastOffset: 8,
  },
  {
    templateId: 'phrygian',
    category: 'modal',
    forModes: ['minor'],
    characteristicOffset: 1,
    characteristicLabel: 'Lowered 2nd (♭2)',
    contrastOffset: 2,
  },
  {
    templateId: 'lydian',
    category: 'modal',
    forModes: ['major'],
    characteristicOffset: 6,
    characteristicLabel: 'Raised 4th (#4)',
    contrastOffset: 5,
  },
  {
    templateId: 'mixolydian',
    category: 'modal',
    forModes: ['major'],
    characteristicOffset: 10,
    characteristicLabel: 'Lowered 7th (♭7)',
    contrastOffset: 11,
  },
  {
    templateId: 'locrian',
    category: 'modal',
    forModes: ['minor'],
    characteristicOffset: 6,
    characteristicLabel: 'Diminished 5th (♭5)',
    contrastOffset: 7,
  },
  // Exotic, Jazz & Blues advanced possibilities
  {
    templateId: 'phrygian_dominant',
    category: 'advanced',
    forModes: ['major', 'minor'],
    characteristicOffset: 1,
    characteristicLabel: '♭2 with Major 3rd (Hijaz / Spanish color)',
    contrastOffset: 2,
  },
  {
    templateId: 'hungarian_minor',
    category: 'advanced',
    forModes: ['minor'],
    characteristicOffset: 6,
    characteristicLabel: 'Raised 4th & 7th (Gypsy Minor)',
    contrastOffset: 5,
  },
  {
    templateId: 'ukrainian_dorian',
    category: 'advanced',
    forModes: ['minor'],
    characteristicOffset: 6,
    characteristicLabel: 'Dorian #4 color',
    contrastOffset: 5,
  },
  {
    templateId: 'lydian_dominant',
    category: 'advanced',
    forModes: ['major'],
    characteristicOffset: 6,
    characteristicLabel: '#4 with ♭7 (Overtone color)',
    contrastOffset: 5,
  },
  {
    templateId: 'mixolydian_b6',
    category: 'advanced',
    forModes: ['major'],
    characteristicOffset: 8,
    characteristicLabel: 'Major 3rd with ♭6 & ♭7',
    contrastOffset: 9,
  },
  {
    templateId: 'minor_blues',
    category: 'advanced',
    forModes: ['minor'],
    characteristicOffset: 6,
    characteristicLabel: 'Blue note (♭5)',
  },
  {
    templateId: 'major_blues',
    category: 'advanced',
    forModes: ['major'],
    characteristicOffset: 3,
    characteristicLabel: 'Blue note (♭3)',
  },
  {
    templateId: 'whole_tone',
    category: 'advanced',
    forModes: ['major', 'minor'],
    characteristicOffset: 8,
    characteristicLabel: 'Augmented 5th (#5)',
  },
  {
    templateId: 'half_whole_dim',
    category: 'advanced',
    forModes: ['major', 'minor'],
  },
];

/**
 * Evaluates harmonic, modal, and advanced scale possibilities against the
 * genuine extracted 12-bin chroma vector for the detected tonic & relative key.
 */
function detectScaleSuggestions(
  chroma: number[],
  primary: KeyCandidate
): ScaleSuggestion[] {
  const totalEnergy = chroma.reduce((sum, v) => sum + v, 0) || 1;
  const results: ScaleSuggestion[] = [];
  const seen = new Set<string>();

  const evalRoots: { rootPc: PitchClass; mode: 'major' | 'minor'; isPrimary: boolean }[] = [
    { rootPc: primary.rootPc, mode: primary.mode, isPrimary: true },
    { rootPc: primary.relativeRootPc, mode: primary.relativeMode, isPrimary: false },
  ];

  // Primary diatonic reference energy so advanced scales only surface when genuinely supported
  const primaryTemplateId = primary.mode === 'major' ? 'major' : 'natural_minor';
  const primaryTpl = SCALE_TEMPLATES.find((t) => t.id === primaryTemplateId);
  const primaryInScaleRatio = primaryTpl
    ? primaryTpl.intervals.reduce((acc, iv) => acc + chroma[(primary.rootPc + iv) % 12], 0) /
      totalEnergy
    : 0.7;

  for (const ctx of evalRoots) {
    for (const spec of ADVANCED_SCALE_SPECS) {
      if (!ctx.isPrimary && spec.category === 'modal') continue;
      if (!spec.forModes.includes(ctx.mode)) continue;

      const tpl = SCALE_TEMPLATES.find((t) => t.id === spec.templateId);
      if (!tpl) continue;

      const id = `${ctx.rootPc}:${tpl.id}`;
      if (seen.has(id)) continue;
      seen.add(id);

      const inEnergy = tpl.intervals.reduce((acc, iv) => acc + chroma[(ctx.rootPc + iv) % 12], 0);
      const inRatio = inEnergy / totalEnergy;
      const inScaleEnergyPct = Math.round(inRatio * 100);

      // Build weighted scale template profile for Pearson correlation
      const profile = new Array<number>(12).fill(0);
      for (let i = 0; i < tpl.intervals.length; i++) {
        const pc = (ctx.rootPc + tpl.intervals[i]) % 12;
        if (i === 0) profile[pc] = 1.35;
        else if (tpl.intervals[i] === 7) profile[pc] = 1.15;
        else if (tpl.intervals[i] === 3 || tpl.intervals[i] === 4) profile[pc] = 1.08;
        else profile[pc] = 0.88;
      }

      const corr = Math.max(0, pearsonCorrelation(chroma, profile));

      // Check real spectral strength of distinguishing characteristic degree
      let charStrength = 0;
      let charBonus = 0;
      let charNote: string | undefined;

      if (spec.characteristicOffset !== undefined) {
        const charPc = (ctx.rootPc + spec.characteristicOffset) % 12;
        charStrength = chroma[charPc] ?? 0;

        if (spec.contrastOffset !== undefined) {
          const contrastPc = (ctx.rootPc + spec.contrastOffset) % 12;
          const contrastStrength = chroma[contrastPc] ?? 0;
          const diff = charStrength - contrastStrength;

          // Only claim the characteristic tone is present if it genuinely shows real chroma energy
          if (charStrength >= 0.34 && diff >= -0.05) {
            charBonus = Math.min(0.22, charStrength * 0.24 + Math.max(0, diff) * 0.2);
            charNote = spec.characteristicLabel;
          } else if (charStrength < 0.2) {
            // Penalize scales whose defining altered note is nearly absent in the audio
            charBonus = -0.14;
          }
        } else if (charStrength >= 0.32) {
          charBonus = Math.min(0.14, charStrength * 0.16);
          charNote = spec.characteristicLabel;
        }
      }

      // Normalize non-7-note scales gently so 5/6-note blues/whole-tone don't unfairly beat full 7-note fits
      const sizePenalty = tpl.intervals.length === 7 ? 0 : tpl.intervals.length === 6 ? -0.04 : -0.06;
      const rootBias = ctx.isPrimary ? 0.04 : -0.05;
      const harmonicBoost =
        spec.category === 'harmonic' && charStrength >= 0.32 ? 0.06 : 0;

      // Require meaningful coverage relative to primary diatonic scale
      const relCoverage = inRatio - primaryInScaleRatio;
      const rawScore =
        corr * 0.48 + inRatio * 0.42 + charBonus + sizePenalty + rootBias + harmonicBoost +
        Math.min(0.08, Math.max(-0.08, relCoverage * 0.4));

      const matchScore = Math.max(0, Math.min(95, Math.round(rawScore * 100)));

      // Skip weak noise candidates (keep only genuinely plausible possibilities)
      if (matchScore < 42 || inScaleEnergyPct < 56) continue;
      if (spec.templateId === 'phrygian_dominant' && !ctx.isPrimary && charStrength < 0.35) continue;
      if (
        (spec.templateId === 'double_harmonic_major' ||
          spec.templateId === 'hungarian_minor' ||
          spec.templateId === 'whole_tone' ||
          spec.templateId === 'half_whole_dim') &&
        charStrength < 0.28 &&
        inScaleEnergyPct < 74
      ) {
        continue;
      }

      results.push({
        scaleId: id,
        rootPc: ctx.rootPc,
        templateId: tpl.id,
        name: tpl.name,
        family: tpl.family,
        category: spec.category,
        matchScore,
        inScaleEnergyPct,
        characteristicOffset: spec.characteristicOffset,
        characteristicLabel: charNote,
        characteristicStrength: charStrength,
        description: tpl.description,
      });
    }
  }

  results.sort((a, b) => b.matchScore - a.matchScore);

  // Ensure Harmonic Minor/Major or top modal candidate surfaces clearly alongside strongest overall fits
  const selected: ScaleSuggestion[] = [];
  const usedIds = new Set<string>();
  const addTop = (pred: (s: ScaleSuggestion) => boolean, count: number) => {
    for (const item of results) {
      if (selected.length >= 6) break;
      if (usedIds.has(item.scaleId)) continue;
      if (pred(item)) {
        selected.push(item);
        usedIds.add(item.scaleId);
        if (--count <= 0) break;
      }
    }
  };

  addTop((s) => s.category === 'harmonic', 2);
  addTop((s) => s.category === 'modal', 2);
  addTop(() => true, 6);

  selected.sort((a, b) => b.matchScore - a.matchScore);
  return selected.slice(0, 6);
}

const yieldToUi = () => new Promise<void>((resolve) => window.setTimeout(resolve, 0));

/**
 * Genuine pitch-class chroma extraction + Krumhansl–Schmuckler / Temperley
 * correlation analysis with harmonic gating and modulation detection.
 */
export async function analyzeMusicalKey(
  buffer: AudioBuffer,
  range?: AnalysisRange,
  onProgress?: (pct: number) => void
): Promise<KeyAnalysisResult> {
  onProgress?.(8);
  const { samples, sampleRate, startSec, durationSec } = extractMonoSlice(buffer, range, 22050, 180);
  const fftSize = 4096;
  const hopSize = 2048;
  const window = createHannWindow(fftSize);
  const totalFrames = Math.max(1, Math.floor((samples.length - fftSize) / hopSize));

  // Pre-calculate pitch-class bin mapping (60 Hz to 3600 Hz — covers fundamentals & key harmonics)
  const minBin = Math.max(1, Math.floor((60 * fftSize) / sampleRate));
  const maxBin = Math.min(fftSize / 2 - 1, Math.ceil((3600 * fftSize) / sampleRate));
  const binPc = new Int8Array(maxBin + 1);
  const binWeight = new Float32Array(maxBin + 1);
  for (let b = minBin; b <= maxBin; b++) {
    const freq = (b * sampleRate) / fftSize;
    const midiFloat = 69 + 12 * Math.log2(freq / 440);
    const nearestMidi = Math.round(midiFloat);
    const dev = Math.abs(midiFloat - nearestMidi);
    binPc[b] = ((nearestMidi % 12) + 12) % 12;
    // Slight gaussian weighting favors in-tune harmonic peaks over broadband noise
    const tuneWeight = Math.exp(-(dev * dev) / (2 * 0.22 * 0.22));
    // Gentle low-mid harmonic weighting (bass/chord region matters most for tonic)
    const regWeight = freq < 140 ? 1.15 : freq > 1800 ? 0.65 : 1.0;
    binWeight[b] = tuneWeight * regWeight;
  }

  const chromaAccum = new Float64Array(12);
  const frameChromas: { timeSec: number; chroma: number[]; energy: number }[] = [];
  const re = new Float64Array(fftSize);
  const im = new Float64Array(fftSize);

  let usedFrames = 0;
  let totalRms = 0;

  // Quick energy estimate for noise/silence gate
  const rmsSamples = Math.min(samples.length, 44100 * 3);
  for (let i = 0; i < rmsSamples; i += 4) totalRms += samples[i] * samples[i];
  const approxRms = Math.sqrt(totalRms / Math.max(1, rmsSamples / 4));
  const energyGate = Math.max(0.002, approxRms * 0.12);

  // Sample up to ~320 frames evenly across the selection for responsive performance
  const frameStep = Math.max(1, Math.floor(totalFrames / 320));
  const analyzedFrameCount = Math.ceil(totalFrames / frameStep);

  for (let f = 0, idx = 0; f < totalFrames; f += frameStep, idx++) {
    const offset = f * hopSize;
    let frameSq = 0;
    for (let i = 0; i < fftSize; i++) {
      const s = samples[offset + i] ?? 0;
      frameSq += s * s;
      re[i] = s * window[i];
      im[i] = 0;
    }
    const frameRms = Math.sqrt(frameSq / fftSize);
    if (frameRms < energyGate) continue;

    fftInPlace(re, im);

    const frameChroma = new Array<number>(12).fill(0);
    let logSum = 0;
    let linSum = 0;
    let binCount = 0;

    for (let b = minBin; b <= maxBin; b++) {
      const mag = Math.hypot(re[b], im[b]);
      if (mag < 1e-6) continue;
      // Log-compressed magnitude prevents a single screaming instrument from dominating
      const compMag = Math.log1p(mag * 4);
      frameChroma[binPc[b]] += compMag * binWeight[b];
      logSum += Math.log(mag + 1e-8);
      linSum += mag;
      binCount++;
    }

    // Spectral flatness gate: skip heavy drum hits / broadband hiss frames
    const flatness = binCount > 0 ? Math.exp(logSum / binCount) / (linSum / binCount + 1e-8) : 1;
    if (flatness > 0.62) continue;

    const frameMax = Math.max(...frameChroma, 1e-6);
    const tonalityWeight = (1 - flatness * 0.7) * Math.min(1.5, frameRms / (approxRms + 1e-5));
    for (let pc = 0; pc < 12; pc++) {
      chromaAccum[pc] += (frameChroma[pc] / frameMax) * tonalityWeight;
    }

    frameChromas.push({
      timeSec: startSec + offset / sampleRate,
      chroma: frameChroma,
      energy: tonalityWeight,
    });
    usedFrames++;

    if (idx % 40 === 0) {
      onProgress?.(10 + Math.round((idx / Math.max(1, analyzedFrameCount)) * 75));
      await yieldToUi();
    }
  }

  if (usedFrames < 3) {
    throw new Error(
      'Not enough pitched musical content detected in this audio. Try selecting a melodic or harmonic section.'
    );
  }

  // Normalize global chroma vector (0..1)
  const rawArr = Array.from(chromaAccum);
  const maxVal = Math.max(...rawArr, 1e-6);
  const chroma = rawArr.map((v) => v / maxVal);

  const ranked = scoreChromaAgainstKeys(chroma);
  const primary = ranked[0];
  const runnerUp = ranked[1];
  const margin = Math.max(0, primary.correlation - runnerUp.correlation);

  // Genuine confidence calculation combining correlation strength AND gap over runner-up
  const rawConfidence =
    Math.max(0, primary.correlation) * 65 + Math.min(0.28, margin) / 0.28 * 35;
  const confidenceScore = Math.max(12, Math.min(96, Math.round(rawConfidence)));
  const confidenceLabel: 'High' | 'Moderate' | 'Low' =
    confidenceScore >= 72 ? 'High' : confidenceScore >= 48 ? 'Moderate' : 'Low';

  // Segment-based key stability / modulation check
  const segmentKeys: KeyAnalysisResult['segmentKeys'] = [];
  const segLenSec = Math.max(6, Math.min(14, durationSec / 3));
  if (durationSec >= 14 && frameChromas.length >= 12) {
    for (let t = startSec; t + segLenSec * 0.65 <= startSec + durationSec; t += segLenSec) {
      const segEnd = Math.min(startSec + durationSec, t + segLenSec);
      const segAccum = new Array<number>(12).fill(0);
      let segCount = 0;
      for (const fc of frameChromas) {
        if (fc.timeSec >= t && fc.timeSec < segEnd) {
          for (let pc = 0; pc < 12; pc++) segAccum[pc] += fc.chroma[pc] * fc.energy;
          segCount++;
        }
      }
      if (segCount >= 4) {
        const segRanked = scoreChromaAgainstKeys(segAccum);
        if (segRanked[0].correlation > 0.35) {
          segmentKeys.push({
            startSec: t,
            endSec: segEnd,
            rootPc: segRanked[0].rootPc,
            mode: segRanked[0].mode,
            correlation: segRanked[0].correlation,
          });
        }
      }
    }
  }

  const distinctSegKeys = new Set(segmentKeys.map((s) => `${s.rootPc}:${s.mode}`));
  const possibleModulation = segmentKeys.length >= 3 && distinctSegKeys.size >= 2;

  const ambiguityReasons: string[] = [];
  if (margin < 0.085) {
    ambiguityReasons.push(
      'Close match between top two candidate keys — harmonic context (cadence/bass) helps confirm.'
    );
  }
  if (primary.correlation < 0.56) {
    ambiguityReasons.push(
      'Moderate pitch-class clarity due to dense mix, percussion, chromaticism, or non-diatonic chords.'
    );
  }
  if (possibleModulation) {
    ambiguityReasons.push(
      'Different sections lean toward different keys — this track may modulate or shift modes.'
    );
  }

  const dominantPitchClasses = ALL_PITCH_CLASSES.map((pc) => ({
    pc,
    weight: chroma[pc],
  })).sort((a, b) => b.weight - a.weight);

  // Calibrate relative candidate scores cleanly against primary
  const rescale = (c: KeyCandidate): KeyCandidate => ({
    ...c,
    confidenceScore: Math.max(
      5,
      Math.min(
        96,
        Math.round(
          confidenceScore *
            Math.max(0.15, (c.correlation + 0.25) / Math.max(0.35, primary.correlation + 0.25))
        )
      )
    ),
  });

  const scaleSuggestions = detectScaleSuggestions(chroma, { ...primary, confidenceScore });

  onProgress?.(100);

  return {
    primary: { ...primary, confidenceScore },
    alternatives: ranked.slice(1, 6).map(rescale),
    scaleSuggestions,
    chroma,
    dominantPitchClasses,
    confidenceLabel,
    confidenceScore,
    isAmbiguous: ambiguityReasons.length > 0 || confidenceLabel === 'Low',
    ambiguityReasons,
    possibleModulation,
    segmentKeys,
    analyzedDurationSec: durationSec,
    framesAnalyzed: usedFrames,
  };
}

/**
 * Shared internal onset-strength envelope builder for BPM & Time Signature DSP.
 */
async function computeOnsetEnvelope(
  buffer: AudioBuffer,
  range?: AnalysisRange,
  onProgress?: (pct: number) => void
): Promise<{
  env: Float32Array;
  envRate: number;
  startSec: number;
  durationSec: number;
  lowEnergyEnv: Float32Array;
}> {
  const { samples, sampleRate, startSec, durationSec } = extractMonoSlice(buffer, range, 11025, 180);
  const fftSize = 512;
  const hopSize = 128; // ~86 Hz onset envelope rate
  const envRate = sampleRate / hopSize;
  const window = createHannWindow(fftSize);
  const numFrames = Math.max(2, Math.floor((samples.length - fftSize) / hopSize));

  const env = new Float32Array(numFrames);
  const lowEnergyEnv = new Float32Array(numFrames);
  const prevMag = new Float32Array(fftSize / 2);
  const re = new Float64Array(fftSize);
  const im = new Float64Array(fftSize);

  const minBin = Math.max(1, Math.floor((45 * fftSize) / sampleRate));
  const kickMaxBin = Math.min(fftSize / 2 - 1, Math.ceil((220 * fftSize) / sampleRate));
  const maxBin = Math.min(fftSize / 2 - 1, Math.ceil((4000 * fftSize) / sampleRate));

  for (let f = 0; f < numFrames; f++) {
    const offset = f * hopSize;
    for (let i = 0; i < fftSize; i++) {
      re[i] = (samples[offset + i] ?? 0) * window[i];
      im[i] = 0;
    }
    fftInPlace(re, im);

    let flux = 0;
    let lowFlux = 0;
    let lowEnergy = 0;

    for (let b = minBin; b <= maxBin; b++) {
      const mag = Math.log1p(Math.hypot(re[b], im[b]) * 5);
      const diff = mag - prevMag[b];
      if (diff > 0) {
        flux += diff;
        if (b <= kickMaxBin) lowFlux += diff;
      }
      if (b <= kickMaxBin) lowEnergy += mag;
      prevMag[b] = mag;
    }

    // Slight kick/low-end emphasis highlights real metric pulse cleanly
    env[f] = flux + lowFlux * 0.85;
    lowEnergyEnv[f] = lowEnergy + lowFlux * 0.6;

    if (f % 180 === 0) {
      onProgress?.(5 + Math.round((f / numFrames) * 55));
      await yieldToUi();
    }
  }

  // Adaptive local-mean subtraction removes steady pad/reverb floor
  const halfWin = Math.max(4, Math.round(envRate * 0.35));
  const processed = new Float32Array(numFrames);
  let maxEnv = 1e-6;
  for (let i = 0; i < numFrames; i++) {
    const lo = Math.max(0, i - halfWin);
    const hi = Math.min(numFrames, i + halfWin + 1);
    let sum = 0;
    for (let j = lo; j < hi; j++) sum += env[j];
    const v = Math.max(0, env[i] - (sum / (hi - lo)) * 1.05);
    processed[i] = v;
    if (v > maxEnv) maxEnv = v;
  }

  for (let i = 0; i < numFrames; i++) processed[i] /= maxEnv;

  let maxLow = 1e-6;
  for (let i = 0; i < numFrames; i++) if (lowEnergyEnv[i] > maxLow) maxLow = lowEnergyEnv[i];
  for (let i = 0; i < numFrames; i++) lowEnergyEnv[i] /= maxLow;

  return { env: processed, envRate, startSec, durationSec, lowEnergyEnv };
}

/**
 * Estimates tempo & phase-aligned beat timestamps using autocorrelation +
 * perceptual pulse weighting + comb-filtered beat tracking.
 */
export async function analyzeBpm(
  buffer: AudioBuffer,
  range?: AnalysisRange,
  onProgress?: (pct: number) => void
): Promise<BpmAnalysisResult> {
  const { env, envRate, startSec, durationSec } = await computeOnsetEnvelope(buffer, range, onProgress);

  const minBpm = 60;
  const maxBpm = 190;
  const minLag = Math.max(2, Math.floor((60 * envRate) / maxBpm));
  const maxLag = Math.min(Math.floor(env.length / 2), Math.ceil((60 * envRate) / minBpm));

  if (maxLag <= minLag + 2) {
    throw new Error('Audio section is too short to reliably detect tempo. Try at least 4 seconds.');
  }

  const ac = new Float64Array(maxLag + 1);
  const weightedAc = new Float64Array(maxLag + 1);
  let meanAc = 0;
  let acCount = 0;

  for (let lag = minLag; lag <= maxLag; lag++) {
    let sum = 0;
    const len = env.length - lag;
    for (let i = 0; i < len; i++) {
      sum += env[i] * env[i + lag];
    }
    const raw = len > 0 ? sum / len : 0;
    ac[lag] = raw;
    meanAc += raw;
    acCount++;

    // Gentle log-normal human tempo prior centered around ~120 BPM
    const bpmAtLag = (60 * envRate) / lag;
    const logDist = Math.log2(bpmAtLag / 120);
    const prior = Math.exp(-(logDist * logDist) / (2 * 0.52 * 0.52));
    weightedAc[lag] = raw * (0.45 + 0.55 * prior);
  }
  meanAc /= Math.max(1, acCount);

  onProgress?.(72);
  await yieldToUi();

  // Pick strongest weighted lag peak
  let bestLag = minLag;
  let bestScore = -1;
  for (let lag = minLag + 1; lag < maxLag; lag++) {
    if (weightedAc[lag] > bestScore) {
      bestScore = weightedAc[lag];
      bestLag = lag;
    }
  }

  // Parabolic interpolation for fractional BPM precision
  let refinedLag = bestLag;
  if (bestLag > minLag && bestLag < maxLag) {
    const y0 = weightedAc[bestLag - 1];
    const y1 = weightedAc[bestLag];
    const y2 = weightedAc[bestLag + 1];
    const denom = 2 * (y0 - 2 * y1 + y2);
    if (Math.abs(denom) > 1e-8) {
      refinedLag = bestLag + Math.max(-0.5, Math.min(0.5, (y0 - y2) / denom));
    }
  }

  const estimatedBpm = Number(((60 * envRate) / refinedLag).toFixed(1));
  const roundedBpm = Math.max(30, Math.min(300, Math.round(estimatedBpm)));

  // Phase-aligned beat tracking via onset comb score
  const periodFrames = (60 * envRate) / estimatedBpm;
  const searchSteps = Math.max(1, Math.round(periodFrames));
  let bestPhase = 0;
  let bestPhaseScore = -1;

  for (let p = 0; p < searchSteps; p++) {
    let score = 0;
    let hits = 0;
    for (let pos = p; pos < env.length; pos += periodFrames) {
      const idx = Math.round(pos);
      const localMax = Math.max(
        env[Math.max(0, idx - 1)] ?? 0,
        env[idx] ?? 0,
        env[Math.min(env.length - 1, idx + 1)] ?? 0
      );
      score += localMax;
      hits++;
    }
    const avg = hits > 0 ? score / hits : 0;
    if (avg > bestPhaseScore) {
      bestPhaseScore = avg;
      bestPhase = p;
    }
  }

  const beatTimesSec: number[] = [];
  for (let pos = bestPhase; pos < env.length; pos += periodFrames) {
    beatTimesSec.push(startSec + pos / envRate);
  }

  // Count prominent onsets
  let onsetCount = 0;
  for (let i = 1; i < env.length - 1; i++) {
    if (env[i] > 0.22 && env[i] >= env[i - 1] && env[i] > env[i + 1]) onsetCount++;
  }

  const halfTime = Math.round(estimatedBpm / 2);
  const doubleTime = Math.round(estimatedBpm * 2);
  const alternatives: BpmCandidate[] = [];
  if (halfTime >= 30) alternatives.push({ bpm: halfTime, score: 80, label: 'Half-Time' });
  if (doubleTime <= 300) alternatives.push({ bpm: doubleTime, score: 80, label: 'Double-Time' });

  // Confidence based strictly on periodicity ratio & comb alignment
  const rawPeakRatio = ac[bestLag] / Math.max(1e-6, meanAc);
  const rawConf =
    Math.min(1, Math.max(0, (rawPeakRatio - 1.1) / 2.1)) * 65 +
    Math.min(1, Math.max(0, bestPhaseScore / 0.55)) * 35;
  const confidenceScore = Math.max(12, Math.min(96, Math.round(rawConf)));
  const confidenceLabel: 'High' | 'Moderate' | 'Low' =
    confidenceScore >= 70 ? 'High' : confidenceScore >= 46 ? 'Moderate' : 'Low';

  onProgress?.(100);

  return {
    estimatedBpm,
    roundedBpm,
    confidenceLabel,
    confidenceScore,
    beatTimesSec,
    alternatives,
    onsetCount,
    analyzedDurationSec: durationSec,
    isLowConfidence: confidenceLabel === 'Low',
  };
}

/**
 * Evaluates a specific time signature spec against extracted beat accent energies
 * and measured duple-vs-triple sub-beat subdivision scores.
 */
export function evaluateTimeSignature(
  spec: TimeSignatureSpec,
  beatEnergies: number[],
  dupleSubScore: number,
  tripleSubScore: number
): TimeSignatureCandidate {
  const n = spec.numerator;
  if (beatEnergies.length < n * 2) {
    return {
      spec,
      confidenceScore: 10,
      accentFit: 0,
      subdivisionFit: 0,
      beatWeights: new Array<number>(n).fill(0.5),
      strongBeatIndices: [0],
      rationale: 'Not enough measured bars in the selected clip to confirm this meter.',
    };
  }

  // Test every phase offset to find the strongest downbeat alignment
  let bestProfile = new Array<number>(n).fill(0);
  let bestContrast = -1;
  let bestMeanEnergy = 0;

  for (let phase = 0; phase < n; phase++) {
    const sums = new Array<number>(n).fill(0);
    const counts = new Array<number>(n).fill(0);
    for (let i = phase; i < beatEnergies.length; i++) {
      const pos = (i - phase) % n;
      sums[pos] += beatEnergies[i];
      counts[pos] += 1;
    }
    const profile = sums.map((s, idx) => (counts[idx] > 0 ? s / counts[idx] : 0));
    const avg = profile.reduce((a, b) => a + b, 0) / n;
    const maxBeat = Math.max(...profile);
    const minBeat = Math.min(...profile);
    const variance =
      profile.reduce((acc, v) => acc + (v - avg) * (v - avg), 0) / Math.max(1, n);
    const contrast = maxBeat > 1e-6 ? Math.sqrt(variance) / avg + (profile[0] - minBeat) * 0.25 : 0;

    if (contrast > bestContrast) {
      bestContrast = contrast;
      bestProfile = profile;
      bestMeanEnergy = avg;
    }
  }

  const maxP = Math.max(...bestProfile, 1e-6);
  const beatWeights = bestProfile.map((v) => Math.max(0.08, Math.min(1, v / maxP)));

  // Normalize strong beat indices based on measured weights + traditional groupings
  const strongBeatIndices = [0];
  let acc = 0;
  for (let g = 0; g < spec.groupings.length - 1; g++) {
    acc += spec.groupings[g];
    if (acc < n && beatWeights[acc] > 0.55) {
      strongBeatIndices.push(acc);
    }
  }

  const accentFit = Math.max(0, Math.min(1, bestMeanEnergy > 1e-6 ? bestContrast * 1.15 : 0));

  // Distinguish compound meters (6/8, 9/8, 12/8) vs simple (2/4, 3/4, 4/4, 6/4) via real subdivision energy
  let subdivisionFit = 0.5;
  if (spec.feel === 'compound') {
    subdivisionFit = Math.max(
      0.08,
      Math.min(1, 0.5 + (tripleSubScore - dupleSubScore) * 1.45)
    );
  } else if (spec.feel === 'simple') {
    subdivisionFit = Math.max(
      0.08,
      Math.min(1, 0.5 + (dupleSubScore - tripleSubScore) * 1.25)
    );
  } else {
    // Asymmetric / irregular meters (5/4, 7/4, 5/8, 7/8) rely primarily on periodic downbeat fit
    subdivisionFit = 0.45 + Math.abs(accentFit - 0.5) * 0.35;
  }

  // Slight parsimony prior so overly large compound multiples don't beat simpler exact meters on noise
  const complexityPrior =
    n === 4 ? 1.08 : n === 3 ? 1.04 : n === 2 ? 0.98 : n === 6 ? 1.0 : n <= 8 ? 0.94 : 0.88;

  const rawScore = (accentFit * 0.62 + subdivisionFit * 0.38) * complexityPrior;
  const confidenceScore = Math.max(8, Math.min(94, Math.round(rawScore * 100)));

  let rationale = '';
  if (spec.feel === 'compound') {
    rationale =
      tripleSubScore >= dupleSubScore
        ? 'Triple sub-beat grouping supports compound feel rather than simple 3/4.'
        : 'Duple sub-beat energy is stronger than triple feel — compare carefully with simple meters.';
  } else if (spec.feel === 'irregular') {
    rationale = `Tests asymmetric ${spec.groupings.join('+')} accent recurrence across bars.`;
  } else {
    rationale =
      dupleSubScore >= tripleSubScore
        ? `Even ${n}-beat accent cycle with duple subdivision.`
        : `Even ${n}-beat accent cycle — check compound feel if triplets dominate.`;
  }

  return {
    spec,
    confidenceScore,
    accentFit,
    subdivisionFit,
    beatWeights,
    strongBeatIndices,
    rationale,
  };
}

/**
 * Genuine beat-accent periodicity + duple-vs-triple subdivision analyzer.
 * Explicitly does NOT infer time signature from BPM alone.
 */
export async function analyzeTimeSignature(
  buffer: AudioBuffer,
  range?: AnalysisRange,
  onProgress?: (pct: number) => void
): Promise<TimeSignatureAnalysisResult> {
  const bpmRes = await analyzeBpm(buffer, range, (p) => onProgress?.(Math.round(p * 0.5)));
  const { env, envRate, startSec, durationSec, lowEnergyEnv } = await computeOnsetEnvelope(
    buffer,
    range,
    (p) => onProgress?.(50 + Math.round(p * 0.35))
  );

  const beatTimesSec = bpmRes.beatTimesSec;
  if (beatTimesSec.length < 8) {
    throw new Error(
      'Too few beats detected to evaluate meter. Please upload a longer rhythmic section (at least 6–8 seconds).'
    );
  }

  // Extract beat accent strength (combining low-end punch + transient attack around each beat)
  const beatEnergies: number[] = [];
  let maxBeatE = 1e-6;
  for (let i = 0; i < beatTimesSec.length; i++) {
    const fCenter = Math.round((beatTimesSec[i] - startSec) * envRate);
    let peak = 0;
    for (let d = -2; d <= 2; d++) {
      const idx = Math.max(0, Math.min(env.length - 1, fCenter + d));
      const e = env[idx] * 0.65 + lowEnergyEnv[idx] * 0.35;
      if (e > peak) peak = e;
    }
    beatEnergies.push(peak);
    if (peak > maxBeatE) maxBeatE = peak;
  }
  const normalizedBeatEnergies = beatEnergies.map((v) => v / maxBeatE);

  // Measure duple (1/2) vs triple (1/3, 2/3) subdivision energy between consecutive beats
  let dupleSum = 0;
  let tripleSum = 0;
  let subCount = 0;
  for (let i = 0; i < beatTimesSec.length - 1; i++) {
    const t0 = beatTimesSec[i] - startSec;
    const t1 = beatTimesSec[i + 1] - startSec;
    const dur = t1 - t0;
    if (dur < 0.25 || dur > 1.5) continue;

    const sampleAt = (frac: number) => {
      const idx = Math.round((t0 + dur * frac) * envRate);
      return Math.max(
        env[Math.max(0, idx - 1)] ?? 0,
        env[Math.min(env.length - 1, idx)] ?? 0,
        env[Math.min(env.length - 1, idx + 1)] ?? 0
      );
    };

    dupleSum += sampleAt(0.5);
    tripleSum += (sampleAt(1 / 3) + sampleAt(2 / 3)) * 0.5;
    subCount++;
  }

  const subTotal = Math.max(1e-6, dupleSum + tripleSum);
  const dupleSubdivisionScore = subCount > 0 ? dupleSum / subTotal : 0.5;
  const tripleSubdivisionScore = subCount > 0 ? tripleSum / subTotal : 0.5;

  const detectedFeel: 'duple' | 'triple' | 'mixed' =
    dupleSubdivisionScore - tripleSubdivisionScore > 0.08
      ? 'duple'
      : tripleSubdivisionScore - dupleSubdivisionScore > 0.08
      ? 'triple'
      : 'mixed';

  // Evaluate all 11 standard meters (distinctly differentiating 3/4 vs 6/8!)
  const candidates = COMMON_TIME_SIGNATURES.map((spec) =>
    evaluateTimeSignature(spec, normalizedBeatEnergies, dupleSubdivisionScore, tripleSubdivisionScore)
  );
  candidates.sort((a, b) => b.confidenceScore - a.confidenceScore);

  const estimated = candidates[0];
  const alternatives = candidates.slice(1, 5);
  const margin = estimated.confidenceScore - (alternatives[0]?.confidenceScore ?? 0);

  const confidenceLabel: 'High' | 'Moderate' | 'Low' =
    estimated.confidenceScore >= 68 && margin >= 6
      ? 'High'
      : estimated.confidenceScore >= 46
      ? 'Moderate'
      : 'Low';

  const isAmbiguous = confidenceLabel === 'Low' || margin < 6;
  let ambiguityNote: string | undefined;
  if (isAmbiguous) {
    ambiguityNote =
      'Multiple meters share similar accent strength here. Review the alternative interpretations and duple-vs-triple subdivision ratio above.';
  } else if (detectedFeel === 'mixed') {
    ambiguityNote =
      'Both duple and triple subdivision energy are present (possible swing, syncopation, or mixed feel).';
  }

  onProgress?.(100);

  return {
    estimated,
    alternatives,
    confidenceLabel,
    confidenceScore: estimated.confidenceScore,
    estimatedBpm: bpmRes.estimatedBpm,
    beatCountAnalyzed: beatTimesSec.length,
    dupleSubdivisionScore,
    tripleSubdivisionScore,
    detectedFeel,
    beatEnergies: normalizedBeatEnergies,
    beatTimesSec,
    analyzedDurationSec: durationSec,
    isAmbiguous,
    ambiguityNote,
  };
}
