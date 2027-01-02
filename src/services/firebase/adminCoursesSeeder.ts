import { GoogleAuthProvider, signInWithPopup, signOut } from 'firebase/auth';
import { collection, doc, getDoc, getDocs, limit, query, writeBatch } from 'firebase/firestore';
import { COLLECTION_NAMES, SITE_CONFIG_DOCS, auth, db } from './config';
import { clearCoursesCatalogCache } from './coursesService';

export type AdminCoursesSeedStage =
  | 'authenticating'
  | 'validating'
  | 'uploading'
  | 'verifying'
  | 'done'
  | 'error';

export interface AdminCoursesSeedResult {
  uploaded: number;
  verified: number;
  expected: number;
  counts: Record<string, number>;
  adminEmail: string;
}

const PRIMARY_ADMIN_EMAIL = 'kaustubh.mfd@gmail.com';
const BATCH_LIMIT = 450;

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
 * lazily loads the official courses dataset (never used as a runtime fallback),
 * writes all 30 Courses & site_config documents idempotently into Firestore,
 * and re-reads Firestore to verify exact document counts.
 */
export async function seedCoursesDataAsAdmin(
  onProgress?: (stage: AdminCoursesSeedStage, message: string) => void
): Promise<AdminCoursesSeedResult> {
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
          `Signed in as ${user.email}, but Firestore rules only allow ${PRIMARY_ADMIN_EMAIL} (or an account in /admins/{uid}) to write Courses collections.`
        );
      }
    }

    onProgress?.('validating', 'Loading and validating Courses records…');
    // Lazy-loaded strictly inside this explicit admin action — never used as a runtime fallback.
    const [coursesMod, chordsMod, scalesMod] = await Promise.all([
      import('../../data/coursesData'),
      import('../../data/chordTemplates'),
      import('../../data/scaleTemplates'),
    ]);

    const ops: { colName: string; docId: string; data: Record<string, unknown> }[] = [];

    ops.push({
      colName: COLLECTION_NAMES.siteConfig,
      docId: SITE_CONFIG_DOCS.brandContact,
      data: { ...coursesMod.BRAND_CONTACT },
    });

    ops.push({
      colName: COLLECTION_NAMES.siteConfig,
      docId: SITE_CONFIG_DOCS.catalogMetadata,
      data: {
        chordFamilies: [...chordsMod.CHORD_FAMILIES],
        scaleFamilies: [...scalesMod.SCALE_FAMILIES],
        completeMasteryProgram: {
          ...coursesMod.COMPLETE_MASTERY_PROGRAM,
          stages: coursesMod.COMPLETE_MASTERY_PROGRAM.stages.map((s) => ({ ...s })),
        },
        courseModeLabels: {
          regular: { ...coursesMod.COURSE_MODE_LABELS.regular },
          crash: { ...coursesMod.COURSE_MODE_LABELS.crash },
        },
        sessionTypeLabels: {
          group: { ...coursesMod.SESSION_TYPE_LABELS.group },
          private: { ...coursesMod.SESSION_TYPE_LABELS.private },
        },
        allProgramIds: [...coursesMod.ALL_PROGRAM_IDS],
      },
    });

    coursesMod.COURSE_BENEFITS.forEach((b, idx) => {
      ops.push({
        colName: COLLECTION_NAMES.courseBenefits,
        docId: b.id,
        data: { ...b, sortOrder: idx },
      });
    });

    coursesMod.CURRICULUM_PROGRAMS.forEach((p, idx) => {
      ops.push({
        colName: COLLECTION_NAMES.curriculumPrograms,
        docId: p.id,
        data: { ...p, curriculum: [...p.curriculum], sortOrder: idx },
      });
    });

    coursesMod.PRICING_ENTRIES.forEach((entry, idx) => {
      const id = `${entry.programId}_${entry.mode}_${entry.session}`;
      ops.push({
        colName: COLLECTION_NAMES.pricingEntries,
        docId: id,
        data: { id, ...entry, sortOrder: idx },
      });
    });

    coursesMod.STUDENT_TESTIMONIALS.forEach((t, idx) => {
      ops.push({
        colName: COLLECTION_NAMES.testimonials,
        docId: t.id,
        data: { ...t, sortOrder: idx },
      });
    });

    onProgress?.(
      'uploading',
      `Uploading ${ops.length} verified Courses & config records to Firestore…`
    );

    let uploaded = 0;
    for (let i = 0; i < ops.length; i += BATCH_LIMIT) {
      const chunk = ops.slice(i, i + BATCH_LIMIT);
      const batch = writeBatch(db);
      for (const op of chunk) {
        batch.set(doc(db, op.colName, op.docId), op.data);
      }
      await batch.commit();
      uploaded += chunk.length;
    }

    onProgress?.('verifying', 'Verifying uploaded Courses collections directly in Firestore…');
    const [brandSnap, metaSnap, benefitsSnap, programsSnap, pricingSnap, testimonialsSnap] =
      await Promise.all([
        getDoc(doc(db, COLLECTION_NAMES.siteConfig, SITE_CONFIG_DOCS.brandContact)),
        getDoc(doc(db, COLLECTION_NAMES.siteConfig, SITE_CONFIG_DOCS.catalogMetadata)),
        getDocs(query(collection(db, COLLECTION_NAMES.courseBenefits), limit(50))),
        getDocs(query(collection(db, COLLECTION_NAMES.curriculumPrograms), limit(20))),
        getDocs(query(collection(db, COLLECTION_NAMES.pricingEntries), limit(50))),
        getDocs(query(collection(db, COLLECTION_NAMES.testimonials), limit(50))),
      ]);

    const counts: Record<string, number> = {
      site_config: (brandSnap.exists() ? 1 : 0) + (metaSnap.exists() ? 1 : 0),
      course_benefits: benefitsSnap.size,
      curriculum_programs: programsSnap.size,
      pricing_entries: pricingSnap.size,
      testimonials: testimonialsSnap.size,
    };

    const verified = Object.values(counts).reduce((sum, n) => sum + n, 0);
    clearCoursesCatalogCache();

    if (verified < ops.length) {
      throw new Error(
        `Uploaded ${uploaded}, but verified only ${verified}/${ops.length} records in Firestore.`
      );
    }

    onProgress?.(
      'done',
      `Verified ${verified}/${ops.length} Courses & config records in Firestore.`
    );

    return {
      uploaded,
      verified,
      expected: ops.length,
      counts,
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
