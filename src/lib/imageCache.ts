import { resolveListingImageUrl } from './seedAssets';

const MAX_WARMED_IMAGE_URLS = 1000;
const IMAGE_RUNTIME_CACHE = 'epemarketplug-images-v3';

const warmedImageUrls = new Set<string>();
const inflightImageWarmups = new Map<string, Promise<void>>();

async function warmPersistentImageCache(resolvedUrl: string): Promise<void> {
  if (
    typeof window === 'undefined' ||
    typeof caches === 'undefined' ||
    resolvedUrl.startsWith('data:') ||
    resolvedUrl.startsWith('blob:')
  ) {
    return;
  }

  try {
    const url = new URL(resolvedUrl, window.location.origin);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return;

    const cache = await caches.open(IMAGE_RUNTIME_CACHE);
    const existing = await cache.match(resolvedUrl);
    if (existing) return;

    const isSameOrigin = url.origin === window.location.origin;
    const response = await fetch(resolvedUrl, {
      mode: isSameOrigin ? 'same-origin' : 'no-cors',
      credentials: 'omit',
    });
    if (response && (response.ok || response.type === 'opaque')) {
      await cache.put(resolvedUrl, response);
    }
  } catch {
    // Non-blocking fallback when offline or disallowed by CORS/storage quota
  }
}

export function isImageWarmed(url?: string | null): boolean {
  const resolved = resolveListingImageUrl(url);
  if (!resolved) return false;
  if (resolved.startsWith('data:') || resolved.startsWith('blob:')) {
    return true;
  }
  return warmedImageUrls.has(resolved);
}

export function markImageWarmed(url?: string | null): void {
  const resolved = resolveListingImageUrl(url);
  if (!resolved) return;
  if (warmedImageUrls.size > MAX_WARMED_IMAGE_URLS) {
    const iterator = warmedImageUrls.values();
    for (let i = 0; i < 150; i += 1) {
      const oldest = iterator.next();
      if (oldest.done) break;
      warmedImageUrls.delete(oldest.value);
    }
  }
  warmedImageUrls.add(resolved);
}

export function warmImage(url?: string | null): Promise<void> {
  if (typeof window === 'undefined' || typeof Image === 'undefined') {
    return Promise.resolve();
  }
  const resolved = resolveListingImageUrl(url);
  if (!resolved) {
    return Promise.resolve();
  }
  if (resolved.startsWith('data:') || resolved.startsWith('blob:')) {
    markImageWarmed(resolved);
    return Promise.resolve();
  }
  if (warmedImageUrls.has(resolved)) {
    return Promise.resolve();
  }

  const existing = inflightImageWarmups.get(resolved);
  if (existing) {
    return existing;
  }

  const promise = new Promise<void>((resolve) => {
    try {
      const img = new Image();
      img.referrerPolicy = 'no-referrer';
      img.decoding = 'async';
      const finish = () => {
        markImageWarmed(resolved);
        inflightImageWarmups.delete(resolved);
        void warmPersistentImageCache(resolved);
        resolve();
      };
      img.onload = () => {
        if (typeof img.decode === 'function') {
          img.decode().catch(() => undefined).finally(finish);
        } else {
          finish();
        }
      };
      img.onerror = () => {
        inflightImageWarmups.delete(resolved);
        resolve();
      };
      img.src = resolved;
    } catch {
      inflightImageWarmups.delete(resolved);
      resolve();
    }
  });

  inflightImageWarmups.set(resolved, promise);
  return promise;
}

export function warmImages(
  urls: ReadonlyArray<string | undefined | null>,
  maxCount = 12
): void {
  if (typeof window === 'undefined' || urls.length === 0) return;

  let warmed = 0;
  for (const rawUrl of urls) {
    if (warmed >= maxCount) break;
    const resolved = resolveListingImageUrl(rawUrl);
    if (!resolved || warmedImageUrls.has(resolved)) continue;
    warmed += 1;
    void warmImage(resolved);
  }
}
