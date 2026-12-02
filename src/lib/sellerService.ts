import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  FirestoreError,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db } from './firebase';
import {
  notifyPriceDropWatchers,
  notifyRestockWatchers,
} from './alertTriggerService';
import { getUserAvatarUrl } from './authHelpers';
import {
  getFastCacheEnvelope,
  invalidateFastCachePrefix,
  setFastCache,
} from './fastCache';
import { runDeduplicatedQuery } from './firestoreQueryCache';
import { getTimestampMillis } from './homeHelpers';
import { warmImages } from './imageCache';
import {
  getProductLocationLabel,
  getProductPriceDisplay,
} from './marketplaceHelpers';
import { getUserStores } from './storeService';
import {
  broadcastCacheSyncEvent,
  DETAIL_FRESH_MS,
  invalidatePublicFeedCaches,
  primeProductIntoCache,
  pruneDeletedIdsFromAllCaches,
} from './syncCache';
import { primeUserProfilePic } from './userAvatarCache';
import {
  accommodationToUnifiedSellerListing,
  buildEditedListingUpdatePayload,
  computeNextSoldOneUpdate,
  computeNextToggleActiveUpdate,
  EditListingInput,
  isServiceAd,
  productToUnifiedSellerListing,
  roommateToUnifiedSellerListing,
  SellerCollectionName,
  storeToUnifiedSellerListing,
  UnifiedSellerListing,
} from './sellerHelpers';
import {
  Accommodation,
  Enquiry,
  Product,
  RoommateRequest,
  UserProfile,
} from '../types';

function mapFirestoreError(err: unknown, fallbackMessage: string): Error {
  const firestoreErr = err as FirestoreError;
  if (firestoreErr?.code === 'unavailable') {
    return new Error(
      'Could not reach the marketplace database. Check your internet connection and try again.'
    );
  }
  if (firestoreErr?.code === 'permission-denied') {
    return new Error(
      'You do not have permission to modify this listing.'
    );
  }
  if (err instanceof Error && err.message) {
    return err;
  }
  return new Error(fallbackMessage);
}

/**
 * Fetches all listings belonging to a seller ordered by createdAt descending.
 * Falls back cleanly to client-side timestamp sorting if the composite index
 * (sellerId ASC, createdAt DESC) has not yet been created in Firestore.
 */
export async function getSellerListings(sellerId: string): Promise<Product[]> {
  if (!db || !sellerId.trim()) {
    return [];
  }

  const colRef = collection(db, 'products');

  try {
    const q = query(
      colRef,
      where('sellerId', '==', sellerId),
      orderBy('createdAt', 'desc')
    );
    const snapshot = await getDocs(q);
    return snapshot.docs.map((docSnap) => ({
      id: docSnap.id,
      ...(docSnap.data() as Omit<Product, 'id'>),
    }));
  } catch (err) {
    const firestoreErr = err as FirestoreError;
    if (firestoreErr?.code === 'failed-precondition') {
      console.warn(
        'Firestore composite index required on collection "products": (sellerId ASC, createdAt DESC). Check firestore.indexes.json.',
        firestoreErr.message
      );
      const fallbackQ = query(colRef, where('sellerId', '==', sellerId));
      const snapshot = await getDocs(fallbackQ);
      return snapshot.docs
        .map((docSnap) => ({
          id: docSnap.id,
          ...(docSnap.data() as Omit<Product, 'id'>),
        }))
        .sort(
          (a, b) => getTimestampMillis(b.createdAt) - getTimestampMillis(a.createdAt)
        );
    }
    throw mapFirestoreError(err, 'Failed to load your listings.');
  }
}

export async function getUserAccommodations(
  ownerId: string
): Promise<Accommodation[]> {
  if (!db || !ownerId.trim()) {
    return [];
  }

  const colRef = collection(db, 'accommodations');

  try {
    const q = query(
      colRef,
      where('ownerId', '==', ownerId),
      orderBy('createdAt', 'desc')
    );
    const snapshot = await getDocs(q);
    return snapshot.docs.map((docSnap) => ({
      id: docSnap.id,
      ...(docSnap.data() as Omit<Accommodation, 'id'>),
    }));
  } catch (err) {
    const firestoreErr = err as FirestoreError;
    if (firestoreErr?.code === 'failed-precondition') {
      const fallbackQ = query(colRef, where('ownerId', '==', ownerId));
      const snapshot = await getDocs(fallbackQ);
      return snapshot.docs
        .map((docSnap) => ({
          id: docSnap.id,
          ...(docSnap.data() as Omit<Accommodation, 'id'>),
        }))
        .sort(
          (a, b) => getTimestampMillis(b.createdAt) - getTimestampMillis(a.createdAt)
        );
    }
    throw mapFirestoreError(err, 'Failed to load your accommodation listings.');
  }
}

export async function getUserRoommateRequests(
  userId: string
): Promise<RoommateRequest[]> {
  if (!db || !userId.trim()) {
    return [];
  }

  const colRef = collection(db, 'roommate_requests');

  try {
    const q = query(
      colRef,
      where('userId', '==', userId),
      orderBy('createdAt', 'desc')
    );
    const snapshot = await getDocs(q);
    return snapshot.docs.map((docSnap) => {
      const data = docSnap.data() as Partial<RoommateRequest>;
      return {
        id: docSnap.id,
        ...(data as Omit<RoommateRequest, 'id'>),
        images: Array.isArray(data.images) ? data.images : [],
      };
    });
  } catch (err) {
    const firestoreErr = err as FirestoreError;
    if (firestoreErr?.code === 'failed-precondition') {
      const fallbackQ = query(colRef, where('userId', '==', userId));
      const snapshot = await getDocs(fallbackQ);
      return snapshot.docs
        .map((docSnap) => {
          const data = docSnap.data() as Partial<RoommateRequest>;
          return {
            id: docSnap.id,
            ...(data as Omit<RoommateRequest, 'id'>),
            images: Array.isArray(data.images) ? data.images : [],
          };
        })
        .sort(
          (a, b) => getTimestampMillis(b.createdAt) - getTimestampMillis(a.createdAt)
        );
    }
    throw mapFirestoreError(err, 'Failed to load your roommate requests.');
  }
}

/**
 * Fetches ALL user listings across all 4 Epe Market Plug modules:
 * 1) products (Items & Services where sellerId == uid)
 * 2) accommodations (where ownerId == uid)
 * 3) roommate_requests (where userId == uid)
 * 4) stores (where ownerId == uid)
 */
export async function getAllSellerDashboardItems(
  uid: string
): Promise<UnifiedSellerListing[]> {
  if (!db || !uid.trim()) {
    return [];
  }

  const [products, accommodations, roommates, stores] = await Promise.all([
    getSellerListings(uid),
    getUserAccommodations(uid),
    getUserRoommateRequests(uid),
    getUserStores(uid),
  ]);

  const unified: UnifiedSellerListing[] = [
    ...products.map((product) =>
      productToUnifiedSellerListing(
        product,
        getProductPriceDisplay(product).text,
        getProductLocationLabel(product)
      )
    ),
    ...accommodations.map((acc) => accommodationToUnifiedSellerListing(acc)),
    ...roommates.map((req) => roommateToUnifiedSellerListing(req)),
    ...stores.map((store) => storeToUnifiedSellerListing(store)),
  ];

  return unified.sort(
    (a, b) => getTimestampMillis(b.createdAt) - getTimestampMillis(a.createdAt)
  );
}

export async function markSellerListingSoldOne(
  listing: Product
): Promise<{ quantity: number; status: Product['status']; isActive: boolean }> {
  if (!db) {
    throw new Error('Service is temporarily unavailable. Please try again later.');
  }
  if (!listing.id) {
    throw new Error('Listing ID is missing.');
  }
  if (isServiceAd(listing)) {
    throw new Error('Stock quantity is only tracked for physical items.');
  }

  const nextState = computeNextSoldOneUpdate(listing);

  try {
    await updateDoc(doc(db, 'products', listing.id), {
      quantity: nextState.quantity,
      status: nextState.status,
      isActive: nextState.isActive,
    });
    invalidateFastCachePrefix('home_');
    invalidateFastCachePrefix('mkt_');
    invalidateFastCachePrefix('services_');
    invalidateFastCachePrefix('featured_deals');
    invalidateFastCachePrefix('seller_dash:');
    invalidateFastCachePrefix(`product:${listing.id}`);
    if (nextState.isActive === false) {
      pruneDeletedIdsFromAllCaches('product', [listing.id]);
      broadcastCacheSyncEvent({
        type: 'removed',
        entityKind: 'product',
        ids: [listing.id],
      });
    } else {
      broadcastCacheSyncEvent({
        type: 'updated',
        entityKind: 'product',
        id: listing.id,
      });
    }
    return nextState;
  } catch (err) {
    throw mapFirestoreError(err, 'Failed to update stock count.');
  }
}

export async function toggleSellerListingActive(
  listing: Product,
  nextActive: boolean
): Promise<{ isActive: boolean; status: Product['status'] }> {
  if (!db) {
    throw new Error('Service is temporarily unavailable. Please try again later.');
  }
  if (!listing.id) {
    throw new Error('Listing ID is missing.');
  }

  const nextState = computeNextToggleActiveUpdate(listing, nextActive);

  try {
    await updateDoc(doc(db, 'products', listing.id), {
      isActive: nextState.isActive,
      status: nextState.status,
    });
    invalidateFastCachePrefix('home_');
    invalidateFastCachePrefix('mkt_');
    invalidateFastCachePrefix('services_');
    invalidateFastCachePrefix('featured_deals');
    invalidateFastCachePrefix('seller_dash:');
    invalidateFastCachePrefix(`product:${listing.id}`);
    if (!nextState.isActive) {
      pruneDeletedIdsFromAllCaches('product', [listing.id]);
      broadcastCacheSyncEvent({
        type: 'removed',
        entityKind: 'product',
        ids: [listing.id],
      });
    } else {
      broadcastCacheSyncEvent({
        type: 'updated',
        entityKind: 'product',
        id: listing.id,
      });
    }
    return nextState;
  } catch (err) {
    throw mapFirestoreError(err, 'Failed to update listing visibility.');
  }
}

export async function deleteSellerListing(productId: string): Promise<void> {
  if (!db) {
    throw new Error('Service is temporarily unavailable. Please try again later.');
  }
  if (!productId.trim()) {
    throw new Error('Listing ID is missing.');
  }

  try {
    await deleteDoc(doc(db, 'products', productId));
    invalidateFastCachePrefix('home_');
    invalidateFastCachePrefix('mkt_');
    invalidateFastCachePrefix('services_');
    invalidateFastCachePrefix('featured_deals');
    invalidateFastCachePrefix('seller_dash:');
    invalidateFastCachePrefix(`product:${productId}`);
    pruneDeletedIdsFromAllCaches('product', [productId]);
    pruneDeletedIdsFromAllCaches('legacyService', [productId]);
    broadcastCacheSyncEvent({
      type: 'removed',
      entityKind: 'product',
      ids: [productId],
    });
  } catch (err) {
    throw mapFirestoreError(err, 'Failed to delete listing.');
  }
}

export async function deleteUnifiedSellerListing(
  id: string,
  collectionName: SellerCollectionName
): Promise<void> {
  if (!db) {
    throw new Error('Service is temporarily unavailable. Please try again later.');
  }
  if (!id.trim()) {
    throw new Error('Listing ID is missing.');
  }

  try {
    await deleteDoc(doc(db, collectionName, id));
    invalidateFastCachePrefix('home_');
    invalidateFastCachePrefix('mkt_');
    invalidateFastCachePrefix('services_');
    invalidateFastCachePrefix('accommodations_');
    invalidateFastCachePrefix('roommates_');
    invalidateFastCachePrefix('approved_stores');
    invalidateFastCachePrefix('featured_deals');
    invalidateFastCachePrefix('seller_dash:');
    const entityKind =
      collectionName === 'stores'
        ? 'store'
        : collectionName === 'accommodations'
          ? 'accommodation'
          : collectionName === 'roommate_requests'
            ? 'roommate'
            : 'product';
    pruneDeletedIdsFromAllCaches(entityKind, [id]);
    broadcastCacheSyncEvent({
      type: 'removed',
      entityKind,
      ids: [id],
    });
  } catch (err) {
    throw mapFirestoreError(err, 'Failed to delete item.');
  }
}

export interface ListingEditAlertContext {
  sellerId: string;
  previousPrice?: number;
  previousQuantity?: number;
  previousStatus?: string;
}

export async function updateSellerListing(
  productId: string,
  input: EditListingInput,
  alertContext?: ListingEditAlertContext
): Promise<void> {
  if (!db) {
    throw new Error('Service is temporarily unavailable. Please try again later.');
  }
  if (!productId.trim()) {
    throw new Error('Listing ID is missing.');
  }

  const payload = buildEditedListingUpdatePayload(input);
  // Ensure price field is cleanly removed if switched to 'contact'
  if (payload.priceType === 'contact') {
    payload.price = deleteField();
  }
  // Remove physical location coordinates and shop hours if switched to 'online'
  if (payload.locationType === 'online') {
    payload.latitude = deleteField();
    payload.longitude = deleteField();
    payload.landmark = deleteField();
    payload.openingHours = deleteField();
    payload.openingTimeStart = deleteField();
    payload.openingTimeEnd = deleteField();
    if (input.adType === 'item') {
      payload.locationName = 'Online / Delivery';
    }
  }
  // Verified sellers auto-approve edits; unverified sellers reset to pending admin re-approval
  payload.isApproved = input.isApproved === true;
  payload.updatedAt = serverTimestamp();

  try {
    await updateDoc(doc(db, 'products', productId), payload);
    invalidateFastCachePrefix('home_');
    invalidateFastCachePrefix('mkt_');
    invalidateFastCachePrefix('services_');
    invalidateFastCachePrefix('featured_deals');
    invalidateFastCachePrefix('seller_dash:');
    invalidateFastCachePrefix(`product:${productId}`);
    if (input.isApproved !== true) {
      pruneDeletedIdsFromAllCaches('product', [productId]);
      broadcastCacheSyncEvent({
        type: 'removed',
        entityKind: 'product',
        ids: [productId],
      });
    } else {
      broadcastCacheSyncEvent({
        type: 'updated',
        entityKind: 'product',
        id: productId,
      });
    }

    if (input.isApproved === true && alertContext?.sellerId) {
      if (
        typeof alertContext.previousPrice === 'number' &&
        typeof input.price === 'number' &&
        input.price > 0 &&
        input.price < alertContext.previousPrice
      ) {
        void notifyPriceDropWatchers({
          listingId: productId,
          listingTitle: input.title,
          sellerId: alertContext.sellerId,
          oldPrice: alertContext.previousPrice,
          newPrice: input.price,
        });
      }

      const wasOutOfStock =
        alertContext.previousStatus === 'sold' ||
        (typeof alertContext.previousQuantity === 'number' &&
          alertContext.previousQuantity <= 0);
      const isNowInStock =
        input.adType === 'item' &&
        typeof input.quantity === 'number' &&
        input.quantity > 0;
      if (wasOutOfStock && isNowInStock) {
        void notifyRestockWatchers({
          listingId: productId,
          listingTitle: input.title,
          sellerId: alertContext.sellerId,
          link: `/marketplace/${productId}`,
        });
      }
    }
  } catch (err) {
    throw mapFirestoreError(err, 'Failed to save listing updates.');
  }
}

export async function relistUnifiedSellerListing(
  item: UnifiedSellerListing,
  sellerId: string,
  isApproved: boolean
): Promise<void> {
  if (!db) {
    throw new Error('Service is temporarily unavailable. Please try again later.');
  }
  if (!item.id) {
    throw new Error('Listing ID is missing.');
  }

  const updates: Record<string, unknown> = {
    status: 'active',
    isActive: true,
    isApproved: isApproved === true,
    updatedAt: serverTimestamp(),
  };

  if (item.collectionName === 'products' && item._type === 'item') {
    updates.quantity =
      typeof item.quantity === 'number' && item.quantity > 0 ? item.quantity : 1;
  }

  try {
    await updateDoc(doc(db, item.collectionName, item.id), updates);
    invalidatePublicFeedCaches({
      productId: item.collectionName === 'products' ? item.id : undefined,
      storeId: item.collectionName === 'stores' ? item.id : undefined,
      accommodationId:
        item.collectionName === 'accommodations' ? item.id : undefined,
      sellerId,
    });
    invalidateFastCachePrefix('seller_dash:');
    invalidateFastCachePrefix('featured_deals');
    const relistEntityKind =
      item.collectionName === 'stores'
        ? 'store'
        : item.collectionName === 'accommodations'
          ? 'accommodation'
          : item.collectionName === 'roommate_requests'
            ? 'roommate'
            : 'product';
    if (isApproved === true) {
      broadcastCacheSyncEvent({
        type: 'updated',
        entityKind: relistEntityKind,
        id: item.id,
      });
    }

    if (
      isApproved &&
      item.collectionName === 'products' &&
      (item.status === 'sold' || (typeof item.quantity === 'number' && item.quantity <= 0))
    ) {
      void notifyRestockWatchers({
        listingId: item.id,
        listingTitle: item.title,
        sellerId,
        link: item.detailPath,
      });
    }
  } catch (err) {
    throw mapFirestoreError(err, 'Unable to relist this item right now.');
  }
}

export async function getSellerEnquiries(
  sellerId: string,
  maxItems = 50
): Promise<Enquiry[]> {
  if (!db || !sellerId.trim()) return [];

  const colRef = collection(db, 'enquiries');
  try {
    const q = query(
      colRef,
      where('sellerId', '==', sellerId.trim()),
      orderBy('createdAt', 'desc'),
      limit(maxItems)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<Enquiry, 'id'>),
    }));
  } catch (err) {
    const firestoreErr = err as FirestoreError;
    if (firestoreErr?.code === 'failed-precondition') {
      const snap = await getDocs(
        query(colRef, where('sellerId', '==', sellerId.trim()))
      );
      return snap.docs
        .map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Enquiry, 'id'>),
        }))
        .sort(
          (a, b) => getTimestampMillis(b.createdAt) - getTimestampMillis(a.createdAt)
        )
        .slice(0, maxItems);
    }
    return [];
  }
}

export async function getPublicUserProfile(
  uid: string,
  options?: { force?: boolean }
): Promise<UserProfile | null> {
  const cleanUid = uid.trim();
  if (!cleanUid) {
    return null;
  }

  const cacheKey = `seller_public_user:${cleanUid}`;
  if (!options?.force) {
    const cached = getFastCacheEnvelope<UserProfile>(cacheKey, DETAIL_FRESH_MS);
    if (cached) {
      return cached.data;
    }
  }

  if (!db) {
    return null;
  }

  return runDeduplicatedQuery(`public_user:get:${cleanUid}`, async () => {
    try {
      const snap = await getDoc(doc(db!, 'users', cleanUid));
      if (!snap.exists()) {
        return null;
      }
      const profile: UserProfile = {
        uid: snap.id,
        ...(snap.data() as Omit<UserProfile, 'uid'>),
      };
      setFastCache(cacheKey, profile, { idbOnly: true });
      primeUserProfilePic(cleanUid, getUserAvatarUrl(profile));
      return profile;
    } catch (err) {
      const stale = getFastCacheEnvelope<UserProfile>(cacheKey, 0);
      if (stale) {
        return stale.data;
      }
      throw mapFirestoreError(err, 'Unable to load seller profile.');
    }
  });
}

export async function getApprovedProductsBySeller(
  sellerId: string
): Promise<Product[]> {
  if (!db || !sellerId.trim()) {
    return [];
  }

  try {
    const q = query(
      collection(db, 'products'),
      where('sellerId', '==', sellerId.trim()),
      where('isApproved', '==', true)
    );
    const snapshot = await getDocs(q);
    const rows = snapshot.docs
      .map((docSnap) => ({
        id: docSnap.id,
        ...(docSnap.data() as Omit<Product, 'id'>),
      }))
      .filter((p) => p.isActive !== false)
      .sort(
        (a, b) => getTimestampMillis(b.createdAt) - getTimestampMillis(a.createdAt)
      );
    rows.forEach((p) => primeProductIntoCache(p, { isFull: true, idbOnly: true }));
    warmImages(rows.map((p) => p.images?.[0]), 12);
    return rows;
  } catch (err) {
    throw mapFirestoreError(err, 'Unable to load seller listings.');
  }
}
