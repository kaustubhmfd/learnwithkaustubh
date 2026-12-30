import { getAllChords } from './chords';
import { ENHARMONIC_PAIRS, mod12 } from './notes';
import { getAllScales } from './scales';
import {
  ChordMatchResult,
  NotationMode,
  PitchClass,
  ScaleMatchResult,
} from './types';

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
 * Analyses selected pitch classes and identifies matching chords across the full catalog.
 * Supports exact matching, partial matching, inversion detection from bass pitch class, and enharmonic equivalents.
 */
export function findChordsByNotes(
  selectedPcs: PitchClass[],
  notation: NotationMode,
  options: ChordMatchOptions
): ChordMatchResult[] {
  const uniqueSelected = Array.from(new Set(selectedPcs.map(mod12)));
  if (uniqueSelected.length === 0) return [];

  const selectedSet = new Set(uniqueSelected);
  const primaryCatalog = notation === 'flat' ? 'flat' : 'sharp';
  const secondaryCatalog = primaryCatalog === 'sharp' ? 'flat' : 'sharp';
  const allPrimary = getAllChords(primaryCatalog);
  const allSecondary = options.includeEnharmonics ? getAllChords(secondaryCatalog) : [];
  const secondaryById = new Map(allSecondary.map((ch) => [ch.id, ch]));
  const results: ChordMatchResult[] = [];

  for (const chord of allPrimary) {
    // Skip duplicate pre-built slash templates during matching since inversions are detected directly
    if (chord.isSlash) continue;

    const chordSet = new Set(chord.pitchClasses);
    const matchedPitchClasses = chord.pitchClasses.filter((pc) => selectedSet.has(pc));
    const missingPitchClasses = chord.pitchClasses.filter((pc) => !selectedSet.has(pc));
    const extraPitchClasses = uniqueSelected.filter((pc) => !chordSet.has(pc));

    const isExact = missingPitchClasses.length === 0 && extraPitchClasses.length === 0;
    if (options.exactOnly && !isExact) continue;

    // Require meaningful overlap for partial matches
    if (!isExact) {
      if (uniqueSelected.length === 1) {
        if (chord.rootPc !== uniqueSelected[0]) continue;
      } else {
        if (matchedPitchClasses.length < Math.min(2, uniqueSelected.length)) continue;
        // Skip heavily unrelated chords
        const ratio = matchedPitchClasses.length / Math.max(chord.pitchClasses.length, uniqueSelected.length);
        if (ratio < 0.5) continue;
      }
    }

    const bassPc = options.bassPitchClass ?? uniqueSelected[0];
    const isInversion = bassPc !== chord.rootPc && chordSet.has(bassPc);
    if (isInversion && !options.includeInversions && isExact) continue;

    let inversionLabel: string | undefined;
    if (isInversion) {
      const invIndex = chord.pitchClasses.indexOf(bassPc);
      inversionLabel = invIndex > 0 ? (ORDINAL_INVERSION_NAMES[invIndex] ?? `${invIndex}th Inversion`) : undefined;
    }

    const hasEnharmonicRoot = Boolean(ENHARMONIC_PAIRS[chord.rootPc]);

    // Accuracy percentage: harmonic intersection / union
    const unionCount = chord.pitchClasses.length + extraPitchClasses.length;
    const accuracy = Math.round((matchedPitchClasses.length / Math.max(1, unionCount)) * 100);

    // Prioritize exact root-position, then exact inversions, then common chord families, then high partial accuracy
    let score = accuracy * 10;
    if (isExact) score += 1000;
    if (!isInversion && selectedSet.has(chord.rootPc) && bassPc === chord.rootPc) score += 260;
    if (isExact && isInversion) score += 120;
    if (['Major', 'Minor', 'Dominant', 'Major Seventh', 'Minor Seventh', 'Suspended', 'Diminished', 'Augmented', 'Half-Diminished'].includes(chord.family)) {
      score += 40;
    }
    if (chord.pitchClasses.length <= 4) score += 20;
    if (chord.templateId.includes('no5') || chord.templateId.includes('no3')) score -= 25;
    if (extraPitchClasses.length === 0 && missingPitchClasses.length === 1) score += 90;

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

    // When enharmonic matches are enabled, also show the paired opposite spelling (e.g. C# Major AND Db Major)
    if (options.includeEnharmonics && hasEnharmonicRoot) {
      const altChord = secondaryById.get(chord.id);
      if (altChord && altChord.symbol !== chord.symbol) {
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

  results.sort((a, b) => b.score - a.score || a.chord.pitchClasses.length - b.chord.pitchClasses.length);
  return results.slice(0, options.limit ?? 60);
}

export type ScaleMatchMode = 'exact' | 'contains';
export type ScaleMatchSort = 'match' | 'name' | 'root' | 'family';

export interface ScaleMatchOptions {
  mode: ScaleMatchMode;
  sortBy: ScaleMatchSort;
  limit?: number;
}

/**
 * Searches the full scale database to identify scales matching or containing the selected pitch classes.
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
  const results: ScaleMatchResult[] = [];

  for (const scale of allScales) {
    // Avoid duplicating Ionian/Major and Aeolian/Natural Minor when showing results
    if (scale.templateId === 'ionian' || scale.templateId === 'aeolian') continue;

    const scaleSet = new Set(scale.pitchClasses);
    const matchedPitchClasses = scale.pitchClasses.filter((pc) => selectedSet.has(pc));
    const missingPitchClasses = scale.pitchClasses.filter((pc) => !selectedSet.has(pc));
    const extraPitchClasses = uniqueSelected.filter((pc) => !scaleSet.has(pc));

    const isExact = missingPitchClasses.length === 0 && extraPitchClasses.length === 0;
    const isContains = extraPitchClasses.length === 0;

    if (options.mode === 'exact' && !isExact) continue;
    if (options.mode === 'contains' && !isContains) continue;

    const accuracy = Math.round((matchedPitchClasses.length / Math.max(1, scale.pitchClasses.length)) * 100);
    let score = accuracy * 10;
    if (isExact) score += 1000;
    if (scale.rootPc === uniqueSelected[0]) score += 140;
    if (['Major', 'Minor', 'Modes', 'Pentatonic', 'Blues'].includes(scale.family)) score += 35;
    if (scale.templateId === 'chromatic') score -= 200;

    results.push({
      scale,
      matchType: isExact ? 'exact' : 'contains',
      accuracy,
      matchedPitchClasses,
      missingPitchClasses,
      extraPitchClasses,
      score,
    });
  }

  results.sort((a, b) => {
    if (options.sortBy === 'name') return a.scale.name.localeCompare(b.scale.name);
    if (options.sortBy === 'root') return a.scale.rootPc - b.scale.rootPc || b.score - a.score;
    if (options.sortBy === 'family') return a.scale.family.localeCompare(b.scale.family) || b.score - a.score;
    return b.score - a.score || a.scale.name.localeCompare(b.scale.name);
  });

  return results.slice(0, options.limit ?? 60);
}
