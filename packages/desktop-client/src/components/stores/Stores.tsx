import { useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';

import { Button } from '@actual-app/components/button';
import { useResponsive } from '@actual-app/components/hooks/useResponsive';
import { styles } from '@actual-app/components/styles';
import { Text } from '@actual-app/components/text';
import { theme } from '@actual-app/components/theme';
import { View } from '@actual-app/components/view';
import { getPreviousPeriod } from '@actual-app/core/shared/insights';
import * as monthUtils from '@actual-app/core/shared/months';
import {
  getMergeSuggestions,
  getStoreStats,
  sortStores,
  STORE_SORT_OPTIONS,
} from '@actual-app/core/shared/stores';
import type { StoreSort } from '@actual-app/core/shared/stores';

import { Link } from '#components/common/Link';
import { FinancialText } from '#components/FinancialText';
import { InsightsSection } from '#components/insights/InsightsSection';
import { PeriodSelector } from '#components/insights/PeriodSelector';
import { useInsightsData } from '#components/insights/useInsightsData';
import { useInsightsFormat } from '#components/insights/useInsightsFormat';
import { usePeriodSelection } from '#components/insights/usePeriodSelection';
import { MIN_TAP_TARGET } from '#components/mobile/utils';
import { Page } from '#components/Page';
import { LoadingIndicator } from '#components/reports/LoadingIndicator';
import { useLocale } from '#hooks/useLocale';
import { useNavigate } from '#hooks/useNavigate';
import { usePayees } from '#hooks/usePayees';
import { useSpendingFlags } from '#hooks/useSpendingFlags';

import { MergeSuggestions } from './MergeSuggestions';
import { PillButton } from './PillButton';
import { Sparkline } from './Sparkline';

export function Stores() {
  const { t } = useTranslation();
  const locale = useLocale();
  const navigate = useNavigate();
  const { isNarrowWidth } = useResponsive();
  const { flags } = useSpendingFlags();
  const { formatMoney, formatChange } = useInsightsFormat();
  const { selection, setSelection, period } = usePeriodSelection(3);
  const [sort, setSort] = useState<StoreSort>('total');

  const { transactions, categories, payees, isLoading } = useInsightsData({
    start: getPreviousPeriod(period).start,
    end: period.end,
  });
  const { data: payeeList = [] } = usePayees();

  const stores = sortStores(
    getStoreStats(transactions, categories, payees, flags, period),
    sort,
  );
  const visitsByPayee = new Map(
    stores.flatMap(store =>
      store.id === null ? [] : [[store.id, store.visits] as const],
    ),
  );
  const suggestions = getMergeSuggestions(
    payeeList
      .filter(payee => !payee.transfer_acct)
      .map(payee => ({ id: payee.id, name: payee.name })),
  );

  const sortLabels: Record<StoreSort, string> = {
    total: t('Total'),
    visits: t('Visits'),
    average: t('Average'),
    increase: t('Biggest increase'),
  };

  return (
    <Page header={t('Stores')} padding={0}>
      <View
        style={{
          gap: 14,
          padding: isNarrowWidth ? '12px 10px 24px' : '4px 20px 32px',
          flexShrink: 0,
        }}
      >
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
          <Link variant="internal" to="/payees" style={styles.smallText}>
            <Trans>Manage payees</Trans>
          </Link>
        </View>
        <View
          role="group"
          aria-label={t('Sort by')}
          style={{
            flexDirection: 'row',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: 4,
            flexShrink: 0,
          }}
        >
          <Text style={{ ...styles.smallText, color: theme.pageTextSubdued }}>
            <Trans>Sort by</Trans>
          </Text>
          {STORE_SORT_OPTIONS.map(option => (
            <PillButton
              key={option}
              isSelected={sort === option}
              onPress={() => setSort(option)}
            >
              {sortLabels[option]}
            </PillButton>
          ))}
        </View>

        {isLoading ? (
          <LoadingIndicator />
        ) : (
          <>
            <MergeSuggestions
              suggestions={suggestions}
              visitsByPayee={visitsByPayee}
            />
            <InsightsSection style={{ padding: '4px 16px' }}>
              {stores.length === 0 && (
                <Text
                  style={{ padding: '12px 0', color: theme.pageTextSubdued }}
                >
                  <Trans>No spending in this period.</Trans>
                </Text>
              )}
              <View role="list">
                {stores.map((store, index) => {
                  const flag = flags.find(
                    candidate => candidate.tag === store.dominantFlag,
                  );
                  const details = [
                    t('{{count}} visits', { count: store.visits }),
                    t('avg {{amount}}', { amount: formatMoney(store.average) }),
                    t('{{rate}} a week', {
                      rate: store.visitsPerWeek.toFixed(1),
                    }),
                    store.lastVisit &&
                      t('last {{date}}', {
                        date: monthUtils.format(
                          store.lastVisit,
                          'd MMM',
                          locale,
                        ),
                      }),
                  ].filter(Boolean);

                  return (
                    <View key={store.id ?? 'none'} role="listitem">
                      <Button
                        variant="bare"
                        isDisabled={store.id === null}
                        aria-label={store.name ?? t('(No payee)')}
                        style={{
                          minHeight: MIN_TAP_TARGET,
                          padding: '10px 0',
                          borderRadius: 0,
                          justifyContent: 'flex-start',
                          gap: 10,
                          color: theme.pageText,
                          borderTop:
                            index > 0 ? `1px solid ${theme.tableBorder}` : 0,
                        }}
                        onPress={() =>
                          store.id && void navigate(`/stores/${store.id}`)
                        }
                      >
                        <View
                          title={flag ? flag.name : t('Unflagged')}
                          style={{
                            width: 10,
                            height: 10,
                            borderRadius: 5,
                            flexShrink: 0,
                            backgroundColor: flag
                              ? flag.color
                              : theme.tableBorder,
                          }}
                        />
                        <View
                          style={{
                            flex: 1,
                            minWidth: 0,
                            gap: 2,
                            alignItems: 'flex-start',
                          }}
                        >
                          <Text
                            style={{
                              ...styles.ellipsisText,
                              maxWidth: '100%',
                              fontWeight: 500,
                            }}
                          >
                            {store.name ?? t('(No payee)')}
                          </Text>
                          <FinancialText
                            style={{
                              ...styles.smallText,
                              textAlign: 'left',
                              color: theme.pageTextSubdued,
                            }}
                          >
                            {details.join(' · ')}
                          </FinancialText>
                        </View>
                        {store.monthly.length > 1 && (
                          <Sparkline
                            values={store.monthly.map(month => month.total)}
                            width={isNarrowWidth ? 56 : 96}
                          />
                        )}
                        <View
                          style={{
                            alignItems: 'flex-end',
                            gap: 2,
                            minWidth: 76,
                          }}
                        >
                          <FinancialText style={{ fontWeight: 500 }}>
                            {formatMoney(store.total)}
                          </FinancialText>
                          <FinancialText
                            style={{
                              ...styles.smallText,
                              color:
                                store.increase > 0
                                  ? theme.errorText
                                  : store.increase < 0
                                    ? theme.noticeTextDark
                                    : theme.pageTextSubdued,
                            }}
                          >
                            {formatChange(store.increase)}
                          </FinancialText>
                        </View>
                      </Button>
                    </View>
                  );
                })}
              </View>
            </InsightsSection>
          </>
        )}
      </View>
    </Page>
  );
}
