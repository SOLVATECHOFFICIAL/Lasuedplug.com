import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  Home,
  ShoppingBag,
  Wrench,
  Building2,
  LayoutDashboard,
  UserCircle,
} from 'lucide-react';
import {
  DASHBOARD_MODE_EVENT,
  getPreferredDashboardPath,
} from '../../lib/dashboardMode';

const TABS = [
  { name: 'Home', label: 'Home', path: '/', icon: Home },
  { name: 'Marketplace', label: 'Market', path: '/marketplace', icon: ShoppingBag },
  { name: 'Services', label: 'Services', path: '/services', icon: Wrench },
  { name: 'Accommodation', label: 'Hostels', path: '/accommodation', icon: Building2 },
  { name: 'Dashboard', label: 'Dashboard', path: '/dashboard/buyer', icon: LayoutDashboard },
  { name: 'Profile', label: 'Profile', path: '/dashboard/profile', icon: UserCircle },
];

export function MobileNav() {
  const location = useLocation();
  const [preferredDashboardPath, setPreferredDashboardPath] = useState<
    '/dashboard/buyer' | '/dashboard/seller'
  >(() => getPreferredDashboardPath());

  useEffect(() => {
    const syncPreferredPath = () => {
      setPreferredDashboardPath(getPreferredDashboardPath());
    };
    syncPreferredPath();
    window.addEventListener(DASHBOARD_MODE_EVENT, syncPreferredPath);
    window.addEventListener('storage', syncPreferredPath);
    return () => {
      window.removeEventListener(DASHBOARD_MODE_EVENT, syncPreferredPath);
      window.removeEventListener('storage', syncPreferredPath);
    };
  }, [location.pathname]);

  return (
    <nav
      aria-label="Mobile Navigation"
      className="fixed bottom-0 left-0 right-0 z-40 w-full bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm border-t border-slate-200 dark:border-slate-800 shadow-[0_-4px_12px_-2px_rgba(15,23,42,0.06)] flex items-stretch px-1 pt-1.5 pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      {TABS.map((tab) => {
        const Icon = tab.icon;
        const targetPath =
          tab.name === 'Dashboard' ? preferredDashboardPath : tab.path;
        const isActive =
          tab.path === '/'
            ? location.pathname === '/'
            : tab.name === 'Dashboard'
              ? location.pathname === '/dashboard/buyer' ||
                location.pathname === '/dashboard/seller'
              : tab.name === 'Profile'
                ? location.pathname === '/dashboard/profile'
                : tab.path === '/accommodation'
                  ? location.pathname.startsWith('/accommodation') ||
                    location.pathname.startsWith('/roommates')
                  : location.pathname.startsWith(tab.path);
        return (
          <Link
            key={tab.name}
            to={targetPath}
            state={targetPath === '/' ? { explicitNav: true } : undefined}
            onClick={() => {
              if (isActive && typeof window !== 'undefined') {
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }
            }}
            className={`flex-1 min-w-0 min-h-[48px] flex flex-col items-center justify-center px-0.5 py-1 rounded-xl transition-all duration-200 active:scale-95 ${
              isActive
                ? 'text-blue-600 dark:text-blue-400 font-semibold bg-blue-50/60 dark:bg-blue-950/60'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Icon
              className={`w-[18px] h-[18px] mb-0.5 shrink-0 ${
                isActive
                  ? 'text-blue-600 dark:text-blue-400'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            />
            <span className="text-[9.5px] min-[375px]:text-[10.5px] leading-tight truncate max-w-full">
              {tab.label}
            </span>
          </Link>
        );
      })}
    </nav>
  );
}
