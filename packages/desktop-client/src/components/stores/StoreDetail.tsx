import { useEffect, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { useParams } from 'react-router';

import { Button } from '@actual-app/components/button';
import { useResponsive } from '@actual-app/components/hooks/useResponsive';
import { styles } from '@actual-app/components/styles';
import { Text } from '@actual-app/components/text';
import { theme } from '@actual-app/components/theme';
import { View } from '@actual-app/components/view';
import {
  getMonthsPeriod,
  getPreviousPeriod,
  getSpendingTransactions,
} from '@actual-app/core/shared/insights';
import * as monthUtils from '@actual-app/core/shared/months';
import {
  getSpendingFlag,
  removeSpendingFlag,
} from '@actual-app/core/shared/spending-flags';
import { getStoreStats } from '@actual-app/core/shared/stores';

import { FinancialText } from '#components/FinancialText';
import { PayeeSpendingFlagRule } from '#components/flags/PayeeSpendingFlagRule';
import { InsightsFigure } from '#components/insights/InsightsFigure';
import { InsightsSection } from '#components/insights/InsightsSection';
import { MonthlyTotalBars } from '#components/insights/MonthlyTotalBars';
import { useInsightsData } from '#components/insights/useInsightsData';
import { useInsightsFormat } from '#components/insights/useInsightsFormat';
import { MobileBackButton } from '#components/mobile/MobileBackButton';
import { MobilePageHeader, Page } from '#components/Page';
import { LoadingIndicator } from '#components/reports/LoadingIndicator';
import { useLocale } from '#hooks/useLocale';
import { useNavigate } from '#hooks/useNavigate';
import { useSpendingFlags } from '#hooks/useSpendingFlags';
import { pushModal } from '#modals/modalsSlice';
import { useDispatch } from '#redux';

import {
  getPayeeCategoryRuleCategory,
  usePayeeCategoryRule,
} from './usePayeeCategoryRule';

const DETAIL_MONTHS = 12;
const MAX_ROWS = 200;

export function StoreDetail() {
  const { t } = useTranslation();
  const locale = useLocale();
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const { id: payeeId = '' } = useParams();
  const { isNarrowWidth } = useResponsive();
  const { flags } = useSpendingFlags();
  const { formatMoney } = useInsightsFormat();
  const { setPayeeCategoryRule } = usePayeeCategoryRule();
  const [ruleCategory, setRuleCategory] = useState<string | null>(null);

  useEffect(() => {
    let isCurrent = true;
    void getPayeeCategoryRuleCategory(payeeId).then(category => {
      if (isCurrent) {
        setRuleCategory(category);
      }
    });
    return () => {
      isCurrent = false;
    };
  }, [payeeId]);

  const period = getMonthsPeriod(DETAIL_MONTHS, monthUtils.currentDay());
  const { transactions, categories, payees, isLoading } = useInsightsData({
    start: getPreviousPeriod(period).start,
    end: period.end,
  });

  const storeTransactions = transactions.filter(
    transaction => transaction.payee === payeeId,
  );
  const [store] = getStoreStats(
    storeTransactions,
    categories,
    payees,
    flags,
    period,
  );
  const name =
    payees.find(payee => payee.id === payeeId)?.name ?? t('Unknown store');
  const categoryNames = new Map<string, string>(
    categories.map(category => [category.id, category.name]),
  );
  const rows = getSpendingTransactions(storeTransactions, categories)
    .filter(transaction => transaction.date >= period.start)
    .sort((a, b) => b.date.localeCompare(a.date));

  return (
    <Page
      header={
        isNarrowWidth ? (
          <MobilePageHeader
            title={name}
            leftContent={
              <MobileBackButton onPress={() => void navigate('/stores')} />
            }
          />
        ) : (
          name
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
                gridTemplateColumns: isNarrowWidth
                  ? 'repeat(2, minmax(0, 1fr))'
                  : 'repeat(4, minmax(0, 1fr))',
                gap: 10,
              }}
            >
              <InsightsFigure
                label={t('Last 12 months')}
                value={formatMoney(store?.total ?? 0)}
              />
              <InsightsFigure
                label={t('Visits')}
                value={String(store?.visits ?? 0)}
              />
              <InsightsFigure
                label={t('Average visit')}
                value={formatMoney(store?.average ?? 0)}
              />
              <InsightsFigure
                label={t('Last visit')}
                value={
                  store?.lastVisit
                    ? monthUtils.format(store.lastVisit, 'd MMM yyyy', locale)
                    : t('Never')
                }
              />
            </View>

            <InsightsSection title={t('Spending by month')}>
              <MonthlyTotalBars months={store?.monthly ?? []} />
            </InsightsSection>

            <InsightsSection
              title={t('Rules for this store')}
              description={t(
                'Each choice makes an ordinary rule that applies to new transactions.',
              )}
            >
              <Button
                variant="bare"
                style={{
                  minHeight: styles.mobileMinHeight,
                  justifyContent: 'space-between',
                  gap: 10,
                }}
                onPress={() =>
                  dispatch(
                    pushModal({
                      modal: {
                        name: 'category-autocomplete',
                        options: {
                          title: t('Always categorise as…'),
                          showNoneOption: true,
                          onSelect: async categoryId => {
                            await setPayeeCategoryRule(payeeId, categoryId);
                            setRuleCategory(categoryId);
                          },
                        },
                      },
                    }),
                  )
                }
              >
                <Text>
                  <Trans>Always categorise as…</Trans>
                </Text>
                <Text style={{ color: theme.pageTextSubdued }}>
                  {(ruleCategory && categoryNames.get(ruleCategory)) || (
                    <Trans>No category</Trans>
                  )}
                </Text>
              </Button>
              <PayeeSpendingFlagRule payeeId={payeeId} />
            </InsightsSection>

            <InsightsSection
              title={t('Transactions')}
              description={t('{{count}} in the last 12 months', {
                count: rows.length,
              })}
            >
              <View role="list">
                {rows.slice(0, MAX_ROWS).map(transaction => {
                  const flag = getSpendingFlag(transaction.notes, flags);
                  const notes = removeSpendingFlag(transaction.notes, flags);
                  return (
                    <View
                      key={transaction.id}
                      role="listitem"
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 10,
                        padding: '6px 0',
                        flexShrink: 0,
                        borderBottom: `1px solid ${theme.tableBorder}`,
                        ...styles.smallText,
                      }}
                    >
                      <FinancialText
                        style={{ color: theme.pageTextSubdued, width: 76 }}
                      >
                        {monthUtils.format(
                          transaction.date,
                          'd MMM yy',
                          locale,
                        )}
                      </FinancialText>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={styles.ellipsisText}>
                          {(transaction.category &&
                            categoryNames.get(transaction.category)) ||
                            t('Uncategorised')}
                        </Text>
                        {notes && (
                          <Text
                            style={{
                              ...styles.ellipsisText,
                              color: theme.pageTextSubdued,
                            }}
                          >
                            {notes}
                          </Text>
                        )}
                      </View>
                      {flag && (
                        <View
                          title={flag.name}
                          style={{
                            width: 10,
                            height: 10,
                            borderRadius: 5,
                            flexShrink: 0,
                            backgroundColor: flag.color,
                          }}
                        />
                      )}
                      <FinancialText>
                        {formatMoney(-transaction.amount)}
                      </FinancialText>
                    </View>
                  );
                })}
              </View>
              {rows.length > MAX_ROWS && (
                <Text
                  style={{ ...styles.smallText, color: theme.pageTextSubdued }}
                >
                  {t('Showing the latest {{count}}.', { count: MAX_ROWS })}
                </Text>
              )}
            </InsightsSection>
          </>
        )}
      </View>
    </Page>
  );
}
