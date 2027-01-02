import { INSTRUMENTS, InstrumentId, instrumentEngine } from '../../services/audio/instrumentEngine';
import { ISOLATED_INSTRUMENT_SAMPLES } from '../../services/audio/instrumentSamples';
import { mod12, parseNoteSpelling, spellNoteByDegree } from '../../theory/notes';
import { PitchClass } from '../../types/theory';
import { MiniGameId } from './xpStreakStore';

export interface ChromaticNoteOption {
  midi: number;
  label: string;
  isBlack: boolean;
}

/**
 * Exact middle-octave (C4 to B4) chromatic notes requested for Guess the Note.
 * Standard sharp labels: C, C#, D, D#, E, F, F#, G, G#, A, A#, B.
 */
export const MIDDLE_OCTAVE_NOTES: readonly ChromaticNoteOption[] = [
  { midi: 60, label: 'C', isBlack: false },
  { midi: 61, label: 'C#', isBlack: true },
  { midi: 62, label: 'D', isBlack: false },
  { midi: 63, label: 'D#', isBlack: true },
  { midi: 64, label: 'E', isBlack: false },
  { midi: 65, label: 'F', isBlack: false },
  { midi: 66, label: 'F#', isBlack: true },
  { midi: 67, label: 'G', isBlack: false },
  { midi: 68, label: 'G#', isBlack: true },
  { midi: 69, label: 'A', isBlack: false },
  { midi: 70, label: 'A#', isBlack: true },
  { midi: 71, label: 'B', isBlack: false },
];

export interface InstrumentQuestion {
  roundId: number;
  correctId: InstrumentId;
  /** Exact verified sample clip chosen for this question so Replay repeats the same recording. */
  sampleUrl: string;
  options: InstrumentId[];
}

export interface NoteQuestion {
  roundId: number;
  correctMidi: number;
  correctLabel: string;
}

export interface GameSessionSnapshot {
  sessionId: string;
  instrumentScore: number;
  instrumentPlayed: number;
  instrumentStreak: number;
  noteScore: number;
  notePlayed: number;
  noteStreak: number;
}

const SESSION_ID_STORAGE_KEY = 'lwk_mini_games_tab_session_id';

/**
 * Returns a unique per-tab session identifier stored strictly in sessionStorage.
 * Because sessionStorage is isolated per browser tab/window/device, two students
 * playing simultaneously never share mutable state or collide.
 */
export function getTabSessionId(): string {
  if (typeof window === 'undefined') return 'ssr-session';
  try {
    const existing = window.sessionStorage.getItem(SESSION_ID_STORAGE_KEY);
    if (existing && existing.length >= 8) return existing;
    const generated =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `sess-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    window.sessionStorage.setItem(SESSION_ID_STORAGE_KEY, generated);
    return generated;
  } catch {
    return `mem-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  }
}

export function getIsolatedStorageKey(gameId: MiniGameId, sessionId: string): string {
  return `lwk_game_${gameId}_${sessionId}`;
}

export interface StoredGameProgress {
  score: number;
  answered: number;
  streak: number;
  bestStreak: number;
}

export function readIsolatedProgress(
  gameId: MiniGameId,
  sessionId: string
): StoredGameProgress {
  if (typeof window === 'undefined') {
    return { score: 0, answered: 0, streak: 0, bestStreak: 0 };
  }
  try {
    const raw = window.sessionStorage.getItem(getIsolatedStorageKey(gameId, sessionId));
    if (!raw) return { score: 0, answered: 0, streak: 0, bestStreak: 0 };
    const parsed = JSON.parse(raw) as Partial<StoredGameProgress>;
    return {
      score: typeof parsed.score === 'number' && Number.isFinite(parsed.score) ? Math.max(0, Math.floor(parsed.score)) : 0,
      answered: typeof parsed.answered === 'number' && Number.isFinite(parsed.answered) ? Math.max(0, Math.floor(parsed.answered)) : 0,
      streak: typeof parsed.streak === 'number' && Number.isFinite(parsed.streak) ? Math.max(0, Math.floor(parsed.streak)) : 0,
      bestStreak: typeof parsed.bestStreak === 'number' && Number.isFinite(parsed.bestStreak) ? Math.max(0, Math.floor(parsed.bestStreak)) : 0,
    };
  } catch {
    return { score: 0, answered: 0, streak: 0, bestStreak: 0 };
  }
}

export function writeIsolatedProgress(
  gameId: MiniGameId,
  sessionId: string,
  progress: StoredGameProgress
): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(
      getIsolatedStorageKey(gameId, sessionId),
      JSON.stringify(progress)
    );
  } catch {
    // Ignore storage quota errors in restricted browsing modes
  }
}

function secureRandomInt(maxExclusive: number): number {
  if (maxExclusive <= 1) return 0;
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const buf = new Uint32Array(1);
    crypto.getRandomValues(buf);
    return buf[0] % maxExclusive;
  }
  return Math.floor(Math.random() * maxExclusive);
}

function shuffleArray<T>(items: readonly T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = secureRandomInt(i + 1);
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

export interface BalancedPositionBag {
  remaining: number[];
  lastPosition: number | null;
}

export function createBalancedPositionBag(): BalancedPositionBag {
  return { remaining: shuffleArray([0, 1, 2, 3]), lastPosition: null };
}

/**
 * Draws the next answer slot (0–3) from a shuffled bag without replacement so
 * every 4 questions place the correct answer in A, B, C, and D exactly once.
 */
export function drawBalancedAnswerPosition(bag: BalancedPositionBag): number {
  if (bag.remaining.length === 0) {
    const refilled = shuffleArray([0, 1, 2, 3]);
    // Avoid immediate back-to-back repeat across bag boundaries when possible
    if (bag.lastPosition !== null && refilled[0] === bag.lastPosition) {
      const swapIdx = 1 + secureRandomInt(refilled.length - 1);
      const tmp = refilled[0];
      refilled[0] = refilled[swapIdx];
      refilled[swapIdx] = tmp;
    }
    bag.remaining = refilled;
  }
  const next = bag.remaining.shift() ?? secureRandomInt(4);
  bag.lastPosition = next;
  return next;
}

export interface CreateInstrumentQuestionOptions {
  previousSampleUrl?: string | null;
  /** Optional balanced slot (0–3) for placing the correct answer. */
  targetPosition?: number;
  /** Optional bag mutated cleanly within the caller's session to guarantee even A/B/C/D spread. */
  positionBag?: BalancedPositionBag;
}

/**
 * Generates a fresh Guess the Instrument question with:
 * - Only instruments that have at least one verified sample recording
 * - Exactly 4 unique options
 * - Never repeating the immediately preceding correct instrument
 * - Balanced correct-answer placement across all 4 option positions (0–3)
 * - Random sample variation selection avoiding back-to-back clip repeats
 */
export function createInstrumentQuestion(
  roundId: number,
  previousInstrumentId: InstrumentId | null,
  opts?: CreateInstrumentQuestionOptions
): InstrumentQuestion {
  const playable = INSTRUMENTS.filter((item) => instrumentEngine.getSampleUrls(item.id).length > 0);
  const candidates = playable.filter((item) => item.id !== previousInstrumentId);
  const pool = candidates.length > 0 ? candidates : playable;
  const chosen = pool[secureRandomInt(pool.length)] ?? playable[0];

  const activeSamples = instrumentEngine.getSampleUrls(chosen.id);
  const isolatedSubset = (ISOLATED_INSTRUMENT_SAMPLES[chosen.id] ?? []).filter((url) =>
    activeSamples.includes(url)
  );
  // Prefer isolated recordings ~60% of the time when available while keeping full loop variety
  const preferredPool =
    isolatedSubset.length > 0 && secureRandomInt(10) < 6 ? isolatedSubset : activeSamples;
  const sampleCandidates = preferredPool.filter((url) => url !== opts?.previousSampleUrl);
  const samplePool = sampleCandidates.length > 0 ? sampleCandidates : activeSamples;
  const sampleUrl = samplePool[secureRandomInt(samplePool.length)] ?? activeSamples[0];

  const distractors = shuffleArray(
    playable.filter((item) => item.id !== chosen.id).map((item) => item.id)
  ).slice(0, 3);

  const rawPos =
    typeof opts?.targetPosition === 'number'
      ? opts.targetPosition
      : opts?.positionBag
      ? drawBalancedAnswerPosition(opts.positionBag)
      : secureRandomInt(4);
  const targetPos = Math.max(0, Math.min(3, Math.floor(rawPos)));

  const options = [...distractors];
  options.splice(targetPos, 0, chosen.id);

  return {
    roundId,
    correctId: chosen.id,
    sampleUrl,
    options,
  };
}

/**
 * Generates a fresh Guess the Note question from C4 (60) to B4 (71).
 * Never repeats the immediately preceding note.
 */
export function createNoteQuestion(
  roundId: number,
  previousMidi: number | null
): NoteQuestion {
  const candidates = MIDDLE_OCTAVE_NOTES.filter((note) => note.midi !== previousMidi);
  const chosen = candidates[secureRandomInt(candidates.length)] ?? MIDDLE_OCTAVE_NOTES[0];
  return {
    roundId,
    correctMidi: chosen.midi,
    correctLabel: chosen.label,
  };
}

/* ============================================================================
 * 3. MAJOR OR MINOR?
 * ============================================================================ */

export type TriadQuality = 'major' | 'minor';

export interface MajorMinorQuestion {
  roundId: number;
  rootPc: PitchClass;
  rootName: string;
  quality: TriadQuality;
  chordLabel: string;
  midiNotes: number[];
  noteNames: string[];
}

const CHROMATIC_ROOT_SPELLING: readonly string[] = [
  'C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B',
];

const MINOR_FRIENDLY_ROOT_SPELLING: readonly string[] = [
  'C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B',
];

export interface RootCycleBag {
  remaining: PitchClass[];
  lastRoot: PitchClass | null;
}

export function createRootCycleBag(): RootCycleBag {
  return {
    remaining: shuffleArray<PitchClass>([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]),
    lastRoot: null,
  };
}

function drawNextRoot(bag?: RootCycleBag, avoidPc?: PitchClass | null): PitchClass {
  if (!bag) {
    const pool = ([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] as PitchClass[]).filter(
      (pc) => pc !== avoidPc
    );
    return pool[secureRandomInt(pool.length)] ?? 0;
  }
  if (bag.remaining.length === 0) {
    const refilled = shuffleArray<PitchClass>([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    if (bag.lastRoot !== null && refilled[0] === bag.lastRoot) {
      const swapIdx = 1 + secureRandomInt(refilled.length - 1);
      const tmp = refilled[0];
      refilled[0] = refilled[swapIdx];
      refilled[swapIdx] = tmp;
    }
    bag.remaining = refilled;
  }
  const next = bag.remaining.shift() ?? 0;
  bag.lastRoot = next;
  return next;
}

function rootToChordBaseMidi(rootPc: PitchClass): number {
  // Keep every chord warm and clear in the central piano register (G3..F#4 base)
  return rootPc >= 7 ? 48 + rootPc : 60 + rootPc;
}

export function createMajorMinorQuestion(
  roundId: number,
  previous?: { rootPc: PitchClass; quality: TriadQuality } | null,
  rootBag?: RootCycleBag
): MajorMinorQuestion {
  const rootPc = drawNextRoot(rootBag, previous?.rootPc ?? null);
  const quality: TriadQuality = secureRandomInt(2) === 0 ? 'major' : 'minor';
  const rootName =
    quality === 'major' ? CHROMATIC_ROOT_SPELLING[rootPc] : MINOR_FRIENDLY_ROOT_SPELLING[rootPc];
  const intervals = quality === 'major' ? [0, 4, 7] : [0, 3, 7];
  const degrees = quality === 'major' ? ['1', '3', '5'] : ['1', 'b3', '5'];
  const notationPref = rootName.includes('b') ? 'flat' : 'sharp';
  const baseMidi = rootToChordBaseMidi(rootPc);
  const midiNotes = intervals.map((semitones) => baseMidi + semitones);
  const noteNames = intervals.map((semitones, idx) =>
    spellNoteByDegree(rootName, semitones, degrees[idx], notationPref)
  );
  return {
    roundId,
    rootPc,
    rootName,
    quality,
    chordLabel: `${rootName} ${quality === 'major' ? 'Major' : 'Minor'}`,
    midiNotes,
    noteNames,
  };
}

/* ============================================================================
 * 4. FIND THE KEY (with accurate enharmonic equivalence)
 * ============================================================================ */

export const FIND_THE_KEY_TIME_LIMIT_SEC = 10;

export interface EnharmonicNoteSpec {
  spelling: string;
  pc: PitchClass;
  canonicalName: string;
  isEnharmonicUnusual: boolean;
}

const RAW_ENHARMONIC_SPELLINGS: readonly {
  spelling: string;
  canonicalName: string;
  unusual?: boolean;
}[] = [
  { spelling: 'C', canonicalName: 'C' },
  { spelling: 'B#', canonicalName: 'C', unusual: true },
  { spelling: 'C#', canonicalName: 'C# / Db' },
  { spelling: 'Db', canonicalName: 'C# / Db' },
  { spelling: 'D', canonicalName: 'D' },
  { spelling: 'D#', canonicalName: 'D# / Eb' },
  { spelling: 'Eb', canonicalName: 'D# / Eb' },
  { spelling: 'E', canonicalName: 'E' },
  { spelling: 'Fb', canonicalName: 'E', unusual: true },
  { spelling: 'F', canonicalName: 'F' },
  { spelling: 'E#', canonicalName: 'F', unusual: true },
  { spelling: 'F#', canonicalName: 'F# / Gb' },
  { spelling: 'Gb', canonicalName: 'F# / Gb' },
  { spelling: 'G', canonicalName: 'G' },
  { spelling: 'G#', canonicalName: 'G# / Ab' },
  { spelling: 'Ab', canonicalName: 'G# / Ab' },
  { spelling: 'A', canonicalName: 'A' },
  { spelling: 'A#', canonicalName: 'A# / Bb' },
  { spelling: 'Bb', canonicalName: 'A# / Bb' },
  { spelling: 'B', canonicalName: 'B' },
  { spelling: 'Cb', canonicalName: 'B', unusual: true },
];

export const ENHARMONIC_NOTE_POOL: readonly EnharmonicNoteSpec[] = RAW_ENHARMONIC_SPELLINGS.map(
  (item) => ({
    spelling: item.spelling,
    pc: parseNoteSpelling(item.spelling).pc,
    canonicalName: item.canonicalName,
    isEnharmonicUnusual: Boolean(item.unusual),
  })
);

export interface FindKeyQuestion {
  roundId: number;
  spelling: string;
  targetPc: PitchClass;
  canonicalName: string;
  isEnharmonicUnusual: boolean;
}

export function isEnharmonicMatch(selectedPc: number, targetPc: number): boolean {
  return mod12(selectedPc) === mod12(targetPc);
}

/**
 * Generates a Find the Key question covering all 12 chromatic pitch classes
 * and mixing sharps, flats, and theoretical enharmonic spellings (E#, Fb, B#, Cb).
 */
export function createFindKeyQuestion(
  roundId: number,
  previous?: { targetPc: PitchClass; spelling: string } | null
): FindKeyQuestion {
  const candidates = ENHARMONIC_NOTE_POOL.filter(
    (entry) =>
      entry.spelling !== previous?.spelling &&
      entry.pc !== previous?.targetPc
  );
  const pool = candidates.length > 0 ? candidates : ENHARMONIC_NOTE_POOL;
  const chosen = pool[secureRandomInt(pool.length)] ?? ENHARMONIC_NOTE_POOL[0];
  return {
    roundId,
    spelling: chosen.spelling,
    targetPc: chosen.pc,
    canonicalName: chosen.canonicalName,
    isEnharmonicUnusual: chosen.isEnharmonicUnusual,
  };
}

/* ============================================================================
 * 5. BUILD THE CHORD (Major & Minor triads across all 12 keys & 3 inversions)
 * ============================================================================ */

export type BuildChordTypeId = 'maj' | 'min';
export type TriadInversionId = 0 | 1 | 2;

export interface BuildChordFormula {
  id: BuildChordTypeId;
  suffix: string;
  label: string;
  formulaLabel: string;
  intervals: readonly [number, number, number];
  degrees: readonly [string, string, string];
  tier: 1;
}

export interface TriadInversionSpec {
  id: TriadInversionId;
  name: 'Root Position' | 'First Inversion' | 'Second Inversion';
  shortLabel: 'Root' | '1st Inv.' | '2nd Inv.';
  degreeOrderMajor: '1 – 3 – 5' | '3 – 5 – 1' | '5 – 1 – 3';
  degreeOrderMinor: '1 – b3 – 5' | 'b3 – 5 – 1' | '5 – 1 – b3';
}

export const TRIAD_INVERSIONS: readonly TriadInversionSpec[] = [
  {
    id: 0,
    name: 'Root Position',
    shortLabel: 'Root',
    degreeOrderMajor: '1 – 3 – 5',
    degreeOrderMinor: '1 – b3 – 5',
  },
  {
    id: 1,
    name: 'First Inversion',
    shortLabel: '1st Inv.',
    degreeOrderMajor: '3 – 5 – 1',
    degreeOrderMinor: 'b3 – 5 – 1',
  },
  {
    id: 2,
    name: 'Second Inversion',
    shortLabel: '2nd Inv.',
    degreeOrderMajor: '5 – 1 – 3',
    degreeOrderMinor: '5 – 1 – b3',
  },
];

/** Strictly Major and Minor triads only (no 7th, dim, aug, sus, or extended chords). */
export const BUILD_CHORD_FORMULAS: readonly BuildChordFormula[] = [
  {
    id: 'maj',
    suffix: ' Major',
    label: 'Major Triad',
    formulaLabel: '1 – 3 – 5',
    intervals: [0, 4, 7],
    degrees: ['1', '3', '5'],
    tier: 1,
  },
  {
    id: 'min',
    suffix: ' Minor',
    label: 'Minor Triad',
    formulaLabel: '1 – b3 – 5',
    intervals: [0, 3, 7],
    degrees: ['1', 'b3', '5'],
    tier: 1,
  },
];

/** All 12 chromatic pitch classes with both sharp and flat chord root spellings. */
const BUILD_CHORD_ROOT_SPELLINGS: Readonly<Record<PitchClass, readonly string[]>> = {
  0: ['C'],
  1: ['C#', 'Db'],
  2: ['D'],
  3: ['D#', 'Eb'],
  4: ['E'],
  5: ['F'],
  6: ['F#', 'Gb'],
  7: ['G'],
  8: ['G#', 'Ab'],
  9: ['A'],
  10: ['A#', 'Bb'],
  11: ['B'],
};

export interface BuildChordQuestion {
  roundId: number;
  chordName: string;
  rootPc: PitchClass;
  rootName: string;
  type: BuildChordFormula;
  inversion: TriadInversionSpec;
  orderFormulaLabel: string;
  /** Pitch classes in exact ascending inversion order (bass -> middle -> top). */
  orderedPcs: [PitchClass, PitchClass, PitchClass];
  /** Target pitch-class set (root, third, fifth) for enharmonic checks. */
  targetPcs: [PitchClass, PitchClass, PitchClass];
  /** Note spellings ordered to match orderedPcs / midiNotes (bass -> middle -> top). */
  noteNames: [string, string, string];
  /** Root-position degree index ('1' | '3'/'b3' | '5') matching each slot of midiNotes. */
  orderedDegrees: [string, string, string];
  /** Example close-voiced MIDI notes centered warmly on the piano (inside C3..G5). */
  midiNotes: [number, number, number];
}

export type ChordCheckReason =
  | 'correct'
  | 'incomplete'
  | 'too_many'
  | 'wrong_notes'
  | 'wrong_inversion'
  | 'open_voicing';

export interface ChordCheckResult {
  isCorrect: boolean;
  reason: ChordCheckReason;
  missingPcs: PitchClass[];
  extraPcs: PitchClass[];
  matchedPcs: PitchClass[];
  detectedInversionName: string | null;
}

/** Rotates a root-position triad [r, 3, 5] into Root / 1st / 2nd inversion with exact close voicing. */
function buildInversionVoicing(
  rootPc: PitchClass,
  formula: BuildChordFormula,
  inversionId: TriadInversionId,
  rootName: string
): {
  orderedPcs: [PitchClass, PitchClass, PitchClass];
  orderedDegrees: [string, string, string];
  noteNames: [string, string, string];
  midiNotes: [number, number, number];
} {
  const notationPref = rootName.includes('b') ? 'flat' : 'sharp';
  const rootPcs: [PitchClass, PitchClass, PitchClass] = [
    mod12(rootPc + formula.intervals[0]),
    mod12(rootPc + formula.intervals[1]),
    mod12(rootPc + formula.intervals[2]),
  ];
  const rootSpelled: [string, string, string] = [
    spellNoteByDegree(rootName, formula.intervals[0], formula.degrees[0], notationPref),
    spellNoteByDegree(rootName, formula.intervals[1], formula.degrees[1], notationPref),
    spellNoteByDegree(rootName, formula.intervals[2], formula.degrees[2], notationPref),
  ];

  // Rotate intervals cleanly into close position starting at octave offset 0
  const baseOffsets: number[] =
    inversionId === 0
      ? [formula.intervals[0], formula.intervals[1], formula.intervals[2]]
      : inversionId === 1
      ? [formula.intervals[1], formula.intervals[2], formula.intervals[0] + 12]
      : [formula.intervals[2], formula.intervals[0] + 12, formula.intervals[1] + 12];

  const indices: [number, number, number] =
    inversionId === 0 ? [0, 1, 2] : inversionId === 1 ? [1, 2, 0] : [2, 0, 1];

  // Center the bass note cleanly inside [G3 (55), F#4 (66)] so every triad fits inside C3..G5 (48..79)
  const bassPc = mod12(rootPc + baseOffsets[0]);
  const bassMidi = bassPc >= 7 ? 48 + bassPc : 60 + bassPc;
  const rel1 = baseOffsets[1] - baseOffsets[0];
  const rel2 = baseOffsets[2] - baseOffsets[0];

  return {
    orderedPcs: [rootPcs[indices[0]], rootPcs[indices[1]], rootPcs[indices[2]]],
    orderedDegrees: [
      formula.degrees[indices[0]],
      formula.degrees[indices[1]],
      formula.degrees[indices[2]],
    ],
    noteNames: [rootSpelled[indices[0]], rootSpelled[indices[1]], rootSpelled[indices[2]]],
    midiNotes: [bassMidi, bassMidi + rel1, bassMidi + rel2],
  };
}

/**
 * Generates a random Major or Minor triad across all 12 chromatic keys (supporting
 * both sharp and flat root spellings) in Root Position, First Inversion, or Second Inversion.
 */
export function createBuildChordQuestion(
  roundId: number,
  previousKey: string | null,
  rootBag?: RootCycleBag
): BuildChordQuestion {
  let rootPc = drawNextRoot(rootBag);
  let formula = BUILD_CHORD_FORMULAS[secureRandomInt(BUILD_CHORD_FORMULAS.length)]!;
  let inversion = TRIAD_INVERSIONS[secureRandomInt(TRIAD_INVERSIONS.length)]!;
  let spellings = BUILD_CHORD_ROOT_SPELLINGS[rootPc];
  let rootName = spellings[secureRandomInt(spellings.length)] ?? 'C';
  let chordName = `${rootName}${formula.suffix}`;
  let key = `${chordName}|${inversion.id}`;

  if (key === previousKey) {
    inversion = TRIAD_INVERSIONS[(inversion.id + 1) % TRIAD_INVERSIONS.length]!;
    spellings = BUILD_CHORD_ROOT_SPELLINGS[rootPc];
    rootName = spellings[secureRandomInt(spellings.length)] ?? rootName;
    chordName = `${rootName}${formula.suffix}`;
    key = `${chordName}|${inversion.id}`;
  }

  const voicing = buildInversionVoicing(rootPc, formula, inversion.id, rootName);
  const orderFormulaLabel =
    formula.id === 'maj' ? inversion.degreeOrderMajor : inversion.degreeOrderMinor;

  const targetPcs: [PitchClass, PitchClass, PitchClass] = [
    mod12(rootPc + formula.intervals[0]),
    mod12(rootPc + formula.intervals[1]),
    mod12(rootPc + formula.intervals[2]),
  ];

  return {
    roundId,
    chordName,
    rootPc,
    rootName,
    type: formula,
    inversion,
    orderFormulaLabel,
    orderedPcs: voicing.orderedPcs,
    targetPcs,
    noteNames: voicing.noteNames,
    orderedDegrees: voicing.orderedDegrees,
    midiNotes: voicing.midiNotes,
  };
}

/** Checks selected pitch classes (ignoring order) for enharmonic equivalence. */
export function verifyChordSelection(
  selectedPcs: readonly number[],
  targetPcs: readonly number[]
): ChordCheckResult {
  const targetSet = new Set<PitchClass>(targetPcs.map((pc) => mod12(pc)));
  const selectedSet = new Set<PitchClass>(selectedPcs.map((pc) => mod12(pc)));

  const matchedPcs: PitchClass[] = [];
  const missingPcs: PitchClass[] = [];
  const extraPcs: PitchClass[] = [];

  targetSet.forEach((pc) => {
    if (selectedSet.has(pc)) {
      matchedPcs.push(pc);
    } else {
      missingPcs.push(pc);
    }
  });

  selectedSet.forEach((pc) => {
    if (!targetSet.has(pc)) {
      extraPcs.push(pc);
    }
  });

  const isMatch = missingPcs.length === 0 && extraPcs.length === 0;
  return {
    isCorrect: isMatch,
    reason: isMatch ? 'correct' : 'wrong_notes',
    missingPcs,
    extraPcs,
    matchedPcs,
    detectedInversionName: null,
  };
}

/**
 * Strictly verifies a Major/Minor triad selection on the virtual piano:
 * 1. Exactly 3 piano keys must be selected (no missing or extra/doubled notes).
 * 2. Pitch classes must match exactly (enharmonic piano keys always accepted).
 * 3. Ascending order from lowest to highest MIDI note MUST match the required
 *    inversion (1–3–5, 3–5–1, or 5–1–3) in close position (span < 12 semitones).
 */
export function verifyChordInversionSelection(
  selectedMidis: readonly number[],
  question: BuildChordQuestion
): ChordCheckResult {
  const sorted = [...selectedMidis].sort((a, b) => a - b);
  const baseCheck = verifyChordSelection(
    sorted.map((m) => mod12(m)),
    question.targetPcs
  );

  if (sorted.length < 3 && baseCheck.extraPcs.length === 0) {
    return {
      ...baseCheck,
      isCorrect: false,
      reason: 'incomplete',
    };
  }

  if (sorted.length > 3) {
    return {
      ...baseCheck,
      isCorrect: false,
      reason: 'too_many',
    };
  }

  if (baseCheck.missingPcs.length > 0 || baseCheck.extraPcs.length > 0) {
    return {
      ...baseCheck,
      isCorrect: false,
      reason: 'wrong_notes',
    };
  }

  const [lowMidi, midMidi, highMidi] = sorted as [number, number, number];
  const lowPc = mod12(lowMidi);
  const midPc = mod12(midMidi);
  const highPc = mod12(highMidi);
  const [rootPc, thirdPc, fifthPc] = question.targetPcs;

  // Detect which inversion the student actually built
  let detectedInversionName: string | null = null;
  if (lowPc === rootPc && midPc === thirdPc && highPc === fifthPc) {
    detectedInversionName = 'Root Position';
  } else if (lowPc === thirdPc && midPc === fifthPc && highPc === rootPc) {
    detectedInversionName = 'First Inversion';
  } else if (lowPc === fifthPc && midPc === rootPc && highPc === thirdPc) {
    detectedInversionName = 'Second Inversion';
  }

  const [exp0, exp1, exp2] = question.orderedPcs;
  const orderMatches = lowPc === exp0 && midPc === exp1 && highPc === exp2;
  const isCloseVoiced = highMidi - lowMidi < 12;

  if (orderMatches && isCloseVoiced) {
    return {
      ...baseCheck,
      isCorrect: true,
      reason: 'correct',
      detectedInversionName: question.inversion.name,
    };
  }

  if (orderMatches && !isCloseVoiced) {
    return {
      ...baseCheck,
      isCorrect: false,
      reason: 'open_voicing',
      detectedInversionName: `${question.inversion.name} (open spacing)`,
    };
  }

  return {
    ...baseCheck,
    isCorrect: false,
    reason: 'wrong_inversion',
    detectedInversionName,
  };
}
