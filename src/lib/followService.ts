import {
  collection,
  deleteDoc,
  doc,
  FirestoreError,
  getCountFromServer,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { db } from './firebase';
import { invalidateFastCachePrefix } from './fastCache';
import { buildFollowDocId, sortFollowsNewestFirst } from './followHelpers';
import { FollowRecord } from '../types';

function mapFollowError(err: unknown, fallback: string): Error {
  const firestoreErr = err as FirestoreError;
  if (firestoreErr?.code === 'unavailable') {
    return new Error(
      'Could not reach the database. Check your internet connection and try again.'
    );
  }
  if (firestoreErr?.code === 'permission-denied') {
    return new Error('You do not have permission to update follows.');
  }
  if (err instanceof Error && err.message) {
    return err;
  }
  return new Error(fallback);
}

export async function isFollowingTarget(
  followerId: string,
  targetId: string
): Promise<boolean> {
  if (!db || !followerId.trim() || !targetId.trim()) {
    return false;
  }

  try {
    const docId = buildFollowDocId(followerId, targetId);
    const snap = await getDoc(doc(db, 'follows', docId));
    if (snap.exists()) return true;

    const q = query(
      collection(db, 'follows'),
      where('followerId', '==', followerId.trim()),
      where('targetId', '==', targetId.trim())
    );
    const matches = await getDocs(q);
    return !matches.empty;
  } catch {
    return false;
  }
}

export async function getTargetFollowerCount(targetId: string): Promise<number> {
  if (!db || !targetId.trim()) {
    return 0;
  }

  try {
    const q = query(
      collection(db, 'follows'),
      where('targetId', '==', targetId.trim())
    );
    const agg = await getCountFromServer(q);
    return agg.data().count;
  } catch {
    try {
      const q = query(
        collection(db, 'follows'),
        where('targetId', '==', targetId.trim())
      );
      const snap = await getDocs(q);
      return snap.size;
    } catch {
      return 0;
    }
  }
}

export async function toggleFollowTarget(input: {
  followerId: string;
  targetId: string;
  ownerId: string;
  targetType: 'user' | 'store';
  targetName: string;
  targetImage?: string;
  currentlyFollowing: boolean;
}): Promise<boolean> {
  if (!db) {
    throw new Error('Service is temporarily unavailable. Please try again later.');
  }
  const cleanFollower = input.followerId.trim();
  const cleanTarget = input.targetId.trim();
  const cleanOwner = input.ownerId.trim();
  if (!cleanFollower || !cleanTarget || !cleanOwner) {
    throw new Error('Follow details are incomplete.');
  }
  if (cleanFollower === cleanOwner) {
    throw new Error('You cannot follow your own account or store.');
  }

  const docId = buildFollowDocId(cleanFollower, cleanTarget);

  try {
    if (input.currentlyFollowing) {
      const existing = await getDocs(
        query(
          collection(db, 'follows'),
          where('followerId', '==', cleanFollower),
          where('targetId', '==', cleanTarget)
        )
      );
      if (!existing.empty) {
        await Promise.all(
          existing.docs.map((d) => deleteDoc(doc(db!, 'follows', d.id)))
        );
      } else {
        await deleteDoc(doc(db, 'follows', docId));
      }
      invalidateFastCachePrefix(`buyer_dash:${cleanFollower}`);
      return false;
    }

    const payload: Record<string, unknown> = {
      followerId: cleanFollower,
      targetId: cleanTarget,
      ownerId: cleanOwner,
      targetType: input.targetType,
      targetName: input.targetName.trim() || 'Epe Seller',
      createdAt: serverTimestamp(),
    };
    if (input.targetImage?.trim()) {
      payload.targetImage = input.targetImage.trim();
    }

    await setDoc(doc(db, 'follows', docId), payload);
    invalidateFastCachePrefix(`buyer_dash:${cleanFollower}`);
    return true;
  } catch (err) {
    throw mapFollowError(err, 'Unable to update follow status.');
  }
}

export async function getUserFollows(followerId: string): Promise<FollowRecord[]> {
  if (!db || !followerId.trim()) {
    return [];
  }

  try {
    const q = query(
      collection(db, 'follows'),
      where('followerId', '==', followerId.trim())
    );
    const snap = await getDocs(q);
    return sortFollowsNewestFirst(
      snap.docs.map((docSnap) => ({
        id: docSnap.id,
        ...(docSnap.data() as Omit<FollowRecord, 'id'>),
      }))
    );
  } catch (err) {
    throw mapFollowError(err, 'Unable to load followed sellers and stores.');
  }
}
