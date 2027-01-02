/**
 * Learn With Kaustubh — Firestore Initial Data Import Script
 *
 * Reads all migrated collections from `database/firestore-backup.json`,
 * validates every document against the exact `firestore.rules` schema, and
 * writes them idempotently to Firestore using batched writes (max 450 ops/batch).
 *
 * Usage:
 *   npm run db:seed:dry   # Validate env setup & all 180 documents locally (no writes)
 *   npm run db:seed       # Authenticate as verified admin and import into Firestore
 *
 * Environment Loading Order (never overrides already-set shell variables):
 *   1. Shell environment variables (highest priority)
 *   2. `.env.local` (git-ignored)
 *   3. `.env` (git-ignored)
 *
 * Required Variables for live import:
 *   FIREBASE_ADMIN_EMAIL
 *   FIREBASE_ADMIN_PASSWORD
 *
 * Notes:
 *   - Writes are restricted by `firestore.rules` to the verified admin account
 *     (kaustubh.mfd@gmail.com) or UIDs listed in `/admins/{uid}` with
 *     `email_verified == true`.
 *   - Never logs or prints passwords or secret values.
 *   - Does NOT use `firebase-admin`, staying compatible with Starter-tier projects.
 */

import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';
import { initializeApp } from 'firebase/app';
import { getAuth, signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { doc, getFirestore, terminate, writeBatch } from 'firebase/firestore';
import { BackupFile, validateBackupAgainstRules } from './firestore-schema';

const BATCH_LIMIT = 450;
const BACKUP_PATH = path.resolve(process.cwd(), 'database/firestore-backup.json');
const CONFIG_PATH = path.resolve(process.cwd(), 'firebase-applet-config.json');
const DRY_RUN = process.argv.includes('--dry-run');
const CHORDS_ONLY = process.argv.includes('--chords-only');
const SCALES_ONLY = process.argv.includes('--scales-only');
const COURSES_ONLY = process.argv.includes('--courses-only');

function loadEnvFiles(): string[] {
  const loaded: string[] = [];
  const candidates = ['.env.local', '.env'];
  for (const filename of candidates) {
    const filePath = path.resolve(process.cwd(), filename);
    if (!fs.existsSync(filePath)) continue;
    const result = dotenv.config({ path: filePath, override: false, quiet: true });
    if (result.error) {
      console.warn(`Warning: Failed to parse ${filename}: ${result.error.message}`);
      continue;
    }
    loaded.push(filename);
  }
  return loaded;
}

function loadJson<T>(filePath: string): T {
  return JSON.parse(fs.readFileSync(filePath, 'utf8')) as T;
}

function getFirebaseErrorCode(error: unknown): string | undefined {
  if (error && typeof error === 'object' && 'code' in error) {
    const code = (error as { code?: unknown }).code;
    if (typeof code === 'string') return code;
  }
  return undefined;
}

function describeAuthError(error: unknown): string {
  const code = getFirebaseErrorCode(error);
  const rawMessage = error instanceof Error ? error.message : String(error);

  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return (
        'Authentication failed: invalid email or password, or this account does not exist ' +
        'in Firebase Authentication.'
      );
    case 'auth/invalid-email':
      return 'Authentication failed: FIREBASE_ADMIN_EMAIL is not a valid email address.';
    case 'auth/operation-not-allowed':
      return (
        'Authentication failed: Email/Password sign-in is disabled for this Firebase project. ' +
        'Enable it in Firebase Console -> Authentication -> Sign-in method (or import the backup ' +
        'JSON using an already-verified Google admin session).'
      );
    case 'auth/too-many-requests':
      return 'Authentication failed: too many attempts. Wait before retrying.';
    case 'auth/user-disabled':
      return 'Authentication failed: this Firebase Auth account is disabled.';
    case 'auth/network-request-failed':
      return 'Authentication failed: network error while contacting Firebase Authentication.';
    default:
      return `Authentication failed${code ? ` (${code})` : ''}: ${rawMessage}`;
  }
}

function describeFirestoreError(error: unknown, chunkStart: number, chunkEnd: number): string {
  const code = getFirebaseErrorCode(error);
  const rawMessage = error instanceof Error ? error.message : String(error);

  switch (code) {
    case 'permission-denied':
      return (
        `Firestore PERMISSION_DENIED writing batch ${chunkStart + 1}..${chunkEnd}. ` +
        'Confirm the signed-in account has email_verified=true AND is either ' +
        'kaustubh.mfd@gmail.com or listed in /admins/{uid}, and that every document matches ' +
        'firestore.rules.'
      );
    case 'unauthenticated':
      return (
        `Firestore UNAUTHENTICATED writing batch ${chunkStart + 1}..${chunkEnd}. ` +
        'Sign-in session is missing or expired.'
      );
    case 'resource-exhausted':
      return (
        `Firestore quota exceeded writing batch ${chunkStart + 1}..${chunkEnd}. ` +
        'Wait for daily quota reset (midnight Pacific) or check your Firebase plan.'
      );
    case 'unavailable':
    case 'deadline-exceeded':
      return (
        `Firestore unavailable while writing batch ${chunkStart + 1}..${chunkEnd}. ` +
        'Check network connectivity and retry.'
      );
    default:
      return `Firestore write failed${code ? ` (${code})` : ''} for batch ${chunkStart + 1}..${chunkEnd}: ${rawMessage}`;
  }
}

async function main() {
  const loadedEnvFiles = loadEnvFiles();
  const backup = loadJson<BackupFile>(BACKUP_PATH);
  const firebaseConfig = loadJson<{
    projectId?: string;
    apiKey?: string;
    appId?: string;
    firestoreDatabaseId?: string;
    [key: string]: unknown;
  }>(CONFIG_PATH);

  if (
    !firebaseConfig.projectId ||
    !firebaseConfig.apiKey ||
    !firebaseConfig.appId ||
    !firebaseConfig.firestoreDatabaseId
  ) {
    throw new Error(
      'firebase-applet-config.json is missing required fields (projectId, apiKey, appId, firestoreDatabaseId).'
    );
  }

  const { totalDocs, errors } = validateBackupAgainstRules(backup);
  if (errors.length > 0) {
    console.error(`Backup validation FAILED (${errors.length} error(s)):`);
    for (const err of errors.slice(0, 25)) console.error(`  - ${err}`);
    if (errors.length > 25) console.error(`  ... and ${errors.length - 25} more.`);
    process.exit(1);
  }

  console.log(`Source backup: ${BACKUP_PATH}`);
  console.log(`Target project: ${firebaseConfig.projectId}`);
  console.log(`Target database: ${firebaseConfig.firestoreDatabaseId}`);
  console.log(
    `Environment files loaded: ${loadedEnvFiles.length > 0 ? loadedEnvFiles.join(', ') : '(none; using shell env)'}`
  );
  console.log(`Validated documents against firestore.rules schema: ${totalDocs}`);

  for (const [colName, docs] of Object.entries(backup.collections)) {
    console.log(`  - ${colName}: ${Object.keys(docs).length} docs`);
  }

  const adminEmail = process.env.FIREBASE_ADMIN_EMAIL?.trim();
  const adminPassword = process.env.FIREBASE_ADMIN_PASSWORD;

  if (DRY_RUN) {
    console.log(
      `Admin credentials present: email=${adminEmail ? 'yes' : 'no'}, password=${adminPassword ? 'yes' : 'no'}`
    );
    console.log('Dry run complete. No data was written to Firestore.');
    return;
  }

  const missingVars: string[] = [];
  if (!adminEmail) missingVars.push('FIREBASE_ADMIN_EMAIL');
  if (!adminPassword) missingVars.push('FIREBASE_ADMIN_PASSWORD');

  if (missingVars.length > 0) {
    console.error(
      `\nSeed aborted: missing required environment variable(s): ${missingVars.join(', ')}.\n` +
        'Add them to a git-ignored `.env.local` file or pass them in your shell environment, ' +
        'then re-run `npm run db:seed`. No writes were attempted.'
    );
    process.exit(1);
  }

  const app = initializeApp(firebaseConfig);
  const auth = getAuth(app);
  const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);

  try {
    console.log(`Signing in as ${adminEmail}...`);
    let credential;
    try {
      credential = await signInWithEmailAndPassword(auth, adminEmail!, adminPassword!);
    } catch (authErr) {
      console.error(`\n${describeAuthError(authErr)}`);
      process.exitCode = 1;
      return;
    }

    if (!credential.user.emailVerified) {
      console.error(
        `\nSeed aborted: signed-in account (${credential.user.email ?? adminEmail}) does not have ` +
          'a verified email (email_verified === false).\n' +
          'firestore.rules requires request.auth.token.email_verified == true for all writes. ' +
          'No writes were attempted.'
      );
      process.exitCode = 1;
      return;
    }

    console.log(`Authenticated verified user: ${credential.user.email ?? adminEmail}`);

    const COURSES_COLLECTIONS = [
      'site_config',
      'course_benefits',
      'curriculum_programs',
      'pricing_entries',
      'testimonials',
    ] as const;

    const collectionsToSeed = CHORDS_ONLY
      ? [['chord_templates', backup.collections.chord_templates ?? {}] as const]
      : SCALES_ONLY
        ? [['scale_templates', backup.collections.scale_templates ?? {}] as const]
        : COURSES_ONLY
          ? COURSES_COLLECTIONS.map((col) => [col, backup.collections[col] ?? {}] as const)
          : Object.entries(backup.collections);

    const operations: { colName: string; docId: string; payload: Record<string, unknown> }[] = [];
    for (const [colName, docs] of collectionsToSeed) {
      for (const [docId, payload] of Object.entries(docs)) {
        operations.push({ colName, docId, payload });
      }
    }

    let written = 0;
    for (let i = 0; i < operations.length; i += BATCH_LIMIT) {
      const chunk = operations.slice(i, i + BATCH_LIMIT);
      const batch = writeBatch(db);
      for (const op of chunk) {
        batch.set(doc(db, op.colName, op.docId), op.payload);
      }
      try {
        await batch.commit();
      } catch (writeErr) {
        const samplePaths = chunk
          .slice(0, 5)
          .map((op) => `${op.colName}/${op.docId}`)
          .join(', ');
        console.error(`\n${describeFirestoreError(writeErr, i, i + chunk.length)}`);
        console.error(`First docs in failed batch: ${samplePaths}${chunk.length > 5 ? ', ...' : ''}`);
        process.exitCode = 1;
        return;
      }
      written += chunk.length;
      console.log(`Committed ${written}/${operations.length} documents...`);
    }

    console.log(`\nSeed complete! Imported ${written} documents into Firestore.`);
  } finally {
    await signOut(auth).catch(() => {});
    await terminate(db).catch(() => {});
  }
}

main().catch((err) => {
  console.error('Seed failed:', err instanceof Error ? err.message : String(err));
  process.exit(1);
});
