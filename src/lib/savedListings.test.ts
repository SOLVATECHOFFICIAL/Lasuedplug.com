import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getSavedListings,
  isListingSaved,
  removeSavedListing,
  SAVED_LISTINGS_EVENT,
  SAVED_LISTINGS_STORAGE_KEY,
  toggleSavedListing,
} from './savedListings';

function installMockStorage() {
  const store = new Map<string, string>();
  const events: string[] = [];

  (globalThis as unknown as { window?: unknown }).window = {
    localStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, String(v));
      },
      removeItem: (k: string) => {
        store.delete(k);
      },
    },
    dispatchEvent: (evt: { type?: string }) => {
      if (evt?.type) events.push(evt.type);
      return true;
    },
  };

  if (typeof (globalThis as unknown as { CustomEvent?: unknown }).CustomEvent === 'undefined') {
    (globalThis as unknown as { CustomEvent: unknown }).CustomEvent = class MockCustomEvent {
      type: string;
      constructor(type: string) {
        this.type = type;
      }
    };
  }

  return {
    store,
    events,
    cleanup: () => {
      delete (globalThis as unknown as { window?: unknown }).window;
    },
  };
}

test('toggleSavedListing saves, persists, checks, and un-saves guest bookmarks cleanly', () => {
  const env = installMockStorage();
  try {
    assert.deepEqual(getSavedListings(), []);
    assert.equal(isListingSaved('p1', 'item'), false);

    const added = toggleSavedListing({
      id: 'p1',
      _type: 'item',
      title: 'HP Pavilion Laptop',
      priceLabel: '₦45,000',
      href: '/marketplace/p1',
      subtitle: 'LASUED (Epe)',
      isVerified: true,
    });

    assert.equal(added.saved, true);
    assert.equal(added.items.length, 1);
    assert.equal(isListingSaved('p1', 'item'), true);
    assert.ok(env.store.has(SAVED_LISTINGS_STORAGE_KEY));
    assert.ok(env.events.includes(SAVED_LISTINGS_EVENT));

    // Toggle a second item of a different type
    toggleSavedListing({
      id: 's1',
      _type: 'store',
      title: 'Campus Cyber Cafe',
      priceLabel: 'Open Store',
      href: '/store/s1',
    });
    assert.equal(getSavedListings().length, 2);

    // Toggle p1 off
    const removed = toggleSavedListing({
      id: 'p1',
      _type: 'item',
      title: 'HP Pavilion Laptop',
      priceLabel: '₦45,000',
      href: '/marketplace/p1',
    });
    assert.equal(removed.saved, false);
    assert.equal(isListingSaved('p1', 'item'), false);
    assert.equal(getSavedListings().length, 1);

    removeSavedListing('s1', 'store');
    assert.equal(getSavedListings().length, 0);
  } finally {
    env.cleanup();
  }
});
