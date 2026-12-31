import { NavSection } from '../theory/types';

export type UtilityToolRoute = 'dashboard' | 'key' | 'bpm' | 'timesig';
export type FinderTabRoute = 'chords' | 'scales';

export type AppRoute =
  | { kind: 'section'; section: 'chords'; chordId: string | null; path: string }
  | { kind: 'section'; section: 'scales'; scaleId: string | null; path: string }
  | { kind: 'section'; section: 'finder'; finderTab: FinderTabRoute; path: string }
  | { kind: 'section'; section: 'utilities'; utilityTool: UtilityToolRoute; path: string }
  | { kind: 'section'; section: 'courses'; path: string }
  | { kind: 'not-found'; path: string };

/** Production origin used for canonical URLs and social metadata. */
export const SITE_ORIGIN = 'https://learnwithkaustubh.vercel.app';

/** Canonical paths for the ONLY 5 approved main navigation sections. */
export const SECTION_PATHS: Record<NavSection, string> = {
  chords: '/chord-dictionary',
  scales: '/scale-dictionary',
  finder: '/find-by-notes',
  utilities: '/music-utilities',
  courses: '/courses',
};

export const UTILITY_PATHS: Record<UtilityToolRoute, string> = {
  dashboard: '/music-utilities',
  key: '/music-utilities/key-finder',
  bpm: '/music-utilities/bpm-finder',
  timesig: '/music-utilities/time-signature-finder',
};

export const FINDER_PATHS: Record<FinderTabRoute, string> = {
  chords: '/find-by-notes/chords',
  scales: '/find-by-notes/scales',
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
    return { kind: 'section', section: 'chords', chordId: null, path };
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

  // Courses
  if (lower === '/courses') {
    return { kind: 'section', section: 'courses', path };
  }

  // Unknown paths (including /song-studio and /interactive-piano) always hit custom 404
  return { kind: 'not-found', path };
}

export function buildSectionPath(
  section: NavSection,
  opts?: { finderTab?: FinderTabRoute; utilityTool?: UtilityToolRoute }
): string {
  if (section === 'finder' && opts?.finderTab) {
    return FINDER_PATHS[opts.finderTab];
  }
  if (section === 'utilities' && opts?.utilityTool) {
    return UTILITY_PATHS[opts.utilityTool];
  }
  return SECTION_PATHS[section];
}

interface RouteSeoMeta {
  title: string;
  description: string;
  robots: string;
}

export function getRouteSeoMeta(route: AppRoute): RouteSeoMeta {
  if (route.kind === 'not-found') {
    return {
      title: 'Page Not Found (404) — Learn With Kaustubh',
      description:
        'The page you requested does not exist on Learn With Kaustubh. Explore Chord Dictionary, Scale Dictionary, Find by Notes, Music Utilities, or Courses.',
      robots: 'noindex, follow',
    };
  }

  switch (route.section) {
    case 'chords':
      return {
        title: 'Learn With Kaustubh',
        description:
          'Explore major, minor, seventh, extended, altered, suspended, and slash piano chords with formulas, inversions, and audio playback.',
        robots: 'index, follow',
      };
    case 'scales':
      return {
        title: 'Learn With Kaustubh',
        description:
          'Browse major, minor, modal, pentatonic, blues, jazz, and exotic scales with derived triads, seventh chords, intervals, and audio playback.',
        robots: 'index, follow',
      };
    case 'finder':
      return {
        title: 'Learn With Kaustubh',
        description:
          'Select notes to instantly identify exact and partial chords or scales, inversions, and enharmonic equivalents.',
        robots: 'index, follow',
      };
    case 'utilities': {
      if (route.utilityTool === 'key') {
        return {
          title: 'Learn With Kaustubh',
          description:
            'Estimate musical key, relative major/minor, and harmonic or modal scale possibilities locally in your browser using Web Audio.',
          robots: 'index, follow',
        };
      }
      if (route.utilityTool === 'bpm') {
        return {
          title: 'Learn With Kaustubh',
          description:
            'Detect tempo and beat positions locally from audio files or microphone input, plus a sample-accurate 30–300 BPM metronome.',
          robots: 'index, follow',
        };
      }
      if (route.utilityTool === 'timesig') {
        return {
          title: 'Learn With Kaustubh',
          description:
            'Analyse recurring accent patterns and duple-vs-triple subdivisions locally in your browser to estimate time signatures.',
          robots: 'index, follow',
        };
      }
      return {
        title: 'Learn With Kaustubh',
        description:
          'Free local Web Audio tools for key detection, BPM detection with metronome, and time signature estimation with no API keys required.',
        robots: 'index, follow',
      };
    }
    case 'courses':
      return {
        title: 'Learn With Kaustubh',
        description:
          'Structured Beginner, Intermediate, Advanced, and Complete Piano Mastery online programs with live classes, recorded lectures, and WhatsApp enrolment.',
        robots: 'index, follow',
      };
  }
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

export function applyRouteSeo(route: AppRoute): void {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  const meta = getRouteSeoMeta(route);
  document.title = meta.title;
  upsertMeta('name', 'description', meta.description);
  upsertMeta('name', 'robots', meta.robots);
  upsertMeta('property', 'og:title', meta.title);
  upsertMeta('property', 'og:description', meta.description);
  upsertMeta('name', 'twitter:title', meta.title);
  upsertMeta('name', 'twitter:description', meta.description);

  const canonicalUrl = `${SITE_ORIGIN}${route.path}`;
  upsertMeta('property', 'og:url', canonicalUrl);

  const existingCanonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (route.kind === 'not-found') {
    existingCanonical?.remove();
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
}
