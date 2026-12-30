import type { ReactNode } from 'react';
import { Navigate, Route, Routes } from 'react-router';

import { GroupTargets } from '#components/group-targets/GroupTargets';
import { RecurringPayments } from '#components/recurring/RecurringPayments';
import { StoreDetail } from '#components/stores/StoreDetail';
import { Stores } from '#components/stores/Stores';
import { useFeatureFlag } from '#hooks/useFeatureFlag';
import { useSpendingFlags } from '#hooks/useSpendingFlags';

import { Insights } from './Insights';
import { WastedSpending } from './WastedSpending';

/** The insights pages; with the feature off they lead back to the reports. */
export function InsightsRoutes() {
  const isInsightsEnabled = useFeatureFlag('insightsDashboard');
  const isWastedReportEnabled = useFeatureFlag('wastedSpendingReport');
  const { isEnabled: isFlagsEnabled } = useSpendingFlags();

  return (
    <Routes>
      <Route
        path="/"
        element={
          isInsightsEnabled ? <Insights /> : <Navigate to="/reports" replace />
        }
      />
      <Route
        path="/wasted"
        element={
          isWastedReportEnabled && isFlagsEnabled ? (
            <WastedSpending />
          ) : (
            <Navigate
              to={isInsightsEnabled ? '/insights' : '/reports'}
              replace
            />
          )
        }
      />
      <Route path="*" element={<Navigate to="/insights" replace />} />
    </Routes>
  );
}

type FlaggedRouteProps = {
  isEnabled: boolean;
  fallback: string;
  children: ReactNode;
};

function FlaggedRoute({ isEnabled, fallback, children }: FlaggedRouteProps) {
  return isEnabled ? children : <Navigate to={fallback} replace />;
}

/** The store list and store pages; with the feature off, the payees page. */
export function StoresRoutes() {
  const isEnabled = useFeatureFlag('storeBreakdown');

  return (
    <Routes>
      <Route
        path="/"
        element={
          <FlaggedRoute isEnabled={isEnabled} fallback="/payees">
            <Stores />
          </FlaggedRoute>
        }
      />
      <Route
        path="/:id"
        element={
          <FlaggedRoute isEnabled={isEnabled} fallback="/payees">
            <StoreDetail />
          </FlaggedRoute>
        }
      />
    </Routes>
  );
}

export function RecurringPaymentsRoute() {
  const isEnabled = useFeatureFlag('recurringPayments');

  return (
    <FlaggedRoute isEnabled={isEnabled} fallback="/schedules">
      <RecurringPayments />
    </FlaggedRoute>
  );
}

export function GroupTargetsRoute() {
  const isEnabled = useFeatureFlag('groupTargets');

  return (
    <FlaggedRoute isEnabled={isEnabled} fallback="/budget">
      <GroupTargets />
    </FlaggedRoute>
  );
}
