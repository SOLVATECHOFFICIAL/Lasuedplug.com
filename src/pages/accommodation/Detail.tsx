import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Building2,
  CheckCircle2,
  ExternalLink,
  GraduationCap,
  Lock,
  MapPin,
  MessageCircle,
  Pencil,
  Share2,
  ShieldCheck,
} from 'lucide-react';
import { getSchoolDisplayLabel } from '../../lib/academicData';
import { getPublicAccommodationById } from '../../lib/accommodationService';
import { verifyAccommodationOnServer } from '../../lib/backgroundSync';
import {
  buildAccommodationWhatsAppUrl,
  getAccommodationPublicLocation,
  getAccommodationRent,
  getAccommodationTypeLabel,
} from '../../lib/accommodationHelpers';
import {
  CACHE_HYDRATED_EVENT,
  getFastCache,
  getFastCacheEnvelope,
} from '../../lib/fastCache';
import { warmImages } from '../../lib/imageCache';
import { saveRecentlyViewed } from '../../lib/recentlyViewed';
import { shareListing } from '../../lib/shareUtils';
import {
  getEntityContentSignature,
  primeAccommodationIntoCache,
  shouldSkipDetailNetworkFetch,
} from '../../lib/syncCache';
import { useBackgroundSync } from '../../lib/useBackgroundSync';
import { useSafeGoBack } from '../../lib/useSafeGoBack';
import { useAuth } from '../../contexts/AuthContext';
import { formatNaira } from '../../lib/utils';
import { Accommodation } from '../../types';
import { Card } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { UserAvatar } from '../../components/ui/UserAvatar';
import { VerifiedBadge } from '../../components/ui/VerifiedBadge';
import { Loading } from '../../components/feedback/Loading';
import { ErrorState } from '../../components/feedback/ErrorState';
import { BookmarkButton } from '../../components/marketplace/BookmarkButton';
import { ProductImage } from '../../components/marketplace/ProductImage';
import { SeoHead } from '../../components/seo/SeoHead';

export function AccommodationDetail() {
  const { id } = useParams<{ id: string }>();
  const { user, profile } = useAuth();
  const { canGoBack, handleGoBack } = useSafeGoBack('/accommodation');

  const initialCached = id
    ? getFastCache<Omit<Accommodation, 'exactAddress'>>(`accommodation:${id}`)
    : null;
  const [item, setItem] = useState<Omit<Accommodation, 'exactAddress'> | null>(
    initialCached
  );
  const [selectedImageIndex, setSelectedImageIndex] = useState(0);
  const [loading, setLoading] = useState(() => Boolean(id) && !initialCached);
  const [error, setError] = useState<string | null>(null);

  const itemRef = useRef(item);
  itemRef.current = item;

  useLayoutEffect(() => {
    setSelectedImageIndex(0);
    setError(null);
    if (!id) {
      setItem(null);
      setLoading(false);
      return;
    }
    const cached = getFastCache<Omit<Accommodation, 'exactAddress'>>(
      `accommodation:${id}`
    );
    if (cached) {
      setItem(cached);
      setLoading(false);
      warmImages(cached.images, 4);
    } else if (itemRef.current?.id !== id) {
      setItem(null);
      setLoading(true);
    }
  }, [id]);

  useEffect(() => {
    if (!id) return;
    const handleHydrated = () => {
      const hydrated = getFastCacheEnvelope<Omit<Accommodation, 'exactAddress'>>(
        `accommodation:${id}`,
        0
      );
      if (hydrated?.data) {
        setItem((prev) =>
          hydrated.isFull !== false || !prev ? hydrated.data : prev
        );
        setLoading(false);
        warmImages(hydrated.data.images, 4);
      }
    };
    window.addEventListener(CACHE_HYDRATED_EVENT, handleHydrated);
    return () => {
      window.removeEventListener(CACHE_HYDRATED_EVENT, handleHydrated);
    };
  }, [id]);

  const loadDetail = useCallback(async () => {
    if (!id) {
      setItem(null);
      setLoading(false);
      return;
    }

    const { skip, cached } = shouldSkipDetailNetworkFetch<
      Omit<Accommodation, 'exactAddress'>
    >(`accommodation:${id}`);

    if (cached) {
      setItem(cached);
      setLoading(false);
      warmImages(cached.images, 4);
    } else if (itemRef.current?.id === id) {
      setLoading(false);
    } else {
      setItem(null);
      setLoading(true);
    }
    setError(null);

    if (skip) {
      return;
    }

    try {
      const record = await getPublicAccommodationById(id, { force: true });
      setItem(record);
      if (record) {
        primeAccommodationIntoCache(record, { isFull: true, idbOnly: false });
        warmImages(record.images, 4);
      }
    } catch (err) {
      if (!cached) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Unable to load accommodation details. Please try again.';
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  const viewerUidRef = useRef(user?.uid);
  viewerUidRef.current = user?.uid;
  const isAdminRef = useRef(Boolean(profile?.roles?.admin));
  isAdminRef.current = Boolean(profile?.roles?.admin);

  useBackgroundSync({
    enabled: Boolean(id),
    onTick: useCallback(async () => {
      if (!id) return;
      const result = await verifyAccommodationOnServer(id, {
        viewerUid: viewerUidRef.current,
        isAdmin: isAdminRef.current,
      });
      if (result.status === 'deleted') {
        if (itemRef.current !== null) {
          setItem(null);
        }
        setLoading(false);
        setError(null);
        return;
      }
      if (result.status === 'ok') {
        const currentSig = itemRef.current
          ? getEntityContentSignature(itemRef.current)
          : '';
        const nextSig = getEntityContentSignature(result.data);
        if (currentSig !== nextSig) {
          setItem(result.data);
          warmImages(result.data.images, 4);
        }
        setLoading(false);
      }
    }, [id]),
  });

  useEffect(() => {
    if (!item?.id) return;
    const publicLoc = getAccommodationPublicLocation(item);
    const rent = getAccommodationRent(item);
    saveRecentlyViewed({
      id: item.id,
      _type: 'accommodation',
      title: item.title,
      subtitle: publicLoc,
      priceLabel: `${formatNaira(rent)} / year`,
      imageUrl: item.images?.[0],
      href: `/accommodation/${item.id}`,
      isVerified: Boolean(item.ownerSnapshot?.isVerified),
    });
  }, [item]);

  const images = useMemo(() => item?.images || [], [item]);
  const activeImage = images[selectedImageIndex] || images[0];

  if (loading) {
    return (
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-5">
        <button
          type="button"
          onClick={handleGoBack}
          className="inline-flex items-center gap-1.5 py-2 pr-3 -ml-1 rounded-lg text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800 active:scale-95 transition-all"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{canGoBack ? 'Go Back' : 'Back to Accommodation'}</span>
        </button>
        <Loading variant="skeleton" message="Loading accommodation details..." />
      </div>
    );
  }

  if (error) {
    return (
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-5">
        <button
          type="button"
          onClick={handleGoBack}
          className="inline-flex items-center gap-1.5 py-2 pr-3 -ml-1 rounded-lg text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800 active:scale-95 transition-all"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{canGoBack ? 'Go Back' : 'Back to Accommodation'}</span>
        </button>
        <ErrorState message={error} onRetry={() => void loadDetail()} />
      </div>
    );
  }

  if (!item) {
    return (
      <div className="max-w-md mx-auto px-4 sm:px-6 py-12">
        <SeoHead
          title="Accommodation Not Found"
          ogTitle="Accommodation Not Found — Epe Market Plug"
          description="This lodge listing may have been rented out or removed from Epe Market Plug."
        />
        <Card
          hoverable={false}
          className="border-dashed text-center py-10 space-y-4"
        >
          <div className="w-12 h-12 mx-auto rounded-xl bg-primary-50 dark:bg-blue-950/60 text-primary-600 dark:text-blue-400 flex items-center justify-center">
            <Building2 className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">
              Accommodation not found
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              This lodge listing may have been rented out or removed.
            </p>
          </div>
          <div>
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={handleGoBack}
            >
              {canGoBack ? 'Go Back' : 'Back to Accommodation'}
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  const typeLabel = getAccommodationTypeLabel(item.type);
  const publicLocation = getAccommodationPublicLocation(item);
  const rentPrice = getAccommodationRent(item);
  const ownerName = item.ownerSnapshot?.fullName || 'Property Host';
  const ownerVerified = Boolean(item.ownerSnapshot?.isVerified);
  const ownerSchoolLabel = getSchoolDisplayLabel(item.ownerSnapshot?.campus);
  const amenities = Array.isArray(item.amenities) ? item.amenities : [];
  const whatsappHref = buildAccommodationWhatsAppUrl(
    item.whatsappNumber || '',
    item.title
  );

  const shareUrl =
    typeof window !== 'undefined'
      ? item.id
        ? `${window.location.origin}/accommodation/${item.id}`
        : window.location.href
      : `/accommodation/${item.id || ''}`;

  const handleShareClick = () => {
    void shareListing(
      item.title,
      `${formatNaira(rentPrice)}/year`,
      'Accommodation',
      shareUrl
    );
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-10 pb-36 md:pb-12 space-y-6">
      <SeoHead
        title={item.title}
        ogTitle={item.title}
        description={
          item.description?.trim() ||
          `${typeLabel} · ${publicLocation} (${formatNaira(rentPrice)} / year) on Epe Market Plug.`
        }
      />
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={handleGoBack}
          className="inline-flex items-center gap-1.5 py-2 pr-3 -ml-1 rounded-lg text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800 active:scale-95 transition-all"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{canGoBack ? 'Go Back' : 'Back to Accommodation'}</span>
        </button>

        <div className="flex items-center gap-2">
          <BookmarkButton
            id={item.id}
            type="accommodation"
            title={item.title}
            subtitle={publicLocation}
            priceLabel={`${formatNaira(rentPrice)} / year`}
            imageUrl={item.images?.[0]}
            href={`/accommodation/${item.id || ''}`}
            isVerified={ownerVerified}
            className="w-9 h-9"
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleShareClick}
          >
            <Share2 className="w-4 h-4" />
            <span>Share</span>
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Image Carousel / Gallery */}
        <div className="lg:col-span-7 space-y-3">
          <div className="aspect-[4/3] w-full rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 overflow-hidden shadow-sm">
            <ProductImage
              src={activeImage}
              alt={item.title}
              priority
              className="w-full h-full object-cover"
              iconClassName="w-12 h-12 text-slate-400 dark:text-slate-500"
            />
          </div>

          {images.length > 1 && (
            <div className="flex items-center gap-2.5 overflow-x-auto pb-1">
              {images.map((imgUrl, idx) => (
                <button
                  key={`${imgUrl.slice(0, 24)}-${idx}`}
                  type="button"
                  onClick={() => setSelectedImageIndex(idx)}
                  aria-label={`View photo ${idx + 1}`}
                  className={`w-20 h-16 rounded-lg overflow-hidden border-2 shrink-0 transition-all ${
                    idx === selectedImageIndex
                      ? 'border-blue-600 ring-2 ring-blue-100 dark:ring-blue-900'
                      : 'border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600'
                  }`}
                >
                  <ProductImage
                    src={imgUrl}
                    alt={`${item.title} photo ${idx + 1}`}
                    className="w-full h-full object-cover"
                    iconClassName="w-5 h-5 text-slate-400 dark:text-slate-500"
                  />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Right: Accommodation Details & Privacy-Safe Contact */}
        <div className="lg:col-span-5 space-y-6">
          <Card hoverable={false} className="space-y-5">
            <div className="space-y-2.5">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700">
                <Building2 className="w-3.5 h-3.5" />
                <span>{typeLabel}</span>
              </span>

              <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white tracking-tight leading-snug">
                {item.title}
              </h1>

              <p className="text-2xl font-extrabold text-primary-600 dark:text-blue-400 tabular-nums">
                {formatNaira(rentPrice)}
                <span className="text-sm font-medium text-slate-500 dark:text-slate-400">
                  {' '}
                  / year
                </span>
              </p>

              {/* Public General Location (NEVER renders exactAddress) */}
              <div className="pt-1 space-y-1.5">
                <p className="text-sm font-medium text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                  <MapPin className="w-4 h-4 text-primary-500 dark:text-blue-400 shrink-0" />
                  <span>{publicLocation}</span>
                </p>
                {typeof item.latitude === 'number' &&
                  typeof item.longitude === 'number' && (
                    <a
                      href={`https://www.google.com/maps?q=${item.latitude},${item.longitude}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 hover:underline"
                    >
                      <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                      <span>View on Map</span>
                    </a>
                  )}
                <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0" />
                  <span>
                    Exact address is shared directly upon inspection request for safety.
                  </span>
                </p>
              </div>
            </div>

            {amenities.length > 0 && (
              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Amenities Included
                </h2>
                <div className="flex flex-wrap gap-2">
                  {amenities.map((amenity) => (
                    <span
                      key={amenity}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <span>{amenity}</span>
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Description
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                {item.description}
              </p>
            </div>

            {/* Owner Card */}
            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Property Host / Marketer
              </h2>
              <Link
                to={`/seller/${item.ownerId}`}
                className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 hover:border-blue-300 dark:hover:border-blue-600 hover:bg-slate-100/70 dark:hover:bg-slate-800 transition-colors group"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <UserAvatar
                    uid={item.ownerId}
                    src={item.ownerSnapshot?.profilePic}
                    name={ownerName}
                    size="md"
                    className="w-11 h-11"
                  />
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white group-hover:text-blue-600 dark:group-hover:text-blue-400 flex items-center gap-1.5 min-w-0 transition-colors">
                      <span className="truncate">{ownerName}</span>
                      {ownerVerified && (
                        <VerifiedBadge
                          size="sm"
                          accountType={item.ownerSnapshot?.accountType}
                        />
                      )}
                    </p>
                    {ownerSchoolLabel && (
                      <p className="text-xs text-slate-600 dark:text-slate-300 flex items-center gap-1 truncate">
                        <GraduationCap className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span className="truncate">{ownerSchoolLabel}</span>
                      </p>
                    )}
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      View host profile &amp; reviews →
                    </p>
                  </div>
                </div>
                {ownerVerified && (
                  <Badge variant="verified" className="shrink-0">
                    <ShieldCheck className="w-3.5 h-3.5 mr-1" />
                    Verified
                  </Badge>
                )}
              </Link>
            </div>

            {/* Safer Inspection Reminder */}
            <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5 pt-1">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>
                Visit the lodge in person during daylight with a friend and confirm host details before paying.
              </span>
            </p>

            {/* Desktop WhatsApp & Share Actions */}
            <div className="hidden md:flex items-center gap-2.5 pt-1">
              {user?.uid && user.uid === item.ownerId && item.id && (
                <Link
                  to={`/accommodation/edit/${item.id}`}
                  className="min-h-[52px] inline-flex items-center justify-center gap-2 px-4 py-3.5 rounded-xl bg-primary-600 hover:bg-primary-700 text-white text-sm font-semibold shadow-sm transition-colors whitespace-nowrap shrink-0"
                >
                  <Pencil className="w-4 h-4" />
                  <span>Edit Listing</span>
                </Link>
              )}
              <a
                href={whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 min-w-0 min-h-[52px] inline-flex items-center justify-center gap-2 px-4 py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold shadow-sm transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:ring-offset-2 whitespace-nowrap"
              >
                <MessageCircle className="w-5 h-5 shrink-0" />
                <span>Message Property Host</span>
              </a>
              <Button
                type="button"
                variant="outline"
                onClick={handleShareClick}
                className="min-h-[52px] px-4 py-3.5 rounded-xl text-sm shrink-0 whitespace-nowrap"
              >
                <Share2 className="w-4 h-4" />
                <span>Share</span>
              </Button>
            </div>
          </Card>
        </div>
      </div>

      {/* Mobile Fixed WhatsApp & Share CTA */}
      <div className="md:hidden fixed bottom-[calc(55px+env(safe-area-inset-bottom))] left-0 right-0 max-w-full overflow-hidden z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm border-t border-slate-200 dark:border-slate-800 px-3.5 py-2.5 shadow-sm flex items-center gap-2.5">
        {user?.uid && user.uid === item.ownerId && item.id && (
          <Link
            to={`/accommodation/edit/${item.id}`}
            aria-label="Edit accommodation listing"
            className="min-h-[48px] px-3.5 py-3 inline-flex items-center justify-center gap-1.5 rounded-xl bg-primary-600 hover:bg-primary-700 text-white text-xs font-semibold shadow-sm shrink-0"
          >
            <Pencil className="w-4 h-4" />
            <span>Edit</span>
          </Link>
        )}
        <a
          href={whatsappHref}
          target="_blank"
          rel="noopener noreferrer"
          className="flex-1 min-w-0 min-h-[48px] inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold shadow-sm transition-all duration-200 active:scale-95"
        >
          <MessageCircle className="w-5 h-5 shrink-0" />
          <span className="truncate">Message Property Host</span>
        </a>
        <Button
          type="button"
          variant="outline"
          onClick={handleShareClick}
          className="min-h-[48px] px-4 py-3 rounded-xl shrink-0"
        >
          <Share2 className="w-4 h-4" />
          <span>Share</span>
        </Button>
      </div>
    </div>
  );
}
