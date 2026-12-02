import { Accommodation, Product, Service, Store } from '../types';
import { matchesSchoolFilter, matchesUserSchool } from './academicData';
import { getSemanticSearchKeywords, scoreListingSimilarity } from './aiSearchService';
import { getTimestampMillis } from './homeHelpers';
import {
  getListingAdType,
  MarketplacePriceRange,
  matchesMarketplacePriceRange,
} from './marketplaceHelpers';

export const TWO_HOURS_MS = 7200000;

export type MixedFeedType = 'item' | 'service' | 'store' | 'accommodation';

export type HomeSortMode = 'newest' | 'trending' | 'top_rated';

export interface MixedFeedItem {
  id: string;
  _type: MixedFeedType;
  title: string;
  sellerId: string;
  sellerSchool?: string;
  isVerified: boolean;
  trustScore: number;
  reviewCount: number;
  contactCount: number;
  viewCount: number;
  createdAt: unknown;
  searchHaystack: string;
  product?: Product;
  service?: Service;
  store?: Store;
  accommodation?: Accommodation;
}

export function getCurrentTwoHourSeed(nowMs: number = Date.now()): number {
  return Math.floor(nowMs / TWO_HOURS_MS);
}

function createSeededRandom(seed: number): () => number {
  let state = (Math.floor(seed) >>> 0) || 1;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function seededShuffle<T>(items: ReadonlyArray<T>, seed: number): T[] {
  const result = [...items];
  const random = createSeededRandom(seed);
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    const temp = result[i];
    result[i] = result[j];
    result[j] = temp;
  }
  return result;
}

export function compareByEngagement<
  T extends { contactCount?: number; viewCount?: number; createdAt?: unknown }
>(a: T, b: T): number {
  const contactDiff = (b.contactCount || 0) - (a.contactCount || 0);
  if (contactDiff !== 0) return contactDiff;
  const viewDiff = (b.viewCount || 0) - (a.viewCount || 0);
  if (viewDiff !== 0) return viewDiff;
  return getTimestampMillis(b.createdAt) - getTimestampMillis(a.createdAt);
}

export function applyTwoHourTrendingShuffle<
  T extends { contactCount?: number; viewCount?: number; createdAt?: unknown }
>(items: ReadonlyArray<T>, nowMs: number = Date.now(), maxTop = 30): T[] {
  const topCandidates = [...items].sort(compareByEngagement).slice(0, maxTop);
  const timeSeed = getCurrentTwoHourSeed(nowMs);
  return seededShuffle(topCandidates, timeSeed);
}

export function productToMixedFeedItem(
  product: Product,
  sellerStats?: {
    trustScore?: number;
    reviewCount?: number;
    isVerified?: boolean;
    campus?: string;
  }
): MixedFeedItem {
  const adType = getListingAdType(product);
  const _type: MixedFeedType = adType === 'service' ? 'service' : 'item';
  const sellerSchool =
    (sellerStats?.campus || product.sellerSnapshot?.campus || '').trim() ||
    undefined;
  return {
    id: product.id || `${product.sellerId}-${product.title}`,
    _type,
    title: product.title,
    sellerId: product.sellerId,
    sellerSchool,
    isVerified: Boolean(
      sellerStats?.isVerified ?? product.sellerSnapshot?.isVerified
    ),
    trustScore:
      typeof sellerStats?.trustScore === 'number' ? sellerStats.trustScore : 0,
    reviewCount:
      typeof sellerStats?.reviewCount === 'number'
        ? sellerStats.reviewCount
        : 0,
    contactCount: product.contactCount || 0,
    viewCount: product.viewCount || 0,
    createdAt: product.createdAt,
    searchHaystack: [
      product.title,
      product.description,
      product.categoryName,
      product.categoryId,
      product.subcategory,
      product.locationName,
      product.landmark,
      product.storeName,
      product.shopName,
      product.sellerSnapshot?.fullName,
      sellerSchool,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase(),
    product,
  };
}

export function serviceToMixedFeedItem(
  service: Service,
  sellerStats?: {
    trustScore?: number;
    reviewCount?: number;
    isVerified?: boolean;
    campus?: string;
  }
): MixedFeedItem {
  const sellerSchool =
    (sellerStats?.campus || service.sellerSnapshot?.campus || '').trim() ||
    undefined;
  return {
    id: service.id || `${service.providerId}-${service.title}`,
    _type: 'service',
    title: service.title,
    sellerId: service.providerId,
    sellerSchool,
    isVerified: Boolean(
      sellerStats?.isVerified ?? service.sellerSnapshot?.isVerified
    ),
    trustScore:
      typeof sellerStats?.trustScore === 'number' ? sellerStats.trustScore : 0,
    reviewCount:
      typeof sellerStats?.reviewCount === 'number'
        ? sellerStats.reviewCount
        : 0,
    contactCount: service.contactCount || 0,
    viewCount: service.viewCount || 0,
    createdAt: service.createdAt,
    searchHaystack: [
      service.title,
      service.description,
      service.categoryId,
      service.subcategory,
      service.locationName,
      service.landmark,
      service.shopName,
      service.sellerSnapshot?.fullName,
      sellerSchool,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase(),
    service,
  };
}

export function storeToMixedFeedItem(
  store: Store,
  ownerStats?: {
    trustScore?: number;
    reviewCount?: number;
    isVerified?: boolean;
    campus?: string;
  }
): MixedFeedItem {
  const storeTrust =
    typeof store.trustScore === 'number' && store.trustScore > 0
      ? store.trustScore
      : typeof ownerStats?.trustScore === 'number'
        ? ownerStats.trustScore
        : 0;
  const storeReviews =
    typeof store.reviewCount === 'number' && store.reviewCount > 0
      ? store.reviewCount
      : typeof ownerStats?.reviewCount === 'number'
        ? ownerStats.reviewCount
        : 0;
  const sellerSchool =
    (ownerStats?.campus || store.ownerSnapshot?.campus || '').trim() ||
    undefined;

  return {
    id: store.id || `${store.ownerId}-${store.name}`,
    _type: 'store',
    title: store.name,
    sellerId: store.ownerId,
    sellerSchool,
    isVerified: Boolean(
      ownerStats?.isVerified ?? store.ownerSnapshot?.isVerified
    ),
    trustScore: storeTrust,
    reviewCount: storeReviews,
    contactCount: 0,
    viewCount: 0,
    createdAt: store.createdAt,
    searchHaystack: [
      store.name,
      store.description,
      store.category,
      store.locationName,
      store.openingHours,
      store.ownerSnapshot?.fullName,
      sellerSchool,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase(),
    store,
  };
}

export function accommodationToMixedFeedItem(
  acc: Accommodation,
  ownerStats?: {
    trustScore?: number;
    reviewCount?: number;
    isVerified?: boolean;
    campus?: string;
  }
): MixedFeedItem {
  const sellerSchool =
    (ownerStats?.campus || acc.ownerSnapshot?.campus || '').trim() ||
    undefined;
  return {
    id: acc.id || `${acc.ownerId}-${acc.title}`,
    _type: 'accommodation',
    title: acc.title,
    sellerId: acc.ownerId,
    sellerSchool,
    isVerified: Boolean(ownerStats?.isVerified ?? acc.ownerSnapshot?.isVerified),
    trustScore:
      typeof ownerStats?.trustScore === 'number' ? ownerStats.trustScore : 0,
    reviewCount:
      typeof ownerStats?.reviewCount === 'number' ? ownerStats.reviewCount : 0,
    contactCount: 0,
    viewCount: 0,
    createdAt: acc.createdAt,
    searchHaystack: [
      acc.title,
      acc.description,
      acc.type,
      acc.generalLocation,
      acc.location,
      ...(Array.isArray(acc.amenities) ? acc.amenities : []),
      acc.ownerSnapshot?.fullName,
      sellerSchool,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase(),
    accommodation: acc,
  };
}

function scoreMixedFeedItem(
  item: MixedFeedItem,
  query: string,
  semanticKeywords: readonly string[]
): number {
  return scoreListingSimilarity(
    query,
    {
      title: item.title,
      subtitle:
        item.product?.subcategory ||
        item.service?.subcategory ||
        item.store?.subcategory ||
        item.accommodation?.type,
      category:
        item.product?.categoryName ||
        item.product?.categoryId ||
        item.service?.categoryId ||
        item.store?.category,
      description:
        item.product?.description ||
        item.service?.description ||
        item.store?.description ||
        item.accommodation?.description,
      location:
        item.product?.locationName ||
        item.service?.locationName ||
        item.store?.locationName ||
        item.accommodation?.generalLocation,
      extra: item.searchHaystack,
    },
    semanticKeywords
  );
}

export function filterMixedFeedItems(
  items: ReadonlyArray<MixedFeedItem>,
  options: {
    verifiedOnly?: boolean;
    searchQuery?: string;
    typeFilter?: MixedFeedType | 'all';
    schoolFilter?: string;
    sellerSchoolsByUid?: Record<string, string>;
    priceRange?: MarketplacePriceRange;
  }
): MixedFeedItem[] {
  const normalizedQuery = (options.searchQuery || '').trim().toLowerCase();
  const semanticKeywords = normalizedQuery
    ? getSemanticSearchKeywords(normalizedQuery, 6)
    : [];
  const activeSchoolFilter = (options.schoolFilter || '').trim();
  const hasSchoolFilter =
    Boolean(activeSchoolFilter) && activeSchoolFilter.toLowerCase() !== 'all';
  const activePriceRange = options.priceRange;

  return items.filter((item) => {
    if (options.typeFilter && options.typeFilter !== 'all') {
      if (options.typeFilter === 'service') {
        if (item._type !== 'service' && item._type !== 'store') return false;
      } else if (item._type !== options.typeFilter) {
        return false;
      }
    }
    if (options.verifiedOnly && !item.isVerified) {
      return false;
    }
    if (hasSchoolFilter) {
      const resolvedSchool =
        options.sellerSchoolsByUid?.[item.sellerId] ||
        item.sellerSchool ||
        item.product?.sellerSnapshot?.campus ||
        item.service?.sellerSnapshot?.campus ||
        item.store?.ownerSnapshot?.campus ||
        item.accommodation?.ownerSnapshot?.campus;
      if (!matchesSchoolFilter(resolvedSchool, activeSchoolFilter)) {
        return false;
      }
    }
    if (activePriceRange && activePriceRange !== 'all') {
      if (item.product) {
        if (!matchesMarketplacePriceRange(item.product, activePriceRange)) {
          return false;
        }
      } else if (item.accommodation) {
        const rent =
          typeof item.accommodation.rentPrice === 'number'
            ? item.accommodation.rentPrice
            : item.accommodation.price;
        if (
          !matchesMarketplacePriceRange(
            { price: rent, priceType: 'fixed' },
            activePriceRange
          )
        ) {
          return false;
        }
      } else if (activePriceRange !== 'contact') {
        return false;
      }
    }
    if (normalizedQuery) {
      return scoreMixedFeedItem(item, normalizedQuery, semanticKeywords) > 0;
    }
    return true;
  });
}

export function prioritizeMixedFeedBySchool(
  items: ReadonlyArray<MixedFeedItem>,
  userSchool?: string | null,
  sellerSchoolsByUid?: Record<string, string>
): MixedFeedItem[] {
  const cleanSchool = (userSchool || '').trim();
  if (!cleanSchool) {
    return [...items];
  }
  const matching: MixedFeedItem[] = [];
  const others: MixedFeedItem[] = [];
  for (const item of items) {
    const resolvedSchool =
      sellerSchoolsByUid?.[item.sellerId] ||
      item.sellerSchool ||
      item.product?.sellerSnapshot?.campus ||
      item.service?.sellerSnapshot?.campus ||
      item.store?.ownerSnapshot?.campus ||
      item.accommodation?.ownerSnapshot?.campus;
    if (matchesUserSchool(resolvedSchool, cleanSchool)) {
      matching.push(item);
    } else {
      others.push(item);
    }
  }
  return [...matching, ...others];
}

export function sortMixedFeedItems(
  items: ReadonlyArray<MixedFeedItem>,
  sortMode: HomeSortMode,
  options?: {
    searchQuery?: string;
    sortByMySchool?: boolean;
    userSchool?: string | null;
    sellerSchoolsByUid?: Record<string, string>;
  }
): MixedFeedItem[] {
  const trimmedSearch = (options?.searchQuery || '').trim();
  let baseSorted: MixedFeedItem[];

  if (trimmedSearch) {
    const semanticKeywords = getSemanticSearchKeywords(trimmedSearch, 6);
    baseSorted = [...items].sort((a, b) => {
      const scoreDiff =
        scoreMixedFeedItem(b, trimmedSearch, semanticKeywords) -
        scoreMixedFeedItem(a, trimmedSearch, semanticKeywords);
      if (Math.abs(scoreDiff) > 0.01) return scoreDiff;
      if (sortMode === 'top_rated') {
        const trustDiff = (b.trustScore || 0) - (a.trustScore || 0);
        if (trustDiff !== 0) return trustDiff;
      }
      return getTimestampMillis(b.createdAt) - getTimestampMillis(a.createdAt);
    });
  } else if (sortMode === 'trending') {
    baseSorted = [...items];
  } else if (sortMode === 'top_rated') {
    baseSorted = [...items].sort((a, b) => {
      const scoreDiff = (b.trustScore || 0) - (a.trustScore || 0);
      if (scoreDiff !== 0) return scoreDiff;
      const reviewDiff = (b.reviewCount || 0) - (a.reviewCount || 0);
      if (reviewDiff !== 0) return reviewDiff;
      return getTimestampMillis(b.createdAt) - getTimestampMillis(a.createdAt);
    });
  } else {
    baseSorted = [...items].sort(
      (a, b) => getTimestampMillis(b.createdAt) - getTimestampMillis(a.createdAt)
    );
  }

  if (options?.sortByMySchool && options.userSchool?.trim()) {
    return prioritizeMixedFeedBySchool(
      baseSorted,
      options.userSchool,
      options.sellerSchoolsByUid
    );
  }

  return baseSorted;
}

export interface ContinuousFeedEntry {
  item: MixedFeedItem;
  renderKey: string;
  cycle: number;
}

export function buildContinuousHomeFeed(
  items: ReadonlyArray<MixedFeedItem>,
  targetCount: number,
  options?: {
    sellerSchoolsByUid?: Record<string, string>;
    allowLoop?: boolean;
  }
): ContinuousFeedEntry[] {
  const safeCount = Math.max(0, Math.floor(targetCount));
  if (items.length === 0 || safeCount === 0) {
    return [];
  }

  const allowLoop = options?.allowLoop !== false;
  const sellerSchools = options?.sellerSchoolsByUid;

  const enrich = (raw: MixedFeedItem): MixedFeedItem => {
    const liveSchool = sellerSchools?.[raw.sellerId];
    return liveSchool && raw.sellerSchool !== liveSchool
      ? { ...raw, sellerSchool: liveSchool }
      : raw;
  };

  if (!allowLoop) {
    return items.slice(0, safeCount).map((raw, idx) => ({
      item: enrich(raw),
      renderKey: `${raw._type}-${raw.id}-${idx}`,
      cycle: 0,
    }));
  }

  const result: ContinuousFeedEntry[] = [];
  let cycle = 0;
  let lastKey = '';

  while (result.length < safeCount) {
    let cycleItems =
      cycle === 0 ? [...items] : seededShuffle(items, cycle * 7919 + 313);

    if (
      cycle > 0 &&
      cycleItems.length > 1 &&
      `${cycleItems[0]._type}:${cycleItems[0].id}` === lastKey
    ) {
      cycleItems = [...cycleItems.slice(1), cycleItems[0]];
    }

    for (let i = 0; i < cycleItems.length && result.length < safeCount; i += 1) {
      const raw = cycleItems[i];
      lastKey = `${raw._type}:${raw.id}`;
      result.push({
        item: enrich(raw),
        renderKey: `${raw._type}-${raw.id}-c${cycle}-${i}`,
        cycle,
      });
    }

    cycle += 1;
  }

  return result;
}

