import { useCallback, useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  buildRouteKey,
  getPreviousInAppRoute,
  hasInAppBackHistory,
} from './feedScrollState';

export function useSafeGoBack(fallbackPath: string) {
  const navigate = useNavigate();
  const location = useLocation();
  const fallbackTimerRef = useRef<number | null>(null);

  const currentRouteKey = buildRouteKey(location.pathname, location.search);
  const previousRoute = getPreviousInAppRoute(currentRouteKey);
  const canGoBack = hasInAppBackHistory(
    typeof window !== 'undefined' ? window.history.state : null,
    location.key,
    currentRouteKey
  );

  useEffect(() => {
    return () => {
      if (fallbackTimerRef.current !== null && typeof window !== 'undefined') {
        window.clearTimeout(fallbackTimerRef.current);
        fallbackTimerRef.current = null;
      }
    };
  }, [location.pathname, location.search]);

  const handleGoBack = useCallback(() => {
    if (typeof window !== 'undefined' && fallbackTimerRef.current !== null) {
      window.clearTimeout(fallbackTimerRef.current);
      fallbackTimerRef.current = null;
    }

    const navState = location.state as { coldResumed?: boolean } | null;

    if (navState?.coldResumed && previousRoute) {
      navigate(previousRoute, {
        state: {
          navigatingBack: true,
          coldResumed: previousRoute !== '/',
          explicitNav: previousRoute === '/',
        },
      });
      return;
    }

    const latestHistoryIdx =
      typeof window !== 'undefined' &&
      window.history.state &&
      typeof (window.history.state as { idx?: unknown }).idx === 'number'
        ? (window.history.state as { idx: number }).idx
        : null;

    const latestCanGoBack = hasInAppBackHistory(
      typeof window !== 'undefined' ? window.history.state : null,
      location.key,
      currentRouteKey
    );

    const canPopNativeHistory =
      latestHistoryIdx !== null
        ? latestHistoryIdx > 0
        : latestCanGoBack && typeof window !== 'undefined' && window.history.length > 1;

    if (canPopNativeHistory) {
      const beforeRoute =
        typeof window !== 'undefined'
          ? `${window.location.pathname}${window.location.search}`
          : currentRouteKey;

      navigate(-1);

      if (typeof window !== 'undefined') {
        fallbackTimerRef.current = window.setTimeout(() => {
          fallbackTimerRef.current = null;
          const afterRoute = `${window.location.pathname}${window.location.search}`;
          if (afterRoute === beforeRoute) {
            navigate(previousRoute || fallbackPath, {
              replace: true,
              state: previousRoute
                ? { navigatingBack: true, explicitNav: previousRoute === '/' }
                : undefined,
            });
          }
        }, 280);
      }
      return;
    }

    navigate(
      previousRoute || fallbackPath,
      previousRoute
        ? {
            state: { navigatingBack: true, explicitNav: previousRoute === '/' },
          }
        : undefined
    );
  }, [
    currentRouteKey,
    fallbackPath,
    location.key,
    location.state,
    navigate,
    previousRoute,
  ]);

  return {
    canGoBack,
    handleGoBack,
  };
}
