import { ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useNavigationType } from 'react-router-dom';
import { AlertTriangle, Wrench } from 'lucide-react';
import { Navbar } from './Navbar';
import { Footer } from './Footer';
import { MobileNav } from './MobileNav';
import { useAuth } from '../../contexts/AuthContext';
import { isAuthorizedAdminSession, isUserAdmin } from '../../lib/adminHelpers';
import {
  buildRouteKey,
  getColdResumeRoute,
  getSavedRouteScroll,
  getScrollActionForNavigation,
  hasSavedFeedStateForRoute,
  isPrimaryFeedPath,
  recordInAppRoute,
  saveLastActiveRoute,
  saveRouteScroll,
} from '../../lib/feedScrollState';
import { shouldShowMaintenanceScreen } from '../../lib/platformSettingsHelpers';
import { subscribeToPlatformSettings } from '../../lib/platformSettingsService';

interface AppShellProps {
  children: ReactNode;
}

export function AppShell({ children }: AppShellProps) {
  const { user, profile, loading, isProfileComplete, isSuspended } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const navigationType = useNavigationType();
  const [maintenanceMode, setMaintenanceMode] = useState(false);

  const prevPathnameRef = useRef<string>(location.pathname);
  const currentLocationRef = useRef({
    key: location.key,
    routeKey: buildRouteKey(location.pathname, location.search),
  });
  const isRestoringScrollRef = useRef(false);
  const hasAttemptedColdResumeRef = useRef(false);

  currentLocationRef.current = {
    key: location.key,
    routeKey: buildRouteKey(location.pathname, location.search),
  };

  useEffect(() => {
    if (
      typeof window !== 'undefined' &&
      'scrollRestoration' in window.history
    ) {
      window.history.scrollRestoration = 'manual';
    }
  }, []);

  useEffect(() => {
    const unsubscribe = subscribeToPlatformSettings((settings) => {
      setMaintenanceMode(settings.maintenanceMode);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    let rafId: number | null = null;

    const flushScroll = () => {
      if (isRestoringScrollRef.current) return;
      const { key, routeKey } = currentLocationRef.current;
      saveRouteScroll(key, routeKey, window.scrollY);
    };

    const handleScroll = () => {
      if (isRestoringScrollRef.current) return;
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        flushScroll();
      });
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        flushScroll();
      }
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', flushScroll);
    window.addEventListener('beforeunload', flushScroll);
    return () => {
      window.removeEventListener('scroll', handleScroll);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', flushScroll);
      window.removeEventListener('beforeunload', flushScroll);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, []);

  useLayoutEffect(() => {
    if (typeof window === 'undefined') return;
    const routeKey = buildRouteKey(location.pathname, location.search);

    const navState = location.state as {
      resetScrollToTop?: boolean;
      freshFeed?: boolean;
      explicitNav?: boolean;
      coldResumed?: boolean;
      navigatingBack?: boolean;
    } | null;

    // Cold-start resume: evaluate BEFORE recordInAppRoute/saveLastActiveRoute so the persisted trail & last route remain intact
    if (!hasAttemptedColdResumeRef.current) {
      hasAttemptedColdResumeRef.current = true;
      const historyIdx =
        window.history.state &&
        typeof (window.history.state as { idx?: unknown }).idx === 'number'
          ? (window.history.state as { idx: number }).idx
          : 0;

      if (
        !navState?.explicitNav &&
        routeKey === '/' &&
        (historyIdx === 0 || location.key === 'default')
      ) {
        const resumeRoute = getColdResumeRoute(routeKey);
        if (resumeRoute) {
          navigate(resumeRoute, { state: { coldResumed: true } });
          return;
        }
      }
    }

    const effectiveNavType = navState?.navigatingBack ? 'POP' : navigationType;
    recordInAppRoute(routeKey, effectiveNavType);
    saveLastActiveRoute(routeKey);

    const pathnameChanged = prevPathnameRef.current !== location.pathname;
    prevPathnameRef.current = location.pathname;

    const shouldRestoreFeedOnReturn =
      isPrimaryFeedPath(location.pathname) &&
      !navState?.freshFeed &&
      hasSavedFeedStateForRoute(location.key, routeKey);

    const shouldTreatAsPopScroll =
      effectiveNavType === 'POP' ||
      (Boolean(navState?.coldResumed) && !navState?.resetScrollToTop);

    const action = getScrollActionForNavigation({
      navigationType: shouldTreatAsPopScroll ? 'POP' : effectiveNavType,
      pathnameChanged,
      shouldRestoreOnReturn: shouldRestoreFeedOnReturn,
      explicitResetToTop: Boolean(navState?.resetScrollToTop),
    });

    if (action === 'none') {
      return;
    }

    if (action === 'reset-top') {
      isRestoringScrollRef.current = false;
      window.scrollTo(0, 0);
      const raf = window.requestAnimationFrame(() => {
        window.scrollTo(0, 0);
      });
      return () => window.cancelAnimationFrame(raf);
    }

    const savedY = getSavedRouteScroll(location.key, routeKey);

    if (typeof savedY !== 'number' || savedY <= 0) {
      isRestoringScrollRef.current = false;
      window.scrollTo(0, 0);
      return;
    }

    let cancelled = false;
    let rafId: number | null = null;
    let timeoutId: number | null = null;
    let mutationObserver: MutationObserver | null = null;
    isRestoringScrollRef.current = true;
    const startedAt = Date.now();

    const cleanup = () => {
      cancelled = true;
      isRestoringScrollRef.current = false;
      window.removeEventListener('wheel', cleanup);
      window.removeEventListener('touchstart', cleanup);
      window.removeEventListener('pointerdown', cleanup);
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
      if (timeoutId !== null) {
        window.clearTimeout(timeoutId);
        timeoutId = null;
      }
      if (mutationObserver) {
        mutationObserver.disconnect();
        mutationObserver = null;
      }
    };

    window.addEventListener('wheel', cleanup, { passive: true, once: true });
    window.addEventListener('touchstart', cleanup, { passive: true, once: true });
    window.addEventListener('pointerdown', cleanup, { passive: true, once: true });

    const tryRestore = () => {
      if (cancelled) return;
      const maxReachableY = Math.max(
        0,
        document.documentElement.scrollHeight - window.innerHeight
      );
      window.scrollTo(0, Math.min(savedY, maxReachableY));

      const settled =
        maxReachableY >= savedY - 4 && Math.abs(window.scrollY - savedY) <= 4;

      if (settled) {
        cleanup();
        return;
      }

      if (Date.now() - startedAt < 1200) {
        rafId = window.requestAnimationFrame(tryRestore);
      } else {
        cleanup();
      }
    };

    if (typeof MutationObserver !== 'undefined' && document.body) {
      mutationObserver = new MutationObserver(() => {
        if (!cancelled) {
          const maxReachableY = Math.max(
            0,
            document.documentElement.scrollHeight - window.innerHeight
          );
          if (maxReachableY >= savedY - 4) {
            window.scrollTo(0, savedY);
          }
        }
      });
      mutationObserver.observe(document.body, {
        childList: true,
        subtree: true,
      });
    }

    timeoutId = window.setTimeout(cleanup, 1250);
    tryRestore();

    return cleanup;
  }, [location.key, location.pathname, location.search, location.state, navigationType]);

  const handleCaptureScrollBeforeNavigation = () => {
    if (typeof window === 'undefined') return;
    const { key, routeKey } = currentLocationRef.current;
    saveRouteScroll(key, routeKey, window.scrollY);
  };

  const isAdminSession = isAuthorizedAdminSession(user) || isUserAdmin(profile);
  const showMaintenanceGate = shouldShowMaintenanceScreen({
    maintenanceMode,
    pathname: location.pathname,
    user,
    profile,
  });

  if (showMaintenanceGate) {
    return (
      <div className="min-h-[100dvh] flex flex-col items-center justify-center bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 px-4 py-12 font-sans antialiased">
          <div className="max-w-md w-full bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm p-8 text-center space-y-5">
            <div className="w-14 h-14 rounded-2xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto">
              <Wrench className="w-7 h-7" aria-hidden="true" />
            </div>
            <div className="space-y-2">
              <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
                We&apos;ll be right back
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Epe Market Plug is currently undergoing scheduled maintenance and updates to
                keep Epe Marketplace fast and secure. Please check back shortly.
              </p>
            </div>
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
              <Link
                to="/login"
                className="text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-primary-600 dark:hover:text-blue-400 transition-colors"
              >
                Admin Sign In
              </Link>
            </div>
          </div>
        </div>
    );
  }

  const showIncompleteBanner =
    !loading && Boolean(user) && !isSuspended && !isProfileComplete;

  return (
    <div
      onClickCapture={handleCaptureScrollBeforeNavigation}
      className="min-h-[100dvh] flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-sans antialiased overflow-x-clip"
    >
      <Navbar />
        {maintenanceMode && isAdminSession && (
          <div
            role="status"
            className="bg-amber-600 text-white px-4 py-2 text-center text-xs sm:text-sm font-medium"
          >
            <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-center gap-2">
              <Wrench className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                Maintenance Mode is active — public users see the maintenance screen.{' '}
                <Link
                  to="/admin/settings"
                  className="font-bold underline underline-offset-2 hover:text-amber-100"
                >
                  Manage in Settings
                </Link>
              </span>
            </div>
          </div>
        )}
        {showIncompleteBanner && (
          <div
            role="alert"
            className="bg-amber-50 dark:bg-amber-950/60 border-b border-amber-200 dark:border-amber-800 px-4 py-2.5 text-center text-xs sm:text-sm font-medium text-amber-900 dark:text-amber-200"
          >
            <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
              <span>
                Complete your profile to start buying and selling.{' '}
                <Link
                  to="/dashboard/profile"
                  className="font-semibold underline underline-offset-2 text-amber-950 dark:text-amber-100 hover:text-blue-700 dark:hover:text-blue-300 transition-all duration-200"
                >
                  Go to Profile.
                </Link>
              </span>
            </div>
          </div>
        )}
        <main className="flex-1 w-full min-w-0 pb-[calc(5.25rem+env(safe-area-inset-bottom))] md:pb-0">{children}</main>
        <Footer />
        <MobileNav />
    </div>
  );
}
