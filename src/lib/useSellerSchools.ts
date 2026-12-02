import { useEffect, useMemo, useState } from 'react';
import { fetchPublicUserTrustMap } from './homeService';

/**
 * Hydrates live `campus` (school) attributes for a list of seller/owner UIDs
 * via `fetchPublicUserTrustMap` so older listings without `sellerSnapshot.campus`
 * still resolve accurately for `"Sort by my school"` and school badges.
 */
export function useSellerSchools(
  sellerIds: ReadonlyArray<string | undefined | null>,
  enabled = true
): Record<string, string> {
  const [schoolsByUid, setSchoolsByUid] = useState<Record<string, string>>({});

  const uniqueIds = useMemo(() => {
    const set = new Set<string>();
    for (const rawId of sellerIds) {
      const clean = (rawId || '').trim();
      if (clean && !clean.startsWith('test_') && !clean.startsWith('seed_')) {
        set.add(clean);
      }
    }
    return Array.from(set).sort();
  }, [sellerIds]);

  const idsKey = uniqueIds.join('|');

  useEffect(() => {
    if (!enabled || uniqueIds.length === 0) {
      return;
    }

    let cancelled = false;
    fetchPublicUserTrustMap(uniqueIds)
      .then((trustMap) => {
        if (cancelled) return;
        const nextEntries: Record<string, string> = {};
        let hasUpdates = false;
        for (const [uid, stats] of Object.entries(trustMap)) {
          const cleanCampus = stats.campus?.trim();
          if (cleanCampus) {
            nextEntries[uid] = cleanCampus;
            hasUpdates = true;
          }
        }
        if (hasUpdates) {
          setSchoolsByUid((prev) => {
            let changed = false;
            const merged = { ...prev };
            for (const [uid, campus] of Object.entries(nextEntries)) {
              if (merged[uid] !== campus) {
                merged[uid] = campus;
                changed = true;
              }
            }
            return changed ? merged : prev;
          });
        }
      })
      .catch(() => {
        // Non-fatal: snapshot campus fields continue to work as fallback
      });

    return () => {
      cancelled = true;
    };
  }, [enabled, idsKey, uniqueIds]);

  return schoolsByUid;
}
