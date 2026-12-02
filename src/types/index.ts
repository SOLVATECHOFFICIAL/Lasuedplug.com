export interface UserRoles {
  buyer?: boolean;
  seller?: boolean;
  serviceProvider?: boolean;
  landlord?: boolean;
  roommateSeeker?: boolean;
  admin?: boolean;
}

export type AccountType = 'student' | 'business';

export interface UserProfile {
  uid: string;
  email: string;
  fullName: string;
  accountType: AccountType;
  businessName?: string;
  openingHours?: string;
  openingTimeStart?: string;
  openingTimeEnd?: string;
  isOnlineOnly?: boolean;
  shopAddress?: string;
  latitude?: number;
  longitude?: number;
  trustScore: number;
  reviewCount: number;
  phone?: string;
  avatarUrl?: string;
  profilePic?: string;
  profilePicUpdatedAt?: any;
  bio?: string;
  department?: string;
  level?: string;
  campus?: string;
  lastPhoneUpdate?: any;
  roles: UserRoles;
  isVerified: boolean;
  emailVerified?: boolean;
  status: 'active' | 'suspended';
  isBanned?: boolean;
  createdAt: any;
  updatedAt: any;
}

export type PriceType = 'fixed' | 'negotiable' | 'contact';
export type PriceUnit = 'total' | 'per_day' | 'per_hour' | 'per_item';
export type AdType = 'item' | 'service';
export type ServiceLocation = 'shop' | 'mobile' | 'online';

export interface Product {
  id?: string;
  sellerId: string;
  adType: AdType;

  // Store link (Optional)
  storeId?: string;
  storeName?: string;

  title: string;
  description: string;
  categoryId: string;
  subcategory: string;
  categoryName?: string;
  images: string[];

  // Pricing Logic
  priceType: PriceType;
  price?: number;
  priceUnit?: PriceUnit;

  // Item specific
  quantity?: number;

  // Service specific
  serviceLocation?: ServiceLocation;
  openingHours?: string;
  openingTimeStart?: string;
  openingTimeEnd?: string;

  // Location & Contact
  whatsappNumber: string;
  locationName?: string;
  latitude?: number;
  longitude?: number;

  // Legacy compatibility fields for existing Firestore documents
  listingType?: 'product' | 'service';
  locationType?: 'physical' | 'online';
  landmark?: string;
  location?: string;
  shopName?: string;
  hasDelivery?: boolean;

  status: 'active' | 'sold' | 'unavailable';
  isApproved: boolean;
  isActive: boolean;
  isFeatured?: boolean;
  featuredUntil?: any;
  featuredPriority?: number;
  needsAiReview?: boolean;
  createdAt: any;
  updatedAt?: any;
  viewCount?: number;
  contactCount?: number;
  sellerSnapshot?: {
    fullName: string;
    isVerified: boolean;
    profilePic?: string;
    accountType?: AccountType;
    campus?: string;
  };
}

export interface Store {
  id?: string;
  ownerId: string;
  name: string;
  description: string;
  category: string;
  subcategory?: string;
  logoUrl?: string;
  images?: string[];
  openingHours?: string;
  openingTimeStart?: string;
  openingTimeEnd?: string;
  whatsappNumber: string;
  locationType?: 'physical';
  locationName: string;
  latitude?: number;
  longitude?: number;
  trustScore?: number;
  reviewCount?: number;
  status?: 'active' | 'unavailable';
  isApproved: boolean;
  isActive: boolean;
  isFeatured?: boolean;
  featuredUntil?: any;
  featuredPriority?: number;
  createdAt: any;
  updatedAt?: any;
  ownerSnapshot?: {
    fullName: string;
    isVerified: boolean;
    profilePic?: string;
    accountType?: AccountType;
    campus?: string;
  };
}

export interface Service {
  id?: string;
  providerId: string;
  title: string;
  description: string;
  categoryId: string;
  subcategory: string;
  images: string[];

  // Pricing Logic
  priceType: PriceType;
  price?: number;
  priceUnit?: PriceUnit;
  priceRange?: string;

  // Location & Contact Logic
  whatsappNumber: string;
  landmark?: string;
  latitude?: number;
  longitude?: number;
  locationName?: string;
  shopName?: string;
  hasDelivery: boolean;

  // Engagement Metrics
  viewCount: number;
  contactCount: number;

  status: 'active' | 'sold' | 'unavailable';
  isApproved: boolean;
  isActive: boolean;
  createdAt: any;
  sellerSnapshot?: {
    fullName: string;
    isVerified: boolean;
    profilePic?: string;
    accountType?: AccountType;
    campus?: string;
  };
}

export type AccommodationType =
  | 'single_room'
  | 'self_contain'
  | 'shared_apartment'
  | 'short_let';

export interface Accommodation {
  id?: string;
  ownerId: string;
  type: AccommodationType | string;
  title: string;
  description: string;
  rentPrice: number;
  generalLocation: string;
  exactAddress?: string;
  locationType?: 'physical';
  latitude?: number;
  longitude?: number;
  amenities: string[];
  images: string[];
  whatsappNumber: string;
  status?: 'active' | 'rented' | 'unavailable';
  isApproved: boolean;
  isActive: boolean;
  isFeatured?: boolean;
  featuredUntil?: any;
  featuredPriority?: number;
  createdAt: any;
  updatedAt?: any;
  viewCount?: number;
  contactCount?: number;
  ownerSnapshot?: {
    fullName: string;
    isVerified: boolean;
    profilePic?: string;
    accountType?: AccountType;
    campus?: string;
  };
  // Optional legacy compatibility fields
  price?: number;
  location?: string;
}

export type RoommateRequestType = 'need_roommate' | 'room_available';

export interface RoommateRequest {
  id?: string;
  userId: string;
  type: RoommateRequestType;
  title: string;
  description: string;
  budget?: number;
  generalLocation: string;
  locationType?: 'physical';
  latitude?: number;
  longitude?: number;
  preferences: string;
  images: string[];
  whatsappNumber: string;
  status?: 'active' | 'rented' | 'unavailable';
  isApproved: boolean;
  isActive: boolean;
  createdAt: any;
  updatedAt?: any;
  viewCount?: number;
  contactCount?: number;
  userSnapshot?: {
    fullName: string;
    isVerified: boolean;
    profilePic?: string;
    accountType?: AccountType;
    campus?: string;
  };
}

export interface Review {
  id?: string;
  targetId: string;
  targetType: 'user' | 'store';
  reviewerId: string;
  reviewerName: string;
  rating: number;
  comment: string;
  createdAt: any;
}

export interface Report {
  id?: string;
  reporterId: string;
  targetId: string;
  targetType:
    | 'product'
    | 'service'
    | 'accommodation'
    | 'roommate_request'
    | 'store'
    | 'user';
  reason: string;
  status: 'open' | 'resolved' | 'dismissed';
  createdAt: any;
}

export interface Favorite {
  id?: string;
  userId: string;
  listingId: string;
  listingType: 'item' | 'service' | 'product';
  sellerId?: string;
  createdAt: any;
}

export interface Enquiry {
  id?: string;
  buyerId: string;
  sellerId: string;
  listingId: string;
  listingTitle: string;
  createdAt: any;
}

export type NotificationType =
  | 'listing_approved'
  | 'listing_rejected'
  | 'enquiry_received'
  | 'price_drop'
  | 'restock'
  | 'new_listing'
  | 'promo_request'
  | 'promo_approved'
  | 'system';

export interface AppNotification {
  id?: string;
  userId: string;
  title: string;
  message: string;
  type: NotificationType;
  isRead: boolean;
  link?: string;
  createdAt: any;
}

export type VerificationStatus = 'pending' | 'approved' | 'rejected';

export interface VerificationRequest {
  id?: string;
  userId: string;
  fullName: string;
  accountType?: AccountType;
  documentType?: string;
  idCardImage: string;
  status: VerificationStatus;
  createdAt: any;
  reviewedAt?: any;
}

export interface FollowRecord {
  id?: string;
  followerId: string;
  targetId: string;
  ownerId: string;
  targetType: 'user' | 'store';
  targetName: string;
  targetImage?: string;
  createdAt: any;
}

export type DeliveryVehicleType = 'bike' | 'keke' | 'foot' | 'car';

export interface DeliveryRider {
  id?: string;
  userId: string;
  fullName: string;
  phone: string;
  zones: string[];
  vehicleType: DeliveryVehicleType;
  baseFeeFrom?: number;
  notes?: string;
  isAvailable: boolean;
  isApproved: boolean;
  isActive: boolean;
  createdAt: any;
  updatedAt?: any;
  userSnapshot?: {
    fullName: string;
    isVerified: boolean;
    profilePic?: string;
    accountType?: AccountType;
    campus?: string;
  };
}

export type PromoPackageDays = 3 | 7 | 14;
export type PromoTargetType = 'item' | 'service' | 'store' | 'accommodation';
export type PromoRequestStatus = 'pending' | 'approved' | 'rejected' | 'expired';

export interface PromoRequest {
  id?: string;
  sellerId: string;
  sellerName: string;
  targetId: string;
  targetType: PromoTargetType;
  targetTitle: string;
  targetImage?: string;
  packageDays: PromoPackageDays;
  priceNaira: number;
  note?: string;
  status: PromoRequestStatus;
  featuredUntil?: any;
  createdAt: any;
  reviewedAt?: any;
  reviewedBy?: string;
}
