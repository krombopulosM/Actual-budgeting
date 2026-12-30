import type { ReactNode } from 'react';
import { Trans, useTranslation } from 'react-i18next';

import type { FeatureFlag } from '@actual-app/core/types/prefs';

import { Checkbox } from '#components/forms';
import { useFeatureFlag } from '#hooks/useFeatureFlag';
import { useSyncedPref } from '#hooks/useSyncedPref';

import { SettingsGroup } from './SettingsGroup';
import { SettingsRow } from './SettingsRow';

type AdditionalFeatureToggleProps = {
  flag: FeatureFlag;
  description?: ReactNode;
  children: ReactNode;
};

function AdditionalFeatureToggle({
  flag: flagName,
  description,
  children,
}: AdditionalFeatureToggleProps) {
  const enabled = useFeatureFlag(flagName);
  const [_, setFlagPref] = useSyncedPref(`flags.${flagName}`);
  const id = `settings-flag-${flagName}`;

  return (
    <SettingsRow
      htmlFor={id}
      title={children}
      description={description}
      control={
        <Checkbox
          id={id}
          checked={enabled}
          onChange={() => setFlagPref(String(!enabled))}
          style={{ marginRight: 0 }}
        />
      }
    />
  );
}

export function AdditionalFeatures() {
  const { t } = useTranslation();

  return (
    <SettingsGroup
      title={t('Additional features')}
      description={t(
        'Features added on top of Actual. Each one can be switched off here, and the budget file stays compatible with the standard app either way.',
      )}
    >
      <AdditionalFeatureToggle
        flag="bankStatementImport"
        description={
          <Trans>
            Recognise Barclays CSV exports and Yonder PDF statements when
            importing and convert them automatically.
          </Trans>
        }
      >
        <Trans>Bank statement converters</Trans>
      </AdditionalFeatureToggle>
      <AdditionalFeatureToggle
        flag="mobileImport"
        description={
          <Trans>Import statement files from the mobile account screen.</Trans>
        }
      >
        <Trans>Import on mobile</Trans>
      </AdditionalFeatureToggle>
      <AdditionalFeatureToggle
        flag="mobileTabBar"
        description={
          <Trans>
            Home, Spending, quick add, Stores and Budget tabs on mobile.
          </Trans>
        }
      >
        <Trans>Simplified mobile tab bar</Trans>
      </AdditionalFeatureToggle>
      <AdditionalFeatureToggle
        flag="quickAddTransaction"
        description={
          <Trans>
            Add a transaction from an amount keypad with payee suggestions.
          </Trans>
        }
      >
        <Trans>Quick add</Trans>
      </AdditionalFeatureToggle>
      <AdditionalFeatureToggle
        flag="transactionSwipeActions"
        description={
          <Trans>
            Swipe a transaction right to categorise it, or left to flag or
            delete it.
          </Trans>
        }
      >
        <Trans>Swipe actions on mobile transactions</Trans>
      </AdditionalFeatureToggle>
      <AdditionalFeatureToggle
        flag="spendingFlags"
        description={
          <Trans>
            Mark transactions as Essential, Luxury, Unnecessary or a flag of
            your own. Flags are saved as a tag in the transaction's notes.
          </Trans>
        }
      >
        <Trans>Spending flags</Trans>
      </AdditionalFeatureToggle>
      <AdditionalFeatureToggle
        flag="insightsDashboard"
        description={
          <Trans>
            A dashboard of spending, income and savings with charts. It is the
            Home tab on mobile and has its own sidebar entry on desktop.
          </Trans>
        }
      >
        <Trans>Insights dashboard</Trans>
      </AdditionalFeatureToggle>
      <AdditionalFeatureToggle
        flag="wastedSpendingReport"
        description={
          <Trans>
            Totals, top stores and monthly caps for spending flagged Unnecessary
            or Luxury. Needs spending flags.
          </Trans>
        }
      >
        <Trans>Wasted spending report</Trans>
      </AdditionalFeatureToggle>
      <AdditionalFeatureToggle
        flag="storeBreakdown"
        description={
          <Trans>
            Spending by store with visits, averages and trends, a page for each
            store, and suggestions for merging duplicate payees. It is the
            Stores tab on mobile.
          </Trans>
        }
      >
        <Trans>Store breakdown</Trans>
      </AdditionalFeatureToggle>
      <AdditionalFeatureToggle
        flag="recurringPayments"
        description={
          <Trans>
            Finds subscriptions and other regular payments in your transactions,
            with their yearly cost and a button to create a schedule.
          </Trans>
        }
      >
        <Trans>Recurring payments</Trans>
      </AdditionalFeatureToggle>
      <AdditionalFeatureToggle
        flag="groupTargets"
        description={
          <Trans>
            A read-only page comparing this month's totals and category targets
            with people who have shared their budget with you. It never shows
            payees, notes or transactions.
          </Trans>
        }
      >
        <Trans>Group targets</Trans>
      </AdditionalFeatureToggle>
    </SettingsGroup>
  );
}
