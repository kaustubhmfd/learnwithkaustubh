/**
 * Reproducible Audio MIR Benchmark Suite for Learn With Kaustubh.
 *
 * Tests Key Finder, BPM Finder, and Time Signature Finder across diverse,
 * realistic synthetic PCM fixtures covering:
 *  - All 12 major & 12 minor keys (with enharmonic equivalence checking)
 *  - Piano (inharmonic decay + hammer transient), organ/pad, vocal/bowed
 *    (formant + 5.5 Hz vibrato), electric bass, full band with drums
 *  - 44.1 kHz and 48 kHz sample rates (exposes anti-aliasing bugs)
 *  - Mono, stereo wide, hard-panned, and phase-inverted stereo
 *  - Detuned audio (A4 = 432 Hz, 446 Hz, 448 Hz)
 *  - Noisy audio (SNR ~10 dB pink + white noise)
 *  - Short (6–8s) & long (36–44s) clips
 *  - Ambiguous/off-key intros before main song
 *  - Wide tempo range (56–188 BPM), half-time, swing, rubato/humanized jitter,
 *    drum-free live piano, percussion-light acoustic, hard tempo changes & drift
 *  - All 8 core meters (2/4, 3/4, 4/4, 5/4, 6/8, 7/8, 9/8, 12/8), including
 *    overlapping-BPM 3/4 vs 6/8 pairs, piano-only harmonic-change downbeats,
 *    and flat-accent ambiguous pulse tests
 *
 * Usage:
 *   npx tsx scripts/benchmark-audio.ts                (runs active engine)
 *   npx tsx scripts/benchmark-audio.ts --engine=legacy
 *   npx tsx scripts/benchmark-audio.ts --engine=core
 */

import * as legacyEngine from '../src/services/audio/analysisEngine';

// Seeded PRNG (mulberry32) for 100% deterministic reproducibility
function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface SynthBuffer {
  sampleRate: number;
  channels: Float32Array[];
  length: number;
  numberOfChannels: number;
  duration: number;
  getChannelData: (ch: number) => Float32Array;
}

function makeBuffer(channels: Float32Array[], sampleRate: number): SynthBuffer {
  const len = channels[0].length;
  return {
    sampleRate,
    channels,
    length: len,
    numberOfChannels: channels.length,
    duration: len / sampleRate,
    getChannelData: (ch: number) => channels[Math.min(ch, channels.length - 1)],
  };
}

function midiToHz(midi: number, a4Hz = 440): number {
  return a4Hz * Math.pow(2, (midi - 69) / 12);
}

function addStereo(
  L: Float32Array,
  R: Float32Array,
  idx: number,
  sample: number,
  pan = 0, // -1..+1
  invertR = false
) {
  if (idx < 0 || idx >= L.length) return;
  const gL = Math.cos(((pan + 1) * Math.PI) / 4);
  const gR = Math.sin(((pan + 1) * Math.PI) / 4);
  L[idx] += sample * gL;
  R[idx] += sample * (invertR ? -gR : gR);
}

function normalizeStereo(L: Float32Array, R: Float32Array, targetPeak = 0.85) {
  let max = 0;
  for (let i = 0; i < L.length; i++) {
    const a = Math.abs(L[i]);
    const b = Math.abs(R[i]);
    if (a > max) max = a;
    if (b > max) max = b;
  }
  if (max > 1e-6) {
    const g = targetPeak / max;
    for (let i = 0; i < L.length; i++) {
      L[i] *= g;
      R[i] *= g;
    }
  }
}

function addPinkWhiteNoise(
  L: Float32Array,
  R: Float32Array,
  snrDb: number,
  rng: () => number
) {
  let pow = 0;
  for (let i = 0; i < L.length; i++) {
    pow += 0.5 * (L[i] * L[i] + R[i] * R[i]);
  }
  const sigRms = Math.sqrt(pow / Math.max(1, L.length));
  const noiseRms = sigRms / Math.pow(10, snrDb / 20);
  // Paul Kellet pink filter state
  let b0 = 0, b1 = 0, b2 = 0;
  const tmp = new Float32Array(L.length);
  let nPow = 0;
  for (let i = 0; i < L.length; i++) {
    const white = rng() * 2 - 1;
    b0 = 0.997 * b0 + white * 0.029;
    b1 = 0.985 * b1 + white * 0.032;
    b2 = 0.950 * b2 + white * 0.048;
    const pink = b0 + b1 + b2 + white * 0.05;
    const mix = 0.65 * pink + 0.35 * white;
    tmp[i] = mix;
    nPow += mix * mix;
  }
  const scale = noiseRms / Math.sqrt(nPow / Math.max(1, L.length));
  for (let i = 0; i < L.length; i++) {
    const nL = tmp[i] * scale;
    const nR = (rng() * 2 - 1) * noiseRms * 0.5 + tmp[i] * scale * 0.6;
    L[i] += nL;
    R[i] += nR;
  }
}

// --- Instrument Synthesizers ---

function renderPianoNote(
  L: Float32Array,
  R: Float32Array,
  sr: number,
  startSec: number,
  durSec: number,
  midi: number,
  vel = 0.6,
  a4Hz = 440,
  pan = 0,
  invertR = false
) {
  const f0 = midiToHz(midi, a4Hz);
  const start = Math.floor(startSec * sr);
  const len = Math.floor((durSec + 0.45) * sr);
  const B = 0.00032; // slight real piano inharmonicity
  const numHarm = Math.min(7, Math.floor((sr * 0.44) / f0));
  const phases = [0, 0.7, 1.3, 2.1, 0.4, 1.8, 2.7];

  for (let i = 0; i < len; i++) {
    const idx = start + i;
    if (idx >= L.length) break;
    const t = i / sr;
    const attack = t < 0.004 ? t / 0.004 : 1;
    const release = t > durSec ? Math.exp(-(t - durSec) / 0.09) : 1;
    let s = 0;
    for (let h = 1; h <= numHarm; h++) {
      const fh = f0 * h * Math.sqrt(1 + B * h * h);
      const decayRate = (1.35 + h * 0.85) * (0.65 + (midi - 36) / 60);
      const amp = Math.pow(h, -1.05) * Math.exp(-t * decayRate);
      s += amp * Math.sin(2 * Math.PI * fh * t + phases[h - 1]);
    }
    // subtle hammer click
    if (t < 0.008) {
      s += 0.08 * Math.exp(-t / 0.002) * Math.sin(2 * Math.PI * 1900 * t);
    }
    addStereo(L, R, idx, s * attack * release * vel * 0.28, pan, invertR);
  }
}

function renderPadNote(
  L: Float32Array,
  R: Float32Array,
  sr: number,
  startSec: number,
  durSec: number,
  midi: number,
  vel = 0.5,
  a4Hz = 440,
  pan = 0,
  invertR = false
) {
  const f0 = midiToHz(midi, a4Hz);
  const start = Math.floor(startSec * sr);
  const len = Math.floor((durSec + 0.25) * sr);
  const numHarm = Math.min(6, Math.floor((sr * 0.4) / f0));
  for (let i = 0; i < len; i++) {
    const idx = start + i;
    if (idx >= L.length) break;
    const t = i / sr;
    const env =
      (t < 0.08 ? t / 0.08 : 1) *
      (t > durSec ? Math.max(0, 1 - (t - durSec) / 0.25) : 1);
    let s = 0;
    for (let h = 1; h <= numHarm; h++) {
      // gentle chorus detune on upper harmonics
      const det = h === 1 ? 1 : 1 + 0.0012 * Math.sin(2 * Math.PI * 0.45 * t + h);
      s += (1 / Math.pow(h, 1.35)) * Math.sin(2 * Math.PI * f0 * h * det * t);
    }
    addStereo(L, R, idx, s * env * vel * 0.22, pan, invertR);
  }
}

function renderVocalNote(
  L: Float32Array,
  R: Float32Array,
  sr: number,
  startSec: number,
  durSec: number,
  midi: number,
  vel = 0.7,
  a4Hz = 440,
  pan = 0
) {
  const f0 = midiToHz(midi, a4Hz);
  const start = Math.floor(startSec * sr);
  const len = Math.floor((durSec + 0.06) * sr);
  const maxH = Math.min(10, Math.floor((sr * 0.4) / f0));
  let phase = 0;
  for (let i = 0; i < len; i++) {
    const idx = start + i;
    if (idx >= L.length) break;
    const t = i / sr;
    // 5.5 Hz vibrato ±22 cents after brief onset
    const vibDepth = t < 0.08 ? (t / 0.08) * 0.012 : 0.0125;
    const instF = f0 * Math.pow(2, (vibDepth * Math.sin(2 * Math.PI * 5.5 * t)) / 1);
    phase += (2 * Math.PI * instF) / sr;
    const env =
      (t < 0.04 ? t / 0.04 : 1) *
      (t > durSec ? Math.max(0, 1 - (t - durSec) / 0.06) : 1);
    let s = 0;
    for (let h = 1; h <= maxH; h++) {
      const fh = instF * h;
      // Vowel "ah" formant emphasis around 750 Hz and 1200 Hz
      const f1 = Math.exp(-Math.pow((fh - 750) / 320, 2));
      const f2 = 0.65 * Math.exp(-Math.pow((fh - 1250) / 420, 2));
      const base = 1 / Math.pow(h, 0.85);
      const amp = base * (0.28 + 0.9 * f1 + 0.7 * f2);
      s += amp * Math.sin(phase * h);
    }
    addStereo(L, R, idx, s * env * vel * 0.16, pan);
  }
}

function renderBassNote(
  L: Float32Array,
  R: Float32Array,
  sr: number,
  startSec: number,
  durSec: number,
  midi: number,
  vel = 0.75,
  a4Hz = 440
) {
  const f0 = midiToHz(midi, a4Hz);
  const start = Math.floor(startSec * sr);
  const len = Math.floor((durSec + 0.05) * sr);
  for (let i = 0; i < len; i++) {
    const idx = start + i;
    if (idx >= L.length) break;
    const t = i / sr;
    const env =
      (t < 0.008 ? t / 0.008 : 1) *
      Math.exp(-t * 2.4) *
      (t > durSec ? Math.max(0, 1 - (t - durSec) / 0.05) : 1);
    const s =
      0.85 * Math.sin(2 * Math.PI * f0 * t) +
      0.42 * Math.sin(2 * Math.PI * 2 * f0 * t + 0.3) * Math.exp(-t * 3.5) +
      0.16 * Math.sin(2 * Math.PI * 3 * f0 * t + 0.9) * Math.exp(-t * 6.0);
    addStereo(L, R, idx, s * env * vel * 0.36, 0);
  }
}

function renderKick(L: Float32Array, R: Float32Array, sr: number, startSec: number, vel = 0.9) {
  const start = Math.floor(startSec * sr);
  const len = Math.floor(0.24 * sr);
  let phase = 0;
  for (let i = 0; i < len; i++) {
    const idx = start + i;
    if (idx >= L.length) break;
    const t = i / sr;
    const freq = 48 + 98 * Math.exp(-t / 0.032);
    phase += (2 * Math.PI * freq) / sr;
    const env = Math.exp(-t / 0.095);
    const click = t < 0.006 ? 0.35 * Math.exp(-t / 0.002) : 0;
    const s = (Math.sin(phase) * env + click) * vel * 0.65;
    addStereo(L, R, idx, s, 0);
  }
}

function renderSnare(
  L: Float32Array,
  R: Float32Array,
  sr: number,
  startSec: number,
  vel = 0.75,
  rng: () => number
) {
  const start = Math.floor(startSec * sr);
  const len = Math.floor(0.18 * sr);
  let prev = 0;
  for (let i = 0; i < len; i++) {
    const idx = start + i;
    if (idx >= L.length) break;
    const t = i / sr;
    const body = Math.sin(2 * Math.PI * 185 * t) * Math.exp(-t / 0.045) * 0.48;
    const raw = rng() * 2 - 1;
    const hp = raw - prev * 0.6;
    prev = raw;
    const noise = hp * Math.exp(-t / 0.075) * 0.6;
    addStereo(L, R, idx, (body + noise) * vel * 0.48, 0.08);
  }
}

function renderHat(
  L: Float32Array,
  R: Float32Array,
  sr: number,
  startSec: number,
  vel = 0.4,
  rng: () => number,
  open = false
) {
  const start = Math.floor(startSec * sr);
  const dur = open ? 0.22 : 0.055;
  const len = Math.floor(dur * sr);
  let p1 = 0, p2 = 0;
  for (let i = 0; i < len; i++) {
    const idx = start + i;
    if (idx >= L.length) break;
    const t = i / sr;
    // Bright metallic high-frequency energy (deliberately spans >11 kHz to test aliasing!)
    const raw = rng() * 2 - 1;
    const hp1 = raw - p1 * 0.85;
    p1 = raw;
    const hp2 = hp1 - p2 * 0.75;
    p2 = hp1;
    const metal =
      0.18 * Math.sin(2 * Math.PI * 11400 * t) +
      0.16 * Math.sin(2 * Math.PI * 13800 * t) +
      0.12 * Math.sin(2 * Math.PI * 7600 * t);
    const env = Math.exp(-t / (open ? 0.09 : 0.02));
    addStereo(L, R, idx, (hp2 * 0.65 + metal) * env * vel * 0.34, 0.35);
  }
}

function renderChord(
  L: Float32Array,
  R: Float32Array,
  sr: number,
  startSec: number,
  durSec: number,
  midis: number[],
  style: 'piano' | 'arpeggio' | 'pad',
  vel: number,
  a4Hz: number,
  pan = 0,
  invertR = false
) {
  if (style === 'pad') {
    for (const m of midis) renderPadNote(L, R, sr, startSec, durSec, m, vel, a4Hz, pan, invertR);
  } else if (style === 'arpeggio') {
    const step = durSec / Math.max(1, midis.length);
    midis.forEach((m, i) => {
      renderPianoNote(L, R, sr, startSec + i * step, durSec - i * step * 0.5, m, vel, a4Hz, pan, invertR);
    });
  } else {
    midis.forEach((m, i) => {
      renderPianoNote(L, R, sr, startSec + i * 0.012, durSec, m, vel, a4Hz, pan, invertR);
    });
  }
}

// --- Key Benchmark Suite ---

interface KeyCase {
  id: string;
  category: string;
  rootPc: number; // 0..11
  mode: 'major' | 'minor';
  buffer: SynthBuffer;
}

const MAJOR_PROGS: number[][][] = [
  // I - V - vi - IV (triads in semitones from tonic)
  [[0, 4, 7], [7, 11, 14], [9, 12, 16], [5, 9, 12]],
  // I - IV - V - I
  [[0, 4, 7], [5, 9, 12], [7, 11, 14], [0, 4, 7]],
  // ii7 - V7 - Imaj7 - vi7 (jazz!)
  [[2, 5, 9, 12], [7, 11, 14, 17], [0, 4, 7, 11], [9, 12, 16, 19]],
  // I - vi - IV - V
  [[0, 4, 7], [9, 12, 16], [5, 9, 12], [7, 11, 14]],
];

const MINOR_PROGS: number[][][] = [
  // i - VI - III - VII (pop natural minor!)
  [[0, 3, 7], [8, 12, 15], [3, 7, 10], [10, 14, 17]],
  // i - iv - V - i (classical harmonic minor!)
  [[0, 3, 7], [5, 8, 12], [7, 11, 14], [0, 3, 7]],
  // i - iv - VII - III - VI - ii° - V - i
  [[0, 3, 7], [5, 8, 12], [10, 14, 17], [3, 7, 10], [8, 12, 15], [2, 5, 8], [7, 11, 14], [0, 3, 7]],
  // i - VII - VI - V (Andalusian cadence)
  [[0, 3, 7], [10, 14, 17], [8, 12, 15], [7, 11, 14]],
];

const MAJOR_MELODY_OFFSETS = [0, 2, 4, 5, 7, 9, 11, 12, 11, 9, 7, 4, 5, 2, 4, 0];
const MINOR_MELODY_OFFSETS = [0, 2, 3, 5, 7, 8, 10, 7, 5, 3, 2, 3, 5, 7, 11, 12];

function buildKeyCases(): KeyCase[] {
  const cases: KeyCase[] = [];
  const rng = createRng(20270101);

  const synthKeyTrack = (opts: {
    id: string;
    category: string;
    rootPc: number;
    mode: 'major' | 'minor';
    progIdx: number;
    sr?: number;
    bpm?: number;
    bars?: number;
    style: 'piano' | 'arpeggio' | 'pad' | 'fullband' | 'vocal';
    a4Hz?: number;
    snrDb?: number;
    hardPan?: boolean;
    invertR?: boolean;
    introNoiseSec?: number;
    invertChordIdx?: number;
  }): KeyCase => {
    const sr = opts.sr ?? 44100;
    const bpm = opts.bpm ?? 112;
    const a4Hz = opts.a4Hz ?? 440;
    const beatSec = 60 / bpm;
    const barSec = beatSec * 4;
    const introSec = opts.introNoiseSec ?? 0;
    const progs = opts.mode === 'major' ? MAJOR_PROGS : MINOR_PROGS;
    const prog = progs[opts.progIdx % progs.length];
    const bars = opts.bars ?? Math.max(8, prog.length * 2);
    const totalSec = introSec + bars * barSec + 0.4;
    const len = Math.floor(totalSec * sr);
    const L = new Float32Array(len);
    const R = new Float32Array(len);

    // Optional off-key/drum distraction intro
    if (introSec > 0) {
      const offPc = (opts.rootPc + 6) % 12; // tritone away!
      for (let t = 0; t < introSec; t += beatSec) {
        renderKick(L, R, sr, t, 0.85);
        renderHat(L, R, sr, t + beatSec * 0.5, 0.55, rng);
        renderPadNote(L, R, sr, t, beatSec, 48 + offPc, 0.25, a4Hz);
      }
    }

    const baseMidi = 60 + (opts.rootPc <= 5 ? opts.rootPc : opts.rootPc - 12);
    const bassBase = 36 + opts.rootPc;

    for (let bar = 0; bar < bars; bar++) {
      const barT = introSec + bar * barSec;
      const chordRel = prog[bar % prog.length];
      let chordMidis = chordRel.map((off) => baseMidi + off);
      if (opts.invertChordIdx && bar % 2 === 1) {
        // First inversion voicing
        chordMidis = [...chordMidis.slice(1), chordMidis[0] + 12];
      }

      if (opts.style === 'vocal') {
        const mel = opts.mode === 'major' ? MAJOR_MELODY_OFFSETS : MINOR_MELODY_OFFSETS;
        for (let b = 0; b < 4; b++) {
          const noteOff = mel[(bar * 4 + b) % mel.length];
          renderVocalNote(L, R, sr, barT + b * beatSec, beatSec * 0.92, baseMidi + noteOff, 0.8, a4Hz, 0);
        }
      } else if (opts.style === 'fullband') {
        renderChord(L, R, sr, barT, barSec * 0.48, chordMidis, 'piano', 0.45, a4Hz, -0.35);
        renderChord(L, R, sr, barT + barSec * 0.5, barSec * 0.46, chordMidis, 'piano', 0.42, a4Hz, 0.35);
        // Bass plays root + fifth
        renderBassNote(L, R, sr, barT, beatSec * 1.9, bassBase + chordRel[0], 0.85, a4Hz);
        renderBassNote(L, R, sr, barT + beatSec * 2, beatSec * 1.9, bassBase + chordRel[0] + 7, 0.65, a4Hz);
        // Melody vocal line
        const mel = opts.mode === 'major' ? MAJOR_MELODY_OFFSETS : MINOR_MELODY_OFFSETS;
        for (let b = 0; b < 4; b++) {
          if (b % 2 === 0 || rng() > 0.35) {
            renderVocalNote(L, R, sr, barT + b * beatSec, beatSec * 0.85, baseMidi + 12 + mel[(bar * 4 + b) % mel.length] - 12, 0.55, a4Hz, 0.1);
          }
        }
        // Heavy drums (kick, snare, bright hi-hats)
        for (let b = 0; b < 4; b++) {
          if (b === 0 || b === 2) renderKick(L, R, sr, barT + b * beatSec, 0.92);
          if (b === 1 || b === 3) renderSnare(L, R, sr, barT + b * beatSec, 0.78, rng);
          renderHat(L, R, sr, barT + b * beatSec, 0.5, rng);
          renderHat(L, R, sr, barT + (b + 0.5) * beatSec, 0.42, rng);
        }
      } else {
        const pan = opts.hardPan ? (bar % 2 === 0 ? -0.92 : 0.92) : 0;
        renderChord(
          L,
          R,
          sr,
          barT,
          barSec * 0.95,
          chordMidis,
          opts.style,
          0.6,
          a4Hz,
          pan,
          Boolean(opts.invertR)
        );
        // Add bass root in clean piano/pad
        renderBassNote(L, R, sr, barT, barSec * 0.85, bassBase + chordRel[0], 0.65, a4Hz);
      }
    }

    if (opts.snrDb !== undefined) {
      addPinkWhiteNoise(L, R, opts.snrDb, rng);
    }
    normalizeStereo(L, R);
    return {
      id: opts.id,
      category: opts.category,
      rootPc: opts.rootPc,
      mode: opts.mode,
      buffer: makeBuffer([L, R], sr),
    };
  };

  // 1) All 12 Major keys (varied styles, inversions, progressions)
  for (let pc = 0; pc < 12; pc++) {
    const styles: ('piano' | 'arpeggio' | 'pad' | 'fullband')[] = ['piano', 'arpeggio', 'fullband', 'pad'];
    cases.push(
      synthKeyTrack({
        id: `maj_${pc}`,
        category: 'major_all12',
        rootPc: pc,
        mode: 'major',
        progIdx: pc % 4,
        style: styles[pc % 4],
        invertChordIdx: pc % 2,
      })
    );
  }

  // 2) All 12 Minor keys (mix of natural minor pop, harmonic minor, Andalusian, cycle)
  for (let pc = 0; pc < 12; pc++) {
    const styles: ('piano' | 'arpeggio' | 'fullband' | 'pad')[] = ['piano', 'fullband', 'arpeggio', 'pad'];
    cases.push(
      synthKeyTrack({
        id: `min_${pc}`,
        category: 'minor_all12',
        rootPc: pc,
        mode: 'minor',
        progIdx: pc % 4,
        style: styles[pc % 4],
        invertChordIdx: (pc + 1) % 2,
      })
    );
  }

  // 3) Solo Vocal with vibrato & formants (no bass or chords)
  const vocalKeys: [number, 'major' | 'minor'][] = [[0, 'major'], [7, 'major'], [9, 'minor'], [2, 'minor'], [5, 'major'], [4, 'minor']];
  for (const [pc, mode] of vocalKeys) {
    cases.push(synthKeyTrack({ id: `vocal_${pc}_${mode}`, category: 'vocal_vibrato', rootPc: pc, mode, progIdx: 0, style: 'vocal', bars: 6 }));
  }

  // 4) Heavy Full-band 48kHz (tests anti-aliasing + HPSS percussion rejection)
  const fbKeys: [number, 'major' | 'minor', number][] = [[2, 'major', 0], [10, 'major', 2], [6, 'minor', 0], [11, 'minor', 1], [3, 'major', 3], [8, 'minor', 2]];
  for (const [pc, mode, prog] of fbKeys) {
    cases.push(synthKeyTrack({ id: `fb48_${pc}_${mode}`, category: 'fullband_48k', rootPc: pc, mode, progIdx: prog, style: 'fullband', sr: 48000, bars: 8 }));
  }

  // 5) Detuned recordings (A4 = 432, 446, 448 Hz)
  const detunes: [number, 'major' | 'minor', number][] = [[0, 'major', 432], [9, 'minor', 432], [5, 'major', 446], [4, 'minor', 448], [7, 'major', 446]];
  for (const [pc, mode, hz] of detunes) {
    cases.push(synthKeyTrack({ id: `det_${pc}_${mode}_${hz}`, category: 'detuned', rootPc: pc, mode, progIdx: 1, style: 'piano', a4Hz: hz }));
  }

  // 6) Noisy recordings (SNR 10 dB pink+white noise)
  const noisy: [number, 'major' | 'minor', number][] = [[4, 'major', 0], [1, 'minor', 0], [9, 'major', 2], [7, 'minor', 1], [11, 'major', 3]];
  for (const [pc, mode, prog] of noisy) {
    cases.push(synthKeyTrack({ id: `noisy_${pc}_${mode}`, category: 'noisy_10dB', rootPc: pc, mode, progIdx: prog, style: 'fullband', snrDb: 10 }));
  }

  // 7) Short clips (~6.5s)
  const shorts: [number, 'major' | 'minor'][] = [[0, 'major'], [9, 'minor'], [5, 'major'], [2, 'minor']];
  for (const [pc, mode] of shorts) {
    cases.push(synthKeyTrack({ id: `short_${pc}_${mode}`, category: 'short_clip', rootPc: pc, mode, progIdx: 1, style: 'piano', bpm: 148, bars: 4 }));
  }

  // 8) Off-key / drum intro distraction (4s tritone pad + drums before true 20s song)
  const intros: [number, 'major' | 'minor'][] = [[7, 'major'], [4, 'minor'], [10, 'major'], [0, 'minor']];
  for (const [pc, mode] of intros) {
    cases.push(synthKeyTrack({ id: `intro_${pc}_${mode}`, category: 'distraction_intro', rootPc: pc, mode, progIdx: 0, style: 'fullband', introNoiseSec: 4, bars: 8 }));
  }

  // 9) Stereo edge cases (hard-panned & anti-phase inverted chorus)
  cases.push(synthKeyTrack({ id: 'stereo_hardpan_Gmaj', category: 'stereo_edge', rootPc: 7, mode: 'major', progIdx: 0, style: 'piano', hardPan: true }));
  cases.push(synthKeyTrack({ id: 'stereo_invert_Emin', category: 'stereo_edge', rootPc: 4, mode: 'minor', progIdx: 1, style: 'pad', invertR: true }));
  cases.push(synthKeyTrack({ id: 'stereo_invert_Dmaj', category: 'stereo_edge', rootPc: 2, mode: 'major', progIdx: 2, style: 'arpeggio', invertR: true }));

  // 10) Pop natural minor focus (often misclassified as relative major!)
  for (const pc of [0, 3, 5, 8, 10]) {
    cases.push(synthKeyTrack({ id: `popmin_${pc}`, category: 'pop_natural_minor', rootPc: pc, mode: 'minor', progIdx: 0, style: 'fullband', bars: 8 }));
  }

  return cases;
}

// --- BPM Benchmark Suite ---

interface BpmCase {
  id: string;
  category: string;
  bpm: number;
  bpmSecond?: number; // for tempo-change cases
  changeAtSec?: number;
  buffer: SynthBuffer;
}

function buildBpmCases(): BpmCase[] {
  const cases: BpmCase[] = [];
  const rng = createRng(991177);

  const synthBpmTrack = (opts: {
    id: string;
    category: string;
    bpm: number;
    style: 'four_floor' | 'rock' | 'hiphop' | 'funk' | 'jazz_swing' | 'piano_only' | 'acoustic_strum' | 'rubato_piano';
    durSec?: number;
    sr?: number;
    snrDb?: number;
    bpmSecond?: number;
    changeRatio?: number;
    driftEndBpm?: number;
  }): BpmCase => {
    const sr = opts.sr ?? 44100;
    const durSec = opts.durSec ?? 16;
    const len = Math.floor((durSec + 0.5) * sr);
    const L = new Float32Array(len);
    const R = new Float32Array(len);
    const changeAtSec = opts.bpmSecond !== undefined ? durSec * (opts.changeRatio ?? 0.5) : undefined;

    let t = 0.08;
    let beatIdx = 0;
    const chords = [[48, 55, 60, 64], [45, 52, 57, 60], [41, 48, 53, 57], [43, 50, 55, 59]];

    while (t < durSec - 0.15) {
      let curBpm = opts.bpm;
      if (opts.bpmSecond !== undefined && changeAtSec !== undefined && t >= changeAtSec) {
        curBpm = opts.bpmSecond;
      } else if (opts.driftEndBpm !== undefined) {
        const frac = t / durSec;
        curBpm = opts.bpm + (opts.driftEndBpm - opts.bpm) * frac;
      }
      const beatSec = 60 / curBpm;
      const jitter = opts.style === 'rubato_piano' ? (rng() * 2 - 1) * 0.024 : 0;
      const bt = Math.max(0.01, t + jitter);
      const bInBar = beatIdx % 4;
      const chord = chords[Math.floor(beatIdx / 4) % chords.length];

      if (opts.style === 'four_floor') {
        renderKick(L, R, sr, bt, 0.95);
        if (bInBar === 1 || bInBar === 3) renderSnare(L, R, sr, bt, 0.72, rng);
        renderHat(L, R, sr, bt + beatSec * 0.5, 0.55, rng, bInBar === 3);
        if (bInBar === 0) renderChord(L, R, sr, bt, beatSec * 3.8, chord.map((n) => n + 12), 'pad', 0.35, 440);
      } else if (opts.style === 'rock') {
        if (bInBar === 0 || bInBar === 2) renderKick(L, R, sr, bt, 0.9);
        if (bInBar === 1 || bInBar === 3) renderSnare(L, R, sr, bt, 0.85, rng);
        renderHat(L, R, sr, bt, 0.45, rng);
        renderHat(L, R, sr, bt + beatSec * 0.5, 0.38, rng);
        if (bInBar === 0 || bInBar === 2) renderBassNote(L, R, sr, bt, beatSec * 1.4, chord[0] - 12, 0.6, 440);
      } else if (opts.style === 'hiphop') {
        if (bInBar === 0) renderKick(L, R, sr, bt, 0.95);
        if (bInBar === 2) renderKick(L, R, sr, bt + beatSec * 0.5, 0.82);
        if (bInBar === 1 || bInBar === 3) renderSnare(L, R, sr, bt, 0.85, rng);
        renderHat(L, R, sr, bt, 0.38, rng);
        renderHat(L, R, sr, bt + beatSec * 0.5, 0.35, rng);
        renderBassNote(L, R, sr, bt, beatSec * 0.8, chord[0] - 12, 0.55, 440);
      } else if (opts.style === 'funk') {
        if (bInBar === 0) renderKick(L, R, sr, bt, 0.92);
        if (bInBar === 1) renderKick(L, R, sr, bt + beatSec * 0.75, 0.75);
        if (bInBar === 1 || bInBar === 3) renderSnare(L, R, sr, bt, 0.85, rng);
        if (bInBar === 2) renderSnare(L, R, sr, bt + beatSec * 0.75, 0.32, rng);
        for (let s = 0; s < 4; s++) {
          renderHat(L, R, sr, bt + beatSec * s * 0.25, s === 0 ? 0.5 : 0.28, rng);
        }
      } else if (opts.style === 'jazz_swing') {
        // Classic ride swing triplet (2/3 beat) + walking bass
        renderHat(L, R, sr, bt, 0.45, rng, false);
        if (bInBar === 1 || bInBar === 3) renderHat(L, R, sr, bt + beatSec * (2 / 3), 0.38, rng, false);
        renderBassNote(L, R, sr, bt, beatSec * 0.9, chord[0] - 12 + bInBar * 2, 0.78, 440);
        if (bInBar === 0) renderChord(L, R, sr, bt + beatSec * (2 / 3), beatSec * 1.1, chord.map((n) => n + 12), 'piano', 0.42, 440);
      } else if (opts.style === 'piano_only' || opts.style === 'rubato_piano') {
        // ZERO drums! Pure piano chords/arpeggios
        const vel = bInBar === 0 ? 0.85 : bInBar === 2 ? 0.65 : 0.5;
        renderChord(L, R, sr, bt, beatSec * 0.85, chord.map((n) => n + 12), 'piano', vel, 440);
        renderBassNote(L, R, sr, bt, beatSec * 0.9, chord[0] - 12, vel * 0.65, 440);
      } else if (opts.style === 'acoustic_strum') {
        // Light percussive chord strum + gentle eighth-note muted strum
        renderChord(L, R, sr, bt, beatSec * 0.7, chord.map((n) => n + 12), 'arpeggio', bInBar === 0 ? 0.78 : 0.55, 440);
        if (bInBar === 1 || bInBar === 3) {
          renderChord(L, R, sr, bt + beatSec * 0.5, beatSec * 0.3, chord.map((n) => n + 12), 'piano', 0.38, 440);
        }
      }

      t += beatSec;
      beatIdx++;
    }

    if (opts.snrDb !== undefined) addPinkWhiteNoise(L, R, opts.snrDb, rng);
    normalizeStereo(L, R);
    return {
      id: opts.id,
      category: opts.category,
      bpm: opts.bpm,
      bpmSecond: opts.bpmSecond,
      changeAtSec,
      buffer: makeBuffer([L, R], sr),
    };
  };

  // Slow ballads (56–78 BPM)
  for (const bpm of [56, 62, 68, 74, 78]) {
    cases.push(synthBpmTrack({ id: `slow_${bpm}`, category: 'slow_ballad', bpm, style: bpm % 2 === 0 ? 'rock' : 'piano_only', durSec: 20 }));
  }
  // Mid-tempo four-on-the-floor & rock (88–138 BPM)
  for (const bpm of [88, 96, 104, 112, 120, 126, 132, 138]) {
    cases.push(synthBpmTrack({ id: `mid_${bpm}`, category: 'standard_drums', bpm, style: bpm >= 120 ? 'four_floor' : 'rock' }));
  }
  // Fast tempos (148–188 BPM)
  for (const bpm of [148, 158, 166, 174, 182, 188]) {
    cases.push(synthBpmTrack({ id: `fast_${bpm}`, category: 'fast_tempo', bpm, style: bpm >= 170 ? 'rock' : 'four_floor' }));
  }
  // Hip-hop & Funk syncopation
  for (const bpm of [82, 92, 100, 110]) {
    cases.push(synthBpmTrack({ id: `hh_${bpm}`, category: 'hiphop_funk', bpm, style: bpm % 20 === 0 ? 'funk' : 'hiphop' }));
  }
  // Jazz swing (drum-light ride + walking bass)
  for (const bpm of [98, 124, 146, 164]) {
    cases.push(synthBpmTrack({ id: `jazz_${bpm}`, category: 'jazz_swing', bpm, style: 'jazz_swing' }));
  }
  // Drum-free live piano & rubato
  for (const bpm of [66, 84, 102, 122, 140]) {
    cases.push(synthBpmTrack({ id: `piano_${bpm}`, category: 'drum_free_piano', bpm, style: 'piano_only' }));
  }
  for (const bpm of [76, 98, 118]) {
    cases.push(synthBpmTrack({ id: `rubato_${bpm}`, category: 'rubato_human', bpm, style: 'rubato_piano', durSec: 20 }));
  }
  // Acoustic strumming
  for (const bpm of [86, 108, 130]) {
    cases.push(synthBpmTrack({ id: `strum_${bpm}`, category: 'acoustic_light', bpm, style: 'acoustic_strum' }));
  }
  // 48 kHz + bright hats + noisy mixes
  for (const bpm of [94, 122, 152]) {
    cases.push(synthBpmTrack({ id: `noisy48_${bpm}`, category: 'noisy_48k', bpm, style: 'rock', sr: 48000, snrDb: 10 }));
  }
  // Short clips (7.5s)
  for (const bpm of [90, 120, 150]) {
    cases.push(synthBpmTrack({ id: `short_${bpm}`, category: 'short_clip', bpm, style: 'four_floor', durSec: 7.5 }));
  }
  // Tempo changes & slow drift!
  cases.push(synthBpmTrack({ id: 'change_92_128', category: 'tempo_change', bpm: 92, bpmSecond: 128, style: 'rock', durSec: 28 }));
  cases.push(synthBpmTrack({ id: 'change_124_86', category: 'tempo_change', bpm: 124, bpmSecond: 86, style: 'four_floor', durSec: 28 }));
  cases.push(synthBpmTrack({ id: 'change_100_140', category: 'tempo_change', bpm: 100, bpmSecond: 140, style: 'rock', durSec: 28 }));
  cases.push(synthBpmTrack({ id: 'drift_100_110', category: 'tempo_drift', bpm: 100, driftEndBpm: 110, style: 'rock', durSec: 26 }));

  return cases;
}

// --- Time Signature Benchmark Suite ---

interface TimeSigCase {
  id: string;
  category: string;
  expectedMeter: string; // e.g. '3/4', '6/8', 'ambiguous'
  beatGrouping: 'duple' | 'triple' | 'irregular' | 'none';
  buffer: SynthBuffer;
}

function buildTimeSigCases(): TimeSigCase[] {
  const cases: TimeSigCase[] = [];
  const rng = createRng(553311);

  const synthMeter = (opts: {
    id: string;
    category: string;
    meter: string;
    group: 'duple' | 'triple' | 'irregular' | 'none';
    bpm: number; // main pulse or quarter-note BPM
    style: 'drums' | 'piano_harmonic' | 'fullband' | 'flat_ambiguous';
    grouping?: number[];
    bars?: number;
    sr?: number;
    snrDb?: number;
  }): TimeSigCase => {
    const sr = opts.sr ?? 44100;
    const bars = opts.bars ?? 12;
    const barChords = [
      [48, 55, 60, 64],
      [45, 52, 57, 60],
      [41, 48, 53, 57],
      [43, 50, 55, 59],
    ];

    const isCompound = opts.meter === '6/8' || opts.meter === '9/8' || opts.meter === '12/8';
    const isSevenEight = opts.meter === '7/8';
    const beatSec = 60 / opts.bpm;
    const eighthSec = isCompound ? beatSec / 3 : isSevenEight ? beatSec / 2 : beatSec / 2;

    let stepsPerBar = 4;
    if (opts.meter === '2/4') stepsPerBar = 2;
    else if (opts.meter === '3/4') stepsPerBar = 3;
    else if (opts.meter === '4/4') stepsPerBar = 4;
    else if (opts.meter === '5/4') stepsPerBar = 5;
    else if (opts.meter === '6/8') stepsPerBar = 6;
    else if (opts.meter === '9/8') stepsPerBar = 9;
    else if (opts.meter === '12/8') stepsPerBar = 12;
    else if (opts.meter === '7/8') stepsPerBar = 7;

    const unitSec = isCompound || isSevenEight ? eighthSec : beatSec;
    const barSec = stepsPerBar * unitSec;
    const totalSec = bars * barSec + 0.5;
    const len = Math.floor(totalSec * sr);
    const L = new Float32Array(len);
    const R = new Float32Array(len);

    for (let bar = 0; bar < bars; bar++) {
      const barT = 0.08 + bar * barSec;
      const chord = barChords[bar % barChords.length];

      if (opts.style === 'flat_ambiguous') {
        for (let s = 0; s < stepsPerBar; s++) {
          renderKick(L, R, sr, barT + s * unitSec, 0.72);
        }
        continue;
      }

      if (opts.style === 'piano_harmonic') {
        // Pure piano, NO drums! Chord changes mark beat 1 (bar boundary!)
        for (let s = 0; s < stepsPerBar; s++) {
          const st = barT + s * unitSec;
          if (isCompound) {
            const isMainBeat = s % 3 === 0;
            const vel = s === 0 ? 0.92 : isMainBeat ? 0.68 : 0.34;
            if (s === 0) renderBassNote(L, R, sr, st, unitSec * 2.8, chord[0] - 12, 0.85, 440);
            renderPianoNote(L, R, sr, st, unitSec * 0.9, chord[s % chord.length] + 12, vel, 440);
          } else {
            const vel = s === 0 ? 0.92 : s === 2 && opts.meter === '4/4' ? 0.66 : 0.42;
            if (s === 0) renderBassNote(L, R, sr, st, barSec * 0.9, chord[0] - 12, 0.85, 440);
            renderChord(L, R, sr, st, unitSec * 0.82, chord.map((n) => n + 12), 'piano', vel, 440);
          }
        }
        continue;
      }

      // Drums / Fullband
      if (opts.style === 'fullband') {
        renderBassNote(L, R, sr, barT, barSec * 0.88, chord[0] - 12, 0.8, 440);
        renderChord(L, R, sr, barT, barSec * 0.9, chord.map((n) => n + 12), 'pad', 0.36, 440);
      }

      if (opts.meter === '2/4') {
        renderKick(L, R, sr, barT, 0.95);
        renderSnare(L, R, sr, barT + unitSec, 0.78, rng);
        renderHat(L, R, sr, barT + unitSec * 0.5, 0.35, rng);
        renderHat(L, R, sr, barT + unitSec * 1.5, 0.32, rng);
      } else if (opts.meter === '3/4') {
        renderKick(L, R, sr, barT, 0.95);
        renderSnare(L, R, sr, barT + unitSec, 0.52, rng);
        renderSnare(L, R, sr, barT + unitSec * 2, 0.52, rng);
        for (let b = 0; b < 3; b++) {
          renderHat(L, R, sr, barT + (b + 0.5) * unitSec, 0.32, rng);
        }
      } else if (opts.meter === '4/4') {
        renderKick(L, R, sr, barT, 0.95);
        renderSnare(L, R, sr, barT + unitSec, 0.82, rng);
        renderKick(L, R, sr, barT + unitSec * 2, 0.72);
        renderSnare(L, R, sr, barT + unitSec * 3, 0.82, rng);
        for (let b = 0; b < 4; b++) {
          renderHat(L, R, sr, barT + (b + 0.5) * unitSec, 0.35, rng);
        }
      } else if (opts.meter === '5/4') {
        const grp = opts.grouping ?? [3, 2];
        const secStart = grp[0];
        renderKick(L, R, sr, barT, 0.95);
        renderKick(L, R, sr, barT + secStart * unitSec, 0.72);
        for (let b = 0; b < 5; b++) {
          if (b !== 0 && b !== secStart) renderSnare(L, R, sr, barT + b * unitSec, 0.56, rng);
          renderHat(L, R, sr, barT + (b + 0.5) * unitSec, 0.32, rng);
        }
      } else if (isCompound) {
        const nMain = stepsPerBar / 3;
        for (let m = 0; m < nMain; m++) {
          const mt = barT + m * 3 * unitSec;
          if (m === 0) renderKick(L, R, sr, mt, 0.96);
          else if (opts.meter === '12/8' && (m === 1 || m === 3)) renderSnare(L, R, sr, mt, 0.78, rng);
          else if (opts.meter === '12/8' && m === 2) renderKick(L, R, sr, mt, 0.7);
          else if (opts.meter === '6/8' && m === 1) renderSnare(L, R, sr, mt, 0.76, rng);
          else renderSnare(L, R, sr, mt, 0.58, rng);
          // Distinct triplet eighths on hi-hat
          renderHat(L, R, sr, mt, 0.44, rng);
          renderHat(L, R, sr, mt + unitSec, 0.28, rng);
          renderHat(L, R, sr, mt + 2 * unitSec, 0.34, rng);
        }
      } else if (opts.meter === '7/8') {
        const grp = opts.grouping ?? [2, 2, 3];
        let pos = 0;
        grp.forEach((g, gi) => {
          const gt = barT + pos * unitSec;
          if (gi === 0) renderKick(L, R, sr, gt, 0.95);
          else if (gi === grp.length - 1) renderSnare(L, R, sr, gt, 0.74, rng);
          else renderKick(L, R, sr, gt, 0.68);
          for (let s = 0; s < g; s++) {
            renderHat(L, R, sr, barT + (pos + s) * unitSec, s === 0 ? 0.46 : 0.24, rng);
          }
          pos += g;
        });
      }
    }

    if (opts.snrDb !== undefined) addPinkWhiteNoise(L, R, opts.snrDb, rng);
    normalizeStereo(L, R);
    return {
      id: opts.id,
      category: opts.category,
      expectedMeter: opts.meter,
      beatGrouping: opts.group,
      buffer: makeBuffer([L, R], sr),
    };
  };

  // Standard drum grooves
  cases.push(synthMeter({ id: '2_4_drums_116', category: 'drums_core', meter: '2/4', group: 'duple', bpm: 116, style: 'drums' }));
  cases.push(synthMeter({ id: '2_4_full_132', category: 'fullband_core', meter: '2/4', group: 'duple', bpm: 132, style: 'fullband' }));
  cases.push(synthMeter({ id: '2_4_piano_104', category: 'piano_harmonic', meter: '2/4', group: 'duple', bpm: 104, style: 'piano_harmonic' }));

  // 3/4 vs 6/8 at overlapping BPMs!
  for (const bpm of [64, 88, 108, 124]) {
    cases.push(synthMeter({ id: `3_4_drums_${bpm}`, category: '3_4_vs_6_8', meter: '3/4', group: 'triple', bpm, style: 'drums' }));
    cases.push(synthMeter({ id: `6_8_drums_${bpm}`, category: '3_4_vs_6_8', meter: '6/8', group: 'duple', bpm, style: 'drums' }));
  }
  cases.push(synthMeter({ id: '3_4_piano_96', category: 'piano_harmonic', meter: '3/4', group: 'triple', bpm: 96, style: 'piano_harmonic', bars: 12 }));
  cases.push(synthMeter({ id: '6_8_piano_72', category: 'piano_harmonic', meter: '6/8', group: 'duple', bpm: 72, style: 'piano_harmonic', bars: 12 }));
  cases.push(synthMeter({ id: '3_4_full_118', category: 'fullband_core', meter: '3/4', group: 'triple', bpm: 118, style: 'fullband', sr: 48000 }));
  cases.push(synthMeter({ id: '6_8_full_82', category: 'fullband_core', meter: '6/8', group: 'duple', bpm: 82, style: 'fullband', sr: 48000 }));

  // 4/4
  cases.push(synthMeter({ id: '4_4_drums_92', category: 'drums_core', meter: '4/4', group: 'duple', bpm: 92, style: 'drums' }));
  cases.push(synthMeter({ id: '4_4_drums_124', category: 'drums_core', meter: '4/4', group: 'duple', bpm: 124, style: 'drums' }));
  cases.push(synthMeter({ id: '4_4_full_108', category: 'fullband_core', meter: '4/4', group: 'duple', bpm: 108, style: 'fullband', sr: 48000 }));
  cases.push(synthMeter({ id: '4_4_piano_100', category: 'piano_harmonic', meter: '4/4', group: 'duple', bpm: 100, style: 'piano_harmonic', bars: 10 }));
  cases.push(synthMeter({ id: '4_4_noisy_116', category: 'noisy_10dB', meter: '4/4', group: 'duple', bpm: 116, style: 'fullband', snrDb: 10 }));

  // 5/4 (both 3+2 and 2+3)
  cases.push(synthMeter({ id: '5_4_32_112', category: 'irregular', meter: '5/4', group: 'irregular', bpm: 112, style: 'drums', grouping: [3, 2], bars: 10 }));
  cases.push(synthMeter({ id: '5_4_23_126', category: 'irregular', meter: '5/4', group: 'irregular', bpm: 126, style: 'drums', grouping: [2, 3], bars: 10 }));
  cases.push(synthMeter({ id: '5_4_piano_104', category: 'piano_harmonic', meter: '5/4', group: 'irregular', bpm: 104, style: 'piano_harmonic', grouping: [3, 2], bars: 10 }));

  // 7/8 (2+2+3, 3+2+2, 2+3+2)
  cases.push(synthMeter({ id: '7_8_223_128', category: 'irregular', meter: '7/8', group: 'irregular', bpm: 128, style: 'drums', grouping: [2, 2, 3], bars: 14 }));
  cases.push(synthMeter({ id: '7_8_322_140', category: 'irregular', meter: '7/8', group: 'irregular', bpm: 140, style: 'drums', grouping: [3, 2, 2], bars: 14 }));
  cases.push(synthMeter({ id: '7_8_232_118', category: 'irregular', meter: '7/8', group: 'irregular', bpm: 118, style: 'fullband', grouping: [2, 3, 2], bars: 14 }));

  // 9/8 & 12/8
  cases.push(synthMeter({ id: '9_8_drums_92', category: 'compound', meter: '9/8', group: 'triple', bpm: 92, style: 'drums', bars: 10 }));
  cases.push(synthMeter({ id: '9_8_piano_76', category: 'piano_harmonic', meter: '9/8', group: 'triple', bpm: 76, style: 'piano_harmonic', bars: 10 }));
  cases.push(synthMeter({ id: '9_8_full_108', category: 'fullband_core', meter: '9/8', group: 'triple', bpm: 108, style: 'fullband', bars: 10 }));
  cases.push(synthMeter({ id: '12_8_drums_74', category: 'compound', meter: '12/8', group: 'duple', bpm: 74, style: 'drums', bars: 8 }));
  cases.push(synthMeter({ id: '12_8_drums_96', category: 'compound', meter: '12/8', group: 'duple', bpm: 96, style: 'drums', bars: 8 }));
  cases.push(synthMeter({ id: '12_8_piano_68', category: 'piano_harmonic', meter: '12/8', group: 'duple', bpm: 68, style: 'piano_harmonic', bars: 8 }));

  // Noisy meters
  cases.push(synthMeter({ id: '3_4_noisy_98', category: 'noisy_10dB', meter: '3/4', group: 'triple', bpm: 98, style: 'fullband', snrDb: 10 }));
  cases.push(synthMeter({ id: '6_8_noisy_80', category: 'noisy_10dB', meter: '6/8', group: 'duple', bpm: 80, style: 'fullband', snrDb: 10 }));

  // Ambiguous flat-accent pulse (verify honesty — low confidence / ambiguous!)
  cases.push(synthMeter({ id: 'flat_ambiguous_100', category: 'ambiguous_pulse', meter: '4/4', group: 'none', bpm: 100, style: 'flat_ambiguous', bars: 10 }));

  return cases;
}

function pct(n: number, d: number): string {
  return d === 0 ? '0.0%' : `${((n / d) * 100).toFixed(1)}%`;
}

function computeECE(pairs: { conf: number; ok: boolean }[]): number {
  if (pairs.length === 0) return 0;
  const bins = Array.from({ length: 5 }, () => ({ n: 0, conf: 0, ok: 0 }));
  for (const p of pairs) {
    const b = Math.min(4, Math.max(0, Math.floor((p.conf / 100) * 5)));
    bins[b].n++;
    bins[b].conf += p.conf / 100;
    bins[b].ok += p.ok ? 1 : 0;
  }
  let ece = 0;
  for (const b of bins) {
    if (b.n === 0) continue;
    ece += (b.n / pairs.length) * Math.abs(b.ok / b.n - b.conf / b.n);
  }
  return ece;
}

function isRelativeKey(
  aPc: number,
  aMode: 'major' | 'minor',
  bPc: number,
  bMode: 'major' | 'minor'
): boolean {
  if (aMode === bMode) return aPc === bPc;
  if (aMode === 'major') return ((aPc + 9) % 12) === bPc;
  return ((aPc + 3) % 12) === bPc;
}

const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
function kn(pc: number, mode: 'major' | 'minor') {
  return `${NAMES[pc]} ${mode === 'major' ? 'Maj' : 'min'}`;
}

async function loadEngine(mode: string) {
  if (mode === 'core') {
    const core = await import('../src/services/audio/dspCore');
    return {
      name: 'NEW dspCore',
      analyzeKey: (buf: SynthBuffer) =>
        Promise.resolve(
          core.analyzeMusicalKeyCore({
            sampleRate: buf.sampleRate,
            channels: buf.channels,
            durationSec: buf.duration,
          })
        ),
      analyzeBpm: (buf: SynthBuffer) =>
        Promise.resolve(
          core.analyzeBpmCore({
            sampleRate: buf.sampleRate,
            channels: buf.channels,
            durationSec: buf.duration,
          })
        ),
      analyzeTimeSig: (buf: SynthBuffer) =>
        Promise.resolve(
          core.analyzeTimeSignatureCore({
            sampleRate: buf.sampleRate,
            channels: buf.channels,
            durationSec: buf.duration,
          })
        ),
    };
  }
  // Minimal shim so legacy analysisEngine's yieldToUi works under Node
  if (typeof (globalThis as { window?: unknown }).window === 'undefined') {
    (globalThis as unknown as { window: { setTimeout: typeof setTimeout } }).window = {
      setTimeout: globalThis.setTimeout.bind(globalThis),
    };
  }
  return {
    name: 'LEGACY analysisEngine',
    analyzeKey: (buf: SynthBuffer) =>
      legacyEngine.analyzeMusicalKey(buf as unknown as AudioBuffer),
    analyzeBpm: (buf: SynthBuffer) =>
      legacyEngine.analyzeBpm(buf as unknown as AudioBuffer),
    analyzeTimeSig: (buf: SynthBuffer) =>
      legacyEngine.analyzeTimeSignature(buf as unknown as AudioBuffer),
  };
}

async function main() {
  const arg = process.argv.find((a) => a.startsWith('--engine='));
  const engineMode = arg ? arg.split('=')[1] : 'legacy';
  const engine = await loadEngine(engineMode);

  console.log(`\n========================================`);
  console.log(` AUDIO MIR BENCHMARK — ${engine.name}`);
  console.log(`========================================`);

  // --- 1. KEY FINDER ---
  const keyCases = buildKeyCases();
  let keyExact = 0, keyRel = 0, keyTop2 = 0;
  const keyCal: { conf: number; ok: boolean }[] = [];
  const keyByCat = new Map<string, { total: number; exact: number; rel: number }>();
  const keyFails: string[] = [];
  const tKey0 = Date.now();

  for (const c of keyCases) {
    const res = await engine.analyzeKey(c.buffer);
    const exact = res.primary.rootPc === c.rootPc && res.primary.mode === c.mode;
    const rel = isRelativeKey(res.primary.rootPc, res.primary.mode, c.rootPc, c.mode);
    const top2 =
      exact ||
      res.alternatives.slice(0, 1).some((a) => a.rootPc === c.rootPc && a.mode === c.mode);
    if (exact) keyExact++;
    if (rel) keyRel++;
    if (top2) keyTop2++;
    keyCal.push({ conf: res.confidenceScore, ok: exact });

    const cat = keyByCat.get(c.category) ?? { total: 0, exact: 0, rel: 0 };
    cat.total++;
    if (exact) cat.exact++;
    if (rel) cat.rel++;
    keyByCat.set(c.category, cat);

    if (!exact) {
      keyFails.push(
        `  [${c.id}] (${c.category}) expected ${kn(c.rootPc, c.mode)} | got ${kn(res.primary.rootPc, res.primary.mode)} (rel=${rel}, conf=${res.confidenceScore}%, corr=${res.primary.correlation.toFixed(2)})`
      );
    }
  }
  const keyMs = Date.now() - tKey0;
  const keyOkConf = keyCal.filter((x) => x.ok).reduce((a, b) => a + b.conf, 0) / Math.max(1, keyExact);
  const keyBadConf = keyCal.filter((x) => !x.ok).reduce((a, b) => a + b.conf, 0) / Math.max(1, keyCases.length - keyExact);

  console.log(`\n--- KEY FINDER (${keyCases.length} cases, ${(keyMs / 1000).toFixed(2)}s) ---`);
  console.log(`Exact: ${keyExact}/${keyCases.length} (${pct(keyExact, keyCases.length)}) | Relative: ${keyRel}/${keyCases.length} (${pct(keyRel, keyCases.length)}) | Top-2: ${keyTop2}/${keyCases.length} (${pct(keyTop2, keyCases.length)})`);
  console.log(`Confidence: mean(ok)=${keyOkConf.toFixed(1)}% vs mean(wrong)=${keyBadConf.toFixed(1)}% | ECE=${computeECE(keyCal).toFixed(3)}`);
  for (const [cat, s] of keyByCat.entries()) {
    console.log(`  ${cat.padEnd(20)} exact=${s.exact}/${s.total} (${pct(s.exact, s.total)})  rel=${s.rel}/${s.total}`);
  }
  if (keyFails.length > 0) {
    console.log(`Key Failures (${keyFails.length}):`);
    keyFails.slice(0, 20).forEach((f) => console.log(f));
  }

  // --- 2. BPM FINDER ---
  const bpmCases = buildBpmCases();
  let bpmStrict = 0, bpmExact = 0, bpmOct = 0, bpmErrSum = 0;
  let tcTotal = 0, tcDetected = 0;
  const bpmCal: { conf: number; ok: boolean }[] = [];
  const bpmByCat = new Map<string, { total: number; exact: number; oct: number }>();
  const bpmFails: string[] = [];
  const tBpm0 = Date.now();

  for (const c of bpmCases) {
    const res = await engine.analyzeBpm(c.buffer);
    const est = res.estimatedBpm;
    const isTempoChange = c.category === 'tempo_change';
    const isTempoDrift = c.category === 'tempo_drift';
    const targetRef = isTempoDrift ? c.bpm + 5 : c.bpm;
    const diff = isTempoChange
      ? Math.min(Math.abs(est - c.bpm), Math.abs(est - (c.bpmSecond ?? c.bpm)))
      : Math.abs(est - targetRef);
    const octDiff = Math.min(
      Math.abs(est - targetRef),
      Math.abs(est - targetRef * 2),
      Math.abs(est - targetRef * 0.5),
      ...(c.bpmSecond !== undefined
        ? [Math.abs(est - c.bpmSecond), Math.abs(est - c.bpmSecond * 2), Math.abs(est - c.bpmSecond * 0.5)]
        : [])
    );
    const strict = diff <= 1.2;
    const exact = diff <= 2.2;
    const oct = octDiff <= 3.0;
    if (strict) bpmStrict++;
    if (exact) bpmExact++;
    if (oct) bpmOct++;
    bpmErrSum += isTempoChange ? diff : Math.min(diff, 60);
    bpmCal.push({ conf: res.confidenceScore, ok: exact });

    if (isTempoChange) {
      tcTotal++;
      if ((res as { tempoChangeDetected?: boolean }).tempoChangeDetected) tcDetected++;
    }

    const cat = bpmByCat.get(c.category) ?? { total: 0, exact: 0, oct: 0 };
    cat.total++;
    if (exact) cat.exact++;
    if (oct) cat.oct++;
    bpmByCat.set(c.category, cat);

    if (!exact) {
      const extra = (res as { tempoChangeDetected?: boolean; segmentTempos?: { bpm: number }[] });
      bpmFails.push(
        `  [${c.id}] (${c.category}) expected ${c.bpm}${c.bpmSecond ? `->${c.bpmSecond}` : ''} | got ${est.toFixed(1)} (oct=${oct}, conf=${res.confidenceScore}%${extra.tempoChangeDetected ? `, TC=[${extra.segmentTempos?.map((s) => Math.round(s.bpm)).join(',')}]` : ''})`
      );
    }
  }
  const bpmMs = Date.now() - tBpm0;
  const bpmOkConf = bpmCal.filter((x) => x.ok).reduce((a, b) => a + b.conf, 0) / Math.max(1, bpmExact);
  const bpmBadConf = bpmCal.filter((x) => !x.ok).reduce((a, b) => a + b.conf, 0) / Math.max(1, bpmCases.length - bpmExact);

  console.log(`\n--- BPM FINDER (${bpmCases.length} cases, ${(bpmMs / 1000).toFixed(2)}s) ---`);
  console.log(`Strict (±1): ${bpmStrict}/${bpmCases.length} (${pct(bpmStrict, bpmCases.length)}) | Exact (±2): ${bpmExact}/${bpmCases.length} (${pct(bpmExact, bpmCases.length)}) | Octave-Eq: ${bpmOct}/${bpmCases.length} (${pct(bpmOct, bpmCases.length)}) | MAE=${(bpmErrSum / bpmCases.length).toFixed(2)} BPM`);
  console.log(`Tempo-Change Detection Recall: ${tcDetected}/${tcTotal} | Confidence: mean(ok)=${bpmOkConf.toFixed(1)}% vs mean(wrong)=${bpmBadConf.toFixed(1)}% | ECE=${computeECE(bpmCal).toFixed(3)}`);
  for (const [cat, s] of bpmByCat.entries()) {
    console.log(`  ${cat.padEnd(20)} exact=${s.exact}/${s.total} (${pct(s.exact, s.total)})  oct=${s.oct}/${s.total}`);
  }
  if (bpmFails.length > 0) {
    console.log(`BPM Failures (${bpmFails.length}):`);
    bpmFails.forEach((f) => console.log(f));
  }

  // --- 3. TIME SIGNATURE FINDER ---
  const tsCases = buildTimeSigCases();
  const realTsCases = tsCases.filter((c) => c.category !== 'ambiguous_pulse');
  const ambigTsCases = tsCases.filter((c) => c.category === 'ambiguous_pulse');
  let tsExact = 0, tsTop2 = 0, tsGrp = 0, ambigHonest = 0;
  const tsCal: { conf: number; ok: boolean }[] = [];
  const tsByCat = new Map<string, { total: number; exact: number; top2: number }>();
  const tsByMeter = new Map<string, { total: number; exact: number }>();
  const tsFails: string[] = [];
  const tTs0 = Date.now();

  for (const c of realTsCases) {
    const res = await engine.analyzeTimeSig(c.buffer);
    const est = res.estimated.spec.label;
    const exact = est === c.expectedMeter;
    const top2 = exact || res.alternatives.slice(0, 1).some((a) => a.spec.label === c.expectedMeter);
    const expectedFeel =
      c.expectedMeter === '6/8' || c.expectedMeter === '9/8' || c.expectedMeter === '12/8'
        ? 'compound'
        : c.expectedMeter === '5/4' || c.expectedMeter === '7/8'
        ? 'irregular'
        : 'simple';
    const grpOk = res.estimated.spec.feel === expectedFeel && res.estimated.spec.numerator === (c.expectedMeter === '2/4' ? 2 : c.expectedMeter === '3/4' ? 3 : c.expectedMeter === '4/4' ? 4 : c.expectedMeter === '5/4' ? 5 : c.expectedMeter === '6/8' ? 6 : c.expectedMeter === '7/8' ? 7 : c.expectedMeter === '9/8' ? 9 : 12);

    if (exact) tsExact++;
    if (top2) tsTop2++;
    if (grpOk) tsGrp++;
    tsCal.push({ conf: res.confidenceScore, ok: exact });

    const cat = tsByCat.get(c.category) ?? { total: 0, exact: 0, top2: 0 };
    cat.total++;
    if (exact) cat.exact++;
    if (top2) cat.top2++;
    tsByCat.set(c.category, cat);

    const m = tsByMeter.get(c.expectedMeter) ?? { total: 0, exact: 0 };
    m.total++;
    if (exact) m.exact++;
    tsByMeter.set(c.expectedMeter, m);

    if (!exact) {
      tsFails.push(
        `  [${c.id}] (${c.category}) expected ${c.expectedMeter} | got ${est} (alt1=${res.alternatives[0]?.spec.label}, bpm=${res.estimatedBpm.toFixed(1)}, conf=${res.confidenceScore}%, ambig=${res.isAmbiguous})`
      );
    }
  }

  for (const c of ambigTsCases) {
    const res = await engine.analyzeTimeSig(c.buffer);
    const honest = res.isAmbiguous || res.confidenceLabel === 'Low';
    if (honest) ambigHonest++;
    console.log(`  [Ambiguity Check: ${c.id}] got=${res.estimated.spec.label} conf=${res.confidenceScore}% label=${res.confidenceLabel} isAmbiguous=${res.isAmbiguous}`);
  }

  const tsMs = Date.now() - tTs0;
  const tsOkConf = tsCal.filter((x) => x.ok).reduce((a, b) => a + b.conf, 0) / Math.max(1, tsExact);
  const tsBadConf = tsCal.filter((x) => !x.ok).reduce((a, b) => a + b.conf, 0) / Math.max(1, realTsCases.length - tsExact);

  console.log(`\n--- TIME SIGNATURE FINDER (${realTsCases.length} labeled cases, ${(tsMs / 1000).toFixed(2)}s) ---`);
  console.log(`Exact: ${tsExact}/${realTsCases.length} (${pct(tsExact, realTsCases.length)}) | Top-2: ${tsTop2}/${realTsCases.length} (${pct(tsTop2, realTsCases.length)}) | Feel+Num Match: ${tsGrp}/${realTsCases.length} (${pct(tsGrp, realTsCases.length)}) | Flat-Pulse Honest: ${ambigHonest}/${ambigTsCases.length}`);
  console.log(`Confidence: mean(ok)=${tsOkConf.toFixed(1)}% vs mean(wrong)=${tsBadConf.toFixed(1)}% | ECE=${computeECE(tsCal).toFixed(3)}`);
  console.log('By meter:');
  for (const [m, s] of [...tsByMeter.entries()].sort()) {
    console.log(`  ${m.padEnd(6)} ${s.exact}/${s.total} (${pct(s.exact, s.total)})`);
  }
  console.log('By category:');
  for (const [cat, s] of tsByCat.entries()) {
    console.log(`  ${cat.padEnd(20)} exact=${s.exact}/${s.total} (${pct(s.exact, s.total)})  top2=${s.top2}/${s.total}`);
  }
  if (tsFails.length > 0) {
    console.log(`Time Signature Failures (${tsFails.length}):`);
    tsFails.forEach((f) => console.log(f));
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
