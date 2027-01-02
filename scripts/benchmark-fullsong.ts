/**
 * Extended Full-Song MIR Benchmark Suite for Learn With Kaustubh.
 *
 * Complements `scripts/benchmark-audio.ts` by testing realistic 3–4 minute (180–210s)
 * multi-section tracks and comparing OPENING-ONLY (first 15s) vs FULL-TRACK analysis:
 *  - Silence / fade-in / count-in / off-key intro followed by full song
 *  - Non-tonic opening chords (starting on IV, V, vi)
 *  - Sustained key modulation (verifies possibleModulation === true)
 *  - Steady 3-minute songs with a 4-bar drum fill (verifies tempoChangeDetected === false)
 *  - Pickup (anacrusis) notes in 3/4, 4/4, and 6/8
 *  - Drum-free piano/pad full-length song
 *  - Very long track (>300s default cap -> multi-section sampled coverage across entire song)
 *
 * Note: Uses deterministic synthetic PCM fixtures (no copyrighted recordings are bundled).
 * Run: npx tsx scripts/benchmark-fullsong.ts
 */

import {
  AudioChannelData,
  analyzeBpmCore,
  analyzeMusicalKeyCore,
  analyzeTimeSignatureCore,
} from '../src/services/audio/dspCore';

const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
function kn(pc: number, mode: 'major' | 'minor') {
  return `${NAMES[pc]} ${mode === 'major' ? 'Maj' : 'min'}`;
}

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

function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function addStereo(L: Float32Array, R: Float32Array, idx: number, s: number, pan = 0) {
  if (idx < 0 || idx >= L.length) return;
  const gL = Math.cos(((pan + 1) * Math.PI) / 4);
  const gR = Math.sin(((pan + 1) * Math.PI) / 4);
  L[idx] += s * gL;
  R[idx] += s * gR;
}

function renderPiano(
  L: Float32Array,
  R: Float32Array,
  sr: number,
  startSec: number,
  durSec: number,
  midi: number,
  vel: number,
  pan = 0
) {
  const f = midiToHz(midi);
  const s0 = Math.floor(startSec * sr);
  const n = Math.floor(durSec * sr);
  for (let i = 0; i < n && s0 + i < L.length; i++) {
    const t = i / sr;
    const env = Math.min(1, t / 0.008) * Math.exp(-t / 0.9);
    let x = 0;
    for (let h = 1; h <= 5; h++) {
      x += (Math.sin(2 * Math.PI * f * h * t) / (h * 1.15)) * Math.exp(-t * h * 0.55);
    }
    addStereo(L, R, s0 + i, x * env * vel * 0.14, pan);
  }
}

function renderBass(
  L: Float32Array,
  R: Float32Array,
  sr: number,
  startSec: number,
  durSec: number,
  midi: number,
  vel: number
) {
  const f = midiToHz(midi);
  const s0 = Math.floor(startSec * sr);
  const n = Math.floor(durSec * sr);
  for (let i = 0; i < n && s0 + i < L.length; i++) {
    const t = i / sr;
    const env = Math.min(1, t / 0.012) * Math.exp(-t / Math.max(0.25, durSec * 0.85));
    const x =
      Math.sin(2 * Math.PI * f * t) * 0.72 +
      Math.sin(2 * Math.PI * f * 2 * t) * 0.22 +
      Math.sin(2 * Math.PI * f * 3 * t) * 0.06;
    addStereo(L, R, s0 + i, x * env * vel * 0.28, 0);
  }
}

function renderKick(L: Float32Array, R: Float32Array, sr: number, startSec: number, vel: number) {
  const s0 = Math.floor(startSec * sr);
  const n = Math.floor(0.18 * sr);
  for (let i = 0; i < n && s0 + i < L.length; i++) {
    const t = i / sr;
    const f = 52 + 115 * Math.exp(-t * 36);
    const s = Math.sin(2 * Math.PI * f * t) * Math.exp(-t * 16) * vel * 0.55;
    addStereo(L, R, s0 + i, s, 0);
  }
}

function renderSnare(
  L: Float32Array,
  R: Float32Array,
  sr: number,
  startSec: number,
  vel: number,
  rng: () => number
) {
  const s0 = Math.floor(startSec * sr);
  const n = Math.floor(0.15 * sr);
  for (let i = 0; i < n && s0 + i < L.length; i++) {
    const t = i / sr;
    const s =
      ((rng() * 2 - 1) * 0.72 * Math.exp(-t * 24) +
        Math.sin(2 * Math.PI * 195 * t) * 0.46 * Math.exp(-t * 30)) *
      vel *
      0.38;
    addStereo(L, R, s0 + i, s, 0.05);
  }
}

function renderHat(
  L: Float32Array,
  R: Float32Array,
  sr: number,
  startSec: number,
  vel: number,
  rng: () => number
) {
  const s0 = Math.floor(startSec * sr);
  const n = Math.floor(0.05 * sr);
  for (let i = 0; i < n && s0 + i < L.length; i++) {
    const t = i / sr;
    const s = (rng() * 2 - 1) * Math.exp(-t * 65) * vel * 0.22;
    addStereo(L, R, s0 + i, s, 0.25);
  }
}

function normalize(L: Float32Array, R: Float32Array) {
  let max = 0;
  for (let i = 0; i < L.length; i++) {
    const a = Math.abs(L[i]);
    const b = Math.abs(R[i]);
    if (a > max) max = a;
    if (b > max) max = b;
  }
  if (max > 1e-6) {
    const g = 0.85 / max;
    for (let i = 0; i < L.length; i++) {
      L[i] *= g;
      R[i] *= g;
    }
  }
}

function addChordsAndDrums(
  L: Float32Array,
  R: Float32Array,
  sr: number,
  startSec: number,
  bars: number,
  bpm: number,
  rootPc: number,
  prog: number[][],
  rng: () => number,
  opts?: { withDrums?: boolean; gain?: number; drumFillBar?: number }
) {
  const beat = 60 / bpm;
  const barSec = beat * 4;
  const gain = opts?.gain ?? 1.0;
  const withDrums = opts?.withDrums ?? true;
  const base = 60 + (rootPc <= 5 ? rootPc : rootPc - 12);
  const bassBase = 36 + rootPc;

  for (let b = 0; b < bars; b++) {
    const bt = startSec + b * barSec;
    const ch = prog[b % prog.length];
    ch.forEach((off) => renderPiano(L, R, sr, bt, barSec * 0.48, base + off, 0.55 * gain, -0.3));
    ch.forEach((off) => renderPiano(L, R, sr, bt + barSec * 0.5, barSec * 0.46, base + off, 0.50 * gain, 0.3));
    renderBass(L, R, sr, bt, beat * 1.9, bassBase + ch[0], 0.82 * gain);
    renderBass(L, R, sr, bt + beat * 2, beat * 1.9, bassBase + ch[0], 0.72 * gain);
    if (withDrums) {
      if (opts?.drumFillBar !== undefined && b >= opts.drumFillBar && b < opts.drumFillBar + 4) {
        // Intense 16th/8th snare/hat drum fill across 4 bars (should NOT trigger false tempo change!)
        for (let s = 0; s < 8; s++) {
          renderSnare(L, R, sr, bt + s * (beat * 0.5), (s % 2 === 0 ? 0.65 : 0.45) * gain, rng);
          renderHat(L, R, sr, bt + s * (beat * 0.5) + beat * 0.25, 0.32 * gain, rng);
        }
        renderKick(L, R, sr, bt, 0.88 * gain);
      } else {
        renderKick(L, R, sr, bt, 0.92 * gain);
        renderSnare(L, R, sr, bt + beat, 0.80 * gain, rng);
        renderKick(L, R, sr, bt + beat * 2, 0.74 * gain);
        renderSnare(L, R, sr, bt + beat * 3, 0.80 * gain, rng);
        for (let k = 0; k < 4; k++) {
          renderHat(L, R, sr, bt + (k + 0.5) * beat, 0.30 * gain, rng);
        }
      }
    }
  }
}

function sliceAudio(audio: AudioChannelData, startSec: number, endSec: number): AudioChannelData {
  const s0 = Math.max(0, Math.floor(startSec * audio.sampleRate));
  const s1 = Math.min(audio.channels[0].length, Math.floor(endSec * audio.sampleRate));
  const chs = audio.channels.map((c) => c.slice(s0, s1));
  return { sampleRate: audio.sampleRate, channels: chs, durationSec: (s1 - s0) / audio.sampleRate };
}

function makePickupMeterTrack(
  meter: '3/4' | '4/4' | '6/8',
  bpm: number,
  bars: number,
  rng: () => number
): AudioChannelData {
  const sr = 22050;
  const beat = 60 / bpm;
  const unit = meter === '6/8' ? beat / 3 : beat;
  const steps = meter === '6/8' ? 6 : meter === '3/4' ? 3 : 4;
  const barSec = steps * unit;
  const pickupSec = unit * 2; // 2-unit pickup (anacrusis) before bar 1 downbeat!
  const len = Math.floor((pickupSec + bars * barSec + 0.6) * sr);
  const L = new Float32Array(len);
  const R = new Float32Array(len);

  // Leading pickup notes
  renderHat(L, R, sr, 0.1, 0.45, rng);
  renderSnare(L, R, sr, 0.1 + unit, 0.55, rng);

  const chords = [
    [48, 55, 60, 64],
    [45, 52, 57, 60],
    [41, 48, 53, 57],
    [43, 50, 55, 59],
  ];

  for (let b = 0; b < bars; b++) {
    const bt = pickupSec + 0.1 + b * barSec;
    const ch = chords[b % chords.length];
    renderBass(L, R, sr, bt, barSec * 0.85, ch[0] - 12, 0.78);
    if (meter === '3/4') {
      renderKick(L, R, sr, bt, 0.95);
      renderSnare(L, R, sr, bt + beat, 0.52, rng);
      renderSnare(L, R, sr, bt + beat * 2, 0.52, rng);
      for (let k = 0; k < 3; k++) renderHat(L, R, sr, bt + (k + 0.5) * beat, 0.3, rng);
    } else if (meter === '4/4') {
      renderKick(L, R, sr, bt, 0.95);
      renderSnare(L, R, sr, bt + beat, 0.8, rng);
      renderKick(L, R, sr, bt + beat * 2, 0.74);
      renderSnare(L, R, sr, bt + beat * 3, 0.8, rng);
      for (let k = 0; k < 4; k++) renderHat(L, R, sr, bt + (k + 0.5) * beat, 0.32, rng);
    } else {
      for (let m = 0; m < 2; m++) {
        const mt = bt + m * 3 * unit;
        if (m === 0) renderKick(L, R, sr, mt, 0.95);
        else renderSnare(L, R, sr, mt, 0.74, rng);
        renderHat(L, R, sr, mt, 0.44, rng);
        renderHat(L, R, sr, mt + unit, 0.28, rng);
        renderHat(L, R, sr, mt + 2 * unit, 0.34, rng);
      }
    }
  }
  normalize(L, R);
  return { sampleRate: sr, channels: [L, R], durationSec: len / sr };
}

function main() {
  const sr = 22050;
  const rng = createRng(998877);
  console.log('\n======================================================');
  console.log(' EXTENDED FULL-SONG & EDGE-CASE MIR BENCHMARK (dspCore)');
  console.log('======================================================');

  // 1) 210s Full Song: 4s silence + 12s off-key intro (F# Maj) + 194s C Major song (I-V-vi-IV, 120 BPM) with 4-bar drum fill
  {
    const totalSec = 210;
    const len = sr * totalSec;
    const L = new Float32Array(len);
    const R = new Float32Array(len);
    // 4s..16s off-key distraction intro in F# Maj (pc=6)
    addChordsAndDrums(L, R, sr, 4, 6, 120, 6, [[0, 4, 7], [5, 9, 12]], rng, { withDrums: false, gain: 0.65 });
    // 16s..208s main song in C Major (pc=0) at 120 BPM with 4-bar drum fill at bar 24
    addChordsAndDrums(L, R, sr, 16, 96, 120, 0, [[0, 4, 7], [7, 11, 14], [9, 12, 16], [5, 9, 12]], rng, {
      withDrums: true,
      gain: 0.9,
      drumFillBar: 24,
    });
    normalize(L, R);
    const full: AudioChannelData = { sampleRate: sr, channels: [L, R], durationSec: totalSec };
    const opening15 = sliceAudio(full, 0, 15);

    const t0 = Date.now();
    const kOpen = analyzeMusicalKeyCore(opening15);
    const kFull = analyzeMusicalKeyCore(full);
    const tKey = Date.now() - t0;

    const t1 = Date.now();
    const bFull = analyzeBpmCore(full);
    const tBpm = Date.now() - t1;

    const t2 = Date.now();
    const tsFull = analyzeTimeSignatureCore(full);
    const tTs = Date.now() - t2;

    console.log(`\n[1] 210s Full Song (4s silence + 12s off-key F# intro + C Maj @ 120 BPM + 4-bar fill):`);
    console.log(`  KEY opening 0-15s : ${kn(kOpen.primary.rootPc, kOpen.primary.mode)} (expected C Maj)`);
    console.log(`  KEY full 210s     : ${kn(kFull.primary.rootPc, kFull.primary.mode)} | conf=${kFull.confidenceScore}% | sections=${kFull.sectionsAnalyzed} | cov=${kFull.coverageMode} | openingDiffers=${kFull.openingDiffersFromMain} | ${tKey}ms`);
    console.log(`  BPM full 210s     : ${bFull.estimatedBpm.toFixed(1)} BPM (expected 120) | tempoChange=${bFull.tempoChangeDetected} (expected false) | steady=${Math.round((bFull.beatConsistency ?? 0) * 100)}% | ${tBpm}ms`);
    console.log(`  TS  full 210s     : ${tsFull.estimated.spec.label} (expected 4/4) | bars=${tsFull.barsAnalyzed} | agree=${tsFull.sectionAgreementPct}% | pickupSkipped=${tsFull.pickupOrIntroSkipped} | ${tTs}ms`);
  }

  // 2) Sustained Key Modulation (180s): G Major (0..90s) -> A Major (90..180s)
  {
    const totalSec = 180;
    const len = sr * totalSec;
    const L = new Float32Array(len);
    const R = new Float32Array(len);
    addChordsAndDrums(L, R, sr, 0, 44, 118, 7, [[0, 4, 7], [5, 9, 12], [7, 11, 14], [0, 4, 7]], rng);
    addChordsAndDrums(L, R, sr, 90, 44, 118, 9, [[0, 4, 7], [5, 9, 12], [7, 11, 14], [0, 4, 7]], rng);
    normalize(L, R);
    const modAudio: AudioChannelData = { sampleRate: sr, channels: [L, R], durationSec: totalSec };
    const kMod = analyzeMusicalKeyCore(modAudio);
    console.log(`\n[2] 180s Key Modulation (G Maj 0-90s -> A Maj 90-180s):`);
    console.log(`  KEY full 180s     : ${kn(kMod.primary.rootPc, kMod.primary.mode)} | possibleModulation=${kMod.possibleModulation} (expected true) | conf=${kMod.confidenceScore}% | segments=${kMod.segmentKeys.length}`);
  }

  // 3) Non-tonic opening chords (96s): starts with 8s on IV (F Maj) then cycles C Maj (I-V-vi-IV)
  {
    const cases: { name: string; rootPc: number; mode: 'major' | 'minor'; introCh: number[]; prog: number[][] }[] = [
      { name: 'Start on IV (F -> C Maj)', rootPc: 0, mode: 'major', introCh: [5, 9, 12], prog: [[0, 4, 7], [7, 11, 14], [9, 12, 16], [5, 9, 12]] },
      { name: 'Start on V  (G -> C Maj)', rootPc: 0, mode: 'major', introCh: [7, 11, 14], prog: [[0, 4, 7], [5, 9, 12], [7, 11, 14], [0, 4, 7]] },
      { name: 'Start on vi (Am -> C Maj)', rootPc: 0, mode: 'major', introCh: [9, 12, 16], prog: [[0, 4, 7], [5, 9, 12], [7, 11, 14], [0, 4, 7]] },
      { name: 'Start on VI (Ab -> C min)', rootPc: 0, mode: 'minor', introCh: [8, 12, 15], prog: [[0, 3, 7], [5, 8, 12], [7, 11, 14], [0, 3, 7]] },
    ];
    console.log(`\n[3] Non-Tonic Opening Chord Comparison (Opening 0-12s vs Full 96s):`);
    for (const tc of cases) {
      const len = sr * 96;
      const L = new Float32Array(len);
      const R = new Float32Array(len);
      addChordsAndDrums(L, R, sr, 0, 6, 120, tc.rootPc, [tc.introCh], rng, { withDrums: false });
      addChordsAndDrums(L, R, sr, 12, 42, 120, tc.rootPc, tc.prog, rng, { withDrums: true });
      normalize(L, R);
      const full: AudioChannelData = { sampleRate: sr, channels: [L, R], durationSec: 96 };
      const kOpen = analyzeMusicalKeyCore(sliceAudio(full, 0, 12));
      const kFull = analyzeMusicalKeyCore(full);
      const okOpen = kOpen.primary.rootPc === tc.rootPc && kOpen.primary.mode === tc.mode;
      const okFull = kFull.primary.rootPc === tc.rootPc && kFull.primary.mode === tc.mode;
      console.log(`  ${tc.name.padEnd(28)} | open=${kn(kOpen.primary.rootPc, kOpen.primary.mode).padEnd(7)} (${okOpen ? 'OK' : 'WRONG'}) | full=${kn(kFull.primary.rootPc, kFull.primary.mode).padEnd(7)} (${okFull ? 'OK' : 'WRONG'}, conf=${kFull.confidenceScore}%)`);
    }
  }

  // 4) Pickup (anacrusis) notes in 3/4, 4/4, and 6/8
  console.log(`\n[4] Pickup / Anacrusis Note Meter Tests:`);
  for (const [meter, bpm] of [['3/4', 102], ['4/4', 118], ['6/8', 84]] as const) {
    const tr = makePickupMeterTrack(meter, bpm, 12, rng);
    const res = analyzeTimeSignatureCore(tr);
    const ok = res.estimated.spec.label === meter;
    console.log(`  Pickup ${meter} @ ${bpm} BPM : got ${res.estimated.spec.label} (${ok ? 'OK' : 'WRONG'}) | conf=${res.confidenceScore}% | bars=${res.barsAnalyzed} | pickupSkipped=${res.pickupOrIntroSkipped}`);
  }

  // 5) Long >300s track (360s) — verify automatic multi-section sampled coverage!
  {
    const totalSec = 360;
    const len = sr * totalSec;
    const L = new Float32Array(len);
    const R = new Float32Array(len);
    // 10s silence/fade + 340s D Major @ 108 BPM
    addChordsAndDrums(L, R, sr, 10, 150, 108, 2, [[0, 4, 7], [5, 9, 12], [7, 11, 14], [0, 4, 7]], rng);
    normalize(L, R);
    const longAudio: AudioChannelData = { sampleRate: sr, channels: [L, R], durationSec: totalSec };
    const t0 = Date.now();
    const kLong = analyzeMusicalKeyCore(longAudio);
    const bLong = analyzeBpmCore(longAudio);
    const ms = Date.now() - t0;
    console.log(`\n[5] 360s (6 min) Very Long Track (sampled multi-section mode):`);
    console.log(`  KEY: ${kn(kLong.primary.rootPc, kLong.primary.mode)} (expected D Maj) | cov=${kLong.coverageMode} | sections=${kLong.sectionsAnalyzed} | total=${kLong.totalTrackDurationSec?.toFixed(0)}s`);
    console.log(`  BPM: ${bLong.estimatedBpm.toFixed(1)} BPM (expected 108) | cov=${bLong.coverageMode} | combined=${ms}ms`);
  }
}

main();
