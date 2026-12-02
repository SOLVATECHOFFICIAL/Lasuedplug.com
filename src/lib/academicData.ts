import { UserRoles } from '../types';

export type SchoolInstitutionGroup =
  | 'Universities & Colleges'
  | 'Technical & Vocational Institutions';

export interface SchoolInstitution {
  value: string;
  label: string;
  shortLabel: string;
  group: SchoolInstitutionGroup;
  note?: string;
}

export const OTHER_SCHOOL_VALUE = 'Other' as const;
export const GRADUATE_LEVEL = 'Graduate' as const;

export const SCHOOL_INSTITUTIONS: readonly SchoolInstitution[] = [
  {
    value: 'LASUED',
    label: 'Lagos State University of Education (LASUED), Epe Campus (formerly MOCPED)',
    shortLabel: 'LASUED (Epe)',
    group: 'Universities & Colleges',
    note: "Note: MOCPED's former institutional identity is integrated into LASUED's Epe campus.",
  },
  {
    value: 'LASU',
    label: 'Lagos State University (LASU), Epe Campus',
    shortLabel: 'LASU (Epe)',
    group: 'Universities & Colleges',
  },
  {
    value: 'YABATECH, Epe Campus',
    label: 'Yaba College of Technology (YABATECH), Epe Campus',
    shortLabel: 'YABATECH (Epe)',
    group: 'Universities & Colleges',
  },
  {
    value: 'Augustine University',
    label: 'Augustine University, Ilara-Epe',
    shortLabel: 'Augustine Univ.',
    group: 'Universities & Colleges',
  },
  {
    value: 'Government Technical College, Odomola',
    label: 'Government Technical College, Odomola',
    shortLabel: 'GTC Odomola',
    group: 'Technical & Vocational Institutions',
  },
  {
    value: 'Lagos State Agricultural Training Institute, Araga',
    label: 'Lagos State Agricultural Training Institute, Araga',
    shortLabel: 'LSATI Araga',
    group: 'Technical & Vocational Institutions',
  },
  {
    value: 'Other Vocational & Skills Centres (Epe)',
    label: 'Other registered vocational & skills-training centres in Epe',
    shortLabel: 'Vocational (Epe)',
    group: 'Technical & Vocational Institutions',
  },
] as const;

export const CAMPUS_OPTIONS = [
  'LASUED',
  'LASU',
  'YABATECH, Epe Campus',
  'Augustine University',
  'Government Technical College, Odomola',
  'Lagos State Agricultural Training Institute, Araga',
  'Other Vocational & Skills Centres (Epe)',
] as const;

export type CampusOption = (typeof CAMPUS_OPTIONS)[number];

export const GENERIC_SCHOOL_LEVELS: readonly string[] = [
  '100L',
  '200L',
  '300L',
  '400L',
  '500L',
  '600L',
  'ND 1',
  'ND 2',
  'HND 1',
  'HND 2',
  'Year 1',
  'Year 2',
  'Year 3',
  'Certificate',
  'Diploma',
  'Trainee',
];

export const LEVELS_BY_CAMPUS: Record<CampusOption, readonly string[]> = {
  LASUED: ['100L', '200L', '300L', '400L'],
  LASU: ['100L', '200L', '300L', '400L', '500L', '600L'],
  'YABATECH, Epe Campus': ['ND 1', 'ND 2', 'HND 1', 'HND 2', '100L', '200L', '300L', '400L'],
  'Augustine University': ['100L', '200L', '300L', '400L', '500L'],
  'Government Technical College, Odomola': [
    'Year 1',
    'Year 2',
    'Year 3',
    'Technical Certificate',
    'Advanced Craft',
  ],
  'Lagos State Agricultural Training Institute, Araga': [
    'Year 1',
    'Year 2',
    'Certificate',
    'Diploma',
    'Trainee',
  ],
  'Other Vocational & Skills Centres (Epe)': [
    'Trainee',
    'Apprentice',
    'Year 1',
    'Year 2',
    'Certificate',
  ],
};

const SCHOOL_ALIASES: Record<string, string> = {
  lasued: 'lasued',
  'lasued epe': 'lasued',
  'lasued (epe)': 'lasued',
  mocped: 'lasued',
  'michael otedola college of primary education': 'lasued',
  'michael otedola college of primary education (mocped)': 'lasued',
  'lagos state university of education': 'lasued',
  'lagos state university of education (lasued), epe campus': 'lasued',
  'lagos state university of education (lasued), epe campus (formerly mocped)': 'lasued',
  lasu: 'lasu',
  'lasu epe': 'lasu',
  'lasu (epe)': 'lasu',
  'lagos state university': 'lasu',
  'lagos state university (lasu), epe campus': 'lasu',
  yabatech: 'yabatech, epe campus',
  'yabatech epe': 'yabatech, epe campus',
  'yabatech, epe campus': 'yabatech, epe campus',
  'yaba college of technology': 'yabatech, epe campus',
  'yaba college of technology (yabatech), epe campus': 'yabatech, epe campus',
  'augustine university': 'augustine university',
  'augustine university, ilara-epe': 'augustine university',
  'augustine univ.': 'augustine university',
  'government technical college, odomola': 'government technical college, odomola',
  'gtc odomola': 'government technical college, odomola',
  'lagos state agricultural training institute, araga':
    'lagos state agricultural training institute, araga',
  'lsati araga': 'lagos state agricultural training institute, araga',
  'other vocational & skills centres (epe)': 'other vocational & skills centres (epe)',
  'other registered vocational and skills-training centres in epe':
    'other vocational & skills centres (epe)',
  'other registered vocational & skills-training centres in epe':
    'other vocational & skills centres (epe)',
  'vocational (epe)': 'other vocational & skills centres (epe)',
};

export function normalizeSchoolName(school?: string | null): string {
  const collapsed = (school || '').trim().replace(/\s+/g, ' ').toLowerCase();
  if (!collapsed) return '';
  return SCHOOL_ALIASES[collapsed] || collapsed;
}

export function matchesUserSchool(
  sellerSchool?: string | null,
  userSchool?: string | null
): boolean {
  const normalizedSeller = normalizeSchoolName(sellerSchool);
  const normalizedUser = normalizeSchoolName(userSchool);
  if (!normalizedSeller || !normalizedUser) {
    return false;
  }
  return normalizedSeller === normalizedUser;
}

export function getSchoolInstitutionMeta(
  school?: string | null
): SchoolInstitution | undefined {
  const normalized = normalizeSchoolName(school);
  if (!normalized) return undefined;
  return SCHOOL_INSTITUTIONS.find(
    (item) => normalizeSchoolName(item.value) === normalized
  );
}

export function getSchoolDisplayLabel(school?: string | null): string {
  const trimmed = (school || '').trim();
  if (!trimmed) return '';
  return getSchoolInstitutionMeta(trimmed)?.label || trimmed;
}

export function getSchoolShortLabel(school?: string | null): string {
  const trimmed = (school || '').trim();
  if (!trimmed) return '';
  return getSchoolInstitutionMeta(trimmed)?.shortLabel || trimmed;
}

export function matchesSchoolFilter(
  sellerSchool?: string | null,
  schoolFilter?: string | null
): boolean {
  const filter = (schoolFilter || '').trim();
  if (!filter || filter.toLowerCase() === 'all') {
    return true;
  }
  const cleanSeller = (sellerSchool || '').trim();
  if (!cleanSeller) {
    return false;
  }
  if (filter.toLowerCase() === OTHER_SCHOOL_VALUE.toLowerCase()) {
    return !getSchoolInstitutionMeta(cleanSeller);
  }
  return matchesUserSchool(cleanSeller, filter);
}

export function isPresetCampus(campus: string): campus is CampusOption {
  return (CAMPUS_OPTIONS as readonly string[]).includes(campus);
}

export function isValidCampus(campus: string): boolean {
  return Boolean(campus && campus.trim().length > 0);
}

export function getLevelsForCampus(campus: string): readonly string[] {
  const trimmed = (campus || '').trim();
  if (!trimmed) {
    return [];
  }
  if (isPresetCampus(trimmed)) {
    return LEVELS_BY_CAMPUS[trimmed];
  }
  return GENERIC_SCHOOL_LEVELS;
}

export function handleCampusCascade(
  nextCampus: string,
  currentLevel: string
): { campus: string; level: string } {
  const trimmedCampus = (nextCampus || '').trim();
  if (!trimmedCampus) {
    return { campus: '', level: '' };
  }

  const validLevels = getLevelsForCampus(trimmedCampus);

  return {
    campus: trimmedCampus,
    level: validLevels.includes(currentLevel) ? currentLevel : '',
  };
}

export function isGraduateLevel(level?: string | null): boolean {
  return (level || '').trim().toLowerCase() === GRADUATE_LEVEL.toLowerCase();
}

/**
 * Advances a student's academic level by +1 session based on campus rules:
 * - LASUED: 100L -> 200L -> 300L -> 400L -> Graduate (stays Graduate forever)
 * - LASU:   100L -> 200L -> 300L -> 400L -> 500L -> 600L -> Graduate (stays Graduate forever)
 * - Augustine University: 100L -> 500L -> Graduate
 * Returns null if the level is unset, already Graduate, or unrecognized.
 */
export function promoteStudentLevel(
  campus?: string | null,
  currentLevel?: string | null
): string | null {
  const cleanLevel = (currentLevel || '').trim();
  if (!cleanLevel || isGraduateLevel(cleanLevel)) {
    return null;
  }

  const normalizedSchool = normalizeSchoolName(campus);
  const levelMatch = /^(100|200|300|400|500|600)\s*L$/i.exec(cleanLevel);
  if (!levelMatch) {
    return null;
  }

  const numericLevel = Number(levelMatch[1]);
  const maxUndergradLevel =
    normalizedSchool === 'lasued'
      ? 400
      : normalizedSchool === 'augustine university'
        ? 500
        : 600;

  if (numericLevel >= maxUndergradLevel) {
    return GRADUATE_LEVEL;
  }

  return `${numericLevel + 100}L`;
}

export interface SessionRolloverUserCandidate {
  uid?: string;
  fullName?: string;
  email?: string;
  campus?: string;
  level?: string;
  accountType?: string;
  roles?: UserRoles;
  businessName?: string;
  shopAddress?: string;
  isOnlineOnly?: boolean;
}

export interface StudentLevelPromotionUpdate {
  uid: string;
  fullName: string;
  campus: string;
  fromLevel: string;
  toLevel: string;
  graduated: boolean;
}

export interface AcademicSessionRolloverPlan {
  updates: StudentLevelPromotionUpdate[];
  advancingCount: number;
  graduatingCount: number;
  alreadyGraduateCount: number;
  marketersSkipped: number;
  incompleteStudentsSkipped: number;
}

function isMarketerCandidate(user: SessionRolloverUserCandidate): boolean {
  const rawType =
    typeof user.accountType === 'string'
      ? user.accountType.trim().toLowerCase()
      : '';
  if (rawType === 'business' || rawType === 'marketer') {
    return true;
  }
  return Boolean(
    user.roles?.landlord === true ||
      (user.businessName && user.businessName.trim()) ||
      (user.shopAddress && user.shopAddress.trim()) ||
      typeof user.isOnlineOnly === 'boolean'
  );
}

/**
 * Computes the dry-run or execution plan for an Admin "+1 Session" yearly promotion.
 * Only affects Student profiles; Marketers, existing Graduates, and students without a level are untouched.
 */
export function buildAcademicSessionRolloverPlan(
  users: ReadonlyArray<SessionRolloverUserCandidate>
): AcademicSessionRolloverPlan {
  const updates: StudentLevelPromotionUpdate[] = [];
  let advancingCount = 0;
  let graduatingCount = 0;
  let alreadyGraduateCount = 0;
  let marketersSkipped = 0;
  let incompleteStudentsSkipped = 0;

  for (const user of users) {
    if (isMarketerCandidate(user)) {
      marketersSkipped += 1;
      continue;
    }

    const uid = (user.uid || '').trim();
    const level = (user.level || '').trim();
    if (!uid || !level) {
      incompleteStudentsSkipped += 1;
      continue;
    }

    if (isGraduateLevel(level)) {
      alreadyGraduateCount += 1;
      continue;
    }

    const nextLevel = promoteStudentLevel(user.campus, level);
    if (!nextLevel) {
      incompleteStudentsSkipped += 1;
      continue;
    }

    const graduated = isGraduateLevel(nextLevel);
    if (graduated) {
      graduatingCount += 1;
    } else {
      advancingCount += 1;
    }

    updates.push({
      uid,
      fullName: (user.fullName || user.email || uid).trim(),
      campus: (user.campus || '').trim() || 'LASU',
      fromLevel: level,
      toLevel: nextLevel,
      graduated,
    });
  }

  return {
    updates,
    advancingCount,
    graduatingCount,
    alreadyGraduateCount,
    marketersSkipped,
    incompleteStudentsSkipped,
  };
}
