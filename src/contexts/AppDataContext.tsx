import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  CoursesCatalogSnapshot,
  fetchChordCatalog,
  fetchCoursesCatalog,
  fetchScaleCatalog,
  readChordCatalogCache,
  readCoursesCatalogCache,
  readScaleCatalogCache,
} from '../services/firebase';
import { hydrateChordCatalog, resetChordCatalog } from '../theory/chords';
import { hydrateScaleCatalog, resetScaleCatalog } from '../theory/scales';
import {
  BrandContact,
  CompleteMasteryProgram,
  CourseBenefit,
  CourseMode,
  CurriculumProgram,
  ModeLabelInfo,
  PricingEntry,
  ProgramId,
  SessionType,
  StudentTestimonial,
} from '../types/courses';

export interface CoursesCatalogData {
  brandContact: BrandContact;
  courseBenefits: readonly CourseBenefit[];
  curriculumPrograms: readonly CurriculumProgram[];
  completeMasteryProgram: CompleteMasteryProgram;
  courseModeLabels: Record<CourseMode, ModeLabelInfo>;
  sessionTypeLabels: Record<SessionType, ModeLabelInfo>;
  pricingEntries: readonly PricingEntry[];
  testimonials: readonly StudentTestimonial[];
  allProgramIds: readonly ProgramId[];
}

export type DataSource = 'fallback' | 'firestore';
export type CatalogStatus = 'loading' | 'ready' | 'empty' | 'error';
export type ChordCatalogStatus = CatalogStatus;
export type ChordCatalogOrigin = 'cache' | 'firestore' | null;

interface AppDataContextValue {
  coursesData: CoursesCatalogData | null;
  coursesStatus: CatalogStatus;
  coursesError: string | null;
  coursesOrigin: ChordCatalogOrigin;
  coursesLastSyncedAt: number | null;
  reloadCoursesCatalog: (forceRefresh?: boolean) => Promise<void>;
  theoryVersion: number;
  dataSource: DataSource;
  isLoading: boolean;
  chordStatus: ChordCatalogStatus;
  chordError: string | null;
  chordOrigin: ChordCatalogOrigin;
  chordTemplateCount: number;
  chordLastSyncedAt: number | null;
  reloadChordCatalog: (forceRefresh?: boolean) => Promise<void>;
  scaleStatus: CatalogStatus;
  scaleError: string | null;
  scaleOrigin: ChordCatalogOrigin;
  scaleTemplateCount: number;
  scaleLastSyncedAt: number | null;
  reloadScaleCatalog: (forceRefresh?: boolean) => Promise<void>;
}

const AppDataContext = createContext<AppDataContextValue>({
  coursesData: null,
  coursesStatus: 'loading',
  coursesError: null,
  coursesOrigin: null,
  coursesLastSyncedAt: null,
  reloadCoursesCatalog: async () => {},
  theoryVersion: 0,
  dataSource: 'firestore',
  isLoading: false,
  chordStatus: 'loading',
  chordError: null,
  chordOrigin: null,
  chordTemplateCount: 0,
  chordLastSyncedAt: null,
  reloadChordCatalog: async () => {},
  scaleStatus: 'loading',
  scaleError: null,
  scaleOrigin: null,
  scaleTemplateCount: 0,
  scaleLastSyncedAt: null,
  reloadScaleCatalog: async () => {},
});

function formatFirestoreErrorMessage(label: string, err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('permission-denied')) {
    return `Access to the ${label} database was denied. Please verify Firestore read permissions.`;
  }
  if (raw.includes('resource-exhausted')) {
    return `The ${label} database is temporarily rate-limited. Please try again shortly.`;
  }
  if (raw.includes('unavailable') || raw.includes('offline') || raw.includes('network')) {
    return 'Unable to reach Firebase Firestore right now. Check your connection and retry.';
  }
  return `Could not load ${label} from Firebase Firestore right now. Please try again.`;
}

function toCoursesCatalogData(snap: CoursesCatalogSnapshot): CoursesCatalogData | null {
  if (
    !snap.brandContact ||
    !snap.completeMasteryProgram ||
    !snap.courseModeLabels ||
    !snap.sessionTypeLabels ||
    !snap.allProgramIds ||
    snap.allProgramIds.length === 0 ||
    snap.benefits.length === 0 ||
    snap.programs.length === 0 ||
    snap.pricingEntries.length === 0 ||
    snap.testimonials.length === 0
  ) {
    return null;
  }
  return {
    brandContact: snap.brandContact,
    courseBenefits: snap.benefits,
    curriculumPrograms: snap.programs,
    completeMasteryProgram: snap.completeMasteryProgram,
    courseModeLabels: snap.courseModeLabels,
    sessionTypeLabels: snap.sessionTypeLabels,
    pricingEntries: snap.pricingEntries,
    testimonials: snap.testimonials,
    allProgramIds: snap.allProgramIds,
  };
}

export function AppDataProvider({ children }: { children: React.ReactNode }) {
  // Hydrate Courses strictly from a previously verified Firestore cache (no local static fallback)
  const initialCoursesCacheRef = useRef(readCoursesCatalogCache());
  const initialCoursesData = initialCoursesCacheRef.current
    ? toCoursesCatalogData(initialCoursesCacheRef.current)
    : null;

  const [coursesData, setCoursesData] = useState<CoursesCatalogData | null>(initialCoursesData);
  const [coursesStatus, setCoursesStatus] = useState<CatalogStatus>(
    initialCoursesData ? 'ready' : 'loading'
  );
  const [coursesError, setCoursesError] = useState<string | null>(null);
  const [coursesOrigin, setCoursesOrigin] = useState<ChordCatalogOrigin>(
    initialCoursesData ? 'cache' : null
  );
  const [coursesLastSyncedAt, setCoursesLastSyncedAt] = useState<number | null>(
    initialCoursesData && initialCoursesCacheRef.current
      ? initialCoursesCacheRef.current.fetchedAt
      : null
  );

  const [theoryVersion, setTheoryVersion] = useState(0);
  const [dataSource, setDataSource] = useState<DataSource>('firestore');
  const [isLoading, setIsLoading] = useState(true);

  // Hydrate Chords strictly from a previously verified Firestore cache (no local static fallback)
  const initialCacheRef = useRef(readChordCatalogCache());
  const [chordStatus, setChordStatus] = useState<ChordCatalogStatus>(() => {
    const cached = initialCacheRef.current;
    if (cached && cached.chordTemplates.length > 0) {
      hydrateChordCatalog(cached.chordFamilies, cached.chordTemplates);
      return 'ready';
    }
    return 'loading';
  });
  const [chordError, setChordError] = useState<string | null>(null);
  const [chordOrigin, setChordOrigin] = useState<ChordCatalogOrigin>(() =>
    initialCacheRef.current ? 'cache' : null
  );
  const [chordTemplateCount, setChordTemplateCount] = useState<number>(() =>
    initialCacheRef.current ? initialCacheRef.current.chordTemplates.length : 0
  );
  const [chordLastSyncedAt, setChordLastSyncedAt] = useState<number | null>(() =>
    initialCacheRef.current ? initialCacheRef.current.fetchedAt : null
  );

  // Hydrate Scales strictly from a previously verified Firestore cache (no local static fallback)
  const initialScaleCacheRef = useRef(readScaleCatalogCache());
  const [scaleStatus, setScaleStatus] = useState<CatalogStatus>(() => {
    const cached = initialScaleCacheRef.current;
    if (cached && cached.scaleTemplates.length > 0) {
      hydrateScaleCatalog(cached.scaleFamilies, cached.scaleTemplates);
      return 'ready';
    }
    return 'loading';
  });
  const [scaleError, setScaleError] = useState<string | null>(null);
  const [scaleOrigin, setScaleOrigin] = useState<ChordCatalogOrigin>(() =>
    initialScaleCacheRef.current ? 'cache' : null
  );
  const [scaleTemplateCount, setScaleTemplateCount] = useState<number>(() =>
    initialScaleCacheRef.current ? initialScaleCacheRef.current.scaleTemplates.length : 0
  );
  const [scaleLastSyncedAt, setScaleLastSyncedAt] = useState<number | null>(() =>
    initialScaleCacheRef.current ? initialScaleCacheRef.current.fetchedAt : null
  );

  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const reloadCoursesCatalog = useCallback(async (forceRefresh = false) => {
    const cached = forceRefresh ? null : readCoursesCatalogCache();
    const cachedData = cached ? toCoursesCatalogData(cached) : null;

    if (cached && cachedData && !cached.isStale) {
      if (mountedRef.current) {
        setCoursesData(cachedData);
        setCoursesStatus('ready');
        setCoursesOrigin('cache');
        setCoursesError(null);
        setCoursesLastSyncedAt(cached.fetchedAt);
        setDataSource('firestore');
      }
      return;
    }

    if (mountedRef.current) {
      if (!cachedData) {
        setCoursesStatus('loading');
      }
      setCoursesError(null);
    }

    try {
      const snap = await fetchCoursesCatalog({ forceRefresh });
      if (!mountedRef.current) return;

      const hydrated = toCoursesCatalogData(snap);
      if (hydrated) {
        setCoursesData(hydrated);
        setCoursesStatus('ready');
        setCoursesOrigin(snap.source);
        setCoursesError(null);
        setCoursesLastSyncedAt(snap.fetchedAt);
        setDataSource('firestore');
      } else {
        setCoursesData(null);
        setCoursesStatus('empty');
        setCoursesOrigin('firestore');
        setCoursesError(null);
        setCoursesLastSyncedAt(snap.fetchedAt);
      }
    } catch (err) {
      if (!mountedRef.current) return;
      const friendly = formatFirestoreErrorMessage('courses', err);
      const existingCache = readCoursesCatalogCache();
      const existingData = existingCache ? toCoursesCatalogData(existingCache) : null;
      if (existingCache && existingData) {
        setCoursesData(existingData);
        setCoursesStatus('ready');
        setCoursesOrigin('cache');
        setCoursesError(friendly);
        setCoursesLastSyncedAt(existingCache.fetchedAt);
      } else {
        setCoursesData(null);
        setCoursesStatus('error');
        setCoursesOrigin(null);
        setCoursesError(friendly);
      }
    }
  }, []);

  const reloadChordCatalog = useCallback(async (forceRefresh = false) => {
    const cached = forceRefresh ? null : readChordCatalogCache();
    if (cached && !cached.isStale) {
      hydrateChordCatalog(cached.chordFamilies, cached.chordTemplates);
      if (mountedRef.current) {
        setChordStatus('ready');
        setChordOrigin('cache');
        setChordError(null);
        setChordTemplateCount(cached.chordTemplates.length);
        setChordLastSyncedAt(cached.fetchedAt);
        setTheoryVersion((v) => v + 1);
      }
      return;
    }

    if (mountedRef.current) {
      if (!cached) {
        setChordStatus('loading');
      }
      setChordError(null);
    }

    try {
      const snap = await fetchChordCatalog({ forceRefresh });
      if (!mountedRef.current) return;

      if (snap.chordTemplates.length > 0) {
        hydrateChordCatalog(snap.chordFamilies, snap.chordTemplates);
        setChordStatus('ready');
        setChordOrigin(snap.source);
        setChordError(null);
        setChordTemplateCount(snap.chordTemplates.length);
        setChordLastSyncedAt(snap.fetchedAt);
        setDataSource('firestore');
        setTheoryVersion((v) => v + 1);
      } else {
        resetChordCatalog();
        setChordStatus('empty');
        setChordOrigin('firestore');
        setChordError(null);
        setChordTemplateCount(0);
        setChordLastSyncedAt(snap.fetchedAt);
        setTheoryVersion((v) => v + 1);
      }
    } catch (err) {
      if (!mountedRef.current) return;
      const friendly = formatFirestoreErrorMessage('chord', err);
      const existingCache = readChordCatalogCache();
      if (existingCache && existingCache.chordTemplates.length > 0) {
        hydrateChordCatalog(existingCache.chordFamilies, existingCache.chordTemplates);
        setChordStatus('ready');
        setChordOrigin('cache');
        setChordError(friendly);
        setChordTemplateCount(existingCache.chordTemplates.length);
        setChordLastSyncedAt(existingCache.fetchedAt);
      } else {
        resetChordCatalog();
        setChordStatus('error');
        setChordOrigin(null);
        setChordError(friendly);
        setChordTemplateCount(0);
        setTheoryVersion((v) => v + 1);
      }
    }
  }, []);

  const reloadScaleCatalog = useCallback(async (forceRefresh = false) => {
    const cached = forceRefresh ? null : readScaleCatalogCache();
    if (cached && !cached.isStale) {
      hydrateScaleCatalog(cached.scaleFamilies, cached.scaleTemplates);
      if (mountedRef.current) {
        setScaleStatus('ready');
        setScaleOrigin('cache');
        setScaleError(null);
        setScaleTemplateCount(cached.scaleTemplates.length);
        setScaleLastSyncedAt(cached.fetchedAt);
        setTheoryVersion((v) => v + 1);
      }
      return;
    }

    if (mountedRef.current) {
      if (!cached) {
        setScaleStatus('loading');
      }
      setScaleError(null);
    }

    try {
      const snap = await fetchScaleCatalog({ forceRefresh });
      if (!mountedRef.current) return;

      if (snap.scaleTemplates.length > 0) {
        hydrateScaleCatalog(snap.scaleFamilies, snap.scaleTemplates);
        setScaleStatus('ready');
        setScaleOrigin(snap.source);
        setScaleError(null);
        setScaleTemplateCount(snap.scaleTemplates.length);
        setScaleLastSyncedAt(snap.fetchedAt);
        setDataSource('firestore');
        setTheoryVersion((v) => v + 1);
      } else {
        resetScaleCatalog();
        setScaleStatus('empty');
        setScaleOrigin('firestore');
        setScaleError(null);
        setScaleTemplateCount(0);
        setScaleLastSyncedAt(snap.fetchedAt);
        setTheoryVersion((v) => v + 1);
      }
    } catch (err) {
      if (!mountedRef.current) return;
      const friendly = formatFirestoreErrorMessage('scale', err);
      const existingCache = readScaleCatalogCache();
      if (existingCache && existingCache.scaleTemplates.length > 0) {
        hydrateScaleCatalog(existingCache.scaleFamilies, existingCache.scaleTemplates);
        setScaleStatus('ready');
        setScaleOrigin('cache');
        setScaleError(friendly);
        setScaleTemplateCount(existingCache.scaleTemplates.length);
        setScaleLastSyncedAt(existingCache.fetchedAt);
      } else {
        resetScaleCatalog();
        setScaleStatus('error');
        setScaleOrigin(null);
        setScaleError(friendly);
        setScaleTemplateCount(0);
        setTheoryVersion((v) => v + 1);
      }
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function loadInitialCatalog() {
      const chordTask = reloadChordCatalog(false);
      const scaleTask = reloadScaleCatalog(false);
      const coursesTask = reloadCoursesCatalog(false);

      await Promise.allSettled([chordTask, scaleTask, coursesTask]);
      if (!cancelled) {
        setIsLoading(false);
      }
    }

    void loadInitialCatalog();

    return () => {
      cancelled = true;
    };
  }, [reloadChordCatalog, reloadScaleCatalog, reloadCoursesCatalog]);

  const contextValue = useMemo<AppDataContextValue>(
    () => ({
      coursesData,
      coursesStatus,
      coursesError,
      coursesOrigin,
      coursesLastSyncedAt,
      reloadCoursesCatalog,
      theoryVersion,
      dataSource,
      isLoading,
      chordStatus,
      chordError,
      chordOrigin,
      chordTemplateCount,
      chordLastSyncedAt,
      reloadChordCatalog,
      scaleStatus,
      scaleError,
      scaleOrigin,
      scaleTemplateCount,
      scaleLastSyncedAt,
      reloadScaleCatalog,
    }),
    [
      coursesData,
      coursesStatus,
      coursesError,
      coursesOrigin,
      coursesLastSyncedAt,
      reloadCoursesCatalog,
      theoryVersion,
      dataSource,
      isLoading,
      chordStatus,
      chordError,
      chordOrigin,
      chordTemplateCount,
      chordLastSyncedAt,
      reloadChordCatalog,
      scaleStatus,
      scaleError,
      scaleOrigin,
      scaleTemplateCount,
      scaleLastSyncedAt,
      reloadScaleCatalog,
    ]
  );

  return (
    <AppDataContext.Provider value={contextValue}>
      {children}
    </AppDataContext.Provider>
  );
}

export function useAppData(): AppDataContextValue {
  return useContext(AppDataContext);
}
