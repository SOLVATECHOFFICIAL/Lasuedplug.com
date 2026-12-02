import { Product, Service, Store } from '../types';
import { matchesSchoolFilter, matchesUserSchool } from './academicData';
import { getSemanticSearchKeywords, scoreListingSimilarity } from './aiSearchService';
import { getCategoryName, SERVICE_CATEGORIES } from './categories';
import { getTimestampMillis } from './homeHelpers';

export type MixedServiceFeedEntry =
  | {
      kind: 'product_service';
      id: string;
      createdAtMs: number;
      sellerSchool?: string;
      product: Product;
    }
  | {
      kind: 'legacy_service';
      id: string;
      createdAtMs: number;
      sellerSchool?: string;
      service: Service;
    }
  | {
      kind: 'store';
      id: string;
      createdAtMs: number;
      sellerSchool?: string;
      store: Store;
    };

export function doesStoreMatchServiceCategory(
  store: Store,
  selectedCategory: string
): boolean {
  if (!selectedCategory) return true;
  if (selectedCategory === 'stores') return true;

  const matchedServiceCat = SERVICE_CATEGORIES.find(
    (cat) => cat.id === selectedCategory
  );
  if (!matchedServiceCat) return false;

  const haystack = [store.category, store.subcategory, store.name, store.description]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  if (
    haystack.includes(matchedServiceCat.id.toLowerCase()) ||
    haystack.includes(matchedServiceCat.name.toLowerCase())
  ) {
    return true;
  }

  return matchedServiceCat.subs.some((sub) =>
    haystack.includes(sub.toLowerCase())
  );
}

export function buildMixedServicesAndStoresFeed(params: {
  productServices: ReadonlyArray<Product>;
  legacyServices: ReadonlyArray<Service>;
  stores: ReadonlyArray<Store>;
  selectedCategory?: string;
  searchQuery?: string;
  schoolFilter?: string;
  sortByMySchool?: boolean;
  userSchool?: string;
  sellerSchoolsByUid?: Record<string, string>;
}): MixedServiceFeedEntry[] {
  const category = (params.selectedCategory || '').trim();
  const queryText = (params.searchQuery || '').trim().toLowerCase();
  const semanticKeywords = queryText
    ? getSemanticSearchKeywords(queryText, 6)
    : [];

  const entries: Array<{ entry: MixedServiceFeedEntry; score: number }> = [];
  const seenProductIds = new Set<string>();

  if (category !== 'stores') {
    for (const item of params.productServices) {
      if (item.id) seenProductIds.add(item.id);
      if (category && item.categoryId !== category) continue;

      const sellerSchool =
        (
          params.sellerSchoolsByUid?.[item.sellerId] ||
          item.sellerSnapshot?.campus ||
          ''
        ).trim() || undefined;

      let score = 0;
      if (queryText) {
        score = scoreListingSimilarity(
          queryText,
          {
            title: item.title,
            subtitle: item.subcategory,
            category: getCategoryName(item.categoryId),
            description: item.description,
            location: [item.locationName, sellerSchool].filter(Boolean).join(' '),
            extra: [item.shopName, item.storeName, item.sellerSnapshot?.fullName]
              .filter(Boolean)
              .join(' '),
          },
          semanticKeywords
        );
        if (score <= 0) continue;
      }

      entries.push({
        score,
        entry: {
          kind: 'product_service',
          id: item.id || `${item.sellerId}-${item.title}`,
          createdAtMs: getTimestampMillis(item.createdAt),
          sellerSchool,
          product: item,
        },
      });
    }

    for (const item of params.legacyServices) {
      if (item.id && seenProductIds.has(item.id)) continue;
      if (category && item.categoryId !== category) continue;

      const sellerSchool =
        (
          params.sellerSchoolsByUid?.[item.providerId] ||
          item.sellerSnapshot?.campus ||
          ''
        ).trim() || undefined;

      let score = 0;
      if (queryText) {
        score = scoreListingSimilarity(
          queryText,
          {
            title: item.title,
            subtitle: item.subcategory,
            category: getCategoryName(item.categoryId),
            description: item.description,
            location: [item.locationName, sellerSchool].filter(Boolean).join(' '),
            extra: [item.shopName, item.sellerSnapshot?.fullName]
              .filter(Boolean)
              .join(' '),
          },
          semanticKeywords
        );
        if (score <= 0) continue;
      }

      entries.push({
        score,
        entry: {
          kind: 'legacy_service',
          id: item.id || `${item.providerId}-${item.title}`,
          createdAtMs: getTimestampMillis(item.createdAt),
          sellerSchool,
          service: item,
        },
      });
    }
  }

  for (const store of params.stores) {
    if (!doesStoreMatchServiceCategory(store, category)) continue;

    const sellerSchool =
      (
        params.sellerSchoolsByUid?.[store.ownerId] ||
        store.ownerSnapshot?.campus ||
        ''
      ).trim() || undefined;

    let score = 0;
    if (queryText) {
      score = scoreListingSimilarity(
        queryText,
        {
          title: store.name,
          subtitle: store.subcategory,
          category: store.category,
          description: store.description,
          location: [store.locationName, sellerSchool].filter(Boolean).join(' '),
          extra: [store.openingHours, store.ownerSnapshot?.fullName]
            .filter(Boolean)
            .join(' '),
        },
        semanticKeywords
      );
      if (score <= 0) continue;
    }

    entries.push({
      score,
      entry: {
        kind: 'store',
        id: store.id || `${store.ownerId}-${store.name}`,
        createdAtMs: getTimestampMillis(store.createdAt),
        sellerSchool,
        store,
      },
    });
  }

  const activeSchoolFilter = (params.schoolFilter || '').trim();
  const filteredEntries =
    activeSchoolFilter && activeSchoolFilter.toLowerCase() !== 'all'
      ? entries.filter((item) =>
          matchesSchoolFilter(item.entry.sellerSchool, activeSchoolFilter)
        )
      : entries;

  filteredEntries.sort((a, b) => {
    if (queryText) {
      const scoreDiff = b.score - a.score;
      if (Math.abs(scoreDiff) > 0.01) return scoreDiff;
    }
    return b.entry.createdAtMs - a.entry.createdAtMs;
  });

  const sortedEntries = filteredEntries.map((item) => item.entry);

  if (params.sortByMySchool && params.userSchool?.trim()) {
    const matching: MixedServiceFeedEntry[] = [];
    const others: MixedServiceFeedEntry[] = [];
    for (const entry of sortedEntries) {
      if (matchesUserSchool(entry.sellerSchool, params.userSchool)) {
        matching.push(entry);
      } else {
        others.push(entry);
      }
    }
    return [...matching, ...others];
  }

  return sortedEntries;
}
