import {
  collection,
  deleteDoc,
  doc,
  FirestoreError,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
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
import { getProductLocationLabel, getProductPriceDisplay } from './marketplaceHelpers';
import { sanitizePublicAccommodation } from './accommodationHelpers';
import { buildPromoApprovedNotification } from './notificationHelpers';
import { createNotification } from './notificationService';
import {
  FeaturedDealItem,
  isFeaturedCurrentlyActive,
  mapPromoTargetCollection,
} from './promoHelpers';
import { broadcastCacheSyncEvent, invalidatePublicFeedCaches } from './syncCache';
import {
  Accommodation,
  Product,
  PromoPackageDays,
  PromoRequest,
  PromoTargetType,
  Store,
} from '../types';

const FEATURED_CACHE_KEY = 'featured_deals:active';
const FEATURED_FRESH_MS = 60 * 1000;

function mapPromoError(err: unknown, fallback: string): Error {
  const firestoreErr = err as FirestoreError;
  if (firestoreErr?.code === 'unavailable') {
    return new Error(
      'Could not reach promotions service. Check your internet connection.'
    );
  }
  if (firestoreErr?.code === 'permission-denied') {
    return new Error('You do not have permission for this promotion action.');
  }
  if (err instanceof Error && err.message) {
    return err;
  }
  return new Error(fallback);
}

export async function submitPromoRequest(input: {
  sellerId: string;
  sellerName: string;
  targetId: string;
  targetType: PromoTargetType;
  targetTitle: string;
  targetImage?: string;
  packageDays: PromoPackageDays;
  priceNaira: number;
  note?: string;
}): Promise<string> {
  if (!db) {
    throw new Error('Service is temporarily unavailable. Please try again later.');
  }

  const colRef = collection(db, 'promo_requests');
  const newRef = doc(colRef);
  const payload: Record<string, unknown> = {
    sellerId: input.sellerId.trim(),
    sellerName: input.sellerName.trim() || 'Verified Seller',
    targetId: input.targetId.trim(),
    targetType: input.targetType,
    targetTitle: input.targetTitle.trim(),
    packageDays: input.packageDays,
    priceNaira: Math.max(0, Math.round(input.priceNaira)),
    status: 'pending',
    createdAt: serverTimestamp(),
  };
  if (input.targetImage?.trim()) {
    payload.targetImage = input.targetImage.trim();
  }
  if (input.note?.trim()) {
    payload.note = input.note.trim();
  }

  try {
    await setDoc(newRef, payload);
    invalidateFastCachePrefix(`seller_promos:${input.sellerId}`);
    return newRef.id;
  } catch (err) {
    throw mapPromoError(err, 'Unable to submit featured promotion request.');
  }
}

export async function getSellerPromoRequests(
  sellerId: string
): Promise<PromoRequest[]> {
  if (!db || !sellerId.trim()) return [];

  try {
    const q = query(
      collection(db, 'promo_requests'),
      where('sellerId', '==', sellerId.trim())
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((docSnap) => ({
        id: docSnap.id,
        ...(docSnap.data() as Omit<PromoRequest, 'id'>),
      }))
      .sort(
        (a, b) => getTimestampMillis(b.createdAt) - getTimestampMillis(a.createdAt)
      );
  } catch (err) {
    throw mapPromoError(err, 'Unable to load your promotion requests.');
  }
}

export async function cancelPendingPromoRequest(requestId: string): Promise<void> {
  if (!db || !requestId.trim()) return;
  try {
    await deleteDoc(doc(db, 'promo_requests', requestId.trim()));
  } catch (err) {
    throw mapPromoError(err, 'Failed to cancel promotion request.');
  }
}

export async function getAllPromoRequests(): Promise<PromoRequest[]> {
  if (!db) return [];
  try {
    const q = query(
      collection(db, 'promo_requests'),
      orderBy('createdAt', 'desc'),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => ({
      id: docSnap.id,
      ...(docSnap.data() as Omit<PromoRequest, 'id'>),
    }));
  } catch (err) {
    const firestoreErr = err as FirestoreError;
    if (firestoreErr?.code === 'failed-precondition') {
      const snap = await getDocs(collection(db, 'promo_requests'));
      return snap.docs
        .map((docSnap) => ({
          id: docSnap.id,
          ...(docSnap.data() as Omit<PromoRequest, 'id'>),
        }))
        .sort(
          (a, b) => getTimestampMillis(b.createdAt) - getTimestampMillis(a.createdAt)
        );
    }
    throw mapPromoError(err, 'Unable to load promo requests.');
  }
}

export async function approvePromoRequest(
  request: PromoRequest,
  adminEmail?: string | null
): Promise<void> {
  if (!db) {
    throw new Error('Service is temporarily unavailable. Please try again later.');
  }
  if (!request.id || !request.targetId) {
    throw new Error('Promo request details are incomplete.');
  }

  const nowMs = Date.now();
  const featuredUntil = Timestamp.fromMillis(
    nowMs + request.packageDays * 24 * 60 * 60 * 1000
  );
  const targetCol = mapPromoTargetCollection(request.targetType);

  try {
    await updateDoc(doc(db, targetCol, request.targetId), {
      isFeatured: true,
      featuredUntil,
      isApproved: true,
      isActive: true,
      updatedAt: serverTimestamp(),
    });

    await updateDoc(doc(db, 'promo_requests', request.id), {
      status: 'approved',
      featuredUntil,
      reviewedAt: serverTimestamp(),
      reviewedBy: adminEmail || 'Admin',
    });

    invalidateFastCachePrefix('featured_deals');
    invalidatePublicFeedCaches({
      productId: targetCol === 'products' ? request.targetId : undefined,
      storeId: targetCol === 'stores' ? request.targetId : undefined,
      accommodationId:
        targetCol === 'accommodations' ? request.targetId : undefined,
      sellerId: request.sellerId,
    });
    broadcastCacheSyncEvent({ type: 'updated', id: request.targetId });

    if (request.sellerId) {
      try {
        await createNotification(
          buildPromoApprovedNotification(
            request.sellerId,
            request.targetTitle,
            request.packageDays,
            '/dashboard/seller'
          )
        );
      } catch (notifErr) {
        console.warn('Promo approval notification skipped:', notifErr);
      }
    }
  } catch (err) {
    throw mapPromoError(err, 'Failed to approve and feature listing.');
  }
}

export async function rejectPromoRequest(
  requestId: string,
  adminEmail?: string | null
): Promise<void> {
  if (!db || !requestId.trim()) return;
  try {
    await updateDoc(doc(db, 'promo_requests', requestId.trim()), {
      status: 'rejected',
      reviewedAt: serverTimestamp(),
      reviewedBy: adminEmail || 'Admin',
    });
  } catch (err) {
    throw mapPromoError(err, 'Failed to reject promotion request.');
  }
}

export async function unfeaturePromotedTarget(input: {
  targetId: string;
  targetType: PromoTargetType;
  promoRequestId?: string;
}): Promise<void> {
  if (!db || !input.targetId.trim()) return;
  const targetCol = mapPromoTargetCollection(input.targetType);

  try {
    await updateDoc(doc(db, targetCol, input.targetId.trim()), {
      isFeatured: false,
      updatedAt: serverTimestamp(),
    });

    if (input.promoRequestId?.trim()) {
      await updateDoc(doc(db, 'promo_requests', input.promoRequestId.trim()), {
        status: 'expired',
      });
    }

    invalidateFastCachePrefix('featured_deals');
    invalidatePublicFeedCaches({
      productId: targetCol === 'products' ? input.targetId : undefined,
      storeId: targetCol === 'stores' ? input.targetId : undefined,
      accommodationId:
        targetCol === 'accommodations' ? input.targetId : undefined,
    });
    broadcastCacheSyncEvent({ type: 'updated', id: input.targetId });
  } catch (err) {
    throw mapPromoError(err, 'Failed to unfeature item.');
  }
}

export async function fetchActiveFeaturedDeals(options?: {
  force?: boolean;
}): Promise<FeaturedDealItem[]> {
  if (!options?.force) {
    const cached = getFastCacheEnvelope<FeaturedDealItem[]>(
      FEATURED_CACHE_KEY,
      FEATURED_FRESH_MS
    );
    if (cached) return cached.data;
  }

  if (!db) {
    return [];
  }

  const nowMs = Date.now();
  const deals: FeaturedDealItem[] = [];

  try {
    const [prodSnap, storeSnap, accSnap] = await Promise.all([
      getDocs(
        query(
          collection(db, 'products'),
          where('isApproved', '==', true),
          where('isFeatured', '==', true),
          limit(15)
        )
      ),
      getDocs(
        query(
          collection(db, 'stores'),
          where('isApproved', '==', true),
          where('isFeatured', '==', true),
          limit(10)
        )
      ),
      getDocs(
        query(
          collection(db, 'accommodations'),
          where('isApproved', '==', true),
          where('isFeatured', '==', true),
          limit(10)
        )
      ),
    ]);

    prodSnap.docs.forEach((docSnap) => {
      const product: Product = {
        id: docSnap.id,
        ...(docSnap.data() as Omit<Product, 'id'>),
      };
      if (isFeaturedCurrentlyActive(product, nowMs)) {
        deals.push({
          kind: 'product',
          id: product.id || docSnap.id,
          title: product.title,
          subtitle: getProductPriceDisplay(product).text,
          image: product.images?.[0],
          locationLabel: getProductLocationLabel(product),
          href: `/marketplace/${product.id || docSnap.id}`,
          featuredUntil: product.featuredUntil,
          product,
        });
      }
    });

    storeSnap.docs.forEach((docSnap) => {
      const store: Store = {
        id: docSnap.id,
        ...(docSnap.data() as Omit<Store, 'id'>),
      };
      if (isFeaturedCurrentlyActive(store, nowMs)) {
        deals.push({
          kind: 'store',
          id: store.id || docSnap.id,
          title: store.name,
          subtitle: store.category || 'Campus Store',
          image: store.images?.[0] || store.logoUrl,
          locationLabel: store.locationName || 'Epe Campus',
          href: `/store/${store.id || docSnap.id}`,
          featuredUntil: store.featuredUntil,
          store,
        });
      }
    });

    accSnap.docs.forEach((docSnap) => {
      const acc = sanitizePublicAccommodation({
        id: docSnap.id,
        ...(docSnap.data() as Omit<Accommodation, 'id'>),
      });
      if (isFeaturedCurrentlyActive(acc, nowMs)) {
        deals.push({
          kind: 'accommodation',
          id: acc.id || docSnap.id,
          title: acc.title,
          subtitle: `₦${Math.round(acc.rentPrice || 0).toLocaleString('en-NG')} / yr`,
          image: acc.images?.[0],
          locationLabel: acc.generalLocation || 'Epe Campus Area',
          href: `/accommodation/${acc.id || docSnap.id}`,
          featuredUntil: acc.featuredUntil,
          accommodation: acc,
        });
      }
    });

    const sorted = deals.sort(
      (a, b) =>
        getTimestampMillis(b.featuredUntil) - getTimestampMillis(a.featuredUntil)
    );
    setFastCache(FEATURED_CACHE_KEY, sorted, { idbOnly: true });
    return sorted;
  } catch (err) {
    const stale = getFastCacheEnvelope<FeaturedDealItem[]>(FEATURED_CACHE_KEY, 0);
    if (stale) return stale.data;
    console.warn('Unable to load featured deals:', err);
    return [];
  }
}
