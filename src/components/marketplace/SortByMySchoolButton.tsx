import { GraduationCap } from 'lucide-react';
import { getSchoolShortLabel } from '../../lib/academicData';

interface SortByMySchoolButtonProps {
  school?: string | null;
  active: boolean;
  onToggle: () => void;
  className?: string;
}

export function SortByMySchoolButton({
  school,
  active,
  onToggle,
  className = '',
}: SortByMySchoolButtonProps) {
  const cleanSchool = (school || '').trim();
  if (!cleanSchool) {
    return null;
  }

  const shortLabel = getSchoolShortLabel(cleanSchool);

  return (
    <button
      type="button"
      data-testid="sort-by-my-school"
      aria-pressed={active}
      onClick={onToggle}
      title={
        active
          ? `Showing ${shortLabel} sellers first (click to reset order)`
          : `Move ${shortLabel} sellers to the top`
      }
      className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-semibold border transition-all duration-200 whitespace-nowrap shrink-0 active:scale-95 focus:outline-none focus:ring-2 focus:ring-blue-500 ${
        active
          ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
          : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
      } ${className}`.trim()}
    >
      <GraduationCap className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>Sort by my school</span>
      <span
        className={`px-1.5 py-0.5 rounded text-[10px] font-bold leading-none ${
          active
            ? 'bg-white/20 text-white'
            : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200/80 dark:border-slate-700'
        }`}
      >
        {shortLabel}
      </span>
    </button>
  );
}
