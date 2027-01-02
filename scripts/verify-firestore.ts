/**
 * Learn With Kaustubh — Firestore Data Verification Script
 *
 * Compares all 7 collections and every document in Firestore against the
 * canonical backup (`database/firestore-backup.json`) and reports missing,
 * extra, and mismatched documents (including differing field names).
 *
 * Usage:
 *   npm run db:verify          # Verify live Firestore database vs backup JSON
 *   npm run db:verify:backup   # Validate backup JSON against firestore.rules schema locally
 */

import fs from 'fs';
import path from 'path';
import { initializeApp } from 'firebase/app';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  limit,
  query,
  terminate,
} from 'firebase/firestore';
import {
  BackupFile,
  EXPECTED_COLLECTIONS,
  validateBackupAgainstRules,
} from './firestore-schema';

const BACKUP_PATH = path.resolve(process.cwd(), 'database/firestore-backup.json');
const CONFIG_PATH = path.resolve(process.cwd(), 'firebase-applet-config.json');
const OFFLINE = process.argv.includes('--offline');
const LIST_LIMIT = 1000;

function loadJson<T>(filePath: string): T {
  return JSON.parse(fs.readFileSync(filePath, 'utf8')) as T;
}

function stableStringify(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map(stableStringify).join(',')}]`;
  }
  if (value !== null && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => a.localeCompare(b));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stableStringify(v)}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

function diffFields(
  expected: Record<string, unknown>,
  actual: Record<string, unknown>
): string[] {
  const keys = Array.from(new Set([...Object.keys(expected), ...Object.keys(actual)])).sort();
  const changed: string[] = [];
  for (const key of keys) {
    if (!(key in actual)) {
      changed.push(`${key} (missing in Firestore)`);
    } else if (!(key in expected)) {
      changed.push(`${key} (extra in Firestore)`);
    } else if (stableStringify(expected[key]) !== stableStringify(actual[key])) {
      changed.push(key);
    }
  }
  return changed;
}

function getFirebaseErrorCode(error: unknown): string | undefined {
  if (error && typeof error === 'object' && 'code' in error) {
    const code = (error as { code?: unknown }).code;
    if (typeof code === 'string') return code;
  }
  return undefined;
}

async function main() {
  const backup = loadJson<BackupFile>(BACKUP_PATH);
  const { totalDocs: totalExpected, errors: schemaErrors } = validateBackupAgainstRules(backup);

  if (schemaErrors.length > 0) {
    console.error(`Backup schema check FAILED (${schemaErrors.length} error(s)):`);
    for (const e of schemaErrors.slice(0, 25)) console.error(`  - ${e}`);
    if (schemaErrors.length > 25) console.error(`  ... and ${schemaErrors.length - 25} more.`);
    process.exit(1);
  }

  console.log(
    `Backup JSON valid against firestore.rules schema (${totalExpected} docs across ${EXPECTED_COLLECTIONS.length} collections).`
  );

  if (OFFLINE) {
    for (const colName of EXPECTED_COLLECTIONS) {
      const count = Object.keys(backup.collections[colName] ?? {}).length;
      console.log(`  OK  ${colName}: ${count} docs`);
    }
    console.log('Offline verification PASSED.');
    return;
  }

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

  const app = initializeApp(firebaseConfig);
  const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);

  console.log(
    `Verifying Firestore ${firebaseConfig.projectId} / ${firebaseConfig.firestoreDatabaseId}...`
  );

  let totalMatched = 0;
  let totalMissing = 0;
  let totalExtra = 0;
  let totalMismatched = 0;
  let truncatedCollections = 0;

  try {
    for (const colName of EXPECTED_COLLECTIONS) {
      const expectedDocs = backup.collections[colName] ?? {};
      const expectedIds = Object.keys(expectedDocs);
      const expectedIdSet = new Set(expectedIds);

      if (colName === 'site_config') {
        // `site_config` intentionally disallows `list` in firestore.rules, so check each known doc via `getDoc`.
        let colMissing = 0;
        let colMismatch = 0;

        for (const docId of expectedIds) {
          const snap = await getDoc(doc(db, colName, docId));
          if (!snap.exists()) {
            console.error(`  MISSING   ${colName}/${docId}`);
            totalMissing += 1;
            colMissing += 1;
            continue;
          }
          const actualData = snap.data() as Record<string, unknown>;
          const diffs = diffFields(expectedDocs[docId], actualData);
          if (diffs.length > 0) {
            console.error(`  MISMATCH  ${colName}/${docId}: ${diffs.join(', ')}`);
            totalMismatched += 1;
            colMismatch += 1;
          } else {
            totalMatched += 1;
          }
        }

        const status = colMissing === 0 && colMismatch === 0 ? 'OK      ' : 'ISSUES  ';
        console.log(
          `  ${status}  ${colName}: ${expectedIds.length - colMissing - colMismatch}/${expectedIds.length} matched` +
            ` (missing: ${colMissing}, mismatched: ${colMismatch}, extra: n/a — list denied by rules)`
        );
        continue;
      }

      const snap = await getDocs(query(collection(db, colName), limit(LIST_LIMIT)));
      if (snap.size === LIST_LIMIT) {
        console.warn(
          `  TRUNCATED ${colName}: hit query limit (${LIST_LIMIT}); additional extra docs may exist.`
        );
        truncatedCollections += 1;
      }

      const actualMap = new Map<string, Record<string, unknown>>();
      for (const d of snap.docs) {
        actualMap.set(d.id, d.data() as Record<string, unknown>);
      }

      let colMissing = 0;
      let colMismatch = 0;
      const extraIds: string[] = [];

      for (const docId of expectedIds) {
        const actualData = actualMap.get(docId);
        if (!actualData) {
          console.error(`  MISSING   ${colName}/${docId}`);
          totalMissing += 1;
          colMissing += 1;
          continue;
        }
        const diffs = diffFields(expectedDocs[docId], actualData);
        if (diffs.length > 0) {
          console.error(`  MISMATCH  ${colName}/${docId}: ${diffs.join(', ')}`);
          totalMismatched += 1;
          colMismatch += 1;
        } else {
          totalMatched += 1;
        }
      }

      for (const actualId of actualMap.keys()) {
        if (!expectedIdSet.has(actualId)) {
          extraIds.push(actualId);
        }
      }
      extraIds.sort();

      for (const extraId of extraIds) {
        console.error(`  EXTRA     ${colName}/${extraId}`);
      }
      totalExtra += extraIds.length;

      const status =
        colMissing === 0 && colMismatch === 0 && extraIds.length === 0 ? 'OK      ' : 'ISSUES  ';
      console.log(
        `  ${status}  ${colName}: ${expectedIds.length - colMissing - colMismatch}/${expectedIds.length} matched` +
          ` (missing: ${colMissing}, extra: ${extraIds.length}, mismatched: ${colMismatch})`
      );
    }

    console.log(
      `\nSummary: ${totalMatched}/${totalExpected} matched | missing: ${totalMissing} | extra: ${totalExtra} | mismatched: ${totalMismatched}` +
        (truncatedCollections > 0 ? ` | truncated: ${truncatedCollections}` : '')
    );

    if (totalMissing > 0 || totalExtra > 0 || totalMismatched > 0 || truncatedCollections > 0) {
      process.exitCode = 1;
    }
  } catch (err) {
    const code = getFirebaseErrorCode(err);
    const msg = err instanceof Error ? err.message : String(err);
    if (code === 'permission-denied') {
      console.error('Verification failed (permission-denied): verify public read rules are deployed.');
    } else if (code === 'resource-exhausted') {
      console.error('Verification failed (resource-exhausted): Firestore daily quota exceeded.');
    } else {
      console.error(`Verification failed${code ? ` (${code})` : ''}: ${msg}`);
    }
    process.exitCode = 1;
  } finally {
    await terminate(db).catch(() => {});
  }
}

main().catch((err) => {
  console.error('Verification failed:', err instanceof Error ? err.message : String(err));
  process.exit(1);
});
