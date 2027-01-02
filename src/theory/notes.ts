import { NotationMode, PitchClass } from '../types/theory';

export const SHARP_NAMES: readonly string[] = [
  'C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B',
];

export const FLAT_NAMES: readonly string[] = [
  'C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B',
];

export const BOTH_NAMES: readonly string[] = [
  'C', 'C#/Db', 'D', 'D#/Eb', 'E', 'F', 'F#/Gb', 'G', 'G#/Ab', 'A', 'A#/Bb', 'B',
];

export const ENHARMONIC_PAIRS: Readonly<Record<number, { sharp: string; flat: string }>> = {
  1: { sharp: 'C#', flat: 'Db' },
  3: { sharp: 'D#', flat: 'Eb' },
  6: { sharp: 'F#', flat: 'Gb' },
  8: { sharp: 'G#', flat: 'Ab' },
  10: { sharp: 'A#', flat: 'Bb' },
};

const LETTER_NAMES = ['C', 'D', 'E', 'F', 'G', 'A', 'B'] as const;
const LETTER_SEMITONES = [0, 2, 4, 5, 7, 9, 11] as const;

export const ALL_PITCH_CLASSES: readonly PitchClass[] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];

export function mod12(n: number): PitchClass {
  return (((n % 12) + 12) % 12) as PitchClass;
}

export function isBlackKeyPc(pc: PitchClass): boolean {
  return pc === 1 || pc === 3 || pc === 6 || pc === 8 || pc === 10;
}

export function getSimpleNoteName(pc: PitchClass, notation: NotationMode): string {
  const m = mod12(pc);
  if (notation === 'sharp') return SHARP_NAMES[m];
  if (notation === 'flat') return FLAT_NAMES[m];
  return BOTH_NAMES[m];
}

export function getPrimaryRootName(pc: PitchClass, notation: NotationMode): string {
  const m = mod12(pc);
  if (notation === 'flat') return FLAT_NAMES[m];
  return SHARP_NAMES[m];
}

export function getAltRootName(pc: PitchClass, notation: NotationMode): string | undefined {
  const pair = ENHARMONIC_PAIRS[mod12(pc)];
  if (!pair) return undefined;
  return notation === 'flat' ? pair.sharp : pair.flat;
}

export function formatRootLabel(pc: PitchClass, notation: NotationMode): string {
  return getSimpleNoteName(pc, notation);
}

/**
 * Parse a note letter + accidental string like "F#", "Bb", "Cb", "E#" into letter index and pitch class
 */
export function parseNoteSpelling(note: string): { letterIdx: number; accidental: number; pc: PitchClass } {
  const letter = note[0].toUpperCase();
  const letterIdx = LETTER_NAMES.indexOf(letter as (typeof LETTER_NAMES)[number]);
  if (letterIdx === -1) {
    return { letterIdx: 0, accidental: 0, pc: 0 };
  }
  const accStr = note.slice(1);
  let accidental = 0;
  for (const ch of accStr) {
    if (ch === '#' || ch === '♯') accidental += 1;
    else if (ch === 'b' || ch === '♭') accidental -= 1;
    else if (ch === 'x' || ch === '𝄪') accidental += 2;
  }
  return {
    letterIdx,
    accidental,
    pc: mod12(LETTER_SEMITONES[letterIdx] + accidental),
  };
}

function accidentalToString(acc: number): string {
  if (acc === 0) return '';
  if (acc === 1) return '#';
  if (acc === 2) return '##';
  if (acc === 3) return '###';
  if (acc === -1) return 'b';
  if (acc === -2) return 'bb';
  if (acc === -3) return 'bbb';
  return acc > 0 ? '#'.repeat(acc) : 'b'.repeat(-acc);
}

/**
 * Extracts diatonic degree number (1-based) from an interval formula token like "b3", "#11", "bb7", "9", "4".
 */
function degreeNumberFromFormula(token: string): number | null {
  const match = token.match(/(\d+)/);
  if (!match) return null;
  return parseInt(match[1], 10);
}

/**
 * Computes theoretically accurate diatonic note spelling from a spelled root note,
 * interval semitone offset, and degree token.
 * Falls back to clean enharmonic spelling when extreme accidentals (>= triple) occur.
 */
export function spellNoteByDegree(
  rootSpelling: string,
  semitoneOffset: number,
  degreeToken: string,
  notation: NotationMode
): string {
  const rootParsed = parseNoteSpelling(rootSpelling);
  const targetPc = mod12(rootParsed.pc + semitoneOffset);
  const degNum = degreeNumberFromFormula(degreeToken);

  if (degNum === null) {
    return notation === 'flat' ? FLAT_NAMES[targetPc] : SHARP_NAMES[targetPc];
  }

  // Handle chromatic scales or unison duplicates cleanly
  const targetLetterIdx = (rootParsed.letterIdx + (degNum - 1)) % 7;
  const naturalPc = LETTER_SEMITONES[targetLetterIdx];

  let diff = targetPc - naturalPc;
  if (diff > 6) diff -= 12;
  if (diff < -6) diff += 12;

  // Keep theoretical spellings up to double-sharp / double-flat; beyond that use simple keyboard spelling
  if (Math.abs(diff) > 2) {
    return notation === 'flat' ? FLAT_NAMES[targetPc] : SHARP_NAMES[targetPc];
  }

  return `${LETTER_NAMES[targetLetterIdx]}${accidentalToString(diff)}`;
}

/**
 * Chooses the cleanest practical root spelling for a key/chord based on notation preference.
 */
export function chooseRootSpelling(pc: PitchClass, notation: NotationMode): string {
  const m = mod12(pc);
  if (notation === 'flat') return FLAT_NAMES[m];
  if (notation === 'sharp') return SHARP_NAMES[m];
  // In "both" mode, prefer conventional spelling for white keys and standard sharp/flat names
  return SHARP_NAMES[m];
}

export function formatNotesDisplay(
  spelledNotes: string[],
  simpleNotes: string[],
  notation: NotationMode
): string[] {
  if (notation !== 'both') return spelledNotes;
  return spelledNotes.map((spelled, i) => {
    const simple = simpleNotes[i];
    if (spelled !== simple) {
      return `${spelled} (${simple})`;
    }
    const parsed = parseNoteSpelling(spelled);
    const pair = ENHARMONIC_PAIRS[parsed.pc];
    if (pair) {
      const other = pair.sharp === spelled ? pair.flat : pair.sharp;
      return `${spelled}/${other}`;
    }
    return spelled;
  });
}

export function midiToPitchClass(midi: number): PitchClass {
  return mod12(midi);
}

export function midiToOctave(midi: number): number {
  return Math.floor(midi / 12) - 1;
}

export function midiToNoteName(midi: number, notation: NotationMode = 'sharp'): string {
  const pc = midiToPitchClass(midi);
  const oct = midiToOctave(midi);
  const name = notation === 'flat' ? FLAT_NAMES[pc] : SHARP_NAMES[pc];
  return `${name}${oct}`;
}

export function midiToFrequency(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export function noteToMidi(pc: PitchClass, octave: number): number {
  return (octave + 1) * 12 + pc;
}

export function semitonesToIntervalName(semitones: number, degreeToken?: string): string {
  const deg = degreeToken?.trim();

  // Degree-aware disambiguation for enharmonic and compound intervals
  if (deg) {
    if (semitones === 6) {
      if (deg === 'b5') return 'Diminished 5th (d5)';
      if (deg === '#4') return 'Augmented 4th (A4)';
    }
    if (semitones === 8) {
      if (deg === '#5') return 'Augmented 5th (A5)';
      if (deg === 'b6') return 'Minor 6th (m6)';
    }
    if (semitones === 9 && deg === 'bb7') return 'Diminished 7th (d7)';
    if (semitones === 10 && deg === '#6') return 'Augmented 6th (A6)';
    if (semitones === 12 && deg === '8') return 'Perfect Octave (P8)';
    if (semitones === 15) {
      if (deg === 'b3') return 'Minor 10th (m10)';
      if (deg === '#9') return 'Augmented 9th (A9)';
    }
    if (semitones === 16 && deg === '3') return 'Major 10th (M10)';
    if (semitones === 18) {
      if (deg === '#11') return 'Augmented 11th (A11)';
      if (deg === 'b12') return 'Diminished 12th (d12)';
    }
    if (semitones === 19 && deg === '5') return 'Perfect 12th (P12)';
    if (semitones === 20) {
      if (deg === 'b13') return 'Minor 13th (m13)';
      if (deg === '#12') return 'Augmented 12th (A12)';
    }
    if (semitones === 21 && (deg === '6' || deg === '13')) return 'Major 13th (M13)';
    if (semitones === 26 && deg === '9') return 'Major 16th (M16 / Compound M9)';
  }

  const names: Record<number, string> = {
    0: 'Perfect Unison (P1)',
    1: 'Minor 2nd (m2)',
    2: 'Major 2nd (M2)',
    3: 'Minor 3rd (m3)',
    4: 'Major 3rd (M3)',
    5: 'Perfect 4th (P4)',
    6: 'Tritone (A4/d5)',
    7: 'Perfect 5th (P5)',
    8: 'Minor 6th (m6)',
    9: 'Major 6th (M6)',
    10: 'Minor 7th (m7)',
    11: 'Major 7th (M7)',
    12: 'Perfect Octave (P8)',
    13: 'Minor 9th (m9)',
    14: 'Major 9th (M9)',
    15: 'Augmented 9th (A9)',
    16: 'Major 10th (M10)',
    17: 'Perfect 11th (P11)',
    18: 'Augmented 11th (A11)',
    19: 'Perfect 12th (P12)',
    20: 'Minor 13th (m13)',
    21: 'Major 13th (M13)',
    26: 'Major 16th (M16 / Compound M9)',
  };
  return names[semitones] ?? `${semitones} semitones`;
}

export function semitoneDiffStepLabel(diff: number): string {
  if (diff === 1) return 'H';
  if (diff === 2) return 'W';
  if (diff === 3) return 'W+H';
  if (diff === 4) return '2W';
  return `${diff}st`;
}

/**
 * Compute pitch class from a note name like "C", "F#", "Bb"
 */
export function noteNameToPitchClass(name: string): PitchClass | null {
  const clean = name.trim();
  if (!clean) return null;
  const match = clean.match(/^([A-Ga-g])([#b♯♭x]{0,2})$/);
  if (!match) return null;
  return parseNoteSpelling(match[1].toUpperCase() + match[2]).pc;
}
