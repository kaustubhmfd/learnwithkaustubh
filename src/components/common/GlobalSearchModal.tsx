import React, { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Activity,
  AudioLines,
  Clock,
  Compass,
  Ear,
  Gamepad2,
  GraduationCap,
  KeyRound,
  Keyboard,
  Layers,
  Music2,
  Scissors,
  Search,
  X,
} from 'lucide-react';
import { useAppData } from '../../contexts/AppDataContext';
import { MiniGameRoute, UtilityToolRoute } from '../../routing/router';
import { getAllChords } from '../../theory/chords';
import { getAllScales } from '../../theory/scales';
import { ChordInstance, NotationMode, ScaleInstance } from '../../types/theory';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import { prefersReducedMotion, useModalFocus } from '../../hooks/useModalFocus';

interface UtilitySearchItem {
  id: Exclude<UtilityToolRoute, 'dashboard'>;
  title: string;
  subtitle: string;
  meta: string;
  accentClass: string;
  icon: typeof KeyRound;
  phrases: readonly string[];
  keywords: readonly string[];
  searchText: string;
}

const MUSIC_UTILITY_ITEMS: readonly UtilitySearchItem[] = [
  {
    id: 'key',
    title: 'Key Finder',
    subtitle: 'Detect musical key, major/minor mode & relative keys',
    meta: 'Utility',
    accentClass: 'text-violet-300',
    icon: KeyRound,
    phrases: [
      'key finder',
      'musical key',
      'find key',
      'detect key',
      'scale finder',
      'relative key',
      'major minor key',
      'song key',
    ],
    keywords: [
      'key',
      'keys',
      'finder',
      'pitch',
      'tonic',
      'chroma',
      'scale',
      'audio',
      'utility',
      'utilities',
      'music utility',
      'music utilities',
    ],
    searchText:
      'key finder musical key find key detect key song key relative key major minor mode tonic pitch class chroma harmonic scale audio utility utilities music utilities tool',
  },
  {
    id: 'bpm',
    title: 'BPM Finder',
    subtitle: 'Detect tempo, beats per minute & built-in metronome',
    meta: 'Utility',
    accentClass: 'text-sky-300',
    icon: Activity,
    phrases: [
      'bpm finder',
      'beats per minute',
      'tap tempo',
      'find bpm',
      'detect bpm',
      'tempo finder',
      'detect tempo',
      'beat tracker',
      'half time',
      'double time',
    ],
    keywords: [
      'bpm',
      'tempo',
      'beat',
      'beats',
      'metronome',
      'speed',
      'pulse',
      'minute',
      'audio',
      'utility',
      'utilities',
      'music utility',
      'music utilities',
    ],
    searchText:
      'bpm finder beats per minute tempo tap tempo beat tracker metronome speed pulse half time double time song bpm detect audio utility utilities music utilities tool',
  },
  {
    id: 'timesig',
    title: 'Time Signature Finder',
    subtitle: 'Identify meter, rhythm feel & bar accent patterns',
    meta: 'Utility',
    accentClass: 'text-teal-300',
    icon: Clock,
    phrases: [
      'time signature',
      'time signature finder',
      'find meter',
      'detect meter',
      'beats per bar',
      'compound meter',
      'simple meter',
      'rhythm feel',
    ],
    keywords: [
      'time',
      'signature',
      'meter',
      'metre',
      'rhythm',
      'rhythmic',
      'bar',
      'measure',
      'waltz',
      '3/4',
      '4/4',
      '6/8',
      '9/8',
      '12/8',
      '5/4',
      '7/8',
      'accent',
      'audio',
      'utility',
      'utilities',
      'music utility',
      'music utilities',
    ],
    searchText:
      'time signature finder meter metre rhythm rhythmic beats per bar measure waltz compound simple duple triple 2/4 3/4 4/4 5/4 6/8 7/8 9/8 12/8 accent audio utility utilities music utilities tool',
  },
  {
    id: 'stems',
    title: 'Stem Separator',
    subtitle: 'Remove or isolate vocals, instrumental, drums & bass',
    meta: 'Studio',
    accentClass: 'text-amber-300',
    icon: Scissors,
    phrases: [
      'stem separator',
      'vocal remover',
      'vocal separation',
      'vocal isolator',
      'isolate vocals',
      'remove vocals',
      'audio separator',
      'split stems',
      'separate stems',
      'music separator',
      'backing track',
      'a cappella',
      'audio studio',
      'pitch shift',
      'tempo stretch',
    ],
    keywords: [
      'stem',
      'stems',
      'separator',
      'separate',
      'separation',
      'vocal',
      'vocals',
      'remover',
      'remove',
      'instrumental',
      'isolator',
      'isolate',
      'karaoke',
      'acapella',
      'drums',
      'bass',
      'splitter',
      'demucs',
      'transpose',
      'studio',
      'audio',
      'utility',
      'utilities',
      'music utility',
      'music utilities',
    ],
    searchText:
      'stem separator audio studio vocal remover vocal separation vocal isolator isolate vocals remove vocals instrumental karaoke acapella a cappella backing track drums bass other instruments split stems separate stems splitter demucs transpose pitch shift tempo stretch wav mp3 utility utilities music utilities tool',
  },
];

interface GameSearchItem {
  id: MiniGameRoute;
  title: string;
  subtitle: string;
  meta: string;
  accentClass: string;
  icon: typeof Gamepad2;
  phrases: readonly string[];
  keywords: readonly string[];
  searchText: string;
}

const MINI_GAME_ITEMS: readonly GameSearchItem[] = [
  {
    id: 'hub',
    title: 'Mini Games',
    subtitle: 'Interactive music ear training & keyboard games with shared XP',
    meta: 'Section',
    accentClass: 'text-violet-300',
    icon: Gamepad2,
    phrases: [
      'mini games',
      'music games',
      'ear training games',
      'interactive games',
      'practice games',
      'music quiz',
      'theory games',
    ],
    keywords: [
      'game',
      'games',
      'mini',
      'minigame',
      'minigames',
      'quiz',
      'quizzes',
      'play',
      'practice',
      'training',
      'xp',
      'streak',
    ],
    searchText:
      'mini games music games ear training quiz quizzes play practice interactive keyboard theory xp streak guess instrument note major minor find key build chord section hub',
  },
  {
    id: 'guess-instrument',
    title: 'Guess the Instrument',
    subtitle: 'Identify Indian, Western & percussion instrument recordings by ear',
    meta: 'Mini Game',
    accentClass: 'text-violet-300',
    icon: AudioLines,
    phrases: [
      'guess the instrument',
      'guess instrument',
      'instrument quiz',
      'identify instrument',
      'instrument game',
      'instrument ear training',
      'name the instrument',
    ],
    keywords: [
      'guess',
      'instrument',
      'instruments',
      'quiz',
      'game',
      'games',
      'mini',
      'sitar',
      'tabla',
      'santoor',
      'piano',
      'guitar',
      'violin',
      'saxophone',
      'drums',
      'sound',
      'ear',
    ],
    searchText:
      'guess the instrument instrument quiz identify instrument instrument game sound ear training sitar tabla ghatam mridangam harmonium flute bansuri sarangi santoor piano guitar bass violin saxophone brass trumpet drums percussion mini games',
  },
  {
    id: 'guess-note',
    title: 'Guess the Note',
    subtitle: 'Recognize single piano notes across C4 to B4 by ear',
    meta: 'Mini Game',
    accentClass: 'text-teal-300',
    icon: Music2,
    phrases: [
      'guess the note',
      'guess note',
      'identify note',
      'identify the note',
      'note quiz',
      'note game',
      'pitch recognition',
      'name the note',
    ],
    keywords: [
      'guess',
      'identify',
      'note',
      'notes',
      'pitch',
      'quiz',
      'game',
      'games',
      'mini',
      'octave',
      'chromatic',
      'piano',
      'ear',
    ],
    searchText:
      'guess the note identify note identify the note note quiz note game pitch recognition ear training middle octave c4 b4 chromatic 12 notes piano mini games',
  },
  {
    id: 'major-or-minor',
    title: 'Major or Minor?',
    subtitle: 'Hear piano chords in all 12 keys and tell Major from Minor',
    meta: 'Mini Game',
    accentClass: 'text-sky-300',
    icon: Ear,
    phrases: [
      'major or minor',
      'major minor',
      'major vs minor',
      'chord quality quiz',
      'identify major minor',
      'major minor game',
      'major minor quiz',
    ],
    keywords: [
      'major',
      'minor',
      'chord',
      'chords',
      'quality',
      'triad',
      'ear',
      'quiz',
      'game',
      'games',
      'mini',
      'identify',
    ],
    searchText:
      'major or minor major minor vs chord quality quiz identify major minor game ear training triad piano chords all 12 keys mini games',
  },
  {
    id: 'find-the-key',
    title: 'Find the Key',
    subtitle: 'Beat the timer by clicking the matching note & enharmonic on piano',
    meta: 'Mini Game',
    accentClass: 'text-amber-300',
    icon: Keyboard,
    phrases: [
      'find the key',
      'find key',
      'piano key game',
      'key quiz',
      'enharmonic game',
      'find note on piano',
      'keyboard quiz',
    ],
    keywords: [
      'find',
      'key',
      'keys',
      'piano',
      'keyboard',
      'note',
      'enharmonic',
      'sharp',
      'flat',
      'timer',
      'quiz',
      'game',
      'games',
      'mini',
    ],
    searchText:
      'find the key find key piano key game keyboard quiz enharmonic sharp flat e# fb b# cb timer click note mini games',
  },
  {
    id: 'build-the-chord',
    title: 'Build the Chord',
    subtitle: 'Build Major & Minor triads in Root, 1st & 2nd inversions on piano',
    meta: 'Mini Game',
    accentClass: 'text-emerald-300',
    icon: Layers,
    phrases: [
      'build the chord',
      'build chord',
      'chord builder',
      'chord inversion game',
      'build triad',
      'chord quiz',
      'chord game',
    ],
    keywords: [
      'build',
      'chord',
      'chords',
      'triad',
      'triads',
      'inversion',
      'inversions',
      'root',
      'first',
      'second',
      'major',
      'minor',
      'piano',
      'quiz',
      'game',
      'games',
      'mini',
    ],
    searchText:
      'build the chord build chord chord builder chord game chord quiz triad major minor root position first inversion second inversion enharmonic piano keyboard mini games',
  },
];

const GAME_INTENT_KEYWORDS = [
  'game',
  'games',
  'mini game',
  'mini games',
  'minigame',
  'minigames',
  'quiz',
  'quizzes',
  'guess',
  'instrument',
  'identify note',
  'major minor',
  'major or minor',
  'find the key',
  'find key',
  'build the chord',
  'build chord',
  'ear training',
];

const UTILITY_INTENT_KEYWORDS = [
  'utility',
  'utilities',
  'key finder',
  'bpm',
  'tempo',
  'beats per minute',
  'metronome',
  'time signature',
  'meter',
  'metre',
  'rhythm',
  'stem',
  'stems',
  'separator',
  'vocal',
  'vocals',
  'instrumental',
  'isolator',
  'isolate',
  'karaoke',
  'acapella',
  'demucs',
  'backing track',
];

interface CourseSearchItem {
  id: string;
  title: string;
  subtitle: string;
  meta: string;
  sectionId: string;
  searchText: string;
  featured?: boolean;
}

const COURSE_INTENT_KEYWORDS = [
  'course',
  'courses',
  'piano',
  'class',
  'classes',
  'beginner',
  'intermediate',
  'advanced',
  'complete',
  'mastery',
  'regular',
  'crash',
  'group',
  'private',
  '1:1',
  'fee',
  'fees',
  'price',
  'pricing',
  'plan',
  'plans',
  'curriculum',
  'syllabus',
  'benefit',
  'benefits',
  'offer',
  'testimonial',
  'testimonials',
  'review',
  'reviews',
  'enroll',
  'enrol',
  'whatsapp',
  'brochure',
  'contact',
];

interface GlobalSearchModalProps {
  open: boolean;
  notation: NotationMode;
  onClose: () => void;
  onSelectChord: (chord: ChordInstance) => void;
  onSelectScale: (scale: ScaleInstance) => void;
  onSelectCourseSection: (sectionId?: string) => void;
  onSelectUtility: (tool: UtilityToolRoute) => void;
  onSelectGame: (game: MiniGameRoute) => void;
}

function formatInr(amount: number): string {
  return `₹${amount.toLocaleString('en-IN')}`;
}

export const GlobalSearchModal: React.FC<GlobalSearchModalProps> = ({
  open,
  notation,
  onClose,
  onSelectChord,
  onSelectScale,
  onSelectCourseSection,
  onSelectUtility,
  onSelectGame,
}) => {
  const { coursesData } = useAppData();
  const [query, setQuery] = useState('');
  const [shouldRender, setShouldRender] = useState(open);
  const [isClosing, setIsClosing] = useState(false);
  const deferredQuery = useDeferredValue(query);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setShouldRender(true);
      setIsClosing(false);
      setQuery('');
      return;
    }
    if (!shouldRender) return;
    if (prefersReducedMotion()) {
      setShouldRender(false);
      setIsClosing(false);
      return;
    }
    setIsClosing(true);
    const timer = window.setTimeout(() => {
      setShouldRender(false);
      setIsClosing(false);
    }, 180);
    return () => window.clearTimeout(timer);
  }, [open, shouldRender]);

  useBodyScrollLock(open || shouldRender);

  useModalFocus({
    open: open && shouldRender,
    containerRef: dialogRef,
    initialFocusRef: inputRef,
    onEscape: onClose,
  });

  const allChords = useMemo(() => (shouldRender ? getAllChords(notation) : []), [shouldRender, notation]);
  const allScales = useMemo(() => (shouldRender ? getAllScales(notation) : []), [shouldRender, notation]);

  const courseItems = useMemo<CourseSearchItem[]>(() => {
    if (!shouldRender || !coursesData) return [];

    const {
      brandContact,
      courseBenefits,
      curriculumPrograms,
      completeMasteryProgram,
      courseModeLabels,
      sessionTypeLabels,
      pricingEntries,
      testimonials,
    } = coursesData;

    const minPriceFor = (predicate: (entry: (typeof pricingEntries)[number]) => boolean) => {
      const matched = pricingEntries.filter(predicate);
      if (matched.length === 0) return '';
      const min = Math.min(...matched.map((m) => m.price));
      return `From ${formatInr(min)}`;
    };

    const allPrices = pricingEntries.map((e) => e.price);
    const priceRange =
      allPrices.length > 0
        ? `${formatInr(Math.min(...allPrices))} – ${formatInr(Math.max(...allPrices))}`
        : '';

    const totalTopics = curriculumPrograms.reduce((sum, p) => sum + p.curriculum.length, 0);

    const programItems: CourseSearchItem[] = curriculumPrograms.map((program) => ({
      id: `course-program-${program.id}`,
      title: program.title,
      subtitle: program.stage,
      meta: minPriceFor((e) => e.programId === program.id),
      sectionId: `curriculum-${program.id}`,
      featured: true,
      searchText: [
        program.title,
        program.title.replace(/program/gi, 'course'),
        program.stage,
        program.levelNote,
        ...program.curriculum,
        'piano course classes curriculum syllabus fees pricing',
      ]
        .join(' ')
        .toLowerCase(),
    }));

    const masteryItem: CourseSearchItem = {
      id: `course-program-${completeMasteryProgram.id}`,
      title: completeMasteryProgram.title,
      subtitle: completeMasteryProgram.subtitle,
      meta: minPriceFor((e) => e.programId === completeMasteryProgram.id),
      sectionId: 'courses-pricing',
      featured: true,
      searchText: [
        completeMasteryProgram.title,
        'complete piano course full course mastery program',
        completeMasteryProgram.subtitle,
        completeMasteryProgram.description,
        ...completeMasteryProgram.stages.map((s) => `${s.label} ${s.stage}`),
        'piano course classes fees pricing',
      ]
        .join(' ')
        .toLowerCase(),
    };

    const modeAndSessionItems: CourseSearchItem[] = [
      {
        id: 'course-regular-group',
        title: `${courseModeLabels.regular.title} · ${sessionTypeLabels.group.title}`,
        subtitle: sessionTypeLabels.group.subtitle,
        meta: minPriceFor((e) => e.mode === 'regular' && e.session === 'group'),
        sectionId: 'courses-pricing',
        searchText: [
          courseModeLabels.regular.title,
          courseModeLabels.regular.subtitle,
          sessionTypeLabels.group.title,
          sessionTypeLabels.group.subtitle,
          'regular group classes batch live online piano course fees pricing',
        ]
          .join(' ')
          .toLowerCase(),
      },
      {
        id: 'course-regular-private',
        title: `${courseModeLabels.regular.title} · ${sessionTypeLabels.private.title}`,
        subtitle: sessionTypeLabels.private.subtitle,
        meta: minPriceFor((e) => e.mode === 'regular' && e.session === 'private'),
        sectionId: 'courses-pricing',
        searchText: [
          courseModeLabels.regular.title,
          courseModeLabels.regular.subtitle,
          sessionTypeLabels.private.title,
          sessionTypeLabels.private.subtitle,
          'regular 1:1 private classes one on one personal piano course fees pricing',
        ]
          .join(' ')
          .toLowerCase(),
      },
      {
        id: 'course-crash',
        title: courseModeLabels.crash.title,
        subtitle: courseModeLabels.crash.subtitle,
        meta: minPriceFor((e) => e.mode === 'crash'),
        sectionId: 'courses-pricing',
        searchText: [
          courseModeLabels.crash.title,
          courseModeLabels.crash.subtitle,
          sessionTypeLabels.group.title,
          sessionTypeLabels.private.title,
          'crash course fast intensive short classes 1 month 3 months piano fees pricing',
        ]
          .join(' ')
          .toLowerCase(),
      },
    ];

    const sectionItems: CourseSearchItem[] = [
      {
        id: 'course-section-pricing',
        title: 'Course Fees & Pricing',
        subtitle: `${pricingEntries.length} plan combinations`,
        meta: priceRange,
        sectionId: 'courses-pricing',
        searchText: [
          'course fees pricing plans cost rates price rupees inr compare',
          'regular crash group private 1:1 classes enroll enrol piano',
          ...pricingEntries.map((e) => `${e.programTitle} ${e.duration} ${e.priceFormatted}`),
        ]
          .join(' ')
          .toLowerCase(),
      },
      {
        id: 'course-section-curriculum',
        title: 'Course Curriculum',
        subtitle: curriculumPrograms.map((p) => p.title.replace(/ Piano Program$/i, '')).join(' · '),
        meta: `${totalTopics} topics`,
        sectionId: 'courses-curriculum',
        searchText: [
          'course curriculum syllabus modules topics lessons learn pdf download',
          'beginner intermediate advanced piano classes',
          ...curriculumPrograms.flatMap((p) => p.curriculum),
        ]
          .join(' ')
          .toLowerCase(),
      },
      {
        id: 'course-section-benefits',
        title: 'Course Benefits',
        subtitle: `What I Offer · ${courseBenefits.length} features`,
        meta: 'Live online',
        sectionId: 'courses-benefits',
        searchText: [
          'course benefits why learn features what i offer piano classes',
          ...courseBenefits.map((b) => `${b.title} ${b.description}`),
        ]
          .join(' ')
          .toLowerCase(),
      },
      {
        id: 'course-section-testimonials',
        title: 'Student Testimonials',
        subtitle: 'Hear from my students',
        meta: `${testimonials.length} reviews`,
        sectionId: 'courses-testimonials',
        searchText: [
          'student testimonials reviews feedback ratings stories course piano classes',
          ...testimonials.map((t) => `${t.name} ${t.location}`),
        ]
          .join(' ')
          .toLowerCase(),
      },
      {
        id: 'course-section-contact',
        title: `Enquire · ${brandContact.brandName}`,
        subtitle: `${brandContact.whatsappNumber} · ${brandContact.email}`,
        meta: 'WhatsApp',
        sectionId: 'courses-contact',
        searchText: [
          brandContact.brandName,
          brandContact.whatsappNumber,
          brandContact.instagramHandle,
          brandContact.email,
          'contact enquiry inquiry join enroll enrol brochure pdf whatsapp course piano classes',
        ]
          .join(' ')
          .toLowerCase(),
      },
    ];

    return [...programItems, masteryItem, ...modeAndSessionItems, ...sectionItems];
  }, [shouldRender, coursesData]);

  const results = useMemo(() => {
    const q = deferredQuery.trim().toLowerCase().replace(/\s+/g, ' ');
    if (!q) {
      return {
        games: MINI_GAME_ITEMS,
        utilities: MUSIC_UTILITY_ITEMS,
        chords: allChords.filter(
          (c) =>
            c.rootPc === 0 &&
            ['maj', 'min', 'maj7', 'm7', '7', 'm7b5'].includes(c.templateId)
        ),
        scales: allScales.filter(
          (s) =>
            s.rootPc === 0 &&
            ['major', 'natural_minor', 'dorian', 'minor_blues', 'lydian'].includes(s.templateId)
        ),
        courses: courseItems.filter((item) => item.featured),
        priority: 'default' as 'default' | 'games' | 'utilities' | 'courses',
      };
    }

    const tokens = q.split(' ').filter(Boolean);
    const hasGameIntent =
      GAME_INTENT_KEYWORDS.some((kw) => kw.includes(q) || q.includes(kw)) ||
      tokens.some((tok) =>
        tok.length >= 3 &&
        GAME_INTENT_KEYWORDS.some((kw) => kw === tok || kw.includes(tok))
      );
    const hasUtilityIntent =
      q === 'key' ||
      UTILITY_INTENT_KEYWORDS.some((kw) => kw.includes(q) || q.includes(kw)) ||
      tokens.some((tok) =>
        tok.length >= 2 &&
        UTILITY_INTENT_KEYWORDS.some((kw) => kw === tok || (tok.length >= 3 && kw.includes(tok)))
      );
    const hasCourseIntent = tokens.some((tok) =>
      COURSE_INTENT_KEYWORDS.some((kw) => kw.includes(tok) || tok.includes(kw))
    );

    const seenGameIds = new Set<string>();
    const games = MINI_GAME_ITEMS.map((item) => {
      const titleLower = item.title.toLowerCase();
      const searchWords = item.searchText.split(/\s+/);
      let score = 0;

      if (titleLower === q) score += 200;
      else if (titleLower.startsWith(q)) score += 130;
      else if (titleLower.includes(q) && q.length >= 2) score += 95;

      for (const phrase of item.phrases) {
        if (phrase === q) score += 180;
        else if (q.length >= 3 && phrase.includes(q)) score += 90;
        else if (q.includes(phrase)) score += 75;
      }

      const tokenMatches = (tok: string) =>
        tok.length <= 2
          ? searchWords.some((w) => w === tok || (tok.length === 2 && w.startsWith(tok)))
          : item.searchText.includes(tok);

      const matchesAllTokens = tokens.every(tokenMatches);
      if (matchesAllTokens && q.length >= 2) {
        score += 35;
        for (const tok of tokens) {
          if (titleLower.includes(tok)) score += 24;
          else if (item.keywords.some((kw) => kw === tok)) score += 22;
          else if (item.keywords.some((kw) => kw.startsWith(tok))) score += 14;
          else score += 6;
        }
      } else {
        for (const tok of tokens) {
          if (tok.length >= 3 && item.keywords.some((kw) => kw.startsWith(tok))) {
            score += 12;
          }
        }
      }

      return score > 0 ? { item, score } : null;
    })
      .filter((x): x is { item: GameSearchItem; score: number } => x !== null)
      .sort((a, b) => b.score - a.score)
      .map((x) => x.item)
      .filter((item) => {
        if (seenGameIds.has(item.id)) return false;
        seenGameIds.add(item.id);
        return true;
      });

    const seenUtilityIds = new Set<string>();
    const utilities = MUSIC_UTILITY_ITEMS.map((item) => {
      const titleLower = item.title.toLowerCase();
      const searchWords = item.searchText.split(/\s+/);
      let score = 0;

      if (titleLower === q) score += 200;
      else if (titleLower.startsWith(q)) score += 130;
      else if (titleLower.includes(q) && q.length >= 2) score += 95;

      for (const phrase of item.phrases) {
        if (phrase === q) score += 180;
        else if (q.length >= 3 && phrase.includes(q)) score += 90;
        else if (q.includes(phrase)) score += 75;
      }

      const tokenMatches = (tok: string) =>
        tok.length <= 2
          ? searchWords.some((w) => w === tok || (tok.length === 2 && w.startsWith(tok)))
          : item.searchText.includes(tok);

      const matchesAllTokens = tokens.every(tokenMatches);
      if (matchesAllTokens && q.length >= 2) {
        score += 35;
        for (const tok of tokens) {
          if (titleLower.includes(tok)) score += 24;
          else if (item.keywords.some((kw) => kw === tok)) score += 22;
          else if (item.keywords.some((kw) => kw.startsWith(tok))) score += 14;
          else score += 6;
        }
      } else {
        for (const tok of tokens) {
          if (tok.length >= 3 && item.keywords.some((kw) => kw.startsWith(tok))) {
            score += 12;
          }
        }
      }

      return score > 0 ? { item, score } : null;
    })
      .filter((x): x is { item: UtilitySearchItem; score: number } => x !== null)
      .sort((a, b) => b.score - a.score)
      .map((x) => x.item)
      .filter((item) => {
        if (seenUtilityIds.has(item.id)) return false;
        seenUtilityIds.add(item.id);
        return true;
      });

    const seenCourseIds = new Set<string>();
    const courses = courseItems
      .map((item) => {
        const titleLower = item.title.toLowerCase();
        const matchesAllTokens = tokens.every((tok) => item.searchText.includes(tok));
        if (!matchesAllTokens) return null;

        let score = 0;
        if (titleLower === q) score += 100;
        else if (titleLower.startsWith(q)) score += 60;
        else if (titleLower.includes(q)) score += 40;
        for (const tok of tokens) {
          if (titleLower.includes(tok)) score += 12;
          else score += 4;
        }
        return { item, score };
      })
      .filter((x): x is { item: CourseSearchItem; score: number } => x !== null)
      .sort((a, b) => b.score - a.score)
      .map((x) => x.item)
      .filter((item) => {
        if (seenCourseIds.has(item.id)) return false;
        seenCourseIds.add(item.id);
        return true;
      })
      .slice(0, 8);

    const seenChordIds = new Set<string>();
    const chords = allChords
      .filter((c) => {
        const hay = `${c.symbol} ${c.name} ${c.family} ${c.notes.join(' ')} ${c.aliases.join(' ')}`.toLowerCase();
        if (!(hay.includes(q) || tokens.every((tok) => hay.includes(tok)))) return false;
        if (seenChordIds.has(c.id)) return false;
        seenChordIds.add(c.id);
        return true;
      })
      .slice(0, 12);

    const seenScaleIds = new Set<string>();
    const scales = allScales
      .filter((s) => {
        const hay = `${s.name} ${s.family} ${s.notes.join(' ')} ${s.aliases.join(' ')}`.toLowerCase();
        if (!(hay.includes(q) || tokens.every((tok) => hay.includes(tok)))) return false;
        if (seenScaleIds.has(s.id)) return false;
        seenScaleIds.add(s.id);
        return true;
      })
      .slice(0, 10);

    const priority: 'default' | 'games' | 'utilities' | 'courses' =
      hasGameIntent && games.length > 0
        ? 'games'
        : hasUtilityIntent && utilities.length > 0
          ? 'utilities'
          : hasCourseIntent && courses.length > 0
            ? 'courses'
            : 'default';

    return {
      games,
      utilities,
      chords,
      scales,
      courses,
      priority,
    };
  }, [deferredQuery, allChords, allScales, courseItems]);

  if (!shouldRender) return null;

  const isEmpty =
    results.games.length === 0 &&
    results.utilities.length === 0 &&
    results.chords.length === 0 &&
    results.scales.length === 0 &&
    results.courses.length === 0;

  const gamesSection =
    results.games.length > 0 ? (
      <div key="games">
        <div className="mb-2 px-1 text-[11px] font-semibold text-zinc-500">
          Mini Games
        </div>
        <div className="space-y-1">
          {results.games.map((game) => {
            const Icon = game.icon;
            return (
              <button
                key={game.id}
                type="button"
                onClick={() => {
                  onSelectGame(game.id);
                  onClose();
                }}
                className="flex min-h-[44px] w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left transition-colors hover:bg-white/[0.06]"
              >
                <span className="flex min-w-0 items-center gap-3">
                  <Icon className={`h-4 w-4 shrink-0 ${game.accentClass}`} />
                  <span className="shrink-0 text-sm font-medium text-white">
                    {game.title}
                  </span>
                  <span className="hidden min-w-0 truncate text-[11px] text-zinc-500 sm:inline">
                    {game.subtitle}
                  </span>
                </span>
                <span className="shrink-0 font-mono text-[11px] text-zinc-500">
                  {game.meta}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    ) : null;

  const utilitiesSection =
    results.utilities.length > 0 ? (
      <div key="utilities">
        <div className="mb-2 px-1 text-[11px] font-semibold text-zinc-500">
          Music Utilities
        </div>
        <div className="space-y-1">
          {results.utilities.map((tool) => {
            const Icon = tool.icon;
            return (
              <button
                key={tool.id}
                type="button"
                onClick={() => {
                  onSelectUtility(tool.id);
                  onClose();
                }}
                className="flex min-h-[44px] w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left transition-colors hover:bg-white/[0.06]"
              >
                <span className="flex min-w-0 items-center gap-3">
                  <Icon className={`h-4 w-4 shrink-0 ${tool.accentClass}`} />
                  <span className="shrink-0 text-sm font-medium text-white">
                    {tool.title}
                  </span>
                  <span className="hidden min-w-0 truncate text-[11px] text-zinc-500 sm:inline">
                    {tool.subtitle}
                  </span>
                </span>
                <span className="shrink-0 font-mono text-[11px] text-zinc-500">
                  {tool.meta}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    ) : null;

  const coursesSection =
    results.courses.length > 0 ? (
      <div key="courses">
        <div className="mb-2 px-1 text-[11px] font-semibold text-zinc-500">Courses</div>
        <div className="space-y-1">
          {results.courses.map((course) => (
            <button
              key={course.id}
              type="button"
              onClick={() => {
                onSelectCourseSection(course.sectionId);
                onClose();
              }}
              className="flex min-h-[44px] w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left transition-colors hover:bg-white/[0.06]"
            >
              <span className="flex min-w-0 items-center gap-3">
                <GraduationCap className="h-4 w-4 shrink-0 text-sky-400" />
                <span className="truncate text-sm font-medium text-white">{course.title}</span>
                <span className="hidden shrink-0 truncate text-[11px] text-zinc-500 sm:inline">
                  {course.subtitle}
                </span>
              </span>
              {course.meta && (
                <span className="shrink-0 font-mono text-[11px] text-zinc-500 tabular-nums">
                  {course.meta}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>
    ) : null;

  const chordsSection =
    results.chords.length > 0 ? (
      <div key="chords">
        <div className="mb-2 px-1 text-[11px] font-semibold text-zinc-500">Chords</div>
        <div className="space-y-1">
          {results.chords.map((ch) => (
            <button
              key={ch.id}
              type="button"
              onClick={() => {
                onSelectChord(ch);
                onClose();
              }}
              className="flex min-h-[44px] w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left transition-colors hover:bg-white/[0.06]"
            >
              <span className="flex min-w-0 items-center gap-3">
                <Music2 className="h-4 w-4 shrink-0 text-violet-400" />
                <span className="shrink-0 font-display text-sm font-bold text-white">
                  {ch.symbol}
                </span>
                <span className="truncate text-xs text-zinc-400">{ch.name}</span>
              </span>
              <span className="hidden shrink-0 font-mono text-[11px] text-zinc-500 sm:inline">
                {ch.notes.join(' · ')}
              </span>
            </button>
          ))}
        </div>
      </div>
    ) : null;

  const scalesSection =
    results.scales.length > 0 ? (
      <div key="scales">
        <div className="mb-2 px-1 text-[11px] font-semibold text-zinc-500">
          Scales &amp; Modes
        </div>
        <div className="space-y-1">
          {results.scales.map((sc) => (
            <button
              key={sc.id}
              type="button"
              onClick={() => {
                onSelectScale(sc);
                onClose();
              }}
              className="flex min-h-[44px] w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left transition-colors hover:bg-white/[0.06]"
            >
              <span className="flex min-w-0 items-center gap-3">
                <Compass className="h-4 w-4 shrink-0 text-teal-400" />
                <span className="truncate text-sm font-medium text-white">{sc.name}</span>
                <span className="hidden shrink-0 text-[11px] text-zinc-500 sm:inline">
                  {sc.family}
                </span>
              </span>
              <span className="hidden shrink-0 font-mono text-[11px] text-zinc-500 sm:inline">
                {sc.notes.slice(0, 5).join(' ')}
              </span>
            </button>
          ))}
        </div>
      </div>
    ) : null;

  const modal = (
    <div
      className={`lwk-modal-backdrop items-end justify-center p-0 pt-[max(0.75rem,env(safe-area-inset-top))] sm:items-start sm:p-6 sm:pt-[min(11dvh,5.5rem)] ${
        isClosing ? 'lwk-fade-out' : 'lwk-fade-in'
      }`}
      role="dialog"
      aria-modal="true"
      aria-label="Global search across chords, scales, courses, music utilities, and mini games"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className={`lwk-sheet-surface flex h-[calc(100dvh-max(0.75rem,env(safe-area-inset-top)))] w-full flex-col overflow-hidden rounded-t-[24px] border-b-0 focus:outline-none sm:h-auto sm:max-h-[min(80dvh,640px)] sm:w-full sm:max-w-2xl sm:rounded-2xl sm:border-b 2xl:max-w-3xl ${
          isClosing ? 'lwk-modal-out' : 'lwk-modal-in'
        }`}
      >
        <div className="lwk-safe-px shrink-0 border-b border-white/[0.08] bg-white/[0.02]">
          <div className="flex justify-center pt-2.5 pb-1 sm:hidden" aria-hidden="true">
            <span className="lwk-sheet-handle" />
          </div>
          <div className="flex items-center gap-2.5 px-4 pt-1.5 pb-3 sm:gap-3 sm:py-3.5">
            <Search className="h-4 w-4 shrink-0 text-violet-300/80" />
            <input
              ref={inputRef}
              type="text"
              inputMode="search"
              enterKeyHint="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search"
              className="min-h-[42px] w-full min-w-0 bg-transparent text-base text-white placeholder-zinc-500 focus:outline-none sm:min-h-[34px] sm:text-sm"
            />
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  inputRef.current?.focus();
                }}
                aria-label="Clear search query"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-zinc-400 transition-colors hover:bg-white/10 hover:text-white sm:h-7 sm:w-7"
              >
                <span className="sr-only">Clear</span>
                <X className="h-3.5 w-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close search"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/[0.12] bg-white/[0.05] text-zinc-200 transition-colors hover:bg-white/12 hover:text-white active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/70 sm:h-8 sm:w-8 sm:rounded-lg sm:border-white/[0.08]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="lwk-modal-scroll lwk-safe-px lwk-safe-pb min-h-0 flex-1">
          <div className="space-y-5 p-4">
            {isEmpty ? (
              <p className="py-10 text-center text-sm text-zinc-400">
                No matches for "{query}". Try searching a chord symbol, scale name, course keyword,
                Mini Game, or utility like Key Finder, BPM, Time Signature, or Stem Separator.
              </p>
            ) : results.priority === 'games' ? (
              <>
                {gamesSection}
                {utilitiesSection}
                {chordsSection}
                {scalesSection}
                {coursesSection}
              </>
            ) : results.priority === 'utilities' ? (
              <>
                {utilitiesSection}
                {gamesSection}
                {chordsSection}
                {scalesSection}
                {coursesSection}
              </>
            ) : results.priority === 'courses' ? (
              <>
                {coursesSection}
                {gamesSection}
                {utilitiesSection}
                {chordsSection}
                {scalesSection}
              </>
            ) : (
              <>
                {chordsSection}
                {scalesSection}
                {coursesSection}
                {gamesSection}
                {utilitiesSection}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modal, document.body) : modal;
};
