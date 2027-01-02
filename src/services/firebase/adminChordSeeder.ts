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
import { ChordTemplate } from '../../types/theory';
import { COLLECTION_NAMES, auth, db } from './config';
import { clearChordCatalogCache } from './theoryDataService';

export type AdminSeedStage =
  | 'authenticating'
  | 'validating'
  | 'uploading'
  | 'verifying'
  | 'done'
  | 'error';

export interface AdminChordSeedResult {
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

function validateChordTemplateForRules(tpl: ChordTemplate, sortOrder: number): string | null {
  if (!tpl.id || tpl.id.length > 128 || !ID_REGEX.test(tpl.id)) {
    return `${tpl.id || '(empty)'}: invalid ID`;
  }
  if (!tpl.name || tpl.name.length > 100) {
    return `${tpl.id}: name length must be 1..100`;
  }
  if (typeof tpl.symbol !== 'string' || tpl.symbol.length > 40) {
    return `${tpl.id}: symbol length must be 0..40`;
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
  if (tpl.secondaryFamilies && tpl.secondaryFamilies.length > 10) {
    return `${tpl.id}: secondaryFamilies length must be <= 10`;
  }
  if (tpl.aliases && tpl.aliases.length > 10) {
    return `${tpl.id}: aliases length must be <= 10`;
  }
  if (
    tpl.slashBassOffset !== undefined &&
    (typeof tpl.slashBassOffset !== 'number' || tpl.slashBassOffset < 0 || tpl.slashBassOffset > 24)
  ) {
    return `${tpl.id}: slashBassOffset out of bounds`;
  }
  if (
    tpl.slashBassDegree !== undefined &&
    (typeof tpl.slashBassDegree !== 'string' ||
      tpl.slashBassDegree.length < 1 ||
      tpl.slashBassDegree.length > 10)
  ) {
    return `${tpl.id}: slashBassDegree length must be 1..10`;
  }
  return null;
}

function buildRuleCompliantPayload(
  tpl: ChordTemplate,
  sortOrder: number
): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    id: tpl.id,
    name: tpl.name,
    symbol: tpl.symbol,
    family: tpl.family,
    intervals: [...tpl.intervals],
    formula: [...tpl.formula],
    description: tpl.description,
    sortOrder,
  };
  if (tpl.secondaryFamilies !== undefined) {
    payload.secondaryFamilies = [...tpl.secondaryFamilies];
  }
  if (tpl.aliases !== undefined) {
    payload.aliases = [...tpl.aliases];
  }
  if (tpl.slashBassOffset !== undefined) {
    payload.slashBassOffset = tpl.slashBassOffset;
  }
  if (tpl.slashBassDegree !== undefined) {
    payload.slashBassDegree = tpl.slashBassDegree;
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
 * dynamically loads the audited chord dataset (never used as a runtime fallback),
 * writes all templates idempotently into `chord_templates`, and re-reads Firestore
 * to verify exact document counts before returning success.
 */
export async function seedChordTemplatesAsAdmin(
  onProgress?: (stage: AdminSeedStage, message: string) => void
): Promise<AdminChordSeedResult> {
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
          `Signed in as ${user.email}, but Firestore rules only allow ${PRIMARY_ADMIN_EMAIL} (or an account in /admins/{uid}) to write chord_templates.`
        );
      }
    }

    onProgress?.('validating', 'Loading and validating audited chord templates…');
    // Lazy-loaded strictly inside this explicit admin action — never used as a runtime fallback.
    const { CHORD_TEMPLATES } = await import('../../data/chordTemplates');

    const validationErrors: string[] = [];
    const seenIds = new Set<string>();
    const payloads: { id: string; data: Record<string, unknown> }[] = [];

    CHORD_TEMPLATES.forEach((tpl, idx) => {
      if (seenIds.has(tpl.id)) {
        validationErrors.push(`${tpl.id}: duplicate template ID`);
        return;
      }
      seenIds.add(tpl.id);
      const err = validateChordTemplateForRules(tpl, idx);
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
        `Validation failed for ${validationErrors.length} chord(s): ${validationErrors.slice(0, 5).join('; ')}`
      );
    }

    onProgress?.(
      'uploading',
      `Uploading ${payloads.length} verified chord templates to Firestore…`
    );

    let uploaded = 0;
    for (let i = 0; i < payloads.length; i += BATCH_LIMIT) {
      const chunk = payloads.slice(i, i + BATCH_LIMIT);
      const batch = writeBatch(db);
      for (const item of chunk) {
        batch.set(doc(db, COLLECTION_NAMES.chordTemplates, item.id), item.data);
      }
      await batch.commit();
      uploaded += chunk.length;
    }

    onProgress?.('verifying', 'Verifying uploaded records directly in Firestore…');
    const verifySnap = await getDocs(
      query(collection(db, COLLECTION_NAMES.chordTemplates), limit(500))
    );
    const actualIds = new Set(verifySnap.docs.map((d) => d.id));
    const expectedIds = new Set(payloads.map((p) => p.id));

    const failedIds = payloads.map((p) => p.id).filter((id) => !actualIds.has(id));
    const extraIds = Array.from(actualIds).filter((id) => !expectedIds.has(id));
    const verified = payloads.length - failedIds.length;

    clearChordCatalogCache();

    if (failedIds.length > 0) {
      throw new Error(
        `Uploaded ${uploaded}, verified ${verified}/${payloads.length}. Missing in Firestore: ${failedIds.slice(0, 10).join(', ')}`
      );
    }

    onProgress?.(
      'done',
      `Verified ${verified}/${payloads.length} chord templates in Firestore.`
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
