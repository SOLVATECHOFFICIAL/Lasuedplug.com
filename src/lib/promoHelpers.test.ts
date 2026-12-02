import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildPromoEnquiryWhatsAppUrl,
  getPromoPackages,
  getRemainingFeaturedDays,
  isFeaturedCurrentlyActive,
  mapPromoTargetCollection,
} from './promoHelpers';

test('getPromoPackages uses configured platform rates with safe defaults', () => {
  const defaults = getPromoPackages(null);
  assert.deepEqual(
    defaults.map((p) => p.priceNaira),
    [1000, 2000, 3500]
  );

  const custom = getPromoPackages({
    promoRate3Days: 1500,
    promoRate7Days: 3000,
    promoRate14Days: 5000,
  });
  assert.deepEqual(
    custom.map((p) => p.priceNaira),
    [1500, 3000, 5000]
  );
});

test('isFeaturedCurrentlyActive respects isApproved, isActive, status, and featuredUntil expiry', () => {
  const now = 1_700_000_000_000;
  const future = now + 2 * 24 * 60 * 60 * 1000;
  const past = now - 60_000;

  assert.equal(
    isFeaturedCurrentlyActive(
      {
        isApproved: true,
        isActive: true,
        status: 'active',
        isFeatured: true,
        featuredUntil: future,
      },
      now
    ),
    true
  );

  assert.equal(
    isFeaturedCurrentlyActive(
      {
        isApproved: true,
        isActive: true,
        status: 'active',
        isFeatured: true,
        featuredUntil: past,
      },
      now
    ),
    false
  );

  assert.equal(
    isFeaturedCurrentlyActive(
      {
        isApproved: true,
        isActive: false,
        status: 'sold',
        isFeatured: true,
        featuredUntil: future,
      },
      now
    ),
    false
  );

  assert.equal(getRemainingFeaturedDays(future, now), 2);
});

test('buildPromoEnquiryWhatsAppUrl encodes listing, package price, and request reference cleanly', () => {
  const url = buildPromoEnquiryWhatsAppUrl({
    adminPhone: '09049979183',
    requestId: 'req-abc',
    sellerName: 'Ayo Tech',
    targetTitle: 'HP EliteBook 840 G5',
    targetType: 'item',
    packageDays: 7,
    priceNaira: 2000,
    note: 'Pin from Friday please',
  });
  assert.ok(url.startsWith('https://wa.me/2349049979183?text='));
  const decoded = decodeURIComponent(url.split('?text=')[1]);
  assert.ok(decoded.includes('HP EliteBook 840 G5'));
  assert.ok(decoded.includes('7 Days Spotlight'));
  assert.ok(decoded.includes('req-abc'));
  assert.equal(mapPromoTargetCollection('store'), 'stores');
  assert.equal(mapPromoTargetCollection('accommodation'), 'accommodations');
  assert.equal(mapPromoTargetCollection('item'), 'products');
});
