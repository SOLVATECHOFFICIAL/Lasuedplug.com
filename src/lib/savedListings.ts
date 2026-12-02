import { MixedFeedType } from './trendingHelpers';

export const SAVED_LISTINGS_STORAGE_KEY = 'epemarketplug:saved_listings';
export const SAVED_LISTINGS_EVENT = 'epemarketplug:saved-listings';
export const MAX_SAVED_LISTINGS = 40;

export interface SavedListingItem {
  id: string;
  _type: MixedFeedType;
  title: string;
  subtitle?: string;
  priceLabel: string;
  imageUrl?: string;
  href: string;
  isVerified?: boolean;
  savedAt: number;
}

function writeSavedListings(items: SavedListingItem[]): void {
  if (typeof window === 'undefined' || !window.localStorage) {
    return;
  }
  try {
    window.localStorage.setItem(
      SAVED_LISTINGS_STORAGE_KEY,
      JSON.stringify(items)
    );
    window.dispatchEvent(new CustomEvent(SAVED_LISTINGS_EVENT));
  } catch {
    // Ignore storage quota / private mode failures
  }
}

export function getSavedListings(): SavedListingItem[] {
  if (typeof window === 'undefined' || !window.localStorage) {
    return [];
  }
  try {
    const raw = window.localStorage.getItem(SAVED_LISTINGS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (entry): entry is SavedListingItem =>
          Boolean(entry) &&
          typeof entry === 'object' &&
          typeof entry.id === 'string' &&
          typeof entry.title === 'string' &&
          typeof entry.href === 'string'
      )
      .slice(0, MAX_SAVED_LISTINGS);
  } catch {
    return [];
  }
}

export function isListingSaved(id: string, type?: MixedFeedType): boolean {
  const cleanId = id.trim();
  if (!cleanId) return false;
  return getSavedListings().some(
    (entry) => entry.id === cleanId && (!type || entry._type === type)
  );
}

export function toggleSavedListing(
  item: Omit<SavedListingItem, 'savedAt'>
): { saved: boolean; items: SavedListingItem[] } {
  const cleanId = item.id.trim();
  const cleanHref = item.href.trim();
  if (!cleanId || !cleanHref) {
    return { saved: false, items: getSavedListings() };
  }

  const existing = getSavedListings();
  const alreadySaved = existing.some(
    (entry) => entry.id === cleanId && entry._type === item._type
  );

  if (alreadySaved) {
    const updated = existing.filter(
      (entry) => !(entry.id === cleanId && entry._type === item._type)
    );
    writeSavedListings(updated);
    return { saved: false, items: updated };
  }

  const nextEntry: SavedListingItem = {
    ...item,
    id: cleanId,
    href: cleanHref,
    savedAt: Date.now(),
  };
  const updated = [nextEntry, ...existing].slice(0, MAX_SAVED_LISTINGS);
  writeSavedListings(updated);
  return { saved: true, items: updated };
}

export function removeSavedListing(
  id: string,
  type?: MixedFeedType
): SavedListingItem[] {
  const cleanId = id.trim();
  if (!cleanId) return getSavedListings();
  const existing = getSavedListings();
  const updated = existing.filter(
    (entry) => !(entry.id === cleanId && (!type || entry._type === type))
  );
  if (updated.length !== existing.length) {
    writeSavedListings(updated);
  }
  return updated;
}

export function removeSavedListingsIds(
  ids: ReadonlyArray<string>,
  type?: MixedFeedType
): SavedListingItem[] {
  const existing = getSavedListings();
  if (ids.length === 0 || existing.length === 0) {
    return existing;
  }
  const removeSet = new Set(ids.map((id) => id.trim()).filter(Boolean));
  if (removeSet.size === 0) {
    return existing;
  }
  const updated = existing.filter((entry) => {
    if (!removeSet.has(entry.id)) return true;
    if (type && entry._type !== type) return true;
    return false;
  });
  if (updated.length !== existing.length) {
    writeSavedListings(updated);
  }
  return updated;
}

export function clearSavedListingsByType(
  type: MixedFeedType
): SavedListingItem[] {
  const existing = getSavedListings();
  if (existing.length === 0) {
    return existing;
  }
  const updated = existing.filter((entry) => entry._type !== type);
  if (updated.length !== existing.length) {
    writeSavedListings(updated);
  }
  return updated;
}
