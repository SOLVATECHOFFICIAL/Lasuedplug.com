import { Link } from 'react-router-dom';
import { Flame, MapPin, Sparkles } from 'lucide-react';
import { FeaturedDealItem } from '../../lib/promoHelpers';
import { ProductImage } from '../marketplace/ProductImage';

interface FeaturedDealsSectionProps {
  deals: FeaturedDealItem[];
}

export function FeaturedDealsSection({ deals }: FeaturedDealsSectionProps) {
  if (!deals || deals.length === 0) {
    return null;
  }

  return (
    <section
      aria-label="Featured Campus Deals"
      className="max-w-7xl w-full mx-auto px-3.5 sm:px-6 pt-6 space-y-3"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 border border-amber-200 dark:border-amber-800/70 flex items-center justify-center shrink-0">
            <Flame className="w-4 h-4" aria-hidden="true" />
          </div>
          <div>
            <h2 className="font-display text-lg sm:text-xl font-bold text-slate-900 dark:text-white tracking-tight">
              Featured Campus Deals
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Admin-verified spotlight deals pinned at the top across Epe
            </p>
          </div>
        </div>
      </div>

      <div className="flex items-stretch gap-3.5 overflow-x-auto pb-2 snap-x snap-mandatory hide-scrollbar">
        {deals.map((deal) => (
          <Link
            key={`${deal.kind}:${deal.id}`}
            to={deal.href}
            className="snap-start shrink-0 w-56 sm:w-64 rounded-2xl bg-white dark:bg-slate-900 border border-amber-200/80 dark:border-amber-800/60 hover:border-amber-400 dark:hover:border-amber-600 overflow-hidden shadow-sm hover:shadow-md transition-all group flex flex-col"
          >
            <div className="relative aspect-[4/3] w-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <ProductImage
                src={deal.image}
                alt={deal.title}
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
              />
              <span className="absolute top-2.5 left-2.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500 text-white text-[11px] font-bold shadow-sm">
                <Sparkles className="w-3 h-3" aria-hidden="true" />
                <span>Featured</span>
              </span>
            </div>

            <div className="p-3.5 flex-1 flex flex-col justify-between gap-2">
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate group-hover:text-brand-blue dark:group-hover:text-blue-400 transition-colors">
                  {deal.title}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1 truncate">
                  <MapPin className="w-3 h-3 shrink-0" aria-hidden="true" />
                  <span className="truncate">{deal.locationLabel}</span>
                </p>
              </div>
              <p className="text-sm font-extrabold text-primary-700 dark:text-blue-400 tabular-nums truncate">
                {deal.subtitle}
              </p>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}
