import { FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { BadgeCheck, Loader2, Lock, Users } from 'lucide-react';
import {
  getOwnerRoommateById,
  updateRoommateRequest,
} from '../../lib/accommodationService';
import { shouldAutoApproveListing } from '../../lib/authHelpers';
import {
  MAX_LISTING_IMAGES,
  validateRoommateCreateInput,
} from '../../lib/listingValidation';
import { formatNigerianWhatsAppDigits } from '../../lib/marketplaceHelpers';
import { buildEditedRoommateUpdatePayload } from '../../lib/sellerHelpers';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { RoommateRequest, RoommateRequestType } from '../../types';
import { Card } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';
import { Button } from '../../components/ui/Button';
import { BackButton } from '../../components/ui/BackButton';
import { ImageUploadGrid } from '../../components/forms/ImageUploadGrid';
import { LocationPinField } from '../../components/forms/LocationPinField';
import { Loading } from '../../components/feedback/Loading';
import { ErrorState } from '../../components/feedback/ErrorState';

export function RoommateEdit() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user, profile } = useAuth();
  const { showToast } = useToast();

  const [record, setRecord] = useState<RoommateRequest | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [reqType, setReqType] = useState<RoommateRequestType>('need_roommate');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [budget, setBudget] = useState('');
  const [generalLocation, setGeneralLocation] = useState('');
  const [latitude, setLatitude] = useState<number | undefined>(undefined);
  const [longitude, setLongitude] = useState<number | undefined>(undefined);
  const [preferences, setPreferences] = useState('');
  const [images, setImages] = useState<string[]>([]);
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const populatedRef = useRef(false);
  const submittingRef = useRef(false);

  const isAutoApproved = shouldAutoApproveListing(profile);

  const loadItem = useCallback(async () => {
    if (!id) {
      setLoadError('Roommate request ID is missing.');
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadError(null);
    try {
      const data = await getOwnerRoommateById(id);
      setRecord(data);
      if (data && !populatedRef.current) {
        populatedRef.current = true;
        setReqType(data.type || 'need_roommate');
        setTitle(data.title || '');
        setDescription(data.description || '');
        setBudget(typeof data.budget === 'number' ? String(data.budget) : '');
        setGeneralLocation(data.generalLocation || '');
        setLatitude(data.latitude);
        setLongitude(data.longitude);
        setPreferences(data.preferences || '');
        setImages(Array.isArray(data.images) ? data.images : []);
        setWhatsappNumber(data.whatsappNumber || profile?.phone || '');
      }
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'Unable to load roommate request.'
      );
    } finally {
      setLoading(false);
    }
  }, [id, profile?.phone]);

  useEffect(() => {
    void loadItem();
  }, [loadItem]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submittingRef.current || !record?.id || !user?.uid) return;
    setFormError(null);

    const formattedPhone = formatNigerianWhatsAppDigits(whatsappNumber);
    const validationError = validateRoommateCreateInput({
      type: reqType,
      title,
      description,
      budget,
      generalLocation,
      preferences,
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
      const payload = buildEditedRoommateUpdatePayload({
        type: reqType,
        title,
        description,
        budget: Math.round(Number(budget)),
        generalLocation,
        latitude: latitude as number,
        longitude: longitude as number,
        preferences,
        images,
        whatsappNumber: formattedPhone,
        isApproved: isAutoApproved,
      });

      await updateRoommateRequest(record.id, payload);
      showToast(
        isAutoApproved
          ? 'Roommate post updated and live immediately!'
          : 'Roommate post updated! Submitted for Admin re-approval.',
        'success'
      );
      navigate('/dashboard/seller');
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Failed to update roommate post.';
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
        <Loading variant="skeleton" message="Loading roommate request..." />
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

  if (!record || (user?.uid && record.userId !== user.uid && !profile?.roles?.admin)) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8">
        <ErrorState
          title="Cannot Edit Roommate Request"
          message="This roommate post was not found or belongs to another account."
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
          <Users className="w-4 h-4" />
          <span>Edit Roommate Post</span>
        </div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
          Update Roommate Request
        </h1>
      </div>

      {isAutoApproved ? (
        <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/70 text-xs sm:text-sm text-emerald-900 dark:text-emerald-200">
          <BadgeCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
          <span>
            Verified Account: Your edits publish live immediately.
          </span>
        </div>
      ) : (
        <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800/70 text-xs sm:text-sm text-amber-900 dark:text-amber-200">
          <Lock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <span>
            Saving changes sends this post back to Admin review before going live.
          </span>
        </div>
      )}

      <Card hoverable={false}>
        <form onSubmit={(e) => void handleSubmit(e)} noValidate className="space-y-5">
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
                htmlFor="edit-roommate-type"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300"
              >
                Request Type <span className="text-red-500">*</span>
              </label>
              <select
                id="edit-roommate-type"
                value={reqType}
                onChange={(e) => setReqType(e.target.value as RoommateRequestType)}
                className="block w-full px-3.5 py-2.5 text-sm text-slate-900 dark:text-white bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="need_roommate">Need a Roommate</option>
                <option value="room_available">Room Available to Share</option>
              </select>
            </div>

            <Input
              label="Annual Budget Share (₦ / yr)"
              type="number"
              min={1000}
              required
              value={budget}
              onChange={(e) => setBudget(e.target.value)}
            />
          </div>

          <Input
            label="Headline"
            required
            maxLength={120}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />

          <div className="space-y-1.5">
            <label
              htmlFor="edit-roommate-desc"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              Description <span className="text-red-500">*</span>
            </label>
            <textarea
              id="edit-roommate-desc"
              required
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="block w-full px-3.5 py-2.5 text-sm text-slate-900 dark:text-white bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="General Location"
              required
              value={generalLocation}
              onChange={(e) => setGeneralLocation(e.target.value)}
            />
            <Input
              label="Roommate Preferences"
              required
              value={preferences}
              onChange={(e) => setPreferences(e.target.value)}
              placeholder="e.g. Neat, female, 200L+"
            />
          </div>

          <LocationPinField
            latitude={latitude}
            longitude={longitude}
            onPin={({ latitude: lat, longitude: lng }) => {
              setLatitude(lat);
              setLongitude(lng);
            }}
            onClear={() => {
              setLatitude(undefined);
              setLongitude(undefined);
            }}
            label="Property / Hostel Area GPS"
          />

          <ImageUploadGrid
            images={images}
            onChange={(next) => {
              setImages(next);
              setFormError(null);
            }}
            label="Room / Environment Photos"
            aspectClass="aspect-[4/3]"
            maxImages={MAX_LISTING_IMAGES}
            inputId="edit-roommate-images"
          />

          <Input
            label="WhatsApp Number"
            type="tel"
            required
            value={whatsappNumber}
            onChange={(e) => setWhatsappNumber(e.target.value)}
          />

          <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-3">
            <Link to="/dashboard/seller">
              <Button type="button" variant="outline" fullWidth>
                Cancel
              </Button>
            </Link>
            <Button type="submit" variant="primary" disabled={submitting}>
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Saving...</span>
                </>
              ) : (
                <span>Save Changes</span>
              )}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
