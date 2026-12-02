import { useEffect, useState } from 'react';
import {
  collection,
  documentId,
  getDocs,
  query,
  where,
} from 'firebase/firestore';
import { db } from './firebase';
import { getUserAvatarUrl } from './authHelpers';
import {
  CACHE_HYDRATED_EVENT,
  getFastCache,
  setFastCache,
} from './fastCache';
import { warmImage } from './imageCache';
import { subscribeToCacheSyncEvents, USER_DP_TTL_MS } from './syncCache';
import { UserProfile } from '../types';

const AVATAR_CACHE_TTL_MS = USER_DP_TTL_MS;
// Store compressed Base64 avatars up to 65KB directly in localStorage so DPs paint synchronously on cold reloads
const LOCAL_STORAGE_AVATAR_MAX_CHARS = 65_000;

const memoryAvatarCache = new Map<string, string>();
const inflightRequests = new Map<string, Promise<string>>();
const subscribers = new Map<string, Set<(url: string) => void>>();

// Micro-batch queue to coalesce card avatar lookups into 1-2 Firestore `in` queries instead of N+1 getDocs
let pendingBatchUids = new Set<string>();
let pendingResolvers = new Map<string, Array<(url: string) => void>>();
let batchTimer: ReturnType<typeof setTimeout> | null = null;

function notifySubscribers(uid: string, url: string): void {
  const listeners = subscribers.get(uid);
  if (!listeners) return;
  listeners.forEach((cb) => cb(url));
}

function isPlaceholderUid(uid: string): boolean {
  return uid.startsWith('test_') || uid.startsWith('seed_');
}

function readCachedAvatarSync(uid: string): string | null {
  if (!uid || isPlaceholderUid(uid)) return null;

  if (memoryAvatarCache.has(uid)) {
    return memoryAvatarCache.get(uid) ?? null;
  }

  const dpCached = getFastCache<string>(`user_dp:${uid}`, AVATAR_CACHE_TTL_MS);
  if (typeof dpCached === 'string') {
    memoryAvatarCache.set(uid, dpCached);
    if (dpCached && !dpCached.startsWith('data:')) {
      void warmImage(dpCached);
    }
    return dpCached;
  }

  // Instant fallback from already-cached user profile or seller summary envelopes
  const profileCached =
    getFastCache<Partial<UserProfile>>(`user_profile:${uid}`, AVATAR_CACHE_TTL_MS) ||
    getFastCache<Partial<UserProfile>>(`seller_public_user:${uid}`, AVATAR_CACHE_TTL_MS);
  if (profileCached) {
    const fallbackUrl = getUserAvatarUrl(profileCached);
    if (fallbackUrl) {
      memoryAvatarCache.set(uid, fallbackUrl);
      if (!fallbackUrl.startsWith('data:')) {
        void warmImage(fallbackUrl);
      }
      return fallbackUrl;
    }
  }

  return null;
}

export function hasCachedUserProfilePic(uid?: string | null): boolean {
  const cleanUid = (uid || '').trim();
  if (!cleanUid || isPlaceholderUid(cleanUid)) return true;
  return readCachedAvatarSync(cleanUid) !== null;
}

export function primeUserProfilePic(
  uid?: string | null,
  avatarUrl?: string | null
): void {
  const cleanUid = (uid || '').trim();
  if (!cleanUid) return;
  const cleanUrl = (avatarUrl || '').trim();
  memoryAvatarCache.set(cleanUid, cleanUrl);
  if (cleanUrl && !cleanUrl.startsWith('data:')) {
    void warmImage(cleanUrl);
  }
  const isHeavyDataUri =
    cleanUrl.startsWith('data:') &&
    cleanUrl.length > LOCAL_STORAGE_AVATAR_MAX_CHARS;
  setFastCache(`user_dp:${cleanUid}`, cleanUrl, { idbOnly: isHeavyDataUri });
  notifySubscribers(cleanUid, cleanUrl);
}

export function warmUserProfilePics(
  uids: ReadonlyArray<string | undefined | null>,
  maxCount = 24
): void {
  if (typeof window === 'undefined' || uids.length === 0) return;

  let requested = 0;
  const seen = new Set<string>();
  for (const rawUid of uids) {
    if (requested >= maxCount) break;
    const cleanUid = (rawUid || '').trim();
    if (!cleanUid || seen.has(cleanUid) || isPlaceholderUid(cleanUid)) continue;
    seen.add(cleanUid);

    const existing = readCachedAvatarSync(cleanUid);
    if (existing !== null) {
      if (existing && !existing.startsWith('data:')) {
        void warmImage(existing);
      }
      continue;
    }

    requested += 1;
    void getUserProfilePic(cleanUid);
  }
}

async function flushAvatarBatch(): Promise<void> {
  const uidsToFetch = Array.from(pendingBatchUids);
  const resolversSnapshot = pendingResolvers;
  pendingBatchUids = new Set<string>();
  pendingResolvers = new Map<string, Array<(url: string) => void>>();
  batchTimer = null;

  if (uidsToFetch.length === 0) return;

  const resolveUid = (uid: string, url: string) => {
    primeUserProfilePic(uid, url);
    inflightRequests.delete(uid);
    const cbs = resolversSnapshot.get(uid);
    if (cbs) {
      cbs.forEach((cb) => cb(url));
    }
  };

  if (!db) {
    uidsToFetch.forEach((uid) => resolveUid(uid, ''));
    return;
  }

  const usersCol = collection(db, 'users');
  const chunks: string[][] = [];
  for (let i = 0; i < uidsToFetch.length; i += 30) {
    chunks.push(uidsToFetch.slice(i, i + 30));
  }

  await Promise.all(
    chunks.map(async (chunk) => {
      const unresolved = new Set(chunk);
      try {
        const snap = await getDocs(
          query(usersCol, where(documentId(), 'in', chunk))
        );
        snap.docs.forEach((docSnap) => {
          unresolved.delete(docSnap.id);
          const data = docSnap.data() as Partial<UserProfile>;
          resolveUid(docSnap.id, getUserAvatarUrl(data));
        });
      } catch {
        // Non-blocking fallback when offline or restricted
      } finally {
        unresolved.forEach((uid) => resolveUid(uid, ''));
      }
    })
  );
}

export async function getUserProfilePic(uid?: string | null): Promise<string> {
  const cleanUid = (uid || '').trim();
  if (!cleanUid || isPlaceholderUid(cleanUid)) return '';

  const cachedSync = readCachedAvatarSync(cleanUid);
  if (typeof cachedSync === 'string') {
    return cachedSync;
  }

  if (!db) {
    return '';
  }

  const existing = inflightRequests.get(cleanUid);
  if (existing) {
    return existing;
  }

  const promise = new Promise<string>((resolve) => {
    const list = pendingResolvers.get(cleanUid) || [];
    list.push(resolve);
    pendingResolvers.set(cleanUid, list);
    pendingBatchUids.add(cleanUid);

    if (!batchTimer) {
      batchTimer = setTimeout(() => {
        void flushAvatarBatch();
      }, 10);
    }
  });

  inflightRequests.set(cleanUid, promise);
  return promise;
}

export function useUserProfilePic(
  uid?: string | null,
  snapshotPic?: string | null
): string {
  const cleanSnapshot = (snapshotPic || '').trim();
  const cleanUid = (uid || '').trim();

  const [resolvedUrl, setResolvedUrl] = useState<string>(() => {
    if (cleanUid) {
      const syncCached = readCachedAvatarSync(cleanUid);
      if (syncCached) {
        return syncCached;
      }
    }
    if (cleanSnapshot && !cleanSnapshot.startsWith('data:')) {
      void warmImage(cleanSnapshot);
    }
    return cleanSnapshot;
  });

  useEffect(() => {
    if (!cleanUid || isPlaceholderUid(cleanUid)) {
      if (cleanSnapshot && !cleanSnapshot.startsWith('data:')) {
        void warmImage(cleanSnapshot);
      }
      setResolvedUrl(cleanSnapshot);
      return;
    }

    let listeners = subscribers.get(cleanUid);
    if (!listeners) {
      listeners = new Set();
      subscribers.set(cleanUid, listeners);
    }
    const listener = (nextUrl: string) => {
      setResolvedUrl(nextUrl || cleanSnapshot);
    };
    listeners.add(listener);

    let active = true;
    const syncCached = readCachedAvatarSync(cleanUid);
    if (syncCached !== null) {
      setResolvedUrl(syncCached || cleanSnapshot);
    } else {
      if (cleanSnapshot) {
        if (!cleanSnapshot.startsWith('data:')) {
          void warmImage(cleanSnapshot);
        }
        setResolvedUrl(cleanSnapshot);
      }
      void getUserProfilePic(cleanUid).then((url) => {
        if (active) {
          setResolvedUrl(url || cleanSnapshot);
        }
      });
    }

    const handleHydrated = () => {
      const hydrated = readCachedAvatarSync(cleanUid);
      if (hydrated && active) {
        setResolvedUrl(hydrated);
      }
    };
    if (typeof window !== 'undefined') {
      window.addEventListener(CACHE_HYDRATED_EVENT, handleHydrated);
    }

    return () => {
      active = false;
      listeners?.delete(listener);
      if (typeof window !== 'undefined') {
        window.removeEventListener(CACHE_HYDRATED_EVENT, handleHydrated);
      }
    };
  }, [cleanUid, cleanSnapshot]);

  return resolvedUrl || cleanSnapshot;
}

if (typeof window !== 'undefined') {
  subscribeToCacheSyncEvents((event) => {
    if (event.type === 'avatar-updated' && event.uid) {
      primeUserProfilePic(event.uid, event.url);
    }
  });
}
