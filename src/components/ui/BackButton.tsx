import { ArrowLeft } from 'lucide-react';
import { useSafeGoBack } from '../../lib/useSafeGoBack';

interface BackButtonProps {
  fallbackPath: string;
  fallbackLabel?: string;
  label?: string;
  className?: string;
}

export function BackButton({
  fallbackPath,
  fallbackLabel = 'Go Back',
  label,
  className = '',
}: BackButtonProps) {
  const { canGoBack, handleGoBack } = useSafeGoBack(fallbackPath);
  const text = label || (canGoBack ? 'Go Back' : fallbackLabel);

  return (
    <button
      type="button"
      onClick={handleGoBack}
      className={`inline-flex items-center gap-1.5 py-2 pr-3 -ml-1 rounded-lg text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800 active:scale-95 transition-all ${className}`}
    >
      <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
      <span>{text}</span>
    </button>
  );
}
