/**
 * Theoretically verified scale possibility & ranking engine for Key Finder.
 *
 * Strictly independent from audio key detection: consumes the Key Finder result
 * (rootPc, mode, normalized chroma) and the live Firestore-hydrated SCALE_TEMPLATES
 * catalog without ever modifying or overriding the detected key.
 *
 * Strictly distinguishes:
 *  - Diatonic primary scale & pentatonic subset
 *  - Relative major/minor & all 6 relative diatonic modes (exact same pitch-class set)
 *  - Minor-key harmonic & melodic variants (for minor keys)
 *  - Parallel minor-derived / parallel modes (same tonic, altered notes — NOT diatonic!)
 *  - Borrowed & chromatic/blues/advanced alternatives
 *
 * Zero hardcoded keys, zero duplicate pitch-class sets, mathematically verified
 * intervals, formulas, note spellings, and parent-scale relationships for all 24 keys.
 */

import { chooseRootSpelling, mod12, spellNoteByDegree } from '../../theory/notes';
import { SCALE_TEMPLATES } from '../../theory/scales';
import { NotationMode, PitchClass, ScaleTemplate } from '../../types/theory';

export type ScaleCompatibility =
  | 'diatonic'
  | 'relative-mode'
  | 'harmonic-minor'
  | 'melodic-minor'
  | 'parallel-mode'
  | 'parallel-minor-derived'
  | 'borrowed'
  | 'chromatic';

export interface ScaleSuggestion {
  scaleId: string;
  rootPc: PitchClass;
  templateId: string;
  name: string;
  family: string;
  category: 'primary' | 'harmonic' | 'modal' | 'advanced';
  matchScore: number; // 0..99
  inScaleEnergyPct: number; // 0..100
  characteristicOffset?: number;
  characteristicLabel?: string;
  characteristicStrength?: number;
  description: string;
  // Verified theoretical metadata
  intervals?: number[];
  formula?: string[];
  compatibility?: ScaleCompatibility;
  compatibilityLabel?: string;
  relationshipGroup?: 'primary' | 'relative' | 'harmonic-parallel' | 'advanced';
  outOfKeyCount?: number;
  outOfKeyOffsets?: number[];
  parentScaleRootPc?: PitchClass;
  parentScaleId?: string;
  parentScaleTemplateId?: string;
  parentScaleName?: string;
  modeDegree?: number;
  characteristicOffsets?: number[];
  characteristicDetected?: boolean;
  characteristicRatio?: number;
}

interface CharacteristicCheckSpec {
  offset: number;
  /** Diatonic semitone offset relative to scale root that this tone replaces (undefined for additive tones). */
  replacesOffset?: number;
  label: string;
}

interface CandidateSpec {
  id: string;
  /** Root offset in semitones relative to the DETECTED KEY tonic (0 for tonic/parallel, 2/4/5/7/9/11 for relative modes). */
  rootOffsetFromKey: number;
  category: ScaleSuggestion['category'];
  compatibility: ScaleCompatibility;
  compatibilityLabel: string;
  relationshipGroup: NonNullable<ScaleSuggestion['relationshipGroup']>;
  /** Always shown for the detected key as part of the complete theoretical map. */
  isCore: boolean;
  /** Optional display alias suffix (e.g. "Ionian" or "Aeolian") so users see both standard names without duplication. */
  displaySuffix?: string;
  /** Fixed theoretical priority order within a tie. */
  priority: number;
  checks: CharacteristicCheckSpec[];
  note: string;
}

const MAJOR_KEY_INTERVALS: readonly number[] = [0, 2, 4, 5, 7, 9, 11];
const MINOR_KEY_INTERVALS: readonly number[] = [0, 2, 3, 5, 7, 8, 10];

// Key-agnostic theoretical map for ANY detected Major key (tonic offset 0).
const MAJOR_KEY_CANDIDATES: readonly CandidateSpec[] = [
  // --- PRIMARY (DIATONIC) ---
  {
    id: 'major',
    rootOffsetFromKey: 0,
    category: 'primary',
    compatibility: 'diatonic',
    compatibilityLabel: 'Diatonic · Primary',
    relationshipGroup: 'primary',
    displaySuffix: 'Ionian',
    isCore: true,
    priority: 100,
    checks: [],
    note: 'Primary diatonic major (Ionian) scale matching the detected tonic.',
  },
  {
    id: 'major_pentatonic',
    rootOffsetFromKey: 0,
    category: 'primary',
    compatibility: 'diatonic',
    compatibilityLabel: 'Diatonic subset',
    relationshipGroup: 'primary',
    isCore: true,
    priority: 95,
    checks: [],
    note: 'Five-note diatonic major subset omitting the 4th and 7th degrees.',
  },

  // --- RELATIVE MINOR & ALL 6 RELATIVE MODES (EXACT SAME 7 PITCH CLASSES!) ---
  {
    id: 'natural_minor',
    rootOffsetFromKey: 9,
    category: 'modal',
    compatibility: 'relative-mode',
    compatibilityLabel: 'Relative minor (6th mode)',
    relationshipGroup: 'relative',
    displaySuffix: 'Aeolian',
    isCore: true,
    priority: 90,
    checks: [],
    note: 'Relative natural minor sharing the exact same key signature and all 7 notes.',
  },
  {
    id: 'minor_pentatonic',
    rootOffsetFromKey: 9,
    category: 'primary',
    compatibility: 'relative-mode',
    compatibilityLabel: 'Relative minor subset',
    relationshipGroup: 'relative',
    isCore: true,
    priority: 82,
    checks: [],
    note: 'Five-note relative minor pentatonic fully contained in the detected major key.',
  },
  {
    id: 'dorian',
    rootOffsetFromKey: 2,
    category: 'modal',
    compatibility: 'relative-mode',
    compatibilityLabel: 'Relative mode (2nd)',
    relationshipGroup: 'relative',
    isCore: true,
    priority: 80,
    checks: [],
    note: '2nd relative mode built on the ii degree; exact same notes as the parent major scale.',
  },
  {
    id: 'phrygian',
    rootOffsetFromKey: 4,
    category: 'modal',
    compatibility: 'relative-mode',
    compatibilityLabel: 'Relative mode (3rd)',
    relationshipGroup: 'relative',
    isCore: true,
    priority: 79,
    checks: [],
    note: '3rd relative mode built on the iii degree; exact same notes as the parent major scale.',
  },
  {
    id: 'lydian',
    rootOffsetFromKey: 5,
    category: 'modal',
    compatibility: 'relative-mode',
    compatibilityLabel: 'Relative mode (4th)',
    relationshipGroup: 'relative',
    isCore: true,
    priority: 78,
    checks: [],
    note: '4th relative mode built on the IV degree; exact same notes as the parent major scale.',
  },
  {
    id: 'mixolydian',
    rootOffsetFromKey: 7,
    category: 'modal',
    compatibility: 'relative-mode',
    compatibilityLabel: 'Relative mode (5th)',
    relationshipGroup: 'relative',
    isCore: true,
    priority: 77,
    checks: [],
    note: '5th relative mode built on the V degree; exact same notes as the parent major scale.',
  },
  {
    id: 'locrian',
    rootOffsetFromKey: 11,
    category: 'modal',
    compatibility: 'relative-mode',
    compatibilityLabel: 'Relative mode (7th)',
    relationshipGroup: 'relative',
    isCore: true,
    priority: 74,
    checks: [],
    note: '7th relative mode built on the vii° degree; exact same notes as the parent major scale.',
  },

  // --- PARALLEL MINOR-DERIVED & PARALLEL MODES (SAME TONIC, ALTERED NOTES — NOT DIATONIC!) ---
  {
    id: 'harmonic_minor',
    rootOffsetFromKey: 0,
    category: 'harmonic',
    compatibility: 'parallel-minor-derived',
    compatibilityLabel: 'Parallel minor-derived',
    relationshipGroup: 'harmonic-parallel',
    isCore: true,
    priority: 64,
    checks: [
      { offset: 3, replacesOffset: 4, label: 'Minor 3rd' },
      { offset: 8, replacesOffset: 9, label: 'Minor 6th' },
    ],
    note: 'Parallel minor-derived scale (b3, b6); NOT a diatonic mode of the major key.',
  },
  {
    id: 'melodic_minor',
    rootOffsetFromKey: 0,
    category: 'harmonic',
    compatibility: 'parallel-minor-derived',
    compatibilityLabel: 'Parallel minor-derived',
    relationshipGroup: 'harmonic-parallel',
    isCore: true,
    priority: 62,
    checks: [{ offset: 3, replacesOffset: 4, label: 'Minor 3rd' }],
    note: 'Parallel minor-derived scale (b3); NOT a diatonic mode of the major key.',
  },
  {
    id: 'harmonic_major',
    rootOffsetFromKey: 0,
    category: 'harmonic',
    compatibility: 'borrowed',
    compatibilityLabel: 'Borrowed (b6)',
    relationshipGroup: 'harmonic-parallel',
    isCore: true,
    priority: 60,
    checks: [{ offset: 8, replacesOffset: 9, label: 'Minor 6th' }],
    note: 'Major scale borrowing a lowered b6 from the parallel minor key.',
  },
  {
    id: 'lydian',
    rootOffsetFromKey: 0,
    category: 'modal',
    compatibility: 'parallel-mode',
    compatibilityLabel: 'Parallel mode (#4)',
    relationshipGroup: 'harmonic-parallel',
    isCore: true,
    priority: 58,
    checks: [{ offset: 6, replacesOffset: 5, label: 'Raised 4th' }],
    note: 'Parallel mode on the same tonic raising the 4th (#4); borrowed from the dominant major.',
  },
  {
    id: 'mixolydian',
    rootOffsetFromKey: 0,
    category: 'modal',
    compatibility: 'parallel-mode',
    compatibilityLabel: 'Parallel mode (b7)',
    relationshipGroup: 'harmonic-parallel',
    isCore: true,
    priority: 57,
    checks: [{ offset: 10, replacesOffset: 11, label: 'Minor 7th' }],
    note: 'Parallel mode on the same tonic lowering the 7th (b7); borrowed from the subdominant major.',
  },

  // --- BLUES, CHROMATIC & AUDIO-EVIDENCED ADVANCED ---
  {
    id: 'major_blues',
    rootOffsetFromKey: 0,
    category: 'advanced',
    compatibility: 'chromatic',
    compatibilityLabel: 'Chromatic (b3 blue note)',
    relationshipGroup: 'advanced',
    isCore: true,
    priority: 48,
    checks: [{ offset: 3, label: 'Blue note (b3)' }],
    note: 'Major pentatonic with an added chromatic b3 blue note.',
  },
  {
    id: 'minor_blues',
    rootOffsetFromKey: 9,
    category: 'advanced',
    compatibility: 'chromatic',
    compatibilityLabel: 'Relative blues (b5)',
    relationshipGroup: 'advanced',
    isCore: true,
    priority: 46,
    checks: [{ offset: 6, label: 'Blue note (b5)' }],
    note: 'Relative minor pentatonic with an added chromatic b5/#4 blue note.',
  },
  {
    id: 'lydian_dominant',
    rootOffsetFromKey: 0,
    category: 'advanced',
    compatibility: 'borrowed',
    compatibilityLabel: 'Borrowed (#4, b7)',
    relationshipGroup: 'advanced',
    isCore: false,
    priority: 44,
    checks: [
      { offset: 6, replacesOffset: 5, label: 'Raised 4th' },
      { offset: 10, replacesOffset: 11, label: 'Minor 7th' },
    ],
    note: 'Combines Lydian #4 and Mixolydian b7 (4th mode of melodic minor).',
  },
  {
    id: 'mixolydian_b6',
    rootOffsetFromKey: 0,
    category: 'advanced',
    compatibility: 'borrowed',
    compatibilityLabel: 'Borrowed (b6, b7)',
    relationshipGroup: 'advanced',
    isCore: false,
    priority: 43,
    checks: [
      { offset: 8, replacesOffset: 9, label: 'Minor 6th' },
      { offset: 10, replacesOffset: 11, label: 'Minor 7th' },
    ],
    note: 'Major lower half with minor upper half (5th mode of melodic minor).',
  },
  {
    id: 'bebop_major',
    rootOffsetFromKey: 0,
    category: 'advanced',
    compatibility: 'chromatic',
    compatibilityLabel: 'Chromatic passing',
    relationshipGroup: 'advanced',
    isCore: false,
    priority: 40,
    checks: [{ offset: 8, label: 'Passing #5/b6' }],
    note: 'Major scale adding a chromatic passing tone between 5 and 6.',
  },
  {
    id: 'bebop_dominant',
    rootOffsetFromKey: 0,
    category: 'advanced',
    compatibility: 'chromatic',
    compatibilityLabel: 'Chromatic passing',
    relationshipGroup: 'advanced',
    isCore: false,
    priority: 39,
    checks: [{ offset: 10, label: 'Passing b7' }],
    note: 'Major/Mixolydian hybrid containing both b7 and major 7.',
  },
];

// Key-agnostic theoretical map for ANY detected Minor key (tonic offset 0, relative major offset +3).
const MINOR_KEY_CANDIDATES: readonly CandidateSpec[] = [
  // --- PRIMARY (DIATONIC) ---
  {
    id: 'natural_minor',
    rootOffsetFromKey: 0,
    category: 'primary',
    compatibility: 'diatonic',
    compatibilityLabel: 'Diatonic · Primary',
    relationshipGroup: 'primary',
    displaySuffix: 'Aeolian',
    isCore: true,
    priority: 100,
    checks: [],
    note: 'Primary diatonic natural minor (Aeolian) scale matching the detected tonic.',
  },
  {
    id: 'minor_pentatonic',
    rootOffsetFromKey: 0,
    category: 'primary',
    compatibility: 'diatonic',
    compatibilityLabel: 'Diatonic subset',
    relationshipGroup: 'primary',
    isCore: true,
    priority: 95,
    checks: [],
    note: 'Five-note diatonic minor subset omitting the 2nd and b6 degrees.',
  },

  // --- HARMONIC & MELODIC MINOR (SAME TONIC, CORE MINOR VARIANTS) ---
  {
    id: 'harmonic_minor',
    rootOffsetFromKey: 0,
    category: 'harmonic',
    compatibility: 'harmonic-minor',
    compatibilityLabel: 'Harmonic minor',
    relationshipGroup: 'harmonic-parallel',
    isCore: true,
    priority: 92,
    checks: [{ offset: 11, replacesOffset: 10, label: 'Raised 7th' }],
    note: 'Minor scale raising the 7th degree to create a leading tone for V–i cadences.',
  },
  {
    id: 'melodic_minor',
    rootOffsetFromKey: 0,
    category: 'harmonic',
    compatibility: 'melodic-minor',
    compatibilityLabel: 'Melodic minor',
    relationshipGroup: 'harmonic-parallel',
    isCore: true,
    priority: 90,
    checks: [
      { offset: 9, replacesOffset: 8, label: 'Major 6th' },
      { offset: 11, replacesOffset: 10, label: 'Raised 7th' },
    ],
    note: 'Ascending minor scale raising both the 6th and 7th degrees.',
  },

  // --- RELATIVE MAJOR & ALL 6 RELATIVE MODES (EXACT SAME 7 PITCH CLASSES!) ---
  {
    id: 'major',
    rootOffsetFromKey: 3,
    category: 'modal',
    compatibility: 'relative-mode',
    compatibilityLabel: 'Relative major (1st mode)',
    relationshipGroup: 'relative',
    displaySuffix: 'Ionian',
    isCore: true,
    priority: 88,
    checks: [],
    note: 'Relative major sharing the exact same key signature and all 7 notes.',
  },
  {
    id: 'major_pentatonic',
    rootOffsetFromKey: 3,
    category: 'primary',
    compatibility: 'relative-mode',
    compatibilityLabel: 'Relative major subset',
    relationshipGroup: 'relative',
    isCore: true,
    priority: 82,
    checks: [],
    note: 'Five-note relative major pentatonic fully contained in the detected minor key.',
  },
  {
    id: 'dorian',
    rootOffsetFromKey: 5,
    category: 'modal',
    compatibility: 'relative-mode',
    compatibilityLabel: 'Relative mode (2nd)',
    relationshipGroup: 'relative',
    isCore: true,
    priority: 80,
    checks: [],
    note: '2nd mode of the relative major; exact same pitch collection as natural minor.',
  },
  {
    id: 'phrygian',
    rootOffsetFromKey: 7,
    category: 'modal',
    compatibility: 'relative-mode',
    compatibilityLabel: 'Relative mode (3rd)',
    relationshipGroup: 'relative',
    isCore: true,
    priority: 79,
    checks: [],
    note: '3rd mode of the relative major; exact same pitch collection as natural minor.',
  },
  {
    id: 'lydian',
    rootOffsetFromKey: 8,
    category: 'modal',
    compatibility: 'relative-mode',
    compatibilityLabel: 'Relative mode (4th)',
    relationshipGroup: 'relative',
    isCore: true,
    priority: 78,
    checks: [],
    note: '4th mode of the relative major; exact same pitch collection as natural minor.',
  },
  {
    id: 'mixolydian',
    rootOffsetFromKey: 10,
    category: 'modal',
    compatibility: 'relative-mode',
    compatibilityLabel: 'Relative mode (5th)',
    relationshipGroup: 'relative',
    isCore: true,
    priority: 77,
    checks: [],
    note: '5th mode of the relative major; exact same pitch collection as natural minor.',
  },
  {
    id: 'locrian',
    rootOffsetFromKey: 2,
    category: 'modal',
    compatibility: 'relative-mode',
    compatibilityLabel: 'Relative mode (7th)',
    relationshipGroup: 'relative',
    isCore: true,
    priority: 74,
    checks: [],
    note: '7th mode of the relative major; exact same pitch collection as natural minor.',
  },

  // --- PARALLEL MODES ON SAME TONIC (NOT DIATONIC TO NATURAL MINOR!) ---
  {
    id: 'dorian',
    rootOffsetFromKey: 0,
    category: 'modal',
    compatibility: 'parallel-mode',
    compatibilityLabel: 'Parallel mode (6)',
    relationshipGroup: 'harmonic-parallel',
    isCore: true,
    priority: 62,
    checks: [{ offset: 9, replacesOffset: 8, label: 'Major 6th' }],
    note: 'Parallel minor mode raising the 6th degree while keeping b7.',
  },
  {
    id: 'phrygian',
    rootOffsetFromKey: 0,
    category: 'modal',
    compatibility: 'parallel-mode',
    compatibilityLabel: 'Parallel mode (b2)',
    relationshipGroup: 'harmonic-parallel',
    isCore: true,
    priority: 60,
    checks: [{ offset: 1, replacesOffset: 2, label: 'Minor 2nd' }],
    note: 'Parallel minor mode lowering the 2nd degree (b2).',
  },

  // --- BLUES, CHROMATIC & AUDIO-EVIDENCED ADVANCED ---
  {
    id: 'minor_blues',
    rootOffsetFromKey: 0,
    category: 'advanced',
    compatibility: 'chromatic',
    compatibilityLabel: 'Chromatic (b5 blue note)',
    relationshipGroup: 'advanced',
    isCore: true,
    priority: 48,
    checks: [{ offset: 6, label: 'Blue note (b5)' }],
    note: 'Minor pentatonic enriched with the chromatic b5/#4 blue note.',
  },
  {
    id: 'major_blues',
    rootOffsetFromKey: 3,
    category: 'advanced',
    compatibility: 'chromatic',
    compatibilityLabel: 'Relative blues (b3)',
    relationshipGroup: 'advanced',
    isCore: true,
    priority: 46,
    checks: [{ offset: 3, label: 'Blue note (b3)' }],
    note: 'Relative major pentatonic with an added chromatic b3 blue note.',
  },
  {
    id: 'phrygian_dominant',
    rootOffsetFromKey: 0,
    category: 'advanced',
    compatibility: 'borrowed',
    compatibilityLabel: 'Borrowed (b2, 3)',
    relationshipGroup: 'advanced',
    isCore: false,
    priority: 44,
    checks: [
      { offset: 1, replacesOffset: 2, label: 'Minor 2nd' },
      { offset: 4, replacesOffset: 3, label: 'Major 3rd' },
    ],
    note: '5th mode of harmonic minor; replaces minor 3rd with major 3rd and lowers b2.',
  },
  {
    id: 'ukrainian_dorian',
    rootOffsetFromKey: 0,
    category: 'advanced',
    compatibility: 'harmonic-minor',
    compatibilityLabel: 'Borrowed (#4, 6)',
    relationshipGroup: 'advanced',
    isCore: false,
    priority: 42,
    checks: [
      { offset: 6, replacesOffset: 5, label: 'Raised 4th' },
      { offset: 9, replacesOffset: 8, label: 'Major 6th' },
    ],
    note: 'Dorian with a raised #4 (4th mode of harmonic minor).',
  },
  {
    id: 'bebop_harmonic_minor',
    rootOffsetFromKey: 0,
    category: 'advanced',
    compatibility: 'chromatic',
    compatibilityLabel: 'Chromatic passing',
    relationshipGroup: 'advanced',
    isCore: false,
    priority: 40,
    checks: [{ offset: 11, label: 'Leading tone (7)' }],
    note: 'Blends natural and harmonic minor by containing both b7 and 7.',
  },
  {
    id: 'hungarian_minor',
    rootOffsetFromKey: 0,
    category: 'advanced',
    compatibility: 'borrowed',
    compatibilityLabel: 'Borrowed (#4, 7)',
    relationshipGroup: 'advanced',
    isCore: false,
    priority: 39,
    checks: [
      { offset: 6, replacesOffset: 5, label: 'Raised 4th' },
      { offset: 11, replacesOffset: 10, label: 'Raised 7th' },
    ],
    note: 'Harmonic minor with an additional raised #4 degree.',
  },
  {
    id: 'locrian',
    rootOffsetFromKey: 0,
    category: 'modal',
    compatibility: 'parallel-mode',
    compatibilityLabel: 'Parallel mode (b2, b5)',
    relationshipGroup: 'harmonic-parallel',
    isCore: false,
    priority: 38,
    checks: [
      { offset: 1, replacesOffset: 2, label: 'Minor 2nd' },
      { offset: 6, replacesOffset: 7, label: 'Diminished 5th' },
    ],
    note: 'Parallel half-diminished mode with both b2 and b5 destabilizing the tonic.',
  },
];

// Minimum normalized chroma thresholds for genuine tone evidence vs spectral bleed
const REPLACEMENT_MIN_ENERGY = 0.042;
const REPLACEMENT_MIN_RATIO = 0.38;
const REPLACEMENT_STRONG_ENERGY = 0.072;
const REPLACEMENT_STRONG_RATIO = 0.56;
const ADDITIVE_MIN_ENERGY = 0.042;
const ADDITIVE_STRONG_ENERGY = 0.07;

function resolveParentScale(
  scaleRootPc: PitchClass,
  tpl: ScaleTemplate
): {
  parentScaleRootPc?: PitchClass;
  parentScaleId?: string;
  parentScaleTemplateId?: string;
  parentScaleName?: string;
  modeDegree?: number;
} {
  if (!tpl.parentModeId || !tpl.modeDegree) return {};
  const parentTpl = SCALE_TEMPLATES.find((t) => t.id === tpl.parentModeId);
  if (!parentTpl) return {};
  const parentOffset = parentTpl.intervals[tpl.modeDegree - 1];
  if (parentOffset === undefined) return {};
  const parentRootPc = mod12(scaleRootPc - parentOffset);

  // Mathematically verify the rotated parent pitch-class set matches tpl.intervals
  const rotated = parentTpl.intervals
    .map((iv) => mod12(parentRootPc + iv))
    .sort((a, b) => a - b);
  const actual = tpl.intervals.map((iv) => mod12(scaleRootPc + iv)).sort((a, b) => a - b);
  const exactMatch =
    rotated.length === actual.length && rotated.every((pc, idx) => pc === actual[idx]);
  if (!exactMatch) return {};

  return {
    parentScaleRootPc: parentRootPc,
    parentScaleId: `${parentRootPc}:${parentTpl.id}`,
    parentScaleTemplateId: parentTpl.id,
    parentScaleName: parentTpl.name,
    modeDegree: tpl.modeDegree,
  };
}

/**
 * Formats a characteristic semitone offset using the template's theoretical degree
 * formula and the requested notation spelling (sharp / flat / both).
 */
export function formatCharacteristicNote(
  rootPc: PitchClass,
  offset: number,
  tplIntervals: readonly number[] | undefined,
  tplFormula: readonly string[] | undefined,
  notation: NotationMode
): string {
  const rootSpelling = chooseRootSpelling(rootPc, notation);
  const idx = tplIntervals ? tplIntervals.indexOf(offset) : -1;
  const degToken = idx >= 0 && tplFormula ? tplFormula[idx] : undefined;
  if (degToken) {
    return spellNoteByDegree(rootSpelling, offset, degToken, notation);
  }
  return spellNoteByDegree(rootSpelling, offset, '1', notation);
}

/**
 * Canonical deduplication key: includes BOTH scale tonic AND sorted pitch classes,
 * so `C Major` (tonic C) and `A Natural Minor` (tonic A) stay distinct relative modes,
 * while true duplicates like `C Major` + `C Ionian` or `A Natural Minor` + `A Aeolian`
 * are strictly deduplicated!
 */
function buildCanonicalTonicPcKey(scaleRootPc: PitchClass, intervals: readonly number[]): string {
  const sorted = intervals
    .map((iv) => mod12(scaleRootPc + iv))
    .sort((a, b) => a - b)
    .join(',');
  return `${scaleRootPc}:${sorted}`;
}

/**
 * Builds complete, deduplicated, mathematically verified scale possibilities
 * strictly from the Key Finder result (rootPc, mode, chroma) without ever modifying it.
 */
export function buildScaleSuggestions(
  keyRootPc: PitchClass,
  mode: 'major' | 'minor',
  chroma: number[]
): ScaleSuggestion[] {
  if (SCALE_TEMPLATES.length === 0) return [];

  const normKeyRoot = mod12(keyRootPc);
  const rawSum = chroma.reduce((a, b) => a + (Number.isFinite(b) && b > 0 ? b : 0), 0);
  const hasAudioEnergy = rawSum > 1e-6;
  const normChroma = new Array<number>(12);
  for (let pc = 0; pc < 12; pc++) {
    const val = Number.isFinite(chroma[pc]) && chroma[pc] > 0 ? chroma[pc] : 0;
    normChroma[pc] = hasAudioEnergy ? val / rawSum : 0;
  }

  const keyIntervals = mode === 'major' ? MAJOR_KEY_INTERVALS : MINOR_KEY_INTERVALS;
  const keyPcSet = new Set(keyIntervals.map((iv) => mod12(normKeyRoot + iv)));
  const specs = mode === 'major' ? MAJOR_KEY_CANDIDATES : MINOR_KEY_CANDIDATES;

  const seenKeys = new Set<string>();
  const evaluated: Array<{ suggestion: ScaleSuggestion; priority: number }> = [];

  for (const spec of specs) {
    const tpl = SCALE_TEMPLATES.find((t) => t.id === spec.id);
    if (!tpl) continue;
    if (tpl.intervals.length === 0 || tpl.intervals.length !== tpl.formula.length) continue;
    if (tpl.intervals[0] !== 0) continue;
    if (tpl.intervals.length >= 12) continue;

    const scaleRootPc = mod12(normKeyRoot + spec.rootOffsetFromKey);
    const dedupKey = buildCanonicalTonicPcKey(scaleRootPc, tpl.intervals);
    if (seenKeys.has(dedupKey)) continue;

    const validChecks = spec.checks.filter((ch) => tpl.intervals.includes(ch.offset));
    const tplPcs = tpl.intervals.map((iv) => mod12(scaleRootPc + iv));
    const tplPcSet = new Set(tplPcs);

    let inE = 0;
    for (let pc = 0; pc < 12; pc++) {
      if (tplPcSet.has(pc as PitchClass)) inE += normChroma[pc];
    }
    const outE = hasAudioEnergy ? Math.max(0, 1 - inE) : 0;
    const inScaleEnergyPct = hasAudioEnergy ? Math.round(inE * 100) : 0;

    // Out-of-key pitch classes relative to the detected primary diatonic key
    const outOfKeyOffsets = tpl.intervals.filter((iv) => !keyPcSet.has(mod12(scaleRootPc + iv)));
    const outOfKeyCount = outOfKeyOffsets.length;

    // Verify mathematical consistency of relative-mode classification!
    if (spec.compatibility === 'relative-mode' && outOfKeyCount !== 0) {
      continue;
    }

    // Evaluate characteristic degrees against real audio chroma & replaced diatonic tone
    let allChecksDetected = validChecks.length > 0;
    let strongCount = 0;
    let detectedCount = 0;
    let minRatio = validChecks.length > 0 ? 1 : 0;
    let maxStrength = 0;
    let checkScoreDelta = 0;
    let hasStrongReplacement = false;

    for (const ch of validChecks) {
      const charE = normChroma[mod12(scaleRootPc + ch.offset)];
      if (charE > maxStrength) maxStrength = charE;

      if (ch.replacesOffset !== undefined) {
        const repE = normChroma[mod12(scaleRootPc + ch.replacesOffset)];
        const denom = charE + repE;
        const ratio = denom > 1e-6 ? charE / denom : 0;
        if (ratio < minRatio) minRatio = ratio;

        const isStrong =
          hasAudioEnergy && charE >= REPLACEMENT_STRONG_ENERGY && ratio >= REPLACEMENT_STRONG_RATIO;
        const isDetected =
          hasAudioEnergy && charE >= REPLACEMENT_MIN_ENERGY && ratio >= REPLACEMENT_MIN_RATIO;

        if (isStrong) {
          strongCount++;
          detectedCount++;
          hasStrongReplacement = true;
          checkScoreDelta += 14 / validChecks.length;
        } else if (isDetected) {
          detectedCount++;
          checkScoreDelta += 6 / validChecks.length;
        } else {
          allChecksDetected = false;
          checkScoreDelta -= 12 / validChecks.length;
        }
      } else {
        const isStrong = hasAudioEnergy && charE >= ADDITIVE_STRONG_ENERGY;
        const isDetected = hasAudioEnergy && charE >= ADDITIVE_MIN_ENERGY;
        if (isStrong) {
          strongCount++;
          detectedCount++;
          checkScoreDelta += 4 / validChecks.length;
        } else if (isDetected) {
          detectedCount++;
          checkScoreDelta += 2 / validChecks.length;
        } else {
          allChecksDetected = false;
          checkScoreDelta -= 9 / validChecks.length;
        }
      }
    }

    // Gate non-core advanced scales: surface ONLY when ALL defining altered tones are genuinely detected
    if (!spec.isCore && (!hasAudioEnergy || !allChecksDetected)) continue;

    // Score according to TRUE theoretical relationship + real audio compatibility
    let rawScore: number;
    if (!hasAudioEnergy) {
      if (spec.relationshipGroup === 'primary' && tpl.intervals.length === 7) rawScore = 96;
      else if (spec.relationshipGroup === 'primary') rawScore = 90;
      else if (spec.compatibility === 'relative-mode' && tpl.intervals.length === 7) rawScore = 88;
      else if (spec.compatibility === 'relative-mode') rawScore = 82;
      else if (spec.compatibility === 'harmonic-minor' || spec.compatibility === 'melodic-minor') rawScore = 66;
      else if (spec.relationshipGroup === 'harmonic-parallel') rawScore = 54;
      else rawScore = 44;
    } else {
      const energyFit = inE * 86 - outE * 46;
      if (spec.relationshipGroup === 'primary') {
        rawScore =
          tpl.intervals.length === 7 ? Math.max(90, energyFit + 14) : energyFit + 18;
      } else if (spec.compatibility === 'relative-mode') {
        // Exact same pitch-class collection as the detected key, centered on another degree
        rawScore =
          tpl.intervals.length === 7 ? Math.max(76, energyFit + 5) : energyFit + 11;
      } else {
        rawScore = energyFit + checkScoreDelta;
        if (outOfKeyCount > 1 && !allChecksDetected) {
          rawScore -= (outOfKeyCount - 1) * 5;
        }
        if (spec.compatibility === 'chromatic') {
          rawScore -= 6;
        }
        if (allChecksDetected && strongCount === validChecks.length && validChecks.length > 0) {
          rawScore += hasStrongReplacement ? 8 : 3;
        }
        if (spec.compatibility === 'parallel-minor-derived' && !allChecksDetected) {
          rawScore = Math.min(rawScore, 52);
        }
        if (!allChecksDetected && rawScore > 72) {
          rawScore = 72;
        }
      }
      // Subtle theoretical tie-breaker so primary diatonic scale always leads its relative modes
      if (spec.relationshipGroup === 'primary' && tpl.intervals.length === 7 && !allChecksDetected) {
        rawScore = Math.max(rawScore, 92);
      }
    }

    const matchScore = Math.max(1, Math.min(99, Math.round(rawScore)));
    const parentInfo = resolveParentScale(scaleRootPc, tpl);
    const displayName =
      spec.displaySuffix && !tpl.name.toLowerCase().includes(spec.displaySuffix.toLowerCase())
        ? `${tpl.name} (${spec.displaySuffix})`
        : tpl.name;

    const characteristicLabel =
      validChecks.length > 0 ? validChecks.map((ch) => ch.label).join(' & ') : undefined;

    seenKeys.add(dedupKey);
    evaluated.push({
      priority: spec.priority,
      suggestion: {
        scaleId: `${scaleRootPc}:${tpl.id}`,
        rootPc: scaleRootPc,
        templateId: tpl.id,
        name: displayName,
        family: tpl.family,
        category: spec.category,
        matchScore,
        inScaleEnergyPct,
        characteristicOffset: validChecks[0]?.offset,
        characteristicOffsets: validChecks.map((ch) => ch.offset),
        characteristicLabel,
        characteristicStrength: validChecks.length > 0 ? maxStrength : undefined,
        characteristicDetected: validChecks.length > 0 ? allChecksDetected : undefined,
        characteristicRatio: validChecks.length > 0 ? minRatio : undefined,
        description: spec.note,
        intervals: [...tpl.intervals],
        formula: [...tpl.formula],
        compatibility: spec.compatibility,
        compatibilityLabel: spec.compatibilityLabel,
        relationshipGroup: spec.relationshipGroup,
        outOfKeyCount,
        outOfKeyOffsets,
        ...parentInfo,
      },
    });
  }

  // Rank strictly by harmonic/theoretical compatibility score, tie-breaking by
  // exact relationship priority (primary -> relative modes -> harmonic/parallel -> advanced).
  evaluated.sort((a, b) => {
    if (b.suggestion.matchScore !== a.suggestion.matchScore) {
      return b.suggestion.matchScore - a.suggestion.matchScore;
    }
    const oA = a.suggestion.outOfKeyCount ?? 0;
    const oB = b.suggestion.outOfKeyCount ?? 0;
    if (oA !== oB) return oA - oB;
    return b.priority - a.priority;
  });

  return evaluated.map((e) => e.suggestion);
}
