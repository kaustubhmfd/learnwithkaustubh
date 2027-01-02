import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  setDoc,
} from 'firebase/firestore';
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
} from '../../types/courses';
import { COLLECTION_NAMES, SITE_CONFIG_DOCS, db } from './config';
import { OperationType, handleFirestoreError } from './errors';
import { fetchCatalogMetadata } from './theoryDataService';

export interface CoursesCatalogSnapshot {
  brandContact: BrandContact | null;
  benefits: CourseBenefit[];
  programs: CurriculumProgram[];
  pricingEntries: PricingEntry[];
  testimonials: StudentTestimonial[];
  completeMasteryProgram: CompleteMasteryProgram | null;
  courseModeLabels: Record<CourseMode, ModeLabelInfo> | null;
  sessionTypeLabels: Record<SessionType, ModeLabelInfo> | null;
  allProgramIds: ProgramId[] | null;
  source: 'firestore' | 'cache';
  fetchedAt: number;
  isStale: boolean;
}

interface StoredCoursesCache {
  schemaVersion: number;
  cachedAt: number;
  brandContact: BrandContact;
  benefits: CourseBenefit[];
  programs: CurriculumProgram[];
  pricingEntries: PricingEntry[];
  testimonials: StudentTestimonial[];
  completeMasteryProgram: CompleteMasteryProgram;
  courseModeLabels: Record<CourseMode, ModeLabelInfo>;
  sessionTypeLabels: Record<SessionType, ModeLabelInfo>;
  allProgramIds: ProgramId[];
}

const COURSES_CACHE_KEY = 'lwk_firestore_courses_catalog_v1';
const COURSES_CACHE_SCHEMA_VERSION = 1;
const COURSES_CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours

let memoryCoursesCache: StoredCoursesCache | null = null;
let inFlightCoursesRequest: Promise<CoursesCatalogSnapshot> | null = null;

function isCompleteCoursesSnapshot(snap: {
  brandContact: BrandContact | null;
  benefits: CourseBenefit[];
  programs: CurriculumProgram[];
  pricingEntries: PricingEntry[];
  testimonials: StudentTestimonial[];
  completeMasteryProgram: CompleteMasteryProgram | null;
  courseModeLabels: Record<CourseMode, ModeLabelInfo> | null;
  sessionTypeLabels: Record<SessionType, ModeLabelInfo> | null;
  allProgramIds: ProgramId[] | null;
}): boolean {
  return Boolean(
    snap.brandContact &&
      snap.completeMasteryProgram &&
      snap.courseModeLabels &&
      snap.sessionTypeLabels &&
      Array.isArray(snap.allProgramIds) &&
      snap.allProgramIds.length > 0 &&
      snap.benefits.length > 0 &&
      snap.programs.length > 0 &&
      snap.pricingEntries.length > 0 &&
      snap.testimonials.length > 0
  );
}

export function readCoursesCatalogCache(): CoursesCatalogSnapshot | null {
  let payload: StoredCoursesCache | null = memoryCoursesCache;

  if (!payload && typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(COURSES_CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<StoredCoursesCache>;
        if (
          parsed.schemaVersion === COURSES_CACHE_SCHEMA_VERSION &&
          typeof parsed.cachedAt === 'number' &&
          parsed.brandContact &&
          parsed.completeMasteryProgram &&
          parsed.courseModeLabels &&
          parsed.sessionTypeLabels &&
          Array.isArray(parsed.allProgramIds) &&
          Array.isArray(parsed.benefits) &&
          Array.isArray(parsed.programs) &&
          Array.isArray(parsed.pricingEntries) &&
          Array.isArray(parsed.testimonials) &&
          parsed.benefits.length > 0 &&
          parsed.programs.length > 0 &&
          parsed.pricingEntries.length > 0 &&
          parsed.testimonials.length > 0
        ) {
          payload = {
            schemaVersion: parsed.schemaVersion,
            cachedAt: parsed.cachedAt,
            brandContact: parsed.brandContact,
            benefits: parsed.benefits,
            programs: parsed.programs,
            pricingEntries: parsed.pricingEntries,
            testimonials: parsed.testimonials,
            completeMasteryProgram: parsed.completeMasteryProgram,
            courseModeLabels: parsed.courseModeLabels,
            sessionTypeLabels: parsed.sessionTypeLabels,
            allProgramIds: parsed.allProgramIds,
          };
          memoryCoursesCache = payload;
        } else {
          window.localStorage.removeItem(COURSES_CACHE_KEY);
        }
      }
    } catch {
      try {
        window.localStorage.removeItem(COURSES_CACHE_KEY);
      } catch {
        // Ignore storage errors in restricted browsing modes
      }
    }
  }

  if (!payload) return null;

  return {
    brandContact: payload.brandContact,
    benefits: payload.benefits,
    programs: payload.programs,
    pricingEntries: payload.pricingEntries,
    testimonials: payload.testimonials,
    completeMasteryProgram: payload.completeMasteryProgram,
    courseModeLabels: payload.courseModeLabels,
    sessionTypeLabels: payload.sessionTypeLabels,
    allProgramIds: payload.allProgramIds,
    source: 'cache',
    fetchedAt: payload.cachedAt,
    isStale: Date.now() - payload.cachedAt > COURSES_CACHE_TTL_MS,
  };
}

function writeCoursesCatalogCache(data: StoredCoursesCache): void {
  memoryCoursesCache = data;
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(COURSES_CACHE_KEY, JSON.stringify(data));
    } catch {
      // Ignore quota exceeded / private mode storage errors
    }
  }
}

export function clearCoursesCatalogCache(): void {
  memoryCoursesCache = null;
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(COURSES_CACHE_KEY);
    } catch {
      // Ignore storage errors
    }
  }
}

function stripMeta<T extends { sortOrder?: number; id?: string }>(
  data: T,
  keepId = true
): T {
  const copy = { ...data };
  delete copy.sortOrder;
  if (!keepId) delete copy.id;
  return copy;
}

export async function fetchBrandContact(): Promise<BrandContact | null> {
  const path = `${COLLECTION_NAMES.siteConfig}/${SITE_CONFIG_DOCS.brandContact}`;
  try {
    const snap = await getDoc(
      doc(db, COLLECTION_NAMES.siteConfig, SITE_CONFIG_DOCS.brandContact)
    );
    if (!snap.exists()) return null;
    return snap.data() as BrandContact;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function fetchCourseBenefits(): Promise<CourseBenefit[]> {
  const path = COLLECTION_NAMES.courseBenefits;
  try {
    const q = query(collection(db, path), orderBy('sortOrder', 'asc'), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) =>
      stripMeta(d.data() as CourseBenefit & { sortOrder?: number })
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchCurriculumPrograms(): Promise<CurriculumProgram[]> {
  const path = COLLECTION_NAMES.curriculumPrograms;
  try {
    const q = query(collection(db, path), orderBy('sortOrder', 'asc'), limit(20));
    const snap = await getDocs(q);
    return snap.docs.map((d) =>
      stripMeta(d.data() as CurriculumProgram & { sortOrder?: number })
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchPricingEntries(): Promise<PricingEntry[]> {
  const path = COLLECTION_NAMES.pricingEntries;
  try {
    const q = query(collection(db, path), orderBy('sortOrder', 'asc'), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) =>
      stripMeta(
        d.data() as PricingEntry & { sortOrder?: number; id?: string },
        false
      )
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchTestimonials(): Promise<StudentTestimonial[]> {
  const path = COLLECTION_NAMES.testimonials;
  try {
    const q = query(collection(db, path), orderBy('sortOrder', 'asc'), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) =>
      stripMeta(d.data() as StudentTestimonial & { sortOrder?: number })
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchCoursesCatalog(options?: {
  forceRefresh?: boolean;
}): Promise<CoursesCatalogSnapshot> {
  const forceRefresh = options?.forceRefresh ?? false;

  if (!forceRefresh) {
    const cached = readCoursesCatalogCache();
    if (cached && !cached.isStale) {
      return cached;
    }
  }

  if (inFlightCoursesRequest && !forceRefresh) {
    return inFlightCoursesRequest;
  }

  const request = (async (): Promise<CoursesCatalogSnapshot> => {
    const [
      brandContact,
      benefits,
      programs,
      pricingEntries,
      testimonials,
      metadata,
    ] = await Promise.all([
      fetchBrandContact(),
      fetchCourseBenefits(),
      fetchCurriculumPrograms(),
      fetchPricingEntries(),
      fetchTestimonials(),
      fetchCatalogMetadata(),
    ]);

    const completeMasteryProgram = metadata
      ? (metadata.completeMasteryProgram as CompleteMasteryProgram)
      : null;
    const courseModeLabels = metadata?.courseModeLabels ?? null;
    const sessionTypeLabels = metadata?.sessionTypeLabels ?? null;
    const allProgramIds = metadata
      ? (metadata.allProgramIds as ProgramId[])
      : null;
    const now = Date.now();

    const base = {
      brandContact,
      benefits,
      programs,
      pricingEntries,
      testimonials,
      completeMasteryProgram,
      courseModeLabels,
      sessionTypeLabels,
      allProgramIds,
    };

    if (isCompleteCoursesSnapshot(base)) {
      writeCoursesCatalogCache({
        schemaVersion: COURSES_CACHE_SCHEMA_VERSION,
        cachedAt: now,
        brandContact: brandContact!,
        benefits,
        programs,
        pricingEntries,
        testimonials,
        completeMasteryProgram: completeMasteryProgram!,
        courseModeLabels: courseModeLabels!,
        sessionTypeLabels: sessionTypeLabels!,
        allProgramIds: allProgramIds!,
      });
    }

    return {
      ...base,
      source: 'firestore',
      fetchedAt: now,
      isStale: false,
    };
  })();

  inFlightCoursesRequest = request;
  try {
    return await request;
  } finally {
    if (inFlightCoursesRequest === request) {
      inFlightCoursesRequest = null;
    }
  }
}

export async function updateBrandContact(contact: BrandContact): Promise<void> {
  const path = `${COLLECTION_NAMES.siteConfig}/${SITE_CONFIG_DOCS.brandContact}`;
  try {
    await setDoc(
      doc(db, COLLECTION_NAMES.siteConfig, SITE_CONFIG_DOCS.brandContact),
      contact
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function upsertCourseBenefit(
  benefit: CourseBenefit,
  sortOrder: number
): Promise<void> {
  const path = `${COLLECTION_NAMES.courseBenefits}/${benefit.id}`;
  try {
    await setDoc(doc(db, COLLECTION_NAMES.courseBenefits, benefit.id), {
      ...benefit,
      sortOrder,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCourseBenefit(id: string): Promise<void> {
  const path = `${COLLECTION_NAMES.courseBenefits}/${id}`;
  try {
    await deleteDoc(doc(db, COLLECTION_NAMES.courseBenefits, id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function upsertCurriculumProgram(
  program: CurriculumProgram,
  sortOrder: number
): Promise<void> {
  const path = `${COLLECTION_NAMES.curriculumPrograms}/${program.id}`;
  try {
    await setDoc(doc(db, COLLECTION_NAMES.curriculumPrograms, program.id), {
      ...program,
      sortOrder,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCurriculumProgram(id: string): Promise<void> {
  const path = `${COLLECTION_NAMES.curriculumPrograms}/${id}`;
  try {
    await deleteDoc(doc(db, COLLECTION_NAMES.curriculumPrograms, id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function upsertPricingEntry(
  entry: PricingEntry,
  sortOrder: number
): Promise<void> {
  const id = `${entry.programId}_${entry.mode}_${entry.session}`;
  const path = `${COLLECTION_NAMES.pricingEntries}/${id}`;
  try {
    await setDoc(doc(db, COLLECTION_NAMES.pricingEntries, id), {
      id,
      ...entry,
      sortOrder,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deletePricingEntry(id: string): Promise<void> {
  const path = `${COLLECTION_NAMES.pricingEntries}/${id}`;
  try {
    await deleteDoc(doc(db, COLLECTION_NAMES.pricingEntries, id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function upsertTestimonial(
  testimonial: StudentTestimonial,
  sortOrder: number
): Promise<void> {
  const path = `${COLLECTION_NAMES.testimonials}/${testimonial.id}`;
  try {
    await setDoc(doc(db, COLLECTION_NAMES.testimonials, testimonial.id), {
      ...testimonial,
      sortOrder,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteTestimonial(id: string): Promise<void> {
  const path = `${COLLECTION_NAMES.testimonials}/${id}`;
  try {
    await deleteDoc(doc(db, COLLECTION_NAMES.testimonials, id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function findPricingEntry(
  entries: readonly PricingEntry[],
  programId: ProgramId,
  mode: CourseMode,
  session: SessionType
): PricingEntry | undefined {
  return entries.find(
    (entry) =>
      entry.programId === programId &&
      entry.mode === mode &&
      entry.session === session
  );
}
