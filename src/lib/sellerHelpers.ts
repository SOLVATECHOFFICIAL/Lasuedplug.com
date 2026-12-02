import { Enquiry, Product } from '../types';

export type SellerTab = 'all' | 'active' | 'pending' | 'sold' | 'hidden';

export type ListingStatusBadgeKind = 'pending' | 'active' | 'sold' | 'inactive';

export interface SellerDashboardStats {
  totalListings: number;
  activeListings: number;
  pendingApproval: number;
  totalViews: number;
}

export interface ListingStatusBadgeInfo {
  kind: ListingStatusBadgeKind;
  label: 'Pending Approval' | 'Active' | 'Sold Out' | 'Rented' | 'Hidden';
}

export function isServiceAd(
  listing: Partial<Pick<Product, 'adType' | 'listingType'>>
): boolean {
  return listing.adType === 'service' || listing.listingType === 'service';
}

export function isListingSoldOut(
  listing: Partial<Pick<Product, 'adType' | 'listingType' | 'quantity' | 'status'>>
): boolean {
  if (listing.status === 'sold') {
    return true;
  }
  if (
    !isServiceAd(listing) &&
    typeof listing.quantity === 'number' &&
    listing.quantity <= 0
  ) {
    return true;
  }
  return false;
}

export function isListingActiveOnMarketplace(
  listing: Pick<Product, 'isActive' | 'status'>
): boolean {
  return listing.isActive === true && listing.status === 'active';
}

export function getListingStatusBadge(
  listing: Partial<
    Pick<Product, 'adType' | 'listingType' | 'quantity' | 'status'>
  > &
    Pick<Product, 'isApproved' | 'isActive' | 'status'>
): ListingStatusBadgeInfo {
  if (isListingSoldOut(listing)) {
    return { kind: 'sold', label: 'Sold Out' };
  }
  if (listing.isApproved === false) {
    return { kind: 'pending', label: 'Pending Approval' };
  }
  if (!listing.isActive || listing.status === 'unavailable') {
    return { kind: 'inactive', label: 'Hidden' };
  }
  return { kind: 'active', label: 'Active' };
}

export function calculateSellerStats(listings: Product[]): SellerDashboardStats {
  return listings.reduce<SellerDashboardStats>(
    (acc, item) => {
      acc.totalListings += 1;
      if (isListingActiveOnMarketplace(item)) {
        acc.activeListings += 1;
      }
      if (item.isApproved === false) {
        acc.pendingApproval += 1;
      }
      acc.totalViews +=
        typeof item.viewCount === 'number' && Number.isFinite(item.viewCount)
          ? Math.max(0, item.viewCount)
          : 0;
      return acc;
    },
    {
      totalListings: 0,
      activeListings: 0,
      pendingApproval: 0,
      totalViews: 0,
    }
  );
}

export function filterSellerListingsByTab(
  listings: Product[],
  tab: SellerTab
): Product[] {
  switch (tab) {
    case 'active':
      return listings.filter(
        (item) =>
          item.isApproved === true &&
          item.isActive === true &&
          item.status === 'active' &&
          !isListingSoldOut(item)
      );
    case 'pending':
      return listings.filter(
        (item) => item.isApproved === false && !isListingSoldOut(item)
      );
    case 'sold':
      return listings.filter((item) => isListingSoldOut(item));
    case 'all':
    default:
      return listings;
  }
}

export function canMarkOneAsSold(
  listing: Partial<Pick<Product, 'adType' | 'listingType' | 'quantity'>>
): boolean {
  return (
    !isServiceAd(listing) &&
    typeof listing.quantity === 'number' &&
    listing.quantity > 0
  );
}

export function computeNextSoldOneUpdate(
  listing: Pick<Product, 'quantity' | 'status' | 'isActive'>
): {
  quantity: number;
  status: Product['status'];
  isActive: boolean;
} {
  const currentQty =
    typeof listing.quantity === 'number' && Number.isFinite(listing.quantity)
      ? Math.max(0, Math.floor(listing.quantity))
      : 0;
  const nextQuantity = Math.max(0, currentQty - 1);

  if (nextQuantity === 0) {
    return {
      quantity: 0,
      status: 'sold',
      isActive: false,
    };
  }

  return {
    quantity: nextQuantity,
    status: listing.status === 'sold' ? 'active' : listing.status,
    isActive: listing.isActive,
  };
}

export function computeNextToggleActiveUpdate(
  listing: Partial<
    Pick<Product, 'adType' | 'listingType' | 'quantity' | 'status' | 'isActive'>
  > &
    Pick<Product, 'status' | 'isActive'>,
  nextActive: boolean
): {
  isActive: boolean;
  status: Product['status'];
} {
  if (
    nextActive &&
    !isServiceAd(listing) &&
    typeof listing.quantity === 'number' &&
    listing.quantity <= 0
  ) {
    throw new Error('Cannot activate a sold-out product with 0 quantity in stock.');
  }

  return {
    isActive: nextActive,
    status: nextActive
      ? 'active'
      : listing.status === 'sold'
        ? 'sold'
        : listing.status,
  };
}

export interface EditListingInput {
  adType: Product['adType'];
  title: string;
  description: string;
  categoryId: string;
  subcategory: string;
  categoryName: string;
  images: string[];
  priceType: Product['priceType'];
  price?: number;
  priceUnit?: Product['priceUnit'];
  quantity?: number;
  serviceLocation?: Product['serviceLocation'];
  openingHours?: string;
  openingTimeStart?: string;
  openingTimeEnd?: string;
  locationType?: 'physical' | 'online';
  latitude?: number;
  longitude?: number;
  whatsappNumber: string;
  locationName?: string;
  hasDelivery?: boolean;
  isApproved?: boolean;
  sellerSnapshot?: Product['sellerSnapshot'];
}

/**
 * Builds the Firestore update payload for an edited listing.
 * Verified sellers keep `isApproved: true` so edits publish immediately;
 * unverified sellers reset `isApproved` to `false` pending Admin re-approval.
 */
export function buildEditedListingUpdatePayload(
  input: EditListingInput
): Record<string, unknown> {
  const isService = input.adType === 'service';
  const effectivePriceType: Product['priceType'] =
    isService && (input.priceType === 'contact' || typeof input.price !== 'number')
      ? 'contact'
      : input.priceType;
  const effectiveLocationType: 'physical' | 'online' =
    input.locationType ||
    (isService && input.serviceLocation !== 'shop' ? 'online' : 'physical');
  const trimmedLocation = input.locationName?.trim() || '';

  const payload: Record<string, unknown> = {
    title: input.title.trim(),
    description: input.description.trim(),
    categoryId: input.categoryId,
    subcategory: input.subcategory,
    categoryName: input.categoryName,
    images: input.images,
    priceType: effectivePriceType,
    locationType: effectiveLocationType,
    whatsappNumber: input.whatsappNumber.trim(),
    hasDelivery: isService
      ? input.serviceLocation === 'online'
      : effectiveLocationType === 'online' || Boolean(input.hasDelivery),
    ...(input.sellerSnapshot ? { sellerSnapshot: input.sellerSnapshot } : {}),
    isApproved: input.isApproved === true,
  };

  if (
    (effectivePriceType === 'fixed' || effectivePriceType === 'negotiable') &&
    typeof input.price === 'number' &&
    Number.isFinite(input.price)
  ) {
    payload.price = input.price;
    payload.priceUnit = input.priceUnit || 'total';
  }

  if (isService) {
    payload.serviceLocation = input.serviceLocation || 'shop';
    payload.status = 'active';
    payload.isActive = true;
    payload.locationName =
      effectiveLocationType === 'physical'
        ? trimmedLocation
        : input.serviceLocation === 'mobile'
          ? 'We come to you'
          : 'Online / Delivery';
    if (effectiveLocationType === 'physical' && trimmedLocation) {
      payload.landmark = trimmedLocation;
    }
    if (effectiveLocationType === 'physical') {
      if (input.openingHours?.trim()) payload.openingHours = input.openingHours.trim();
      if (input.openingTimeStart?.trim()) payload.openingTimeStart = input.openingTimeStart.trim();
      if (input.openingTimeEnd?.trim()) payload.openingTimeEnd = input.openingTimeEnd.trim();
    }
  } else {
    const qty =
      typeof input.quantity === 'number' && Number.isFinite(input.quantity)
        ? Math.max(0, Math.floor(input.quantity))
        : 1;
    payload.quantity = qty;
    payload.status = qty === 0 ? 'sold' : 'active';
    payload.isActive = qty > 0;
    if (effectiveLocationType === 'physical' && trimmedLocation) {
      payload.locationName = trimmedLocation;
      payload.landmark = trimmedLocation;
    }
  }

  if (
    effectiveLocationType === 'physical' &&
    typeof input.latitude === 'number' &&
    Number.isFinite(input.latitude) &&
    typeof input.longitude === 'number' &&
    Number.isFinite(input.longitude)
  ) {
    payload.latitude = input.latitude;
    payload.longitude = input.longitude;
  }

  return payload;
}

export type SellerModuleType =
  | 'item'
  | 'service'
  | 'accommodation'
  | 'roommate'
  | 'store';

export type SellerCollectionName =
  | 'products'
  | 'accommodations'
  | 'roommate_requests'
  | 'stores';

export interface UnifiedSellerListing {
  id: string;
  _type: SellerModuleType;
  collectionName: SellerCollectionName;
  title: string;
  subtitle: string;
  locationLabel: string;
  thumbnail?: string;
  isApproved: boolean;
  isActive: boolean;
  status: 'active' | 'sold' | 'rented' | 'unavailable';
  quantity?: number;
  viewCount?: number;
  contactCount?: number;
  storeName?: string;
  isFeatured?: boolean;
  featuredUntil?: unknown;
  createdAt: unknown;
  detailPath: string;
  editPath?: string;
  productRef?: Product;
}

export function getSellerModuleBadgeLabel(
  type: SellerModuleType
): 'Item' | 'Service' | 'Accommodation' | 'Roommate' | 'Store' {
  switch (type) {
    case 'item':
      return 'Item';
    case 'service':
      return 'Service';
    case 'accommodation':
      return 'Accommodation';
    case 'roommate':
      return 'Roommate';
    case 'store':
      return 'Store';
  }
}

export function getUnifiedStatusBadge(
  listing: Pick<
    UnifiedSellerListing,
    '_type' | 'quantity' | 'status' | 'isApproved' | 'isActive'
  >
): ListingStatusBadgeInfo {
  if (listing.status === 'rented') {
    return { kind: 'sold', label: 'Rented' };
  }
  if (
    listing._type === 'item' &&
    (listing.status === 'sold' ||
      (typeof listing.quantity === 'number' && listing.quantity <= 0))
  ) {
    return { kind: 'sold', label: 'Sold Out' };
  }
  if (listing.isApproved === false) {
    return { kind: 'pending', label: 'Pending Approval' };
  }
  if (!listing.isActive || listing.status === 'unavailable') {
    return { kind: 'inactive', label: 'Hidden' };
  }
  return { kind: 'active', label: 'Active' };
}

export function isUnifiedListingSoldOut(
  listing: Pick<UnifiedSellerListing, '_type' | 'quantity' | 'status'>
): boolean {
  return (
    listing.status === 'sold' ||
    listing.status === 'rented' ||
    (listing._type === 'item' &&
      typeof listing.quantity === 'number' &&
      listing.quantity <= 0)
  );
}

export function calculateUnifiedSellerStats(
  listings: ReadonlyArray<UnifiedSellerListing>
): SellerDashboardStats {
  return listings.reduce<SellerDashboardStats>(
    (acc, item) => {
      acc.totalListings += 1;
      if (item.isActive === true && item.status === 'active') {
        acc.activeListings += 1;
      }
      if (item.isApproved === false) {
        acc.pendingApproval += 1;
      }
      acc.totalViews +=
        typeof item.viewCount === 'number' && Number.isFinite(item.viewCount)
          ? Math.max(0, item.viewCount)
          : 0;
      return acc;
    },
    {
      totalListings: 0,
      activeListings: 0,
      pendingApproval: 0,
      totalViews: 0,
    }
  );
}

export function filterUnifiedSellerListingsByTab(
  listings: UnifiedSellerListing[],
  tab: SellerTab
): UnifiedSellerListing[] {
  switch (tab) {
    case 'active':
      return listings.filter(
        (item) =>
          item.isApproved === true &&
          item.isActive === true &&
          item.status === 'active' &&
          !isUnifiedListingSoldOut(item)
      );
    case 'pending':
      return listings.filter(
        (item) => item.isApproved === false && !isUnifiedListingSoldOut(item)
      );
    case 'sold':
      return listings.filter((item) => isUnifiedListingSoldOut(item));
    case 'hidden':
      return listings.filter(
        (item) =>
          item.isApproved === true &&
          !isUnifiedListingSoldOut(item) &&
          (!item.isActive || item.status === 'unavailable')
      );
    case 'all':
    default:
      return listings;
  }
}

export function formatSimpleNaira(amount: number): string {
  return `₦${Math.round(amount).toLocaleString('en-NG')}`;
}

export function productToUnifiedSellerListing(
  product: Product,
  priceDisplayText: string,
  locationLabel: string
): UnifiedSellerListing {
  const isSvc = isServiceAd(product);
  return {
    id: product.id || '',
    _type: isSvc ? 'service' : 'item',
    collectionName: 'products',
    title: product.title,
    subtitle: priceDisplayText,
    locationLabel,
    thumbnail: product.images?.[0],
    isApproved: product.isApproved === true,
    isActive: product.isActive !== false,
    status: product.status || 'active',
    quantity: product.quantity,
    viewCount: product.viewCount || 0,
    contactCount: product.contactCount || 0,
    storeName: product.storeName || product.shopName,
    isFeatured: product.isFeatured === true,
    featuredUntil: product.featuredUntil,
    createdAt: product.createdAt,
    detailPath: product.id ? `/marketplace/${product.id}` : '/marketplace',
    editPath: product.id ? `/marketplace/edit/${product.id}` : undefined,
    productRef: product,
  };
}

export function accommodationToUnifiedSellerListing(acc: {
  id?: string;
  title: string;
  rentPrice: number;
  generalLocation: string;
  images?: string[];
  status?: 'active' | 'rented' | 'unavailable';
  isApproved: boolean;
  isActive: boolean;
  isFeatured?: boolean;
  featuredUntil?: unknown;
  viewCount?: number;
  contactCount?: number;
  createdAt: unknown;
}): UnifiedSellerListing {
  const resolvedStatus: UnifiedSellerListing['status'] =
    acc.status === 'rented'
      ? 'rented'
      : acc.isActive !== false && acc.status !== 'unavailable'
        ? 'active'
        : 'unavailable';
  return {
    id: acc.id || '',
    _type: 'accommodation',
    collectionName: 'accommodations',
    title: acc.title,
    subtitle: `${formatSimpleNaira(acc.rentPrice || 0)} / yr`,
    locationLabel: acc.generalLocation || 'Epe Campus Area',
    thumbnail: acc.images?.[0],
    isApproved: acc.isApproved === true,
    isActive: acc.isActive !== false,
    status: resolvedStatus,
    viewCount: acc.viewCount || 0,
    contactCount: acc.contactCount || 0,
    isFeatured: acc.isFeatured === true,
    featuredUntil: acc.featuredUntil,
    createdAt: acc.createdAt,
    detailPath: acc.id ? `/accommodation/${acc.id}` : '/accommodation',
    editPath: acc.id ? `/accommodation/edit/${acc.id}` : undefined,
  };
}

export function roommateToUnifiedSellerListing(req: {
  id?: string;
  title: string;
  budget?: number;
  generalLocation: string;
  images?: string[];
  status?: 'active' | 'rented' | 'unavailable';
  isApproved: boolean;
  isActive: boolean;
  viewCount?: number;
  contactCount?: number;
  createdAt: unknown;
}): UnifiedSellerListing {
  const resolvedStatus: UnifiedSellerListing['status'] =
    req.status === 'rented'
      ? 'rented'
      : req.isActive !== false && req.status !== 'unavailable'
        ? 'active'
        : 'unavailable';
  return {
    id: req.id || '',
    _type: 'roommate',
    collectionName: 'roommate_requests',
    title: req.title,
    subtitle:
      typeof req.budget === 'number' && req.budget > 0
        ? `Budget: ${formatSimpleNaira(req.budget)} / yr`
        : 'Roommate Request',
    locationLabel: req.generalLocation || 'Epe Campus Area',
    thumbnail: req.images?.[0],
    isApproved: req.isApproved === true,
    isActive: req.isActive !== false,
    status: resolvedStatus,
    viewCount: req.viewCount || 0,
    contactCount: req.contactCount || 0,
    createdAt: req.createdAt,
    detailPath: '/roommates',
    editPath: req.id ? `/roommates/edit/${req.id}` : undefined,
  };
}

export function storeToUnifiedSellerListing(store: {
  id?: string;
  name: string;
  category: string;
  locationName: string;
  logoUrl?: string;
  images?: string[];
  status?: 'active' | 'unavailable';
  isApproved?: boolean;
  isActive?: boolean;
  isFeatured?: boolean;
  featuredUntil?: unknown;
  createdAt: unknown;
}): UnifiedSellerListing {
  return {
    id: store.id || '',
    _type: 'store',
    collectionName: 'stores',
    title: store.name,
    subtitle: store.category || 'Campus Store',
    locationLabel: store.locationName || 'Epe Campus',
    thumbnail: store.images?.[0] || store.logoUrl,
    isApproved: store.isApproved === true,
    isActive: store.isActive !== false,
    status:
      store.isActive !== false && store.status !== 'unavailable'
        ? 'active'
        : 'unavailable',
    isFeatured: store.isFeatured === true,
    featuredUntil: store.featuredUntil,
    createdAt: store.createdAt,
    detailPath: store.id ? `/store/${store.id}` : '/marketplace',
    editPath: store.id ? `/store/edit/${store.id}` : undefined,
  };
}

export function buildEditedStoreUpdatePayload(input: {
  name: string;
  description: string;
  category: string;
  subcategory: string;
  images: string[];
  openingHours: string;
  openingTimeStart: string;
  openingTimeEnd: string;
  whatsappNumber: string;
  locationName: string;
  latitude: number;
  longitude: number;
  isApproved: boolean;
}): Record<string, unknown> {
  return {
    name: input.name.trim(),
    description: input.description.trim(),
    category: input.category,
    subcategory: input.subcategory,
    logoUrl: input.images[0] || '',
    images: input.images,
    openingHours: input.openingHours.trim(),
    openingTimeStart: input.openingTimeStart.trim(),
    openingTimeEnd: input.openingTimeEnd.trim(),
    whatsappNumber: input.whatsappNumber.trim(),
    locationType: 'physical',
    locationName: input.locationName.trim(),
    latitude: input.latitude,
    longitude: input.longitude,
    isApproved: input.isApproved === true,
    isActive: true,
    status: 'active',
  };
}

export function buildEditedAccommodationUpdatePayload(input: {
  type: string;
  title: string;
  description: string;
  rentPrice: number;
  generalLocation: string;
  exactAddress: string;
  latitude: number;
  longitude: number;
  amenities: string[];
  images: string[];
  whatsappNumber: string;
  isApproved: boolean;
}): Record<string, unknown> {
  return {
    type: input.type,
    title: input.title.trim(),
    description: input.description.trim(),
    rentPrice: input.rentPrice,
    generalLocation: input.generalLocation.trim(),
    exactAddress: input.exactAddress.trim(),
    locationType: 'physical',
    latitude: input.latitude,
    longitude: input.longitude,
    amenities: input.amenities,
    images: input.images,
    whatsappNumber: input.whatsappNumber.trim(),
    isApproved: input.isApproved === true,
    isActive: true,
    status: 'active',
  };
}

export function buildEditedRoommateUpdatePayload(input: {
  type: 'need_roommate' | 'room_available';
  title: string;
  description: string;
  budget: number;
  generalLocation: string;
  latitude: number;
  longitude: number;
  preferences: string;
  images: string[];
  whatsappNumber: string;
  isApproved: boolean;
}): Record<string, unknown> {
  return {
    type: input.type,
    title: input.title.trim(),
    description: input.description.trim(),
    budget: input.budget,
    generalLocation: input.generalLocation.trim(),
    locationType: 'physical',
    latitude: input.latitude,
    longitude: input.longitude,
    preferences: input.preferences.trim(),
    images: input.images,
    whatsappNumber: input.whatsappNumber.trim(),
    isApproved: input.isApproved === true,
    isActive: true,
    status: 'active',
  };
}

export interface SellerAnalyticsSummary {
  totalViews: number;
  totalContacts: number;
  conversionRatePct: number;
  topListings: UnifiedSellerListing[];
}

export function computeSellerAnalyticsSummary(
  listings: ReadonlyArray<UnifiedSellerListing>,
  enquiries: ReadonlyArray<Pick<Enquiry, 'listingId'>> = []
): SellerAnalyticsSummary {
  let totalViews = 0;
  let totalContactsFromCounters = 0;

  for (const item of listings) {
    totalViews +=
      typeof item.viewCount === 'number' && Number.isFinite(item.viewCount)
        ? Math.max(0, item.viewCount)
        : 0;
    totalContactsFromCounters +=
      typeof item.contactCount === 'number' && Number.isFinite(item.contactCount)
        ? Math.max(0, item.contactCount)
        : 0;
  }

  const totalContacts = Math.max(totalContactsFromCounters, enquiries.length);
  const conversionRatePct =
    totalViews > 0
      ? Math.min(100, Math.round((totalContacts / totalViews) * 1000) / 10)
      : 0;

  const topListings = [...listings]
    .filter((item) => (item.viewCount || 0) > 0 || (item.contactCount || 0) > 0)
    .sort((a, b) => {
      const scoreA = (a.contactCount || 0) * 5 + (a.viewCount || 0);
      const scoreB = (b.contactCount || 0) * 5 + (b.viewCount || 0);
      return scoreB - scoreA;
    })
    .slice(0, 3);

  return {
    totalViews,
    totalContacts,
    conversionRatePct,
    topListings,
  };
}
