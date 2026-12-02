import {
  collection,
  deleteDoc,
  doc,
  FirestoreError,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db } from './firebase';
import {
  getFastCacheEnvelope,
  invalidateFastCachePrefix,
  setFastCache,
} from './fastCache';
import { getTimestampMillis } from './homeHelpers';
import { AccountType, DeliveryRider, DeliveryVehicleType } from '../types';

const RIDERS_CACHE_KEY = 'delivery_riders:approved';
const RIDERS_FRESH_MS = 60 * 1000;

function mapDeliveryError(err: unknown, fallback: string): Error {
  const firestoreErr = err as FirestoreError;
  if (firestoreErr?.code === 'unavailable') {
    return new Error(
      'Could not reach the delivery directory. Check your internet connection.'
    );
  }
  if (firestoreErr?.code === 'permission-denied') {
    return new Error('You do not have permission to update this rider profile.');
  }
  if (err instanceof Error && err.message) {
    return err;
  }
  return new Error(fallback);
}

export async function fetchApprovedDeliveryRiders(options?: {
  force?: boolean;
}): Promise<DeliveryRider[]> {
  if (!options?.force) {
    const cached = getFastCacheEnvelope<DeliveryRider[]>(
      RIDERS_CACHE_KEY,
      RIDERS_FRESH_MS
    );
    if (cached) return cached.data;
  }

  if (!db) {
    return [];
  }

  try {
    const q = query(
      collection(db, 'delivery_riders'),
      where('isApproved', '==', true)
    );
    const snap = await getDocs(q);
    const rows = snap.docs
      .map((docSnap) => ({
        id: docSnap.id,
        ...(docSnap.data() as Omit<DeliveryRider, 'id'>),
      }))
      .filter((r) => r.isApproved === true && r.isActive !== false)
      .sort((a, b) => {
        if (a.isAvailable !== b.isAvailable) {
          return a.isAvailable ? -1 : 1;
        }
        return getTimestampMillis(b.createdAt) - getTimestampMillis(a.createdAt);
      });
    setFastCache(RIDERS_CACHE_KEY, rows, { idbOnly: true });
    return rows;
  } catch (err) {
    const stale = getFastCacheEnvelope<DeliveryRider[]>(RIDERS_CACHE_KEY, 0);
    if (stale) return stale.data;
    throw mapDeliveryError(err, 'Unable to load Epe delivery riders.');
  }
}

export async function getUserDeliveryRiderProfile(
  userId: string
): Promise<DeliveryRider | null> {
  if (!db || !userId.trim()) {
    return null;
  }

  try {
    const direct = await getDoc(doc(db, 'delivery_riders', userId.trim()));
    if (direct.exists()) {
      return {
        id: direct.id,
        ...(direct.data() as Omit<DeliveryRider, 'id'>),
      };
    }

    const q = query(
      collection(db, 'delivery_riders'),
      where('userId', '==', userId.trim())
    );
    const snap = await getDocs(q);
    if (snap.empty) return null;
    const first = snap.docs[0];
    return {
      id: first.id,
      ...(first.data() as Omit<DeliveryRider, 'id'>),
    };
  } catch (err) {
    throw mapDeliveryError(err, 'Unable to load your rider profile.');
  }
}

export async function saveDeliveryRiderProfile(input: {
  existingRiderId?: string;
  userId: string;
  fullName: string;
  phone: string;
  zones: string[];
  vehicleType: DeliveryVehicleType;
  baseFeeFrom?: number;
  notes?: string;
  isAvailable: boolean;
  isApproved: boolean;
  userSnapshot?: {
    fullName: string;
    isVerified: boolean;
    profilePic?: string;
    accountType?: AccountType;
    campus?: string;
  };
}): Promise<string> {
  if (!db) {
    throw new Error('Service is temporarily unavailable. Please try again later.');
  }

  const riderId = (input.existingRiderId || input.userId).trim();
  const ref = doc(db, 'delivery_riders', riderId);

  const payload: Record<string, unknown> = {
    userId: input.userId.trim(),
    fullName: input.fullName.trim(),
    phone: input.phone.trim(),
    zones: input.zones,
    vehicleType: input.vehicleType,
    isAvailable: input.isAvailable,
    isApproved: input.isApproved === true,
    isActive: true,
    updatedAt: serverTimestamp(),
  };

  if (
    typeof input.baseFeeFrom === 'number' &&
    Number.isFinite(input.baseFeeFrom) &&
    input.baseFeeFrom > 0
  ) {
    payload.baseFeeFrom = Math.round(input.baseFeeFrom);
  }
  if (input.notes?.trim()) {
    payload.notes = input.notes.trim();
  }
  if (input.userSnapshot) {
    payload.userSnapshot = input.userSnapshot;
  }

  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await updateDoc(ref, payload);
    } else {
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
      });
    }
    invalidateFastCachePrefix('delivery_riders');
    return riderId;
  } catch (err) {
    throw mapDeliveryError(err, 'Failed to save your rider profile.');
  }
}

export async function toggleRiderAvailability(
  riderId: string,
  nextAvailable: boolean
): Promise<void> {
  if (!db || !riderId.trim()) return;
  try {
    await updateDoc(doc(db, 'delivery_riders', riderId.trim()), {
      isAvailable: nextAvailable,
      isActive: true,
      updatedAt: serverTimestamp(),
    });
    invalidateFastCachePrefix('delivery_riders');
  } catch (err) {
    throw mapDeliveryError(err, 'Failed to update rider availability.');
  }
}

export async function deleteDeliveryRider(riderId: string): Promise<void> {
  if (!db || !riderId.trim()) return;
  try {
    await deleteDoc(doc(db, 'delivery_riders', riderId.trim()));
    invalidateFastCachePrefix('delivery_riders');
  } catch (err) {
    throw mapDeliveryError(err, 'Failed to delete rider profile.');
  }
}
