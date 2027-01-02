/**
 * Optional owner-scoped Firestore persistence for Stem Separator & Audio Studio
 * session metadata (never stores audio files, waveforms, or base64 blobs).
 */

import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { COLLECTION_NAMES, auth, db } from './config';
import { OperationType, handleFirestoreError } from './errors';

export type SeparationMode = 'two_stem' | 'four_stem';
export type JobStatus = 'queued' | 'processing' | 'completed' | 'failed';

export interface StemJobRecord {
  id: string;
  ownerUid: string;
  fileName: string;
  durationSec: number;
  mode: SeparationMode;
  model: string;
  status: JobStatus;
  stemNames: string[];
  pitchSemitones: number;
  tempoPct: number;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export async function createStemJobRecord(input: {
  id: string;
  fileName: string;
  durationSec: number;
  mode: SeparationMode;
  model: string;
  status: JobStatus;
  stemNames?: string[];
  pitchSemitones?: number;
  tempoPct?: number;
}): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;

  const safeId = input.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  if (!safeId) return;

  const path = `${COLLECTION_NAMES.stemJobs}/${safeId}`;
  try {
    await setDoc(doc(db, COLLECTION_NAMES.stemJobs, safeId), {
      id: safeId,
      ownerUid: user.uid,
      fileName: input.fileName.slice(0, 160),
      durationSec: Math.max(0, Math.min(7200, Math.round(input.durationSec * 100) / 100)),
      mode: input.mode,
      model: input.model.slice(0, 64),
      status: input.status,
      stemNames: (input.stemNames ?? []).slice(0, 6),
      pitchSemitones: Math.max(-12, Math.min(12, Math.round(input.pitchSemitones ?? 0))),
      tempoPct: Math.max(50, Math.min(200, Math.round(input.tempoPct ?? 100))),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateStemJobRecord(
  id: string,
  patch: {
    status?: JobStatus;
    stemNames?: string[];
    pitchSemitones?: number;
    tempoPct?: number;
  }
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;

  const safeId = id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  if (!safeId) return;

  const path = `${COLLECTION_NAMES.stemJobs}/${safeId}`;
  const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (patch.status) payload.status = patch.status;
  if (patch.stemNames) payload.stemNames = patch.stemNames.slice(0, 6);
  if (typeof patch.pitchSemitones === 'number') {
    payload.pitchSemitones = Math.max(-12, Math.min(12, Math.round(patch.pitchSemitones)));
  }
  if (typeof patch.tempoPct === 'number') {
    payload.tempoPct = Math.max(50, Math.min(200, Math.round(patch.tempoPct)));
  }

  try {
    await updateDoc(doc(db, COLLECTION_NAMES.stemJobs, safeId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function listUserStemJobs(): Promise<StemJobRecord[]> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return [];

  const path = COLLECTION_NAMES.stemJobs;
  try {
    const q = query(
      collection(db, COLLECTION_NAMES.stemJobs),
      where('ownerUid', '==', user.uid),
      orderBy('createdAt', 'desc'),
      limit(20)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as StemJobRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function deleteStemJobRecord(id: string): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;

  const safeId = id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  if (!safeId) return;

  const path = `${COLLECTION_NAMES.stemJobs}/${safeId}`;
  try {
    await deleteDoc(doc(db, COLLECTION_NAMES.stemJobs, safeId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}
