import { GraduationCap } from 'lucide-react';
import { OTHER_SCHOOL_VALUE, SCHOOL_INSTITUTIONS } from '../../lib/academicData';

interface SchoolFilterSelectProps {
  id: string;
  value: string;
  onChange: (nextSchool: string) => void;
  label?: string;
  hideLabel?: boolean;
  className?: string;
}

const UNIVERSITIES = SCHOOL_INSTITUTIONS.filter(
  (inst) => inst.group === 'Universities & Colleges'
);
const VOCATIONAL = SCHOOL_INSTITUTIONS.filter(
  (inst) => inst.group === 'Technical & Vocational Institutions'
);

export function SchoolFilterSelect({
  id,
  value,
  onChange,
  label = 'Filter by School',
  hideLabel = false,
  className = '',
}: SchoolFilterSelectProps) {
  return (
    <div className={`space-y-1 min-w-0 ${className}`.trim()}>
      {!hideLabel && (
        <label
          htmlFor={id}
          className="hidden sm:block text-xs font-medium text-slate-600 dark:text-slate-300"
        >
          {label}
        </label>
      )}
      <div className="relative">
        <GraduationCap
          className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
          aria-hidden="true"
        />
        <select
          id={id}
          aria-label={label}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="block w-full min-w-0 pl-9 pr-3 py-2 text-xs sm:text-sm text-slate-900 dark:text-white bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors"
        >
          <option value="all">All Schools &amp; Epe</option>
          <optgroup label="Universities &amp; Colleges">
            {UNIVERSITIES.map((inst) => (
              <option key={inst.value} value={inst.value}>
                {inst.shortLabel}
              </option>
            ))}
          </optgroup>
          <optgroup label="Technical &amp; Vocational">
            {VOCATIONAL.map((inst) => (
              <option key={inst.value} value={inst.value}>
                {inst.shortLabel}
              </option>
            ))}
          </optgroup>
          <option value={OTHER_SCHOOL_VALUE}>Other Institutions</option>
        </select>
      </div>
    </div>
  );
}
