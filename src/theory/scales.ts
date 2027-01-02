import {
  ALL_PITCH_CLASSES,
  chooseRootSpelling,
  ENHARMONIC_PAIRS,
  FLAT_NAMES,
  mod12,
  semitoneDiffStepLabel,
  SHARP_NAMES,
  spellNoteByDegree,
} from "./notes";
import {
  DerivedChord,
  NotationMode,
  PitchClass,
  ScaleFamily,
  ScaleInstance,
  ScaleTemplate,
} from "../types/theory";

/**
 * Runtime scale catalog — hydrated exclusively from Firebase Firestore
 * (or a verified Firestore cache) so Firestore is the single source of truth.
 */
export let SCALE_FAMILIES: readonly ScaleFamily[] = [];

function computeStepPattern(intervals: number[]): string[] {
  const steps: string[] = [];
  for (let i = 0; i < intervals.length; i++) {
    const curr = intervals[i];
    const next = i < intervals.length - 1 ? intervals[i + 1] : 12;
    steps.push(semitoneDiffStepLabel(next - curr));
  }
  return steps;
}

export let SCALE_TEMPLATES: readonly ScaleTemplate[] = [];

export function hydrateScaleCatalog(
  families?: readonly ScaleFamily[] | null,
  templates?: readonly Omit<ScaleTemplate, "stepPattern">[] | null
): void {
  if (families && families.length > 0) {
    SCALE_FAMILIES = families;
  }
  if (templates && templates.length > 0) {
    SCALE_TEMPLATES = templates.map((t) => ({
      ...t,
      stepPattern: computeStepPattern(t.intervals),
    }));
  }
}

export function resetScaleCatalog(): void {
  SCALE_FAMILIES = [];
  SCALE_TEMPLATES = [];
}

export function buildScaleInstance(
  rootPc: PitchClass,
  template: ScaleTemplate,
  notation: NotationMode
): ScaleInstance {
  const rootName = chooseRootSpelling(rootPc, notation);
  const pair = ENHARMONIC_PAIRS[rootPc];
  const rootAltName = pair ? (rootName === pair.sharp ? pair.flat : pair.sharp) : undefined;

  const pitchClasses = template.intervals.map((iv) => mod12(rootPc + iv));
  const notes = template.intervals.map((iv, idx) =>
    spellNoteByDegree(rootName, iv, template.formula[idx] ?? '1', notation)
  );
  const simpleNotes = template.intervals.map((iv) => {
    const pc = mod12(rootPc + iv);
    return notation === 'flat' ? FLAT_NAMES[pc] : SHARP_NAMES[pc];
  });

  const ascendingNotes = [...notes, rootName];
  const descendingNotes = [...ascendingNotes].reverse();

  return {
    id: `${rootPc}:${template.id}`,
    templateId: template.id,
    rootPc,
    rootName,
    rootAltName,
    name: `${rootName} ${template.name}`,
    family: template.family,
    intervals: template.intervals,
    pitchClasses,
    formula: template.formula,
    stepPattern: template.stepPattern,
    notes,
    simpleNotes,
    ascendingNotes,
    descendingNotes,
    noteCount: template.intervals.length,
    aliases: template.aliases ?? [],
    parentModeId: template.parentModeId,
    modeDegree: template.modeDegree,
    description: template.description,
    mood: template.mood,
  };
}

export function getAllScales(notation: NotationMode): ScaleInstance[] {
  const all: ScaleInstance[] = [];
  for (const pc of ALL_PITCH_CLASSES) {
    for (const tpl of SCALE_TEMPLATES) {
      all.push(buildScaleInstance(pc, tpl, notation));
    }
  }
  return all;
}

export function getScalesForRoot(rootPc: PitchClass, notation: NotationMode): ScaleInstance[] {
  return SCALE_TEMPLATES.map((tpl) => buildScaleInstance(pcNormalize(rootPc), tpl, notation));
}

function pcNormalize(pc: PitchClass): PitchClass {
  return mod12(pc);
}

export function getScaleById(scaleId: string, notation: NotationMode): ScaleInstance | undefined {
  const [pcStr, templateId] = scaleId.split(':');
  const pc = Number(pcStr);
  if (!Number.isInteger(pc) || pc < 0 || pc > 11) return undefined;
  const tpl = SCALE_TEMPLATES.find((t) => t.id === templateId);
  if (!tpl) return undefined;
  return buildScaleInstance(pc as PitchClass, tpl, notation);
}

const ROMAN_UPPER = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
const ROMAN_LOWER = ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii'];

function identifyTriadFromOffsets(third: number, fifth: number): {
  qualityName: string;
  symbolSuffix: string;
  chordTemplateId?: string;
  isLower: boolean;
  degreeSuffix: string;
} {
  if (third === 4 && fifth === 7) return { qualityName: 'Major', symbolSuffix: '', chordTemplateId: 'maj', isLower: false, degreeSuffix: '' };
  if (third === 3 && fifth === 7) return { qualityName: 'Minor', symbolSuffix: 'm', chordTemplateId: 'min', isLower: true, degreeSuffix: '' };
  if (third === 3 && fifth === 6) return { qualityName: 'Diminished', symbolSuffix: 'dim', chordTemplateId: 'dim', isLower: true, degreeSuffix: '°' };
  if (third === 4 && fifth === 8) return { qualityName: 'Augmented', symbolSuffix: 'aug', chordTemplateId: 'aug', isLower: false, degreeSuffix: '+' };
  if (third === 4 && fifth === 6) return { qualityName: 'Major (b5)', symbolSuffix: '(b5)', chordTemplateId: 'maj_b5', isLower: false, degreeSuffix: '(b5)' };
  if (third === 2 && fifth === 7) return { qualityName: 'Sus2', symbolSuffix: 'sus2', chordTemplateId: 'sus2', isLower: false, degreeSuffix: 'sus2' };
  if (third === 5 && fifth === 7) return { qualityName: 'Sus4', symbolSuffix: 'sus4', chordTemplateId: 'sus4', isLower: false, degreeSuffix: 'sus4' };
  return { qualityName: 'Triad', symbolSuffix: '', chordTemplateId: undefined, isLower: false, degreeSuffix: '' };
}

function identifySeventhFromOffsets(third: number, fifth: number, seventh: number): {
  qualityName: string;
  symbolSuffix: string;
  chordTemplateId?: string;
  isLower: boolean;
  degreeSuffix: string;
} {
  if (third === 4 && fifth === 7 && seventh === 11)
    return { qualityName: 'Major 7th', symbolSuffix: 'maj7', chordTemplateId: 'maj7', isLower: false, degreeSuffix: 'maj7' };
  if (third === 4 && fifth === 7 && seventh === 10)
    return { qualityName: 'Dominant 7th', symbolSuffix: '7', chordTemplateId: '7', isLower: false, degreeSuffix: '7' };
  if (third === 3 && fifth === 7 && seventh === 10)
    return { qualityName: 'Minor 7th', symbolSuffix: 'm7', chordTemplateId: 'm7', isLower: true, degreeSuffix: '7' };
  if (third === 3 && fifth === 6 && seventh === 10)
    return { qualityName: 'Half-Diminished 7th', symbolSuffix: 'm7b5', chordTemplateId: 'm7b5', isLower: true, degreeSuffix: 'ø7' };
  if (third === 3 && fifth === 6 && seventh === 9)
    return { qualityName: 'Diminished 7th', symbolSuffix: 'dim7', chordTemplateId: 'dim7', isLower: true, degreeSuffix: '°7' };
  if (third === 3 && fifth === 7 && seventh === 11)
    return { qualityName: 'Minor Major 7th', symbolSuffix: 'm(maj7)', chordTemplateId: 'm_maj7', isLower: true, degreeSuffix: '(maj7)' };
  if (third === 4 && fifth === 8 && seventh === 11)
    return { qualityName: 'Augmented Major 7th', symbolSuffix: 'maj7#5', chordTemplateId: 'aug_maj7', isLower: false, degreeSuffix: '+maj7' };
  if (third === 4 && fifth === 8 && seventh === 10)
    return { qualityName: 'Augmented 7th', symbolSuffix: 'aug7', chordTemplateId: 'aug7', isLower: false, degreeSuffix: '+7' };
  if (third === 4 && fifth === 6 && seventh === 10)
    return { qualityName: 'Dominant 7b5', symbolSuffix: '7b5', chordTemplateId: '7b5', isLower: false, degreeSuffix: '7b5' };
  if (third === 4 && fifth === 6 && seventh === 11)
    return { qualityName: 'Major 7b5', symbolSuffix: 'maj7b5', chordTemplateId: 'maj7b5', isLower: false, degreeSuffix: 'maj7b5' };
  if (third === 3 && fifth === 6 && seventh === 11)
    return { qualityName: 'Diminished Major 7th', symbolSuffix: 'dim(maj7)', chordTemplateId: 'dim_maj7', isLower: true, degreeSuffix: '°maj7' };
  if (third === 4 && fifth === 7 && seventh === 9)
    return { qualityName: 'Major 6th', symbolSuffix: '6', chordTemplateId: '6', isLower: false, degreeSuffix: '6' };
  if (third === 3 && fifth === 7 && seventh === 9)
    return { qualityName: 'Minor 6th', symbolSuffix: 'm6', chordTemplateId: 'm6', isLower: true, degreeSuffix: '6' };
  return { qualityName: '7th', symbolSuffix: '7', chordTemplateId: undefined, isLower: false, degreeSuffix: '7' };
}

/**
 * Computes strictly accurate diatonic triads & seventh chords built from a 7-note scale.
 * For non-7-note scales, finds matching chords strictly contained within the scale pitch classes.
 */
export function getDerivedChordsForScale(scale: ScaleInstance): {
  triads: DerivedChord[];
  sevenths: DerivedChord[];
} {
  const n = scale.pitchClasses.length;
  const triads: DerivedChord[] = [];
  const sevenths: DerivedChord[] = [];

  if (n === 7) {
    for (let i = 0; i < 7; i++) {
      const rootPc = scale.pitchClasses[i];
      const rootNote = scale.notes[i];
      const thirdPc = scale.pitchClasses[(i + 2) % 7];
      const fifthPc = scale.pitchClasses[(i + 4) % 7];
      const seventhPc = scale.pitchClasses[(i + 6) % 7];

      const thirdIv = (thirdPc - rootPc + 12) % 12;
      const fifthIv = (fifthPc - rootPc + 12) % 12;
      const seventhIv = (seventhPc - rootPc + 12) % 12;

      const tInfo = identifyTriadFromOffsets(thirdIv, fifthIv);
      triads.push({
        degreeNumeral: `${tInfo.isLower ? ROMAN_LOWER[i] : ROMAN_UPPER[i]}${tInfo.degreeSuffix}`,
        degreeIndex: i,
        rootPc,
        rootNote,
        qualityName: tInfo.qualityName,
        symbol: `${rootNote}${tInfo.symbolSuffix}`,
        chordTemplateId: tInfo.chordTemplateId,
        notes: [scale.notes[i], scale.notes[(i + 2) % 7], scale.notes[(i + 4) % 7]],
        pitchClasses: [rootPc, thirdPc, fifthPc],
        type: 'triad',
      });

      const sInfo = identifySeventhFromOffsets(thirdIv, fifthIv, seventhIv);
      sevenths.push({
        degreeNumeral: `${sInfo.isLower ? ROMAN_LOWER[i] : ROMAN_UPPER[i]}${sInfo.degreeSuffix}`,
        degreeIndex: i,
        rootPc,
        rootNote,
        qualityName: sInfo.qualityName,
        symbol: `${rootNote}${sInfo.symbolSuffix}`,
        chordTemplateId: sInfo.chordTemplateId,
        notes: [
          scale.notes[i],
          scale.notes[(i + 2) % 7],
          scale.notes[(i + 4) % 7],
          scale.notes[(i + 6) % 7],
        ],
        pitchClasses: [rootPc, thirdPc, fifthPc, seventhPc],
        type: 'seventh',
      });
    }
    return { triads, sevenths };
  }

  // For pentatonic, hexatonic, octatonic, etc.: discover triads/7ths strictly contained inside scale
  const pcSet = new Set(scale.pitchClasses);
  const candidateTriads = [
    { id: 'maj', name: 'Major', suffix: '', ivs: [0, 4, 7] },
    { id: 'min', name: 'Minor', suffix: 'm', ivs: [0, 3, 7] },
    { id: 'dim', name: 'Diminished', suffix: 'dim', ivs: [0, 3, 6] },
    { id: 'aug', name: 'Augmented', suffix: 'aug', ivs: [0, 4, 8] },
    { id: 'sus2', name: 'Sus2', suffix: 'sus2', ivs: [0, 2, 7] },
    { id: 'sus4', name: 'Sus4', suffix: 'sus4', ivs: [0, 5, 7] },
  ];
  const candidateSevenths = [
    { id: 'maj7', name: 'Major 7th', suffix: 'maj7', ivs: [0, 4, 7, 11] },
    { id: '7', name: 'Dominant 7th', suffix: '7', ivs: [0, 4, 7, 10] },
    { id: 'm7', name: 'Minor 7th', suffix: 'm7', ivs: [0, 3, 7, 10] },
    { id: 'm7b5', name: 'Half-Dim 7th', suffix: 'm7b5', ivs: [0, 3, 6, 10] },
    { id: 'dim7', name: 'Diminished 7th', suffix: 'dim7', ivs: [0, 3, 6, 9] },
  ];

  scale.pitchClasses.slice(0, 8).forEach((rootPc, idx) => {
    const rootNote = scale.notes[idx];
    for (const c of candidateTriads) {
      if (c.ivs.every((iv) => pcSet.has(mod12(rootPc + iv)))) {
        triads.push({
          degreeNumeral: `${idx + 1}`,
          degreeIndex: idx,
          rootPc,
          rootNote,
          qualityName: c.name,
          symbol: `${rootNote}${c.suffix}`,
          chordTemplateId: c.id,
          notes: c.ivs.map((iv) => scale.notes[scale.pitchClasses.indexOf(mod12(rootPc + iv))] ?? SHARP_NAMES[mod12(rootPc + iv)]),
          pitchClasses: c.ivs.map((iv) => mod12(rootPc + iv)),
          type: 'triad',
        });
        break;
      }
    }
    for (const c of candidateSevenths) {
      if (c.ivs.every((iv) => pcSet.has(mod12(rootPc + iv)))) {
        sevenths.push({
          degreeNumeral: `${idx + 1}`,
          degreeIndex: idx,
          rootPc,
          rootNote,
          qualityName: c.name,
          symbol: `${rootNote}${c.suffix}`,
          chordTemplateId: c.id,
          notes: c.ivs.map((iv) => scale.notes[scale.pitchClasses.indexOf(mod12(rootPc + iv))] ?? SHARP_NAMES[mod12(rootPc + iv)]),
          pitchClasses: c.ivs.map((iv) => mod12(rootPc + iv)),
          type: 'seventh',
        });
        break;
      }
    }
  });

  return { triads: triads.slice(0, 8), sevenths: sevenths.slice(0, 8) };
}

/**
 * Returns relative scales (e.g. relative major/minor) and related modes from the same parent pitch collection.
 */
export function getRelatedModesAndRelative(
  scale: ScaleInstance,
  notation: NotationMode
): {
  relativeScales: ScaleInstance[];
  relatedModes: ScaleInstance[];
} {
  const relativeScales: ScaleInstance[] = [];
  const relatedModes: ScaleInstance[] = [];

  if (scale.templateId === 'major' || scale.templateId === 'ionian') {
    const relMin = getScaleById(`${mod12(scale.rootPc + 9)}:natural_minor`, notation);
    if (relMin) relativeScales.push(relMin);
  } else if (scale.templateId === 'natural_minor' || scale.templateId === 'aeolian') {
    const relMaj = getScaleById(`${mod12(scale.rootPc + 3)}:major`, notation);
    if (relMaj) relativeScales.push(relMaj);
  } else if (scale.templateId === 'major_pentatonic') {
    const relMin = getScaleById(`${mod12(scale.rootPc + 9)}:minor_pentatonic`, notation);
    if (relMin) relativeScales.push(relMin);
  } else if (scale.templateId === 'minor_pentatonic') {
    const relMaj = getScaleById(`${mod12(scale.rootPc + 3)}:major_pentatonic`, notation);
    if (relMaj) relativeScales.push(relMaj);
  }

  // Parallel modes sharing the exact same parent scale pitch classes
  const MAJOR_MODE_IDS = ['ionian', 'dorian', 'phrygian', 'lydian', 'mixolydian', 'aeolian', 'locrian'];
  const MAJOR_MODE_OFFSETS = [0, 2, 4, 5, 7, 9, 11];
  const MEL_MODE_IDS = ['melodic_minor', 'dorian_b2', 'lydian_augmented', 'lydian_dominant', 'mixolydian_b6', 'locrian_sharp2', 'altered'];
  const MEL_MODE_OFFSETS = [0, 2, 3, 5, 7, 9, 11];
  const HARM_MODE_IDS = ['harmonic_minor', 'locrian_nat6', 'ionian_sharp5', 'ukrainian_dorian', 'phrygian_dominant', 'lydian_sharp2', 'ultralocrian'];
  const HARM_MODE_OFFSETS = [0, 2, 3, 5, 7, 8, 11];

  if (scale.parentModeId === 'major' && scale.modeDegree) {
    const parentRoot = mod12(scale.rootPc - MAJOR_MODE_OFFSETS[scale.modeDegree - 1]);
    MAJOR_MODE_IDS.forEach((mId, idx) => {
      const m = getScaleById(`${mod12(parentRoot + MAJOR_MODE_OFFSETS[idx])}:${mId}`, notation);
      if (m) relatedModes.push(m);
    });
  } else if (scale.parentModeId === 'melodic_minor' && scale.modeDegree) {
    const parentRoot = mod12(scale.rootPc - MEL_MODE_OFFSETS[scale.modeDegree - 1]);
    MEL_MODE_IDS.forEach((mId, idx) => {
      const m = getScaleById(`${mod12(parentRoot + MEL_MODE_OFFSETS[idx])}:${mId}`, notation);
      if (m) relatedModes.push(m);
    });
  } else if (scale.parentModeId === 'harmonic_minor' && scale.modeDegree) {
    const parentRoot = mod12(scale.rootPc - HARM_MODE_OFFSETS[scale.modeDegree - 1]);
    HARM_MODE_IDS.forEach((mId, idx) => {
      const m = getScaleById(`${mod12(parentRoot + HARM_MODE_OFFSETS[idx])}:${mId}`, notation);
      if (m) relatedModes.push(m);
    });
  }

  return { relativeScales, relatedModes };
}

export function getScaleMidiSequence(
  scale: ScaleInstance,
  octave = 4,
  direction: 'asc' | 'desc' | 'both' = 'asc'
): number[] {
  const baseMidi = (octave + 1) * 12 + scale.rootPc;
  const asc = [...scale.intervals.map((iv) => baseMidi + iv), baseMidi + 12];
  if (direction === 'asc') return asc;
  if (direction === 'desc') return [...asc].reverse();
  return [...asc, ...[...asc].reverse().slice(1)];
}
