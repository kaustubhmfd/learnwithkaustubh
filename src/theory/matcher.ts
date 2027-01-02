import { getAllChords } from './chords';
import { ENHARMONIC_PAIRS, mod12 } from './notes';
import { getAllScales } from './scales';
import {
  ChordMatchResult,
  NotationMode,
  PitchClass,
  ScaleMatchResult,
} from '../types/theory';

export interface ChordMatchOptions {
  exactOnly: boolean;
  includeInversions: boolean;
  includeEnharmonics: boolean;
  bassPitchClass?: PitchClass | null;
  limit?: number;
}

const ORDINAL_INVERSION_NAMES = [
  'Root Position',
  '1st Inversion',
  '2nd Inversion',
  '3rd Inversion',
  '4th Inversion',
  '5th Inversion',
  '6th Inversion',
];

/**
 * Alias template IDs whose pitch-class sets are identical to a canonical template.
 * Excluded from Finder results to avoid showing duplicate identical scales.
 */
const DUPLICATE_SCALE_ALIAS_IDS = new Set([
  'ionian', // identical to 'major'
  'aeolian', // identical to 'natural_minor'
  'byzantine', // identical to 'double_harmonic_major'
  'japanese_akebono', // identical to 'kumoi'
]);

const PREFERRED_CHORD_FAMILIES = new Set([
  'Major',
  'Minor',
  'Dominant',
  'Major Seventh',
  'Minor Seventh',
  'Suspended',
  'Diminished',
  'Augmented',
  'Half-Diminished',
]);

const PREFERRED_SCALE_FAMILIES = new Set([
  'Major',
  'Minor',
  'Modes',
  'Pentatonic',
  'Blues',
]);

/**
 * Analyses selected pitch classes and identifies matching chords across the live Firestore catalog.
 * Supports exact matching, partial matching (incomplete/extra notes), inversion detection from
 * the lowest (bass) pitch class, and enharmonic equivalents.
 */
export function findChordsByNotes(
  selectedPcs: PitchClass[],
  notation: NotationMode,
  options: ChordMatchOptions
): ChordMatchResult[] {
  const uniqueSelected = Array.from(new Set(selectedPcs.map(mod12)));
  if (uniqueSelected.length === 0) return [];

  const selectedSet = new Set(uniqueSelected);
  const primaryCatalog: NotationMode = notation === 'flat' ? 'flat' : 'sharp';
  const secondaryCatalog: NotationMode = primaryCatalog === 'sharp' ? 'flat' : 'sharp';
  const allPrimary = getAllChords(primaryCatalog);
  if (allPrimary.length === 0) return [];

  const allSecondary = options.includeEnharmonics ? getAllChords(secondaryCatalog) : [];
  const secondaryById = new Map(allSecondary.map((ch) => [ch.id, ch]));
  const results: ChordMatchResult[] = [];
  const seenKeys = new Set<string>();

  const bassPc =
    options.bassPitchClass !== undefined && options.bassPitchClass !== null
      ? mod12(options.bassPitchClass)
      : uniqueSelected[0];

  for (const chord of allPrimary) {
    // Skip pre-built slash templates during matching since inversions are detected directly
    if (chord.isSlash) continue;

    const chordSet = new Set(chord.pitchClasses);
    const matchedPitchClasses = chord.pitchClasses.filter((pc) => selectedSet.has(pc));
    const missingPitchClasses = chord.pitchClasses.filter((pc) => !selectedSet.has(pc));
    const extraPitchClasses = uniqueSelected.filter((pc) => !chordSet.has(pc));

    const isExact = missingPitchClasses.length === 0 && extraPitchClasses.length === 0;
    if (options.exactOnly && !isExact) continue;

    // Require meaningful harmonic overlap for partial matches
    if (!isExact) {
      if (uniqueSelected.length === 1) {
        if (chord.rootPc !== uniqueSelected[0]) continue;
      } else {
        if (matchedPitchClasses.length < Math.min(2, uniqueSelected.length)) continue;
        const ratio =
          matchedPitchClasses.length / Math.max(chord.pitchClasses.length, uniqueSelected.length);
        if (ratio < 0.5) continue;
      }
    }

    const isInversion = bassPc !== chord.rootPc && chordSet.has(bassPc);
    if (isInversion && !options.includeInversions) continue;

    let inversionLabel: string | undefined;
    if (isInversion) {
      const invIndex = chord.pitchClasses.indexOf(bassPc);
      inversionLabel =
        invIndex > 0
          ? ORDINAL_INVERSION_NAMES[invIndex] ?? `${invIndex}th Inversion`
          : undefined;
    }

    // Exact Jaccard accuracy: |matched| / |chord ∪ selected|
    const unionCount = chord.pitchClasses.length + extraPitchClasses.length;
    const accuracy = Math.round((matchedPitchClasses.length / Math.max(1, unionCount)) * 100);

    // Rank exact root-position first, then exact inversions, then standard families & close partials
    let score = accuracy * 10;
    if (isExact) score += 1000;
    if (!isInversion && selectedSet.has(chord.rootPc) && bassPc === chord.rootPc) score += 260;
    if (isExact && isInversion) score += 120;
    if (PREFERRED_CHORD_FAMILIES.has(chord.family)) score += 40;
    if (chord.pitchClasses.length <= 4) score += 20;
    if (chord.templateId.includes('no5') || chord.templateId.includes('no3')) score -= 25;
    if (extraPitchClasses.length === 0 && missingPitchClasses.length === 1) score += 90;

    const primaryKey = `${chord.id}:${chord.symbol}:${inversionLabel ?? 'root'}`;
    if (!seenKeys.has(primaryKey)) {
      seenKeys.add(primaryKey);
      results.push({
        chord,
        matchType: isExact ? 'exact' : 'partial',
        accuracy,
        matchedPitchClasses,
        missingPitchClasses,
        extraPitchClasses,
        isInversion,
        inversionLabel,
        isEnharmonicMatch: false,
        score,
      });
    }

    // Include paired opposite enharmonic spelling when enabled (e.g. C# Major and Db Major)
    if (options.includeEnharmonics && ENHARMONIC_PAIRS[chord.rootPc]) {
      const altChord = secondaryById.get(chord.id);
      if (altChord && altChord.symbol !== chord.symbol) {
        const altKey = `${altChord.id}:${altChord.symbol}:${inversionLabel ?? 'root'}`;
        if (!seenKeys.has(altKey)) {
          seenKeys.add(altKey);
          results.push({
            chord: altChord,
            matchType: isExact ? 'exact' : 'partial',
            accuracy,
            matchedPitchClasses,
            missingPitchClasses,
            extraPitchClasses,
            isInversion,
            inversionLabel,
            isEnharmonicMatch: true,
            score: score - 0.1,
          });
        }
      }
    }
  }

  results.sort(
    (a, b) =>
      b.score - a.score ||
      a.chord.pitchClasses.length - b.chord.pitchClasses.length ||
      a.chord.name.localeCompare(b.chord.name)
  );
  return results.slice(0, options.limit ?? 60);
}

export type ScaleMatchMode = 'exact' | 'contains' | 'partial';
export type ScaleMatchSort = 'match' | 'name' | 'root' | 'family';

export interface ScaleMatchOptions {
  mode: ScaleMatchMode;
  sortBy: ScaleMatchSort;
  limit?: number;
}

/**
 * Searches the live Firestore scale catalog to identify scales matching,
 * containing, or closely approximating the selected pitch classes.
 */
export function findScalesByNotes(
  selectedPcs: PitchClass[],
  notation: NotationMode,
  options: ScaleMatchOptions
): ScaleMatchResult[] {
  const uniqueSelected = Array.from(new Set(selectedPcs.map(mod12)));
  if (uniqueSelected.length === 0) return [];

  const selectedSet = new Set(uniqueSelected);
  const allScales = getAllScales(notation);
  if (allScales.length === 0) return [];

  const results: ScaleMatchResult[] = [];
  const tonicPc = uniqueSelected[0];

  for (const scale of allScales) {
    // Skip alias templates whose pitch-class sets duplicate canonical entries
    if (DUPLICATE_SCALE_ALIAS_IDS.has(scale.templateId)) continue;

    const scaleSet = new Set(scale.pitchClasses);
    const matchedPitchClasses = scale.pitchClasses.filter((pc) => selectedSet.has(pc));
    const missingPitchClasses = scale.pitchClasses.filter((pc) => !selectedSet.has(pc));
    const extraPitchClasses = uniqueSelected.filter((pc) => !scaleSet.has(pc));

    const isExact = missingPitchClasses.length === 0 && extraPitchClasses.length === 0;
    const isContains = extraPitchClasses.length === 0;

    if (options.mode === 'exact' && !isExact) continue;
    if (options.mode === 'contains' && !isContains) continue;
    if (options.mode === 'partial' && !isContains) {
      if (uniqueSelected.length < 2) continue;
      if (matchedPitchClasses.length < Math.min(2, uniqueSelected.length)) continue;
      const selectionFit = matchedPitchClasses.length / uniqueSelected.length;
      if (selectionFit < 0.6) continue;
    }

    const matchType: ScaleMatchResult['matchType'] = isExact
      ? 'exact'
      : isContains
      ? 'contains'
      : 'partial';

    const accuracy =
      matchType === 'partial'
        ? Math.round(
            (matchedPitchClasses.length /
              Math.max(1, scale.pitchClasses.length + extraPitchClasses.length)) *
              100
          )
        : Math.round(
            (matchedPitchClasses.length / Math.max(1, scale.pitchClasses.length)) * 100
          );

    let score = accuracy * 10;
    if (isExact) score += 1000;
    else if (isContains) score += 350;
    if (scale.rootPc === tonicPc) score += 140;
    if (PREFERRED_SCALE_FAMILIES.has(scale.family)) score += 35;
    if (scale.templateId === 'chromatic') score -= 220;
    if (extraPitchClasses.length > 0) score -= extraPitchClasses.length * 140;

    results.push({
      scale,
      matchType,
      accuracy,
      matchedPitchClasses,
      missingPitchClasses,
      extraPitchClasses,
      score,
    });
  }

  results.sort((a, b) => {
    if (options.sortBy === 'name') {
      return a.scale.name.localeCompare(b.scale.name);
    }
    if (options.sortBy === 'root') {
      return a.scale.rootPc - b.scale.rootPc || b.score - a.score || a.scale.name.localeCompare(b.scale.name);
    }
    if (options.sortBy === 'family') {
      return a.scale.family.localeCompare(b.scale.family) || b.score - a.score || a.scale.name.localeCompare(b.scale.name);
    }
    return (
      b.score - a.score ||
      a.scale.noteCount - b.scale.noteCount ||
      a.scale.name.localeCompare(b.scale.name)
    );
  });

  return results.slice(0, options.limit ?? 60);
}
