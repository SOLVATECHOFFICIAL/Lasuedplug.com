import { memo, useRef } from 'react';
import { Link } from 'react-router-dom';
import { Bookmark, ChevronLeft, ChevronRight, X } from 'lucide-react';
import {
  removeSavedListing,
  SavedListingItem,
} from '../../lib/savedListings';
import { Card } from '../ui/Card';
import { VerifiedBadge } from '../ui/VerifiedBadge';
import { ProductImage } from './ProductImage';

interface SavedListingsRowProps {
  items: SavedListingItem[];
}

const TYPE_LABEL_MAP: Record<SavedListingItem['_type'], string> = {
  item: 'Item',
  service: 'Service',
  store: 'Store',
  accommodation: 'Room',
};

export const SavedListingsRow = memo(function SavedListingsRow({
  items,
}: SavedListingsRowProps) {
  const scrollerRef = useRef<HTMLDivElement | null>(null);

  if (items.length === 0) {
    return null;
  }

  const handleSlide = (dir: -1 | 1) => {
    const el = scrollerRef.current;
    if (!el) return;
    el.scrollBy({ left: dir * 280, behavior: 'smooth' });
  };

  return (
    <section
      aria-label="Saved shortlist"
      className="max-w-7xl w-full mx-auto px-3.5 sm:px-6 pt-6 pb-2 space-y-3"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <Bookmark
            className="w-4 h-4 text-brand-orange fill-current shrink-0"
            aria-hidden="true"
          />
          <h2 className="font-display text-lg sm:text-xl font-bold text-slate-900 dark:text-white tracking-tight truncate">
            Saved Shortlist
          </h2>
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums">
            ({items.length})
          </span>
        </div>

        <div className="hidden sm:flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => handleSlide(-1)}
            aria-label="Scroll saved items left"
            className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center justify-center transition-colors"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => handleSlide(1)}
            aria-label="Scroll saved items right"
            className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center justify-center transition-colors"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div
        ref={scrollerRef}
        className="flex gap-3.5 overflow-x-auto pb-2 snap-x snap-mandatory hide-scrollbar scroll-smooth"
      >
        {items.map((item) => (
          <div
            key={`saved-${item._type}-${item.id}`}
            className="relative group shrink-0 w-44 sm:w-52 snap-start"
          >
            <Link to={item.href} className="block h-full focus:outline-none">
              <Card
                padded={false}
                className="h-full overflow-hidden flex flex-col group-focus-visible:ring-2 group-focus-visible:ring-blue-500"
              >
                <div className="relative aspect-[4/3] w-full bg-slate-100 dark:bg-slate-800 overflow-hidden shrink-0">
                  <ProductImage
                    src={item.imageUrl}
                    alt={item.title}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    iconClassName="w-7 h-7 text-slate-400 dark:text-slate-500"
                  />
                  <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded bg-white/95 dark:bg-slate-800/95 border border-slate-200 dark:border-slate-700 text-[10px] font-semibold text-slate-700 dark:text-slate-100 shadow-sm">
                    {TYPE_LABEL_MAP[item._type] || 'Listing'}
                  </span>
                </div>

                <div className="p-2.5 sm:p-3 flex-1 flex flex-col justify-between gap-1.5">
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex items-center gap-1 min-w-0">
                      <h3 className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white truncate group-hover:text-brand-blue dark:group-hover:text-blue-400 transition-colors">
                        {item.title}
                      </h3>
                      {item.isVerified && <VerifiedBadge size="xs" />}
                    </div>
                    {item.subtitle && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {item.subtitle}
                      </p>
                    )}
                  </div>

                  <p className="text-xs sm:text-sm font-bold text-brand-blue dark:text-blue-400 tabular-nums truncate">
                    {item.priceLabel}
                  </p>
                </div>
              </Card>
            </Link>

            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                removeSavedListing(item.id, item._type);
              }}
              aria-label={`Remove ${item.title} from saved shortlist`}
              title="Remove from shortlist"
              className="absolute top-2 right-2 z-10 w-7 h-7 rounded-full bg-white/95 dark:bg-slate-800/95 hover:bg-red-50 dark:hover:bg-red-950/70 text-slate-600 dark:text-slate-300 hover:text-red-600 dark:hover:text-red-400 border border-slate-200 dark:border-slate-700 shadow-sm flex items-center justify-center transition-colors"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        ))}
      </div>
    </section>
  );
});
