import assert from 'node:assert/strict';
import test from 'node:test';
import { Product } from '../types';
import {
  buildEditedListingUpdatePayload,
  calculateSellerStats,
  canMarkOneAsSold,
  computeNextSoldOneUpdate,
  computeNextToggleActiveUpdate,
  filterSellerListingsByTab,
  getListingStatusBadge,
  isListingSoldOut,
} from './sellerHelpers';

function makeListing(overrides: Partial<Product> = {}): Product {
  return {
    id: 'listing-1',
    sellerId: 'seller-1',
    adType: 'item',
    title: 'Sample Product',
    description: 'Clean campus product description.',
    categoryId: 'electronics',
    subcategory: 'Laptops & Computers',
    images: [],
    quantity: 3,
    priceType: 'fixed',
    price: 25000,
    priceUnit: 'total',
    whatsappNumber: '08012345678',
    locationName: 'LASUED Main Gate',
    hasDelivery: false,
    viewCount: 10,
    contactCount: 2,
    status: 'active',
    isApproved: true,
    isActive: true,
    createdAt: 1000,
    ...overrides,
  };
}

test('calculateSellerStats totals listings, active items, pending approval, and views accurately', () => {
  const listings: Product[] = [
    makeListing({ id: '1', isApproved: true, isActive: true, status: 'active', viewCount: 12 }),
    makeListing({ id: '2', isApproved: false, isActive: true, status: 'active', viewCount: 5 }),
    makeListing({ id: '3', isApproved: true, isActive: false, status: 'sold', quantity: 0, viewCount: 30 }),
    makeListing({ id: '4', isApproved: false, isActive: false, status: 'unavailable', viewCount: 3 }),
  ];

  const stats = calculateSellerStats(listings);
  assert.deepEqual(stats, {
    totalListings: 4,
    activeListings: 2,
    pendingApproval: 2,
    totalViews: 50,
  });
});

test('getListingStatusBadge returns Sold Out, Pending Approval, Hidden, or Active cleanly', () => {
  assert.equal(
    getListingStatusBadge(makeListing({ status: 'sold', quantity: 0 })).label,
    'Sold Out'
  );
  assert.equal(
    getListingStatusBadge(makeListing({ isApproved: false })).label,
    'Pending Approval'
  );
  assert.equal(
    getListingStatusBadge(makeListing({ isApproved: true, isActive: false })).label,
    'Hidden'
  );
  assert.equal(
    getListingStatusBadge(makeListing({ isApproved: true, isActive: true, status: 'active' })).label,
    'Active'
  );
});

test('filterSellerListingsByTab separates All, Active, Pending, and Sold Out tabs', () => {
  const activeItem = makeListing({ id: 'a', isApproved: true, isActive: true, status: 'active', quantity: 2 });
  const pendingItem = makeListing({ id: 'p', isApproved: false, isActive: true, status: 'active', quantity: 1 });
  const soldItem = makeListing({ id: 's', isApproved: true, isActive: false, status: 'sold', quantity: 0 });
  const hiddenItem = makeListing({ id: 'h', isApproved: true, isActive: false, status: 'active', quantity: 4 });

  const all = [activeItem, pendingItem, soldItem, hiddenItem];

  assert.deepEqual(filterSellerListingsByTab(all, 'all').map((x) => x.id), ['a', 'p', 's', 'h']);
  assert.deepEqual(filterSellerListingsByTab(all, 'active').map((x) => x.id), ['a']);
  assert.deepEqual(filterSellerListingsByTab(all, 'pending').map((x) => x.id), ['p']);
  assert.deepEqual(filterSellerListingsByTab(all, 'sold').map((x) => x.id), ['s']);
});

test('canMarkOneAsSold returns true only for items with quantity > 0 and false for services', () => {
  assert.equal(canMarkOneAsSold(makeListing({ adType: 'item', quantity: 2 })), true);
  assert.equal(canMarkOneAsSold(makeListing({ adType: 'item', quantity: 0 })), false);
  assert.equal(canMarkOneAsSold(makeListing({ adType: 'service', quantity: undefined })), false);
  assert.equal(canMarkOneAsSold(makeListing({ adType: undefined, listingType: 'service', quantity: undefined })), false);
});

test('computeNextSoldOneUpdate decrements stock and marks listing sold + inactive when reaching 0', () => {
  const step1 = computeNextSoldOneUpdate({ quantity: 2, status: 'active', isActive: true });
  assert.deepEqual(step1, { quantity: 1, status: 'active', isActive: true });

  const step2 = computeNextSoldOneUpdate({ quantity: 1, status: 'active', isActive: true });
  assert.deepEqual(step2, { quantity: 0, status: 'sold', isActive: false });
});

test('isListingSoldOut does not flag services without quantity as sold out', () => {
  const service = makeListing({ adType: 'service', quantity: undefined, status: 'active' });
  assert.equal(isListingSoldOut(service), false);
});

test('computeNextToggleActiveUpdate guards against reactivating a 0-stock product', () => {
  assert.throws(() =>
    computeNextToggleActiveUpdate(
      { adType: 'item', quantity: 0, status: 'sold', isActive: false },
      true
    )
  );

  assert.deepEqual(
    computeNextToggleActiveUpdate(
      { adType: 'service', quantity: undefined, status: 'active', isActive: false },
      true
    ),
    { isActive: true, status: 'active' }
  );
});

test('buildEditedListingUpdatePayload includes openingHours only for physical shop services and resets isApproved', () => {
  const physicalPayload = buildEditedListingUpdatePayload({
    adType: 'service',
    title: 'Phone Screen Repair',
    description: 'Same-day iPhone and Android repairs.',
    categoryId: 'tech_repairs',
    subcategory: 'Phone Repairs',
    categoryName: 'Tech & Repairs',
    images: ['https://example.com/1.jpg'],
    priceType: 'fixed',
    price: 5000,
    serviceLocation: 'shop',
    locationType: 'physical',
    locationName: 'Shop 4, Main Gate',
    latitude: 6.5812,
    longitude: 3.9821,
    openingHours: '8:00 AM - 6:00 PM',
    openingTimeStart: '08:00',
    openingTimeEnd: '18:00',
    whatsappNumber: '08012345678',
  });
  assert.equal(physicalPayload.isApproved, false);
  assert.equal(physicalPayload.openingHours, '8:00 AM - 6:00 PM');
  assert.equal(physicalPayload.openingTimeStart, '08:00');
  assert.equal(physicalPayload.openingTimeEnd, '18:00');

  const onlinePayload = buildEditedListingUpdatePayload({
    adType: 'service',
    title: 'Mobile Braiding',
    description: 'Neat knotless braids at your hostel.',
    categoryId: 'beauty',
    subcategory: 'Hair Styling & Braiding',
    categoryName: 'Beauty & Personal Care',
    images: ['https://example.com/2.jpg'],
    priceType: 'contact',
    serviceLocation: 'mobile',
    locationType: 'online',
    openingHours: '8:00 AM - 6:00 PM',
    openingTimeStart: '08:00',
    openingTimeEnd: '18:00',
    whatsappNumber: '08012345678',
  });
  assert.equal(onlinePayload.isApproved, false);
  assert.equal(onlinePayload.openingHours, undefined);
  assert.equal(onlinePayload.openingTimeStart, undefined);
  assert.equal(onlinePayload.openingTimeEnd, undefined);
});

test('buildEditedListingUpdatePayload preserves isApproved = true when seller is verified', () => {
  const verifiedItemPayload = buildEditedListingUpdatePayload({
    adType: 'item',
    title: 'HP EliteBook 840 G5',
    description: 'Verified campus tech seller updated price.',
    categoryId: 'electronics',
    subcategory: 'Laptops & Computers',
    categoryName: 'Electronics & Gadgets',
    images: ['https://example.com/laptop.jpg'],
    priceType: 'fixed',
    price: 210000,
    quantity: 2,
    locationType: 'physical',
    locationName: 'LASUED Main Gate',
    latitude: 6.5812,
    longitude: 3.9821,
    whatsappNumber: '08012345678',
    isApproved: true,
  });
  assert.equal(verifiedItemPayload.isApproved, true);

  const verifiedServicePayload = buildEditedListingUpdatePayload({
    adType: 'service',
    title: 'Graphic Design & Flyer Prints',
    description: 'Updated delivery turnaround time.',
    categoryId: 'creative',
    subcategory: 'Graphic Design',
    categoryName: 'Creative & Design',
    images: ['https://example.com/design.jpg'],
    priceType: 'contact',
    serviceLocation: 'online',
    locationType: 'online',
    whatsappNumber: '08012345678',
    isApproved: true,
  });
  assert.equal(verifiedServicePayload.isApproved, true);
});

import {
  accommodationToUnifiedSellerListing,
  computeSellerAnalyticsSummary,
  getUnifiedStatusBadge,
  roommateToUnifiedSellerListing,
  storeToUnifiedSellerListing,
} from './sellerHelpers';

test('unified listings expose editPath and rented badge for accommodations, roommates, and stores', () => {
  const rentedAcc = accommodationToUnifiedSellerListing({
    id: 'acc-1',
    title: 'Self Contain Near Gate',
    rentPrice: 250000,
    generalLocation: 'LASUED Main Gate',
    status: 'rented',
    isApproved: true,
    isActive: false,
    createdAt: 1000,
  });
  assert.equal(rentedAcc.editPath, '/accommodation/edit/acc-1');
  assert.equal(getUnifiedStatusBadge(rentedAcc).label, 'Rented');

  const roommate = roommateToUnifiedSellerListing({
    id: 'rm-1',
    title: 'Need Female Roommate',
    budget: 120000,
    generalLocation: 'Papa',
    isApproved: true,
    isActive: true,
    createdAt: 1000,
  });
  assert.equal(roommate.editPath, '/roommates/edit/rm-1');

  const store = storeToUnifiedSellerListing({
    id: 'st-1',
    name: 'Campus Gadgets',
    category: 'Electronics',
    locationName: 'Epe Main Market',
    isApproved: true,
    isActive: true,
    createdAt: 1000,
  });
  assert.equal(store.editPath, '/store/edit/st-1');
  assert.equal(store.detailPath, '/store/st-1');
});

test('computeSellerAnalyticsSummary computes views, contacts, conversion rate, and top listings', () => {
  const summary = computeSellerAnalyticsSummary([
    {
      id: '1',
      _type: 'item',
      collectionName: 'products',
      title: 'Low Views',
      subtitle: '₦5,000',
      locationLabel: 'Epe',
      isApproved: true,
      isActive: true,
      status: 'active',
      viewCount: 20,
      contactCount: 1,
      createdAt: 1000,
      detailPath: '/marketplace/1',
    },
    {
      id: '2',
      _type: 'item',
      collectionName: 'products',
      title: 'Top Performer',
      subtitle: '₦25,000',
      locationLabel: 'Epe',
      isApproved: true,
      isActive: true,
      status: 'active',
      viewCount: 80,
      contactCount: 9,
      createdAt: 1000,
      detailPath: '/marketplace/2',
    },
  ]);

  assert.equal(summary.totalViews, 100);
  assert.equal(summary.totalContacts, 10);
  assert.equal(summary.conversionRatePct, 10);
  assert.equal(summary.topListings[0]?.id, '2');
});

