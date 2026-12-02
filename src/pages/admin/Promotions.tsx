import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Check,
  Clock,
  ExternalLink,
  Flame,
  Loader2,
  RefreshCw,
  Settings,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { getTimestampMillis } from '../../lib/homeHelpers';
import {
  FeaturedDealItem,
  getRemainingFeaturedDays,
} from '../../lib/promoHelpers';
import {
  approvePromoRequest,
  fetchActiveFeaturedDeals,
  getAllPromoRequests,
  rejectPromoRequest,
  unfeaturePromotedTarget,
} from '../../lib/promoService';
import { PromoRequest } from '../../types';
import { AdminLayout } from '../../components/admin/AdminLayout';
import { ProductImage } from '../../components/marketplace/ProductImage';
import { Button } from '../../components/ui/Button';
import { ErrorState } from '../../components/feedback/ErrorState';

function getPromoTargetUrl(req: PromoRequest): string {
  if (req.targetType === 'store') return `/store/${req.targetId}`;
  if (req.targetType === 'accommodation') return `/accommodation/${req.targetId}`;
  return `/marketplace/${req.targetId}`;
}

function formatPromoTimestamp(value: unknown): string {
  const ms = getTimestampMillis(value);
  if (!ms) return '';
  return new Date(ms).toLocaleDateString('en-NG', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function AdminPromotions() {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [requests, setRequests] = useState<PromoRequest[]>([]);
  const [activeDeals, setActiveDeals] = useState<FeaturedDealItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [allRequests, deals] = await Promise.all([
        getAllPromoRequests(),
        fetchActiveFeaturedDeals({ force: true }),
      ]);
      setRequests(allRequests);
      setActiveDeals(deals);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load promotions and featured spotlights.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const pendingRequests = requests.filter((r) => r.status === 'pending');
  const reviewedRequests = requests.filter((r) => r.status !== 'pending');

  const handleApprove = async (req: PromoRequest) => {
    if (!req.id || busyId) return;
    setBusyId(req.id);
    try {
      await approvePromoRequest(req, user?.email);
      showToast(
        `Approved! "${req.targetTitle}" is now pinned in Featured Campus Deals for ${req.packageDays} days.`,
        'success'
      );
      await loadData();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Failed to approve promotion.',
        'error'
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleReject = async (req: PromoRequest) => {
    if (!req.id || busyId) return;
    setBusyId(req.id);
    try {
      await rejectPromoRequest(req.id, user?.email);
      setRequests((prev) =>
        prev.map((r) => (r.id === req.id ? { ...r, status: 'rejected' } : r))
      );
      showToast('Promotion enquiry declined.', 'info');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Failed to reject promotion.',
        'error'
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleUnfeature = async (deal: FeaturedDealItem) => {
    const key = `unfeature:${deal.kind}:${deal.id}`;
    if (busyId) return;
    setBusyId(key);
    try {
      const targetType =
        deal.kind === 'store'
          ? 'store'
          : deal.kind === 'accommodation'
            ? 'accommodation'
            : deal.product.adType === 'service'
              ? 'service'
              : 'item';
      await unfeaturePromotedTarget({
        targetId: deal.id,
        targetType,
      });
      setActiveDeals((prev) =>
        prev.filter((d) => !(d.id === deal.id && d.kind === deal.kind))
      );
      showToast(`Removed "${deal.title}" from Featured Campus Deals.`, 'info');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Unable to unfeature listing.',
        'error'
      );
    } finally {
      setBusyId(null);
    }
  };

  return (
    <AdminLayout
      title="Featured Promotions"
      subtitle="Approve verified sellers who paid via WhatsApp enquiry and manage top Featured Campus Deals."
      actionSlot={
        <div className="flex items-center gap-2 flex-wrap">
          <Link
            to="/admin/settings"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
          >
            <Settings className="w-3.5 h-3.5" />
            <span>Promo Pricing &amp; WhatsApp</span>
          </Link>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void loadData()}
            disabled={loading}
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </Button>
        </div>
      }
    >
      {loading ? (
        <div className="space-y-4">
          {Array.from({ length: 3 }).map((_, idx) => (
            <div
              key={idx}
              className="h-28 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse"
            />
          ))}
        </div>
      ) : error ? (
        <ErrorState message={error} onRetry={() => void loadData()} />
      ) : (
        <div className="space-y-8">
          {/* Pending Promo Enquiries */}
          <section className="space-y-3" aria-label="Pending promotion enquiries">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                  Pending Promo Enquiries ({pendingRequests.length})
                </h2>
              </div>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Approve after confirming WhatsApp transfer
              </span>
            </div>

            {pendingRequests.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center space-y-1">
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  No pending promotion requests
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  When verified sellers request a Featured Spotlight and message you on WhatsApp, their requests appear here.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {pendingRequests.map((req) => {
                  const busy = busyId === req.id;
                  return (
                    <article
                      key={req.id}
                      className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4"
                    >
                      <div className="flex items-start gap-3.5 min-w-0 flex-1">
                        <div className="w-16 h-16 rounded-xl overflow-hidden bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shrink-0">
                          <ProductImage
                            src={req.targetImage}
                            alt={req.targetTitle}
                            className="w-full h-full object-cover"
                            iconClassName="w-6 h-6 text-slate-400"
                          />
                        </div>
                        <div className="min-w-0 space-y-1 flex-1">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="px-2 py-0.5 rounded-md font-semibold bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                              {req.packageDays} Days
                            </span>
                            <span className="font-bold text-slate-900 dark:text-white tabular-nums">
                              ₦{Math.round(req.priceNaira || 0).toLocaleString('en-NG')}
                            </span>
                            <span className="text-slate-400">·</span>
                            <span className="capitalize text-slate-600 dark:text-slate-300 font-medium">
                              {req.targetType}
                            </span>
                            {req.createdAt && formatPromoTimestamp(req.createdAt) && (
                              <>
                                <span className="text-slate-400">·</span>
                                <span className="text-slate-500 dark:text-slate-400">
                                  {formatPromoTimestamp(req.createdAt)}
                                </span>
                              </>
                            )}
                          </div>

                          <div className="flex items-center gap-2 min-w-0">
                            <h3 className="text-base font-bold text-slate-900 dark:text-white truncate">
                              {req.targetTitle}
                            </h3>
                            <Link
                              to={getPromoTargetUrl(req)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-xs text-primary-600 dark:text-blue-400 hover:underline inline-flex items-center gap-1 shrink-0"
                            >
                              <span>Preview</span>
                              <ExternalLink className="w-3 h-3" />
                            </Link>
                          </div>

                          <p className="text-xs text-slate-600 dark:text-slate-300">
                            Seller: <span className="font-semibold">{req.sellerName}</span>
                            {req.id ? ` · Ref: ${req.id}` : ''}
                          </p>
                          {req.note && (
                            <p className="text-xs text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/70 rounded-lg px-2.5 py-1.5 mt-1">
                              Note: {req.note}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0 flex-wrap">
                        <Button
                          variant="primary"
                          size="sm"
                          disabled={busy || Boolean(busyId)}
                          onClick={() => void handleApprove(req)}
                          className="bg-emerald-600 hover:bg-emerald-700 whitespace-nowrap"
                        >
                          {busy ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <Check className="w-4 h-4" />
                          )}
                          <span>Approve &amp; Pin at Top</span>
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={busy || Boolean(busyId)}
                          onClick={() => void handleReject(req)}
                          className="text-red-600 dark:text-red-400 border-red-200 dark:border-red-900/60 hover:bg-red-50 dark:hover:bg-red-950/40 whitespace-nowrap"
                        >
                          <X className="w-4 h-4" />
                          <span>Decline</span>
                        </Button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          {/* Currently Featured at Top */}
          <section className="space-y-3" aria-label="Currently featured listings">
            <div className="flex items-center gap-2">
              <Flame className="w-4 h-4 text-brand-orange" />
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                Currently Featured at Top ({activeDeals.length})
              </h2>
            </div>

            {activeDeals.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                No active featured items right now. Approved promo requests appear here and in the Featured Campus Deals row on Home.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {activeDeals.map((deal) => {
                  const unfeatureKey = `unfeature:${deal.kind}:${deal.id}`;
                  const busy = busyId === unfeatureKey;
                  const daysLeft = getRemainingFeaturedDays(deal.featuredUntil);
                  return (
                    <div
                      key={`${deal.kind}:${deal.id}`}
                      className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-14 h-14 rounded-xl overflow-hidden bg-slate-100 dark:bg-slate-800 shrink-0">
                          <ProductImage
                            src={deal.image}
                            alt={deal.title}
                            className="w-full h-full object-cover"
                            iconClassName="w-5 h-5 text-slate-400"
                          />
                        </div>
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex items-center gap-2 text-xs">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-semibold bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                              <Sparkles className="w-3 h-3" />
                              Featured
                            </span>
                            <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                              {daysLeft > 0 ? `${daysLeft}d left` : 'Active'}
                            </span>
                          </div>
                          <Link
                            to={deal.href}
                            className="block text-sm font-bold text-slate-900 dark:text-white hover:underline truncate"
                          >
                            {deal.title}
                          </Link>
                          <p className="text-xs text-slate-500 dark:text-slate-400 truncate tabular-nums">
                            {deal.subtitle} · {deal.locationLabel}
                          </p>
                        </div>
                      </div>

                      <Button
                        variant="outline"
                        size="sm"
                        disabled={busy || Boolean(busyId)}
                        onClick={() => void handleUnfeature(deal)}
                        className="shrink-0 text-red-600 dark:text-red-400 border-red-200 dark:border-red-900/60 hover:bg-red-50 dark:hover:bg-red-950/40"
                      >
                        {busy ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="w-3.5 h-3.5" />
                        )}
                        <span>Unfeature</span>
                      </Button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Recent History */}
          {reviewedRequests.length > 0 && (
            <section className="space-y-3" aria-label="Reviewed promo requests">
              <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Recent Promo History
              </h2>
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
                {reviewedRequests.slice(0, 12).map((req) => (
                  <div
                    key={req.id}
                    className="px-4 py-3 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 dark:text-white truncate">
                        {req.targetTitle}{' '}
                        <span className="font-normal text-slate-500 dark:text-slate-400">
                          by {req.sellerName}
                        </span>
                      </p>
                      <p className="text-slate-500 dark:text-slate-400 tabular-nums">
                        {req.packageDays} Days · ₦{Math.round(req.priceNaira || 0).toLocaleString('en-NG')}
                      </p>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-md font-semibold capitalize shrink-0 ${
                        req.status === 'approved'
                          ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                          : req.status === 'rejected'
                            ? 'bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {req.status}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </AdminLayout>
  );
}
