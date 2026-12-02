import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { BackButton } from '../../components/ui/BackButton';
import {
  Building2,
  Plus,
  Search,
  SearchX,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import {
  fetchApprovedAccommodations,
  fetchApprovedAccommodationsDelta,
  primeAccommodationsIntoCache,
} from '../../lib/accommodationService';
import { reconcileAccommodationsSlice } from '../../lib/backgroundSync';
import {
  ACCOMMODATION_PRICE_RANGES,
  ACCOMMODATION_TYPE_OPTIONS,
  AccommodationPriceRange,
  filterAccommodations,
} from '../../lib/accommodationHelpers';
import { compactListingsForCache } from '../../lib/firestoreQueryCache';
import { getTimestampMillis } from '../../lib/homeHelpers';
import {
  CACHE_HYDRATED_EVENT,
  getFastCache,
  getFastCacheEnvelope,
  setFastCache,
  touchFastCache,
} from '../../lib/fastCache';
import {
  getEntityContentSignature,
  getNewestCreatedAtMs,
  haveListsDiverged,
  mergeDeltaEntities,
  resolveSyncStrategy,
  subscribeToCacheSyncEvents,
} from '../../lib/syncCache';
import { useAuth } from '../../contexts/AuthContext';
import { useBackgroundSync } from '../../lib/useBackgroundSync';
import { useSellerSchools } from '../../lib/useSellerSchools';
import {
  buildRouteKey,
  getSavedRouteViewState,
  saveRouteViewState,
} from '../../lib/feedScrollState';
import { Accommodation } from '../../types';
import { Button } from '../../components/ui/Button';
import { CardSkeletonGrid } from '../../components/feedback/Loading';
import { EmptyState } from '../../components/feedback/EmptyState';
import { ErrorState } from '../../components/feedback/ErrorState';
import { AccommodationCard } from '../../components/marketplace/AccommodationCard';
import { SchoolFilterSelect } from '../../components/marketplace/SchoolFilterSelect';
import { SortByMySchoolButton } from '../../components/marketplace/SortByMySchoolButton';
import { AccommodationSubNav } from '../../components/accommodation/AccommodationSubNav';
import { SeoHead } from '../../components/seo/SeoHead';

interface AccommodationViewState {
  selectedType: string;
  selectedPriceRange: AccommodationPriceRange;
  locationQuery: string;
  schoolFilter?: string;
  sortByMySchool?: boolean;
}

export function AccommodationIndex() {
  const { user, profile } = useAuth();
  const userSchool =
    user && profile?.campus?.trim() ? profile.campus.trim() : '';
  const location = useLocation();
  const routeKey = buildRouteKey(location.pathname, location.search);

  const restoredView = useMemo(() => {
    const navState = location.state as { freshFeed?: boolean } | null;
    return !navState?.freshFeed
      ? getSavedRouteViewState<AccommodationViewState>(location.key, routeKey)
      : undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.key, routeKey]);

  const [accommodations, setAccommodations] = useState<Accommodation[]>(
    () => getFastCache<Accommodation[]>('accommodations_feed') || []
  );
  const [loading, setLoading] = useState(
    () => (getFastCache<Accommodation[]>('accommodations_feed') || []).length === 0
  );
  const [error, setError] = useState<string | null>(null);

  const [selectedType, setSelectedType] = useState<string>(
    () => restoredView?.selectedType ?? 'all'
  );
  const [selectedPriceRange, setSelectedPriceRange] =
    useState<AccommodationPriceRange>(
      () => restoredView?.selectedPriceRange ?? 'all'
    );
  const [locationQuery, setLocationQuery] = useState<string>(
    () => restoredView?.locationQuery ?? ''
  );
  const [schoolFilter, setSchoolFilter] = useState<string>(
    () => restoredView?.schoolFilter ?? 'all'
  );
  const [sortByMySchool, setSortByMySchool] = useState<boolean>(
    () => restoredView?.sortByMySchool ?? false
  );
  const effectiveSortByMySchool = Boolean(userSchool) && sortByMySchool;

  useEffect(() => {
    saveRouteViewState<AccommodationViewState>(location.key, routeKey, {
      selectedType,
      selectedPriceRange,
      locationQuery,
      schoolFilter,
      sortByMySchool,
    });
  }, [
    location.key,
    routeKey,
    selectedType,
    selectedPriceRange,
    locationQuery,
    schoolFilter,
    sortByMySchool,
  ]);

  useEffect(() => {
    const handleHydrated = () => {
      const hydrated = getFastCacheEnvelope<Accommodation[]>('accommodations_feed');
      if (hydrated && hydrated.data.length > 0) {
        setAccommodations((prev) =>
          hydrated.isFull !== false || prev.length === 0
            ? hydrated.data
            : prev
        );
        setLoading(false);
        primeAccommodationsIntoCache(
          hydrated.data,
          hydrated.isFull !== false
        );
      }
    };

    window.addEventListener(CACHE_HYDRATED_EVENT, handleHydrated);
    return () => {
      window.removeEventListener(CACHE_HYDRATED_EVENT, handleHydrated);
    };
  }, []);

  const loadAccommodations = useCallback(async (forceRefresh = false) => {
    const env = getFastCacheEnvelope<Accommodation[]>('accommodations_feed');
    const cached = env?.data || [];
    const hasCached = cached.length > 0;

    if (hasCached) {
      primeAccommodationsIntoCache(cached, env?.isFull !== false);
      setLoading(false);
    } else {
      setLoading(true);
    }

    const strategy = resolveSyncStrategy({
      hasCached,
      lastSyncedAt: env?.syncedAt,
      lastFullSyncAt: env?.fullSyncAt,
      forceRefresh,
    });

    if (strategy === 'fresh-skip') {
      setLoading(false);
      setError(null);
      return;
    }

    setError(null);
    try {
      if (strategy === 'delta-sync' && hasCached) {
        const newestMs = getNewestCreatedAtMs(cached);
        const delta = await fetchApprovedAccommodationsDelta(newestMs);
        if (delta.length === 0) {
          touchFastCache('accommodations_feed');
        } else {
          const merged = mergeDeltaEntities(
            cached,
            delta,
            (item) => item.id,
            (item) => getTimestampMillis(item.createdAt),
            60
          );
          setAccommodations(merged);
          setFastCache('accommodations_feed', merged, {
            localData: compactListingsForCache(merged, 24),
            isFull: true,
          });
        }
      } else {
        const items = await fetchApprovedAccommodations();
        setAccommodations(items);
        setFastCache('accommodations_feed', items, {
          localData: compactListingsForCache(items, 24),
          isFull: true,
        });
      }
    } catch (err) {
      if (!hasCached) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Unable to load accommodation listings right now.';
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAccommodations();
  }, [loadAccommodations]);

  const accommodationsRef = useRef(accommodations);
  accommodationsRef.current = accommodations;

  useBackgroundSync({
    enabled: true,
    onTick: useCallback(async ({ tickIndex, reason }) => {
      const res = await reconcileAccommodationsSlice({
        cachedItems: accommodationsRef.current,
        tickIndex,
        forceHeadCheck: reason === 'resume',
      });
      if (!res.changed) return;
      if (
        haveListsDiverged(
          accommodationsRef.current,
          res.items,
          getEntityContentSignature
        )
      ) {
        setAccommodations(res.items);
        setFastCache('accommodations_feed', res.items, {
          localData: compactListingsForCache(res.items, 24),
          isFull: true,
        });
      }
    }, []),
  });

  useEffect(() => {
    return subscribeToCacheSyncEvents((evt) => {
      if (evt.type === 'removed' && evt.entityKind === 'accommodation' && evt.ids.length > 0) {
        const remSet = new Set(evt.ids);
        setAccommodations((prev) =>
          prev.filter((item) => !item.id || !remSet.has(item.id))
        );
      } else if (
        evt.type === 'updated' &&
        (!evt.entityKind || evt.entityKind === 'accommodation')
      ) {
        void loadAccommodations(true);
      }
    });
  }, [loadAccommodations]);

  const ownerIdsForSchools = useMemo(
    () => accommodations.map((a) => a.ownerId),
    [accommodations]
  );
  const sellerSchoolsByUid = useSellerSchools(ownerIdsForSchools);

  const filteredListings = useMemo(
    () =>
      filterAccommodations(accommodations, {
        type: selectedType,
        priceRange: selectedPriceRange,
        locationQuery,
        schoolFilter,
        sortByMySchool: effectiveSortByMySchool,
        userSchool,
        sellerSchoolsByUid,
      }),
    [
      accommodations,
      selectedType,
      selectedPriceRange,
      locationQuery,
      schoolFilter,
      effectiveSortByMySchool,
      userSchool,
      sellerSchoolsByUid,
    ]
  );

  const hasActiveFilters =
    selectedType !== 'all' ||
    selectedPriceRange !== 'all' ||
    schoolFilter !== 'all' ||
    Boolean(locationQuery.trim());

  const handleResetFilters = () => {
    setSelectedType('all');
    setSelectedPriceRange('all');
    setLocationQuery('');
    setSchoolFilter('all');
  };

  return (
    <div className="max-w-7xl w-full mx-auto px-3.5 sm:px-6 py-6 sm:py-8 pb-24 md:pb-12 space-y-5 sm:space-y-6">
      <SeoHead
        title="Off-Campus Accommodation"
        ogTitle="Off-Campus Accommodation | Epe Market Plug"
        description="Verified student rooms, self-contains, and shared lodges around Epe and nearby institutions."
      />
      <AccommodationSubNav
        actionSlot={
          <Link to="/accommodation/create" className="w-full sm:w-auto">
            <Button variant="primary" size="sm" fullWidth className="sm:w-auto">
              <Plus className="w-4 h-4" />
              <span>List Accommodation</span>
            </Button>
          </Link>
        }
      />

      {/* Page Heading */}
      <div className="space-y-1 min-w-0">
        <BackButton fallbackPath="/" fallbackLabel="Back to Home" />
        <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
          Off-Campus Accommodation
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Verified student rooms, self-contains, and shared lodges across Epe campuses and communities.
        </p>
      </div>

      {/* Sticky Filters Toolbar */}
      <section
        aria-label="Filter accommodation"
        className="sticky top-14 md:top-16 z-30 -mx-3.5 sm:mx-0 px-3.5 sm:px-0 py-2 bg-slate-50/95 dark:bg-slate-950/95 backdrop-blur-sm"
      >
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-sm p-2.5 sm:p-4 space-y-2.5 sm:space-y-3">
          <div className="hidden sm:flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-800 dark:text-slate-100">
              <SlidersHorizontal className="w-4 h-4 text-primary-600 dark:text-blue-400" />
              <span>Filter Accommodation</span>
            </div>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 transition-all duration-200"
              >
                <X className="w-3.5 h-3.5" />
                <span>Reset Filters</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3">
            <div className="space-y-1 min-w-0">
              <label
                htmlFor="filter-type"
                className="hidden sm:block text-xs font-medium text-slate-600 dark:text-slate-300"
              >
                Property Type
              </label>
              <select
                id="filter-type"
                aria-label="Property Type"
                value={selectedType}
                onChange={(e) => setSelectedType(e.target.value)}
                className="block w-full min-w-0 px-2.5 sm:px-3 py-2 text-base sm:text-sm text-slate-900 dark:text-white bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all duration-200"
              >
                <option value="all">All Types</option>
                {ACCOMMODATION_TYPE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1 min-w-0">
              <label
                htmlFor="filter-price"
                className="hidden sm:block text-xs font-medium text-slate-600 dark:text-slate-300"
              >
                Annual Rent Range
              </label>
              <select
                id="filter-price"
                aria-label="Annual Rent Range"
                value={selectedPriceRange}
                onChange={(e) =>
                  setSelectedPriceRange(e.target.value as AccommodationPriceRange)
                }
                className="block w-full min-w-0 px-2.5 sm:px-3 py-2 text-base sm:text-sm text-slate-900 dark:text-white bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all duration-200"
              >
                {ACCOMMODATION_PRICE_RANGES.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="col-span-2 sm:col-span-1 space-y-1 min-w-0">
              <label
                htmlFor="filter-location"
                className="hidden sm:block text-xs font-medium text-slate-600 dark:text-slate-300"
              >
                Location or Keyword
              </label>
              <div className="relative flex items-center gap-2 min-w-0">
                <div className="relative flex-1 min-w-0">
                  <Search className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="filter-location"
                    type="search"
                    value={locationQuery}
                    onChange={(e) => setLocationQuery(e.target.value)}
                    placeholder="Search location (Gate, Igbogbo, Epe)..."
                    aria-label="Location or Keyword"
                    className="block w-full min-w-0 pl-9 pr-3 py-2 text-base sm:text-sm text-slate-900 dark:text-white bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all duration-200"
                  />
                </div>
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    aria-label="Reset filters"
                    className="sm:hidden px-2.5 py-2 rounded-lg text-xs font-semibold text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/60 shrink-0"
                  >
                    Reset
                  </button>
                )}
              </div>
            </div>

            <SchoolFilterSelect
              id="accommodation-school-filter"
              value={schoolFilter}
              onChange={setSchoolFilter}
              label="School"
              className="col-span-2 sm:col-span-1"
            />
          </div>

          {userSchool && (
            <div className="flex items-center justify-between gap-2 pt-1">
              <SortByMySchoolButton
                school={userSchool}
                active={effectiveSortByMySchool}
                onToggle={() => setSortByMySchool((prev) => !prev)}
              />
            </div>
          )}
        </div>
      </section>

      {/* Listings Grid */}
      {loading ? (
        <CardSkeletonGrid
          count={6}
          columns={3}
          label="Loading approved accommodation..."
        />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void loadAccommodations()} />
      ) : filteredListings.length === 0 ? (
        <EmptyState
          icon={hasActiveFilters ? SearchX : Building2}
          title={hasActiveFilters ? 'No lodges matched' : 'Nothing here yet'}
          description={
            hasActiveFilters
              ? 'Try clearing your filters or searching a wider area around Epe campus.'
              : 'Be the first to post in this category. Have a vacant student room or lodge? List it now!'
          }
          actionLabel={hasActiveFilters ? 'Clear Filters' : 'Post a Listing'}
          actionTo={hasActiveFilters ? undefined : '/accommodation/create'}
          onAction={hasActiveFilters ? handleResetFilters : undefined}
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-6">
          {filteredListings.map((item, index) => (
            <AccommodationCard
              key={item.id || item.title}
              accommodation={item}
              sellerSchool={
                sellerSchoolsByUid[item.ownerId] || item.ownerSnapshot?.campus
              }
              priority={index < 3}
            />
          ))}
        </div>
      )}
    </div>
  );
}
