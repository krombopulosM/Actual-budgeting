import { useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';

import { useResponsive } from '@actual-app/components/hooks/useResponsive';
import { styles } from '@actual-app/components/styles';
import { Text } from '@actual-app/components/text';
import { theme } from '@actual-app/components/theme';
import { View } from '@actual-app/components/view';
import {
  filterByPeriod,
  getAverageMonthlySpending,
  getDailySpending,
  getMonthlySpending,
  getMonthsPeriod,
  getPeriodMonths,
  getPreviousPeriod,
  getSpendingByCategory,
  getSpendingByFlag,
  getSpendingTransactions,
  getWeekdaySpending,
  summarise,
} from '@actual-app/core/shared/insights';
import * as monthUtils from '@actual-app/core/shared/months';
import { UNFLAGGED_LABEL } from '@actual-app/core/shared/spending-flags';

import { Link } from '#components/common/Link';
import { FinancialText } from '#components/FinancialText';
import { Page } from '#components/Page';
import { getColorScale } from '#components/reports/chart-theme';
import { LoadingIndicator } from '#components/reports/LoadingIndicator';
import { useFeatureFlag } from '#hooks/useFeatureFlag';
import { useLocale } from '#hooks/useLocale';
import { useSpendingFlags } from '#hooks/useSpendingFlags';

import { DonutBreakdown } from './DonutBreakdown';
import type { DonutItem } from './DonutBreakdown';
import { InsightsFigure } from './InsightsFigure';
import { InsightsSection } from './InsightsSection';
import { MonthlyFlagBars } from './MonthlyFlagBars';
import { MonthlyTrendLine } from './MonthlyTrendLine';
import { PeriodSelector } from './PeriodSelector';
import { SpendingHeatMap } from './SpendingHeatMap';
import { useInsightsData } from './useInsightsData';
import { useInsightsFormat } from './useInsightsFormat';
import { usePeriodSelection } from './usePeriodSelection';
import { WeekdayBars } from './WeekdayBars';

// The monthly charts always show at least this many months
const MIN_CHART_MONTHS = 6;
const MAX_DRILL_DOWN_ROWS = 100;
const UNCATEGORISED_KEY = 'uncategorised';
const UNFLAGGED_KEY = 'unflagged';

export function Insights() {
  const { t } = useTranslation();
  const locale = useLocale();
  const { isNarrowWidth } = useResponsive();
  const isWastedReportEnabled = useFeatureFlag('wastedSpendingReport');
  const isStoresEnabled = useFeatureFlag('storeBreakdown');
  const isRecurringEnabled = useFeatureFlag('recurringPayments');
  const isGroupTargetsEnabled = useFeatureFlag('groupTargets');
  const { isEnabled: isFlagsEnabled, flags } = useSpendingFlags();
  const { formatMoney, formatChange, formatPercent } = useInsightsFormat();
  const { selection, setSelection, period } = usePeriodSelection(1);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);

  const previousPeriod = getPreviousPeriod(period);
  const chartPeriod =
    getPeriodMonths(period).length >= MIN_CHART_MONTHS
      ? period
      : getMonthsPeriod(MIN_CHART_MONTHS, period.end);
  const { transactions, categories, payees, isLoading } = useInsightsData({
    start:
      previousPeriod.start < chartPeriod.start
        ? previousPeriod.start
        : chartPeriod.start,
    end: period.end,
  });

  const current = filterByPeriod(transactions, period);
  const summary = summarise(current, categories, flags);
  const previousSummary = summarise(
    filterByPeriod(transactions, previousPeriod),
    categories,
    flags,
  );

  const colors = getColorScale('qualitative');
  const categoryItems: DonutItem[] = getSpendingByCategory(
    current,
    categories,
  ).map((row, index) => ({
    key: row.id ?? UNCATEGORISED_KEY,
    label: row.name ?? t('Uncategorised'),
    color: row.id === null ? theme.reportsGray : colors[index % colors.length],
    total: row.total,
    count: row.count,
  }));

  const flagItems: DonutItem[] = getSpendingByFlag(
    current,
    categories,
    flags,
  ).map(row => {
    const flag = flags.find(candidate => candidate.tag === row.tag);
    return {
      key: row.tag ?? UNFLAGGED_KEY,
      label: flag?.name ?? t(UNFLAGGED_LABEL),
      color: flag?.color ?? theme.reportsGray,
      total: row.total,
      count: row.count,
    };
  });

  const months = getMonthlySpending(
    transactions,
    categories,
    flags,
    chartPeriod,
  );
  const flagSeries = [
    ...flags.map(flag => ({
      key: flag.tag,
      label: flag.name,
      color: flag.color,
    })),
    { key: UNFLAGGED_KEY, label: t(UNFLAGGED_LABEL), color: theme.reportsGray },
  ];

  const payeeNames = new Map(payees.map(payee => [payee.id, payee.name]));
  const selectedCategoryItem = categoryItems.find(
    item => item.key === selectedCategory,
  );
  const drillDown = selectedCategoryItem
    ? getSpendingTransactions(current, categories)
        .filter(
          transaction =>
            (transaction.category ?? UNCATEGORISED_KEY) === selectedCategory,
        )
        .sort((a, b) => b.date.localeCompare(a.date))
    : [];

  const figureColumns = isNarrowWidth
    ? 'repeat(2, minmax(0, 1fr))'
    : 'repeat(5, minmax(0, 1fr))';
  const chartColumns = isNarrowWidth
    ? 'minmax(0, 1fr)'
    : 'repeat(2, minmax(0, 1fr))';

  return (
    <Page header={t('Insights')} padding={0}>
      <View
        style={{
          position: 'sticky',
          top: 0,
          zIndex: 1,
          flexShrink: 0,
          padding: isNarrowWidth ? '8px 10px' : '8px 20px',
          backgroundColor: theme.pageBackground,
          borderBottom: `1px solid ${theme.tableBorder}`,
        }}
      >
        <PeriodSelector
          selection={selection}
          period={period}
          onChange={setSelection}
        />
      </View>

      <View
        style={{
          gap: 14,
          padding: isNarrowWidth ? '12px 10px 24px' : '16px 20px 32px',
          flexShrink: 0,
        }}
      >
        <View
          style={{
            flexDirection: 'row',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            gap: 8,
            ...styles.smallText,
            color: theme.pageTextSubdued,
          }}
        >
          <Text>
            {t('{{start}} to {{end}}, compared with the {{length}} before', {
              start: monthUtils.format(period.start, 'd MMM yyyy', locale),
              end: monthUtils.format(period.end, 'd MMM yyyy', locale),
              length:
                selection.type === 'months'
                  ? selection.months === 1
                    ? t('month')
                    : t('{{count}} months', { count: selection.months })
                  : t('same number of days'),
            })}
          </Text>
          <View
            style={{ flexDirection: 'row', flexWrap: 'wrap', gap: '6px 16px' }}
          >
            {isWastedReportEnabled && isFlagsEnabled && (
              <Link variant="internal" to="/insights/wasted">
                <Trans>Wasted spending report</Trans>
              </Link>
            )}
            {isStoresEnabled && (
              <Link variant="internal" to="/stores">
                <Trans>Stores</Trans>
              </Link>
            )}
            {isRecurringEnabled && (
              <Link variant="internal" to="/recurring">
                <Trans>Recurring payments</Trans>
              </Link>
            )}
            {isGroupTargetsEnabled && (
              <Link variant="internal" to="/group-targets">
                <Trans>Group targets</Trans>
              </Link>
            )}
            <Link variant="internal" to="/reports">
              <Trans>All reports</Trans>
            </Link>
          </View>
        </View>

        {isLoading ? (
          <LoadingIndicator />
        ) : (
          <>
            <View
              style={{
                display: 'grid',
                gridTemplateColumns: figureColumns,
                gap: 10,
              }}
            >
              <InsightsFigure
                label={t('Spent')}
                value={formatMoney(summary.spent)}
                change={formatChange(summary.spent - previousSummary.spent)}
                changeTone={
                  summary.spent > previousSummary.spent
                    ? 'bad'
                    : summary.spent < previousSummary.spent
                      ? 'good'
                      : 'neutral'
                }
              />
              <InsightsFigure
                label={t('Earned')}
                value={formatMoney(summary.earned)}
                change={formatChange(summary.earned - previousSummary.earned)}
                changeTone={
                  summary.earned > previousSummary.earned
                    ? 'good'
                    : summary.earned < previousSummary.earned
                      ? 'bad'
                      : 'neutral'
                }
              />
              <InsightsFigure
                label={t('Saved')}
                value={formatMoney(summary.saved)}
                change={formatChange(summary.saved - previousSummary.saved)}
                changeTone={
                  summary.saved > previousSummary.saved
                    ? 'good'
                    : summary.saved < previousSummary.saved
                      ? 'bad'
                      : 'neutral'
                }
              />
              {isFlagsEnabled && (
                <>
                  <InsightsFigure
                    label={t('Wasted')}
                    value={formatMoney(summary.wasted)}
                    change={formatChange(
                      summary.wasted - previousSummary.wasted,
                    )}
                    changeTone={
                      summary.wasted > previousSummary.wasted
                        ? 'bad'
                        : summary.wasted < previousSummary.wasted
                          ? 'good'
                          : 'neutral'
                    }
                  />
                  <InsightsFigure
                    label={t('Luxury share')}
                    value={formatPercent(summary.luxuryShare)}
                    change={t('{{arrow}} {{points}} pts', {
                      arrow:
                        summary.luxuryShare > previousSummary.luxuryShare
                          ? '▲'
                          : summary.luxuryShare < previousSummary.luxuryShare
                            ? '▼'
                            : '•',
                      points: Math.abs(
                        (summary.luxuryShare - previousSummary.luxuryShare) *
                          100,
                      ).toFixed(1),
                    })}
                    changeTone={
                      summary.luxuryShare > previousSummary.luxuryShare
                        ? 'bad'
                        : summary.luxuryShare < previousSummary.luxuryShare
                          ? 'good'
                          : 'neutral'
                    }
                  />
                </>
              )}
            </View>

            <View
              style={{
                display: 'grid',
                gridTemplateColumns: chartColumns,
                gap: 14,
                alignItems: 'start',
              }}
            >
              <InsightsSection
                title={t('Spending by category')}
                description={t('Select a category to see its transactions.')}
              >
                <DonutBreakdown
                  items={categoryItems}
                  selectedKey={selectedCategoryItem?.key ?? null}
                  onSelect={setSelectedCategory}
                />
                {selectedCategoryItem && (
                  <View
                    aria-label={t('{{category}} transactions', {
                      category: selectedCategoryItem.label,
                    })}
                    style={{
                      borderTop: `1px solid ${theme.tableBorder}`,
                      paddingTop: 8,
                      maxHeight: 320,
                      overflowY: 'auto',
                    }}
                  >
                    <Text style={{ fontWeight: 600, marginBottom: 4 }}>
                      {t('{{category}}: {{count}} transactions', {
                        category: selectedCategoryItem.label,
                        count: drillDown.length,
                      })}
                    </Text>
                    {drillDown
                      .slice(0, MAX_DRILL_DOWN_ROWS)
                      .map(transaction => (
                        <View
                          key={transaction.id}
                          style={{
                            flexDirection: 'row',
                            gap: 10,
                            padding: '6px 0',
                            flexShrink: 0,
                            borderBottom: `1px solid ${theme.tableBorder}`,
                            ...styles.smallText,
                          }}
                        >
                          <FinancialText
                            style={{ color: theme.pageTextSubdued, width: 64 }}
                          >
                            {monthUtils.format(
                              transaction.date,
                              'd MMM',
                              locale,
                            )}
                          </FinancialText>
                          <Text style={{ ...styles.ellipsisText, flex: 1 }}>
                            {(transaction.payee &&
                              payeeNames.get(transaction.payee)) ||
                              t('(No payee)')}
                          </Text>
                          <FinancialText>
                            {formatMoney(-transaction.amount)}
                          </FinancialText>
                        </View>
                      ))}
                    {drillDown.length > MAX_DRILL_DOWN_ROWS && (
                      <Text
                        style={{
                          ...styles.smallText,
                          color: theme.pageTextSubdued,
                          paddingTop: 6,
                        }}
                      >
                        {t('Showing the latest {{count}}.', {
                          count: MAX_DRILL_DOWN_ROWS,
                        })}
                      </Text>
                    )}
                  </View>
                )}
              </InsightsSection>

              {isFlagsEnabled && (
                <InsightsSection title={t('Spending by flag')}>
                  <DonutBreakdown items={flagItems} />
                </InsightsSection>
              )}

              {isFlagsEnabled && (
                <InsightsSection title={t('Monthly spending by flag')}>
                  <MonthlyFlagBars months={months} series={flagSeries} />
                </InsightsSection>
              )}

              <InsightsSection title={t('Monthly trend')}>
                <MonthlyTrendLine
                  months={months}
                  average={getAverageMonthlySpending(months)}
                />
              </InsightsSection>

              <InsightsSection title={t('Daily spending')}>
                <SpendingHeatMap
                  days={getDailySpending(current, categories, period)}
                />
              </InsightsSection>

              <InsightsSection title={t('Spending by weekday')}>
                <WeekdayBars totals={getWeekdaySpending(current, categories)} />
              </InsightsSection>
            </View>
          </>
        )}
      </View>
    </Page>
  );
}
