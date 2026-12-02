import {
  Accommodation,
  Product,
  PromoPackageDays,
  PromoTargetType,
  Store,
} from '../types';
import { getTimestampMillis } from './homeHelpers';
import { formatNigerianWhatsAppDigits } from './marketplaceHelpers';
import { PlatformSettings } from './platformSettingsHelpers';

export interface PromoPackageOption {
  days: PromoPackageDays;
  label: string;
  priceNaira: number;
}

export function getPromoPackages(
  settings?: Partial<PlatformSettings> | null
): PromoPackageOption[] {
  return [
    {
      days: 3,
      label: '3 Days Spotlight',
      priceNaira:
        typeof settings?.promoRate3Days === 'number'
          ? settings.promoRate3Days
          : 1000,
    },
    {
      days: 7,
      label: '7 Days Spotlight',
      priceNaira:
        typeof settings?.promoRate7Days === 'number'
          ? settings.promoRate7Days
          : 2000,
    },
    {
      days: 14,
      label: '14 Days Spotlight',
      priceNaira:
        typeof settings?.promoRate14Days === 'number'
          ? settings.promoRate14Days
          : 3500,
    },
  ];
}

export function mapPromoTargetCollection(
  targetType: PromoTargetType
): 'products' | 'stores' | 'accommodations' {
  switch (targetType) {
    case 'store':
      return 'stores';
    case 'accommodation':
      return 'accommodations';
    case 'item':
    case 'service':
    default:
      return 'products';
  }
}

export function isFeaturedCurrentlyActive(
  entity: {
    isApproved?: boolean;
    isActive?: boolean;
    status?: string;
    isFeatured?: boolean;
    featuredUntil?: unknown;
  },
  nowMs = Date.now()
): boolean {
  if (entity.isApproved !== true || entity.isActive === false) {
    return false;
  }
  if (
    entity.status === 'sold' ||
    entity.status === 'rented' ||
    entity.status === 'unavailable'
  ) {
    return false;
  }
  if (entity.isFeatured !== true) {
    return false;
  }
  if (!entity.featuredUntil) {
    return true;
  }
  const untilMs = getTimestampMillis(entity.featuredUntil);
  return untilMs > nowMs;
}

export function getRemainingFeaturedDays(
  featuredUntil: unknown,
  nowMs = Date.now()
): number {
  const untilMs = getTimestampMillis(featuredUntil);
  if (!untilMs || untilMs <= nowMs) return 0;
  return Math.max(1, Math.ceil((untilMs - nowMs) / (24 * 60 * 60 * 1000)));
}

export function buildPromoEnquiryWhatsAppUrl(params: {
  adminPhone: string;
  requestId: string;
  sellerName: string;
  targetTitle: string;
  targetType: PromoTargetType;
  packageDays: PromoPackageDays;
  priceNaira: number;
  note?: string;
}): string {
  const intlPhone = formatNigerianWhatsAppDigits(params.adminPhone);
  const typeLabel =
    params.targetType === 'store'
      ? 'Campus Store'
      : params.targetType === 'accommodation'
        ? 'Accommodation'
        : params.targetType === 'service'
          ? 'Service'
          : 'Product';

  const lines = [
    'Hello Admin, I want to feature my verified listing at the top of Epe Market Plug!',
    '',
    `Seller: ${params.sellerName}`,
    `Type: ${typeLabel}`,
    `Title: ${params.targetTitle}`,
    `Package: ${params.packageDays} Days Spotlight (₦${Math.round(params.priceNaira).toLocaleString('en-NG')})`,
    `Request Ref: ${params.requestId}`,
  ];
  if (params.note?.trim()) {
    lines.push(`Note: ${params.note.trim()}`);
  }
  lines.push(
    '',
    'Please share payment details so you can activate the Featured Spotlight once confirmed.'
  );
  return `https://wa.me/${intlPhone}?text=${encodeURIComponent(lines.join('\n'))}`;
}

export type FeaturedDealItem =
  | {
      kind: 'product';
      id: string;
      title: string;
      subtitle: string;
      image?: string;
      locationLabel: string;
      href: string;
      featuredUntil?: unknown;
      product: Product;
    }
  | {
      kind: 'store';
      id: string;
      title: string;
      subtitle: string;
      image?: string;
      locationLabel: string;
      href: string;
      featuredUntil?: unknown;
      store: Store;
    }
  | {
      kind: 'accommodation';
      id: string;
      title: string;
      subtitle: string;
      image?: string;
      locationLabel: string;
      href: string;
      featuredUntil?: unknown;
      accommodation: Omit<Accommodation, 'exactAddress'>;
    };
