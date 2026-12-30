import type { FeatureFlag } from '@actual-app/core/types/prefs';

import { useSyncedPref } from './useSyncedPref';

const DEFAULT_FEATURE_FLAG_STATE: Record<FeatureFlag, boolean> = {
  newSidebarUI: false,
  goalTemplatesEnabled: false,
  goalTemplatesUIEnabled: false,
  actionTemplating: false,
  formulaMode: false,
  currency: false,
  balanceForecastReport: false,
  customThemes: false,
  budgetAnalysisReport: false,
  sankeyReport: false,
  mobileCalculator: false,
  monteCarloReport: false,
  bankStatementImport: true,
  mobileImport: true,
  mobileTabBar: true,
  quickAddTransaction: true,
  transactionSwipeActions: true,
  spendingFlags: true,
  insightsDashboard: true,
  wastedSpendingReport: true,
  storeBreakdown: true,
  recurringPayments: true,
  groupTargets: true,
};

export function useFeatureFlag(name: FeatureFlag): boolean {
  const [value] = useSyncedPref(`flags.${name}`);

  return value === undefined
    ? DEFAULT_FEATURE_FLAG_STATE[name] || false
    : String(value) === 'true';
}
