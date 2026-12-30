import { useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';

import { Button } from '@actual-app/components/button';
import { useResponsive } from '@actual-app/components/hooks/useResponsive';
import { Input } from '@actual-app/components/input';
import { styles } from '@actual-app/components/styles';
import { Text } from '@actual-app/components/text';
import { theme } from '@actual-app/components/theme';
import { View } from '@actual-app/components/view';
import {
  filterByPeriod,
  getCapProgress,
  getFlagTotal,
  getMonthsPeriod,
  getPreviousPeriod,
  getSpendingByFlag,
  getTopCategories,
  getTopStores,
  getWhatIfSaving,
  LUXURY_TAG,
  parseFlagCaps,
  PERIOD_MONTH_OPTIONS,
  serializeFlagCaps,
  UNNECESSARY_TAG,
} from '@actual-app/core/shared/insights';
import type {
  InsightsPeriod,
  RankedSpending,
  Ranking,
} from '@actual-app/core/shared/insights';
import type { SpendingFlag } from '@actual-app/core/shared/spending-flags';

import { FinancialText } from '#components/FinancialText';
import { MobileBackButton } from '#components/mobile/MobileBackButton';
import { MIN_TAP_TARGET } from '#components/mobile/utils';
import { MobilePageHeader, Page } from '#components/Page';
import { LoadingIndicator } from '#components/reports/LoadingIndicator';
import { useNavigate } from '#hooks/useNavigate';
import { useSpendingFlags } from '#hooks/useSpendingFlags';
import { useSyncedPref } from '#hooks/useSyncedPref';

import { InsightsSection } from './InsightsSection';
import { PeriodSelector } from './PeriodSelector';
import { useInsightsData } from './useInsightsData';
import { useInsightsFormat } from './useInsightsFormat';
import { usePeriodSelection } from './usePeriodSelection';

const LONGEST_PERIOD_MONTHS = Math.max(...PERIOD_MONTH_OPTIONS);

type RankedListProps = {
  rows: RankedSpending[];
  emptyName: string;
  /** When given, each row shows what halving its spending would save. */
  whatIfPeriod?: InsightsPeriod;
};

function RankedList({ rows, emptyName, whatIfPeriod }: RankedListProps) {
  const { t } = useTranslation();
  const { formatMoney, formatShort } = useInsightsFormat();

  if (rows.length === 0) {
    return (
      <Text style={{ ...styles.smallText, color: theme.pageTextSubdued }}>
        <Trans>Nothing flagged in this period.</Trans>
      </Text>
    );
  }

  return (
    <View role="list">
      {rows.map((row, index) => {
        const saving = whatIfPeriod
          ? getWhatIfSaving(row.total, whatIfPeriod)
          : null;
        return (
          <View
            key={row.id ?? 'none'}
            role="listitem"
            style={{
              padding: '8px 0',
              gap: 2,
              flexShrink: 0,
              borderTop: index > 0 ? `1px solid ${theme.tableBorder}` : 0,
            }}
          >
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <FinancialText
                style={{ width: 20, color: theme.pageTextSubdued }}
              >
                {index + 1}
              </FinancialText>
              <Text style={{ ...styles.ellipsisText, flex: 1 }}>
                {row.name ?? emptyName}
              </Text>
              <FinancialText style={{ color: theme.pageTextSubdued }}>
                {t('×{{count}}', { count: row.count })}
              </FinancialText>
              <FinancialText style={{ minWidth: 76, textAlign: 'right' }}>
                {formatMoney(row.total)}
              </FinancialText>
            </View>
            {saving && saving.perMonth > 0 && (
              <Text
                style={{
                  ...styles.smallText,
                  paddingLeft: 28,
                  color: theme.pageTextSubdued,
                }}
              >
                {t(
                  'Cutting this by 50% saves {{perMonth}} a month / {{perYear}} a year',
                  {
                    perMonth: formatShort(saving.perMonth),
                    perYear: formatShort(saving.perYear),
                  },
                )}
              </Text>
            )}
          </View>
        );
      })}
    </View>
  );
}

type CapRowProps = {
  flag: SpendingFlag;
  spent: number;
  cap: number | undefined;
  onChangeCap: (cap: number | null) => void;
};

function CapRow({ flag, spent, cap, onChangeCap }: CapRowProps) {
  const { t } = useTranslation();
  const { formatMoney, formatShort } = useInsightsFormat();
  const progress = cap ? getCapProgress(spent, cap) : null;

  return (
    <View style={{ gap: 6, flexShrink: 0 }}>
      <View
        style={{
          flexDirection: 'row',
          flexWrap: 'wrap',
          alignItems: 'center',
          gap: 8,
        }}
      >
        <View
          style={{
            width: 10,
            height: 10,
            borderRadius: 5,
            backgroundColor: flag.color,
          }}
        />
        <Text style={{ flex: 1, minWidth: 100, fontWeight: 500 }}>
          {flag.name}
        </Text>
        <Text style={{ ...styles.smallText, color: theme.pageTextSubdued }}>
          {t('Monthly cap (£)')}
        </Text>
        <Input
          type="number"
          min={0}
          step="any"
          inputMode="decimal"
          aria-label={t('Monthly cap for {{flag}}', { flag: flag.name })}
          placeholder={t('None')}
          defaultValue={cap ? String(cap / 100) : ''}
          onUpdate={value => {
            const pounds = parseFloat(value);
            onChangeCap(
              Number.isFinite(pounds) && pounds > 0
                ? Math.round(pounds * 100)
                : null,
            );
          }}
          style={{ width: 96, minHeight: 36, textAlign: 'right' }}
        />
      </View>
      {progress ? (
        <>
          <View
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.min(100, Math.round(progress.fraction * 100))}
            aria-label={t('{{flag}} spending against its cap', {
              flag: flag.name,
            })}
            style={{
              height: 10,
              borderRadius: 5,
              overflow: 'hidden',
              backgroundColor: theme.tableBorder,
            }}
          >
            <View
              style={{
                width: `${Math.min(100, Math.max(0, progress.fraction * 100))}%`,
                height: '100%',
                borderRadius: 5,
                backgroundColor: progress.isOver
                  ? theme.reportsRed
                  : flag.color,
              }}
            />
          </View>
          <FinancialText
            style={{
              ...styles.smallText,
              color: progress.isOver ? theme.errorText : theme.pageTextSubdued,
            }}
          >
            {progress.isOver
              ? t('{{spent}} of {{cap}} this month, {{over}} over', {
                  spent: formatMoney(spent),
                  cap: formatShort(progress.cap),
                  over: formatMoney(-progress.remaining),
                })
              : t('{{spent}} of {{cap}} this month, {{left}} left', {
                  spent: formatMoney(spent),
                  cap: formatShort(progress.cap),
                  left: formatMoney(progress.remaining),
                })}
          </FinancialText>
        </>
      ) : (
        <FinancialText
          style={{ ...styles.smallText, color: theme.pageTextSubdued }}
        >
          {t('{{spent}} this month, no cap set', { spent: formatMoney(spent) })}
        </FinancialText>
      )}
    </View>
  );
}

export function WastedSpending() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { isNarrowWidth } = useResponsive();
  const { flags } = useSpendingFlags();
  const { formatMoney, formatChange } = useInsightsFormat();
  const { today, selection, setSelection, period } = usePeriodSelection(3);
  const [ranking, setRanking] = useState<Ranking>('total');
  const [capsPref, setCapsPref] = useSyncedPref('spendingFlagCaps');
  const caps = parseFlagCaps(capsPref);

  // Enough history for the longest period and the one before it
  const longestPeriod = getMonthsPeriod(LONGEST_PERIOD_MONTHS, today);
  const { transactions, categories, payees, isLoading } = useInsightsData({
    start: getPreviousPeriod(longestPeriod).start,
    end: longestPeriod.end,
  });

  const reportFlags = [UNNECESSARY_TAG, LUXURY_TAG].map(
    tag =>
      flags.find(flag => flag.tag === tag) ?? {
        tag,
        name: `#${tag}`,
        color: theme.reportsGray,
      },
  );

  const inPeriod = filterByPeriod(transactions, period);
  const thisMonth = filterByPeriod(transactions, getMonthsPeriod(1, today));
  const thisMonthByFlag = new Map(
    getSpendingByFlag(thisMonth, categories, flags).map(row => [
      row.tag,
      row.total,
    ]),
  );

  const columns = isNarrowWidth
    ? 'minmax(0, 1fr)'
    : 'repeat(2, minmax(0, 1fr))';

  return (
    <Page
      header={
        isNarrowWidth ? (
          <MobilePageHeader
            title={t('Wasted spending')}
            leftContent={
              <MobileBackButton onPress={() => void navigate('/insights')} />
            }
          />
        ) : (
          t('Wasted spending')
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
            <InsightsSection
              title={t('Totals')}
              description={t(
                'Each figure is compared with the same length of time before it.',
              )}
            >
              <View style={{ overflowX: 'auto' }}>
                <table
                  style={{
                    width: '100%',
                    borderCollapse: 'collapse',
                    ...styles.smallText,
                  }}
                >
                  <thead>
                    <tr>
                      <th
                        style={{ textAlign: 'left', padding: '4px 8px 4px 0' }}
                      >
                        <Trans>Flag</Trans>
                      </th>
                      {PERIOD_MONTH_OPTIONS.map(months => (
                        <th
                          key={months}
                          style={{
                            textAlign: 'right',
                            padding: '4px 0 4px 12px',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {months === 1
                            ? t('This month')
                            : t('{{count}} months', { count: months })}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {reportFlags.map(flag => (
                      <tr
                        key={flag.tag}
                        style={{ borderTop: `1px solid ${theme.tableBorder}` }}
                      >
                        <th
                          scope="row"
                          style={{
                            textAlign: 'left',
                            padding: '8px 8px 8px 0',
                            fontWeight: 500,
                          }}
                        >
                          {flag.name}
                        </th>
                        {PERIOD_MONTH_OPTIONS.map(months => {
                          const monthsPeriod = getMonthsPeriod(months, today);
                          const total = getFlagTotal(
                            filterByPeriod(transactions, monthsPeriod),
                            categories,
                            flags,
                            flag.tag,
                          );
                          const previousTotal = getFlagTotal(
                            filterByPeriod(
                              transactions,
                              getPreviousPeriod(monthsPeriod),
                            ),
                            categories,
                            flags,
                            flag.tag,
                          );
                          return (
                            <td
                              key={months}
                              style={{
                                textAlign: 'right',
                                padding: '8px 0 8px 12px',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              <FinancialText style={{ display: 'block' }}>
                                {formatMoney(total)}
                              </FinancialText>
                              <FinancialText
                                style={{
                                  display: 'block',
                                  color:
                                    total > previousTotal
                                      ? theme.errorText
                                      : total < previousTotal
                                        ? theme.noticeTextDark
                                        : theme.pageTextSubdued,
                                }}
                              >
                                {formatChange(total - previousTotal)}
                              </FinancialText>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </View>
            </InsightsSection>

            <InsightsSection
              title={t('Monthly caps')}
              description={t(
                'Set the most you want to spend on a flag each month.',
              )}
            >
              {flags.map(flag => (
                <CapRow
                  key={flag.tag}
                  flag={flag}
                  spent={thisMonthByFlag.get(flag.tag) ?? 0}
                  cap={caps[flag.tag]}
                  onChangeCap={cap => {
                    const { [flag.tag]: _removed, ...rest } = caps;
                    setCapsPref(
                      serializeFlagCaps(
                        cap === null ? rest : { ...rest, [flag.tag]: cap },
                      ),
                    );
                  }}
                />
              ))}
            </InsightsSection>

            <View
              style={{
                flexDirection: 'row',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                flexShrink: 0,
              }}
            >
              <PeriodSelector
                selection={selection}
                period={period}
                onChange={setSelection}
                allowCustom={false}
              />
              <View
                role="group"
                aria-label={t('Rank by')}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
              >
                <Text
                  style={{ ...styles.smallText, color: theme.pageTextSubdued }}
                >
                  <Trans>Rank by</Trans>
                </Text>
                {(['total', 'count'] as const).map(option => (
                  <Button
                    key={option}
                    variant="bare"
                    aria-pressed={ranking === option}
                    style={{
                      minHeight: MIN_TAP_TARGET,
                      padding: '0 12px',
                      borderRadius: 22,
                      fontWeight: ranking === option ? 600 : 400,
                      color:
                        ranking === option
                          ? theme.buttonPrimaryText
                          : theme.pageText,
                      backgroundColor:
                        ranking === option
                          ? theme.buttonPrimaryBackground
                          : undefined,
                    }}
                    onPress={() => setRanking(option)}
                  >
                    {option === 'total' ? t('Total') : t('Count')}
                  </Button>
                ))}
              </View>
            </View>

            {reportFlags.map(flag => (
              <View
                key={flag.tag}
                style={{
                  display: 'grid',
                  gridTemplateColumns: columns,
                  gap: 14,
                  alignItems: 'start',
                }}
              >
                <InsightsSection
                  title={t('Top stores: {{flag}}', { flag: flag.name })}
                >
                  <RankedList
                    rows={getTopStores(
                      inPeriod,
                      categories,
                      payees,
                      flags,
                      flag.tag,
                      ranking,
                    )}
                    emptyName={t('(No payee)')}
                    whatIfPeriod={period}
                  />
                </InsightsSection>
                <InsightsSection
                  title={t('Top categories: {{flag}}', { flag: flag.name })}
                >
                  <RankedList
                    rows={getTopCategories(
                      inPeriod,
                      categories,
                      flags,
                      flag.tag,
                      ranking,
                    )}
                    emptyName={t('Uncategorised')}
                  />
                </InsightsSection>
              </View>
            ))}
          </>
        )}
      </View>
    </Page>
  );
}
