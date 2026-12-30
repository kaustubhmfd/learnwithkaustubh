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
} from './types';

export const CHORD_FAMILIES: readonly ChordFamily[] = [
  'Major',
  'Minor',
  'Augmented',
  'Diminished',
  'Half-Diminished',
  'Suspended',
  'Added-Tone',
  'Sixth',
  'Dominant',
  'Major Seventh',
  'Minor Seventh',
  'Ninth',
  'Eleventh',
  'Thirteenth',
  'Extended',
  'Altered Dominant',
  'Power',
  'Quartal',
  'Slash',
  'Jazz',
  'Other',
];

/**
 * Comprehensive, musicologically verified chord formula catalogue.
 * Instantiated dynamically across all 12 pitch classes and enharmonic roots.
 */
export const CHORD_TEMPLATES: readonly ChordTemplate[] = [
  // MAJOR
  {
    id: 'maj',
    name: 'Major',
    symbol: '',
    family: 'Major',
    intervals: [0, 4, 7],
    formula: ['1', '3', '5'],
    aliases: ['M', 'maj', 'Δ'],
    description: 'The foundational consonant triad built from a root, major third, and perfect fifth.',
  },
  {
    id: 'maj_b5',
    name: 'Major Flat 5',
    symbol: '(b5)',
    family: 'Major',
    secondaryFamilies: ['Other'],
    intervals: [0, 4, 6],
    formula: ['1', '3', 'b5'],
    aliases: ['maj(b5)', 'M-5'],
    description: 'A major triad with a lowered fifth, creating a bright yet unstable tritone tension.',
  },
  {
    id: 'maj_no5',
    name: 'Major (No 5th)',
    symbol: '(no5)',
    family: 'Major',
    secondaryFamilies: ['Other'],
    intervals: [0, 4],
    formula: ['1', '3'],
    aliases: ['dyad M3'],
    description: 'A stripped-down major dyad retaining only the root and defining major third.',
  },

  // MINOR
  {
    id: 'min',
    name: 'Minor',
    symbol: 'm',
    family: 'Minor',
    intervals: [0, 3, 7],
    formula: ['1', 'b3', '5'],
    aliases: ['min', '-', 'mi'],
    description: 'The primary minor triad characterized by the melancholic minor third above the root.',
  },
  {
    id: 'min_no5',
    name: 'Minor (No 5th)',
    symbol: 'm(no5)',
    family: 'Minor',
    secondaryFamilies: ['Other'],
    intervals: [0, 3],
    formula: ['1', 'b3'],
    aliases: ['dyad m3'],
    description: 'A minor dyad containing only the root and minor third.',
  },

  // AUGMENTED
  {
    id: 'aug',
    name: 'Augmented',
    symbol: 'aug',
    family: 'Augmented',
    intervals: [0, 4, 8],
    formula: ['1', '3', '#5'],
    aliases: ['+', 'M#5'],
    description: 'A symmetrical triad composed of two stacked major thirds, producing dreamlike tension.',
  },
  {
    id: 'aug7',
    name: 'Augmented 7th',
    symbol: 'aug7',
    family: 'Augmented',
    secondaryFamilies: ['Dominant', 'Altered Dominant'],
    intervals: [0, 4, 8, 10],
    formula: ['1', '3', '#5', 'b7'],
    aliases: ['7#5', '+7', '7+5'],
    description: 'A dominant seventh chord with a raised fifth, widely used to resolve strongly to the I chord.',
  },
  {
    id: 'aug_maj7',
    name: 'Augmented Major 7th',
    symbol: 'maj7#5',
    family: 'Augmented',
    secondaryFamilies: ['Major Seventh', 'Jazz'],
    intervals: [0, 4, 8, 11],
    formula: ['1', '3', '#5', '7'],
    aliases: ['aug(maj7)', '+M7', 'Δ#5'],
    description: 'The diatonic III chord of the harmonic and melodic minor scales with shimmering upper tension.',
  },
  {
    id: 'aug9',
    name: 'Augmented 9th',
    symbol: '9#5',
    family: 'Augmented',
    secondaryFamilies: ['Ninth', 'Altered Dominant'],
    intervals: [0, 4, 8, 10, 14],
    formula: ['1', '3', '#5', 'b7', '9'],
    aliases: ['aug9', '+9'],
    description: 'An extended augmented dominant chord belonging naturally to the whole-tone scale.',
  },

  // DIMINISHED
  {
    id: 'dim',
    name: 'Diminished',
    symbol: 'dim',
    family: 'Diminished',
    intervals: [0, 3, 6],
    formula: ['1', 'b3', 'b5'],
    aliases: ['°', 'mb5', 'm-5'],
    description: 'Two stacked minor thirds forming a tense tritone frame that pulls toward resolution.',
  },
  {
    id: 'dim7',
    name: 'Diminished 7th',
    symbol: 'dim7',
    family: 'Diminished',
    secondaryFamilies: ['Jazz'],
    intervals: [0, 3, 6, 9],
    formula: ['1', 'b3', 'b5', 'bb7'],
    aliases: ['°7', 'dim7th'],
    description: 'A completely symmetrical four-note chord dividing the octave into equal minor thirds.',
  },
  {
    id: 'dim_maj7',
    name: 'Diminished Major 7th',
    symbol: 'dim(maj7)',
    family: 'Diminished',
    secondaryFamilies: ['Jazz', 'Other'],
    intervals: [0, 3, 6, 11],
    formula: ['1', 'b3', 'b5', '7'],
    aliases: ['°M7', '°Δ'],
    description: 'A dramatic dissonant sonority pairing a diminished triad with a leading-tone major seventh.',
  },

  // HALF-DIMINISHED
  {
    id: 'm7b5',
    name: 'Half-Diminished 7th',
    symbol: 'm7b5',
    family: 'Half-Diminished',
    secondaryFamilies: ['Diminished', 'Minor Seventh', 'Jazz'],
    intervals: [0, 3, 6, 10],
    formula: ['1', 'b3', 'b5', 'b7'],
    aliases: ['ø7', 'ø', 'min7b5', '-7b5'],
    description: 'The classic ii°7 chord of minor keys, blending diminished tension with a smooth minor seventh.',
  },
  {
    id: 'm9b5',
    name: 'Half-Diminished 9th',
    symbol: 'm9b5',
    family: 'Half-Diminished',
    secondaryFamilies: ['Extended', 'Jazz'],
    intervals: [0, 3, 6, 10, 14],
    formula: ['1', 'b3', 'b5', 'b7', '9'],
    aliases: ['ø9', 'min9b5'],
    description: 'Derived from the Locrian #2 mode of melodic minor for sophisticated minor ii-V-i cadences.',
  },
  {
    id: 'm11b5',
    name: 'Half-Diminished 11th',
    symbol: 'm11b5',
    family: 'Half-Diminished',
    secondaryFamilies: ['Eleventh', 'Jazz'],
    intervals: [0, 3, 6, 10, 17],
    formula: ['1', 'b3', 'b5', 'b7', '11'],
    aliases: ['ø11', 'min11b5'],
    description: 'An open, modern voicing of the half-diminished chord emphasizing the stable 11th.',
  },

  // SUSPENDED
  {
    id: 'sus2',
    name: 'Suspended 2nd',
    symbol: 'sus2',
    family: 'Suspended',
    intervals: [0, 2, 7],
    formula: ['1', '2', '5'],
    aliases: ['2', 'M2sus'],
    description: 'Replaces the third with a major second for an airy, open, ambiguous sound.',
  },
  {
    id: 'sus4',
    name: 'Suspended 4th',
    symbol: 'sus4',
    family: 'Suspended',
    intervals: [0, 5, 7],
    formula: ['1', '4', '5'],
    aliases: ['sus'],
    description: 'Replaces the third with a perfect fourth, creating forward pull toward the major or minor triad.',
  },
  {
    id: 'sus2sus4',
    name: 'Suspended 2 & 4',
    symbol: 'sus2sus4',
    family: 'Suspended',
    secondaryFamilies: ['Quartal', 'Other'],
    intervals: [0, 2, 5, 7],
    formula: ['1', '2', '4', '5'],
    aliases: ['sus4add2', '2/4'],
    description: 'Includes both the 2nd and 4th around the root and fifth with no third.',
  },
  {
    id: '7sus4',
    name: 'Dominant 7th Sus4',
    symbol: '7sus4',
    family: 'Suspended',
    secondaryFamilies: ['Dominant', 'Jazz'],
    intervals: [0, 5, 7, 10],
    formula: ['1', '4', '5', 'b7'],
    aliases: ['7sus', '11(no3)'],
    description: 'A modal staple in jazz, gospel, and R&B that softens dominant resolution.',
  },
  {
    id: '7sus2',
    name: 'Dominant 7th Sus2',
    symbol: '7sus2',
    family: 'Suspended',
    secondaryFamilies: ['Dominant'],
    intervals: [0, 2, 7, 10],
    formula: ['1', '2', '5', 'b7'],
    aliases: ['9sus2(no3)'],
    description: 'A buoyant dominant chord substituting the third with a clear major second.',
  },
  {
    id: '9sus4',
    name: 'Dominant 9th Sus4',
    symbol: '9sus4',
    family: 'Suspended',
    secondaryFamilies: ['Ninth', 'Dominant', 'Jazz'],
    intervals: [0, 5, 7, 10, 14],
    formula: ['1', '4', '5', 'b7', '9'],
    aliases: ['9sus', '11no3'],
    description: 'Often voiced as a major triad a whole step below the root over the bass note.',
  },
  {
    id: '13sus4',
    name: 'Dominant 13th Sus4',
    symbol: '13sus4',
    family: 'Suspended',
    secondaryFamilies: ['Thirteenth', 'Jazz'],
    intervals: [0, 5, 7, 10, 14, 21],
    formula: ['1', '4', '5', 'b7', '9', '13'],
    aliases: ['13sus'],
    description: 'A lush gospel and neo-soul dominant voicing combining a suspended fourth with a bright 13th.',
  },
  {
    id: 'maj7sus4',
    name: 'Major 7th Sus4',
    symbol: 'maj7sus4',
    family: 'Suspended',
    secondaryFamilies: ['Major Seventh'],
    intervals: [0, 5, 7, 11],
    formula: ['1', '4', '5', '7'],
    aliases: ['Δsus4', 'M7sus4'],
    description: 'Delicate harmonic shimmer from the rub between the suspended 4th and major 7th.',
  },

  // ADDED-TONE
  {
    id: 'add9',
    name: 'Major Add 9',
    symbol: 'add9',
    family: 'Added-Tone',
    secondaryFamilies: ['Major'],
    intervals: [0, 4, 7, 14],
    formula: ['1', '3', '5', '9'],
    aliases: ['add2', 'Madd9'],
    description: 'A major triad colored with a ninth without the seventh, giving warmth and shimmer.',
  },
  {
    id: 'madd9',
    name: 'Minor Add 9',
    symbol: 'madd9',
    family: 'Added-Tone',
    secondaryFamilies: ['Minor'],
    intervals: [0, 3, 7, 14],
    formula: ['1', 'b3', '5', '9'],
    aliases: ['m(add2)', 'min(add9)'],
    description: 'A poignant minor triad enriched with the crystalline color of the major ninth.',
  },
  {
    id: 'add11',
    name: 'Major Add 11',
    symbol: 'add11',
    family: 'Added-Tone',
    secondaryFamilies: ['Major'],
    intervals: [0, 4, 7, 17],
    formula: ['1', '3', '5', '11'],
    aliases: ['add4', 'Madd11'],
    description: 'A major triad with an added fourth/eleventh, used generously in acoustic and pop textures.',
  },
  {
    id: 'madd11',
    name: 'Minor Add 11',
    symbol: 'madd11',
    family: 'Added-Tone',
    secondaryFamilies: ['Minor'],
    intervals: [0, 3, 7, 17],
    formula: ['1', 'b3', '5', '11'],
    aliases: ['m(add4)', 'min(add11)'],
    description: 'An atmospheric minor triad with a resonant eleventh above the root.',
  },
  {
    id: 'add_b9',
    name: 'Major Add b9',
    symbol: '(addb9)',
    family: 'Added-Tone',
    secondaryFamilies: ['Other'],
    intervals: [0, 4, 7, 13],
    formula: ['1', '3', '5', 'b9'],
    aliases: ['addb2'],
    description: 'Evokes Spanish Phrygian and cinematic suspense through the minor-ninth rub.',
  },
  {
    id: 'add_s11',
    name: 'Major Add #11',
    symbol: '(add#11)',
    family: 'Added-Tone',
    secondaryFamilies: ['Jazz'],
    intervals: [0, 4, 7, 18],
    formula: ['1', '3', '5', '#11'],
    aliases: ['lydian triad', 'add#4'],
    description: 'A major triad with a Lydian raised fourth for a floating, luminous quality.',
  },
  {
    id: 'mu_major',
    name: 'Mu Major',
    symbol: 'mu',
    family: 'Added-Tone',
    secondaryFamilies: ['Jazz', 'Other'],
    intervals: [0, 2, 4, 7],
    formula: ['1', '2', '3', '5'],
    aliases: ['add2 (close)', 'μ'],
    description: 'Popularized by Steely Dan, placing the added 2nd tightly beside the major third.',
  },

  // SIXTH
  {
    id: '6',
    name: 'Major 6th',
    symbol: '6',
    family: 'Sixth',
    secondaryFamilies: ['Major', 'Jazz'],
    intervals: [0, 4, 7, 9],
    formula: ['1', '3', '5', '6'],
    aliases: ['M6', 'maj6'],
    description: 'A warm, settled tonic major sound sharing pitch classes with the relative minor 7th.',
  },
  {
    id: 'm6',
    name: 'Minor 6th',
    symbol: 'm6',
    family: 'Sixth',
    secondaryFamilies: ['Minor', 'Jazz'],
    intervals: [0, 3, 7, 9],
    formula: ['1', 'b3', '5', '6'],
    aliases: ['min6', '-6'],
    description: 'Classic noir and jazz minor tonic combining a minor third with a raised major sixth.',
  },
  {
    id: '6_9',
    name: 'Major 6/9',
    symbol: '6/9',
    family: 'Sixth',
    secondaryFamilies: ['Jazz', 'Extended'],
    intervals: [0, 4, 7, 9, 14],
    formula: ['1', '3', '5', '6', '9'],
    aliases: ['M6/9', '69', 'maj6/9'],
    description: 'A bright, pentatonic-based jazz tonic chord with no harsh leading-tone rub.',
  },
  {
    id: 'm6_9',
    name: 'Minor 6/9',
    symbol: 'm6/9',
    family: 'Sixth',
    secondaryFamilies: ['Minor', 'Jazz', 'Extended'],
    intervals: [0, 3, 7, 9, 14],
    formula: ['1', 'b3', '5', '6', '9'],
    aliases: ['min6/9', '-6/9'],
    description: 'A sleek Dorian/melodic minor tonic voicing rich with fourth intervals.',
  },
  {
    id: '6_s11',
    name: 'Major 6 (#11)',
    symbol: '6#11',
    family: 'Sixth',
    secondaryFamilies: ['Jazz'],
    intervals: [0, 4, 7, 9, 18],
    formula: ['1', '3', '5', '6', '#11'],
    aliases: ['6(#4)'],
    description: 'A shimmering Lydian tonic chord with an open major sixth and raised eleventh.',
  },

  // DOMINANT
  {
    id: '7',
    name: 'Dominant 7th',
    symbol: '7',
    family: 'Dominant',
    intervals: [0, 4, 7, 10],
    formula: ['1', '3', '5', 'b7'],
    aliases: ['dom7', 'V7'],
    description: 'The engine of tonal harmony, combining a major triad with a minor seventh tritone pull.',
  },
  {
    id: '7b5',
    name: 'Dominant 7th Flat 5',
    symbol: '7b5',
    family: 'Dominant',
    secondaryFamilies: ['Altered Dominant', 'Jazz'],
    intervals: [0, 4, 6, 10],
    formula: ['1', '3', 'b5', 'b7'],
    aliases: ['7-5', 'dom7b5'],
    description: 'A symmetrical dominant sonority featuring two interlocking tritones.',
  },
  {
    id: '7_s5',
    name: 'Dominant 7th Sharp 5',
    symbol: '7#5',
    family: 'Dominant',
    secondaryFamilies: ['Augmented', 'Altered Dominant'],
    intervals: [0, 4, 8, 10],
    formula: ['1', '3', '#5', 'b7'],
    aliases: ['aug7', '+7'],
    description: 'Raises the fifth to intensify chromatic voice leading toward the third or sixth of the target chord.',
  },
  {
    id: '7no5',
    name: 'Dominant 7th (Shell)',
    symbol: '7(no5)',
    family: 'Dominant',
    secondaryFamilies: ['Jazz'],
    intervals: [0, 4, 10],
    formula: ['1', '3', 'b7'],
    aliases: ['dom shell'],
    description: 'Essential jazz shell voicing containing only the root and guide tones (3rd and b7th).',
  },

  // MAJOR SEVENTH
  {
    id: 'maj7',
    name: 'Major 7th',
    symbol: 'maj7',
    family: 'Major Seventh',
    intervals: [0, 4, 7, 11],
    formula: ['1', '3', '5', '7'],
    aliases: ['M7', 'Δ7', 'Δ'],
    description: 'Warm, reflective, and expansive tonic harmony found across jazz, pop, and film scores.',
  },
  {
    id: 'maj7b5',
    name: 'Major 7th Flat 5',
    symbol: 'maj7b5',
    family: 'Major Seventh',
    secondaryFamilies: ['Jazz'],
    intervals: [0, 4, 6, 11],
    formula: ['1', '3', 'b5', '7'],
    aliases: ['Δb5', 'M7b5'],
    description: 'Adds a Lydian flat-five/sharp-four edge to the serene major seventh chord.',
  },
  {
    id: 'maj7_s11',
    name: 'Major 7th Sharp 11 (Lydian)',
    symbol: 'maj7#11',
    family: 'Major Seventh',
    secondaryFamilies: ['Extended', 'Jazz'],
    intervals: [0, 4, 7, 11, 18],
    formula: ['1', '3', '5', '7', '#11'],
    aliases: ['Lydian maj7', 'Δ#11', 'M7#11'],
    description: 'The signature dreamy Lydian tonic chord widely used in modern film music and fusion.',
  },
  {
    id: 'maj7no5',
    name: 'Major 7th (Shell)',
    symbol: 'maj7(no5)',
    family: 'Major Seventh',
    secondaryFamilies: ['Jazz'],
    intervals: [0, 4, 11],
    formula: ['1', '3', '7'],
    aliases: ['M7 shell'],
    description: 'Pure guide-tone major seventh voicing stripped of the neutral fifth.',
  },

  // MINOR SEVENTH
  {
    id: 'm7',
    name: 'Minor 7th',
    symbol: 'm7',
    family: 'Minor Seventh',
    secondaryFamilies: ['Minor'],
    intervals: [0, 3, 7, 10],
    formula: ['1', 'b3', '5', 'b7'],
    aliases: ['min7', '-7', 'mi7'],
    description: 'Smooth, mellow minor harmony essential to ii-V-I progressions, soul, and lo-fi.',
  },
  {
    id: 'm_maj7',
    name: 'Minor Major 7th',
    symbol: 'm(maj7)',
    family: 'Minor Seventh',
    secondaryFamilies: ['Minor', 'Jazz'],
    intervals: [0, 3, 7, 11],
    formula: ['1', 'b3', '5', '7'],
    aliases: ['mM7', 'minΔ7', '-Δ7', 'mΔ7'],
    description: 'The dramatic spy-movie and tonic melodic-minor chord uniting a minor triad with a major 7th.',
  },
  {
    id: 'm_maj9',
    name: 'Minor Major 9th',
    symbol: 'm(maj9)',
    family: 'Minor Seventh',
    secondaryFamilies: ['Ninth', 'Jazz', 'Extended'],
    intervals: [0, 3, 7, 11, 14],
    formula: ['1', 'b3', '5', '7', '9'],
    aliases: ['mM9', '-Δ9'],
    description: 'An opulent tonic minor chord pairing cinematic mystery with open ninth color.',
  },
  {
    id: 'm_maj11',
    name: 'Minor Major 11th',
    symbol: 'm(maj11)',
    family: 'Minor Seventh',
    secondaryFamilies: ['Eleventh', 'Jazz', 'Extended'],
    intervals: [0, 3, 7, 11, 14, 17],
    formula: ['1', 'b3', '5', '7', '9', '11'],
    aliases: ['mM11'],
    description: 'Expands the minor major 9th with an added eleventh for dense contemporary harmony.',
  },
  {
    id: 'm7no5',
    name: 'Minor 7th (Shell)',
    symbol: 'm7(no5)',
    family: 'Minor Seventh',
    secondaryFamilies: ['Jazz'],
    intervals: [0, 3, 10],
    formula: ['1', 'b3', 'b7'],
    aliases: ['m7 shell'],
    description: 'Minimalist minor seventh voicing keeping only root, minor third, and minor seventh.',
  },

  // NINTH
  {
    id: '9',
    name: 'Dominant 9th',
    symbol: '9',
    family: 'Ninth',
    secondaryFamilies: ['Dominant', 'Extended'],
    intervals: [0, 4, 7, 10, 14],
    formula: ['1', '3', '5', 'b7', '9'],
    aliases: ['dom9'],
    description: 'A lively funk, blues, and jazz dominant adding a major ninth sparkle above the 7th.',
  },
  {
    id: 'maj9',
    name: 'Major 9th',
    symbol: 'maj9',
    family: 'Ninth',
    secondaryFamilies: ['Major Seventh', 'Extended'],
    intervals: [0, 4, 7, 11, 14],
    formula: ['1', '3', '5', '7', '9'],
    aliases: ['M9', 'Δ9'],
    description: 'Lush, velvet-textured tonic chord spanning a triad plus a minor seventh chord a third up.',
  },
  {
    id: 'm9',
    name: 'Minor 9th',
    symbol: 'm9',
    family: 'Ninth',
    secondaryFamilies: ['Minor Seventh', 'Extended'],
    intervals: [0, 3, 7, 10, 14],
    formula: ['1', 'b3', '5', 'b7', '9'],
    aliases: ['min9', '-9'],
    description: 'The cornerstone neo-soul, R&B, and jazz minor chord with lush harmonic warmth.',
  },
  {
    id: 'maj9_s11',
    name: 'Major 9th (#11)',
    symbol: 'maj9#11',
    family: 'Ninth',
    secondaryFamilies: ['Extended', 'Jazz'],
    intervals: [0, 4, 7, 11, 14, 18],
    formula: ['1', '3', '5', '7', '9', '#11'],
    aliases: ['Δ9#11', 'M9#11'],
    description: 'Ultimate Lydian color voicing combining the major 9th with a floating sharp 11th.',
  },
  {
    id: '9b5',
    name: 'Dominant 9th Flat 5',
    symbol: '9b5',
    family: 'Ninth',
    secondaryFamilies: ['Altered Dominant', 'Jazz'],
    intervals: [0, 4, 6, 10, 14],
    formula: ['1', '3', 'b5', 'b7', '9'],
    aliases: ['9-5'],
    description: 'Whole-tone dominant color featuring both a major ninth and lowered fifth.',
  },

  // ELEVENTH
  {
    id: '11',
    name: 'Dominant 11th',
    symbol: '11',
    family: 'Eleventh',
    secondaryFamilies: ['Dominant', 'Extended'],
    intervals: [0, 4, 7, 10, 14, 17],
    formula: ['1', '3', '5', 'b7', '9', '11'],
    aliases: ['dom11'],
    description: 'Full dominant stack including root through eleventh; in practice the 3rd is often omitted.',
  },
  {
    id: 'm11',
    name: 'Minor 11th',
    symbol: 'm11',
    family: 'Eleventh',
    secondaryFamilies: ['Minor Seventh', 'Extended', 'Jazz'],
    intervals: [0, 3, 7, 10, 14, 17],
    formula: ['1', 'b3', '5', 'b7', '9', '11'],
    aliases: ['min11', '-11'],
    description: 'Expansive, modern modal voicing used extensively in contemporary jazz, gospel, and ambient music.',
  },
  {
    id: 'maj11',
    name: 'Major 11th',
    symbol: 'maj11',
    family: 'Eleventh',
    secondaryFamilies: ['Major Seventh', 'Extended'],
    intervals: [0, 4, 7, 11, 14, 17],
    formula: ['1', '3', '5', '7', '9', '11'],
    aliases: ['M11', 'Δ11'],
    description: 'Rich extended major stack; players often replace the natural 11th with #11 to avoid the b9 rub.',
  },
  {
    id: '7_s11',
    name: 'Dominant 7th Sharp 11 (Lydian Dominant)',
    symbol: '7#11',
    family: 'Eleventh',
    secondaryFamilies: ['Dominant', 'Altered Dominant', 'Jazz'],
    intervals: [0, 4, 7, 10, 18],
    formula: ['1', '3', '5', 'b7', '#11'],
    aliases: ['Lydian Dom', '7(#11)'],
    description: 'Signature chord of the Lydian Dominant scale, ideal for tritone substitutions and bII7 chords.',
  },
  {
    id: '9_s11',
    name: 'Dominant 9th Sharp 11',
    symbol: '9#11',
    family: 'Eleventh',
    secondaryFamilies: ['Dominant', 'Extended', 'Jazz'],
    intervals: [0, 4, 7, 10, 14, 18],
    formula: ['1', '3', '5', 'b7', '9', '#11'],
    aliases: ['9(#11)'],
    description: 'Combines a warm major 9th with the electric overtone brightness of the #11.',
  },

  // THIRTEENTH
  {
    id: '13',
    name: 'Dominant 13th',
    symbol: '13',
    family: 'Thirteenth',
    secondaryFamilies: ['Dominant', 'Extended', 'Jazz'],
    intervals: [0, 4, 7, 10, 14, 17, 21],
    formula: ['1', '3', '5', 'b7', '9', '11', '13'],
    aliases: ['dom13'],
    description: 'The complete seven-note dominant stack from the Mixolydian scale (5th & 11th often omitted).',
  },
  {
    id: '13_jazz',
    name: 'Dominant 13th (No 11)',
    symbol: '13(no11)',
    family: 'Thirteenth',
    secondaryFamilies: ['Dominant', 'Jazz'],
    intervals: [0, 4, 7, 10, 14, 21],
    formula: ['1', '3', '5', 'b7', '9', '13'],
    aliases: ['13 voicing'],
    description: 'Standard jazz voicing removing the clashing natural 11th for crystal clarity.',
  },
  {
    id: 'maj13',
    name: 'Major 13th',
    symbol: 'maj13',
    family: 'Thirteenth',
    secondaryFamilies: ['Major Seventh', 'Extended', 'Jazz'],
    intervals: [0, 4, 7, 11, 14, 21],
    formula: ['1', '3', '5', '7', '9', '13'],
    aliases: ['M13', 'Δ13'],
    description: 'Luxurious, radiant major voicing excluding the natural 11th to preserve harmonic serenity.',
  },
  {
    id: 'maj13_s11',
    name: 'Major 13th Sharp 11',
    symbol: 'maj13#11',
    family: 'Thirteenth',
    secondaryFamilies: ['Extended', 'Jazz'],
    intervals: [0, 4, 7, 11, 14, 18, 21],
    formula: ['1', '3', '5', '7', '9', '#11', '13'],
    aliases: ['Δ13#11', 'Lydian 13'],
    description: 'All seven notes of the Lydian scale stacked in thirds for orchestral richness.',
  },
  {
    id: 'm13',
    name: 'Minor 13th',
    symbol: 'm13',
    family: 'Thirteenth',
    secondaryFamilies: ['Minor Seventh', 'Extended', 'Jazz'],
    intervals: [0, 3, 7, 10, 14, 17, 21],
    formula: ['1', 'b3', '5', 'b7', '9', '11', '13'],
    aliases: ['min13', '-13'],
    description: 'Complete Dorian minor chord capturing every degree from root to bright natural 13th.',
  },
  {
    id: '13_s11',
    name: 'Dominant 13th Sharp 11',
    symbol: '13#11',
    family: 'Thirteenth',
    secondaryFamilies: ['Dominant', 'Jazz', 'Extended'],
    intervals: [0, 4, 7, 10, 14, 18, 21],
    formula: ['1', '3', '5', 'b7', '9', '#11', '13'],
    aliases: ['13(#11)'],
    description: 'The complete Lydian Dominant stack used for radiant modern resolutions.',
  },

  // ALTERED DOMINANT
  {
    id: '7b9',
    name: 'Dominant 7th Flat 9',
    symbol: '7b9',
    family: 'Altered Dominant',
    secondaryFamilies: ['Dominant', 'Jazz'],
    intervals: [0, 4, 7, 10, 13],
    formula: ['1', '3', '5', 'b7', 'b9'],
    aliases: ['7(b9)'],
    description: 'Forms a diminished 7th chord above the root, pulling dramatically to a minor or major tonic.',
  },
  {
    id: '7_s9',
    name: 'Dominant 7th Sharp 9',
    symbol: '7#9',
    family: 'Altered Dominant',
    secondaryFamilies: ['Dominant', 'Jazz'],
    intervals: [0, 4, 7, 10, 15],
    formula: ['1', '3', '5', 'b7', '#9'],
    aliases: ['7(#9)', 'Hendrix Chord'],
    description: 'Iconic rock, blues, and jazz chord superimposing both major and minor third flavors.',
  },
  {
    id: '7b13',
    name: 'Dominant 7th Flat 13',
    symbol: '7b13',
    family: 'Altered Dominant',
    secondaryFamilies: ['Dominant', 'Jazz'],
    intervals: [0, 4, 7, 10, 20],
    formula: ['1', '3', '5', 'b7', 'b13'],
    aliases: ['7(b13)'],
    description: 'Adds a descending chromatic pull toward the fifth of the tonic chord.',
  },
  {
    id: '7alt',
    name: 'Altered Dominant',
    symbol: '7alt',
    family: 'Altered Dominant',
    secondaryFamilies: ['Jazz', 'Dominant'],
    intervals: [0, 4, 8, 10, 13, 15],
    formula: ['1', '3', '#5', 'b7', 'b9', '#9'],
    aliases: ['alt', '7#5b9#9'],
    description: 'Maximum dominant tension from the Super Locrian scale, resolving powerfully in jazz cadences.',
  },
  {
    id: '7b9b5',
    name: 'Dominant 7th b9 b5',
    symbol: '7b9b5',
    family: 'Altered Dominant',
    secondaryFamilies: ['Jazz'],
    intervals: [0, 4, 6, 10, 13],
    formula: ['1', '3', 'b5', 'b7', 'b9'],
    aliases: ['7(b5,b9)'],
    description: 'Sharp symmetrical dominant tension derived from the half-whole diminished scale.',
  },
  {
    id: '7_s9b5',
    name: 'Dominant 7th #9 b5',
    symbol: '7#9b5',
    family: 'Altered Dominant',
    secondaryFamilies: ['Jazz'],
    intervals: [0, 4, 6, 10, 15],
    formula: ['1', '3', 'b5', 'b7', '#9'],
    aliases: ['7(b5,#9)'],
    description: 'Dense altered dominant often voiced over a minor ii-V cadence.',
  },
  {
    id: '7b9_s5',
    name: 'Dominant 7th b9 #5',
    symbol: '7#5b9',
    family: 'Altered Dominant',
    secondaryFamilies: ['Augmented', 'Jazz'],
    intervals: [0, 4, 8, 10, 13],
    formula: ['1', '3', '#5', 'b7', 'b9'],
    aliases: ['7b9#5', 'aug7b9'],
    description: 'Strongly resolves to a minor tonic using the descending b6 and b2 voice leadings.',
  },
  {
    id: '7_s9_s5',
    name: 'Dominant 7th #9 #5',
    symbol: '7#5#9',
    family: 'Altered Dominant',
    secondaryFamilies: ['Augmented', 'Jazz'],
    intervals: [0, 4, 8, 10, 15],
    formula: ['1', '3', '#5', 'b7', '#9'],
    aliases: ['7#9#5', '+7#9'],
    description: 'Thick gospel and jazz dominant tension built around two raised upper extensions.',
  },
  {
    id: '7b9b13',
    name: 'Dominant 7th b9 b13',
    symbol: '7b9b13',
    family: 'Altered Dominant',
    secondaryFamilies: ['Jazz'],
    intervals: [0, 4, 7, 10, 13, 20],
    formula: ['1', '3', '5', 'b7', 'b9', 'b13'],
    aliases: ['7(b9,b13)'],
    description: 'Classic harmonic-minor dominant tension resolving directly into a minor key tonic.',
  },
  {
    id: '13b9',
    name: 'Dominant 13th Flat 9',
    symbol: '13b9',
    family: 'Altered Dominant',
    secondaryFamilies: ['Thirteenth', 'Jazz'],
    intervals: [0, 4, 7, 10, 13, 21],
    formula: ['1', '3', '5', 'b7', 'b9', '13'],
    aliases: ['13(b9)'],
    description: 'Derived from the half-whole diminished scale, pairing bright 13th with tense flat 9.',
  },

  // POWER
  {
    id: '5',
    name: 'Power Chord (5th)',
    symbol: '5',
    family: 'Power',
    intervals: [0, 7],
    formula: ['1', '5'],
    aliases: ['no3', 'P5'],
    description: 'Gender-neutral open fifth interval used in rock, orchestral ostinatos, and cinematic bass.',
  },
  {
    id: '5_oct',
    name: 'Power Chord (Octave)',
    symbol: '5(8)',
    family: 'Power',
    intervals: [0, 7, 12],
    formula: ['1', '5', '8'],
    aliases: ['power octave'],
    description: 'Doubled root power chord delivering punchy low-mid weight without a major or minor third.',
  },

  // QUARTAL
  {
    id: 'quartal_3',
    name: 'Quartal Triad',
    symbol: 'q3',
    family: 'Quartal',
    secondaryFamilies: ['Jazz', 'Other'],
    intervals: [0, 5, 10],
    formula: ['1', '4', 'b7'],
    aliases: ['sus4/b7', '4th triad'],
    description: 'Two stacked perfect fourths providing an open, ambiguous McCoy Tyner–inspired color.',
  },
  {
    id: 'quartal_4',
    name: 'Quartal 4-Note (So What)',
    symbol: 'q4',
    family: 'Quartal',
    secondaryFamilies: ['Jazz'],
    intervals: [0, 5, 10, 15],
    formula: ['1', '4', 'b7', 'b3'],
    aliases: ['4ths', 'stacked 4ths'],
    description: 'Three stacked perfect fourths (closely related to the modal jazz "So What" chord structure).',
  },
  {
    id: 'so_what',
    name: 'So What Chord',
    symbol: 'm11(so what)',
    family: 'Quartal',
    secondaryFamilies: ['Jazz', 'Minor Seventh'],
    intervals: [0, 5, 10, 15, 19],
    formula: ['1', '4', 'b7', 'b3', '5'],
    aliases: ['Bill Evans voicing'],
    description: 'Three stacked perfect fourths topped with a major third — one of jazz’s most iconic voicings.',
  },
  {
    id: 'quintal',
    name: 'Quintal Triad',
    symbol: '5/9',
    family: 'Quartal',
    secondaryFamilies: ['Other'],
    intervals: [0, 7, 14],
    formula: ['1', '5', '9'],
    aliases: ['sus2(no3)', 'stacked 5ths'],
    description: 'Two stacked perfect fifths giving a crystalline, expansive, orchestral feel.',
  },

  // SLASH CHORDS (Common inversions & bass pedal voicings)
  {
    id: 'slash_3',
    name: 'Major (1st Inversion)',
    symbol: '/3',
    family: 'Slash',
    secondaryFamilies: ['Major'],
    intervals: [0, 4, 7],
    formula: ['1', '3', '5'],
    slashBassOffset: 4,
    slashBassDegree: '3',
    aliases: ['first inversion triad'],
    description: 'Major triad voiced with the third in the bass for smooth stepwise bass lines.',
  },
  {
    id: 'slash_5',
    name: 'Major (2nd Inversion)',
    symbol: '/5',
    family: 'Slash',
    secondaryFamilies: ['Major'],
    intervals: [0, 4, 7],
    formula: ['1', '3', '5'],
    slashBassOffset: 7,
    slashBassDegree: '5',
    aliases: ['cadential 6/4'],
    description: 'Major triad voiced with the fifth in the bass, often preparing a dominant resolution.',
  },
  {
    id: 'slash_b7',
    name: 'Major Over b7',
    symbol: '/b7',
    family: 'Slash',
    secondaryFamilies: ['Dominant', 'Jazz'],
    intervals: [0, 4, 7, 10],
    formula: ['1', '3', '5', 'b7'],
    slashBassOffset: 10,
    slashBassDegree: 'b7',
    aliases: ['IV/V style'],
    description: 'Major triad suspended over its minor seventh bass note for rich forward tension.',
  },
  {
    id: 'slash_9_bass',
    name: 'Major Over 2nd (9sus feel)',
    symbol: '/2',
    family: 'Slash',
    secondaryFamilies: ['Suspended', 'Jazz'],
    intervals: [0, 2, 4, 7],
    formula: ['1', '2', '3', '5'],
    slashBassOffset: 2,
    slashBassDegree: '2',
    aliases: ['upper structure triad'],
    description: 'Creates a luminous 13sus sound when a major triad sits a whole step above the bass.',
  },
  {
    id: 'slash_m_b3',
    name: 'Minor (1st Inversion)',
    symbol: 'm/b3',
    family: 'Slash',
    secondaryFamilies: ['Minor'],
    intervals: [0, 3, 7],
    formula: ['1', 'b3', '5'],
    slashBassOffset: 3,
    slashBassDegree: 'b3',
    aliases: ['minor first inversion'],
    description: 'Minor triad resting on its minor third in the bass for lyrical voice leading.',
  },

  // JAZZ / UPPER STRUCTURE / OTHER
  {
    id: 'petrushka',
    name: 'Petrushka Polychord',
    symbol: 'poly(#11b9)',
    family: 'Jazz',
    secondaryFamilies: ['Other', 'Altered Dominant'],
    intervals: [0, 4, 6, 7, 10, 13],
    formula: ['1', '3', 'b5', '5', 'b7', 'b9'],
    aliases: ['tritone polychord'],
    description: 'Superimposes two major triads a tritone apart — famous from Stravinsky and modern jazz.',
  },
  {
    id: 'dream',
    name: 'Dream Chord',
    symbol: 'add(4,5)',
    family: 'Other',
    intervals: [0, 5, 6, 7],
    formula: ['1', '4', 'b5', '5'],
    aliases: ['cluster 4-b5-5'],
    description: 'A tight chromatic shimmer popularized by minimalist and impressionist composers.',
  },
  {
    id: 'maj7_b6',
    name: 'Major 7th Flat 6',
    symbol: 'maj7b6',
    family: 'Other',
    secondaryFamilies: ['Major Seventh', 'Jazz'],
    intervals: [0, 4, 7, 8, 11],
    formula: ['1', '3', '5', 'b6', '7'],
    aliases: ['Harmonic Major 7'],
    description: 'Directly derived from the Harmonic Major scale, evoking bittersweet vintage cinema.',
  },
  {
    id: 'm7b9',
    name: 'Minor 7th Flat 9 (Phrygian)',
    symbol: 'm7b9',
    family: 'Jazz',
    secondaryFamilies: ['Minor Seventh', 'Other'],
    intervals: [0, 3, 7, 10, 13],
    formula: ['1', 'b3', '5', 'b7', 'b9'],
    aliases: ['susb9 minor'],
    description: 'Dark Phrygian minor chord featuring the haunting minor-second/flat-nine tension.',
  },
  {
    id: '7susb9',
    name: 'Dominant 7th Sus4 b9',
    symbol: '7susb9',
    family: 'Jazz',
    secondaryFamilies: ['Suspended', 'Altered Dominant'],
    intervals: [0, 5, 7, 10, 13],
    formula: ['1', '4', '5', 'b7', 'b9'],
    aliases: ['susb9', 'Phrygian chord'],
    description: 'Signature chord of the Dorian b2 mode combining a smooth 4th with an exotic b9.',
  },
  {
    id: 'mystic',
    name: 'Mystic Chord (Scriabin)',
    symbol: '7#11(9,13)',
    family: 'Jazz',
    secondaryFamilies: ['Extended', 'Other'],
    intervals: [0, 6, 10, 16, 21, 26],
    formula: ['1', '#4', 'b7', '3', '6', '9'],
    aliases: ['Prometheus chord'],
    description: 'Scriabin’s famous six-note synthetic chord stacked in augmented, diminished, and perfect fourths.',
  },
  {
    id: 'hendrix_alt',
    name: 'Dominant 7th b9 #9',
    symbol: '7b9#9',
    family: 'Altered Dominant',
    secondaryFamilies: ['Jazz'],
    intervals: [0, 4, 7, 10, 13, 15],
    formula: ['1', '3', '5', 'b7', 'b9', '#9'],
    aliases: ['7(b9,#9)'],
    description: 'Double-altered ninths generating thick bebop and blues tension before resolving.',
  },
  {
    id: 'major_pent_chord',
    name: 'Major Pentatonic Cluster',
    symbol: 'maj(6/9)',
    family: 'Extended',
    secondaryFamilies: ['Other', 'Sixth'],
    intervals: [0, 2, 4, 7, 9],
    formula: ['1', '2', '3', '5', '6'],
    aliases: ['close 6/9'],
    description: 'Close-position arrangement of all five tones of the major pentatonic scale.',
  },
  {
    id: 'm7_11_no9',
    name: 'Minor 7th Add 11',
    symbol: 'm7(add11)',
    family: 'Eleventh',
    secondaryFamilies: ['Minor Seventh'],
    intervals: [0, 3, 7, 10, 17],
    formula: ['1', 'b3', '5', 'b7', '11'],
    aliases: ['m11(no9)'],
    description: 'Clean minor 11th voicing without the 9th for open acoustic and worship chord palettes.',
  },
  {
    id: 'maj7_add6',
    name: 'Major 7th Add 6',
    symbol: 'maj7(add6)',
    family: 'Major Seventh',
    secondaryFamilies: ['Sixth'],
    intervals: [0, 4, 7, 9, 11],
    formula: ['1', '3', '5', '6', '7'],
    aliases: ['maj13(no9)'],
    description: 'Places the 6th and 7th adjacent inside a major chord for lush close harmony.',
  },
  {
    id: 'm_add_b6',
    name: 'Minor Add b6',
    symbol: 'm(addb6)',
    family: 'Added-Tone',
    secondaryFamilies: ['Minor'],
    intervals: [0, 3, 7, 8],
    formula: ['1', 'b3', '5', 'b6'],
    aliases: ['min(b6)'],
    description: 'Evocative Aeolian color with the minor sixth rubbing warmly against the fifth.',
  },
];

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

  let symbol = `${rootName}${template.symbol}`;
  if (isSlash) {
    const prefix = template.id === 'slash_m_b3' ? 'm' : '';
    symbol = `${rootName}${prefix}/${bassNoteName}`;
  }

  let enharmonicEquivalent: ChordInstance['enharmonicEquivalent'];
  if (rootAltName) {
    const altNotes = template.intervals.map((iv, idx) =>
      spellNoteByDegree(rootAltName, iv, template.formula[idx] ?? '1', notation === 'flat' ? 'sharp' : 'flat')
    );
    const altBassNote = isSlash
      ? spellNoteByDegree(
          rootAltName,
          template.slashBassOffset ?? 0,
          template.slashBassDegree ?? '1',
          notation === 'flat' ? 'sharp' : 'flat'
        )
      : rootAltName;
    const altSymbol = isSlash
      ? `${rootAltName}${template.id === 'slash_m_b3' ? 'm' : ''}/${altBassNote}`
      : `${rootAltName}${template.symbol}`;
    enharmonicEquivalent = {
      rootName: rootAltName,
      symbol: altSymbol,
      notes: altNotes,
    };
  }

  const aliases = (template.aliases ?? []).map((a) => {
    if (a.includes('chord') || a.includes('voicing') || a.includes('triad') || a.includes('dyad') || a.includes('style') || a.includes('cluster') || a.includes('octave') || a.includes('inversion')) {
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

/**
 * Compute all inversions of a chord starting at a base MIDI octave (default octave 3 = C3-B3 range or 4 = C4).
 * Ensures every inversion stacks upward cleanly from the selected bass note.
 */
export function getChordInversions(
  chord: ChordInstance,
  baseOctave = 4
): ChordInversion[] {
  const baseRootMidi = (baseOctave + 1) * 12 + chord.rootPc;
  // Build raw ascending root-position MIDI voicing
  const rawMidis = chord.intervals.map((iv) => baseRootMidi + iv);
  const uniqueCount = rawMidis.length;
  const inversions: ChordInversion[] = [];

  for (let inv = 0; inv < uniqueCount; inv++) {
    const rotatedMidis: number[] = [];
    for (let i = 0; i < uniqueCount; i++) {
      const idx = (inv + i) % uniqueCount;
      let midi = rawMidis[idx];
      if (idx < inv) {
        while (midi <= (rotatedMidis[rotatedMidis.length - 1] ?? baseRootMidi)) {
          midi += 12;
        }
      } else if (rotatedMidis.length > 0) {
        while (midi <= rotatedMidis[rotatedMidis.length - 1]) {
          midi += 12;
        }
      }
      rotatedMidis.push(midi);
    }

    // Keep higher inversions from climbing off the top of the keyboard
    if (rotatedMidis[rotatedMidis.length - 1] > 96) {
      for (let k = 0; k < rotatedMidis.length; k++) rotatedMidis[k] -= 12;
    }

    const rotatedNotes: string[] = [];
    const rotatedPcs: PitchClass[] = [];
    for (let i = 0; i < uniqueCount; i++) {
      const idx = (inv + i) % uniqueCount;
      rotatedNotes.push(chord.notes[idx]);
      rotatedPcs.push(mod12(chord.rootPc + chord.intervals[idx]));
    }

    const bassPc = rotatedPcs[0];
    const bassNote = rotatedNotes[0];
    const symbol =
      inv === 0
        ? chord.symbol
        : chord.isSlash
          ? `${chord.symbol.split('/')[0]}/${bassNote}`
          : `${chord.symbol}/${bassNote}`;

    inversions.push({
      index: inv,
      label: ORDINAL_LABELS[inv] ?? `${inv}th Inversion`,
      shortLabel: ORDINAL_SHORT[inv] ?? `${inv}th`,
      bassPc,
      bassNote,
      symbol,
      midiNotes: rotatedMidis,
      notes: rotatedNotes,
      pitchClasses: rotatedPcs,
    });
  }

  return inversions;
}
