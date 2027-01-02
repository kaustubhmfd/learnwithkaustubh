/**
 * Mirrors the exact validation blueprints in `firestore.rules` so the CLI seed
 * and verification scripts catch any schema violation locally before touching
 * Firestore.
 */

export interface BackupFile {
  meta: {
    schemaVersion: string;
    source: string;
    exportedAt: string;
    collectionCounts: Record<string, number>;
  };
  collections: Record<string, Record<string, Record<string, unknown>>>;
}

const ID_REGEX = /^[a-zA-Z0-9_-]+$/;
const BENEFIT_ICONS = new Set(['video', 'message', 'clipboard', 'file', 'infinity', 'sparkles']);
const CURRICULUM_IDS = new Set(['beginner', 'intermediate', 'advanced']);
const ACCENTS = new Set(['violet', 'sky', 'teal']);
const PROGRAM_IDS = new Set(['beginner', 'intermediate', 'advanced', 'mastery']);
const COURSE_MODES = new Set(['regular', 'crash']);
const SESSION_TYPES = new Set(['group', 'private']);

function isRecord(val: unknown): val is Record<string, unknown> {
  return val !== null && typeof val === 'object' && !Array.isArray(val);
}

function hasExactKeys(
  data: Record<string, unknown>,
  required: readonly string[],
  allowed: readonly string[],
  path: string,
  errors: string[]
): void {
  const keys = Object.keys(data);
  for (const req of required) {
    if (!(req in data)) {
      errors.push(`${path}: missing required field "${req}"`);
    }
  }
  const allowedSet = new Set(allowed);
  for (const k of keys) {
    if (!allowedSet.has(k)) {
      errors.push(`${path}: unexpected field "${k}" (blocked by firestore.rules hasOnly)`);
    }
    if (data[k] === undefined) {
      errors.push(`${path}.${k}: undefined is not valid in Firestore`);
    }
  }
}

function checkId(val: unknown, label: string, errors: string[]): void {
  if (typeof val !== 'string' || val.length < 1 || val.length > 128 || !ID_REGEX.test(val)) {
    errors.push(`${label}: invalid ID (must match ^[a-zA-Z0-9_-]+$, length 1..128)`);
  }
}

function checkString(
  val: unknown,
  minLen: number,
  maxLen: number,
  label: string,
  errors: string[]
): void {
  if (typeof val !== 'string' || val.length < minLen || val.length > maxLen) {
    errors.push(`${label}: must be string with length ${minLen}..${maxLen}`);
  }
}

function checkNumber(
  val: unknown,
  minVal: number,
  maxVal: number,
  label: string,
  errors: string[]
): void {
  if (typeof val !== 'number' || Number.isNaN(val) || val < minVal || val > maxVal) {
    errors.push(`${label}: must be finite number in ${minVal}..${maxVal}`);
  }
}

function checkStringList(
  val: unknown,
  minLen: number,
  maxLen: number,
  label: string,
  errors: string[]
): void {
  if (!Array.isArray(val) || val.length < minLen || val.length > maxLen) {
    errors.push(`${label}: must be array of strings with length ${minLen}..${maxLen}`);
    return;
  }
  if (!val.every((item) => typeof item === 'string')) {
    errors.push(`${label}: all elements must be strings`);
  }
}

function checkNumberList(
  val: unknown,
  minLen: number,
  maxLen: number,
  label: string,
  errors: string[]
): void {
  if (!Array.isArray(val) || val.length < minLen || val.length > maxLen) {
    errors.push(`${label}: must be array of numbers with length ${minLen}..${maxLen}`);
    return;
  }
  if (!val.every((item) => typeof item === 'number' && !Number.isNaN(item))) {
    errors.push(`${label}: all elements must be numbers`);
  }
}

function checkModeLabelMap(val: unknown, label: string, errors: string[]): void {
  if (!isRecord(val)) {
    errors.push(`${label}: must be an object`);
    return;
  }
  hasExactKeys(val, ['title', 'subtitle'], ['title', 'subtitle'], label, errors);
  checkString(val.title, 1, 100, `${label}.title`, errors);
  checkString(val.subtitle, 1, 200, `${label}.subtitle`, errors);
}

export const EXPECTED_COLLECTIONS = [
  'site_config',
  'chord_templates',
  'scale_templates',
  'course_benefits',
  'curriculum_programs',
  'pricing_entries',
  'testimonials',
] as const;

export function validateDocumentAgainstRules(
  colName: string,
  docId: string,
  data: Record<string, unknown>
): string[] {
  const errors: string[] = [];
  const docPath = `${colName}/${docId}`;

  checkId(docId, docPath, errors);

  switch (colName) {
    case 'site_config': {
      if (docId === 'brand_contact') {
        const keys = [
          'brandName',
          'tagline',
          'whatsappNumber',
          'whatsappBaseUrl',
          'instagramHandle',
          'instagramUrl',
          'email',
          'emailUrl',
          'brochurePdfUrl',
          'curriculumPdfUrl',
        ];
        hasExactKeys(data, keys, keys, docPath, errors);
        checkString(data.brandName, 1, 120, `${docPath}.brandName`, errors);
        checkString(data.tagline, 1, 200, `${docPath}.tagline`, errors);
        checkString(data.whatsappNumber, 1, 40, `${docPath}.whatsappNumber`, errors);
        checkString(data.whatsappBaseUrl, 1, 200, `${docPath}.whatsappBaseUrl`, errors);
        checkString(data.instagramHandle, 1, 80, `${docPath}.instagramHandle`, errors);
        checkString(data.instagramUrl, 1, 200, `${docPath}.instagramUrl`, errors);
        checkString(data.email, 1, 120, `${docPath}.email`, errors);
        checkString(data.emailUrl, 1, 160, `${docPath}.emailUrl`, errors);
        checkString(data.brochurePdfUrl, 1, 255, `${docPath}.brochurePdfUrl`, errors);
        checkString(data.curriculumPdfUrl, 1, 255, `${docPath}.curriculumPdfUrl`, errors);
      } else if (docId === 'catalog_metadata') {
        const keys = [
          'chordFamilies',
          'scaleFamilies',
          'completeMasteryProgram',
          'courseModeLabels',
          'sessionTypeLabels',
          'allProgramIds',
        ];
        hasExactKeys(data, keys, keys, docPath, errors);
        checkStringList(data.chordFamilies, 1, 30, `${docPath}.chordFamilies`, errors);
        checkStringList(data.scaleFamilies, 1, 20, `${docPath}.scaleFamilies`, errors);
        checkStringList(data.allProgramIds, 1, 10, `${docPath}.allProgramIds`, errors);

        if (!isRecord(data.completeMasteryProgram)) {
          errors.push(`${docPath}.completeMasteryProgram: must be an object`);
        } else {
          const cmp = data.completeMasteryProgram;
          const cmpKeys = ['id', 'title', 'subtitle', 'description', 'stages'];
          hasExactKeys(cmp, cmpKeys, cmpKeys, `${docPath}.completeMasteryProgram`, errors);
          checkString(cmp.id, 1, 40, `${docPath}.completeMasteryProgram.id`, errors);
          checkString(cmp.title, 1, 120, `${docPath}.completeMasteryProgram.title`, errors);
          checkString(cmp.subtitle, 1, 200, `${docPath}.completeMasteryProgram.subtitle`, errors);
          checkString(
            cmp.description,
            1,
            500,
            `${docPath}.completeMasteryProgram.description`,
            errors
          );
          if (
            !Array.isArray(cmp.stages) ||
            cmp.stages.length < 1 ||
            cmp.stages.length > 10 ||
            !isRecord(cmp.stages[0])
          ) {
            errors.push(`${docPath}.completeMasteryProgram.stages: must be list of 1..10 maps`);
          }
        }

        if (!isRecord(data.courseModeLabels)) {
          errors.push(`${docPath}.courseModeLabels: must be an object`);
        } else {
          hasExactKeys(
            data.courseModeLabels,
            ['regular', 'crash'],
            ['regular', 'crash'],
            `${docPath}.courseModeLabels`,
            errors
          );
          checkModeLabelMap(
            data.courseModeLabels.regular,
            `${docPath}.courseModeLabels.regular`,
            errors
          );
          checkModeLabelMap(
            data.courseModeLabels.crash,
            `${docPath}.courseModeLabels.crash`,
            errors
          );
        }

        if (!isRecord(data.sessionTypeLabels)) {
          errors.push(`${docPath}.sessionTypeLabels: must be an object`);
        } else {
          hasExactKeys(
            data.sessionTypeLabels,
            ['group', 'private'],
            ['group', 'private'],
            `${docPath}.sessionTypeLabels`,
            errors
          );
          checkModeLabelMap(
            data.sessionTypeLabels.group,
            `${docPath}.sessionTypeLabels.group`,
            errors
          );
          checkModeLabelMap(
            data.sessionTypeLabels.private,
            `${docPath}.sessionTypeLabels.private`,
            errors
          );
        }
      } else {
        errors.push(`${docPath}: disallowed site_config doc ID`);
      }
      break;
    }

    case 'chord_templates': {
      const required = [
        'id',
        'name',
        'symbol',
        'family',
        'intervals',
        'formula',
        'description',
        'sortOrder',
      ];
      const allowed = [
        ...required,
        'secondaryFamilies',
        'aliases',
        'slashBassOffset',
        'slashBassDegree',
      ];
      hasExactKeys(data, required, allowed, docPath, errors);
      checkId(data.id, `${docPath}.id`, errors);
      if (data.id !== docId) errors.push(`${docPath}.id: must match document ID`);
      checkString(data.name, 1, 100, `${docPath}.name`, errors);
      checkString(data.symbol, 0, 40, `${docPath}.symbol`, errors);
      checkString(data.family, 1, 40, `${docPath}.family`, errors);
      checkNumberList(data.intervals, 1, 12, `${docPath}.intervals`, errors);
      checkStringList(data.formula, 1, 12, `${docPath}.formula`, errors);
      checkString(data.description, 1, 400, `${docPath}.description`, errors);
      checkNumber(data.sortOrder, 0, 10000, `${docPath}.sortOrder`, errors);
      if ('secondaryFamilies' in data) {
        checkStringList(data.secondaryFamilies, 0, 10, `${docPath}.secondaryFamilies`, errors);
      }
      if ('aliases' in data) {
        checkStringList(data.aliases, 0, 10, `${docPath}.aliases`, errors);
      }
      if ('slashBassOffset' in data) {
        checkNumber(data.slashBassOffset, 0, 24, `${docPath}.slashBassOffset`, errors);
      }
      if ('slashBassDegree' in data) {
        checkString(data.slashBassDegree, 1, 10, `${docPath}.slashBassDegree`, errors);
      }
      break;
    }

    case 'scale_templates': {
      const required = ['id', 'name', 'family', 'intervals', 'formula', 'description', 'sortOrder'];
      const allowed = [...required, 'aliases', 'parentModeId', 'modeDegree', 'mood'];
      hasExactKeys(data, required, allowed, docPath, errors);
      checkId(data.id, `${docPath}.id`, errors);
      if (data.id !== docId) errors.push(`${docPath}.id: must match document ID`);
      checkString(data.name, 1, 100, `${docPath}.name`, errors);
      checkString(data.family, 1, 40, `${docPath}.family`, errors);
      checkNumberList(data.intervals, 1, 12, `${docPath}.intervals`, errors);
      checkStringList(data.formula, 1, 12, `${docPath}.formula`, errors);
      checkString(data.description, 1, 400, `${docPath}.description`, errors);
      checkNumber(data.sortOrder, 0, 10000, `${docPath}.sortOrder`, errors);
      if ('aliases' in data) {
        checkStringList(data.aliases, 0, 10, `${docPath}.aliases`, errors);
      }
      if ('parentModeId' in data) {
        checkId(data.parentModeId, `${docPath}.parentModeId`, errors);
      }
      if ('modeDegree' in data) {
        checkNumber(data.modeDegree, 1, 12, `${docPath}.modeDegree`, errors);
      }
      if ('mood' in data) {
        checkString(data.mood, 1, 120, `${docPath}.mood`, errors);
      }
      break;
    }

    case 'course_benefits': {
      const keys = ['id', 'title', 'description', 'icon', 'sortOrder'];
      hasExactKeys(data, keys, keys, docPath, errors);
      checkId(data.id, `${docPath}.id`, errors);
      if (data.id !== docId) errors.push(`${docPath}.id: must match document ID`);
      checkString(data.title, 1, 100, `${docPath}.title`, errors);
      checkString(data.description, 1, 300, `${docPath}.description`, errors);
      if (typeof data.icon !== 'string' || !BENEFIT_ICONS.has(data.icon)) {
        errors.push(`${docPath}.icon: invalid icon enum value`);
      }
      checkNumber(data.sortOrder, 0, 100, `${docPath}.sortOrder`, errors);
      break;
    }

    case 'curriculum_programs': {
      const keys = [
        'id',
        'number',
        'title',
        'stage',
        'levelNote',
        'accent',
        'curriculum',
        'sortOrder',
      ];
      hasExactKeys(data, keys, keys, docPath, errors);
      if (typeof data.id !== 'string' || !CURRICULUM_IDS.has(data.id)) {
        errors.push(`${docPath}.id: invalid curriculum program enum value`);
      }
      if (data.id !== docId) errors.push(`${docPath}.id: must match document ID`);
      checkString(data.number, 1, 10, `${docPath}.number`, errors);
      checkString(data.title, 1, 120, `${docPath}.title`, errors);
      checkString(data.stage, 1, 80, `${docPath}.stage`, errors);
      checkString(data.levelNote, 1, 300, `${docPath}.levelNote`, errors);
      if (typeof data.accent !== 'string' || !ACCENTS.has(data.accent)) {
        errors.push(`${docPath}.accent: invalid accent enum value`);
      }
      checkStringList(data.curriculum, 1, 20, `${docPath}.curriculum`, errors);
      checkNumber(data.sortOrder, 0, 100, `${docPath}.sortOrder`, errors);
      break;
    }

    case 'pricing_entries': {
      const keys = [
        'id',
        'programId',
        'programTitle',
        'mode',
        'session',
        'duration',
        'price',
        'priceFormatted',
        'sortOrder',
      ];
      hasExactKeys(data, keys, keys, docPath, errors);
      checkId(data.id, `${docPath}.id`, errors);
      if (data.id !== docId) errors.push(`${docPath}.id: must match document ID`);
      if (typeof data.programId !== 'string' || !PROGRAM_IDS.has(data.programId)) {
        errors.push(`${docPath}.programId: invalid programId enum value`);
      }
      checkString(data.programTitle, 1, 120, `${docPath}.programTitle`, errors);
      if (typeof data.mode !== 'string' || !COURSE_MODES.has(data.mode)) {
        errors.push(`${docPath}.mode: invalid mode enum value`);
      }
      if (typeof data.session !== 'string' || !SESSION_TYPES.has(data.session)) {
        errors.push(`${docPath}.session: invalid session enum value`);
      }
      checkString(data.duration, 1, 40, `${docPath}.duration`, errors);
      checkNumber(data.price, 0, 1000000, `${docPath}.price`, errors);
      checkString(data.priceFormatted, 1, 30, `${docPath}.priceFormatted`, errors);
      checkNumber(data.sortOrder, 0, 100, `${docPath}.sortOrder`, errors);
      break;
    }

    case 'testimonials': {
      const keys = ['id', 'name', 'initials', 'location', 'quote', 'sortOrder'];
      hasExactKeys(data, keys, keys, docPath, errors);
      checkId(data.id, `${docPath}.id`, errors);
      if (data.id !== docId) errors.push(`${docPath}.id: must match document ID`);
      checkString(data.name, 1, 100, `${docPath}.name`, errors);
      checkString(data.initials, 1, 4, `${docPath}.initials`, errors);
      checkString(data.location, 1, 100, `${docPath}.location`, errors);
      checkString(data.quote, 1, 1000, `${docPath}.quote`, errors);
      checkNumber(data.sortOrder, 0, 100, `${docPath}.sortOrder`, errors);
      break;
    }

    default:
      errors.push(`${docPath}: unknown collection "${colName}"`);
  }

  return errors;
}

export function validateBackupAgainstRules(backup: BackupFile): {
  totalDocs: number;
  errors: string[];
} {
  const errors: string[] = [];
  let totalDocs = 0;

  for (const colName of EXPECTED_COLLECTIONS) {
    if (!(colName in backup.collections)) {
      errors.push(`Missing expected collection "${colName}" in backup JSON`);
    }
  }

  for (const [colName, docs] of Object.entries(backup.collections)) {
    const entries = Object.entries(docs);
    const expected = backup.meta.collectionCounts[colName];
    if (typeof expected !== 'number' || entries.length !== expected) {
      errors.push(
        `${colName}: meta.collectionCounts expects ${String(expected)}, found ${entries.length}`
      );
    }
    for (const [docId, payload] of entries) {
      errors.push(...validateDocumentAgainstRules(colName, docId, payload));
      totalDocs += 1;
    }
  }

  return { totalDocs, errors };
}
