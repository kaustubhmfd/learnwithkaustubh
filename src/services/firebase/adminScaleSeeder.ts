import { GoogleAuthProvider, signInWithPopup, signOut } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  writeBatch,
} from 'firebase/firestore';
import { COLLECTION_NAMES, auth, db } from './config';
import { clearScaleCatalogCache, RawScaleTemplate } from './theoryDataService';

export type AdminScaleSeedStage =
  | 'authenticating'
  | 'validating'
  | 'uploading'
  | 'verifying'
  | 'done'
  | 'error';

export interface AdminScaleSeedResult {
  uploaded: number;
  verified: number;
  expected: number;
  failedIds: string[];
  extraIds: string[];
  adminEmail: string;
}

const PRIMARY_ADMIN_EMAIL = 'kaustubh.mfd@gmail.com';
const ID_REGEX = /^[a-zA-Z0-9_-]+$/;
const BATCH_LIMIT = 450;

function validateScaleTemplateForRules(tpl: RawScaleTemplate, sortOrder: number): string | null {
  if (!tpl.id || tpl.id.length > 128 || !ID_REGEX.test(tpl.id)) {
    return `${tpl.id || '(empty)'}: invalid ID`;
  }
  if (!tpl.name || tpl.name.length > 100) {
    return `${tpl.id}: name length must be 1..100`;
  }
  if (!tpl.family || tpl.family.length > 40) {
    return `${tpl.id}: family length must be 1..40`;
  }
  if (!Array.isArray(tpl.intervals) || tpl.intervals.length < 1 || tpl.intervals.length > 12) {
    return `${tpl.id}: intervals length must be 1..12`;
  }
  if (!Array.isArray(tpl.formula) || tpl.formula.length !== tpl.intervals.length) {
    return `${tpl.id}: formula length must match intervals`;
  }
  if (!tpl.description || tpl.description.length > 400) {
    return `${tpl.id}: description length must be 1..400`;
  }
  if (sortOrder < 0 || sortOrder > 10000) {
    return `${tpl.id}: sortOrder out of bounds`;
  }
  if (tpl.aliases && tpl.aliases.length > 10) {
    return `${tpl.id}: aliases length must be <= 10`;
  }
  if (tpl.parentModeId !== undefined && (!ID_REGEX.test(tpl.parentModeId) || tpl.parentModeId.length > 128)) {
    return `${tpl.id}: invalid parentModeId`;
  }
  if (tpl.modeDegree !== undefined && (typeof tpl.modeDegree !== 'number' || tpl.modeDegree < 1 || tpl.modeDegree > 12)) {
    return `${tpl.id}: modeDegree must be 1..12`;
  }
  if (tpl.mood !== undefined && (typeof tpl.mood !== 'string' || tpl.mood.length < 1 || tpl.mood.length > 120)) {
    return `${tpl.id}: mood length must be 1..120`;
  }
  return null;
}

function buildRuleCompliantPayload(
  tpl: RawScaleTemplate,
  sortOrder: number
): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    id: tpl.id,
    name: tpl.name,
    family: tpl.family,
    intervals: [...tpl.intervals],
    formula: [...tpl.formula],
    description: tpl.description,
    sortOrder,
  };
  if (tpl.aliases !== undefined) {
    payload.aliases = [...tpl.aliases];
  }
  if (tpl.parentModeId !== undefined) {
    payload.parentModeId = tpl.parentModeId;
  }
  if (tpl.modeDegree !== undefined) {
    payload.modeDegree = tpl.modeDegree;
  }
  if (tpl.mood !== undefined) {
    payload.mood = tpl.mood;
  }
  return payload;
}

function formatSeedError(err: unknown): string {
  const code =
    err && typeof err === 'object' && 'code' in err && typeof (err as { code?: unknown }).code === 'string'
      ? (err as { code: string }).code
      : undefined;
  const raw = err instanceof Error ? err.message : String(err);

  switch (code) {
    case 'auth/popup-closed-by-user':
      return 'Google sign-in was cancelled before completing.';
    case 'auth/popup-blocked':
      return 'The sign-in popup was blocked by your browser. Please allow popups for this site and try again.';
    case 'auth/unauthorized-domain': {
      const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
      return `Domain "${host}" is not authorized for Google Sign-In in Firebase Console → Authentication → Settings → Authorized domains.`;
    }
    case 'auth/operation-not-allowed':
      return 'Google Sign-In is disabled in Firebase Console → Authentication → Sign-in method.';
    case 'permission-denied':
      return `Firestore denied the write (permission-denied). Ensure you signed in as the verified admin account (${PRIMARY_ADMIN_EMAIL}).`;
    case 'resource-exhausted':
      return 'Firestore daily free-tier write quota has been exceeded. Try again after quota resets at midnight Pacific.';
    case 'unavailable':
      return 'Unable to reach Firebase Firestore right now. Check your network connection and retry.';
    default:
      return code ? `${code}: ${raw}` : raw;
  }
}

/**
 * Explicit admin-only action: authenticates via Google Sign-In popup,
 * dynamically loads the audited scale dataset (never used as a runtime fallback),
 * writes all templates idempotently into `scale_templates`, and re-reads Firestore
 * to verify exact document counts before returning success.
 */
export async function seedScaleTemplatesAsAdmin(
  onProgress?: (stage: AdminScaleSeedStage, message: string) => void
): Promise<AdminScaleSeedResult> {
  let signedIn = false;
  try {
    onProgress?.('authenticating', 'Opening Google Sign-In to verify admin access…');
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });

    const credential = await signInWithPopup(auth, provider);
    signedIn = true;

    const user = credential.user;
    const email = (user.email ?? '').toLowerCase();
    if (!user.emailVerified) {
      throw new Error(
        `Signed-in account (${user.email || 'unknown'}) does not have a verified email address.`
      );
    }

    if (email !== PRIMARY_ADMIN_EMAIL) {
      const adminDoc = await getDoc(doc(db, COLLECTION_NAMES.admins, user.uid)).catch(() => null);
      if (!adminDoc || !adminDoc.exists()) {
        throw new Error(
          `Signed in as ${user.email}, but Firestore rules only allow ${PRIMARY_ADMIN_EMAIL} (or an account in /admins/{uid}) to write scale_templates.`
        );
      }
    }

    onProgress?.('validating', 'Loading and validating audited scale templates…');
    // Lazy-loaded strictly inside this explicit admin action — never used as a runtime fallback.
    const { RAW_SCALE_TEMPLATES } = await import('../../data/scaleTemplates');

    const validationErrors: string[] = [];
    const seenIds = new Set<string>();
    const payloads: { id: string; data: Record<string, unknown> }[] = [];

    RAW_SCALE_TEMPLATES.forEach((tpl, idx) => {
      if (seenIds.has(tpl.id)) {
        validationErrors.push(`${tpl.id}: duplicate template ID`);
        return;
      }
      seenIds.add(tpl.id);
      const err = validateScaleTemplateForRules(tpl, idx);
      if (err) {
        validationErrors.push(err);
        return;
      }
      payloads.push({
        id: tpl.id,
        data: buildRuleCompliantPayload(tpl, idx),
      });
    });

    if (validationErrors.length > 0) {
      throw new Error(
        `Validation failed for ${validationErrors.length} scale(s): ${validationErrors.slice(0, 5).join('; ')}`
      );
    }

    onProgress?.(
      'uploading',
      `Uploading ${payloads.length} verified scale templates to Firestore…`
    );

    let uploaded = 0;
    for (let i = 0; i < payloads.length; i += BATCH_LIMIT) {
      const chunk = payloads.slice(i, i + BATCH_LIMIT);
      const batch = writeBatch(db);
      for (const item of chunk) {
        batch.set(doc(db, COLLECTION_NAMES.scaleTemplates, item.id), item.data);
      }
      await batch.commit();
      uploaded += chunk.length;
    }

    onProgress?.('verifying', 'Verifying uploaded records directly in Firestore…');
    const verifySnap = await getDocs(
      query(collection(db, COLLECTION_NAMES.scaleTemplates), limit(300))
    );
    const actualIds = new Set(verifySnap.docs.map((d) => d.id));
    const expectedIds = new Set(payloads.map((p) => p.id));

    const failedIds = payloads.map((p) => p.id).filter((id) => !actualIds.has(id));
    const extraIds = Array.from(actualIds).filter((id) => !expectedIds.has(id));
    const verified = payloads.length - failedIds.length;

    clearScaleCatalogCache();

    if (failedIds.length > 0) {
      throw new Error(
        `Uploaded ${uploaded}, verified ${verified}/${payloads.length}. Missing in Firestore: ${failedIds.slice(0, 10).join(', ')}`
      );
    }

    onProgress?.(
      'done',
      `Verified ${verified}/${payloads.length} scale templates in Firestore.`
    );

    return {
      uploaded,
      verified,
      expected: payloads.length,
      failedIds,
      extraIds,
      adminEmail: user.email ?? PRIMARY_ADMIN_EMAIL,
    };
  } catch (err) {
    const formatted = formatSeedError(err);
    onProgress?.('error', formatted);
    throw new Error(formatted);
  } finally {
    if (signedIn) {
      await signOut(auth).catch(() => {});
    }
  }
}
