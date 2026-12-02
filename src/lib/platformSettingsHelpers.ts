import { UserProfile } from '../types';
import { isAuthorizedAdminSession, isUserAdmin } from './adminHelpers';
import { SUPPORT_WHATSAPP } from './constants';

export const PLATFORM_SETTINGS_COLLECTION = 'platform_settings';
export const GLOBAL_SETTINGS_DOC_ID = 'global';

export interface PlatformSettings {
  maintenanceMode: boolean;
  homeInfiniteLoop?: boolean;
  promoWhatsappNumber?: string;
  promoRate3Days?: number;
  promoRate7Days?: number;
  promoRate14Days?: number;
  academicSessionCount?: number;
  lastSessionRolloverAt?: unknown;
  lastSessionRolloverBy?: string;
  lastSessionPromotedCount?: number;
  lastSessionGraduatedCount?: number;
  updatedAt?: unknown;
  updatedBy?: string;
}

export const DEFAULT_PLATFORM_SETTINGS: PlatformSettings = {
  maintenanceMode: false,
  homeInfiniteLoop: false,
  promoWhatsappNumber: SUPPORT_WHATSAPP,
  promoRate3Days: 1000,
  promoRate7Days: 2000,
  promoRate14Days: 3500,
};

export function normalizePlatformSettings(
  data?: Partial<PlatformSettings> | null
): PlatformSettings {
  if (!data) {
    return { ...DEFAULT_PLATFORM_SETTINGS };
  }
  const cleanRate = (val: unknown, fallback: number) =>
    typeof val === 'number' && Number.isFinite(val) && val >= 0
      ? Math.round(val)
      : fallback;

  const cleanPromoPhone =
    typeof data.promoWhatsappNumber === 'string' &&
    data.promoWhatsappNumber.trim().length >= 7
      ? data.promoWhatsappNumber.trim()
      : SUPPORT_WHATSAPP;

  return {
    maintenanceMode: Boolean(data.maintenanceMode),
    homeInfiniteLoop: Boolean(data.homeInfiniteLoop),
    promoWhatsappNumber: cleanPromoPhone,
    promoRate3Days: cleanRate(data.promoRate3Days, 1000),
    promoRate7Days: cleanRate(data.promoRate7Days, 2000),
    promoRate14Days: cleanRate(data.promoRate14Days, 3500),
    academicSessionCount:
      typeof data.academicSessionCount === 'number'
        ? data.academicSessionCount
        : 0,
    lastSessionRolloverAt: data.lastSessionRolloverAt,
    lastSessionRolloverBy: data.lastSessionRolloverBy,
    lastSessionPromotedCount:
      typeof data.lastSessionPromotedCount === 'number'
        ? data.lastSessionPromotedCount
        : 0,
    lastSessionGraduatedCount:
      typeof data.lastSessionGraduatedCount === 'number'
        ? data.lastSessionGraduatedCount
        : 0,
    updatedAt: data.updatedAt,
    updatedBy: data.updatedBy,
  };
}

const MAINTENANCE_BYPASS_PREFIXES = [
  '/login',
  '/auth/login',
  '/forgot-password',
  '/auth/forgot-password',
  '/admin',
];

export function isMaintenanceBypassPath(pathname: string): boolean {
  const normalized = (pathname || '/').trim().toLowerCase();
  return MAINTENANCE_BYPASS_PREFIXES.some(
    (prefix) => normalized === prefix || normalized.startsWith(`${prefix}/`)
  );
}

export function shouldShowMaintenanceScreen(params: {
  maintenanceMode: boolean;
  pathname: string;
  user?: { email?: string | null; emailVerified?: boolean | null } | null;
  profile?: Partial<Pick<UserProfile, 'roles'>> | null;
}): boolean {
  if (!params.maintenanceMode) {
    return false;
  }
  if (isAuthorizedAdminSession(params.user) || isUserAdmin(params.profile)) {
    return false;
  }
  if (isMaintenanceBypassPath(params.pathname)) {
    return false;
  }
  return true;
}
