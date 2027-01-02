import { NavSection } from '../types/theory';

export type UtilityToolRoute = 'dashboard' | 'key' | 'bpm' | 'timesig' | 'stems';
export type FinderTabRoute = 'chords' | 'scales';
export type MiniGameRoute =
  | 'hub'
  | 'guess-instrument'
  | 'guess-note'
  | 'major-or-minor'
  | 'find-the-key'
  | 'build-the-chord';

export type AppRoute =
  | { kind: 'section'; section: 'chords'; chordId: string | null; path: string }
  | { kind: 'section'; section: 'scales'; scaleId: string | null; path: string }
  | { kind: 'section'; section: 'finder'; finderTab: FinderTabRoute; path: string }
  | { kind: 'section'; section: 'utilities'; utilityTool: UtilityToolRoute; path: string }
  | { kind: 'section'; section: 'games'; game: MiniGameRoute; path: string }
  | { kind: 'section'; section: 'courses'; path: string }
  | { kind: 'not-found'; path: string };

/** Production origin used for canonical URLs and social metadata. */
export const SITE_ORIGIN = 'https://learnwithkaustubh.vercel.app';

/** Canonical paths for main navigation sections. */
export const SECTION_PATHS: Record<NavSection, string> = {
  chords: '/chord-dictionary',
  scales: '/scale-dictionary',
  finder: '/find-by-notes',
  utilities: '/music-utilities',
  games: '/mini-games',
  courses: '/courses',
};

/** Default landing route when visiting the root URL (`/`). */
export const DEFAULT_ROUTE_PATH = SECTION_PATHS.courses;

/**
 * Returns the canonical redirect target for a pathname, or `null` when no redirect
 * is needed. Only `/` redirects to `/courses`, so redirects cannot loop.
 */
export function needsCanonicalRedirect(rawPathname: string): string | null {
  const path = normalizePathname(rawPathname);
  if (path === '/') {
    return DEFAULT_ROUTE_PATH;
  }
  return null;
}

export const UTILITY_PATHS: Record<UtilityToolRoute, string> = {
  dashboard: '/music-utilities',
  key: '/music-utilities/key-finder',
  bpm: '/music-utilities/bpm-finder',
  timesig: '/music-utilities/time-signature-finder',
  stems: '/music-utilities/stem-separator',
};

export const FINDER_PATHS: Record<FinderTabRoute, string> = {
  chords: '/find-by-notes/chords',
  scales: '/find-by-notes/scales',
};

export const GAME_PATHS: Record<MiniGameRoute, string> = {
  hub: '/mini-games',
  'guess-instrument': '/mini-games/guess-the-instrument',
  'guess-note': '/mini-games/guess-the-note',
  'major-or-minor': '/mini-games/major-or-minor',
  'find-the-key': '/mini-games/find-the-key',
  'build-the-chord': '/mini-games/build-the-chord',
};

export function normalizePathname(raw: string): string {
  const pathOnly = raw.split('?')[0].split('#')[0] || '/';
  const collapsed = pathOnly.replace(/\/+/g, '/');
  if (collapsed.length > 1 && collapsed.endsWith('/')) {
    return collapsed.slice(0, -1);
  }
  return collapsed || '/';
}

/**
 * Parses a URL pathname into one of the 5 approved sections (and their nested routes).
 * Explicitly excluded paths such as /song-studio and /interactive-piano — along with
 * every other unknown path — resolve to { kind: 'not-found' } with no redirect.
 */
export function parseRoute(rawPathname: string): AppRoute {
  const path = normalizePathname(rawPathname);
  const lower = path.toLowerCase();

  if (lower === '/') {
    return { kind: 'section', section: 'courses', path: DEFAULT_ROUTE_PATH };
  }

  // Chord Dictionary & nested chord detail route (/chord-dictionary/:chordId)
  if (lower === '/chord-dictionary') {
    return { kind: 'section', section: 'chords', chordId: null, path };
  }
  if (lower.startsWith('/chord-dictionary/')) {
    const rest = path.slice('/chord-dictionary/'.length);
    if (!rest.includes('/') && rest.trim().length > 0) {
      try {
        return {
          kind: 'section',
          section: 'chords',
          chordId: decodeURIComponent(rest),
          path,
        };
      } catch {
        return { kind: 'not-found', path };
      }
    }
    return { kind: 'not-found', path };
  }

  // Scale Dictionary & nested scale detail route (/scale-dictionary/:scaleId)
  if (lower === '/scale-dictionary') {
    return { kind: 'section', section: 'scales', scaleId: null, path };
  }
  if (lower.startsWith('/scale-dictionary/')) {
    const rest = path.slice('/scale-dictionary/'.length);
    if (!rest.includes('/') && rest.trim().length > 0) {
      try {
        return {
          kind: 'section',
          section: 'scales',
          scaleId: decodeURIComponent(rest),
          path,
        };
      } catch {
        return { kind: 'not-found', path };
      }
    }
    return { kind: 'not-found', path };
  }

  // Find by Notes & nested modes (/find-by-notes/chords, /find-by-notes/scales)
  if (lower === '/find-by-notes' || lower === '/find-by-notes/chords') {
    return { kind: 'section', section: 'finder', finderTab: 'chords', path };
  }
  if (lower === '/find-by-notes/scales') {
    return { kind: 'section', section: 'finder', finderTab: 'scales', path };
  }

  // Music Utilities & nested tool routes
  if (lower === '/music-utilities') {
    return { kind: 'section', section: 'utilities', utilityTool: 'dashboard', path };
  }
  if (lower === '/music-utilities/key-finder') {
    return { kind: 'section', section: 'utilities', utilityTool: 'key', path };
  }
  if (lower === '/music-utilities/bpm-finder') {
    return { kind: 'section', section: 'utilities', utilityTool: 'bpm', path };
  }
  if (lower === '/music-utilities/time-signature-finder') {
    return { kind: 'section', section: 'utilities', utilityTool: 'timesig', path };
  }
  if (lower === '/music-utilities/stem-separator') {
    return { kind: 'section', section: 'utilities', utilityTool: 'stems', path };
  }

  // Mini Games & nested game routes
  if (lower === '/mini-games') {
    return { kind: 'section', section: 'games', game: 'hub', path };
  }
  if (lower === '/mini-games/guess-the-instrument') {
    return { kind: 'section', section: 'games', game: 'guess-instrument', path };
  }
  if (lower === '/mini-games/guess-the-note') {
    return { kind: 'section', section: 'games', game: 'guess-note', path };
  }
  if (lower === '/mini-games/major-or-minor') {
    return { kind: 'section', section: 'games', game: 'major-or-minor', path };
  }
  if (lower === '/mini-games/find-the-key') {
    return { kind: 'section', section: 'games', game: 'find-the-key', path };
  }
  if (lower === '/mini-games/build-the-chord') {
    return { kind: 'section', section: 'games', game: 'build-the-chord', path };
  }

  // Courses
  if (lower === '/courses') {
    return { kind: 'section', section: 'courses', path };
  }

  // Unknown paths (including /song-studio and /interactive-piano) always hit custom 404
  return { kind: 'not-found', path };
}

export function buildSectionPath(
  section: NavSection,
  opts?: { finderTab?: FinderTabRoute; utilityTool?: UtilityToolRoute; game?: MiniGameRoute }
): string {
  if (section === 'finder' && opts?.finderTab) {
    return FINDER_PATHS[opts.finderTab];
  }
  if (section === 'utilities' && opts?.utilityTool) {
    return UTILITY_PATHS[opts.utilityTool];
  }
  if (section === 'games' && opts?.game) {
    return GAME_PATHS[opts.game];
  }
  return SECTION_PATHS[section];
}

export const PUBLIC_SITEMAP_ENTRIES: readonly {
  path: string;
  changefreq: 'weekly' | 'monthly';
  priority: string;
}[] = [
  { path: SECTION_PATHS.courses, changefreq: 'weekly', priority: '1.0' },
  { path: SECTION_PATHS.chords, changefreq: 'weekly', priority: '0.9' },
  { path: SECTION_PATHS.scales, changefreq: 'weekly', priority: '0.9' },
  { path: FINDER_PATHS.chords, changefreq: 'weekly', priority: '0.9' },
  { path: FINDER_PATHS.scales, changefreq: 'weekly', priority: '0.9' },
  { path: UTILITY_PATHS.dashboard, changefreq: 'weekly', priority: '0.8' },
  { path: UTILITY_PATHS.key, changefreq: 'weekly', priority: '0.9' },
  { path: UTILITY_PATHS.bpm, changefreq: 'weekly', priority: '0.9' },
  { path: UTILITY_PATHS.timesig, changefreq: 'weekly', priority: '0.9' },
  { path: UTILITY_PATHS.stems, changefreq: 'weekly', priority: '0.8' },
  { path: GAME_PATHS.hub, changefreq: 'weekly', priority: '0.8' },
  { path: GAME_PATHS['guess-instrument'], changefreq: 'monthly', priority: '0.7' },
  { path: GAME_PATHS['guess-note'], changefreq: 'monthly', priority: '0.7' },
  { path: GAME_PATHS['major-or-minor'], changefreq: 'monthly', priority: '0.7' },
  { path: GAME_PATHS['find-the-key'], changefreq: 'monthly', priority: '0.7' },
  { path: GAME_PATHS['build-the-chord'], changefreq: 'monthly', priority: '0.7' },
];

export interface CourseSchemaSource {
  curriculumPrograms: readonly {
    id: string;
    title: string;
    stage: string;
    levelNote: string;
  }[];
  completeMasteryProgram: {
    id: string;
    title: string;
    subtitle: string;
    description: string;
  };
}

interface RouteSeoMeta {
  title: string;
  description: string;
  robots: string;
  breadcrumbName: string;
  parentBreadcrumb?: { name: string; path: string };
  appCategory?: 'EducationalApplication' | 'MultimediaApplication';
  isInteractiveTool?: boolean;
}

export function getRouteSeoMeta(route: AppRoute): RouteSeoMeta {
  if (route.kind === 'not-found') {
    return {
      title: 'Page Not Found (404) | Learn With Kaustubh',
      description:
        'The page you requested does not exist on Learn With Kaustubh. Explore online piano courses, chord and scale dictionaries, music utilities, and mini games.',
      robots: 'noindex, follow',
      breadcrumbName: 'Page Not Found',
    };
  }

  switch (route.section) {
    case 'chords':
      return {
        title: 'Piano Chord Dictionary & Voicings | Learn With Kaustubh',
        description:
          'Explore major, minor, seventh, extended, altered, suspended, and slash piano chords with formulas, inversions, diagrams, and concert grand audio playback.',
        robots: 'index, follow',
        breadcrumbName: 'Chord Dictionary',
        appCategory: 'EducationalApplication',
        isInteractiveTool: true,
      };
    case 'scales':
      return {
        title: 'Piano Scale Dictionary & Modes | Learn With Kaustubh',
        description:
          'Browse major, minor, modal, pentatonic, blues, jazz, and exotic scales with note spellings, derived chords, intervals, and interactive audio playback.',
        robots: 'index, follow',
        breadcrumbName: 'Scale Dictionary',
        appCategory: 'EducationalApplication',
        isInteractiveTool: true,
      };
    case 'finder':
      if (route.finderTab === 'scales') {
        return {
          title: 'Scale Finder by Notes | Learn With Kaustubh',
          description:
            'Select keys on a virtual piano to find matching scales and modes instantly with note degrees, enharmonic spellings, and scale playback.',
          robots: 'index, follow',
          breadcrumbName: 'Scale Finder',
          parentBreadcrumb: { name: 'Find by Notes', path: FINDER_PATHS.chords },
          appCategory: 'EducationalApplication',
          isInteractiveTool: true,
        };
      }
      return {
        title: 'Chord Finder by Notes | Learn With Kaustubh',
        description:
          'Select notes on a virtual piano to identify exact and partial chords, inversions, and enharmonic equivalents with instant audio preview.',
        robots: 'index, follow',
        breadcrumbName: 'Chord Finder',
        appCategory: 'EducationalApplication',
        isInteractiveTool: true,
      };
    case 'utilities': {
      if (route.utilityTool === 'key') {
        return {
          title: 'Song Key Finder (Audio & Mic) | Learn With Kaustubh',
          description:
            'Detect the musical key, major or minor mode, and relative keys from audio files or microphone input directly in your browser using Web Audio.',
          robots: 'index, follow',
          breadcrumbName: 'Key Finder',
          parentBreadcrumb: { name: 'Music Utilities', path: UTILITY_PATHS.dashboard },
          appCategory: 'MultimediaApplication',
          isInteractiveTool: true,
        };
      }
      if (route.utilityTool === 'bpm') {
        return {
          title: 'BPM Finder, Tempo Detector & Metronome | Learn With Kaustubh',
          description:
            'Detect song BPM, tempo, and beat positions locally from audio files or microphone input, plus a sample-accurate 30 to 300 BPM metronome.',
          robots: 'index, follow',
          breadcrumbName: 'BPM Finder',
          parentBreadcrumb: { name: 'Music Utilities', path: UTILITY_PATHS.dashboard },
          appCategory: 'MultimediaApplication',
          isInteractiveTool: true,
        };
      }
      if (route.utilityTool === 'timesig') {
        return {
          title: 'Time Signature Finder & Meter Analyzer | Learn With Kaustubh',
          description:
            'Analyze recurring bar accents and duple versus triple subdivisions locally in your browser to identify common and compound time signatures.',
          robots: 'index, follow',
          breadcrumbName: 'Time Signature Finder',
          parentBreadcrumb: { name: 'Music Utilities', path: UTILITY_PATHS.dashboard },
          appCategory: 'MultimediaApplication',
          isInteractiveTool: true,
        };
      }
      if (route.utilityTool === 'stems') {
        return {
          title: 'Stem Separator & Audio Studio | Learn With Kaustubh',
          description:
            'Isolate vocals, drums, bass, and instruments right in your browser, play stems in sync, shift pitch, adjust tempo, and export lossless WAV audio.',
          robots: 'index, follow',
          breadcrumbName: 'Stem Separator',
          parentBreadcrumb: { name: 'Music Utilities', path: UTILITY_PATHS.dashboard },
          appCategory: 'MultimediaApplication',
          isInteractiveTool: true,
        };
      }
      return {
        title: 'Music Theory & Audio Utilities | Learn With Kaustubh',
        description:
          'Free browser-based music utilities including Key Finder, BPM Finder with metronome, Time Signature Finder, and Stem Separator for practice and analysis.',
        robots: 'index, follow',
        breadcrumbName: 'Music Utilities',
        appCategory: 'MultimediaApplication',
        isInteractiveTool: true,
      };
    }
    case 'games': {
      if (route.game === 'guess-instrument') {
        return {
          title: 'Guess the Instrument Ear Training Game | Learn With Kaustubh',
          description:
            'Train your ear with real recordings across Indian, Western, and percussion instruments including sitar, tabla, flute, piano, guitar, violin, and brass.',
          robots: 'index, follow',
          breadcrumbName: 'Guess the Instrument',
          parentBreadcrumb: { name: 'Mini Games', path: GAME_PATHS.hub },
          appCategory: 'EducationalApplication',
          isInteractiveTool: true,
        };
      }
      if (route.game === 'guess-note') {
        return {
          title: 'Guess the Note Ear Training Game | Learn With Kaustubh',
          description:
            'Practice pitch recognition across all 12 chromatic notes from C4 to B4 using real concert grand piano audio and instant feedback.',
          robots: 'index, follow',
          breadcrumbName: 'Guess the Note',
          parentBreadcrumb: { name: 'Mini Games', path: GAME_PATHS.hub },
          appCategory: 'EducationalApplication',
          isInteractiveTool: true,
        };
      }
      if (route.game === 'major-or-minor') {
        return {
          title: 'Major or Minor? Chord Ear Quiz | Learn With Kaustubh',
          description:
            'Listen to piano chords across all 12 chromatic keys and train your ear to distinguish Major and Minor harmonies accurately.',
          robots: 'index, follow',
          breadcrumbName: 'Major or Minor?',
          parentBreadcrumb: { name: 'Mini Games', path: GAME_PATHS.hub },
          appCategory: 'EducationalApplication',
          isInteractiveTool: true,
        };
      }
      if (route.game === 'find-the-key') {
        return {
          title: 'Find the Key Piano Note Game | Learn With Kaustubh',
          description:
            'Race the timer to locate notes and enharmonic spellings such as sharps, flats, E#, Fb, B#, and Cb on an interactive virtual piano keyboard.',
          robots: 'index, follow',
          breadcrumbName: 'Find the Key',
          parentBreadcrumb: { name: 'Mini Games', path: GAME_PATHS.hub },
          appCategory: 'EducationalApplication',
          isInteractiveTool: true,
        };
      }
      if (route.game === 'build-the-chord') {
        return {
          title: 'Build the Chord Triad & Inversion Game | Learn With Kaustubh',
          description:
            'Build Major and Minor triads in root position, first inversion, and second inversion on a virtual piano with enharmonic checking and playback.',
          robots: 'index, follow',
          breadcrumbName: 'Build the Chord',
          parentBreadcrumb: { name: 'Mini Games', path: GAME_PATHS.hub },
          appCategory: 'EducationalApplication',
          isInteractiveTool: true,
        };
      }
      return {
        title: 'Music Learning Mini Games & Ear Training | Learn With Kaustubh',
        description:
          'Play 5 interactive music theory and ear training games covering instruments, notes, Major vs Minor chords, piano keys, and triad inversions with XP and streaks.',
        robots: 'index, follow',
        breadcrumbName: 'Mini Games',
        appCategory: 'EducationalApplication',
        isInteractiveTool: true,
      };
    }
    case 'courses':
      return {
        title: 'Online Piano Classes & Courses | Learn With Kaustubh',
        description:
          'Learn piano and keyboard online with structured Beginner, Intermediate, Advanced, and Complete Mastery programs featuring live classes and direct WhatsApp enquiry.',
        robots: 'index, follow',
        breadcrumbName: 'Courses',
      };
  }
}

function getCanonicalPathForRoute(route: AppRoute): string {
  if (route.kind === 'section' && route.section === 'finder' && route.path === '/find-by-notes') {
    return FINDER_PATHS[route.finderTab];
  }
  return route.path;
}

function buildRouteJsonLd(
  route: AppRoute,
  meta: RouteSeoMeta,
  canonicalUrl: string,
  coursesData?: CourseSchemaSource | null
): Record<string, unknown> | null {
  if (route.kind === 'not-found') return null;

  const graph: Record<string, unknown>[] = [];

  graph.push({
    '@type': 'WebPage',
    '@id': `${canonicalUrl}#webpage`,
    url: canonicalUrl,
    name: meta.title,
    description: meta.description,
    inLanguage: 'en',
    isPartOf: { '@id': `${SITE_ORIGIN}/#website` },
  });

  const breadcrumbItems: Record<string, unknown>[] = [
    {
      '@type': 'ListItem',
      position: 1,
      name: 'Learn With Kaustubh',
      item: `${SITE_ORIGIN}${DEFAULT_ROUTE_PATH}`,
    },
  ];
  if (meta.parentBreadcrumb) {
    breadcrumbItems.push({
      '@type': 'ListItem',
      position: breadcrumbItems.length + 1,
      name: meta.parentBreadcrumb.name,
      item: `${SITE_ORIGIN}${meta.parentBreadcrumb.path}`,
    });
  }
  if (canonicalUrl !== `${SITE_ORIGIN}${DEFAULT_ROUTE_PATH}`) {
    breadcrumbItems.push({
      '@type': 'ListItem',
      position: breadcrumbItems.length + 1,
      name: meta.breadcrumbName,
      item: canonicalUrl,
    });
  }
  graph.push({
    '@type': 'BreadcrumbList',
    itemListElement: breadcrumbItems,
  });

  if (meta.isInteractiveTool) {
    graph.push({
      '@type': 'SoftwareApplication',
      name: meta.breadcrumbName,
      url: canonicalUrl,
      description: meta.description,
      applicationCategory: meta.appCategory ?? 'EducationalApplication',
      operatingSystem: 'Web Browser',
      isAccessibleForFree: true,
      publisher: { '@id': `${SITE_ORIGIN}/#organization` },
    });
  }

  if (route.section === 'courses' && coursesData && coursesData.curriculumPrograms.length > 0) {
    const provider = {
      '@type': 'EducationalOrganization',
      name: 'Learn With Kaustubh',
      url: SITE_ORIGIN,
    };
    const courseEntries: Record<string, unknown>[] = coursesData.curriculumPrograms.map((prog) => ({
      '@type': 'Course',
      name: prog.title,
      description: `${prog.stage}. ${prog.levelNote}`,
      provider,
      hasCourseInstance: {
        '@type': 'CourseInstance',
        courseMode: 'online',
      },
    }));
    courseEntries.push({
      '@type': 'Course',
      name: coursesData.completeMasteryProgram.title,
      description: `${coursesData.completeMasteryProgram.subtitle}. ${coursesData.completeMasteryProgram.description}`,
      provider,
      hasCourseInstance: {
        '@type': 'CourseInstance',
        courseMode: 'online',
      },
    });
    graph.push(...courseEntries);
  }

  return {
    '@context': 'https://schema.org',
    '@graph': graph,
  };
}

function upsertMeta(attr: 'name' | 'property', key: string, content: string): void {
  let tag = document.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (!tag) {
    tag = document.createElement('meta');
    tag.setAttribute(attr, key);
    document.head.appendChild(tag);
  }
  tag.setAttribute('content', content);
}

const ROUTE_JSONLD_ID = 'lwk-route-jsonld';

function upsertRouteJsonLd(payload: Record<string, unknown> | null): void {
  const existing = document.getElementById(ROUTE_JSONLD_ID);
  if (!payload) {
    existing?.remove();
    return;
  }
  const json = JSON.stringify(payload);
  if (existing) {
    existing.textContent = json;
    return;
  }
  const script = document.createElement('script');
  script.id = ROUTE_JSONLD_ID;
  script.type = 'application/ld+json';
  script.textContent = json;
  document.head.appendChild(script);
}

export function applyRouteSeo(route: AppRoute, coursesData?: CourseSchemaSource | null): void {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  const meta = getRouteSeoMeta(route);
  document.title = meta.title;
  upsertMeta('name', 'description', meta.description);
  upsertMeta('name', 'robots', meta.robots);
  upsertMeta('property', 'og:title', meta.title);
  upsertMeta('property', 'og:description', meta.description);
  upsertMeta('name', 'twitter:title', meta.title);
  upsertMeta('name', 'twitter:description', meta.description);

  const canonicalPath = getCanonicalPathForRoute(route);
  const canonicalUrl = `${SITE_ORIGIN}${canonicalPath}`;
  upsertMeta('property', 'og:url', canonicalUrl);

  const existingCanonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (route.kind === 'not-found') {
    existingCanonical?.remove();
    upsertRouteJsonLd(null);
    return;
  }

  if (existingCanonical) {
    existingCanonical.setAttribute('href', canonicalUrl);
  } else {
    const canonical = document.createElement('link');
    canonical.setAttribute('rel', 'canonical');
    canonical.setAttribute('href', canonicalUrl);
    document.head.appendChild(canonical);
  }

  upsertRouteJsonLd(buildRouteJsonLd(route, meta, canonicalUrl, coursesData));
}
