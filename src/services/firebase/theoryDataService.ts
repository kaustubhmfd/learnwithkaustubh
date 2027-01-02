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
  ChordFamily,
  ChordTemplate,
  ScaleFamily,
  ScaleTemplate,
} from '../../types/theory';
import { COLLECTION_NAMES, SITE_CONFIG_DOCS, db } from './config';
import { OperationType, handleFirestoreError } from './errors';

export type RawScaleTemplate = Omit<ScaleTemplate, 'stepPattern'>;

export interface CatalogMetadataPayload {
  chordFamilies: ChordFamily[];
  scaleFamilies: ScaleFamily[];
  completeMasteryProgram: {
    id: string;
    title: string;
    subtitle: string;
    description: string;
    stages: { label: string; stage: string }[];
  };
  courseModeLabels: Record<'regular' | 'crash', { title: string; subtitle: string }>;
  sessionTypeLabels: Record<'group' | 'private', { title: string; subtitle: string }>;
  allProgramIds: string[];
}

export interface TheoryCatalogSnapshot {
  chordFamilies: ChordFamily[] | null;
  chordTemplates: ChordTemplate[];
  scaleFamilies: ScaleFamily[] | null;
  scaleTemplates: RawScaleTemplate[];
}

export interface ChordCatalogSnapshot {
  chordFamilies: ChordFamily[];
  chordTemplates: ChordTemplate[];
  source: 'firestore' | 'cache';
  fetchedAt: number;
  isStale: boolean;
}

export interface ScaleCatalogSnapshot {
  scaleFamilies: ScaleFamily[];
  scaleTemplates: RawScaleTemplate[];
  source: 'firestore' | 'cache';
  fetchedAt: number;
  isStale: boolean;
}

interface StoredChordCache {
  schemaVersion: number;
  cachedAt: number;
  chordFamilies: ChordFamily[];
  chordTemplates: ChordTemplate[];
}

interface StoredScaleCache {
  schemaVersion: number;
  cachedAt: number;
  scaleFamilies: ScaleFamily[];
  scaleTemplates: RawScaleTemplate[];
}

const CHORD_CACHE_KEY = 'lwk_firestore_chord_catalog_v3';
const CHORD_CACHE_SCHEMA_VERSION = 3;
const CHORD_CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours

const SCALE_CACHE_KEY = 'lwk_firestore_scale_catalog_v2';
const SCALE_CACHE_SCHEMA_VERSION = 2;
const SCALE_CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours

let memoryChordCache: StoredChordCache | null = null;
let inFlightChordRequest: Promise<ChordCatalogSnapshot> | null = null;

let memoryScaleCache: StoredScaleCache | null = null;
let inFlightScaleRequest: Promise<ScaleCatalogSnapshot> | null = null;

let memoryMetadataCache: { data: CatalogMetadataPayload | null; fetchedAt: number } | null = null;
let inFlightMetadataRequest: Promise<CatalogMetadataPayload | null> | null = null;

function isValidChordTemplate(value: unknown): value is ChordTemplate {
  if (!value || typeof value !== 'object') return false;
  const tpl = value as Record<string, unknown>;
  return (
    typeof tpl.id === 'string' &&
    typeof tpl.name === 'string' &&
    typeof tpl.symbol === 'string' &&
    typeof tpl.family === 'string' &&
    Array.isArray(tpl.intervals) &&
    tpl.intervals.length > 0 &&
    Array.isArray(tpl.formula) &&
    tpl.formula.length === tpl.intervals.length &&
    typeof tpl.description === 'string'
  );
}

function deriveChordFamilies(templates: ChordTemplate[]): ChordFamily[] {
  const seen = new Set<ChordFamily>();
  for (const tpl of templates) {
    seen.add(tpl.family);
    if (tpl.secondaryFamilies) {
      for (const sf of tpl.secondaryFamilies) seen.add(sf);
    }
  }
  return Array.from(seen);
}

export function readChordCatalogCache(): ChordCatalogSnapshot | null {
  let payload: StoredChordCache | null = memoryChordCache;

  if (!payload && typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(CHORD_CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<StoredChordCache>;
        if (
          parsed.schemaVersion === CHORD_CACHE_SCHEMA_VERSION &&
          typeof parsed.cachedAt === 'number' &&
          Array.isArray(parsed.chordTemplates) &&
          parsed.chordTemplates.length > 0 &&
          parsed.chordTemplates.every(isValidChordTemplate) &&
          Array.isArray(parsed.chordFamilies) &&
          parsed.chordFamilies.length > 0
        ) {
          payload = {
            schemaVersion: parsed.schemaVersion,
            cachedAt: parsed.cachedAt,
            chordFamilies: parsed.chordFamilies,
            chordTemplates: parsed.chordTemplates,
          };
          memoryChordCache = payload;
        } else {
          window.localStorage.removeItem(CHORD_CACHE_KEY);
        }
      }
    } catch {
      try {
        window.localStorage.removeItem(CHORD_CACHE_KEY);
      } catch {
        // Ignore storage errors in restricted browsing modes
      }
    }
  }

  if (!payload) return null;

  return {
    chordFamilies: payload.chordFamilies,
    chordTemplates: payload.chordTemplates,
    source: 'cache',
    fetchedAt: payload.cachedAt,
    isStale: Date.now() - payload.cachedAt > CHORD_CACHE_TTL_MS,
  };
}

export function writeChordCatalogCache(
  chordFamilies: ChordFamily[],
  chordTemplates: ChordTemplate[]
): number {
  const now = Date.now();
  // Never cache an empty snapshot so future visits re-query Firestore immediately
  if (chordTemplates.length === 0) return now;

  const payload: StoredChordCache = {
    schemaVersion: CHORD_CACHE_SCHEMA_VERSION,
    cachedAt: now,
    chordFamilies: chordFamilies.length > 0 ? chordFamilies : deriveChordFamilies(chordTemplates),
    chordTemplates,
  };

  memoryChordCache = payload;

  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(CHORD_CACHE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore quota exceeded / private mode storage errors
    }
  }

  return now;
}

export function clearChordCatalogCache(): void {
  memoryChordCache = null;
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(CHORD_CACHE_KEY);
    } catch {
      // Ignore storage errors
    }
  }
}

function stripSortOrder<T extends { sortOrder?: number }>(
  data: T
): Omit<T, 'sortOrder'> {
  const { sortOrder: _sortOrder, ...rest } = data;
  return rest;
}

export async function fetchChordTemplates(): Promise<ChordTemplate[]> {
  const path = COLLECTION_NAMES.chordTemplates;
  try {
    const q = query(collection(db, path), orderBy('sortOrder', 'asc'), limit(250));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => stripSortOrder(d.data() as ChordTemplate & { sortOrder?: number }))
      .filter(isValidChordTemplate);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

function isValidScaleTemplate(value: unknown): value is RawScaleTemplate {
  if (!value || typeof value !== 'object') return false;
  const tpl = value as Record<string, unknown>;
  return (
    typeof tpl.id === 'string' &&
    typeof tpl.name === 'string' &&
    typeof tpl.family === 'string' &&
    Array.isArray(tpl.intervals) &&
    tpl.intervals.length > 0 &&
    Array.isArray(tpl.formula) &&
    tpl.formula.length === tpl.intervals.length &&
    typeof tpl.description === 'string'
  );
}

function deriveScaleFamilies(templates: RawScaleTemplate[]): ScaleFamily[] {
  const seen = new Set<ScaleFamily>();
  for (const tpl of templates) {
    seen.add(tpl.family);
  }
  return Array.from(seen);
}

export function readScaleCatalogCache(): ScaleCatalogSnapshot | null {
  let payload: StoredScaleCache | null = memoryScaleCache;

  if (!payload && typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(SCALE_CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<StoredScaleCache>;
        if (
          parsed.schemaVersion === SCALE_CACHE_SCHEMA_VERSION &&
          typeof parsed.cachedAt === 'number' &&
          Array.isArray(parsed.scaleTemplates) &&
          parsed.scaleTemplates.length > 0 &&
          parsed.scaleTemplates.every(isValidScaleTemplate) &&
          Array.isArray(parsed.scaleFamilies) &&
          parsed.scaleFamilies.length > 0
        ) {
          payload = {
            schemaVersion: parsed.schemaVersion,
            cachedAt: parsed.cachedAt,
            scaleFamilies: parsed.scaleFamilies,
            scaleTemplates: parsed.scaleTemplates,
          };
          memoryScaleCache = payload;
        } else {
          window.localStorage.removeItem(SCALE_CACHE_KEY);
        }
      }
    } catch {
      try {
        window.localStorage.removeItem(SCALE_CACHE_KEY);
      } catch {
        // Ignore storage errors in restricted browsing modes
      }
    }
  }

  if (!payload) return null;

  return {
    scaleFamilies: payload.scaleFamilies,
    scaleTemplates: payload.scaleTemplates,
    source: 'cache',
    fetchedAt: payload.cachedAt,
    isStale: Date.now() - payload.cachedAt > SCALE_CACHE_TTL_MS,
  };
}

export function writeScaleCatalogCache(
  scaleFamilies: ScaleFamily[],
  scaleTemplates: RawScaleTemplate[]
): number {
  const now = Date.now();
  // Never cache an empty snapshot so future visits re-query Firestore immediately
  if (scaleTemplates.length === 0) return now;

  const payload: StoredScaleCache = {
    schemaVersion: SCALE_CACHE_SCHEMA_VERSION,
    cachedAt: now,
    scaleFamilies: scaleFamilies.length > 0 ? scaleFamilies : deriveScaleFamilies(scaleTemplates),
    scaleTemplates,
  };

  memoryScaleCache = payload;

  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(SCALE_CACHE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore quota exceeded / private mode storage errors
    }
  }

  return now;
}

export function clearScaleCatalogCache(): void {
  memoryScaleCache = null;
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(SCALE_CACHE_KEY);
    } catch {
      // Ignore storage errors
    }
  }
}

export async function fetchScaleTemplates(): Promise<RawScaleTemplate[]> {
  const path = COLLECTION_NAMES.scaleTemplates;
  try {
    const q = query(collection(db, path), orderBy('sortOrder', 'asc'), limit(200));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => stripSortOrder(d.data() as RawScaleTemplate & { sortOrder?: number }))
      .filter(isValidScaleTemplate);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchCatalogMetadata(): Promise<CatalogMetadataPayload | null> {
  if (
    memoryMetadataCache &&
    Date.now() - memoryMetadataCache.fetchedAt < CHORD_CACHE_TTL_MS
  ) {
    return memoryMetadataCache.data;
  }
  if (inFlightMetadataRequest) {
    return inFlightMetadataRequest;
  }

  const path = `${COLLECTION_NAMES.siteConfig}/${SITE_CONFIG_DOCS.catalogMetadata}`;
  const req = (async () => {
    try {
      const snap = await getDoc(
        doc(db, COLLECTION_NAMES.siteConfig, SITE_CONFIG_DOCS.catalogMetadata)
      );
      const data = snap.exists() ? (snap.data() as CatalogMetadataPayload) : null;
      memoryMetadataCache = { data, fetchedAt: Date.now() };
      return data;
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, path);
    } finally {
      inFlightMetadataRequest = null;
    }
  })();

  inFlightMetadataRequest = req;
  return req;
}

export async function fetchChordCatalog(options?: {
  forceRefresh?: boolean;
}): Promise<ChordCatalogSnapshot> {
  const forceRefresh = options?.forceRefresh ?? false;

  if (!forceRefresh) {
    const cached = readChordCatalogCache();
    if (cached && !cached.isStale) {
      return cached;
    }
  }

  if (inFlightChordRequest && !forceRefresh) {
    return inFlightChordRequest;
  }

  const request = (async (): Promise<ChordCatalogSnapshot> => {
    const [metadata, chordTemplates] = await Promise.all([
      fetchCatalogMetadata().catch(() => null),
      fetchChordTemplates(),
    ]);

    const chordFamilies =
      metadata?.chordFamilies && metadata.chordFamilies.length > 0
        ? metadata.chordFamilies
        : deriveChordFamilies(chordTemplates);

    const fetchedAt =
      chordTemplates.length > 0
        ? writeChordCatalogCache(chordFamilies, chordTemplates)
        : Date.now();

    return {
      chordFamilies,
      chordTemplates,
      source: 'firestore',
      fetchedAt,
      isStale: false,
    };
  })();

  inFlightChordRequest = request;
  try {
    return await request;
  } finally {
    if (inFlightChordRequest === request) {
      inFlightChordRequest = null;
    }
  }
}

export async function fetchScaleCatalog(options?: {
  forceRefresh?: boolean;
}): Promise<ScaleCatalogSnapshot> {
  const forceRefresh = options?.forceRefresh ?? false;

  if (!forceRefresh) {
    const cached = readScaleCatalogCache();
    if (cached && !cached.isStale) {
      return cached;
    }
  }

  if (inFlightScaleRequest && !forceRefresh) {
    return inFlightScaleRequest;
  }

  const request = (async (): Promise<ScaleCatalogSnapshot> => {
    const [metadata, scaleTemplates] = await Promise.all([
      fetchCatalogMetadata().catch(() => null),
      fetchScaleTemplates(),
    ]);

    const scaleFamilies =
      metadata?.scaleFamilies && metadata.scaleFamilies.length > 0
        ? metadata.scaleFamilies
        : deriveScaleFamilies(scaleTemplates);

    const fetchedAt =
      scaleTemplates.length > 0
        ? writeScaleCatalogCache(scaleFamilies, scaleTemplates)
        : Date.now();

    return {
      scaleFamilies,
      scaleTemplates,
      source: 'firestore',
      fetchedAt,
      isStale: false,
    };
  })();

  inFlightScaleRequest = request;
  try {
    return await request;
  } finally {
    if (inFlightScaleRequest === request) {
      inFlightScaleRequest = null;
    }
  }
}

export async function fetchTheoryCatalog(): Promise<TheoryCatalogSnapshot> {
  const [metadata, chordTemplates, scaleTemplates] = await Promise.all([
    fetchCatalogMetadata(),
    fetchChordTemplates(),
    fetchScaleTemplates(),
  ]);

  if (chordTemplates.length > 0) {
    const families =
      metadata?.chordFamilies && metadata.chordFamilies.length > 0
        ? metadata.chordFamilies
        : deriveChordFamilies(chordTemplates);
    writeChordCatalogCache(families, chordTemplates);
  }

  if (scaleTemplates.length > 0) {
    const families =
      metadata?.scaleFamilies && metadata.scaleFamilies.length > 0
        ? metadata.scaleFamilies
        : deriveScaleFamilies(scaleTemplates);
    writeScaleCatalogCache(families, scaleTemplates);
  }

  return {
    chordFamilies: metadata?.chordFamilies ?? null,
    chordTemplates,
    scaleFamilies: metadata?.scaleFamilies ?? null,
    scaleTemplates,
  };
}

export async function upsertChordTemplate(
  template: ChordTemplate,
  sortOrder: number
): Promise<void> {
  const path = `${COLLECTION_NAMES.chordTemplates}/${template.id}`;
  try {
    await setDoc(doc(db, COLLECTION_NAMES.chordTemplates, template.id), {
      ...template,
      sortOrder,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteChordTemplate(id: string): Promise<void> {
  const path = `${COLLECTION_NAMES.chordTemplates}/${id}`;
  try {
    await deleteDoc(doc(db, COLLECTION_NAMES.chordTemplates, id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function upsertScaleTemplate(
  template: RawScaleTemplate,
  sortOrder: number
): Promise<void> {
  const path = `${COLLECTION_NAMES.scaleTemplates}/${template.id}`;
  try {
    await setDoc(doc(db, COLLECTION_NAMES.scaleTemplates, template.id), {
      ...template,
      sortOrder,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteScaleTemplate(id: string): Promise<void> {
  const path = `${COLLECTION_NAMES.scaleTemplates}/${id}`;
  try {
    await deleteDoc(doc(db, COLLECTION_NAMES.scaleTemplates, id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function updateCatalogMetadata(
  metadata: CatalogMetadataPayload
): Promise<void> {
  const path = `${COLLECTION_NAMES.siteConfig}/${SITE_CONFIG_DOCS.catalogMetadata}`;
  try {
    await setDoc(
      doc(db, COLLECTION_NAMES.siteConfig, SITE_CONFIG_DOCS.catalogMetadata),
      metadata
    );
    memoryMetadataCache = { data: metadata, fetchedAt: Date.now() };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
