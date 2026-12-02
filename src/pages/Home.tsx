import {
  FormEvent,
  TouchEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import {
  ArrowDown,
  ArrowRight,
  Award,
  Clock,
  Flame,
  Loader2,
  RefreshCw,
  SearchX,
  ShieldCheck,
  ShoppingBag,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { SITE_TAGLINE } from '../lib/constants';
import { compactMixedFeedForCache } from '../lib/firestoreQueryCache';
import { getTimestampMillis } from '../lib/homeHelpers';
import {
  getHomeMixedFeed,
  getHomeMixedFeedDelta,
  getHomeMixedFeedOlder,
  primeMixedFeedEntities,
} from '../lib/homeService';
import { subscribeToPlatformSettings } from '../lib/platformSettingsService';
import { FeaturedDealItem } from '../lib/promoHelpers';
import { fetchActiveFeaturedDeals } from '../lib/promoService';
import {
  MARKETPLACE_PRICE_RANGES,
  MarketplacePriceRange,
} from '../lib/marketplaceHelpers';
import {
  getSavedListings,
  SAVED_LISTINGS_EVENT,
  SavedListingItem,
} from '../lib/savedListings';
import { useSellerSchools } from '../lib/useSellerSchools';
import {
  fetchHomeTrendingProductsFromServer,
  reconcileHomeMixedFeed,
} from '../lib/backgroundSync';
import {
  CACHE_HYDRATED_EVENT,
  getFastCache,
  getFastCacheEnvelope,
  setFastCache,
  touchFastCache,
} from '../lib/fastCache';
import {
  getMixedFeedItemSignature,
  haveListsDiverged,
  resolveSyncStrategy,
  subscribeToCacheSyncEvents,
} from '../lib/syncCache';
import { useBackgroundSync } from '../lib/useBackgroundSync';
import { warmUserProfilePics } from '../lib/userAvatarCache';
import { getTrendingItems } from '../lib/trendingService';
import {
  applyTwoHourTrendingShuffle,
  buildContinuousHomeFeed,
  filterMixedFeedItems,
  HomeSortMode,
  MixedFeedItem,
  MixedFeedType,
  sortMixedFeedItems,
} from '../lib/trendingHelpers';
import {
  getRecentlyViewed,
  RecentlyViewedItem,
} from '../lib/recentlyViewed';
import {
  buildRouteKey,
  getSavedRouteViewState,
  saveRouteViewState,
} from '../lib/feedScrollState';
import { CardSkeleton } from '../components/feedback/Loading';
import { EmptyState } from '../components/feedback/EmptyState';
import { ErrorState } from '../components/feedback/ErrorState';
import { HeroShowcaseSlider } from '../components/home/HeroShowcaseSlider';
import { FeaturedDealsSection } from '../components/home/FeaturedDealsSection';
import { VerifiedShopsSlider } from '../components/home/VerifiedShopsSlider';
import { MixedFeedCard } from '../components/marketplace/MixedFeedCard';
import { RecentlyViewedRow } from '../components/marketplace/RecentlyViewedRow';
import { SavedListingsRow } from '../components/marketplace/SavedListingsRow';
import { SchoolFilterSelect } from '../components/marketplace/SchoolFilterSelect';
import { SortByMySchoolButton } from '../components/marketplace/SortByMySchoolButton';
import { SeoHead } from '../components/seo/SeoHead';

const PAGE_BATCH_SIZE = 12;
const PULL_REFRESH_THRESHOLD_PX = 64;

const SORT_TABS: Array<{
  id: HomeSortMode;
  label: string;
  icon: typeof Clock;
}> = [
  { id: 'newest', label: 'Newest', icon: Clock },
  { id: 'trending', label: 'Trending', icon: Flame },
  { id: 'top_rated', label: 'Top Rated', icon: Award },
];

const TYPE_FILTERS: Array<{ id: MixedFeedType | 'all'; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'item', label: 'Items' },
  { id: 'service', label: 'Services' },
  { id: 'accommodation', label: 'Rooms' },
];

interface HomeViewState {
  sortMode: HomeSortMode;
  typeFilter: MixedFeedType | 'all';
  schoolFilter?: string;
  priceRange?: MarketplacePriceRange;
  verifiedOnly: boolean;
  sortByMySchool?: boolean;
  visibleCount: number;
}

export function Home() {
  const { user, profile } = useAuth();
  const userSchool =
    user && profile?.campus?.trim() ? profile.campus.trim() : '';
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const routeKey = buildRouteKey(location.pathname, location.search);

  const restoredView = useMemo(() => {
    const navState = location.state as { freshFeed?: boolean } | null;
    return !navState?.freshFeed
      ? getSavedRouteViewState<HomeViewState>(location.key, routeKey)
      : undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.key, routeKey]);

  const initialQuery = searchParams.get('q') || '';

  const [searchQuery, setSearchQuery] = useState(initialQuery);
  const [activeSearch, setActiveSearch] = useState(initialQuery.trim());

  const [sortMode, setSortMode] = useState<HomeSortMode>(
    () => restoredView?.sortMode ?? 'newest'
  );
  const [typeFilter, setTypeFilter] = useState<MixedFeedType | 'all'>(() => {
    if (restoredView?.typeFilter) {
      return restoredView.typeFilter === 'store'
        ? 'service'
        : restoredView.typeFilter;
    }
    return 'all';
  });
  const [schoolFilter, setSchoolFilter] = useState<string>(
    () => restoredView?.schoolFilter ?? 'all'
  );
  const [priceRange, setPriceRange] = useState<MarketplacePriceRange>(
    () => restoredView?.priceRange ?? 'all'
  );
  const [verifiedOnly, setVerifiedOnly] = useState(
    () => restoredView?.verifiedOnly ?? false
  );
  const [sortByMySchool, setSortByMySchool] = useState(
    () => restoredView?.sortByMySchool ?? false
  );
  const effectiveSortByMySchool = Boolean(userSchool) && sortByMySchool;

  const [mixedItems, setMixedItems] = useState<MixedFeedItem[]>(
    () => getFastCache<MixedFeedItem[]>('home_mixed_feed') || []
  );
  const [trendingItems, setTrendingItems] = useState<MixedFeedItem[]>(
    () => getFastCache<MixedFeedItem[]>('home_trending_feed') || []
  );
  const [recentlyViewed, setRecentlyViewed] = useState<RecentlyViewedItem[]>(() =>
    getRecentlyViewed()
  );
  const [savedListings, setSavedListings] = useState<SavedListingItem[]>(() =>
    getSavedListings()
  );

  const [loading, setLoading] = useState(
    () => (getFastCache<MixedFeedItem[]>('home_mixed_feed') || []).length === 0
  );
  const [trendingLoading, setTrendingLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [visibleCount, setVisibleCount] = useState(
    () => restoredView?.visibleCount ?? PAGE_BATCH_SIZE
  );
  const [homeInfiniteLoop, setHomeInfiniteLoop] = useState<boolean>(
    () => getFastCache<boolean>('home_infinite_loop') ?? false
  );
  const [featuredDeals, setFeaturedDeals] = useState<FeaturedDealItem[]>(
    () => getFastCache<FeaturedDealItem[]>('featured_deals:active') ?? []
  );
  const [hasMoreServerItems, setHasMoreServerItems] = useState(true);
  const [loadingMoreServer, setLoadingMoreServer] = useState(false);
  const loadingMoreServerRef = useRef(false);

  const filterDepsRef = useRef({
    activeSearch,
    verifiedOnly,
    sortByMySchool: effectiveSortByMySchool,
    schoolFilter,
    priceRange,
    typeFilter,
    sortMode,
  });

  useEffect(() => {
    saveRouteViewState<HomeViewState>(location.key, routeKey, {
      sortMode,
      typeFilter,
      schoolFilter,
      priceRange,
      verifiedOnly,
      sortByMySchool,
      visibleCount,
    });
  }, [
    location.key,
    routeKey,
    sortMode,
    typeFilter,
    schoolFilter,
    priceRange,
    verifiedOnly,
    sortByMySchool,
    visibleCount,
  ]);

  // Pull-to-refresh & trending lazy-fetch state
  const touchStartYRef = useRef<number | null>(null);
  const [pullDistance, setPullDistance] = useState(0);
  const hasFetchedTrendingRef = useRef(false);

  // Infinite scroll sentinel
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  const syncRecentlyViewed = useCallback(() => {
    setRecentlyViewed(getRecentlyViewed());
  }, []);

  const syncSavedListings = useCallback(() => {
    setSavedListings(getSavedListings());
  }, []);

  useEffect(() => {
    syncRecentlyViewed();
    syncSavedListings();
    window.addEventListener('epemarketplug:recently-viewed', syncRecentlyViewed);
    window.addEventListener(SAVED_LISTINGS_EVENT, syncSavedListings);
    window.addEventListener('storage', syncRecentlyViewed);
    window.addEventListener('storage', syncSavedListings);
    return () => {
      window.removeEventListener(
        'epemarketplug:recently-viewed',
        syncRecentlyViewed
      );
      window.removeEventListener(SAVED_LISTINGS_EVENT, syncSavedListings);
      window.removeEventListener('storage', syncRecentlyViewed);
      window.removeEventListener('storage', syncSavedListings);
    };
  }, [syncRecentlyViewed, syncSavedListings]);

  useEffect(() => {
    const handleHydrated = () => {
      const hydratedMixed = getFastCacheEnvelope<MixedFeedItem[]>('home_mixed_feed');
      if (hydratedMixed && hydratedMixed.data.length > 0) {
        setMixedItems((prev) =>
          hydratedMixed.isFull !== false || prev.length === 0
            ? hydratedMixed.data
            : prev
        );
        setLoading(false);
        primeMixedFeedEntities(
          hydratedMixed.data,
          hydratedMixed.isFull !== false
        );
      }
      const hydratedTrending = getFastCacheEnvelope<MixedFeedItem[]>('home_trending_feed');
      if (hydratedTrending && hydratedTrending.data.length > 0) {
        setTrendingItems((prev) =>
          hydratedTrending.isFull !== false || prev.length === 0
            ? hydratedTrending.data
            : prev
        );
      }
    };

    window.addEventListener(CACHE_HYDRATED_EVENT, handleHydrated);
    return () => {
      window.removeEventListener(CACHE_HYDRATED_EVENT, handleHydrated);
    };
  }, []);

  useEffect(() => {
    const unsubscribe = subscribeToPlatformSettings((settings) => {
      const enabled = Boolean(settings.homeInfiniteLoop);
      setHomeInfiniteLoop(enabled);
      setFastCache('home_infinite_loop', enabled);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    let cancelled = false;
    void fetchActiveFeaturedDeals().then((deals) => {
      if (!cancelled) {
        setFeaturedDeals(deals);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const loadFeeds = useCallback(async (isRefresh = false) => {
    const env = getFastCacheEnvelope<MixedFeedItem[]>('home_mixed_feed');
    const cachedMixed = env?.data || [];
    const hasCached = cachedMixed.length > 0;

    if (hasCached) {
      primeMixedFeedEntities(cachedMixed, env?.isFull !== false);
    }

    const strategy = resolveSyncStrategy({
      hasCached,
      lastSyncedAt: env?.syncedAt,
      lastFullSyncAt: env?.fullSyncAt,
      forceRefresh: isRefresh,
    });

    if (strategy === 'fresh-skip') {
      setLoading(false);
      setRefreshing(false);
      setError(null);
      return;
    }

    if (isRefresh) {
      setRefreshing(true);
      setHasMoreServerItems(true);
      setVisibleCount(PAGE_BATCH_SIZE);
      hasFetchedTrendingRef.current = false;
      void fetchActiveFeaturedDeals({ force: true }).then((deals) => {
        setFeaturedDeals(deals);
      });
    } else if (!hasCached) {
      setLoading(true);
    }
    setError(null);

    try {
      let nextMixed: MixedFeedItem[] = cachedMixed;

      if (strategy === 'delta-sync' && hasCached) {
        const { items, addedCount } = await getHomeMixedFeedDelta(cachedMixed, 40);
        nextMixed = items;
        if (addedCount === 0) {
          touchFastCache('home_mixed_feed');
        } else {
          setMixedItems(items);
          setFastCache('home_mixed_feed', items, {
            localData: compactMixedFeedForCache(items, 24),
            isFull: true,
          });
        }
      } else {
        const mixedResult = await getHomeMixedFeed(40);
        nextMixed = mixedResult;
        if (
          haveListsDiverged(
            mixedItemsRef.current,
            mixedResult,
            getMixedFeedItemSignature
          )
        ) {
          setMixedItems(mixedResult);
        }
        setFastCache('home_mixed_feed', mixedResult, {
          localData: compactMixedFeedForCache(mixedResult, 24),
          isFull: true,
        });
      }

      const derivedTrending = applyTwoHourTrendingShuffle(
        nextMixed.filter(
          (item) => item._type === 'item' || item._type === 'service'
        ),
        Date.now(),
        30
      );
      if (nextMixed.length === 0) {
        setTrendingItems([]);
        setFastCache('home_trending_feed', [], { localData: [], isFull: true });
      } else if (derivedTrending.length > 0) {
        setTrendingItems((prev) => (prev.length === 0 ? derivedTrending : prev));
        if (!getFastCache<MixedFeedItem[]>('home_trending_feed')?.length) {
          setFastCache('home_trending_feed', derivedTrending, {
            localData: compactMixedFeedForCache(derivedTrending, 24),
            isFull: true,
          });
        }
      }
    } catch (err) {
      if (!hasCached || isRefresh) {
        const message =
          err instanceof Error
            ? err.message
            : 'Failed to load marketplace feed. Please try again.';
        setError(message);
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadFeeds(false);
  }, [loadFeeds]);

  const mixedItemsRef = useRef(mixedItems);
  mixedItemsRef.current = mixedItems;
  const trendingItemsRef = useRef(trendingItems);
  trendingItemsRef.current = trendingItems;

  useBackgroundSync({
    enabled: true,
    onTick: useCallback(async ({ tickIndex, reason }) => {
      const result = await reconcileHomeMixedFeed({
        cachedMixed: mixedItemsRef.current,
        tickIndex,
        forceHeadCheck: reason === 'resume',
        limitPerCollection: 40,
      });

      if (result.changed || reason === 'resume' || (tickIndex > 0 && tickIndex % 12 === 0)) {
        void fetchActiveFeaturedDeals({ force: true })
          .then((deals) => {
            setFeaturedDeals(deals);
          })
          .catch(() => {});
      }

      if (!result.changed) {
        return;
      }

      const removedSet = new Set([
        ...result.removedProductIds.map((id) => `item:${id}`),
        ...result.removedProductIds.map((id) => `service:${id}`),
        ...result.removedStoreIds.map((id) => `store:${id}`),
        ...result.removedAccommodationIds.map((id) => `accommodation:${id}`),
      ]);
      const reconciledKeys = new Set(
        result.items.map((item) => `${item._type}:${item.id}`)
      );
      const oldestReconciledMs = result.items.reduce((min, item) => {
        const ms = getTimestampMillis(item.createdAt);
        return ms > 0 && ms < min ? ms : min;
      }, Infinity);
      const olderPreserved =
        oldestReconciledMs < Infinity
          ? mixedItemsRef.current.filter((item) => {
              const key = `${item._type}:${item.id}`;
              if (reconciledKeys.has(key) || removedSet.has(key)) return false;
              const ms = getTimestampMillis(item.createdAt);
              return ms > 0 && ms < oldestReconciledMs;
            })
          : [];
      const mergedItems = [...result.items, ...olderPreserved];

      if (
        haveListsDiverged(
          mixedItemsRef.current,
          mergedItems,
          getMixedFeedItemSignature
        )
      ) {
        setMixedItems(mergedItems);
        setFastCache('home_mixed_feed', mergedItems, {
          localData: compactMixedFeedForCache(mergedItems, 24),
          isFull: true,
        });
      }

      const hasProdOrSvc = result.items.some(
        (i) => i._type === 'item' || i._type === 'service'
      );
      if (!hasProdOrSvc) {
        if (trendingItemsRef.current.length > 0) {
          setTrendingItems([]);
        }
        setFastCache('home_trending_feed', [], { localData: [], isFull: true });
        return;
      }

      const removedProdSet = new Set(result.removedProductIds);
      const prevProdMixed = mixedItemsRef.current.filter(
        (i) => i._type === 'item' || i._type === 'service'
      );
      const nextProdMixed = result.items.filter(
        (i) => i._type === 'item' || i._type === 'service'
      );
      const prodSliceChanged = haveListsDiverged(
        prevProdMixed,
        nextProdMixed,
        getMixedFeedItemSignature
      );
      const prunedTrending =
        removedProdSet.size > 0
          ? trendingItemsRef.current.filter(
              (item) => !removedProdSet.has(item.id)
            )
          : trendingItemsRef.current;

      if (
        prodSliceChanged ||
        removedProdSet.size > 0 ||
        prunedTrending.length !== trendingItemsRef.current.length ||
        trendingItemsRef.current.length === 0
      ) {
        const freshTrendingRaw = await fetchHomeTrendingProductsFromServer();
        const nextTrending = freshTrendingRaw
          ? applyTwoHourTrendingShuffle(freshTrendingRaw, Date.now(), 30)
          : applyTwoHourTrendingShuffle(
              result.items.filter(
                (i) => i._type === 'item' || i._type === 'service'
              ),
              Date.now(),
              30
            );
        setTrendingItems(nextTrending);
        setFastCache('home_trending_feed', nextTrending, {
          localData: compactMixedFeedForCache(nextTrending, 24),
          isFull: true,
        });
      }
    }, []),
  });

  useEffect(() => {
    return subscribeToCacheSyncEvents((evt) => {
      if (evt.type === 'removed' && evt.ids.length > 0) {
        const remSet = new Set(evt.ids);
        const matchesRemoved = (item: MixedFeedItem) => {
          if (!remSet.has(item.id)) return false;
          if (evt.entityKind === 'store') return item._type === 'store';
          if (evt.entityKind === 'accommodation') {
            return item._type === 'accommodation';
          }
          if (evt.entityKind === 'legacyService') {
            return item._type === 'service' && Boolean(item.service && !item.product);
          }
          if (evt.entityKind === 'product') {
            return item._type === 'item' || (item._type === 'service' && Boolean(item.product));
          }
          return false;
        };
        setMixedItems((prev) => prev.filter((item) => !matchesRemoved(item)));
        setTrendingItems((prev) => prev.filter((item) => !matchesRemoved(item)));
        setFeaturedDeals((prev) =>
          prev.filter((deal) => {
            if (!remSet.has(deal.id)) return true;
            if (evt.entityKind === 'store') return deal.kind !== 'store';
            if (evt.entityKind === 'accommodation') {
              return deal.kind !== 'accommodation';
            }
            if (evt.entityKind === 'product') return deal.kind !== 'product';
            return true;
          })
        );
      } else if (evt.type === 'updated') {
        void loadFeeds(true);
        void fetchActiveFeaturedDeals({ force: true })
          .then((deals) => {
            setFeaturedDeals(deals);
          })
          .catch(() => {});
      }
    });
  }, [loadFeeds]);

  const handleSortTabChange = async (nextMode: HomeSortMode) => {
    setSortMode(nextMode);
    setVisibleCount(PAGE_BATCH_SIZE);

    if (nextMode === 'trending' && !hasFetchedTrendingRef.current && !loading) {
      hasFetchedTrendingRef.current = true;
      const trendingEnv = getFastCacheEnvelope<MixedFeedItem[]>('home_trending_feed');
      const strategy = resolveSyncStrategy({
        hasCached: Boolean(trendingEnv?.data?.length),
        lastSyncedAt: trendingEnv?.syncedAt,
        lastFullSyncAt: trendingEnv?.fullSyncAt,
        freshWindowMs: 10 * 60_000,
        fullReconcileMs: 60 * 60_000,
      });

      if (strategy === 'fresh-skip' && trendingEnv?.data) {
        primeMixedFeedEntities(
          trendingEnv.data,
          trendingEnv.isFull !== false
        );
        return;
      }

      const shouldShowSpinner = trendingItems.length === 0;
      if (shouldShowSpinner) {
        setTrendingLoading(true);
      }
      try {
        const freshTrending = await getTrendingItems();
        if (freshTrending.length > 0) {
          setTrendingItems(freshTrending);
          setFastCache('home_trending_feed', freshTrending, {
            localData: compactMixedFeedForCache(freshTrending, 24),
            isFull: true,
          });
        }
      } catch {
        // Keep derived/cached trending items if refresh fails transiently
      } finally {
        if (shouldShowSpinner) {
          setTrendingLoading(false);
        }
      }
    }
  };

  // Reset pagination batch only when filters/search actually change
  useEffect(() => {
    const prev = filterDepsRef.current;
    if (
      prev.activeSearch === activeSearch &&
      prev.verifiedOnly === verifiedOnly &&
      prev.sortByMySchool === effectiveSortByMySchool &&
      prev.schoolFilter === schoolFilter &&
      prev.priceRange === priceRange &&
      prev.typeFilter === typeFilter &&
      prev.sortMode === sortMode
    ) {
      return;
    }
    filterDepsRef.current = {
      activeSearch,
      verifiedOnly,
      sortByMySchool: effectiveSortByMySchool,
      schoolFilter,
      priceRange,
      typeFilter,
      sortMode,
    };
    setVisibleCount(PAGE_BATCH_SIZE);
  }, [
    activeSearch,
    verifiedOnly,
    effectiveSortByMySchool,
    schoolFilter,
    priceRange,
    typeFilter,
    sortMode,
  ]);

  const activeSourceList = useMemo(() => {
    if (sortMode === 'trending') {
      return trendingItems.length > 0 ? trendingItems : mixedItems;
    }
    return mixedItems;
  }, [sortMode, trendingItems, mixedItems]);

  const sellerIdsForSchools = useMemo(
    () => [
      ...activeSourceList.map((item) => item.sellerId),
      ...mixedItems.map((item) => item.sellerId),
    ],
    [activeSourceList, mixedItems]
  );
  const sellerSchoolsByUid = useSellerSchools(sellerIdsForSchools);

  const verifiedShopHighlights = useMemo(() => {
    const shopItems = mixedItems.filter(
      (item) => item._type === 'store' || item._type === 'service'
    );
    const verifiedFirst = [
      ...shopItems.filter((item) => item.isVerified),
      ...shopItems.filter((item) => !item.isVerified),
    ];
    return verifiedFirst.slice(0, 10).map((item) => {
      const liveSchool = sellerSchoolsByUid[item.sellerId];
      return liveSchool && item.sellerSchool !== liveSchool
        ? { ...item, sellerSchool: liveSchool }
        : item;
    });
  }, [mixedItems, sellerSchoolsByUid]);

  const processedFeed = useMemo(() => {
    const filtered = filterMixedFeedItems(activeSourceList, {
      verifiedOnly,
      searchQuery: activeSearch,
      typeFilter,
      schoolFilter,
      sellerSchoolsByUid,
      priceRange,
    });
    return sortMixedFeedItems(filtered, sortMode, {
      searchQuery: activeSearch,
      sortByMySchool: effectiveSortByMySchool,
      userSchool,
      sellerSchoolsByUid,
    });
  }, [
    activeSourceList,
    verifiedOnly,
    activeSearch,
    typeFilter,
    schoolFilter,
    priceRange,
    sortMode,
    effectiveSortByMySchool,
    userSchool,
    sellerSchoolsByUid,
  ]);

  const canFetchOlderFromServer = hasMoreServerItems && sortMode !== 'trending';
  const allowEndlessLoop =
    homeInfiniteLoop &&
    !activeSearch &&
    !canFetchOlderFromServer &&
    processedFeed.length > 0;

  const displayedFeed = useMemo(
    () =>
      buildContinuousHomeFeed(processedFeed, visibleCount, {
        sellerSchoolsByUid,
        allowLoop: allowEndlessLoop,
      }),
    [processedFeed, visibleCount, sellerSchoolsByUid, allowEndlessLoop]
  );

  useEffect(() => {
    if (displayedFeed.length === 0) return;
    warmUserProfilePics(
      displayedFeed.map((entry) => entry.item.sellerId),
      24
    );
  }, [displayedFeed]);

  const hasMore =
    !loading &&
    processedFeed.length > 0 &&
    (allowEndlessLoop ||
      visibleCount < processedFeed.length ||
      canFetchOlderFromServer);

  const loadCooldownRef = useRef(false);

  const loadOlderFeedItems = useCallback(async () => {
    if (
      loadingMoreServerRef.current ||
      !hasMoreServerItems ||
      loading ||
      refreshing
    ) {
      return;
    }

    loadingMoreServerRef.current = true;
    setLoadingMoreServer(true);
    try {
      const result = await getHomeMixedFeedOlder(mixedItemsRef.current, 20);
      setHasMoreServerItems(result.hasMore);
      if (result.addedItems.length > 0) {
        setMixedItems(result.items);
        setFastCache('home_mixed_feed', result.items, {
          localData: compactMixedFeedForCache(result.items, 24),
          isFull: true,
        });
      }
    } catch {
      setHasMoreServerItems(false);
    } finally {
      loadingMoreServerRef.current = false;
      setLoadingMoreServer(false);
    }
  }, [hasMoreServerItems, loading, refreshing]);

  const appendNextBatch = useCallback(() => {
    if (
      canFetchOlderFromServer &&
      visibleCount + PAGE_BATCH_SIZE >= processedFeed.length
    ) {
      void loadOlderFeedItems();
    }
    if (loadCooldownRef.current) return;
    loadCooldownRef.current = true;
    setVisibleCount((prev) => {
      const next = prev + PAGE_BATCH_SIZE;
      return allowEndlessLoop ? next : Math.min(processedFeed.length, next);
    });
    window.setTimeout(() => {
      loadCooldownRef.current = false;
    }, 90);
  }, [
    allowEndlessLoop,
    canFetchOlderFromServer,
    loadOlderFeedItems,
    processedFeed.length,
    visibleCount,
  ]);

  useEffect(() => {
    const node = sentinelRef.current;
    if (!node || !hasMore || loading) return;

    const maybeAppendIfNearBottom = () => {
      const rect = node.getBoundingClientRect();
      if (rect.top <= window.innerHeight + 800) {
        appendNextBatch();
      }
    };

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          appendNextBatch();
        }
      },
      { rootMargin: '800px 0px' }
    );

    observer.observe(node);

    let rafId: number | null = null;
    const handleScroll = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        maybeAppendIfNearBottom();
      });
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      observer.disconnect();
      window.removeEventListener('scroll', handleScroll);
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, [
    hasMore,
    loading,
    appendNextBatch,
    visibleCount,
    loadingMoreServer,
    processedFeed.length,
    allowEndlessLoop,
  ]);

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = searchQuery.trim();
    setActiveSearch(trimmed);
    const nextParams = new URLSearchParams(searchParams);
    if (trimmed) {
      nextParams.set('q', trimmed);
    } else {
      nextParams.delete('q');
    }
    setSearchParams(nextParams, { replace: true });
  };

  const handleClearHomeSearch = () => {
    setSearchQuery('');
    setActiveSearch('');
    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete('q');
    setSearchParams(nextParams, { replace: true });
  };

  // Touch Pull-to-Refresh Handlers
  const handleTouchStart = (e: TouchEvent<HTMLDivElement>) => {
    if (window.scrollY <= 2 && e.touches.length === 1 && !refreshing) {
      touchStartYRef.current = e.touches[0].clientY;
    } else {
      touchStartYRef.current = null;
    }
  };

  const handleTouchMove = (e: TouchEvent<HTMLDivElement>) => {
    if (touchStartYRef.current === null || refreshing) return;
    if (window.scrollY > 2) {
      touchStartYRef.current = null;
      setPullDistance(0);
      return;
    }
    const delta = e.touches[0].clientY - touchStartYRef.current;
    if (delta > 0) {
      setPullDistance(Math.min(delta * 0.5, 88));
    } else {
      setPullDistance(0);
    }
  };

  const handleTouchEnd = () => {
    if (touchStartYRef.current !== null && pullDistance >= PULL_REFRESH_THRESHOLD_PX) {
      void loadFeeds(true);
    }
    touchStartYRef.current = null;
    setPullDistance(0);
  };

  const isFeedSkeletonVisible = loading || (sortMode === 'trending' && trendingLoading);

  return (
    <div
      className="flex flex-col"
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
    >
      <SeoHead
        title="Epe Market Plug — The Official Epe Marketplace"
        description={SITE_TAGLINE}
      />
      {/* Pull-to-Refresh Indicator */}
      {(pullDistance > 12 || refreshing) && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center justify-center gap-2 py-2.5 bg-primary-50 dark:bg-slate-900 border-b border-primary-100 dark:border-slate-800 text-xs font-semibold text-primary-700 dark:text-primary-300 transition-all"
        >
          {refreshing ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Refreshing campus feed...</span>
            </>
          ) : pullDistance >= PULL_REFRESH_THRESHOLD_PX ? (
            <>
              <RefreshCw className="w-4 h-4" />
              <span>Release to refresh</span>
            </>
          ) : (
            <>
              <ArrowDown className="w-4 h-4" />
              <span>Pull down to refresh</span>
            </>
          )}
        </div>
      )}

      {/* Corporate 3-Slide Hero Showcase with Integrated Search */}
      <HeroShowcaseSlider
        searchQuery={searchQuery}
        activeSearch={activeSearch}
        onSearchQueryChange={setSearchQuery}
        onSearchSubmit={handleSearchSubmit}
        onClearSearch={handleClearHomeSearch}
      />

      {/* Saved Bookmarks Shortlist (Local browser persistence for guests & buyers) */}
      <SavedListingsRow items={savedListings} />

      {/* Recently Viewed Row ("Jump Back In") */}
      <RecentlyViewedRow items={recentlyViewed} />

      {/* Admin-Controlled Featured Campus Deals */}
      {!activeSearch && <FeaturedDealsSection deals={featuredDeals} />}

      {/* Verified Epe Shops & Services Horizontal Sliding Spotlight */}
      {!activeSearch && <VerifiedShopsSlider items={verifiedShopHighlights} />}

      {/* Mixed Campus Feed with Sort Tabs, School Filter, Budget Filter & Infinite Scroll */}
      <section
        aria-label="Campus mixed feed"
        className="max-w-7xl w-full mx-auto px-3.5 sm:px-6 py-8 pb-20 md:pb-12 space-y-5"
      >
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
              {sortMode === 'trending'
                ? 'Trending Around Epe'
                : sortMode === 'top_rated'
                  ? 'Top Rated Sellers & Stores'
                  : 'Explore Listings'}
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              {sortMode === 'trending'
                ? 'Hot items and services rotated automatically every 2 hours.'
                : 'Live items, campus services, stores, and rooms across Epe Marketplace.'}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadFeeds(true)}
              disabled={refreshing || loading}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60 transition-colors"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>Refresh</span>
            </button>
            <Link
              to="/marketplace"
              className="text-xs sm:text-sm font-semibold text-brand-blue dark:text-blue-400 hover:text-primary-700 dark:hover:text-blue-300 inline-flex items-center gap-1 px-2 py-2 whitespace-nowrap shrink-0"
            >
              Explore Marketplace <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>

        {/* Sort Tabs, School Filter, Budget Filter & Verified Checkbox Toolbar */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-700 rounded-2xl p-3 sm:p-4 shadow-sm space-y-3">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            {/* Sort Tabs */}
            <div
              role="tablist"
              aria-label="Feed sort order"
              className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg self-start max-w-full overflow-x-auto"
            >
              {SORT_TABS.map((tab) => {
                const Icon = tab.icon;
                const active = sortMode === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => void handleSortTabChange(tab.id)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-all duration-150 ${
                      active
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <Icon
                      className={`w-3.5 h-3.5 ${
                        active
                          ? tab.id === 'trending'
                            ? 'text-brand-orange'
                            : tab.id === 'top_rated'
                              ? 'text-amber-500'
                              : 'text-brand-blue dark:text-blue-400'
                          : 'text-slate-400'
                      }`}
                      aria-hidden="true"
                    />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
              {/* Public School Filter (Available for Everyone / Unregistered Buyers) */}
              <SchoolFilterSelect
                id="home-school-filter"
                value={schoolFilter}
                onChange={setSchoolFilter}
                hideLabel
                className="w-full sm:w-52"
              />

              {userSchool && (
                <SortByMySchoolButton
                  school={userSchool}
                  active={effectiveSortByMySchool}
                  onToggle={() => setSortByMySchool((prev) => !prev)}
                />
              )}

              {/* Verified Filter Checkbox */}
              <label className="inline-flex items-center gap-2 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 cursor-pointer select-none py-1">
                <input
                  type="checkbox"
                  checked={verifiedOnly}
                  onChange={(e) => setVerifiedOnly(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 dark:border-slate-600 dark:bg-slate-800 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                />
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                  <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
                  <span>Verified Sellers</span>
                </span>
              </label>
            </div>
          </div>

          {/* Content Type + Budget Filter Row */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5 pt-2.5 border-t border-slate-100 dark:border-slate-800 min-w-0 max-w-full">
            <div className="flex flex-wrap items-center gap-2 min-w-0 max-w-full">
              <div className="flex items-center gap-1.5 max-w-full min-w-0 overflow-x-auto hide-scrollbar">
                {TYPE_FILTERS.map((opt) => {
                  const active = typeFilter === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setTypeFilter(opt.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 border transition-colors ${
                        active
                          ? 'bg-brand-blue text-white border-brand-blue'
                          : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              <span aria-hidden="true" className="hidden sm:inline text-slate-300 dark:text-slate-700">
                |
              </span>

              <div className="flex items-center gap-1.5 max-w-full min-w-0 overflow-x-auto hide-scrollbar">
                {MARKETPLACE_PRICE_RANGES.map((opt) => {
                  const active = priceRange === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setPriceRange(opt.value)}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 border transition-colors ${
                        active
                          ? 'bg-brand-orange text-white border-brand-orange font-semibold'
                          : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {!isFeedSkeletonVisible && (
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                {processedFeed.length}{' '}
                {processedFeed.length === 1 ? 'listing' : 'listings'}
              </p>
            )}
          </div>
        </div>

        {/* Feed Content */}
        {isFeedSkeletonVisible ? (
          <div
            role="status"
            aria-label="Loading campus feed"
            className="grid grid-cols-2 lg:grid-cols-3 gap-3.5 sm:gap-5"
          >
            {Array.from({ length: 6 }).map((_, index) => (
              <CardSkeleton key={index} />
            ))}
          </div>
        ) : error ? (
          <ErrorState message={error} onRetry={() => void loadFeeds(false)} />
        ) : processedFeed.length === 0 ? (
          <EmptyState
            icon={
              activeSearch ||
              verifiedOnly ||
              typeFilter !== 'all' ||
              schoolFilter !== 'all' ||
              priceRange !== 'all'
                ? SearchX
                : ShoppingBag
            }
            title={
              activeSearch ||
              verifiedOnly ||
              typeFilter !== 'all' ||
              schoolFilter !== 'all' ||
              priceRange !== 'all'
                ? 'No matching listings found'
                : 'Nothing here yet'
            }
            description={
              verifiedOnly
                ? 'No listings from verified sellers matched your current filter. Try turning off the Verified filter.'
                : activeSearch
                  ? `No listings matched "${activeSearch}".`
                  : schoolFilter !== 'all' || priceRange !== 'all'
                    ? 'Try widening your school or budget filter to view more Epe listings.'
                    : 'Be the first to post a product, service, store, or room on Epe Market Plug.'
            }
            actionLabel={
              activeSearch ||
              verifiedOnly ||
              typeFilter !== 'all' ||
              schoolFilter !== 'all' ||
              priceRange !== 'all'
                ? 'Reset Feed Filters'
                : 'Post a Listing'
            }
            onAction={
              activeSearch ||
              verifiedOnly ||
              typeFilter !== 'all' ||
              schoolFilter !== 'all' ||
              priceRange !== 'all'
                ? () => {
                    setVerifiedOnly(false);
                    setTypeFilter('all');
                    setSchoolFilter('all');
                    setPriceRange('all');
                    handleClearHomeSearch();
                  }
                : undefined
            }
            actionTo={
              activeSearch ||
              verifiedOnly ||
              typeFilter !== 'all' ||
              schoolFilter !== 'all' ||
              priceRange !== 'all'
                ? undefined
                : '/marketplace/create'
            }
          />
        ) : (
          <div className="space-y-6">
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-3.5 sm:gap-5">
              {displayedFeed.map((entry, index) => (
                <MixedFeedCard
                  key={entry.renderKey}
                  item={entry.item}
                  priority={index < 4}
                />
              ))}
            </div>

            {/* Endless Scroll Sentinel */}
            {hasMore && (
              <div
                ref={sentinelRef}
                aria-hidden="true"
                className="flex items-center justify-center gap-2 py-6 text-xs font-medium text-slate-400 dark:text-slate-500"
              >
                <Loader2 className="w-4 h-4 animate-spin text-brand-blue" />
                <span>Loading more listings...</span>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
