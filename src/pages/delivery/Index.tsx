import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Bike,
  Check,
  CheckCircle2,
  Clock,
  Loader2,
  MapPin,
  MessageCircle,
  Plus,
  Search,
  Truck,
  X,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { getUserAvatarUrl, resolveAccountType, shouldAutoApproveListing } from '../../lib/authHelpers';
import {
  buildDeliveryWhatsAppBookingUrl,
  DELIVERY_VEHICLE_OPTIONS,
  EPE_DELIVERY_ZONES,
  filterDeliveryRiders,
  getDeliveryVehicleLabel,
  validateDeliveryRiderInput,
} from '../../lib/deliveryHelpers';
import {
  fetchApprovedDeliveryRiders,
  getUserDeliveryRiderProfile,
  saveDeliveryRiderProfile,
  toggleRiderAvailability,
} from '../../lib/deliveryService';
import { formatNaira } from '../../lib/utils';
import { DeliveryRider, DeliveryVehicleType } from '../../types';
import { Card } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';
import { Button } from '../../components/ui/Button';
import { BackButton } from '../../components/ui/BackButton';
import { UserAvatar } from '../../components/ui/UserAvatar';
import { VerifiedBadge } from '../../components/ui/VerifiedBadge';
import { EmptyState } from '../../components/feedback/EmptyState';
import { ErrorState } from '../../components/feedback/ErrorState';
import { SeoHead } from '../../components/seo/SeoHead';

export function DeliveryIndex() {
  const { user, profile } = useAuth();
  const { showToast } = useToast();
  const [searchParams] = useSearchParams();

  const [riders, setRiders] = useState<DeliveryRider[]>([]);
  const [myRider, setMyRider] = useState<DeliveryRider | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [zoneFilter, setZoneFilter] = useState('all');
  const [vehicleFilter, setVehicleFilter] = useState<'all' | DeliveryVehicleType>('all');
  const [availableOnly, setAvailableOnly] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  // Schedule Pickup Modal State
  const [bookingRider, setBookingRider] = useState<DeliveryRider | null>(null);
  const [pickupZone, setPickupZone] = useState<string>(EPE_DELIVERY_ZONES[1]);
  const [dropoffZone, setDropoffZone] = useState<string>(EPE_DELIVERY_ZONES[0]);
  const [itemDesc, setItemDesc] = useState(
    () => searchParams.get('item')?.trim() || ''
  );
  const [preferredTime, setPreferredTime] = useState('Today (ASAP)');

  // Register / Manage Rider Modal State
  const [registerOpen, setRegisterOpen] = useState(false);
  const [riderName, setRiderName] = useState('');
  const [riderPhone, setRiderPhone] = useState('');
  const [riderVehicle, setRiderVehicle] = useState<DeliveryVehicleType>('bike');
  const [riderZones, setRiderZones] = useState<string[]>([
    'LASUED Main Gate',
    'Epe Main Market',
  ]);
  const [riderBaseFee, setRiderBaseFee] = useState('500');
  const [riderNotes, setRiderNotes] = useState('');
  const [riderAvailable, setRiderAvailable] = useState(true);
  const [savingRider, setSavingRider] = useState(false);
  const [togglingMine, setTogglingMine] = useState(false);

  const loadDirectory = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [approved, mine] = await Promise.all([
        fetchApprovedDeliveryRiders({ force: true }),
        user?.uid ? getUserDeliveryRiderProfile(user.uid) : Promise.resolve(null),
      ]);
      setRiders(approved);
      setMyRider(mine);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load Epe delivery directory.'
      );
    } finally {
      setLoading(false);
    }
  }, [user?.uid]);

  useEffect(() => {
    void loadDirectory();
  }, [loadDirectory]);

  const openRegisterModal = () => {
    if (!user?.uid) {
      showToast('Please login to register as a Campus Delivery Rider.', 'info');
      return;
    }
    if (myRider) {
      setRiderName(myRider.fullName || '');
      setRiderPhone(myRider.phone || '');
      setRiderVehicle(myRider.vehicleType || 'bike');
      setRiderZones(myRider.zones?.length ? myRider.zones : ['LASUED Main Gate']);
      setRiderBaseFee(
        typeof myRider.baseFeeFrom === 'number' ? String(myRider.baseFeeFrom) : ''
      );
      setRiderNotes(myRider.notes || '');
      setRiderAvailable(myRider.isAvailable !== false);
    } else {
      setRiderName(profile?.fullName || user.displayName || '');
      setRiderPhone(profile?.phone || '');
      setRiderVehicle('bike');
      setRiderZones(['LASUED Main Gate', 'Epe Main Market']);
      setRiderBaseFee('500');
      setRiderNotes('');
      setRiderAvailable(true);
    }
    setRegisterOpen(true);
  };

  const toggleZoneSelection = (zone: string) => {
    setRiderZones((prev) =>
      prev.includes(zone) ? prev.filter((z) => z !== zone) : [...prev, zone]
    );
  };

  const handleSaveRider = async (e: FormEvent) => {
    e.preventDefault();
    if (!user?.uid || savingRider) return;

    const feeNum = riderBaseFee.trim() ? Number(riderBaseFee) : undefined;
    const validationErr = validateDeliveryRiderInput({
      fullName: riderName,
      phone: riderPhone,
      zones: riderZones,
      baseFeeFrom: feeNum,
    });
    if (validationErr) {
      showToast(validationErr, 'error');
      return;
    }

    setSavingRider(true);
    try {
      const autoApproved = shouldAutoApproveListing(profile);
      await saveDeliveryRiderProfile({
        existingRiderId: myRider?.id,
        userId: user.uid,
        fullName: riderName,
        phone: riderPhone,
        zones: riderZones,
        vehicleType: riderVehicle,
        baseFeeFrom: feeNum,
        notes: riderNotes,
        isAvailable: riderAvailable,
        isApproved: autoApproved,
        userSnapshot: {
          fullName: profile?.fullName || user.displayName || riderName,
          isVerified: Boolean(profile?.isVerified),
          accountType: resolveAccountType(profile),
          ...(profile?.campus?.trim() ? { campus: profile.campus.trim() } : {}),
          ...(getUserAvatarUrl(profile) ? { profilePic: getUserAvatarUrl(profile) } : {}),
        },
      });
      setRegisterOpen(false);
      showToast(
        autoApproved
          ? 'Rider profile saved and live immediately!'
          : 'Rider profile submitted for Admin approval.',
        'success'
      );
      await loadDirectory();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Unable to save rider profile.',
        'error'
      );
    } finally {
      setSavingRider(false);
    }
  };

  const handleQuickToggleMyAvailability = async () => {
    if (!myRider?.id || togglingMine) return;
    setTogglingMine(true);
    const next = !myRider.isAvailable;
    try {
      await toggleRiderAvailability(myRider.id, next);
      setMyRider((prev) => (prev ? { ...prev, isAvailable: next } : prev));
      setRiders((prev) =>
        prev.map((r) => (r.id === myRider.id ? { ...r, isAvailable: next } : r))
      );
      showToast(
        next ? 'You are now marked Available for deliveries.' : 'You are now marked Busy.',
        'info'
      );
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Failed to update availability.',
        'error'
      );
    } finally {
      setTogglingMine(false);
    }
  };

  const filteredRiders = useMemo(
    () =>
      filterDeliveryRiders(riders, {
        zone: zoneFilter,
        vehicleType: vehicleFilter,
        availableOnly,
        searchQuery,
      }),
    [riders, zoneFilter, vehicleFilter, availableOnly, searchQuery]
  );

  const bookingWhatsAppHref = bookingRider
    ? buildDeliveryWhatsAppBookingUrl({
        riderPhone: bookingRider.phone,
        riderName: bookingRider.fullName,
        pickupZone,
        dropoffZone,
        itemDescription: itemDesc,
        preferredTime,
      })
    : '#';

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 pb-24 md:pb-12 space-y-6">
      <SeoHead
        title="Campus Delivery & Pickup | Epe Market Plug"
        description="Find trusted Epe campus dispatch riders, bikes, keke, and student runners for fast pickup and drop-off around LASUED, LASU, YabaTech, and Epe town."
      />

      <BackButton fallbackPath="/marketplace" fallbackLabel="Back to Marketplace" />

      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-primary-600 dark:text-blue-400">
            <Truck className="w-4 h-4" />
            <span>Epe Campus Logistics</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            Campus Delivery &amp; Pickup
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
            Schedule fast pickup from any Epe shop or hostel to your gate. Pick a rider below and send your route straight on WhatsApp.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {myRider && (
            <Button
              type="button"
              variant={myRider.isAvailable ? 'outline' : 'primary'}
              size="md"
              disabled={togglingMine}
              onClick={() => void handleQuickToggleMyAvailability()}
              className="whitespace-nowrap shrink-0 min-h-[42px]"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{myRider.isAvailable ? 'Set Busy' : 'Go Available'}</span>
            </Button>
          )}
          <Button
            type="button"
            variant="primary"
            size="md"
            onClick={openRegisterModal}
            className="whitespace-nowrap shrink-0 min-h-[42px]"
          >
            <Plus className="w-4 h-4" />
            <span>{myRider ? 'Edit Rider Profile' : 'Register as Rider'}</span>
          </Button>
        </div>
      </div>

      {myRider && !myRider.isApproved && (
        <div className="rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800/70 p-3.5 text-xs sm:text-sm text-amber-900 dark:text-amber-200">
          Your dispatch rider profile is pending Admin approval before appearing in the public directory.
        </div>
      )}

      {/* Filter Bar */}
      <Card hoverable={false} className="space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search rider name or area..."
              className="w-full min-w-0 pl-9 pr-3 py-2.5 text-base sm:text-sm bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <select
            aria-label="Filter by Epe Zone"
            value={zoneFilter}
            onChange={(e) => setZoneFilter(e.target.value)}
            className="w-full min-w-0 px-3 py-2.5 text-base sm:text-sm bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="all">All Epe Zones</option>
            {EPE_DELIVERY_ZONES.map((z) => (
              <option key={z} value={z}>
                {z}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by Vehicle Type"
            value={vehicleFilter}
            onChange={(e) =>
              setVehicleFilter(e.target.value as 'all' | DeliveryVehicleType)
            }
            className="w-full min-w-0 px-3 py-2.5 text-base sm:text-sm bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="all">All Vehicles</option>
            {DELIVERY_VEHICLE_OPTIONS.map((v) => (
              <option key={v.value} value={v.value}>
                {v.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            aria-pressed={availableOnly}
            onClick={() => setAvailableOnly((prev) => !prev)}
            className={`px-3.5 py-2.5 rounded-xl text-sm font-semibold border transition-colors whitespace-nowrap shrink-0 flex items-center justify-center gap-2 ${
              availableOnly
                ? 'bg-emerald-600 text-white border-emerald-600'
                : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700'
            }`}
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>Available Now</span>
          </button>
        </div>
      </Card>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 3 }).map((_, idx) => (
            <div
              key={idx}
              className="h-52 rounded-2xl bg-slate-100 dark:bg-slate-800 animate-pulse"
            />
          ))}
        </div>
      ) : error ? (
        <ErrorState
          title="Could not load riders"
          message={error}
          onRetry={() => void loadDirectory()}
        />
      ) : filteredRiders.length === 0 ? (
        <EmptyState
          title="No delivery riders match right now"
          description={
            riders.length === 0
              ? 'Be the first verified dispatch rider or student runner on Epe Market Plug!'
              : 'Try clearing a zone or availability filter to see more riders.'
          }
          actionLabel={
            user ? (myRider ? 'Edit My Rider Profile' : 'Register as Rider') : 'Login to Register'
          }
          onAction={
            user ? openRegisterModal : () => showToast('Please sign in first.', 'info')
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredRiders.map((rider) => (
            <Card key={rider.id} hoverable className="flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <UserAvatar
                      uid={rider.userId}
                      src={rider.userSnapshot?.profilePic}
                      name={rider.fullName}
                      size="md"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <h2 className="text-base font-bold text-slate-900 dark:text-white truncate">
                          {rider.fullName}
                        </h2>
                        {rider.userSnapshot?.isVerified && (
                          <VerifiedBadge size="sm" />
                        )}
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5 mt-0.5">
                        <Bike className="w-3.5 h-3.5 shrink-0" />
                        <span>{getDeliveryVehicleLabel(rider.vehicleType)}</span>
                        {typeof rider.baseFeeFrom === 'number' && rider.baseFeeFrom > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-semibold text-slate-700 dark:text-slate-200 tabular-nums">
                              From {formatNaira(rider.baseFeeFrom)}
                            </span>
                          </>
                        )}
                      </p>
                    </div>
                  </div>

                  <span
                    className={`px-2 py-0.5 rounded-md text-[11px] font-semibold shrink-0 ${
                      rider.isAvailable
                        ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {rider.isAvailable ? 'Available' : 'Busy'}
                  </span>
                </div>

                {rider.notes && (
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 line-clamp-2">
                    {rider.notes}
                  </p>
                )}

                <div className="flex flex-wrap gap-1.5">
                  {(rider.zones || []).slice(0, 4).map((zone) => (
                    <span
                      key={zone}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
                    >
                      <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                      <span>{zone}</span>
                    </span>
                  ))}
                  {(rider.zones || []).length > 4 && (
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 self-center">
                      +{rider.zones.length - 4} more
                    </span>
                  )}
                </div>
              </div>

              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2">
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  fullWidth
                  onClick={() => setBookingRider(rider)}
                  className="min-h-[42px] bg-emerald-600 hover:bg-emerald-700 focus-visible:ring-emerald-500"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>Schedule Pickup</span>
                </Button>
                <Link
                  to={`/seller/${rider.userId}`}
                  className="px-3 py-2 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 min-h-[42px] inline-flex items-center"
                >
                  Profile
                </Link>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Schedule Pickup & Delivery Modal */}
      {bookingRider && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="schedule-delivery-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm"
          onClick={() => setBookingRider(null)}
        >
          <div
            className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xl p-5 sm:p-6 space-y-4 max-h-[90dvh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2
                  id="schedule-delivery-title"
                  className="text-lg font-bold text-slate-900 dark:text-white"
                >
                  Schedule Pickup with {bookingRider.fullName}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {getDeliveryVehicleLabel(bookingRider.vehicleType)} · Send details straight on WhatsApp
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBookingRider(null)}
                aria-label="Close modal"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Pickup Area / Shop
                </label>
                <select
                  value={pickupZone}
                  onChange={(e) => setPickupZone(e.target.value)}
                  className="w-full min-w-0 px-3 py-2.5 text-base sm:text-sm bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                >
                  {EPE_DELIVERY_ZONES.map((z) => (
                    <option key={z} value={z}>
                      {z}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Drop-off Hostel / Gate
                </label>
                <select
                  value={dropoffZone}
                  onChange={(e) => setDropoffZone(e.target.value)}
                  className="w-full min-w-0 px-3 py-2.5 text-base sm:text-sm bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                >
                  {EPE_DELIVERY_ZONES.map((z) => (
                    <option key={z} value={z}>
                      {z}
                    </option>
                  ))}
                </select>
              </div>

              <Input
                label="Item / Package Description"
                value={itemDesc}
                onChange={(e) => setItemDesc(e.target.value)}
                placeholder="e.g. HP Laptop bag or food pack from Main Market"
              />

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5" />
                  <span>Preferred Time</span>
                </label>
                <input
                  type="text"
                  value={preferredTime}
                  onChange={(e) => setPreferredTime(e.target.value)}
                  placeholder="e.g. Today (ASAP) or 4:00 PM"
                  className="w-full min-w-0 px-3 py-2.5 text-base sm:text-sm bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setBookingRider(null)}
              >
                Cancel
              </Button>
              <a
                href={bookingWhatsAppHref}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setBookingRider(null)}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold bg-emerald-600 hover:bg-emerald-700 text-white transition-colors min-h-[42px]"
              >
                <MessageCircle className="w-4 h-4" />
                <span>Send WhatsApp Booking</span>
              </a>
            </div>
          </div>
        </div>
      )}

      {/* Register / Edit Delivery Rider Modal */}
      {registerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="rider-register-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm overflow-y-auto"
          onClick={() => !savingRider && setRegisterOpen(false)}
        >
          <div
            className="w-full max-w-lg bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xl p-5 sm:p-6 space-y-4 my-4 max-h-[90dvh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2
                  id="rider-register-title"
                  className="text-lg font-bold text-slate-900 dark:text-white"
                >
                  {myRider ? 'Update Rider Profile' : 'Register as Epe Delivery Rider'}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {shouldAutoApproveListing(profile)
                    ? 'Verified user: your rider profile goes live immediately.'
                    : 'Unverified submissions go to Admin review first.'}
                </p>
              </div>
              <button
                type="button"
                disabled={savingRider}
                onClick={() => setRegisterOpen(false)}
                aria-label="Close modal"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSaveRider(e)} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Input
                  label="Rider / Business Name"
                  required
                  value={riderName}
                  onChange={(e) => setRiderName(e.target.value)}
                />
                <Input
                  label="WhatsApp Number"
                  type="tel"
                  required
                  value={riderPhone}
                  onChange={(e) => setRiderPhone(e.target.value)}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                    Vehicle / Mode
                  </label>
                  <select
                    value={riderVehicle}
                    onChange={(e) =>
                      setRiderVehicle(e.target.value as DeliveryVehicleType)
                    }
                    className="w-full min-w-0 px-3 py-2.5 text-base sm:text-sm bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                  >
                    {DELIVERY_VEHICLE_OPTIONS.map((v) => (
                      <option key={v.value} value={v.value}>
                        {v.label}
                      </option>
                    ))}
                  </select>
                </div>

                <Input
                  label="Starting Fee (₦, optional)"
                  type="number"
                  min={0}
                  value={riderBaseFee}
                  onChange={(e) => setRiderBaseFee(e.target.value)}
                  placeholder="e.g. 500"
                />
              </div>

              <div className="space-y-2">
                <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                  Epe Delivery Zones Covered <span className="text-red-500">*</span>
                </p>
                <div className="grid grid-cols-2 gap-2 max-h-44 overflow-y-auto pr-1">
                  {EPE_DELIVERY_ZONES.map((zone) => {
                    const checked = riderZones.includes(zone);
                    return (
                      <button
                        key={zone}
                        type="button"
                        onClick={() => toggleZoneSelection(zone)}
                        aria-pressed={checked}
                        className={`flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium border text-left transition-colors ${
                          checked
                            ? 'bg-primary-50 dark:bg-blue-950/60 border-primary-300 dark:border-blue-600 text-primary-700 dark:text-blue-300'
                            : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        <span
                          className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 ${
                            checked
                              ? 'bg-primary-600 border-primary-600 text-white'
                              : 'border-slate-300 dark:border-slate-600'
                          }`}
                        >
                          {checked && <Check className="w-3 h-3" />}
                        </span>
                        <span className="truncate">{zone}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <Input
                label="Notes / Schedule (Optional)"
                value={riderNotes}
                onChange={(e) => setRiderNotes(e.target.value)}
                placeholder="e.g. Available 8am–7pm daily around LASUED & Main Market"
              />

              <label className="inline-flex items-center gap-2.5 text-sm font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={riderAvailable}
                  onChange={(e) => setRiderAvailable(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                />
                <span>Currently Available for Pickups</span>
              </label>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={savingRider}
                  onClick={() => setRegisterOpen(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" variant="primary" disabled={savingRider}>
                  {savingRider ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Saving...</span>
                    </>
                  ) : (
                    <span>{myRider ? 'Save Rider Profile' : 'Submit Rider Profile'}</span>
                  )}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
