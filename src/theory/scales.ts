import {
  ALL_PITCH_CLASSES,
  chooseRootSpelling,
  ENHARMONIC_PAIRS,
  FLAT_NAMES,
  mod12,
  semitoneDiffStepLabel,
  SHARP_NAMES,
  spellNoteByDegree,
} from './notes';
import {
  DerivedChord,
  NotationMode,
  PitchClass,
  ScaleFamily,
  ScaleInstance,
  ScaleTemplate,
} from './types';

export const SCALE_FAMILIES: readonly ScaleFamily[] = [
  'Major',
  'Minor',
  'Modes',
  'Pentatonic',
  'Blues',
  'Symmetrical',
  'Bebop',
  'Exotic & World',
  'Jazz',
];

function computeStepPattern(intervals: number[]): string[] {
  const steps: string[] = [];
  for (let i = 0; i < intervals.length; i++) {
    const curr = intervals[i];
    const next = i < intervals.length - 1 ? intervals[i + 1] : 12;
    steps.push(semitoneDiffStepLabel(next - curr));
  }
  return steps;
}

const RAW_SCALE_TEMPLATES: Omit<ScaleTemplate, 'stepPattern'>[] = [
  // MAJOR
  {
    id: 'major',
    name: 'Major Scale',
    family: 'Major',
    intervals: [0, 2, 4, 5, 7, 9, 11],
    formula: ['1', '2', '3', '4', '5', '6', '7'],
    aliases: ['Ionian', 'Diatonic Major'],
    parentModeId: 'major',
    modeDegree: 1,
    description: 'The foundation of Western tonal music, producing bright, balanced diatonic harmony.',
    mood: 'Bright, resolved, joyful',
  },
  {
    id: 'harmonic_major',
    name: 'Harmonic Major',
    family: 'Major',
    intervals: [0, 2, 4, 5, 7, 8, 11],
    formula: ['1', '2', '3', '4', '5', 'b6', '7'],
    aliases: ['Major b6', 'Ionian b6'],
    description: 'A major scale with a lowered sixth, fusing warm major tonality with dramatic augmented-second tension.',
    mood: 'Bittersweet, nostalgic, orchestral',
  },
  {
    id: 'double_harmonic_major',
    name: 'Double Harmonic Major',
    family: 'Major',
    intervals: [0, 1, 4, 5, 7, 8, 11],
    formula: ['1', 'b2', '3', '4', '5', 'b6', '7'],
    aliases: ['Byzantine', 'Arabic Major', 'Gypsy Major', 'Bhairav Thaat'],
    description: 'Features two symmetrical augmented seconds (b2–3 and b6–7), creating iconic Middle Eastern and Indian Bhairav flavor.',
    mood: 'Dramatic, regal, exotic',
  },

  // MINOR
  {
    id: 'natural_minor',
    name: 'Natural Minor',
    family: 'Minor',
    intervals: [0, 2, 3, 5, 7, 8, 10],
    formula: ['1', '2', 'b3', '4', '5', 'b6', 'b7'],
    aliases: ['Aeolian', 'Relative Minor'],
    parentModeId: 'major',
    modeDegree: 6,
    description: 'The pure diatonic minor scale sharing all pitch classes with its relative major scale a minor third above.',
    mood: 'Melancholic, reflective, soulful',
  },
  {
    id: 'harmonic_minor',
    name: 'Harmonic Minor',
    family: 'Minor',
    intervals: [0, 2, 3, 5, 7, 8, 11],
    formula: ['1', '2', 'b3', '4', '5', 'b6', '7'],
    aliases: ['Aeolian #7'],
    description: 'Raises the 7th degree of natural minor to create a true leading tone and powerful dominant V7 chord.',
    mood: 'Passionate, classical, dramatic',
  },
  {
    id: 'melodic_minor',
    name: 'Melodic Minor (Jazz Minor)',
    family: 'Minor',
    intervals: [0, 2, 3, 5, 7, 9, 11],
    formula: ['1', '2', 'b3', '4', '5', '6', '7'],
    aliases: ['Jazz Minor', 'Ionian b3', 'Ascending Melodic Minor'],
    parentModeId: 'melodic_minor',
    modeDegree: 1,
    description: 'A major scale with only the 3rd lowered. The parent scale of Altered, Lydian Dominant, and Locrian #2 jazz modes.',
    mood: 'Sleek, sophisticated, cinematic',
  },

  // MODES (of the Major Scale)
  {
    id: 'ionian',
    name: 'Ionian Mode',
    family: 'Modes',
    intervals: [0, 2, 4, 5, 7, 9, 11],
    formula: ['1', '2', '3', '4', '5', '6', '7'],
    aliases: ['Major Mode', '1st Mode of Major'],
    parentModeId: 'major',
    modeDegree: 1,
    description: 'The first mode of the major scale — bright, stable, and home to classic tonal resolution.',
    mood: 'Stable, radiant, optimistic',
  },
  {
    id: 'dorian',
    name: 'Dorian Mode',
    family: 'Modes',
    intervals: [0, 2, 3, 5, 7, 9, 10],
    formula: ['1', '2', 'b3', '4', '5', '6', 'b7'],
    aliases: ['2nd Mode of Major'],
    parentModeId: 'major',
    modeDegree: 2,
    description: 'A minor mode elevated by its characteristic natural 6th. Essential for jazz, funk, rock, and Celtic music.',
    mood: 'Cool, soulful, bittersweet',
  },
  {
    id: 'phrygian',
    name: 'Phrygian Mode',
    family: 'Modes',
    intervals: [0, 1, 3, 5, 7, 8, 10],
    formula: ['1', 'b2', 'b3', '4', '5', 'b6', 'b7'],
    aliases: ['3rd Mode of Major'],
    parentModeId: 'major',
    modeDegree: 3,
    description: 'Dark minor mode defined by its ominous half-step b2 above the tonic.',
    mood: 'Dark, Spanish, tense',
  },
  {
    id: 'lydian',
    name: 'Lydian Mode',
    family: 'Modes',
    intervals: [0, 2, 4, 6, 7, 9, 11],
    formula: ['1', '2', '3', '#4', '5', '6', '7'],
    aliases: ['4th Mode of Major'],
    parentModeId: 'major',
    modeDegree: 4,
    description: 'A major mode brightened further by a raised #4. Beloved by film composers for its wonder and lift.',
    mood: 'Dreamy, soaring, futuristic',
  },
  {
    id: 'mixolydian',
    name: 'Mixolydian Mode',
    family: 'Modes',
    intervals: [0, 2, 4, 5, 7, 9, 10],
    formula: ['1', '2', '3', '4', '5', '6', 'b7'],
    aliases: ['5th Mode of Major', 'Dominant Scale'],
    parentModeId: 'major',
    modeDegree: 5,
    description: 'Major scale with a relaxed flat 7th — the cornerstone of blues-rock, pop grooves, and dominant V7 chords.',
    mood: 'Upbeat, groovy, bluesy',
  },
  {
    id: 'aeolian',
    name: 'Aeolian Mode',
    family: 'Modes',
    intervals: [0, 2, 3, 5, 7, 8, 10],
    formula: ['1', '2', 'b3', '4', '5', 'b6', 'b7'],
    aliases: ['Natural Minor Mode', '6th Mode of Major'],
    parentModeId: 'major',
    modeDegree: 6,
    description: 'The sixth mode of the major scale, identical to natural minor with a classic minor-sixth sadness.',
    mood: 'Sad, lyrical, grounded',
  },
  {
    id: 'locrian',
    name: 'Locrian Mode',
    family: 'Modes',
    intervals: [0, 1, 3, 5, 6, 8, 10],
    formula: ['1', 'b2', 'b3', '4', 'b5', 'b6', 'b7'],
    aliases: ['7th Mode of Major'],
    parentModeId: 'major',
    modeDegree: 7,
    description: 'The darkest diatonic mode, built over a half-diminished chord with both b2 and b5 destabilizing the root.',
    mood: 'Unstable, brooding, dissonant',
  },

  // PENTATONIC
  {
    id: 'major_pentatonic',
    name: 'Major Pentatonic',
    family: 'Pentatonic',
    intervals: [0, 2, 4, 7, 9],
    formula: ['1', '2', '3', '5', '6'],
    aliases: ['Gong Scale', 'Bhupali Raga'],
    description: 'Five-note scale removing the 4th and 7th semitone tensions for universally consonant melodies.',
    mood: 'Open, cheerful, vocal',
  },
  {
    id: 'minor_pentatonic',
    name: 'Minor Pentatonic',
    family: 'Pentatonic',
    intervals: [0, 3, 5, 7, 10],
    formula: ['1', 'b3', '4', '5', 'b7'],
    aliases: ['Relative Minor Pentatonic', 'Dhani Raga'],
    description: 'The quintessential improvisation scale across blues, rock, pop, gospel, and contemporary jazz.',
    mood: 'Soulful, bold, expressive',
  },
  {
    id: 'egyptian_pentatonic',
    name: 'Egyptian (Suspended) Pentatonic',
    family: 'Pentatonic',
    intervals: [0, 2, 5, 7, 10],
    formula: ['1', '2', '4', '5', 'b7'],
    aliases: ['Suspended Pentatonic', 'Raga Megh'],
    description: 'A neutral five-note scale containing no third, allowing melodies to float between major and minor.',
    mood: 'Open, ancient, ambiguous',
  },
  {
    id: 'dominant_pentatonic',
    name: 'Dominant Pentatonic',
    family: 'Pentatonic',
    intervals: [0, 2, 4, 7, 10],
    formula: ['1', '2', '3', '5', 'b7'],
    aliases: ['Mixolydian Pentatonic'],
    description: 'Outlines a dominant 9th sound with zero avoid notes for funk and jazz comping.',
    mood: 'Groovy, sunny, bluesy',
  },
  {
    id: 'yo_pentatonic',
    name: 'Yo Scale (Japanese)',
    family: 'Pentatonic',
    intervals: [0, 2, 5, 7, 9],
    formula: ['1', '2', '4', '5', '6'],
    aliases: ['Ritsu Scale', 'Japanese Folk'],
    description: 'Traditional bright Japanese pentatonic scale free of half steps, used in folk music and court melodies.',
    mood: 'Serene, pastoral, pure',
  },
  {
    id: 'hirajoshi',
    name: 'Hirajoshi Scale',
    family: 'Pentatonic',
    intervals: [0, 2, 3, 7, 8],
    formula: ['1', '2', 'b3', '5', 'b6'],
    aliases: ['Japanese Koto Scale'],
    description: 'A haunting traditional Japanese five-note tuning adapted from the koto.',
    mood: 'Haunting, delicate, reflective',
  },
  {
    id: 'in_sen',
    name: 'In Sen Scale',
    family: 'Pentatonic',
    intervals: [0, 1, 5, 7, 10],
    formula: ['1', 'b2', '4', '5', 'b7'],
    aliases: ['Japanese Insen'],
    description: 'A stark, meditative Japanese pentatonic combining a dark b2 with open fourths and fifths.',
    mood: 'Sparse, meditative, mysterious',
  },
  {
    id: 'kumoi',
    name: 'Kumoi Scale',
    family: 'Pentatonic',
    intervals: [0, 2, 3, 7, 9],
    formula: ['1', '2', 'b3', '5', '6'],
    aliases: ['Japanese Dorian Pentatonic'],
    description: 'Captures the sweet-sad essence of Dorian in five crisp notes.',
    mood: 'Poetic, calm, poignant',
  },
  {
    id: 'iwato',
    name: 'Iwato Scale',
    family: 'Pentatonic',
    intervals: [0, 1, 5, 6, 10],
    formula: ['1', 'b2', '4', 'b5', 'b7'],
    aliases: ['Japanese Iwato'],
    description: 'Features two tritones and semitone tension for deeply somber, shadowy improvisation.',
    mood: 'Shadowy, stark, dramatic',
  },
  {
    id: 'pelog',
    name: 'Pelog Scale',
    family: 'Pentatonic',
    intervals: [0, 1, 3, 7, 8],
    formula: ['1', 'b2', 'b3', '5', 'b6'],
    aliases: ['Balinese Gamelan'],
    description: '12-tone approximation of the Indonesian gamelan Pelog pentatonic tuning.',
    mood: 'Mystical, shimmering, hypnotic',
  },

  // BLUES
  {
    id: 'minor_blues',
    name: 'Minor Blues',
    family: 'Blues',
    intervals: [0, 3, 5, 6, 7, 10],
    formula: ['1', 'b3', '4', 'b5', '5', 'b7'],
    aliases: ['Blues Scale', 'Hexatonic Blues'],
    description: 'The minor pentatonic enriched with the signature chromatic "blue note" (b5/#4).',
    mood: 'Gritty, soulful, expressive',
  },
  {
    id: 'major_blues',
    name: 'Major Blues',
    family: 'Blues',
    intervals: [0, 2, 3, 4, 7, 9],
    formula: ['1', '2', 'b3', '3', '5', '6'],
    aliases: ['Country Blues', 'Gospel Blues'],
    description: 'Major pentatonic colored with a slipping b3 blue note bridging minor and major thirds.',
    mood: 'Joyful, swaggering, warm',
  },
  {
    id: 'composite_blues',
    name: 'Composite Blues (9-Note)',
    family: 'Blues',
    intervals: [0, 2, 3, 4, 5, 6, 7, 9, 10],
    formula: ['1', '2', 'b3', '3', '4', 'b5', '5', '6', 'b7'],
    aliases: ['Major/Minor Blues Hybrid'],
    description: 'Merges major and minor blues scales into a versatile jazz-blues soloing palette.',
    mood: 'Fluid, chromatic, swinging',
  },

  // SYMMETRICAL
  {
    id: 'whole_tone',
    name: 'Whole Tone',
    family: 'Symmetrical',
    intervals: [0, 2, 4, 6, 8, 10],
    formula: ['1', '2', '3', '#4', '#5', 'b7'],
    aliases: ['Debussy Scale', 'Hexatonic Whole Tone'],
    description: 'Six notes separated exclusively by whole steps — dissolves traditional tonal gravity.',
    mood: 'Floating, dreamlike, impressionist',
  },
  {
    id: 'chromatic',
    name: 'Chromatic Scale',
    family: 'Symmetrical',
    intervals: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
    formula: ['1', 'b2', '2', 'b3', '3', '4', 'b5', '5', 'b6', '6', 'b7', '7'],
    aliases: ['12-Tone Scale'],
    description: 'Contains all twelve equal-tempered pitch classes separated by half steps.',
    mood: 'Complete, passing, transitional',
  },
  {
    id: 'whole_half_dim',
    name: 'Whole-Half Diminished',
    family: 'Symmetrical',
    intervals: [0, 2, 3, 5, 6, 8, 9, 11],
    formula: ['1', '2', 'b3', '4', 'b5', 'b6', 'bb7', '7'],
    aliases: ['Octatonic W-H', 'Diminished Scale'],
    description: 'Alternates whole and half steps; the primary scale over diminished 7th chords.',
    mood: 'Suspenseful, symmetrical, tense',
  },
  {
    id: 'half_whole_dim',
    name: 'Half-Whole Diminished',
    family: 'Symmetrical',
    intervals: [0, 1, 3, 4, 6, 7, 9, 10],
    formula: ['1', 'b2', 'b3', '3', '#4', '5', '6', 'b7'],
    aliases: ['Octatonic H-W', 'Dominant Diminished'],
    description: 'Alternates half and whole steps; ideal over 7b9, 7#9, 7#11, and 13b9 dominants.',
    mood: 'Electric, jagged, bebop-dominant',
  },
  {
    id: 'augmented_hex',
    name: 'Augmented Hexatonic',
    family: 'Symmetrical',
    intervals: [0, 3, 4, 7, 8, 11],
    formula: ['1', 'b3', '3', '5', '#5', '7'],
    aliases: ['Symmetrical Augmented', 'Coltrane Scale'],
    description: 'Two augmented triads a half step apart — alternates minor 3rds and semitones.',
    mood: 'Kaleidoscopic, angular, modern',
  },

  // BEBOP
  {
    id: 'bebop_major',
    name: 'Bebop Major',
    family: 'Bebop',
    intervals: [0, 2, 4, 5, 7, 8, 9, 11],
    formula: ['1', '2', '3', '4', '5', '#5', '6', '7'],
    aliases: ['Major 6th Diminished'],
    description: 'Major scale plus a chromatic passing tone between 5 and 6 so chord tones land on downbeats.',
    mood: 'Swinging, classic jazz, upbeat',
  },
  {
    id: 'bebop_dominant',
    name: 'Bebop Dominant',
    family: 'Bebop',
    intervals: [0, 2, 4, 5, 7, 9, 10, 11],
    formula: ['1', '2', '3', '4', '5', '6', 'b7', '7'],
    aliases: ['Bebop Mixolydian'],
    description: 'Mixolydian with an added major 7th passing tone — the workhorse of classic bebop lines.',
    mood: 'Brisk, swinging, agile',
  },
  {
    id: 'bebop_dorian',
    name: 'Bebop Dorian',
    family: 'Bebop',
    intervals: [0, 2, 3, 4, 5, 7, 9, 10],
    formula: ['1', '2', 'b3', '3', '4', '5', '6', 'b7'],
    aliases: ['Bebop Minor'],
    description: 'Dorian mode with a chromatic major 3rd connecting b3 and 4 over ii7–V7 progressions.',
    mood: 'Groovy, fluid, sophisticated',
  },
  {
    id: 'bebop_harmonic_minor',
    name: 'Bebop Harmonic Minor',
    family: 'Bebop',
    intervals: [0, 2, 3, 5, 7, 8, 10, 11],
    formula: ['1', '2', 'b3', '4', '5', 'b6', 'b7', '7'],
    aliases: ['Bebop Minor 2'],
    description: 'Blends natural and harmonic minor by including both b7 and leading-tone 7.',
    mood: 'Dramatic, fluid, intricate',
  },

  // EXOTIC & WORLD SCALES
  {
    id: 'hungarian_minor',
    name: 'Hungarian Minor',
    family: 'Exotic & World',
    intervals: [0, 2, 3, 6, 7, 8, 11],
    formula: ['1', '2', 'b3', '#4', '5', 'b6', '7'],
    aliases: ['Gypsy Minor', 'Double Harmonic Minor'],
    description: 'Harmonic minor with a raised #4, creating two haunting augmented seconds.',
    mood: 'Fiery, gothic, theatrical',
  },
  {
    id: 'hungarian_major',
    name: 'Hungarian Major',
    family: 'Exotic & World',
    intervals: [0, 3, 4, 6, 7, 9, 10],
    formula: ['1', '#2', '3', '#4', '5', '6', 'b7'],
    aliases: ['Lydian Dominant #2'],
    description: 'Unusual folk-inspired dominant scale with both a raised 2nd and raised 4th.',
    mood: 'Bold, eccentric, energetic',
  },
  {
    id: 'persian',
    name: 'Persian Scale',
    family: 'Exotic & World',
    intervals: [0, 1, 4, 5, 6, 8, 11],
    formula: ['1', 'b2', '3', '4', 'b5', 'b6', '7'],
    aliases: ['Lowered 5th Double Harmonic'],
    description: 'A dazzling, ornate scale featuring a diminished 5th alongside two augmented seconds.',
    mood: 'Opulent, ancient, suspenseful',
  },
  {
    id: 'byzantine',
    name: 'Byzantine Scale',
    family: 'Exotic & World',
    intervals: [0, 1, 4, 5, 7, 8, 11],
    formula: ['1', 'b2', '3', '4', '5', 'b6', '7'],
    aliases: ['Double Harmonic', 'Hijaz Kar', 'Bhairav'],
    description: 'Timeless Mediterranean and Middle Eastern scale famed for its dramatic half-step resolutions.',
    mood: 'Epic, mystic, ornate',
  },
  {
    id: 'phrygian_dominant',
    name: 'Phrygian Dominant',
    family: 'Exotic & World',
    intervals: [0, 1, 4, 5, 7, 8, 10],
    formula: ['1', 'b2', '3', '4', '5', 'b6', 'b7'],
    aliases: ['Spanish Phrygian', 'Hijaz', 'Freygish', '5th Mode of Harmonic Minor'],
    description: 'The iconic fifth mode of harmonic minor used across flamenco, klezmer, metal, and film music.',
    mood: 'Fiery, Spanish, intense',
  },
  {
    id: 'neapolitan_minor',
    name: 'Neapolitan Minor',
    family: 'Exotic & World',
    intervals: [0, 1, 3, 5, 7, 8, 11],
    formula: ['1', 'b2', 'b3', '4', '5', 'b6', '7'],
    aliases: ['Harmonic Minor b2'],
    description: 'Combines the dark lowered 2nd of Phrygian with the piercing leading tone of harmonic minor.',
    mood: 'Operatic, tragic, romantic',
  },
  {
    id: 'neapolitan_major',
    name: 'Neapolitan Major',
    family: 'Exotic & World',
    intervals: [0, 1, 3, 5, 7, 9, 11],
    formula: ['1', 'b2', 'b3', '4', '5', '6', '7'],
    aliases: ['Melodic Minor b2'],
    description: 'Rare classical scale uniting a Phrygian lower half with an ascending major upper half.',
    mood: 'Surreal, noble, sweeping',
  },
  {
    id: 'enigmatic',
    name: 'Enigmatic Scale',
    family: 'Exotic & World',
    intervals: [0, 1, 4, 6, 8, 10, 11],
    formula: ['1', 'b2', '3', '#4', '#5', '#6', '7'],
    aliases: ['Verdi Enigmatic'],
    description: 'Devised by Giuseppe Verdi as a harmonic puzzle featuring nearly every possible chromatic color.',
    mood: 'Cryptic, otherworldly, restless',
  },
  {
    id: 'ukrainian_dorian',
    name: 'Ukrainian Dorian (Misheberak)',
    family: 'Exotic & World',
    intervals: [0, 2, 3, 6, 7, 9, 10],
    formula: ['1', '2', 'b3', '#4', '5', '6', 'b7'],
    aliases: ['Romanian Minor', 'Dorian #4', '4th Mode of Harmonic Minor'],
    description: 'Evocative Dorian scale with a raised #4 creating a poignant klezmer and Eastern European lift.',
    mood: 'Wistful, dance-like, soulful',
  },
  {
    id: 'japanese_akebono',
    name: 'Japanese Akebono',
    family: 'Exotic & World',
    intervals: [0, 2, 3, 7, 9],
    formula: ['1', '2', 'b3', '5', '6'],
    aliases: ['Akebono Pentatonic'],
    description: 'Named after dawn in Japanese poetry; delicate five-note minor contour without the 4th or 7th.',
    mood: 'Dawn-like, quiet, delicate',
  },
  {
    id: 'prometheus',
    name: 'Prometheus Scale',
    family: 'Exotic & World',
    intervals: [0, 2, 4, 6, 9, 10],
    formula: ['1', '2', '3', '#4', '6', 'b7'],
    aliases: ['Mystic Hexatonic', 'Lydian Dominant (no 5)'],
    description: 'Hexatonic scale underlying Scriabin’s famous Mystic Chord.',
    mood: 'Luminous, floating, impressionist',
  },
  {
    id: 'tritone_scale',
    name: 'Tritone Scale',
    family: 'Exotic & World',
    intervals: [0, 1, 4, 6, 7, 10],
    formula: ['1', 'b2', '3', 'b5', '5', 'b7'],
    aliases: ['Petrushka Scale'],
    description: 'Two major triads a tritone apart creating crisp bitonal tension.',
    mood: 'Angular, fiery, modernist',
  },

  // JAZZ (Melodic Minor Modes & Extensions)
  {
    id: 'altered',
    name: 'Altered Scale (Super Locrian)',
    family: 'Jazz',
    intervals: [0, 1, 3, 4, 6, 8, 10],
    formula: ['1', 'b2', 'b3', 'b4', 'b5', 'b6', 'b7'],
    aliases: ['Super Locrian', 'Diminished Whole Tone', '7th Mode of Melodic Minor'],
    parentModeId: 'melodic_minor',
    modeDegree: 7,
    description: 'Contains every possible altered tension (b9, #9, b5/#11, b13) over a dominant 7th chord.',
    mood: 'Maximum dominant tension, modern jazz',
  },
  {
    id: 'lydian_dominant',
    name: 'Lydian Dominant',
    family: 'Jazz',
    intervals: [0, 2, 4, 6, 7, 9, 10],
    formula: ['1', '2', '3', '#4', '5', '6', 'b7'],
    aliases: ['Lydian b7', 'Overtone Scale', 'Acoustic Scale', '4th Mode of Melodic Minor'],
    parentModeId: 'melodic_minor',
    modeDegree: 4,
    description: 'Combines Lydian’s #4 with Mixolydian’s b7 — the go-to scale for 7#11 chords and tritone subs.',
    mood: 'Bright, edgy, adventurous',
  },
  {
    id: 'mixolydian_b6',
    name: 'Mixolydian b6 (Aeolian Dominant)',
    family: 'Jazz',
    intervals: [0, 2, 4, 5, 7, 8, 10],
    formula: ['1', '2', '3', '4', '5', 'b6', 'b7'],
    aliases: ['Hindu Scale', 'Melodic Major', '5th Mode of Melodic Minor'],
    parentModeId: 'melodic_minor',
    modeDegree: 5,
    description: 'Blends a warm major lower tetrachord with a poignant minor upper tetrachord.',
    mood: 'Cinematic, bittersweet, heroic',
  },
  {
    id: 'locrian_sharp2',
    name: 'Locrian #2 (Half-Diminished)',
    family: 'Jazz',
    intervals: [0, 2, 3, 5, 6, 8, 10],
    formula: ['1', '2', 'b3', '4', 'b5', 'b6', 'b7'],
    aliases: ['Half-Diminished Scale', 'Aeolian b5', '6th Mode of Melodic Minor'],
    parentModeId: 'melodic_minor',
    modeDegree: 6,
    description: 'Removes the harsh b2 of standard Locrian, making it the preferred solo scale over m7b5 chords.',
    mood: 'Smoky, lyrical, introspective',
  },
  {
    id: 'lydian_augmented',
    name: 'Lydian Augmented',
    family: 'Jazz',
    intervals: [0, 2, 4, 6, 8, 9, 11],
    formula: ['1', '2', '3', '#4', '#5', '6', '7'],
    aliases: ['Lydian #5', '3rd Mode of Melodic Minor'],
    parentModeId: 'melodic_minor',
    modeDegree: 3,
    description: 'Pairs both #4 and #5 over a maj7#5 chord for dazzling modern jazz color.',
    mood: 'Airy, radiant, futuristic',
  },
  {
    id: 'dorian_b2',
    name: 'Dorian b2 (Phrygian #6)',
    family: 'Jazz',
    intervals: [0, 1, 3, 5, 7, 9, 10],
    formula: ['1', 'b2', 'b3', '4', '5', '6', 'b7'],
    aliases: ['Phrygian #6', 'Javanese Scale', '2nd Mode of Melodic Minor'],
    parentModeId: 'melodic_minor',
    modeDegree: 2,
    description: 'Rich exotic minor scale built over 7susb9 chords — balances dark b2 against luminous major 6th.',
    mood: 'Velvet, dark, intriguing',
  },
  {
    id: 'ultralocrian',
    name: 'Ultralocrian (Super Locrian bb7)',
    family: 'Jazz',
    intervals: [0, 1, 3, 4, 6, 8, 9],
    formula: ['1', 'b2', 'b3', 'b4', 'b5', 'b6', 'bb7'],
    aliases: ['7th Mode of Harmonic Minor', 'Altered Diminished'],
    description: 'The seventh mode of harmonic minor; deeply tense over fully diminished 7th chords.',
    mood: 'Haunting, severe, dissonant',
  },
];

export const SCALE_TEMPLATES: readonly ScaleTemplate[] = RAW_SCALE_TEMPLATES.map((t) => ({
  ...t,
  stepPattern: computeStepPattern(t.intervals),
}));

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
  } else if (scale.templateId === 'harmonic_minor') {
    const phrygDom = getScaleById(`${mod12(scale.rootPc + 7)}:phrygian_dominant`, notation);
    const ukr = getScaleById(`${mod12(scale.rootPc + 5)}:ukrainian_dorian`, notation);
    const ultra = getScaleById(`${mod12(scale.rootPc + 11)}:ultralocrian`, notation);
    if (phrygDom) relatedModes.push(phrygDom);
    if (ukr) relatedModes.push(ukr);
    if (ultra) relatedModes.push(ultra);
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
