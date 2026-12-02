const SCROLL_STORAGE_PREFIX = 'epemarket_scroll_v1:';
const VIEW_STATE_STORAGE_PREFIX = 'epemarket_view_v1:';
const ROUTE_TRAIL_STORAGE_KEY = 'epemarket_route_trail_v1';
const LAST_ACTIVE_ROUTE_STORAGE_KEY = 'epemarket_last_active_route_v1';
const MAX_STORED_SCROLL_ENTRIES = 40;
const MAX_ROUTE_TRAIL_ENTRIES = 30;

const scrollByHistoryKey = new Map<string, number>();
const scrollByRouteKey = new Map<string, number>();
const feedViewStateByKey = new Map<string, unknown>();
let inAppRouteTrail: string[] = [];

const PRIMARY_FEED_PATHS = new Set([
  '/',
  '/marketplace',
  '/services',
  '/accommodation',
  '/roommates',
  '/accommodation/roommates',
]);

const NON_RESUMABLE_PREFIXES = [
  '/login',
  '/signup',
  '/forgot-password',
  '/verify-email',
  '/auth/',
  '/admin',
];

function safeReadStorage(key: string): string | null {
  try {
    if (typeof window === 'undefined') return null;
    if (window.sessionStorage) {
      const sVal = window.sessionStorage.getItem(key);
      if (sVal !== null) return sVal;
    }
    if (window.localStorage) {
      return window.localStorage.getItem(key);
    }
    return null;
  } catch {
    return null;
  }
}

function safeWriteStorage(key: string, value: string): void {
  try {
    if (typeof window === 'undefined') return;
    if (window.sessionStorage) {
      window.sessionStorage.setItem(key, value);
    }
    if (window.localStorage) {
      window.localStorage.setItem(key, value);
    }
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

function safeRemoveStoragePrefix(prefix: string): void {
  try {
    if (typeof window === 'undefined') return;
    for (const store of [window.sessionStorage, window.localStorage]) {
      if (!store) continue;
      for (let i = store.length - 1; i >= 0; i -= 1) {
        const k = store.key(i);
        if (k && k.startsWith(prefix)) {
          store.removeItem(k);
        }
      }
    }
  } catch {
    // Ignore storage errors
  }
}

function readPersistedScroll(storageKey: string): number | undefined {
  const raw = safeReadStorage(`${SCROLL_STORAGE_PREFIX}${storageKey}`);
  if (raw === null) return undefined;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : undefined;
}

function writePersistedScroll(storageKey: string, value: number): void {
  safeWriteStorage(
    `${SCROLL_STORAGE_PREFIX}${storageKey}`,
    String(Math.max(0, Math.round(value)))
  );
}

function toJsonSafeViewState<T>(state: T): T {
  if (!state || typeof state !== 'object') {
    return state;
  }
  const clone: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(state as Record<string, unknown>)) {
    // Strip unserializable Firestore QueryDocumentSnapshot / live objects cleanly
    if (k === 'lastVisibleDoc') {
      clone[k] = null;
      continue;
    }
    clone[k] = v;
  }
  return clone as T;
}

function readPersistedViewState<T>(storageKey: string): T | undefined {
  const raw = safeReadStorage(`${VIEW_STATE_STORAGE_PREFIX}${storageKey}`);
  if (!raw) return undefined;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return undefined;
  }
}

function writePersistedViewState<T>(storageKey: string, state: T): void {
  try {
    const safeCopy = toJsonSafeViewState(state);
    safeWriteStorage(
      `${VIEW_STATE_STORAGE_PREFIX}${storageKey}`,
      JSON.stringify(safeCopy)
    );
  } catch {
    // Ignore serialization/quota errors
  }
}

function trimMap<K, V>(
  map: Map<K, V>,
  maxEntries = MAX_STORED_SCROLL_ENTRIES
): void {
  while (map.size > maxEntries) {
    const firstKey = map.keys().next().value;
    if (firstKey === undefined) break;
    map.delete(firstKey);
  }
}

export function buildRouteKey(pathname: string, search = ''): string {
  return `${pathname || '/'}${search || ''}`;
}

export function isPrimaryFeedPath(pathname: string): boolean {
  return PRIMARY_FEED_PATHS.has(pathname || '/');
}

export function saveRouteScroll(
  historyKey: string | undefined,
  routeKey: string,
  scrollY: number
): void {
  if (!Number.isFinite(scrollY) || scrollY < 0) return;
  const normalizedY = Math.round(scrollY);

  if (historyKey && historyKey !== 'default') {
    scrollByHistoryKey.set(historyKey, normalizedY);
    trimMap(scrollByHistoryKey);
    writePersistedScroll(`k:${historyKey}`, normalizedY);
  }

  if (routeKey) {
    scrollByRouteKey.set(routeKey, normalizedY);
    trimMap(scrollByRouteKey);
    writePersistedScroll(`r:${routeKey}`, normalizedY);
  }
}

export function getSavedRouteScroll(
  historyKey: string | undefined,
  routeKey: string
): number | undefined {
  if (historyKey && historyKey !== 'default') {
    const mem = scrollByHistoryKey.get(historyKey);
    if (typeof mem === 'number') return mem;
    const persistedVal = readPersistedScroll(`k:${historyKey}`);
    if (typeof persistedVal === 'number') {
      scrollByHistoryKey.set(historyKey, persistedVal);
      return persistedVal;
    }
  }

  if (routeKey) {
    const routeMem = scrollByRouteKey.get(routeKey);
    if (typeof routeMem === 'number') return routeMem;
    const routePersistedVal = readPersistedScroll(`r:${routeKey}`);
    if (typeof routePersistedVal === 'number') {
      scrollByRouteKey.set(routeKey, routePersistedVal);
      return routePersistedVal;
    }
  }

  return undefined;
}

export function saveRouteViewState<T>(
  historyKey: string | undefined,
  routeKey: string,
  state: T
): void {
  if (historyKey && historyKey !== 'default') {
    feedViewStateByKey.set(`k:${historyKey}`, state);
    writePersistedViewState(`k:${historyKey}`, state);
  }
  if (routeKey) {
    feedViewStateByKey.set(`r:${routeKey}`, state);
    writePersistedViewState(`r:${routeKey}`, state);
  }
  trimMap(feedViewStateByKey);
}

export function getSavedRouteViewState<T>(
  historyKey: string | undefined,
  routeKey: string
): T | undefined {
  if (historyKey && historyKey !== 'default') {
    const keyHit = feedViewStateByKey.get(`k:${historyKey}`);
    if (keyHit !== undefined) return keyHit as T;
    const persistedKeyHit = readPersistedViewState<T>(`k:${historyKey}`);
    if (persistedKeyHit !== undefined) {
      feedViewStateByKey.set(`k:${historyKey}`, persistedKeyHit);
      return persistedKeyHit;
    }
  }
  if (routeKey) {
    const routeHit = feedViewStateByKey.get(`r:${routeKey}`);
    if (routeHit !== undefined) return routeHit as T;
    const persistedRouteHit = readPersistedViewState<T>(`r:${routeKey}`);
    if (persistedRouteHit !== undefined) {
      feedViewStateByKey.set(`r:${routeKey}`, persistedRouteHit);
      return persistedRouteHit;
    }
  }
  return undefined;
}

export function hasSavedFeedStateForRoute(
  historyKey: string | undefined,
  routeKey: string
): boolean {
  const savedScroll = getSavedRouteScroll(historyKey, routeKey);
  if (typeof savedScroll === 'number' && savedScroll > 0) {
    return true;
  }
  return getSavedRouteViewState(historyKey, routeKey) !== undefined;
}

function readPersistedTrail(): string[] {
  const raw = safeReadStorage(ROUTE_TRAIL_STORAGE_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter(
          (item): item is string => typeof item === 'string' && item.startsWith('/')
        )
      : [];
  } catch {
    return [];
  }
}

function writePersistedTrail(trail: string[]): void {
  try {
    safeWriteStorage(
      ROUTE_TRAIL_STORAGE_KEY,
      JSON.stringify(trail.slice(-MAX_ROUTE_TRAIL_ENTRIES))
    );
  } catch {
    // Ignore storage errors
  }
}

function ensureRouteTrailLoaded(): string[] {
  if (inAppRouteTrail.length === 0) {
    const persisted = readPersistedTrail();
    if (persisted.length > 0) {
      inAppRouteTrail = persisted;
    }
  }
  return inAppRouteTrail;
}

export function recordInAppRoute(
  routeKey: string,
  navigationType: 'POP' | 'PUSH' | 'REPLACE'
): void {
  if (!routeKey || !routeKey.startsWith('/')) return;
  const trail = ensureRouteTrailLoaded();

  if (navigationType === 'POP') {
    const existingIndex = trail.lastIndexOf(routeKey);
    if (existingIndex !== -1) {
      inAppRouteTrail = trail.slice(0, existingIndex + 1);
    } else if (trail.length > 1 && trail[trail.length - 1] !== routeKey) {
      inAppRouteTrail = [...trail.slice(0, -1), routeKey];
    } else if (trail.length === 0) {
      inAppRouteTrail = [routeKey];
    }
  } else if (navigationType === 'REPLACE') {
    if (trail.length === 0) {
      inAppRouteTrail = [routeKey];
    } else {
      inAppRouteTrail = [...trail.slice(0, -1), routeKey];
    }
  } else {
    if (trail[trail.length - 1] !== routeKey) {
      inAppRouteTrail = [...trail, routeKey].slice(-MAX_ROUTE_TRAIL_ENTRIES);
    }
  }

  writePersistedTrail(inAppRouteTrail);
}

export function getPreviousInAppRoute(currentRouteKey?: string): string | null {
  const trail = ensureRouteTrailLoaded();
  if (trail.length < 2) return null;

  if (currentRouteKey) {
    for (let i = trail.length - 1; i >= 1; i -= 1) {
      if (trail[i] === currentRouteKey) {
        for (let j = i - 1; j >= 0; j -= 1) {
          if (trail[j] !== currentRouteKey) {
            return trail[j];
          }
        }
      }
    }
  }

  for (let i = trail.length - 2; i >= 0; i -= 1) {
    if (!currentRouteKey || trail[i] !== currentRouteKey) {
      return trail[i];
    }
  }

  return null;
}

export function hasInAppBackHistory(
  historyState: unknown = typeof window !== 'undefined'
    ? window.history.state
    : null,
  locationKey?: string,
  currentRouteKey?: string
): boolean {
  if (
    historyState &&
    typeof historyState === 'object' &&
    typeof (historyState as { idx?: unknown }).idx === 'number'
  ) {
    if ((historyState as { idx: number }).idx > 0) {
      return true;
    }
    return getPreviousInAppRoute(currentRouteKey) !== null;
  }

  if (getPreviousInAppRoute(currentRouteKey) !== null) {
    return true;
  }

  return Boolean(locationKey && locationKey !== 'default');
}

export function isResumableRoute(routeKey: string): boolean {
  if (!routeKey || !routeKey.startsWith('/')) return false;
  const pathname = routeKey.split('?')[0].split('#')[0] || '/';
  return !NON_RESUMABLE_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(prefix)
  );
}

export function saveLastActiveRoute(routeKey: string): void {
  if (!isResumableRoute(routeKey)) return;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(LAST_ACTIVE_ROUTE_STORAGE_KEY, routeKey);
    }
  } catch {
    // Ignore storage errors
  }
}

export function getColdResumeRoute(currentRouteKey = '/'): string | null {
  if (currentRouteKey !== '/') return null;
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const saved = window.localStorage.getItem(LAST_ACTIVE_ROUTE_STORAGE_KEY);
    if (!saved || saved === '/' || !isResumableRoute(saved)) {
      return null;
    }
    return saved;
  } catch {
    return null;
  }
}

export function getScrollActionForNavigation(params: {
  navigationType: 'POP' | 'PUSH' | 'REPLACE';
  pathnameChanged: boolean;
  shouldRestoreOnReturn?: boolean;
  explicitResetToTop?: boolean;
}): 'restore' | 'reset-top' | 'none' {
  if (params.navigationType === 'POP') {
    return 'restore';
  }
  if (params.pathnameChanged) {
    if (params.explicitResetToTop) {
      return 'reset-top';
    }
    if (params.shouldRestoreOnReturn) {
      return 'restore';
    }
    return 'reset-top';
  }
  return 'none';
}

export function resetFeedScrollStateForTests(): void {
  scrollByHistoryKey.clear();
  scrollByRouteKey.clear();
  feedViewStateByKey.clear();
  inAppRouteTrail = [];
  if (typeof window !== 'undefined') {
    safeRemoveStoragePrefix(SCROLL_STORAGE_PREFIX);
    safeRemoveStoragePrefix(VIEW_STATE_STORAGE_PREFIX);
    try {
      window.sessionStorage?.removeItem(ROUTE_TRAIL_STORAGE_KEY);
      window.localStorage?.removeItem(ROUTE_TRAIL_STORAGE_KEY);
      window.localStorage?.removeItem(LAST_ACTIVE_ROUTE_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  }
}
