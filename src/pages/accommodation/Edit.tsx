import { FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  BadgeCheck,
  Building2,
  Check,
  Loader2,
  Lock,
} from 'lucide-react';
import {
  ACCOMMODATION_TYPE_OPTIONS,
  COMMON_AMENITIES,
} from '../../lib/accommodationHelpers';
import {
  getOwnerAccommodationById,
  updateAccommodation,
} from '../../lib/accommodationService';
import {
  MAX_LISTING_IMAGES,
  validateAccommodationCreateInput,
} from '../../lib/listingValidation';
import { formatNigerianWhatsAppDigits } from '../../lib/marketplaceHelpers';
import { shouldAutoApproveListing } from '../../lib/authHelpers';
import { buildEditedAccommodationUpdatePayload } from '../../lib/sellerHelpers';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { Accommodation, AccommodationType } from '../../types';
import { Card } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';
import { Button } from '../../components/ui/Button';
import { BackButton } from '../../components/ui/BackButton';
import { ImageUploadGrid } from '../../components/forms/ImageUploadGrid';
import { LocationPinField } from '../../components/forms/LocationPinField';
import { Loading } from '../../components/feedback/Loading';
import { ErrorState } from '../../components/feedback/ErrorState';

const MAX_DOCUMENT_IMAGE_BYTES = 850_000;

export function AccommodationEdit() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user, profile } = useAuth();
  const { showToast } = useToast();

  const [record, setRecord] = useState<Accommodation | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [type, setType] = useState<AccommodationType>('self_contain');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [rentPrice, setRentPrice] = useState('');
  const [generalLocation, setGeneralLocation] = useState('');
  const [exactAddress, setExactAddress] = useState('');
  const [latitude, setLatitude] = useState<number | undefined>(undefined);
  const [longitude, setLongitude] = useState<number | undefined>(undefined);
  const [selectedAmenities, setSelectedAmenities] = useState<string[]>([]);
  const [customAmenities, setCustomAmenities] = useState('');
  const [images, setImages] = useState<string[]>([]);
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const populatedRef = useRef(false);
  const submittingRef = useRef(false);

  const isAutoApproved = shouldAutoApproveListing(profile);

  const loadItem = useCallback(async () => {
    if (!id) {
      setLoadError('Accommodation ID is missing.');
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadError(null);
    try {
      const data = await getOwnerAccommodationById(id);
      setRecord(data);
      if (data && !populatedRef.current) {
        populatedRef.current = true;
        setType((data.type as AccommodationType) || 'self_contain');
        setTitle(data.title || '');
        setDescription(data.description || '');
        setRentPrice(
          typeof data.rentPrice === 'number' ? String(data.rentPrice) : ''
        );
        setGeneralLocation(data.generalLocation || '');
        setExactAddress(data.exactAddress || '');
        setLatitude(data.latitude);
        setLongitude(data.longitude);
        const existingAmenities = Array.isArray(data.amenities)
          ? data.amenities
          : [];
        const commonSet = new Set<string>(COMMON_AMENITIES);
        setSelectedAmenities(existingAmenities.filter((a) => commonSet.has(a)));
        setCustomAmenities(
          existingAmenities.filter((a) => !commonSet.has(a)).join(', ')
        );
        setImages(Array.isArray(data.images) ? data.images : []);
        setWhatsappNumber(data.whatsappNumber || profile?.phone || '');
      }
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'Unable to load accommodation.'
      );
    } finally {
      setLoading(false);
    }
  }, [id, profile?.phone]);

  useEffect(() => {
    void loadItem();
  }, [loadItem]);

  const toggleAmenity = (amenity: string) => {
    setSelectedAmenities((prev) =>
      prev.includes(amenity)
        ? prev.filter((item) => item !== amenity)
        : [...prev, amenity]
    );
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submittingRef.current || !record?.id || !user?.uid) return;
    setFormError(null);

    const extraAmenities = customAmenities
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const mergedAmenities = Array.from(
      new Set([...selectedAmenities, ...extraAmenities])
    );
    const formattedPhone = formatNigerianWhatsAppDigits(whatsappNumber);

    const validationError = validateAccommodationCreateInput({
      type,
      title,
      description,
      rentPrice,
      amenitiesCount: mergedAmenities.length,
      generalLocation,
      exactAddress,
      imagesCount: images.length,
      whatsappDigits: formattedPhone,
      latitude,
      longitude,
    });

    if (validationError) {
      setFormError(validationError);
      showToast(validationError, 'error');
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);

    try {
      const payload = buildEditedAccommodationUpdatePayload({
        type,
        title,
        description,
        rentPrice: Math.round(Number(rentPrice)),
        generalLocation,
        exactAddress,
        latitude: latitude as number,
        longitude: longitude as number,
        amenities: mergedAmenities,
        images,
        whatsappNumber: formattedPhone,
        isApproved: isAutoApproved,
      });

      await updateAccommodation(record.id, payload);

      showToast(
        isAutoApproved
          ? 'Accommodation updated and live immediately!'
          : 'Accommodation updated! Submitted for Admin re-approval.',
        'success'
      );
      navigate('/dashboard/seller');
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Failed to update accommodation. Please try again.';
      setFormError(msg);
      showToast(msg, 'error');
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8">
        <Loading variant="skeleton" message="Loading accommodation details..." />
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8">
        <ErrorState message={loadError} onRetry={() => void loadItem()} />
      </div>
    );
  }

  if (!record || (user?.uid && record.ownerId !== user.uid && !profile?.roles?.admin)) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8">
        <ErrorState
          title="Cannot Edit Accommodation"
          message="This accommodation could not be found or belongs to another account."
          onRetry={() => navigate('/dashboard/seller')}
        />
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 pb-24 md:pb-12 space-y-6">
      <BackButton
        fallbackPath="/dashboard/seller"
        fallbackLabel="Back to Seller Dashboard"
      />

      <div className="space-y-1">
        <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-primary-600 dark:text-blue-400">
          <Building2 className="w-4 h-4" />
          <span>Edit Accommodation</span>
        </div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
          Update Room / Hostel Listing
        </h1>
      </div>

      {isAutoApproved ? (
        <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/70 text-xs sm:text-sm text-emerald-900 dark:text-emerald-200">
          <BadgeCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
          <span>
            Verified Host: Your edits publish live immediately without waiting for Admin review.
          </span>
        </div>
      ) : (
        <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800/70 text-xs sm:text-sm text-amber-900 dark:text-amber-200">
          <Lock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <span>
            Saving changes will send this accommodation to Admin review before returning live.
          </span>
        </div>
      )}

      <Card hoverable={false}>
        <form onSubmit={(e) => void handleSubmit(e)} noValidate className="space-y-6">
          {formError && (
            <div
              role="alert"
              className="p-3.5 rounded-lg bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900 text-sm font-medium text-red-700 dark:text-red-300"
            >
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label
                htmlFor="edit-accommodation-type"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300"
              >
                Accommodation Type <span className="text-red-500">*</span>
              </label>
              <select
                id="edit-accommodation-type"
                value={type}
                onChange={(e) => setType(e.target.value as AccommodationType)}
                className="block w-full min-w-0 px-3.5 py-2.5 text-base sm:text-sm text-slate-900 dark:text-white bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              >
                {ACCOMMODATION_TYPE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <Input
              label="Annual Rent Price (₦ / year)"
              type="number"
              min={1000}
              step={500}
              required
              value={rentPrice}
              onChange={(e) => setRentPrice(e.target.value)}
            />
          </div>

          <Input
            label="Listing Title"
            required
            maxLength={100}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            helperText="Minimum 5 characters."
          />

          <div className="space-y-1.5">
            <label
              htmlFor="edit-accommodation-description"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              Description <span className="text-red-500">*</span>
            </label>
            <textarea
              id="edit-accommodation-description"
              required
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="block w-full min-w-0 px-3.5 py-2.5 text-base sm:text-sm text-slate-900 dark:text-white bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="General Location (Public)"
              required
              value={generalLocation}
              onChange={(e) => setGeneralLocation(e.target.value)}
            />
            <Input
              label="Exact Address (Private)"
              required
              value={exactAddress}
              onChange={(e) => setExactAddress(e.target.value)}
            />
          </div>

          <LocationPinField
            latitude={latitude}
            longitude={longitude}
            onPin={({ latitude: lat, longitude: lng }) => {
              setLatitude(lat);
              setLongitude(lng);
              setFormError(null);
            }}
            onClear={() => {
              setLatitude(undefined);
              setLongitude(undefined);
            }}
            label="Property GPS Location"
          />

          <div className="space-y-3">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
              Amenities <span className="text-red-500">*</span>
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {COMMON_AMENITIES.map((amenity) => {
                const checked = selectedAmenities.includes(amenity);
                return (
                  <button
                    key={amenity}
                    type="button"
                    onClick={() => toggleAmenity(amenity)}
                    aria-pressed={checked}
                    className={`flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium border text-left transition-colors ${
                      checked
                        ? 'bg-primary-50 dark:bg-blue-950/60 border-primary-300 dark:border-blue-600 text-primary-700 dark:text-blue-300'
                        : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700'
                    }`}
                  >
                    <span
                      className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 ${
                        checked
                          ? 'bg-primary-600 border-primary-600 text-white'
                          : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900'
                      }`}
                    >
                      {checked && <Check className="w-3 h-3" />}
                    </span>
                    <span className="truncate">{amenity}</span>
                  </button>
                );
              })}
            </div>

            <Input
              label="Other Amenities (Optional)"
              value={customAmenities}
              onChange={(e) => setCustomAmenities(e.target.value)}
              placeholder="Comma-separated"
            />
          </div>

          <ImageUploadGrid
            images={images}
            onChange={(next) => {
              setImages(next);
              setFormError(null);
            }}
            label="Room & Compound Photos"
            aspectClass="aspect-[4/3]"
            maxImages={MAX_LISTING_IMAGES}
            maxDocumentBytes={MAX_DOCUMENT_IMAGE_BYTES}
            inputId="edit-accommodation-images"
          />

          <Input
            label="WhatsApp Number"
            type="tel"
            required
            value={whatsappNumber}
            onChange={(e) => setWhatsappNumber(e.target.value)}
          />

          <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-3">
            <Link to="/dashboard/seller" className="sm:w-auto">
              <Button type="button" variant="outline" fullWidth>
                Cancel
              </Button>
            </Link>
            <Button type="submit" variant="primary" disabled={submitting}>
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Saving Changes...</span>
                </>
              ) : (
                <span>Save Accommodation Changes</span>
              )}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
