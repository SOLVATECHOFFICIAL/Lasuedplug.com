import { FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  BadgeCheck,
  Clock,
  Loader2,
  Lock,
  MapPin,
  Store as StoreIcon,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import {
  ALL_MARKETPLACE_CATEGORIES,
  getStoreSubcategoriesForCategory,
} from '../../lib/categories';
import { shouldAutoApproveListing } from '../../lib/authHelpers';
import {
  formatOpeningHoursRange,
  StoreCreateValidationErrors,
  validateStoreCreateInput,
} from '../../lib/listingValidation';
import { buildEditedStoreUpdatePayload } from '../../lib/sellerHelpers';
import { getStoreById, updateStore } from '../../lib/storeService';
import { Store } from '../../types';
import { Card } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { Button } from '../../components/ui/Button';
import { BackButton } from '../../components/ui/BackButton';
import { ImageUploadGrid } from '../../components/forms/ImageUploadGrid';
import { LocationPinField } from '../../components/forms/LocationPinField';
import { Loading } from '../../components/feedback/Loading';
import { ErrorState } from '../../components/feedback/ErrorState';

const STORE_CATEGORY_OPTIONS = [
  { value: 'General Campus Store', label: 'General Campus Store' },
  ...ALL_MARKETPLACE_CATEGORIES.map((cat) => ({
    value: cat.name,
    label: cat.name,
  })),
];

export function EditStore() {
  const { id } = useParams<{ id: string }>();
  const { user, profile } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [store, setStore] = useState<Store | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('General Campus Store');
  const [subcategory, setSubcategory] = useState('');
  const [openingTimeStart, setOpeningTimeStart] = useState('08:00');
  const [openingTimeEnd, setOpeningTimeEnd] = useState('18:00');
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [locationName, setLocationName] = useState('');
  const [latitude, setLatitude] = useState<number | undefined>(undefined);
  const [longitude, setLongitude] = useState<number | undefined>(undefined);
  const [images, setImages] = useState<string[]>([]);

  const [fieldErrors, setFieldErrors] = useState<StoreCreateValidationErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const populatedRef = useRef(false);
  const submittingRef = useRef(false);

  const isAutoApproved = shouldAutoApproveListing(profile);

  const loadStore = useCallback(async () => {
    if (!id) {
      setLoadError('Store ID is missing.');
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadError(null);
    try {
      const data = await getStoreById(id, { force: true });
      setStore(data);
      if (data && !populatedRef.current) {
        populatedRef.current = true;
        setName(data.name || '');
        setDescription(data.description || '');
        const resolvedCat = data.category || 'General Campus Store';
        setCategory(resolvedCat);
        const subs = getStoreSubcategoriesForCategory(resolvedCat);
        setSubcategory(data.subcategory || subs[0] || '');
        setOpeningTimeStart(data.openingTimeStart || '08:00');
        setOpeningTimeEnd(data.openingTimeEnd || '18:00');
        setWhatsappNumber(data.whatsappNumber || profile?.phone || '');
        setLocationName(data.locationName || '');
        setLatitude(data.latitude);
        setLongitude(data.longitude);
        const initialImgs =
          Array.isArray(data.images) && data.images.length > 0
            ? data.images
            : data.logoUrl
              ? [data.logoUrl]
              : [];
        setImages(initialImgs);
      }
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to load store.');
    } finally {
      setLoading(false);
    }
  }, [id, profile?.phone]);

  useEffect(() => {
    void loadStore();
  }, [loadStore]);

  const subcategoryOptions = getStoreSubcategoriesForCategory(category);

  const clearFieldError = (key: keyof StoreCreateValidationErrors) => {
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const formattedHoursPreview = formatOpeningHoursRange(
    openingTimeStart,
    openingTimeEnd
  );

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submittingRef.current || !store?.id || !user?.uid) return;
    setSubmitError(null);

    const errors = validateStoreCreateInput({
      name,
      description,
      category,
      subcategory,
      openingTimeStart,
      openingTimeEnd,
      imagesCount: images.length,
      whatsappNumber,
      locationName,
      latitude,
      longitude,
    });

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      const firstError = Object.values(errors)[0];
      if (firstError) showToast(firstError, 'error');
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);

    try {
      const totalImagesLength = images.reduce((sum, img) => sum + img.length, 0);
      if (totalImagesLength > 850_000) {
        throw new Error(
          'Selected photos exceed Firestore document limits. Please use fewer or smaller photos.'
        );
      }

      const payload = buildEditedStoreUpdatePayload({
        name,
        description,
        category,
        subcategory,
        images,
        openingHours: formattedHoursPreview,
        openingTimeStart,
        openingTimeEnd,
        whatsappNumber,
        locationName,
        latitude: latitude as number,
        longitude: longitude as number,
        isApproved: isAutoApproved,
      });

      await updateStore(store.id, payload);
      showToast(
        isAutoApproved
          ? 'Campus Store updated and live immediately!'
          : 'Campus Store updated! Submitted for Admin re-approval.',
        'success'
      );
      navigate('/dashboard/seller');
    } catch (err) {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : 'Failed to update store. Please try again.';
      setSubmitError(msg);
      showToast(msg, 'error');
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8">
        <Loading variant="skeleton" message="Loading store details..." />
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8">
        <ErrorState message={loadError} onRetry={() => void loadStore()} />
      </div>
    );
  }

  if (!store || (user?.uid && store.ownerId !== user.uid && !profile?.roles?.admin)) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8">
        <ErrorState
          title="Cannot Edit Store"
          message="This store was not found or belongs to another account."
          onRetry={() => navigate('/dashboard/seller')}
        />
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 sm:py-10 pb-24 md:pb-12 space-y-6">
      <div className="space-y-2">
        <BackButton
          fallbackPath="/dashboard/seller"
          fallbackLabel="Back to Seller Dashboard"
        />
        <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white tracking-tight">
          Edit Campus Store
        </h1>
      </div>

      {isAutoApproved ? (
        <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/70 text-xs sm:text-sm text-emerald-900 dark:text-emerald-200">
          <BadgeCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
          <span>
            Verified Owner: Storefront updates publish live immediately.
          </span>
        </div>
      ) : (
        <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800/70 text-xs sm:text-sm text-amber-900 dark:text-amber-200">
          <Lock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <span>
            Saving changes sends your store back to Admin review before returning live.
          </span>
        </div>
      )}

      {submitError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 p-4 rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900 text-sm text-red-700 dark:text-red-300"
        >
          <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
          <span>{submitError}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="space-y-6">
        <Card hoverable={false} className="space-y-5">
          <div className="flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
            <StoreIcon className="w-4 h-4 text-primary-600 dark:text-blue-400" />
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Store Details
            </h2>
          </div>

          <Input
            label="Store Name"
            name="storeName"
            type="text"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              clearFieldError('name');
            }}
            error={fieldErrors.name}
            required
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Select
              label="Store Category"
              name="category"
              options={STORE_CATEGORY_OPTIONS}
              value={category}
              onChange={(e) => {
                setCategory(e.target.value);
                setSubcategory('');
                clearFieldError('category');
                clearFieldError('subcategory');
              }}
              error={fieldErrors.category}
              required
            />

            <Select
              label="Store Subcategory"
              name="subcategory"
              placeholder="Select subcategory"
              options={subcategoryOptions}
              value={subcategory}
              onChange={(e) => {
                setSubcategory(e.target.value);
                clearFieldError('subcategory');
              }}
              error={fieldErrors.subcategory}
              required
            />
          </div>

          <div className="space-y-2">
            <label className="flex items-center gap-1.5 text-sm font-medium text-slate-700 dark:text-slate-300">
              <Clock className="w-4 h-4 text-slate-500 dark:text-slate-400" />
              <span>
                Opening Hours <span className="text-red-500">*</span>
              </span>
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                aria-label="Opening Time"
                type="time"
                required
                value={openingTimeStart}
                onChange={(e) => {
                  setOpeningTimeStart(e.target.value);
                  clearFieldError('openingHours');
                }}
                className="block w-full min-w-0 px-3.5 py-2.5 text-base sm:text-sm text-slate-900 dark:text-white bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <input
                aria-label="Closing Time"
                type="time"
                required
                value={openingTimeEnd}
                onChange={(e) => {
                  setOpeningTimeEnd(e.target.value);
                  clearFieldError('openingHours');
                }}
                className="block w-full min-w-0 px-3.5 py-2.5 text-base sm:text-sm text-slate-900 dark:text-white bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            {formattedHoursPreview && (
              <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
                Displayed as: <span className="text-slate-900 dark:text-white">{formattedHoursPreview}</span>
              </p>
            )}
          </div>

          <div className="w-full space-y-1.5">
            <label
              htmlFor="edit-store-description"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              Description <span className="text-red-500">*</span>
            </label>
            <textarea
              id="edit-store-description"
              rows={4}
              value={description}
              onChange={(e) => {
                setDescription(e.target.value);
                clearFieldError('description');
              }}
              className="block w-full min-w-0 px-3.5 py-2.5 text-base sm:text-sm text-slate-900 dark:text-white bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              required
            />
          </div>

          <ImageUploadGrid
            images={images}
            onChange={(next) => {
              setImages(next);
              clearFieldError('images');
            }}
            label="Storefront / Brand Photos"
            error={fieldErrors.images}
            inputId="edit-store-images"
          />
        </Card>

        <Card hoverable={false} className="space-y-5">
          <div className="flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
            <MapPin className="w-4 h-4 text-primary-600 dark:text-blue-400" />
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Contact &amp; Physical Location
            </h2>
          </div>

          <Input
            label="WhatsApp Number"
            type="tel"
            value={whatsappNumber}
            onChange={(e) => {
              setWhatsappNumber(e.target.value);
              clearFieldError('whatsappNumber');
            }}
            error={fieldErrors.whatsappNumber}
            required
          />

          <Input
            label="Physical Store Address"
            type="text"
            value={locationName}
            onChange={(e) => {
              setLocationName(e.target.value);
              clearFieldError('locationName');
            }}
            error={fieldErrors.locationName}
            required
          />

          <LocationPinField
            latitude={latitude}
            longitude={longitude}
            onPin={({ latitude: lat, longitude: lng }) => {
              setLatitude(lat);
              setLongitude(lng);
              clearFieldError('gps');
            }}
            onClear={() => {
              setLatitude(undefined);
              setLongitude(undefined);
            }}
            error={fieldErrors.gps}
          />
        </Card>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-3">
          <Link to="/dashboard/seller">
            <Button type="button" variant="outline" size="lg" fullWidth>
              Cancel
            </Button>
          </Link>
          <Button
            type="submit"
            variant="primary"
            size="lg"
            disabled={submitting}
            className="sm:min-w-[200px]"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Saving Store...</span>
              </>
            ) : (
              <span>Save Store Changes</span>
            )}
          </Button>
        </div>
      </form>
    </div>
  );
}
