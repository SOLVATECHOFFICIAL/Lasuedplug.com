import { collection, getDocs, query, where } from 'firebase/firestore';
import { db } from './firebase';
import {
  buildNewFollowerListingNotification,
  buildPriceDropNotification,
  buildRestockNotification,
} from './notificationHelpers';
import { createNotification } from './notificationService';
import { Favorite, FollowRecord } from '../types';

/**
 * Notifies buyers who saved this listing when its price drops.
 * Non-blocking: failures never interrupt seller edits.
 */
export async function notifyPriceDropWatchers(input: {
  listingId: string;
  listingTitle: string;
  sellerId: string;
  oldPrice?: number;
  newPrice?: number;
}): Promise<void> {
  if (
    !db ||
    !input.listingId.trim() ||
    !input.sellerId.trim() ||
    typeof input.oldPrice !== 'number' ||
    typeof input.newPrice !== 'number' ||
    input.newPrice <= 0 ||
    input.newPrice >= input.oldPrice
  ) {
    return;
  }

  try {
    const q = query(
      collection(db, 'favorites'),
      where('listingId', '==', input.listingId.trim()),
      where('sellerId', '==', input.sellerId.trim())
    );
    const snap = await getDocs(q);
    const watcherIds = new Set<string>();
    snap.docs.forEach((docSnap) => {
      const data = docSnap.data() as Partial<Favorite>;
      if (data.userId && data.userId !== input.sellerId) {
        watcherIds.add(data.userId);
      }
    });

    await Promise.all(
      Array.from(watcherIds).map((watcherId) =>
        createNotification(
          buildPriceDropNotification(
            watcherId,
            input.listingTitle,
            input.oldPrice!,
            input.newPrice!,
            `/marketplace/${input.listingId}`
          )
        )
      )
    );
  } catch (err) {
    console.warn('Price-drop alert dispatch skipped:', err);
  }
}

/**
 * Notifies buyers who saved a listing when it is relisted or back in stock.
 */
export async function notifyRestockWatchers(input: {
  listingId: string;
  listingTitle: string;
  sellerId: string;
  link?: string;
}): Promise<void> {
  if (!db || !input.listingId.trim() || !input.sellerId.trim()) {
    return;
  }

  try {
    const q = query(
      collection(db, 'favorites'),
      where('listingId', '==', input.listingId.trim()),
      where('sellerId', '==', input.sellerId.trim())
    );
    const snap = await getDocs(q);
    const watcherIds = new Set<string>();
    snap.docs.forEach((docSnap) => {
      const data = docSnap.data() as Partial<Favorite>;
      if (data.userId && data.userId !== input.sellerId) {
        watcherIds.add(data.userId);
      }
    });

    const targetLink = input.link || `/marketplace/${input.listingId}`;
    await Promise.all(
      Array.from(watcherIds).map((watcherId) =>
        createNotification(
          buildRestockNotification(watcherId, input.listingTitle, targetLink)
        )
      )
    );
  } catch (err) {
    console.warn('Restock alert dispatch skipped:', err);
  }
}

/**
 * Notifies followers of a seller or store when a new live listing goes online.
 */
export async function notifyFollowersOfNewListing(input: {
  sellerId: string;
  sellerName: string;
  storeName?: string;
  listingTitle: string;
  link: string;
}): Promise<void> {
  if (!db || !input.sellerId.trim() || !input.listingTitle.trim()) {
    return;
  }

  try {
    const q = query(
      collection(db, 'follows'),
      where('ownerId', '==', input.sellerId.trim())
    );
    const snap = await getDocs(q);
    const followerIds = new Set<string>();
    snap.docs.forEach((docSnap) => {
      const data = docSnap.data() as Partial<FollowRecord>;
      if (data.followerId && data.followerId !== input.sellerId) {
        followerIds.add(data.followerId);
      }
    });

    const actorLabel = input.storeName?.trim() || input.sellerName.trim() || 'A seller you follow';
    await Promise.all(
      Array.from(followerIds).map((followerId) =>
        createNotification(
          buildNewFollowerListingNotification(
            followerId,
            actorLabel,
            input.listingTitle,
            input.link
          )
        )
      )
    );
  } catch (err) {
    console.warn('Follower alert dispatch skipped:', err);
  }
}
