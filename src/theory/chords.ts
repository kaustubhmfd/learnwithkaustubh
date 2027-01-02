import {
  ALL_PITCH_CLASSES,
  chooseRootSpelling,
  ENHARMONIC_PAIRS,
  FLAT_NAMES,
  mod12,
  SHARP_NAMES,
  spellNoteByDegree,
} from './notes';
import {
  ChordFamily,
  ChordInstance,
  ChordInversion,
  ChordTemplate,
  NotationMode,
  PitchClass,
} from '../types/theory';

/**
 * Runtime chord catalog — hydrated exclusively from Firebase Firestore
 * (or a verified Firestore cache) so Firestore is the single source of truth.
 */
export let CHORD_FAMILIES: readonly ChordFamily[] = [];
export let CHORD_TEMPLATES: readonly ChordTemplate[] = [];

export function hydrateChordCatalog(
  families?: readonly ChordFamily[] | null,
  templates?: readonly ChordTemplate[] | null
): void {
  if (families && families.length > 0) {
    CHORD_FAMILIES = families;
  }
  if (templates && templates.length > 0) {
    CHORD_TEMPLATES = templates;
  }
}

export function resetChordCatalog(): void {
  CHORD_FAMILIES = [];
  CHORD_TEMPLATES = [];
}

export function buildChordInstance(
  rootPc: PitchClass,
  template: ChordTemplate,
  notation: NotationMode
): ChordInstance {
  const rootName = chooseRootSpelling(rootPc, notation);
  const pair = ENHARMONIC_PAIRS[rootPc];
  const rootAltName = pair ? (rootName === pair.sharp ? pair.flat : pair.sharp) : undefined;

  const pitchClasses = Array.from(new Set(template.intervals.map((iv) => mod12(rootPc + iv))));
  const notes = template.intervals.map((iv, idx) =>
    spellNoteByDegree(rootName, iv, template.formula[idx] ?? '1', notation)
  );
  const simpleNotes = template.intervals.map((iv) => {
    const pc = mod12(rootPc + iv);
    return notation === 'flat' ? FLAT_NAMES[pc] : SHARP_NAMES[pc];
  });

  const isSlash = template.slashBassOffset !== undefined;
  const bassPc = isSlash ? mod12(rootPc + (template.slashBassOffset ?? 0)) : rootPc;
  const bassNoteName = isSlash
    ? spellNoteByDegree(rootName, template.slashBassOffset ?? 0, template.slashBassDegree ?? '1', notation)
    : rootName;

  const slashQuality = isSlash ? template.symbol.split('/')[0] : '';
  let symbol = `${rootName}${template.symbol}`;
  if (isSlash) {
    symbol = `${rootName}${slashQuality}/${bassNoteName}`;
  }

  let enharmonicEquivalent: ChordInstance['enharmonicEquivalent'];
  if (rootAltName) {
    const altNotation: NotationMode = notation === 'flat' ? 'sharp' : 'flat';
    const altNotes = template.intervals.map((iv, idx) =>
      spellNoteByDegree(rootAltName, iv, template.formula[idx] ?? '1', altNotation)
    );
    const altBassNote = isSlash
      ? spellNoteByDegree(
          rootAltName,
          template.slashBassOffset ?? 0,
          template.slashBassDegree ?? '1',
          altNotation
        )
      : rootAltName;
    const altSymbol = isSlash
      ? `${rootAltName}${slashQuality}/${altBassNote}`
      : `${rootAltName}${template.symbol}`;
    enharmonicEquivalent = {
      rootName: rootAltName,
      symbol: altSymbol,
      notes: altNotes,
    };
  }

  const aliases = (template.aliases ?? []).map((a) => {
    const lower = a.toLowerCase();
    if (
      lower.includes('chord') ||
      lower.includes('voicing') ||
      lower.includes('triad') ||
      lower.includes('dyad') ||
      lower.includes('style') ||
      lower.includes('cluster') ||
      lower.includes('octave') ||
      lower.includes('inversion') ||
      lower.includes('stacked') ||
      lower.includes('close ') ||
      lower.includes('over ') ||
      lower.includes('shell') ||
      lower.includes('cadential') ||
      lower.includes('pentatonic') ||
      lower.includes('harmonic')
    ) {
      return a;
    }
    return `${rootName}${a}`;
  });

  return {
    id: `${rootPc}:${template.id}`,
    templateId: template.id,
    rootPc,
    rootName,
    rootAltName,
    name: `${rootName} ${template.name}`,
    symbol,
    family: template.family,
    secondaryFamilies: template.secondaryFamilies ?? [],
    intervals: template.intervals,
    pitchClasses,
    formula: template.formula,
    notes,
    simpleNotes,
    enharmonicEquivalent,
    aliases,
    description: template.description,
    bassPc,
    isSlash,
    slashBassDegree: template.slashBassDegree,
  };
}

export function getAllChords(notation: NotationMode): ChordInstance[] {
  const result: ChordInstance[] = [];
  for (const pc of ALL_PITCH_CLASSES) {
    for (const tpl of CHORD_TEMPLATES) {
      result.push(buildChordInstance(pc, tpl, notation));
    }
  }
  return result;
}

export function getChordsForRoot(rootPc: PitchClass, notation: NotationMode): ChordInstance[] {
  return CHORD_TEMPLATES.map((tpl) => buildChordInstance(rootPc, tpl, notation));
}

export function getChordById(chordId: string, notation: NotationMode): ChordInstance | undefined {
  const [pcStr, templateId] = chordId.split(':');
  const pc = Number(pcStr);
  if (!Number.isInteger(pc) || pc < 0 || pc > 11) return undefined;
  const tpl = CHORD_TEMPLATES.find((t) => t.id === templateId);
  if (!tpl) return undefined;
  return buildChordInstance(pc as PitchClass, tpl, notation);
}

const ORDINAL_LABELS = [
  'Root Position',
  '1st Inversion',
  '2nd Inversion',
  '3rd Inversion',
  '4th Inversion',
  '5th Inversion',
  '6th Inversion',
];

const ORDINAL_SHORT = ['Root', '1st', '2nd', '3rd', '4th', '5th', '6th'];

function clampMidiVoicing(midis: number[]): number[] {
  const out = [...midis];
  while (out[out.length - 1] > 108 || (out[out.length - 1] > 96 && out[0] - 12 >= 21)) {
    for (let k = 0; k < out.length; k++) out[k] -= 12;
  }
  while (out[0] < 21 && out[out.length - 1] + 12 <= 108) {
    for (let k = 0; k < out.length; k++) out[k] += 12;
  }
  return out;
}

/**
 * Compute all unique inversions of a chord starting at a base MIDI octave (default octave 4 = C4-B4).
 * - Slash chords put their specified bass note lowest in voicing 0 so symbol and keyboard always match.
 * - Octave-doubled voices (e.g. 5(8)) are preserved in root position without generating duplicate inversions.
 * - Every voicing stays strictly ascending within piano range A0 (21) to C8 (108).
 */
export function getChordInversions(
  chord: ChordInstance,
  baseOctave = 4
): ChordInversion[] {
  const baseRootMidi = (baseOctave + 1) * 12 + chord.rootPc;
  const rawMidis = chord.intervals.map((iv) => baseRootMidi + iv);
  const voiceCount = rawMidis.length;
  const voicePcs = chord.intervals.map((iv) => mod12(chord.rootPc + iv));

  // Build ordered start indices: for slash chords start on the specified slash bass note,
  // skipping any duplicate pitch-class entries (such as octave-doubled roots in power chords).
  const candidateStarts: number[] = [];
  const seenBassPcs = new Set<PitchClass>();

  const defaultStartIdx = chord.isSlash
    ? Math.max(0, voicePcs.findIndex((pc) => pc === chord.bassPc))
    : 0;

  for (let step = 0; step < voiceCount; step++) {
    const startIdx = (defaultStartIdx + step) % voiceCount;
    const pc = voicePcs[startIdx];
    if (!seenBassPcs.has(pc)) {
      seenBassPcs.add(pc);
      candidateStarts.push(startIdx);
    }
  }

  const slashRootPart = chord.isSlash ? chord.symbol.split('/')[0] : chord.symbol;
  const inversions: ChordInversion[] = [];

  for (let outIdx = 0; outIdx < candidateStarts.length; outIdx++) {
    const startIdx = candidateStarts[outIdx];
    const rotatedMidis: number[] = [];
    const rotatedNotes: string[] = [];
    const rotatedPcs: PitchClass[] = [];

    for (let i = 0; i < voiceCount; i++) {
      const idx = (startIdx + i) % voiceCount;
      // When rotating past root position for an octave-doubled chord (e.g. C-G-C),
      // skip repeating the already-included bass/octave pitch class so voicings stay clean.
      if (startIdx !== 0 && i > 0 && rotatedPcs.includes(voicePcs[idx])) {
        continue;
      }

      let midi = rawMidis[idx];
      if (rotatedMidis.length === 0) {
        // Place slash bass comfortably near or just below the root register
        if (chord.isSlash && startIdx !== 0 && midi - baseRootMidi >= 7) {
          midi -= 12;
        }
      } else {
        while (midi <= rotatedMidis[rotatedMidis.length - 1]) {
          midi += 12;
        }
      }
      rotatedMidis.push(midi);
      rotatedNotes.push(chord.notes[idx]);
      rotatedPcs.push(voicePcs[idx]);
    }

    const finalMidis = clampMidiVoicing(rotatedMidis);
    const bassPc = rotatedPcs[0];
    const bassNote = rotatedNotes[0];

    let label: string;
    let shortLabel: string;
    if (bassPc === chord.rootPc) {
      label = 'Root Position';
      shortLabel = 'Root';
    } else if (chord.isSlash && bassPc === chord.bassPc) {
      const deg = chord.slashBassDegree;
      if (deg === '3' || deg === 'b3') {
        label = '1st Inversion (Slash)';
        shortLabel = '1st Inv';
      } else if (deg === '5') {
        label = '2nd Inversion (Slash)';
        shortLabel = '2nd Inv';
      } else if (deg === 'b7' || deg === '7') {
        label = '3rd Inversion (Slash)';
        shortLabel = '3rd Inv';
      } else {
        label = `Slash Bass (/${deg ?? bassNote})`;
        shortLabel = `/${deg ?? bassNote}`;
      }
    } else {
      label = ORDINAL_LABELS[startIdx] ?? `${startIdx}th Inversion`;
      shortLabel = ORDINAL_SHORT[startIdx] ?? `${startIdx}th`;
    }

    const symbol =
      bassPc === chord.rootPc
        ? chord.isSlash
          ? `${slashRootPart} (Root Pos)`
          : chord.symbol
        : `${slashRootPart}/${bassNote}`;

    inversions.push({
      index: outIdx,
      label,
      shortLabel,
      bassPc,
      bassNote,
      symbol,
      midiNotes: finalMidis,
      notes: rotatedNotes,
      pitchClasses: rotatedPcs,
    });
  }

  return inversions;
}
