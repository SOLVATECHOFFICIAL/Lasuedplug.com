import { DeliveryRider, DeliveryVehicleType } from '../types';
import { formatNigerianWhatsAppDigits } from './marketplaceHelpers';

export const EPE_DELIVERY_ZONES: readonly string[] = [
  'LASUED Main Gate',
  'Epe Main Market',
  'Papa / Campus Road',
  'Aiyetoro',
  'Itoikin Road',
  'Ita-Opo',
  'Marina / Epe Water Side',
  'LASU Epe Campus',
  'YabaTech Epe Campus',
  'Poka',
  'Oke-Oyinbo',
  'Other Epe Area',
];

export const DELIVERY_VEHICLE_OPTIONS: ReadonlyArray<{
  value: DeliveryVehicleType;
  label: string;
}> = [
  { value: 'bike', label: 'Dispatch Bike' },
  { value: 'keke', label: 'Tricycle (Keke)' },
  { value: 'foot', label: 'Campus Runner (On Foot)' },
  { value: 'car', label: 'Car / Van' },
];

export function getDeliveryVehicleLabel(type: DeliveryVehicleType): string {
  return (
    DELIVERY_VEHICLE_OPTIONS.find((item) => item.value === type)?.label ||
    'Dispatch Rider'
  );
}

export interface DeliveryRiderInputValidation {
  fullName: string;
  phone: string;
  zones: string[];
  baseFeeFrom?: number;
}

export function validateDeliveryRiderInput(
  input: DeliveryRiderInputValidation
): string | null {
  if (!input.fullName.trim() || input.fullName.trim().length < 2) {
    return 'Please enter your rider or dispatch name (at least 2 characters).';
  }
  const digits = input.phone.replace(/[^\d]/g, '');
  if (!input.phone.trim() || digits.length < 7) {
    return 'Please enter a valid WhatsApp phone number.';
  }
  if (!Array.isArray(input.zones) || input.zones.length === 0) {
    return 'Please select at least 1 Epe delivery zone you cover.';
  }
  if (
    typeof input.baseFeeFrom === 'number' &&
    (!Number.isFinite(input.baseFeeFrom) || input.baseFeeFrom < 0)
  ) {
    return 'Base delivery fee cannot be negative.';
  }
  return null;
}

export function filterDeliveryRiders(
  riders: ReadonlyArray<DeliveryRider>,
  filters: {
    zone?: string;
    vehicleType?: 'all' | DeliveryVehicleType;
    availableOnly?: boolean;
    searchQuery?: string;
  }
): DeliveryRider[] {
  const cleanZone = (filters.zone || 'all').trim();
  const cleanQuery = (filters.searchQuery || '').trim().toLowerCase();

  return riders.filter((rider) => {
    if (rider.isActive === false) return false;
    if (filters.availableOnly && !rider.isAvailable) return false;
    if (
      filters.vehicleType &&
      filters.vehicleType !== 'all' &&
      rider.vehicleType !== filters.vehicleType
    ) {
      return false;
    }
    if (cleanZone && cleanZone !== 'all') {
      const coversZone = (rider.zones || []).some(
        (z) => z.toLowerCase() === cleanZone.toLowerCase()
      );
      if (!coversZone) return false;
    }
    if (cleanQuery) {
      const haystack = [
        rider.fullName,
        rider.notes || '',
        getDeliveryVehicleLabel(rider.vehicleType),
        ...(rider.zones || []),
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(cleanQuery)) return false;
    }
    return true;
  });
}

export function buildDeliveryWhatsAppBookingUrl(params: {
  riderPhone: string;
  riderName: string;
  pickupZone: string;
  dropoffZone: string;
  itemDescription: string;
  preferredTime?: string;
}): string {
  const intlPhone = formatNigerianWhatsAppDigits(params.riderPhone);
  const lines = [
    `Hello ${params.riderName}, I found you on Epe Market Plug Delivery!`,
    '',
    `Pickup: ${params.pickupZone.trim() || 'Not specified'}`,
    `Drop-off: ${params.dropoffZone.trim() || 'Not specified'}`,
    `Item / Package: ${params.itemDescription.trim() || 'Campus item pickup'}`,
  ];
  if (params.preferredTime?.trim()) {
    lines.push(`Preferred Time: ${params.preferredTime.trim()}`);
  }
  lines.push('', 'Are you available for this trip and what is your delivery fee?');
  return `https://wa.me/${intlPhone}?text=${encodeURIComponent(lines.join('\n'))}`;
}
