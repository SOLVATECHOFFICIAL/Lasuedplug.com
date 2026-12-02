import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Flame,
  Infinity as InfinityIcon,
  Loader2,
  MessageCircle,
  Settings,
  ShieldAlert,
  Wrench,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { DEFAULT_PLATFORM_SETTINGS } from '../../lib/platformSettingsHelpers';
import {
  subscribeToPlatformSettings,
  updateHomeInfiniteLoop,
  updateMaintenanceMode,
  updatePromoSettings,
} from '../../lib/platformSettingsService';
import { AdminLayout } from '../../components/admin/AdminLayout';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';

export function AdminSettings() {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [maintenanceMode, setMaintenanceMode] = useState(false);
  const [homeInfiniteLoop, setHomeInfiniteLoop] = useState(false);
  const [promoWhatsappNumber, setPromoWhatsappNumber] = useState(
    DEFAULT_PLATFORM_SETTINGS.promoWhatsappNumber || ''
  );
  const [promoRate3Days, setPromoRate3Days] = useState(
    String(DEFAULT_PLATFORM_SETTINGS.promoRate3Days ?? 1000)
  );
  const [promoRate7Days, setPromoRate7Days] = useState(
    String(DEFAULT_PLATFORM_SETTINGS.promoRate7Days ?? 2000)
  );
  const [promoRate14Days, setPromoRate14Days] = useState(
    String(DEFAULT_PLATFORM_SETTINGS.promoRate14Days ?? 3500)
  );
  const promoDirtyRef = useRef(false);
  const [savingPromo, setSavingPromo] = useState(false);
  const [loading, setLoading] = useState(true);
  const [savingMaintenance, setSavingMaintenance] = useState(false);
  const [savingLoop, setSavingLoop] = useState(false);

  useEffect(() => {
    const unsubscribe = subscribeToPlatformSettings(
      (settings) => {
        setMaintenanceMode(settings.maintenanceMode);
        setHomeInfiniteLoop(Boolean(settings.homeInfiniteLoop));
        if (!promoDirtyRef.current) {
          setPromoWhatsappNumber(settings.promoWhatsappNumber || '');
          setPromoRate3Days(String(settings.promoRate3Days ?? 1000));
          setPromoRate7Days(String(settings.promoRate7Days ?? 2000));
          setPromoRate14Days(String(settings.promoRate14Days ?? 3500));
        }
        setLoading(false);
      },
      (err) => {
        setLoading(false);
        showToast(
          err.message || 'Unable to load platform settings.',
          'error'
        );
      }
    );

    return () => unsubscribe();
  }, [showToast]);

  const handleToggleMaintenance = async () => {
    if (savingMaintenance || loading) return;
    const nextValue = !maintenanceMode;
    setSavingMaintenance(true);
    try {
      try {
        await updateMaintenanceMode(nextValue, user?.email);
      } catch (firstErr) {
        const code =
          firstErr && typeof firstErr === 'object' && 'code' in firstErr
            ? String((firstErr as { code?: unknown }).code || '')
            : '';
        if (code === 'permission-denied' && user) {
          await user.reload().catch(() => {});
          await user.getIdToken(true);
          await updateMaintenanceMode(nextValue, user.email);
        } else {
          throw firstErr;
        }
      }
      setMaintenanceMode(nextValue);
      showToast(
        nextValue
          ? 'Maintenance Mode enabled. Public visitors see the maintenance screen.'
          : 'Maintenance Mode disabled. Platform is live for all users.',
        nextValue ? 'info' : 'success'
      );
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : 'Failed to update Maintenance Mode.',
        'error'
      );
    } finally {
      setSavingMaintenance(false);
    }
  };

  const handleToggleHomeInfiniteLoop = async () => {
    if (savingLoop || loading) return;
    const nextValue = !homeInfiniteLoop;
    setSavingLoop(true);
    try {
      try {
        await updateHomeInfiniteLoop(nextValue, user?.email);
      } catch (firstErr) {
        const code =
          firstErr && typeof firstErr === 'object' && 'code' in firstErr
            ? String((firstErr as { code?: unknown }).code || '')
            : '';
        if (code === 'permission-denied' && user) {
          await user.reload().catch(() => {});
          await user.getIdToken(true);
          await updateHomeInfiniteLoop(nextValue, user.email);
        } else {
          throw firstErr;
        }
      }
      setHomeInfiniteLoop(nextValue);
      showToast(
        nextValue
          ? 'Home feed infinite repeat enabled. Home will repeat listings once all unshown items finish.'
          : 'Home feed infinite repeat disabled. Home will only load unshown listings.',
        nextValue ? 'info' : 'success'
      );
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : 'Failed to update Home feed repeat mode.',
        'error'
      );
    } finally {
      setSavingLoop(false);
    }
  };

  const handleSavePromoSettings = async () => {
    if (savingPromo || loading) return;
    const rate3 = Number(promoRate3Days);
    const rate7 = Number(promoRate7Days);
    const rate14 = Number(promoRate14Days);
    if (
      !Number.isFinite(rate3) ||
      rate3 < 0 ||
      !Number.isFinite(rate7) ||
      rate7 < 0 ||
      !Number.isFinite(rate14) ||
      rate14 < 0
    ) {
      showToast('Please enter valid Naira amounts for promo durations.', 'error');
      return;
    }

    setSavingPromo(true);
    const payload = {
      promoWhatsappNumber: promoWhatsappNumber.trim(),
      promoRate3Days: Math.round(rate3),
      promoRate7Days: Math.round(rate7),
      promoRate14Days: Math.round(rate14),
    };
    try {
      try {
        await updatePromoSettings(payload, user?.email);
      } catch (firstErr) {
        const code =
          firstErr && typeof firstErr === 'object' && 'code' in firstErr
            ? String((firstErr as { code?: unknown }).code || '')
            : '';
        if (code === 'permission-denied' && user) {
          await user.reload().catch(() => {});
          await user.getIdToken(true);
          await updatePromoSettings(payload, user.email);
        } else {
          throw firstErr;
        }
      }
      promoDirtyRef.current = false;
      showToast('Featured promo WhatsApp and rates updated.', 'success');
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : 'Failed to save promotion settings.',
        'error'
      );
    } finally {
      setSavingPromo(false);
    }
  };

  return (
    <AdminLayout
      title="Platform Settings"
      subtitle="Control global platform availability, maintenance mode, and Home feed behavior across Epe Market Plug."
    >
      <div className="space-y-6">
        <Card hoverable={false} className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div
                className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
                  homeInfiniteLoop
                    ? 'bg-primary-100 dark:bg-blue-950/60 text-primary-700 dark:text-blue-400'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                }`}
              >
                <InfinityIcon className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                    Home Feed Repeat Loop (Infinity)
                  </h2>
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs font-semibold ${
                      homeInfiniteLoop
                        ? 'bg-primary-100 dark:bg-blue-950/60 text-primary-800 dark:text-blue-300'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {homeInfiniteLoop ? 'Repeat Loop On' : 'Unshown Only'}
                  </span>
                </div>
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed max-w-xl">
                  Control whether the Home page endless feed repeats already-shown listings after
                  reaching the end of the catalog. When OFF, scrolling only loads unshown newer or
                  older listings and stops cleanly at the end. When ON, all unshown listings load
                  first, then previously shown items repeat endlessly.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 self-start sm:self-center shrink-0">
              <button
                type="button"
                role="switch"
                aria-checked={homeInfiniteLoop}
                aria-label="Toggle Home Feed Repeat Loop"
                disabled={loading || savingLoop}
                onClick={() => void handleToggleHomeInfiniteLoop()}
                className={`relative inline-flex h-8 w-14 min-h-[44px] items-center rounded-full px-1 transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-offset-2 disabled:opacity-50 ${
                  homeInfiniteLoop
                    ? 'bg-primary-600'
                    : 'bg-slate-300 dark:bg-slate-700'
                }`}
              >
                <span
                  className={`inline-block h-6 w-6 transform rounded-full bg-white shadow transition-transform duration-200 ${
                    homeInfiniteLoop ? 'translate-x-6' : 'translate-x-0'
                  }`}
                />
              </button>
              <span className="text-sm font-semibold text-slate-800 dark:text-slate-200 min-w-[68px]">
                {loading
                  ? 'Loading...'
                  : savingLoop
                  ? 'Saving...'
                  : homeInfiniteLoop
                  ? 'On'
                  : 'Off'}
              </span>
            </div>
          </div>

          <div
            className={`rounded-xl border p-4 flex items-start gap-3 text-sm ${
              homeInfiniteLoop
                ? 'bg-blue-50 dark:bg-blue-950/30 border-blue-200 dark:border-blue-800/70 text-blue-950 dark:text-blue-200'
                : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
            }`}
          >
            {homeInfiniteLoop ? (
              <InfinityIcon className="w-5 h-5 text-primary-600 dark:text-blue-400 shrink-0 mt-0.5" />
            ) : (
              <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
            )}
            <p className="leading-relaxed">
              {homeInfiniteLoop
                ? 'Infinite loop is ON. Visitors see all unshown listings first, then previously viewed items repeat continuously as they scroll.'
                : 'Infinite loop is OFF. Home only loads unshown listings and never repeats items that have already been displayed.'}
            </p>
          </div>
        </Card>

        <Card hoverable={false} className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div
                className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
                  maintenanceMode
                    ? 'bg-amber-100 dark:bg-amber-950/50 text-amber-700 dark:text-amber-400'
                    : 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400'
                }`}
              >
                {maintenanceMode ? (
                  <Wrench className="w-5 h-5" aria-hidden="true" />
                ) : (
                  <Settings className="w-5 h-5" aria-hidden="true" />
                )}
              </div>
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                    Maintenance Mode
                  </h2>
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs font-semibold ${
                      maintenanceMode
                        ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                        : 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300'
                    }`}
                  >
                    {maintenanceMode ? 'Active' : 'Site Live'}
                  </span>
                </div>
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed max-w-xl">
                  When enabled, public visitors and regular student and marketer accounts see a
                  full-screen &ldquo;We&apos;ll be right back&rdquo; maintenance notice.
                  Your verified Admin session keeps full access so you can finish
                  updates and turn Maintenance Mode back off.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 self-start sm:self-center shrink-0">
              <button
                type="button"
                role="switch"
                aria-checked={maintenanceMode}
                aria-label="Toggle Maintenance Mode"
                disabled={loading || savingMaintenance}
                onClick={() => void handleToggleMaintenance()}
                className={`relative inline-flex h-8 w-14 min-h-[44px] items-center rounded-full px-1 transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-offset-2 disabled:opacity-50 ${
                  maintenanceMode ? 'bg-amber-600' : 'bg-slate-300 dark:bg-slate-700'
                }`}
              >
                <span
                  className={`inline-block h-6 w-6 transform rounded-full bg-white shadow transition-transform duration-200 ${
                    maintenanceMode ? 'translate-x-6' : 'translate-x-0'
                  }`}
                />
              </button>
              <span className="text-sm font-semibold text-slate-800 dark:text-slate-200 min-w-[68px]">
                {loading
                  ? 'Loading...'
                  : savingMaintenance
                  ? 'Saving...'
                  : maintenanceMode
                  ? 'On'
                  : 'Off'}
              </span>
            </div>
          </div>

          <div
            className={`rounded-xl border p-4 flex items-start gap-3 text-sm ${
              maintenanceMode
                ? 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800/70 text-amber-900 dark:text-amber-200'
                : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
            }`}
          >
            {maintenanceMode ? (
              <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            ) : (
              <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
            )}
            <p className="leading-relaxed">
              {maintenanceMode
                ? 'Maintenance Mode is currently ON. Non-admin users cannot browse listings or submit forms until you switch this back off.'
                : 'Epe Market Plug is currently open to all students, marketers, and visitors.'}
            </p>
          </div>
        </Card>

        <Card hoverable={false} className="space-y-5">
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              <Flame className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                Featured Promotions &amp; Enquiry Rates
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed max-w-2xl">
                Verified sellers pay via WhatsApp enquiry to pin products, services, stores, or accommodations in the top Featured Campus Deals strip on Home. Set your receiving WhatsApp number and package prices below.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Input
              id="promo-whatsapp"
              label="Admin Promo WhatsApp"
              type="tel"
              placeholder="2348012345678"
              value={promoWhatsappNumber}
              onChange={(e) => {
                promoDirtyRef.current = true;
                setPromoWhatsappNumber(e.target.value);
              }}
              helperText="Receives verified seller promo enquiries"
            />
            <Input
              id="promo-rate-3"
              label="3-Day Price (₦)"
              type="number"
              min="0"
              value={promoRate3Days}
              onChange={(e) => {
                promoDirtyRef.current = true;
                setPromoRate3Days(e.target.value);
              }}
            />
            <Input
              id="promo-rate-7"
              label="7-Day Price (₦)"
              type="number"
              min="0"
              value={promoRate7Days}
              onChange={(e) => {
                promoDirtyRef.current = true;
                setPromoRate7Days(e.target.value);
              }}
            />
            <Input
              id="promo-rate-14"
              label="14-Day Price (₦)"
              type="number"
              min="0"
              value={promoRate14Days}
              onChange={(e) => {
                promoDirtyRef.current = true;
                setPromoRate14Days(e.target.value);
              }}
            />
          </div>

          <div className="flex items-center justify-between gap-3 flex-wrap pt-1">
            <span className="text-xs text-slate-500 dark:text-slate-400 inline-flex items-center gap-1.5">
              <MessageCircle className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>Changes reflect immediately in Seller Dashboard promotion enquiries.</span>
            </span>
            <Button
              type="button"
              variant="primary"
              size="sm"
              disabled={loading || savingPromo}
              onClick={() => void handleSavePromoSettings()}
            >
              {savingPromo ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Saving...</span>
                </>
              ) : (
                <span>Save Promo Settings</span>
              )}
            </Button>
          </div>
        </Card>

        <Card hoverable={false} className="bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 space-y-2">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
            <ShieldAlert className="w-4 h-4 text-primary-600 dark:text-primary-400" aria-hidden="true" />
            <span>Firestore Security Enforcement</span>
          </div>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            Settings are stored at <code className="font-mono text-xs bg-white dark:bg-slate-900 px-1.5 py-0.5 rounded border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200">platform_settings/global</code> and write-locked exclusively to the verified Admin account.
          </p>
        </Card>
      </div>
    </AdminLayout>
  );
}
