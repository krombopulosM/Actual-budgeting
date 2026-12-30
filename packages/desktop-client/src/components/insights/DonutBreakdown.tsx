import { Trans } from 'react-i18next';

import { Button } from '@actual-app/components/button';
import { styles } from '@actual-app/components/styles';
import { Text } from '@actual-app/components/text';
import { theme } from '@actual-app/components/theme';
import { View } from '@actual-app/components/view';
import { Cell, Pie, PieChart } from 'recharts';

import { FinancialText } from '#components/FinancialText';
import { useRechartsAnimation } from '#components/reports/chart-theme';
import { Container } from '#components/reports/Container';

import { useInsightsFormat } from './useInsightsFormat';

export type DonutItem = {
  key: string;
  label: string;
  color: string;
  total: number;
  count: number;
};

type DonutBreakdownProps = {
  items: DonutItem[];
  selectedKey?: string | null;
  /** When given, slices and legend rows can be pressed to select an item. */
  onSelect?: (key: string | null) => void;
};

/**
 * A donut of spending with a legend that carries the numbers. Items without
 * positive spending (e.g. a category with more refunds than purchases) can't
 * be drawn as a slice, so they only appear in the legend.
 */
export function DonutBreakdown({
  items,
  selectedKey = null,
  onSelect,
}: DonutBreakdownProps) {
  const animationProps = useRechartsAnimation({ animationDuration: 400 });
  const { formatMoney, formatPercent } = useInsightsFormat();

  const visibleItems = items.filter(item => item.total !== 0 || item.count > 0);
  const slices = visibleItems.filter(item => item.total > 0);
  const sliceTotal = slices.reduce((sum, item) => sum + item.total, 0);
  const total = visibleItems.reduce((sum, item) => sum + item.total, 0);

  if (visibleItems.length === 0) {
    return (
      <Text style={{ color: theme.pageTextSubdued }}>
        <Trans>No spending in this period.</Trans>
      </Text>
    );
  }

  const toggle = (key: string) => onSelect?.(key === selectedKey ? null : key);

  return (
    <View
      style={{
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: 16,
      }}
    >
      <View style={{ flex: '1 1 200px', maxWidth: 260, position: 'relative' }}>
        <Container style={{ height: 200 }}>
          {(width, height) => (
            <PieChart width={width} height={height} accessibilityLayer={false}>
              <Pie
                data={slices}
                dataKey="total"
                nameKey="label"
                innerRadius="62%"
                outerRadius="100%"
                paddingAngle={slices.length > 1 ? 1 : 0}
                stroke="none"
                startAngle={90}
                endAngle={-270}
                onClick={(_, index) =>
                  slices[index] && toggle(slices[index].key)
                }
                style={{ cursor: onSelect ? 'pointer' : undefined }}
                {...animationProps}
              >
                {slices.map(item => (
                  <Cell
                    key={item.key}
                    fill={item.color}
                    opacity={
                      selectedKey === null || selectedKey === item.key
                        ? 1
                        : 0.35
                    }
                  />
                ))}
              </Pie>
            </PieChart>
          )}
        </Container>
        <View
          style={{
            position: 'absolute',
            inset: 0,
            alignItems: 'center',
            justifyContent: 'center',
            pointerEvents: 'none',
          }}
        >
          <Text style={{ ...styles.smallText, color: theme.pageTextSubdued }}>
            <Trans>Total</Trans>
          </Text>
          <FinancialText style={{ fontSize: 17, fontWeight: 600 }}>
            {formatMoney(total)}
          </FinancialText>
        </View>
      </View>
      <View style={{ flex: '2 1 220px', minWidth: 0 }}>
        {visibleItems.map(item => {
          const row = (
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 8,
                flex: 1,
                minWidth: 0,
              }}
            >
              <View
                style={{
                  width: 10,
                  height: 10,
                  borderRadius: 5,
                  flexShrink: 0,
                  backgroundColor: item.color,
                }}
              />
              <Text
                style={{
                  ...styles.ellipsisText,
                  flex: 1,
                  textAlign: 'left',
                  fontWeight: selectedKey === item.key ? 600 : 400,
                }}
              >
                {item.label}
              </Text>
              <FinancialText style={{ color: theme.pageTextSubdued }}>
                {item.total > 0 && sliceTotal > 0
                  ? formatPercent(item.total / sliceTotal)
                  : ''}
              </FinancialText>
              <FinancialText style={{ minWidth: 76, textAlign: 'right' }}>
                {formatMoney(item.total)}
              </FinancialText>
            </View>
          );

          return onSelect ? (
            <Button
              key={item.key}
              variant="bare"
              aria-pressed={selectedKey === item.key}
              style={{ minHeight: 36, padding: '0 6px' }}
              onPress={() => toggle(item.key)}
            >
              {row}
            </Button>
          ) : (
            <View
              key={item.key}
              style={{ minHeight: 30, padding: '0 6px', flexDirection: 'row' }}
            >
              {row}
            </View>
          );
        })}
      </View>
    </View>
  );
}
