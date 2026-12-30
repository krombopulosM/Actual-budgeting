import { useMemo } from 'react';
import { Trans, useTranslation } from 'react-i18next';

import { Button } from '@actual-app/components/button';
import { useResponsive } from '@actual-app/components/hooks/useResponsive';
import { styles } from '@actual-app/components/styles';
import { Text } from '@actual-app/components/text';
import { theme } from '@actual-app/components/theme';
import { View } from '@actual-app/components/view';
import * as monthUtils from '@actual-app/core/shared/months';
import { q } from '@actual-app/core/shared/query';
import {
  detectRecurringPayments,
  RECURRING_LOOKBACK_MONTHS,
} from '@actual-app/core/shared/recurring';
import type {
  RecurringFrequency,
  RecurringPayment,
} from '@actual-app/core/shared/recurring';
import type { TransactionEntity } from '@actual-app/core/types/models';

import { FinancialText } from '#components/FinancialText';
import { InsightsFigure } from '#components/insights/InsightsFigure';
import { InsightsSection } from '#components/insights/InsightsSection';
import { useInsightsData } from '#components/insights/useInsightsData';
import { useInsightsFormat } from '#components/insights/useInsightsFormat';
import { MobileBackButton } from '#components/mobile/MobileBackButton';
import { MIN_TAP_TARGET } from '#components/mobile/utils';
import { MobilePageHeader, Page } from '#components/Page';
import { LoadingIndicator } from '#components/reports/LoadingIndicator';
import { useLocale } from '#hooks/useLocale';
import { useNavigate } from '#hooks/useNavigate';
import { useSchedules } from '#hooks/useSchedules';
import { pushModal } from '#modals/modalsSlice';
import { aqlQuery } from '#queries/aqlQuery';
import { useDispatch } from '#redux';

// Yearly payments need more than the 12 months the others are judged on
const HISTORY_MONTHS = 38;

export function RecurringPayments() {
  const { t } = useTranslation();
  const locale = useLocale();
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const { isNarrowWidth } = useResponsive();
  const { formatMoney } = useInsightsFormat();
  const today = monthUtils.currentDay();

  const { transactions, payees, isLoading } = useInsightsData({
    start: monthUtils.firstDayOfMonth(
      monthUtils.subMonths(today, HISTORY_MONTHS),
    ),
    end: today,
  });
  // The hook's effect needs the same query object on every render
  const schedulesQuery = useMemo(() => q('schedules').select('*'), []);
  const { schedules } = useSchedules({ query: schedulesQuery });
  const scheduledPayees = new Set(
    schedules.filter(schedule => !schedule.completed).map(s => s._payee),
  );

  const recurring = detectRecurringPayments(transactions, payees, today);
  const yearlyTotal = recurring.reduce((sum, row) => sum + row.yearlyCost, 0);

  const frequencyLabels: Record<RecurringFrequency, string> = {
    weekly: t('Weekly'),
    monthly: t('Monthly'),
    yearly: t('Yearly'),
  };

  async function onCreateSchedule(payment: RecurringPayment) {
    const { data } = await aqlQuery(
      q('transactions').filter({ id: payment.lastTransactionId }).select('*'),
    );
    const [transaction] = data as TransactionEntity[];
    if (!transaction) {
      return;
    }
    dispatch(
      pushModal({
        modal: {
          name: 'schedule-edit',
          options: { transaction, frequency: payment.frequency },
        },
      }),
    );
  }

  return (
    <Page
      header={
        isNarrowWidth ? (
          <MobilePageHeader
            title={t('Recurring payments')}
            leftContent={
              <MobileBackButton onPress={() => void navigate('/insights')} />
            }
          />
        ) : (
          t('Recurring payments')
        )
      }
      padding={0}
    >
      <View
        style={{
          gap: 14,
          padding: isNarrowWidth ? '12px 10px 24px' : '4px 20px 32px',
          flexShrink: 0,
        }}
      >
        {isLoading ? (
          <LoadingIndicator />
        ) : (
          <>
            <View
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                gap: 10,
                maxWidth: 520,
              }}
            >
              <InsightsFigure
                label={t('Recurring payments')}
                value={String(recurring.length)}
              />
              <InsightsFigure
                label={t('Cost a year')}
                value={formatMoney(yearlyTotal)}
              />
            </View>

            <InsightsSection
              title={t('Found in your transactions')}
              description={t(
                'Payees paid at least three times at regular intervals for similar amounts, looking back {{count}} months.',
                { count: RECURRING_LOOKBACK_MONTHS },
              )}
            >
              {recurring.length === 0 && (
                <Text style={{ color: theme.pageTextSubdued }}>
                  <Trans>No recurring payments found yet.</Trans>
                </Text>
              )}
              <View role="list">
                {recurring.map((payment, index) => (
                  <View
                    key={payment.payeeId}
                    role="listitem"
                    style={{
                      flexDirection: 'row',
                      flexWrap: 'wrap',
                      alignItems: 'center',
                      gap: 10,
                      padding: '10px 0',
                      flexShrink: 0,
                      borderTop:
                        index > 0 ? `1px solid ${theme.tableBorder}` : 0,
                    }}
                  >
                    <View style={{ flex: 1, minWidth: 170, gap: 2 }}>
                      <View
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 8,
                        }}
                      >
                        <Text
                          style={{ ...styles.ellipsisText, fontWeight: 500 }}
                        >
                          {payment.payeeName}
                        </Text>
                        {payment.hasPriceChange && (
                          <Text
                            style={{
                              ...styles.smallText,
                              flexShrink: 0,
                              padding: '1px 8px',
                              borderRadius: 10,
                              color: theme.warningText,
                              backgroundColor: theme.warningBackground,
                            }}
                          >
                            {t('Price change: was {{amount}}', {
                              amount: formatMoney(payment.typicalAmount),
                            })}
                          </Text>
                        )}
                      </View>
                      <FinancialText
                        style={{
                          ...styles.smallText,
                          textAlign: 'left',
                          color: theme.pageTextSubdued,
                        }}
                      >
                        {[
                          frequencyLabels[payment.frequency],
                          t('{{amount}} a year', {
                            amount: formatMoney(payment.yearlyCost),
                          }),
                          t('next {{date}}', {
                            date: monthUtils.format(
                              payment.nextDate,
                              'd MMM yyyy',
                              locale,
                            ),
                          }),
                        ].join(' · ')}
                      </FinancialText>
                    </View>
                    <FinancialText style={{ fontWeight: 500, minWidth: 70 }}>
                      {formatMoney(payment.latestAmount)}
                    </FinancialText>
                    {scheduledPayees.has(payment.payeeId) ? (
                      <Text
                        style={{
                          ...styles.smallText,
                          minWidth: 130,
                          textAlign: 'center',
                          color: theme.pageTextSubdued,
                        }}
                      >
                        <Trans>Has a schedule</Trans>
                      </Text>
                    ) : (
                      <Button
                        style={{ minHeight: MIN_TAP_TARGET, minWidth: 130 }}
                        aria-label={t('Create schedule for {{payee}}', {
                          payee: payment.payeeName,
                        })}
                        onPress={() => void onCreateSchedule(payment)}
                      >
                        <Trans>Create schedule</Trans>
                      </Button>
                    )}
                  </View>
                ))}
              </View>
            </InsightsSection>
          </>
        )}
      </View>
    </Page>
  );
}
