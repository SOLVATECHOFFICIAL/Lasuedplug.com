import { AdType, PriceUnit, Product, ServiceLocation } from '../types';
import { matchesSchoolFilter, matchesUserSchool } from './academicData';
import { getTimestampMillis } from './homeHelpers';
import { formatNaira } from './utils';

export type MarketplaceSortOption =
  | 'newest'
  | 'price_asc'
  | 'price_desc'
  | 'most_contacted';

export type MarketplacePriceRange =
  | 'all'
  | 'under_5k'
  | '5k_20k'
  | 'above_20k'
  | 'contact';

export const MARKETPLACE_PRICE_RANGES: ReadonlyArray<{
  value: MarketplacePriceRange;
  label: string;
}> = [
  { value: 'all', label: 'Any Price' },
  { value: 'under_5k', label: 'Under ₦5,000' },
  { value: '5k_20k', label: '₦5,000 – ₦20,000' },
  { value: 'above_20k', label: 'Above ₦20,000' },
  { value: 'contact', label: 'Contact for Price' },
];

export function matchesMarketplacePriceRange(
  item: { price?: number; priceType?: string },
  priceRange?: MarketplacePriceRange
): boolean {
  if (!priceRange || priceRange === 'all') {
    return true;
  }
  const hasNumericPrice =
    item.priceType !== 'contact' &&
    typeof item.price === 'number' &&
    Number.isFinite(item.price) &&
    item.price > 0;

  if (priceRange === 'contact') {
    return !hasNumericPrice;
  }
  if (!hasNumericPrice) {
    return false;
  }
  const price = item.price as number;
  switch (priceRange) {
    case 'under_5k':
      return price < 5_000;
    case '5k_20k':
      return price >= 5_000 && price <= 20_000;
    case 'above_20k':
      return price > 20_000;
    default:
      return true;
  }
}

export interface MarketplaceFilters {
  adType?: AdType;
  categoryId?: string;
  subcategory?: string;
  searchQuery?: string;
  priceRange?: MarketplacePriceRange;
  schoolFilter?: string;
  sortBy?: MarketplaceSortOption;
  sortByMySchool?: boolean;
  userSchool?: string;
  sellerSchoolsByUid?: Record<string, string>;
}

export function getListingAdType(
  product: Partial<Pick<Product, 'adType' | 'listingType'>>
): AdType {
  if (product.adType === 'service' || product.listingType === 'service') {
    return 'service';
  }
  return 'item';
}

export function getServiceLocationLabel(
  serviceLocation?: ServiceLocation
): string {
  switch (serviceLocation) {
    case 'shop':
      return 'Come to Shop';
    case 'mobile':
      return 'We come to you';
    case 'online':
      return 'Online / Delivery';
    default:
      return 'Come to Shop';
  }
}

export function formatNigerianWhatsAppDigits(rawPhone: string): string {
  const digitsOnly = rawPhone.replace(/[^\d]/g, '');
  if (!digitsOnly) {
    return '';
  }
  if (digitsOnly.startsWith('234') && digitsOnly.length >= 12) {
    return digitsOnly;
  }
  if (digitsOnly.startsWith('0')) {
    return `234${digitsOnly.slice(1)}`;
  }
  return `234${digitsOnly}`;
}

export function buildProductWhatsAppUrl(
  whatsappNumber: string,
  productTitle: string
): string {
  const intlNumber = formatNigerianWhatsAppDigits(whatsappNumber);
  const message = `Hello, I saw your listing for ${productTitle} on Epe Market Plug. Is it still available?`;
  return `https://wa.me/${intlNumber}?text=${encodeURIComponent(message)}`;
}

export function buildAdminWhatsAppUrl(
  adminPhone: string,
  userEmail?: string | null,
  fullName?: string | null
): string {
  const intlNumber = formatNigerianWhatsAppDigits(adminPhone);
  const identity = [fullName?.trim(), userEmail?.trim()].filter(Boolean).join(' - ');
  const message = identity
    ? `Hello Epe Market Plug Admin, I would like to request a change to my locked academic profile details (${identity}).`
    : 'Hello Epe Market Plug Admin, I would like to request a change to my locked academic profile details.';
  return `https://wa.me/${intlNumber}?text=${encodeURIComponent(message)}`;
}

export function getPriceUnitSuffix(priceUnit?: PriceUnit): string {
  switch (priceUnit) {
    case 'per_day':
      return '/ day';
    case 'per_hour':
      return '/ hour';
    case 'per_item':
      return '/ item';
    case 'total':
    default:
      return '';
  }
}

export function getPriceUnitLabel(priceUnit?: PriceUnit): string {
  switch (priceUnit) {
    case 'per_day':
      return 'per day';
    case 'per_hour':
      return 'per hour';
    case 'per_item':
      return 'per item';
    case 'total':
    default:
      return 'total';
  }
}

export interface ProductPriceDisplay {
  text: string;
  unitSuffix: string;
  isContact: boolean;
  isNegotiable: boolean;
}

export function getProductPriceDisplay(
  product: Partial<Pick<Product, 'adType' | 'listingType' | 'price' | 'priceUnit'>> &
    Pick<Product, 'priceType'>
): ProductPriceDisplay {
  const unitSuffix = getPriceUnitSuffix(product.priceUnit);

  if (
    product.priceType === 'contact' ||
    typeof product.price !== 'number' ||
    !Number.isFinite(product.price)
  ) {
    return {
      text: 'Contact for Price',
      unitSuffix,
      isContact: true,
      isNegotiable: false,
    };
  }

  const formatted = formatNaira(product.price);
  const withUnit = unitSuffix ? `${formatted} ${unitSuffix}` : formatted;

  if (product.priceType === 'negotiable') {
    return {
      text: `${withUnit} (Negotiable)`,
      unitSuffix,
      isContact: false,
      isNegotiable: true,
    };
  }

  return {
    text: withUnit,
    unitSuffix,
    isContact: false,
    isNegotiable: false,
  };
}

export function getProductLocationLabel(
  product: Partial<
    Pick<
      Product,
      | 'adType'
      | 'listingType'
      | 'serviceLocation'
      | 'locationType'
      | 'landmark'
      | 'locationName'
      | 'location'
    >
  >
): string {
  if (product.locationType === 'online' || product.serviceLocation === 'online') {
    return 'Online / Delivery';
  }

  const adType = getListingAdType(product);
  const landmarkText =
    product.locationName?.trim() ||
    product.landmark?.trim() ||
    product.location?.trim() ||
    '';

  if (adType === 'service' && product.serviceLocation) {
    if (product.serviceLocation === 'mobile') {
      return 'We come to you';
    }
    if (product.serviceLocation === 'shop') {
      return landmarkText ? `Come to Shop · ${landmarkText}` : 'Come to Shop';
    }
  }

  return landmarkText || 'Epe Community';
}

export function filterProductsByQuery(
  products: Product[],
  rawQuery: string
): Product[] {
  const normalized = rawQuery.trim().toLowerCase();
  if (!normalized) {
    return products;
  }
  return products.filter((item) =>
    item.title.toLowerCase().includes(normalized)
  );
}

export function hasActiveMarketplaceFilters(filters: MarketplaceFilters): boolean {
  return Boolean(
    filters.categoryId?.trim() ||
      filters.subcategory?.trim() ||
      filters.searchQuery?.trim() ||
      (filters.priceRange && filters.priceRange !== 'all') ||
      (filters.schoolFilter?.trim() && filters.schoolFilter !== 'all') ||
      (filters.sortBy && filters.sortBy !== 'newest')
  );
}

export function applyLocalMarketplaceFiltersAndSort(
  products: Product[],
  filters: MarketplaceFilters = {}
): Product[] {
  let result = products.filter(
    (item) =>
      item.isApproved === true &&
      item.isActive === true &&
      item.categoryId !== 'accommodation'
  );

  if (filters.adType) {
    result = result.filter((item) => getListingAdType(item) === filters.adType);
  }

  if (filters.categoryId?.trim()) {
    result = result.filter((item) => item.categoryId === filters.categoryId);
  }

  if (filters.subcategory?.trim()) {
    result = result.filter((item) => item.subcategory === filters.subcategory);
  }

  if (filters.priceRange && filters.priceRange !== 'all') {
    result = result.filter((item) =>
      matchesMarketplacePriceRange(item, filters.priceRange)
    );
  }

  if (filters.schoolFilter?.trim() && filters.schoolFilter !== 'all') {
    result = result.filter((item) => {
      const sellerSchool =
        filters.sellerSchoolsByUid?.[item.sellerId] ||
        item.sellerSnapshot?.campus;
      return matchesSchoolFilter(sellerSchool, filters.schoolFilter);
    });
  }

  if (filters.searchQuery?.trim()) {
    result = filterProductsByQuery(result, filters.searchQuery);
  }

  const sortBy = filters.sortBy || 'newest';
  const sorted = [...result];

  if (sortBy === 'price_asc') {
    sorted.sort((a, b) => {
      const aHasPrice = typeof a.price === 'number' && Number.isFinite(a.price);
      const bHasPrice = typeof b.price === 'number' && Number.isFinite(b.price);
      if (aHasPrice && bHasPrice) return (a.price as number) - (b.price as number);
      if (aHasPrice) return -1;
      if (bHasPrice) return 1;
      return getTimestampMillis(b.createdAt) - getTimestampMillis(a.createdAt);
    });
  } else if (sortBy === 'price_desc') {
    sorted.sort((a, b) => {
      const aHasPrice = typeof a.price === 'number' && Number.isFinite(a.price);
      const bHasPrice = typeof b.price === 'number' && Number.isFinite(b.price);
      if (aHasPrice && bHasPrice) return (b.price as number) - (a.price as number);
      if (aHasPrice) return -1;
      if (bHasPrice) return 1;
      return getTimestampMillis(b.createdAt) - getTimestampMillis(a.createdAt);
    });
  } else if (sortBy === 'most_contacted') {
    sorted.sort((a, b) => {
      const contactDiff = (b.contactCount || 0) - (a.contactCount || 0);
      if (contactDiff !== 0) return contactDiff;
      const viewDiff = (b.viewCount || 0) - (a.viewCount || 0);
      if (viewDiff !== 0) return viewDiff;
      return getTimestampMillis(b.createdAt) - getTimestampMillis(a.createdAt);
    });
  } else {
    sorted.sort(
      (a, b) => getTimestampMillis(b.createdAt) - getTimestampMillis(a.createdAt)
    );
  }

  if (filters.sortByMySchool && filters.userSchool?.trim()) {
    return prioritizeProductsBySchool(
      sorted,
      filters.userSchool,
      filters.sellerSchoolsByUid
    );
  }

  return sorted;
}

export function prioritizeProductsBySchool(
  products: ReadonlyArray<Product>,
  userSchool?: string | null,
  sellerSchoolsByUid?: Record<string, string>
): Product[] {
  const cleanSchool = (userSchool || '').trim();
  if (!cleanSchool) {
    return [...products];
  }
  const matching: Product[] = [];
  const others: Product[] = [];
  for (const product of products) {
    const sellerSchool =
      sellerSchoolsByUid?.[product.sellerId] || product.sellerSnapshot?.campus;
    if (matchesUserSchool(sellerSchool, cleanSchool)) {
      matching.push(product);
    } else {
      others.push(product);
    }
  }
  return [...matching, ...others];
}
