import { memo, useRef } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ChevronLeft, ChevronRight, Store } from 'lucide-react';
import { MixedFeedItem } from '../../lib/trendingHelpers';
import { MixedFeedCard } from '../marketplace/MixedFeedCard';

interface VerifiedShopsSliderProps {
  items: MixedFeedItem[];
}

export const VerifiedShopsSlider = memo(function VerifiedShopsSlider({
  items,
}: VerifiedShopsSliderProps) {
  const scrollerRef = useRef<HTMLDivElement | null>(null);

  if (items.length === 0) {
    return null;
  }

  const handleSlide = (dir: -1 | 1) => {
    const el = scrollerRef.current;
    if (!el) return;
    el.scrollBy({ left: dir * 320, behavior: 'smooth' });
  };

  return (
    <section
      aria-label="Verified Epe shops and services"
      className="max-w-7xl w-full mx-auto px-3.5 sm:px-6 pt-7 pb-2 space-y-3.5"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="space-y-0.5 min-w-0">
          <div className="flex items-center gap-2">
            <Store className="w-4 h-4 text-brand-blue dark:text-blue-400 shrink-0" aria-hidden="true" />
            <h2 className="font-display text-lg sm:text-xl font-bold text-slate-900 dark:text-white tracking-tight truncate">
              Verified Epe Shops &amp; Services
            </h2>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 truncate">
            Campus storefronts, tech repairs, printing, and student services ready now.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="hidden sm:flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => handleSlide(-1)}
              aria-label="Previous verified shop"
              className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center justify-center transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => handleSlide(1)}
              aria-label="Next verified shop"
              className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center justify-center transition-colors"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
          <Link
            to="/services"
            className="text-xs sm:text-sm font-semibold text-brand-blue dark:text-blue-400 hover:underline inline-flex items-center gap-1 whitespace-nowrap"
          >
            <span>All Shops</span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </Link>
        </div>
      </div>

      <div
        ref={scrollerRef}
        className="flex gap-3.5 sm:gap-4 overflow-x-auto pb-2 snap-x snap-mandatory hide-scrollbar scroll-smooth"
      >
        {items.map((item, idx) => (
          <div
            key={`spotlight-${item._type}-${item.id}`}
            className="w-60 sm:w-72 shrink-0 snap-start"
          >
            <MixedFeedCard item={item} priority={idx < 3} />
          </div>
        ))}
      </div>
    </section>
  );
});
