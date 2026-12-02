import {
  Accommodation,
  AccountType,
  DeliveryRider,
  Product,
  Report,
  RoommateRequest,
  Store,
  UserProfile,
  VerificationRequest,
} from '../types';
import { getDeliveryVehicleLabel } from './deliveryHelpers';
import { getTimestampMillis } from './homeHelpers';
import { isMarketerProfile } from './authHelpers';
import { isServiceAd } from './sellerHelpers';

export type AdminModuleType =
  | 'item'
  | 'service'
  | 'room'
  | 'roommate'
  | 'store'
  | 'rider';

export type AdminCollectionName =
  | 'products'
  | 'accommodations'
  | 'roommate_requests'
  | 'stores'
  | 'delivery_riders';

export interface PendingAdminItem {
  id: string;
  _type: AdminModuleType;
  collectionName: AdminCollectionName;
  ownerId: string;
  ownerName: string;
  title: string;
  description: string;
  priceOrSubtitle: string;
  locationLabel: string;
  thumbnail?: string;
  needsAiReview?: boolean;
  createdAt: unknown;
}

export interface AdminModuleStatsBreakdown {
  itemsTotal: number;
  itemsPending: number;
  servicesTotal: number;
  servicesPending: number;
  roomsTotal: number;
  roomsPending: number;
  roommatesTotal: number;
  roommatesPending: number;
  storesTotal: number;
  storesPending: number;
}

export interface AdminDashboardStats {
  totalUsers: number;
  studentUsers?: number;
  marketerUsers?: number;
  verifiedUsers?: number;
  verifiedStudents?: number;
  verifiedMarketers?: number;
  physicalShopMarketers?: number;
  onlineOnlyMarketers?: number;
  suspendedUsers?: number;
  bannedUsers?: number;
  totalListings: number;
  pendingApprovals: number;
  pendingVerifications?: number;
  openReports: number;
  moduleBreakdown?: AdminModuleStatsBreakdown;
}

export type AdminAccountTypeFilter = 'all' | AccountType;

export const PRIMARY_ADMIN_EMAIL = 'awoyinfasolomon1@gmail.com';
export const AUTHORIZED_ADMIN_EMAILS: readonly string[] = [
  PRIMARY_ADMIN_EMAIL,
  'relaxj550@gmail.com',
];

export function isAuthorizedAdminEmail(email?: string | null): boolean {
  const normalized = (email || '').trim().toLowerCase();
  return Boolean(normalized && AUTHORIZED_ADMIN_EMAILS.includes(normalized));
}

export function isAuthorizedAdminSession(
  user?: { email?: string | null; emailVerified?: boolean | null } | null
): boolean {
  if (!user) return false;
  return isAuthorizedAdminEmail(user.email) && user.emailVerified === true;
}

export function isUserAdmin(
  profile?: Partial<Pick<UserProfile, 'roles'>> | null,
  hasAdminClaim = false
): boolean {
  return Boolean(hasAdminClaim || profile?.roles?.admin === true);
}

export function getAdminModuleLabel(
  type: AdminModuleType
): 'Item' | 'Service' | 'Room' | 'Roommate' | 'Store' | 'Delivery Rider' {
  switch (type) {
    case 'item':
      return 'Item';
    case 'service':
      return 'Service';
    case 'room':
      return 'Room';
    case 'roommate':
      return 'Roommate';
    case 'store':
      return 'Store';
    case 'rider':
      return 'Delivery Rider';
  }
}

export function formatPendingAmount(amount: number): string {
  return `₦${Math.round(amount).toLocaleString('en-NG')}`;
}

export function mapProductToPendingAdminItem(product: Product): PendingAdminItem {
  const isService = isServiceAd(product);
  let priceText = 'Contact for price';
  if (!isService && typeof product.price === 'number' && product.price > 0) {
    priceText = formatPendingAmount(product.price);
  }
  return {
    id: product.id || '',
    _type: isService ? 'service' : 'item',
    collectionName: 'products',
    ownerId: product.sellerId,
    ownerName: product.sellerSnapshot?.fullName || 'Epe Market Plug Seller',
    title: product.title,
    description: product.description,
    priceOrSubtitle: priceText,
    locationLabel: product.locationName || product.landmark || 'Epe Community',
    thumbnail: product.images?.[0],
    needsAiReview: Boolean(product.needsAiReview),
    createdAt: product.createdAt,
  };
}

export function mapAccommodationToPendingAdminItem(
  acc: Accommodation
): PendingAdminItem {
  return {
    id: acc.id || '',
    _type: 'room',
    collectionName: 'accommodations',
    ownerId: acc.ownerId,
    ownerName: acc.ownerSnapshot?.fullName || 'Epe Market Plug Host',
    title: acc.title,
    description: acc.description,
    priceOrSubtitle: `${formatPendingAmount(acc.rentPrice || 0)} / yr`,
    locationLabel: acc.generalLocation || 'Epe Community',
    thumbnail: acc.images?.[0],
    createdAt: acc.createdAt,
  };
}

export function mapRoommateToPendingAdminItem(
  req: RoommateRequest
): PendingAdminItem {
  return {
    id: req.id || '',
    _type: 'roommate',
    collectionName: 'roommate_requests',
    ownerId: req.userId,
    ownerName: req.userSnapshot?.fullName || 'Epe Market Plug Member',
    title: req.title,
    description: req.description,
    priceOrSubtitle:
      typeof req.budget === 'number' && req.budget > 0
        ? `Budget: ${formatPendingAmount(req.budget)} / yr`
        : req.preferences || 'Roommate Request',
    locationLabel: req.generalLocation || 'Epe Community',
    thumbnail: req.images?.[0],
    createdAt: req.createdAt,
  };
}

export function mapStoreToPendingAdminItem(store: Store): PendingAdminItem {
  return {
    id: store.id || '',
    _type: 'store',
    collectionName: 'stores',
    ownerId: store.ownerId,
    ownerName: store.ownerSnapshot?.fullName || 'Epe Market Plug Store Owner',
    title: store.name,
    description: store.description,
    priceOrSubtitle: store.category || 'Store',
    locationLabel: store.locationName || 'Epe Community',
    thumbnail: store.logoUrl,
    createdAt: store.createdAt,
  };
}

export function mapRiderToPendingAdminItem(
  rider: DeliveryRider
): PendingAdminItem {
  return {
    id: rider.id || '',
    _type: 'rider',
    collectionName: 'delivery_riders',
    ownerId: rider.userId,
    ownerName: rider.fullName || rider.userSnapshot?.fullName || 'Delivery Rider',
    title: `${rider.fullName} (${getDeliveryVehicleLabel(rider.vehicleType)})`,
    description:
      rider.notes?.trim() ||
      `Covers: ${(rider.zones || []).join(', ') || 'Epe Campus'}`,
    priceOrSubtitle:
      typeof rider.baseFeeFrom === 'number' && rider.baseFeeFrom > 0
        ? `From ${formatPendingAmount(rider.baseFeeFrom)}`
        : 'Negotiable Fee',
    locationLabel: (rider.zones || []).slice(0, 2).join(', ') || 'Epe Campus',
    thumbnail: rider.userSnapshot?.profilePic,
    createdAt: rider.createdAt,
  };
}

export function sortPendingAdminItems(
  items: PendingAdminItem[]
): PendingAdminItem[] {
  return [...items].sort(
    (a, b) => getTimestampMillis(b.createdAt) - getTimestampMillis(a.createdAt)
  );
}

export function filterPendingAdminItems(
  items: PendingAdminItem[],
  filter: 'all' | AdminModuleType
): PendingAdminItem[] {
  if (filter === 'all') {
    return items;
  }
  return items.filter((item) => item._type === filter);
}

export function filterAdminUsers(
  users: UserProfile[],
  rawQuery: string,
  accountTypeFilter: AdminAccountTypeFilter = 'all'
): UserProfile[] {
  const byType =
    accountTypeFilter === 'all'
      ? users
      : users.filter((user) =>
          accountTypeFilter === 'business'
            ? isMarketerProfile(user)
            : !isMarketerProfile(user)
        );

  const q = rawQuery.trim().toLowerCase();
  if (!q) {
    return byType;
  }
  const normalizedPhoneQuery = q.replace(/[\s\-()]/g, '');
  return byType.filter((user) => {
    const uidMatch = (user.uid || '').toLowerCase().includes(q);
    const nameMatch = (user.fullName || '').toLowerCase().includes(q);
    const businessMatch = (user.businessName || '').toLowerCase().includes(q);
    const shopAddressMatch = (user.shopAddress || '').toLowerCase().includes(q);
    const emailMatch = (user.email || '').toLowerCase().includes(q);
    const phoneRaw = (user.phone || '').toLowerCase();
    const phoneMatch =
      phoneRaw.includes(q) ||
      (normalizedPhoneQuery.length > 0 &&
        phoneRaw.replace(/[\s\-()]/g, '').includes(normalizedPhoneQuery));
    const campusMatch = (user.campus || '').toLowerCase().includes(q);
    const departmentMatch = (user.department || '').toLowerCase().includes(q);

    return (
      uidMatch ||
      nameMatch ||
      businessMatch ||
      shopAddressMatch ||
      emailMatch ||
      phoneMatch ||
      campusMatch ||
      departmentMatch
    );
  });
}

export function filterVerificationRequestsByAccountType(
  requests: VerificationRequest[],
  accountTypeFilter: AdminAccountTypeFilter
): VerificationRequest[] {
  if (accountTypeFilter === 'all') {
    return requests;
  }
  return requests.filter((req) => {
    const isMarketer = isMarketerProfile(req);
    return accountTypeFilter === 'business' ? isMarketer : !isMarketer;
  });
}

export interface AdminAlertCounts {
  pendingListings: number;
  pendingVerifications: number;
  openReports: number;
}

export function getAdminAlertTotal(counts: AdminAlertCounts): number {
  return (
    Math.max(0, counts.pendingListings) +
    Math.max(0, counts.pendingVerifications) +
    Math.max(0, counts.openReports)
  );
}

export function hasAnyAdminAlerts(counts: AdminAlertCounts): boolean {
  return getAdminAlertTotal(counts) > 0;
}

export interface AdminBellAlertItem {
  id: 'listings' | 'verifications' | 'reports';
  title: string;
  subtitle: string;
  count: number;
  to: string;
  tone: 'amber' | 'indigo' | 'red';
}

export function buildAdminBellAlerts(
  counts: AdminAlertCounts
): AdminBellAlertItem[] {
  const items: AdminBellAlertItem[] = [];
  if (counts.pendingListings > 0) {
    items.push({
      id: 'listings',
      title: 'Pending Listings',
      subtitle: `${counts.pendingListings} ${
        counts.pendingListings === 1 ? 'listing' : 'listings'
      } awaiting approval`,
      count: counts.pendingListings,
      to: '/admin/listings',
      tone: 'amber',
    });
  }
  if (counts.pendingVerifications > 0) {
    items.push({
      id: 'verifications',
      title: 'Identity Verifications',
      subtitle: `${counts.pendingVerifications} ${
        counts.pendingVerifications === 1 ? 'submission' : 'submissions'
      } to verify`,
      count: counts.pendingVerifications,
      to: '/admin/verifications',
      tone: 'indigo',
    });
  }
  if (counts.openReports > 0) {
    items.push({
      id: 'reports',
      title: 'Open Reports',
      subtitle: `${counts.openReports} ${
        counts.openReports === 1 ? 'report needs' : 'reports need'
      } moderation`,
      count: counts.openReports,
      to: '/admin/reports',
      tone: 'red',
    });
  }
  return items;
}

export function toggleBulkSelectionKey(
  selectedKeys: readonly string[],
  key: string
): string[] {
  if (!key) return [...selectedKeys];
  return selectedKeys.includes(key)
    ? selectedKeys.filter((item) => item !== key)
    : [...selectedKeys, key];
}

export function areAllVisibleSelected(
  selectedKeys: readonly string[],
  visibleKeys: readonly string[]
): boolean {
  if (visibleKeys.length === 0) return false;
  const selectedSet = new Set(selectedKeys);
  return visibleKeys.every((key) => selectedSet.has(key));
}

export function toggleSelectAllVisibleKeys(
  selectedKeys: readonly string[],
  visibleKeys: readonly string[]
): string[] {
  if (visibleKeys.length === 0) return [...selectedKeys];
  if (areAllVisibleSelected(selectedKeys, visibleKeys)) {
    const visibleSet = new Set(visibleKeys);
    return selectedKeys.filter((key) => !visibleSet.has(key));
  }
  const merged = new Set(selectedKeys);
  for (const key of visibleKeys) {
    if (key) merged.add(key);
  }
  return Array.from(merged);
}

export function getAdminReportTargetCollection(
  targetType: Report['targetType']
):
  | 'products'
  | 'services'
  | 'accommodations'
  | 'roommate_requests'
  | 'stores'
  | null {
  switch (targetType) {
    case 'product':
      return 'products';
    case 'service':
      return 'services';
    case 'accommodation':
      return 'accommodations';
    case 'roommate_request':
      return 'roommate_requests';
    case 'store':
      return 'stores';
    case 'user':
    default:
      return null;
  }
}

export function extractListingOwnerId(
  targetType: Report['targetType'],
  targetId: string,
  targetData?: Record<string, unknown> | null
): string | null {
  if (targetType === 'user') {
    return targetId || null;
  }
  if (!targetData) {
    return null;
  }
  const candidate =
    targetData.sellerId ??
    targetData.providerId ??
    targetData.ownerId ??
    targetData.userId;
  return typeof candidate === 'string' && candidate.trim()
    ? candidate.trim()
    : null;
}

export function getReportListingRoute(
  targetType: Report['targetType'],
  targetId: string,
  targetData?: Record<string, unknown> | null
): string | null {
  if (!targetId.trim()) return null;
  switch (targetType) {
    case 'product':
    case 'service':
      return `/marketplace/${targetId}`;
    case 'accommodation':
      return `/accommodation/${targetId}`;
    case 'roommate_request':
      return '/roommates';
    case 'store': {
      const storeName =
        typeof targetData?.name === 'string' ? targetData.name.trim() : '';
      return storeName
        ? `/services?tab=stores&q=${encodeURIComponent(storeName)}`
        : '/services?tab=stores';
    }
    case 'user':
    default:
      return null;
  }
}

export function getAdminUserFilterUrl(searchTerm?: string | null): string {
  const clean = (searchTerm || '').trim();
  return clean ? `/admin/users?q=${encodeURIComponent(clean)}` : '/admin/users';
}

export interface EnrichedReport {
  report: Report;
  reporterName: string;
  offenderId: string | null;
  offenderName: string;
  offenderEmail: string;
  offenderStatus: 'active' | 'suspended' | null;
  offenderIsBanned: boolean;
  offenderProfileUrl: string | null;
  listingTitle: string;
  listingExists: boolean;
  listingUrl: string | null;
}

export function getPrimaryUserRoleBadge(
  user: Pick<UserProfile, 'roles'> &
    Partial<
      Pick<
        UserProfile,
        'accountType' | 'businessName' | 'shopAddress' | 'isOnlineOnly'
      >
    >
): string {
  if (user.roles?.admin) return 'Admin';
  if (isMarketerProfile(user)) return 'Marketer';
  if (user.roles?.serviceProvider) return 'Service Provider';
  if (user.roles?.seller) return 'Student Seller';
  if (user.roles?.roommateSeeker) return 'Roommate Seeker';
  return 'Student';
}
