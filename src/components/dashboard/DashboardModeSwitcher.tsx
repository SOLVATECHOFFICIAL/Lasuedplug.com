import { ShoppingBag, Store, UserCircle } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { DashboardMode, saveDashboardMode } from '../../lib/dashboardMode';

interface DashboardModeSwitcherProps {
  activeMode: DashboardMode;
}

export function DashboardModeSwitcher({
  activeMode,
}: DashboardModeSwitcherProps) {
  const navigate = useNavigate();

  const handleSwitch = (mode: DashboardMode) => {
    saveDashboardMode(mode);
    if (mode === activeMode) return;
    navigate(mode === 'seller' ? '/dashboard/seller' : '/dashboard/buyer');
  };

  return (
    <div
      aria-label="Dashboard mode switcher"
      className="sticky top-14 md:top-16 z-30 -mx-4 sm:-mx-6 lg:-mx-8 px-4 sm:px-6 lg:px-8 py-2 bg-slate-50/95 dark:bg-slate-950/95 backdrop-blur-sm border-b border-slate-200/80 dark:border-slate-800"
    >
      <div className="max-w-7xl mx-auto flex items-center justify-between gap-3">
        <div
          role="group"
          aria-label="Select dashboard mode"
          className="inline-flex items-center p-1 bg-slate-200/80 dark:bg-slate-800 rounded-xl w-full sm:w-auto"
        >
          <button
            type="button"
            aria-pressed={activeMode === 'buyer'}
            onClick={() => handleSwitch('buyer')}
            className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-4 py-1.5 min-h-[38px] rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-all duration-200 ${
              activeMode === 'buyer'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <ShoppingBag className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" aria-hidden="true" />
            <span>Buyer Mode</span>
          </button>

          <button
            type="button"
            aria-pressed={activeMode === 'seller'}
            onClick={() => handleSwitch('seller')}
            className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-4 py-1.5 min-h-[38px] rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-all duration-200 ${
              activeMode === 'seller'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Store className="w-3.5 h-3.5 text-primary-600 dark:text-blue-400" aria-hidden="true" />
            <span>Seller Mode</span>
          </button>
        </div>

        <Link
          to="/dashboard/profile"
          className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-white dark:hover:bg-slate-900 border border-transparent hover:border-slate-200 dark:hover:border-slate-700 transition-colors"
        >
          <UserCircle className="w-4 h-4" aria-hidden="true" />
          <span>My Profile</span>
        </Link>
      </div>
    </div>
  );
}
