import type { InstrumentId } from './instrumentEngine';
import rawCatalog from './samplesCatalog.json';

export type SampleKind = 'isolated' | 'loop' | 'multi' | 'oneshot' | 'fx';
export type CatalogCategory = 'Indian' | 'Western' | 'Percussion' | 'FX';

/** Compact tuple shape inside samplesCatalog.json: [path, instrument, category, kind, sizeBytes, quizEligible] */
type RawCatalogEntry = readonly [
  path: string,
  instrument: string,
  category: CatalogCategory,
  kind: SampleKind,
  sizeBytes: number,
  quizEligible: number,
];

export interface CatalogSampleEntry {
  path: string;
  url: string;
  /** Top-level repository folder name */
  folder: string;
  /** Full folder path inside the repository */
  subfolder: string;
  instrument: string;
  category: CatalogCategory;
  kind: SampleKind;
  sizeBytes: number;
  ext: string;
  quizEligible: boolean;
}

export interface CatalogInventory {
  totalFilesDiscovered: number;
  supportedAudioFiles: number;
  importedAudioFiles: number;
  nonAudioFilesSkipped: number;
  nonAudioFiles: readonly { path: string; ext: string; sizeBytes: number }[];
  formats: Readonly<Record<string, number>>;
  kinds: Readonly<Record<string, number>>;
}

export interface CatalogFolderSummary {
  total: number;
  audio: number;
  quiz: number;
}

/** Supported browser-decodable audio extensions for cataloguing and playback. */
export const SUPPORTED_AUDIO_EXTENSIONS = ['wav', 'mp3', 'ogg', 'm4a', 'flac', 'aif', 'aiff'] as const;

export const GITHUB_SAMPLES_REPO: string = rawCatalog.repo;
export const GITHUB_SAMPLES_BRANCH: string = rawCatalog.branch;
export const GITHUB_SAMPLES_RAW_BASE: string = rawCatalog.rawBase;
export const CATALOG_INVENTORY: CatalogInventory = rawCatalog.inventory as CatalogInventory;
export const CATALOG_FOLDERS: Readonly<Record<string, CatalogFolderSummary>> =
  rawCatalog.folders as Readonly<Record<string, CatalogFolderSummary>>;

/** Builds a properly encoded raw GitHub URL (encodes spaces, `#`, apostrophes, parentheses, etc. per segment). */
export function buildRawSampleUrl(repoRelativePath: string): string {
  const encodedPath = repoRelativePath
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');
  return `${GITHUB_SAMPLES_RAW_BASE}/${encodedPath}`;
}

/** Complete central audio catalogue containing every supported audio file in kaustubhmfd/samples (2,008 WAVs). */
export const AUDIO_CATALOG: readonly CatalogSampleEntry[] = (
  rawCatalog.entries as unknown as readonly RawCatalogEntry[]
).map(([path, instrument, category, kind, sizeBytes, quizFlag]) => {
  const parts = path.split('/');
  const filename = parts[parts.length - 1] ?? path;
  const dotIdx = filename.lastIndexOf('.');
  const ext = dotIdx >= 0 ? filename.slice(dotIdx + 1).toLowerCase() : '';
  return {
    path,
    url: buildRawSampleUrl(path),
    folder: parts[0] ?? '<root>',
    subfolder: parts.length > 1 ? parts.slice(0, -1).join('/') : '<root>',
    instrument,
    category,
    kind,
    sizeBytes,
    ext,
    quizEligible: quizFlag === 1,
  };
});

/** Quiz-eligible instrument IDs (all 19 recognizable instruments across Indian, Western & Percussion). */
const QUIZ_INSTRUMENT_IDS: readonly InstrumentId[] = [
  'sitar',
  'santoor',
  'tabla',
  'ghatam',
  'mridangam',
  'harmonium',
  'flute',
  'sarangi',
  'piano',
  'guitar',
  'bass',
  'violin',
  'strings',
  'saxophone',
  'brass',
  'kick',
  'snare',
  'cymbals',
  'clap',
];

const defaultMap = {} as Record<InstrumentId, string[]>;
const isolatedMap = {} as Record<InstrumentId, string[]>;

for (const id of QUIZ_INSTRUMENT_IDS) {
  defaultMap[id] = [];
  isolatedMap[id] = [];
}

for (const entry of AUDIO_CATALOG) {
  if (!entry.quizEligible) continue;
  const id = entry.instrument as InstrumentId;
  if (defaultMap[id]) {
    defaultMap[id].push(entry.url);
    if (entry.kind === 'isolated') {
      isolatedMap[id].push(entry.url);
    }
  }
}

/** Central instrument -> quiz-eligible raw GitHub WAV URLs (every URL verified strictly under its own instrument). */
export const DEFAULT_INSTRUMENT_SAMPLES: Readonly<Record<InstrumentId, readonly string[]>> =
  defaultMap;

/** Isolated-recording subset per instrument (preferred when available so players hear pure solo tones first). */
export const ISOLATED_INSTRUMENT_SAMPLES: Readonly<Record<InstrumentId, readonly string[]>> =
  isolatedMap;

/** Returns every catalogued audio entry (isolated, loop, multi, oneshot, fx) mapped to an instrument key. */
export function getCatalogEntriesForInstrument(instrumentKey: string): CatalogSampleEntry[] {
  return AUDIO_CATALOG.filter((entry) => entry.instrument === instrumentKey);
}

/** Returns every catalogued audio entry under a specific top-level repository folder. */
export function getCatalogEntriesByFolder(folderName: string): CatalogSampleEntry[] {
  return AUDIO_CATALOG.filter((entry) => entry.folder === folderName);
}
