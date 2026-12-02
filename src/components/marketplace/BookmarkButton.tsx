import { memo, useEffect, useState, MouseEvent } from 'react';
import { Bookmark } from 'lucide-react';
import { MixedFeedType } from '../../lib/trendingHelpers';
import {
  isListingSaved,
  SAVED_LISTINGS_EVENT,
  toggleSavedListing,
} from '../../lib/savedListings';
import { useToast } from '../../contexts/ToastContext';

interface BookmarkButtonProps {
  id?: string;
  type: MixedFeedType;
  title: string;
  subtitle?: string;
  priceLabel: string;
  imageUrl?: string;
  href: string;
  isVerified?: boolean;
  className?: string;
}

export const BookmarkButton = memo(function BookmarkButton({
  id,
  type,
  title,
  subtitle,
  priceLabel,
  imageUrl,
  href,
  isVerified,
  className = '',
}: BookmarkButtonProps) {
  const { showToast } = useToast();
  const [saved, setSaved] = useState(() => (id ? isListingSaved(id, type) : false));

  useEffect(() => {
    const sync = () => {
      setSaved(id ? isListingSaved(id, type) : false);
    };
    sync();
    window.addEventListener(SAVED_LISTINGS_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(SAVED_LISTINGS_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, [id, type]);

  if (!id) return null;

  const handleClick = (e: MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const result = toggleSavedListing({
      id,
      _type: type,
      title,
      subtitle,
      priceLabel,
      imageUrl,
      href,
      isVerified,
    });
    setSaved(result.saved);
    showToast(
      result.saved ? 'Saved to your shortlist.' : 'Removed from saved shortlist.',
      result.saved ? 'success' : 'info'
    );
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      aria-label={saved ? `Remove ${title} from saved` : `Save ${title}`}
      aria-pressed={saved}
      title={saved ? 'Remove bookmark' : 'Save listing'}
      className={`w-8 h-8 rounded-full bg-white/95 dark:bg-slate-800/95 hover:bg-white dark:hover:bg-slate-700 border border-slate-200/90 dark:border-slate-700 shadow-sm backdrop-blur-sm flex items-center justify-center transition-all duration-150 active:scale-95 focus:outline-none focus:ring-2 focus:ring-blue-500 ${
        saved
          ? 'text-brand-orange'
          : 'text-slate-700 dark:text-slate-100 hover:text-brand-orange'
      } ${className}`.trim()}
    >
      <Bookmark
        className={`w-3.5 h-3.5 ${saved ? 'fill-current' : ''}`}
        aria-hidden="true"
      />
    </button>
  );
});
