import {
  parseSpendingFlags,
  serializeSpendingFlags,
} from '@actual-app/core/shared/spending-flags';
import type { SpendingFlag } from '@actual-app/core/shared/spending-flags';

import { useFeatureFlag } from './useFeatureFlag';
import { useSyncedPref } from './useSyncedPref';

/**
 * The budget's spending flag definitions, in display order, and whether the
 * spending flags feature is switched on.
 */
export function useSpendingFlags() {
  const isEnabled = useFeatureFlag('spendingFlags');
  const [flagsPref, setFlagsPref] = useSyncedPref('spendingFlags');
  const flags = parseSpendingFlags(flagsPref);

  return {
    isEnabled,
    flags,
    setFlags: (newFlags: readonly SpendingFlag[]) =>
      setFlagsPref(serializeSpendingFlags(newFlags)),
  };
}
