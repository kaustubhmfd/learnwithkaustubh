export type PitchClass = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11;

export type NotationMode = 'sharp' | 'flat' | 'both';

export type NavSection =
  | 'chords'
  | 'scales'
  | 'finder'
  | 'utilities'
  | 'courses';

export type ChordFamily =
  | 'Major'
  | 'Minor'
  | 'Augmented'
  | 'Diminished'
  | 'Half-Diminished'
  | 'Suspended'
  | 'Added-Tone'
  | 'Sixth'
  | 'Dominant'
  | 'Major Seventh'
  | 'Minor Seventh'
  | 'Ninth'
  | 'Eleventh'
  | 'Thirteenth'
  | 'Extended'
  | 'Altered Dominant'
  | 'Power'
  | 'Quartal'
  | 'Slash'
  | 'Jazz'
  | 'Other';

export type ScaleFamily =
  | 'Major'
  | 'Minor'
  | 'Modes'
  | 'Pentatonic'
  | 'Blues'
  | 'Symmetrical'
  | 'Bebop'
  | 'Exotic & World'
  | 'Jazz';

export interface ChordTemplate {
  id: string;
  name: string;
  symbol: string;
  family: ChordFamily;
  secondaryFamilies?: ChordFamily[];
  /** Semitone offsets from root (may exceed 11 for extensions like 9=14, 11=17, 13=21) */
  intervals: number[];
  /** Interval degree formulas matching intervals array, e.g. ['1', 'b3', '5', 'b7'] */
  formula: string[];
  aliases?: string[];
  description: string;
  /** Optional explicit bass offset for slash chords (in semitones mod 12) */
  slashBassOffset?: number;
  /** Optional slash chord display suffix like '/3' */
  slashBassDegree?: string;
}

export interface ChordInstance {
  id: string;
  templateId: string;
  rootPc: PitchClass;
  rootName: string;
  rootAltName?: string;
  name: string;
  symbol: string;
  family: ChordFamily;
  secondaryFamilies: ChordFamily[];
  intervals: number[];
  pitchClasses: PitchClass[];
  formula: string[];
  notes: string[];
  simpleNotes: string[];
  enharmonicEquivalent?: {
    rootName: string;
    symbol: string;
    notes: string[];
  };
  aliases: string[];
  description: string;
  bassPc: PitchClass;
  isSlash: boolean;
  slashBassDegree?: string;
}

export interface ChordInversion {
  index: number;
  label: string;
  shortLabel: string;
  bassPc: PitchClass;
  bassNote: string;
  symbol: string;
  midiNotes: number[];
  notes: string[];
  pitchClasses: PitchClass[];
}

export interface ScaleTemplate {
  id: string;
  name: string;
  family: ScaleFamily;
  /** Ascending semitone intervals from root, excluding octave */
  intervals: number[];
  /** Formula labels matching intervals array, e.g. ['1', '2', 'b3', '4', '5', 'b6', 'b7'] */
  formula: string[];
  /** Step pattern between consecutive tones including octave return, e.g. ['W','H','W','W','H','W','W'] */
  stepPattern: string[];
  aliases?: string[];
  parentModeId?: string;
  modeDegree?: number;
  description: string;
  mood?: string;
}

export interface ScaleInstance {
  id: string;
  templateId: string;
  rootPc: PitchClass;
  rootName: string;
  rootAltName?: string;
  name: string;
  family: ScaleFamily;
  intervals: number[];
  pitchClasses: PitchClass[];
  formula: string[];
  stepPattern: string[];
  notes: string[];
  simpleNotes: string[];
  ascendingNotes: string[];
  descendingNotes: string[];
  noteCount: number;
  aliases: string[];
  parentModeId?: string;
  modeDegree?: number;
  description: string;
  mood?: string;
}

export interface ChordMatchResult {
  chord: ChordInstance;
  matchType: 'exact' | 'partial';
  accuracy: number;
  matchedPitchClasses: PitchClass[];
  missingPitchClasses: PitchClass[];
  extraPitchClasses: PitchClass[];
  isInversion: boolean;
  inversionLabel?: string;
  isEnharmonicMatch: boolean;
  score: number;
}

export interface ScaleMatchResult {
  scale: ScaleInstance;
  matchType: 'exact' | 'contains' | 'partial';
  accuracy: number;
  matchedPitchClasses: PitchClass[];
  missingPitchClasses: PitchClass[];
  extraPitchClasses: PitchClass[];
  score: number;
}

export interface DerivedChord {
  degreeNumeral: string;
  degreeIndex: number;
  rootPc: PitchClass;
  rootNote: string;
  qualityName: string;
  symbol: string;
  chordTemplateId?: string;
  notes: string[];
  pitchClasses: PitchClass[];
  type: 'triad' | 'seventh';
}

export interface UserPreferences {
  notation: NotationMode;
  volume: number;
  showNoteLabels: boolean;
  showKeyHints: boolean;
  pianoStartOctave: number;
  pianoOctaveCount: number;
  tempoBpm: number;
  favorites: {
    chords: string[];
    scales: string[];
  };
}

export interface KeyHighlight {
  midi: number;
  role: 'root' | 'chord' | 'scale' | 'selected' | 'playing';
  label?: string;
}
