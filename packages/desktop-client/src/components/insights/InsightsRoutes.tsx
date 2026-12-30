import { Navigate, Route, Routes } from 'react-router';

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
