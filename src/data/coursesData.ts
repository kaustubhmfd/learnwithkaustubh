export type CourseMode = 'regular' | 'crash';
export type SessionType = 'group' | 'private';
export type ProgramId = 'beginner' | 'intermediate' | 'advanced' | 'mastery';

export const BRAND_CONTACT = {
  brandName: 'Learn With Kaustubh',
  tagline: 'For musicians, by a musician.',
  whatsappNumber: '+91 9196 100886',
  whatsappBaseUrl: 'https://wa.me/919196100886',
  instagramHandle: '@itskaustubh.wav',
  instagramUrl: 'https://www.instagram.com/itskaustubh.wav/',
  email: 'official.kaustubhs@gmail.com',
  emailUrl: 'mailto:official.kaustubhs@gmail.com',
  brochurePdfUrl: '/assets/aistudio/Learn_With_Kaustubh_47a84b16.pdf',
  curriculumPdfUrl: '/assets/aistudio/Curriculum_-_Learn_With_Kaustubh_eff3fc3a.pdf',
} as const;

export interface CourseBenefit {
  id: string;
  title: string;
  description: string;
  icon: 'video' | 'message' | 'clipboard' | 'file' | 'infinity' | 'sparkles';
}

export const COURSE_BENEFITS: readonly CourseBenefit[] = [
  {
    id: 'live-classes',
    title: 'Live Online Classes',
    description: 'Interactive sessions with structured, practical learning.',
    icon: 'video',
  },
  {
    id: 'doubt-support',
    title: 'Lifetime Doubt Support',
    description: 'Get continuous guidance and assistance whenever you need it.',
    icon: 'message',
  },
  {
    id: 'weekly-assignments',
    title: 'Weekly Assignments',
    description: 'Regular tasks to strengthen your concepts and track your progress.',
    icon: 'clipboard',
  },
  {
    id: 'recorded-notes',
    title: 'Recorded Lectures & Notes',
    description: 'Revisit lessons and access detailed notes for easy revision.',
    icon: 'file',
  },
  {
    id: 'lifetime-access',
    title: 'Lifetime Resource Access',
    description: 'Enjoy lifetime access to all recorded lectures and learning materials.',
    icon: 'infinity',
  },
  {
    id: 'bonus-masterclasses',
    title: 'Exclusive Bonus Masterclasses',
    description: 'Get access to additional masterclasses from time to time at no extra cost.',
    icon: 'sparkles',
  },
];

export interface CurriculumProgram {
  id: Exclude<ProgramId, 'mastery'>;
  number: string;
  title: string;
  stage: string;
  levelNote: string;
  accent: 'violet' | 'sky' | 'teal';
  curriculum: readonly string[];
}

export const CURRICULUM_PROGRAMS: readonly CurriculumProgram[] = [
  {
    id: 'beginner',
    number: '01',
    title: 'Beginner Piano Program',
    stage: 'Foundation Stage',
    levelNote: 'Best for starting from scratch and building strong fundamentals.',
    accent: 'violet',
    curriculum: [
      'Music Theory (Major & Minor Scales & Chords)',
      'Circle of Fifths',
      'Time Signature & Rhythm Basics',
      'Finger Exercises to build strength and agility',
      'Learn to play any song just by ear',
    ],
  },
  {
    id: 'intermediate',
    number: '02',
    title: 'Intermediate Piano Program',
    stage: 'Development Stage',
    levelNote: 'Best once you know basic scales and chords and want fluency with both hands.',
    accent: 'sky',
    curriculum: [
      'Arpeggios & Inversions',
      'Major & Minor Family Chords',
      'Harmonic Minor Scales',
      'How to find out chords',
      'Playing Piano with Both Hands (Coordination & Independence)',
      'Fillers & Accompaniment Techniques for Live Performance',
      'Creating Piano Arrangements',
    ],
  },
  {
    id: 'advanced',
    number: '03',
    title: 'Advanced Piano Program',
    stage: 'Mastery Stage',
    levelNote: 'Best for players ready for rich extensions, modes, and professional arrangements.',
    accent: 'teal',
    curriculum: [
      'Advanced Arpeggios and Chord Extensions (Maj7, Min7, Dom7, Sus2, Sus4, Add9, Add11)',
      'Modes',
      'Passing Chords (Secondary Dominant Chord)',
      'Blues & Pentatonic Scales',
      'Advanced Time Signatures',
      'How to make professional Piano Arrangement',
    ],
  },
];

export const COMPLETE_MASTERY_PROGRAM = {
  id: 'mastery' as ProgramId,
  title: 'Complete Piano Mastery Program',
  subtitle: 'All Three Stages · Complete Learning Journey',
  description:
    'Combines the complete Beginner, Intermediate, and Advanced Piano Programs across the respective course duration.',
  stages: [
    { label: 'Beginner', stage: 'Foundation Stage' },
    { label: 'Intermediate', stage: 'Development Stage' },
    { label: 'Advanced', stage: 'Mastery Stage' },
  ],
} as const;

export interface PricingEntry {
  programId: ProgramId;
  programTitle: string;
  mode: CourseMode;
  session: SessionType;
  duration: string;
  price: number;
  priceFormatted: string;
}

export const COURSE_MODE_LABELS: Record<CourseMode, { title: string; subtitle: string }> = {
  regular: {
    title: 'Regular Course',
    subtitle: '2 months per stage · 6 months Complete Mastery',
  },
  crash: {
    title: 'Crash Course',
    subtitle: '1 month per stage · 3 months Complete Mastery',
  },
};

export const SESSION_TYPE_LABELS: Record<SessionType, { title: string; subtitle: string }> = {
  group: {
    title: 'Group Session',
    subtitle: 'Collaborative live online batch learning',
  },
  private: {
    title: '1:1 Private Session',
    subtitle: 'Personalised one-on-one live online guidance',
  },
};

/**
 * Exact 16 pricing combinations from the official Learn With Kaustubh Course Brochure
 * (pages 7–10). No discounts or original prices are invented or calculated.
 */
export const PRICING_ENTRIES: readonly PricingEntry[] = [
  // REGULAR COURSE – GROUP SESSION (Page 7)
  {
    programId: 'beginner',
    programTitle: 'Beginner Piano Program',
    mode: 'regular',
    session: 'group',
    duration: '2 Months',
    price: 2000,
    priceFormatted: '₹2,000',
  },
  {
    programId: 'intermediate',
    programTitle: 'Intermediate Piano Program',
    mode: 'regular',
    session: 'group',
    duration: '2 Months',
    price: 3000,
    priceFormatted: '₹3,000',
  },
  {
    programId: 'advanced',
    programTitle: 'Advanced Piano Program',
    mode: 'regular',
    session: 'group',
    duration: '2 Months',
    price: 4000,
    priceFormatted: '₹4,000',
  },
  {
    programId: 'mastery',
    programTitle: 'Complete Piano Mastery Program',
    mode: 'regular',
    session: 'group',
    duration: '6 Months',
    price: 7000,
    priceFormatted: '₹7,000',
  },

  // REGULAR COURSE – 1:1 PRIVATE SESSION (Page 8)
  {
    programId: 'beginner',
    programTitle: 'Beginner Piano Program',
    mode: 'regular',
    session: 'private',
    duration: '2 Months',
    price: 5000,
    priceFormatted: '₹5,000',
  },
  {
    programId: 'intermediate',
    programTitle: 'Intermediate Piano Program',
    mode: 'regular',
    session: 'private',
    duration: '2 Months',
    price: 7000,
    priceFormatted: '₹7,000',
  },
  {
    programId: 'advanced',
    programTitle: 'Advanced Piano Program',
    mode: 'regular',
    session: 'private',
    duration: '2 Months',
    price: 9000,
    priceFormatted: '₹9,000',
  },
  {
    programId: 'mastery',
    programTitle: 'Complete Piano Mastery Program',
    mode: 'regular',
    session: 'private',
    duration: '6 Months',
    price: 15000,
    priceFormatted: '₹15,000',
  },

  // CRASH COURSE – GROUP SESSION (Page 9)
  {
    programId: 'beginner',
    programTitle: 'Beginner Piano Program',
    mode: 'crash',
    session: 'group',
    duration: '1 Month',
    price: 1000,
    priceFormatted: '₹1,000',
  },
  {
    programId: 'intermediate',
    programTitle: 'Intermediate Piano Program',
    mode: 'crash',
    session: 'group',
    duration: '1 Month',
    price: 1500,
    priceFormatted: '₹1,500',
  },
  {
    programId: 'advanced',
    programTitle: 'Advanced Piano Program',
    mode: 'crash',
    session: 'group',
    duration: '1 Month',
    price: 2000,
    priceFormatted: '₹2,000',
  },
  {
    programId: 'mastery',
    programTitle: 'Complete Piano Mastery Program',
    mode: 'crash',
    session: 'group',
    duration: '3 Months',
    price: 3500,
    priceFormatted: '₹3,500',
  },

  // CRASH COURSE – 1:1 PRIVATE SESSION (Page 10)
  {
    programId: 'beginner',
    programTitle: 'Beginner Piano Program',
    mode: 'crash',
    session: 'private',
    duration: '1 Month',
    price: 2500,
    priceFormatted: '₹2,500',
  },
  {
    programId: 'intermediate',
    programTitle: 'Intermediate Piano Program',
    mode: 'crash',
    session: 'private',
    duration: '1 Month',
    price: 3500,
    priceFormatted: '₹3,500',
  },
  {
    programId: 'advanced',
    programTitle: 'Advanced Piano Program',
    mode: 'crash',
    session: 'private',
    duration: '1 Month',
    price: 4500,
    priceFormatted: '₹4,500',
  },
  {
    programId: 'mastery',
    programTitle: 'Complete Piano Mastery Program',
    mode: 'crash',
    session: 'private',
    duration: '3 Months',
    price: 8000,
    priceFormatted: '₹8,000',
  },
];

export function getPricingEntry(
  programId: ProgramId,
  mode: CourseMode,
  session: SessionType
): PricingEntry {
  const found = PRICING_ENTRIES.find(
    (entry) => entry.programId === programId && entry.mode === mode && entry.session === session
  );
  if (!found) {
    throw new Error(`Missing official pricing entry for ${programId} / ${mode} / ${session}`);
  }
  return found;
}

export function buildEnrollmentWhatsAppMessage(entry: PricingEntry): string {
  const courseTypeLabel = entry.mode === 'regular' ? 'Regular Course' : 'Crash Course';
  const sessionTypeLabel = entry.session === 'group' ? 'Group Session' : '1:1 Private Session';
  const closingLine =
    entry.session === 'group'
      ? 'Please share the details regarding enrolment and upcoming batches.'
      : 'Please share the details regarding enrolment.';

  return [
    'Hello Kaustubh Sir,',
    '',
    `I am interested in enrolling in the ${entry.programTitle}.`,
    '',
    `Course Type: ${courseTypeLabel}`,
    `Session Type: ${sessionTypeLabel}`,
    `Duration: ${entry.duration}`,
    `Course Fee: ${entry.priceFormatted}`,
    '',
    closingLine,
    '',
    'Thank you.',
  ].join('\n');
}

export function buildEnrollmentWhatsAppUrl(entry: PricingEntry): string {
  const message = buildEnrollmentWhatsAppMessage(entry);
  return `${BRAND_CONTACT.whatsappBaseUrl}?text=${encodeURIComponent(message)}`;
}

export function buildGeneralEnquiryWhatsAppUrl(): string {
  const message = [
    'Hello Kaustubh Sir,',
    '',
    'I am interested in learning Piano/Keyboard through Learn With Kaustubh.',
    '',
    'I would like to know more about the available courses and enrolment process.',
    '',
    'Thank you.',
  ].join('\n');
  return `${BRAND_CONTACT.whatsappBaseUrl}?text=${encodeURIComponent(message)}`;
}

export interface StudentTestimonial {
  id: string;
  name: string;
  initials: string;
  location: string;
  quote: string;
}

/**
 * Exact verbatim student testimonials from page 4 of the official Learn With Kaustubh brochure.
 */
export const STUDENT_TESTIMONIALS: readonly StudentTestimonial[] = [
  {
    id: 'riddhi',
    name: 'Riddhi Agrawal',
    initials: 'RA',
    location: 'Student from Gwalior',
    quote:
      'I found the classes very helpful to build up a strong base. I learnt a lot in the past 3 months & I have a good hold on the basics. If I have to give a review about the classes that would be a 4 on 5. Just amazing.',
  },
  {
    id: 'rajvir',
    name: 'Rajvir Yadav',
    initials: 'RY',
    location: 'Student from Lucknow',
    quote:
      'What began as a hobby quickly turned into something I genuinely looked forward to, thanks to Kaustubh Sir. He is incredibly talented, patient, and knows exactly how to make learning feel easy and enjoyable.',
  },
  {
    id: 'aarav',
    name: 'Aarav Sharma',
    initials: 'AS',
    location: 'Student from Jhansi',
    quote:
      "Completing the 6-month Complete Piano Mastery Program was a wonderful experience. Kaustubh Sir makes learning easy and enjoyable, and I've improved so much in both my understanding and playing.",
  },
];

export const ALL_PROGRAM_IDS: readonly ProgramId[] = [
  'beginner',
  'intermediate',
  'advanced',
  'mastery',
];
