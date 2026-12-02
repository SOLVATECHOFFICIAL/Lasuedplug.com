import assert from 'node:assert/strict';
import test from 'node:test';
import { DeliveryRider } from '../types';
import {
  buildDeliveryWhatsAppBookingUrl,
  filterDeliveryRiders,
  getDeliveryVehicleLabel,
  validateDeliveryRiderInput,
} from './deliveryHelpers';

function makeRider(overrides: Partial<DeliveryRider> = {}): DeliveryRider {
  return {
    id: 'rider-1',
    userId: 'user-1',
    fullName: 'Tunde Dispatch',
    phone: '08012345678',
    zones: ['LASUED Main Gate', 'Epe Main Market'],
    vehicleType: 'bike',
    baseFeeFrom: 500,
    isAvailable: true,
    isApproved: true,
    isActive: true,
    createdAt: 1000,
    ...overrides,
  };
}

test('validateDeliveryRiderInput enforces name, valid phone, and at least 1 zone', () => {
  assert.ok(
    validateDeliveryRiderInput({
      fullName: 'A',
      phone: '08012345678',
      zones: ['LASUED Main Gate'],
    })
  );
  assert.ok(
    validateDeliveryRiderInput({
      fullName: 'Tunde Dispatch',
      phone: '123',
      zones: ['LASUED Main Gate'],
    })
  );
  assert.ok(
    validateDeliveryRiderInput({
      fullName: 'Tunde Dispatch',
      phone: '08012345678',
      zones: [],
    })
  );
  assert.equal(
    validateDeliveryRiderInput({
      fullName: 'Tunde Dispatch',
      phone: '08012345678',
      zones: ['LASUED Main Gate'],
      baseFeeFrom: 500,
    }),
    null
  );
});

test('filterDeliveryRiders filters by zone, vehicleType, availability, and search query', () => {
  const riders: DeliveryRider[] = [
    makeRider({
      id: '1',
      fullName: 'Tunde Bike',
      zones: ['LASUED Main Gate'],
      vehicleType: 'bike',
      isAvailable: true,
    }),
    makeRider({
      id: '2',
      fullName: 'Seyi Keke',
      zones: ['Epe Main Market', 'Papa / Campus Road'],
      vehicleType: 'keke',
      isAvailable: false,
    }),
  ];

  assert.equal(
    filterDeliveryRiders(riders, { availableOnly: true }).length,
    1
  );
  assert.equal(
    filterDeliveryRiders(riders, { zone: 'Epe Main Market' }).length,
    1
  );
  assert.equal(
    filterDeliveryRiders(riders, { vehicleType: 'bike' }).length,
    1
  );
  assert.equal(
    filterDeliveryRiders(riders, { searchQuery: 'seyi' })[0]?.id,
    '2'
  );
});

test('buildDeliveryWhatsAppBookingUrl formats international WhatsApp URL with pickup/dropoff details', () => {
  const url = buildDeliveryWhatsAppBookingUrl({
    riderPhone: '08012345678',
    riderName: 'Tunde Bike',
    pickupZone: 'Epe Main Market',
    dropoffZone: 'LASUED Main Gate',
    itemDescription: 'HP Laptop Bag',
    preferredTime: '3:00 PM today',
  });
  assert.ok(url.startsWith('https://wa.me/2348012345678?text='));
  const decoded = decodeURIComponent(url.split('?text=')[1]);
  assert.ok(decoded.includes('Epe Main Market'));
  assert.ok(decoded.includes('LASUED Main Gate'));
  assert.ok(decoded.includes('HP Laptop Bag'));
  assert.equal(getDeliveryVehicleLabel('keke'), 'Tricycle (Keke)');
});
