import { useId } from 'react';
import {
  getSchoolInstitutionMeta,
  isPresetCampus,
  OTHER_SCHOOL_VALUE,
  SCHOOL_INSTITUTIONS,
} from '../../lib/academicData';
import { Input } from '../ui/Input';

interface SchoolSelectorProps {
  label?: string;
  value: string;
  customValue: string;
  onSelectChange: (nextSelected: string) => void;
  onCustomValueChange: (nextCustom: string) => void;
  selectError?: string;
  customError?: string;
  disabled?: boolean;
  required?: boolean;
  helperText?: string;
  placeholder?: string;
  selectName?: string;
  customName?: string;
}

const UNIVERSITY_INSTITUTIONS = SCHOOL_INSTITUTIONS.filter(
  (inst) => inst.group === 'Universities & Colleges'
);
const VOCATIONAL_INSTITUTIONS = SCHOOL_INSTITUTIONS.filter(
  (inst) => inst.group === 'Technical & Vocational Institutions'
);

export function resolveSchoolDropdownValue(
  storedCampus: string,
  selectedOverride?: string
): string {
  if (selectedOverride === OTHER_SCHOOL_VALUE) {
    return OTHER_SCHOOL_VALUE;
  }
  const trimmed = storedCampus.trim();
  if (!trimmed) return '';
  if (isPresetCampus(trimmed)) return trimmed;
  return OTHER_SCHOOL_VALUE;
}

export function resolveSubmittedSchoolValue(
  selectedDropdown: string,
  customSchool: string
): string {
  if (selectedDropdown === OTHER_SCHOOL_VALUE) {
    return customSchool.trim();
  }
  return selectedDropdown.trim();
}

export function SchoolSelector({
  label = 'School / Institution',
  value,
  customValue,
  onSelectChange,
  onCustomValueChange,
  selectError,
  customError,
  disabled = false,
  required = false,
  helperText,
  placeholder = 'Select your school or institution',
  selectName = 'campus',
  customName = 'customCampus',
}: SchoolSelectorProps) {
  const selectId = useId();
  const errorId = `${selectId}-error`;
  const isOtherSelected = value === OTHER_SCHOOL_VALUE;
  const selectedMeta = getSchoolInstitutionMeta(value);

  return (
    <div className="space-y-3">
      <div className="w-full space-y-1.5">
        {label && (
          <label
            htmlFor={selectId}
            className="block text-sm font-medium text-slate-700 dark:text-slate-200"
          >
            {label}
          </label>
        )}
        <select
          id={selectId}
          name={selectName}
          value={value}
          disabled={disabled}
          required={required}
          aria-invalid={selectError ? true : undefined}
          aria-describedby={selectError ? errorId : undefined}
          onChange={(e) => onSelectChange(e.target.value)}
          className={`block w-full px-3.5 py-2.5 text-sm text-slate-900 dark:text-white bg-white dark:bg-slate-800 border rounded-lg shadow-sm transition-all duration-200 focus:outline-none focus:ring-2 disabled:bg-slate-100 dark:disabled:bg-slate-800/60 disabled:text-slate-500 dark:disabled:text-slate-400 disabled:cursor-not-allowed ${
            selectError
              ? 'border-red-400 dark:border-red-500 focus:border-red-500 focus:ring-red-200 dark:focus:ring-red-900/40'
              : 'border-slate-200 dark:border-slate-700 focus:border-blue-500 focus:ring-blue-500'
          }`}
        >
          <option value="">{placeholder}</option>
          <optgroup label="Universities & Colleges">
            {UNIVERSITY_INSTITUTIONS.map((inst) => (
              <option key={inst.value} value={inst.value}>
                {inst.label}
              </option>
            ))}
          </optgroup>
          <optgroup label="Technical & Vocational Institutions">
            {VOCATIONAL_INSTITUTIONS.map((inst) => (
              <option key={inst.value} value={inst.value}>
                {inst.label}
              </option>
            ))}
          </optgroup>
          <optgroup label="Other">
            <option value={OTHER_SCHOOL_VALUE}>
              Other (Enter your school or training centre)
            </option>
          </optgroup>
        </select>

        {selectError && (
          <p
            id={errorId}
            role="alert"
            className="text-xs font-medium text-red-600 dark:text-red-400"
          >
            {selectError}
          </p>
        )}

        {!selectError && selectedMeta?.note && (
          <p className="text-xs text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700 rounded-lg px-2.5 py-1.5 leading-relaxed">
            {selectedMeta.note}
          </p>
        )}

        {!selectError && !selectedMeta?.note && helperText && (
          <p className="text-xs text-slate-500 dark:text-slate-400">{helperText}</p>
        )}
      </div>

      {isOtherSelected && (
        <Input
          label="Enter Your School / Institution Name"
          name={customName}
          type="text"
          placeholder="e.g. Lagos State Polytechnic or Epe Skills Academy"
          value={customValue}
          disabled={disabled}
          onChange={(e) => onCustomValueChange(e.target.value)}
          error={customError}
          required={required}
        />
      )}
    </div>
  );
}
