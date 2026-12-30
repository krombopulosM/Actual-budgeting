import { Trans } from 'react-i18next';

import { styles } from '@actual-app/components/styles';
import { Text } from '@actual-app/components/text';
import { theme } from '@actual-app/components/theme';
import { View } from '@actual-app/components/view';

import { FinancialText } from '#components/FinancialText';

type ChartTooltipProps = {
  formatValue: (value: number) => string;
  showTotal?: boolean;
  // Supplied by recharts
  active?: boolean;
  label?: string | number;
  payload?: ReadonlyArray<{
    name?: string | number;
    value?: number | string;
    color?: string;
  }>;
};

/** The tooltip shared by the insights charts. */
export function ChartTooltip({
  formatValue,
  showTotal = false,
  active,
  label,
  payload,
}: ChartTooltipProps) {
  if (!active || !payload || payload.length === 0) {
    return null;
  }

  const rows = payload
    .map(item => ({
      name: String(item.name ?? ''),
      value: Number(item.value ?? 0),
      color: item.color,
    }))
    .filter(row => !showTotal || row.value !== 0);
  const total = rows.reduce((sum, row) => sum + row.value, 0);

  return (
    <View
      style={{
        ...styles.tooltip,
        ...styles.smallText,
        padding: 10,
        gap: 4,
        borderRadius: 6,
        color: theme.menuItemText,
        backgroundColor: theme.menuBackground,
      }}
    >
      <Text style={{ fontWeight: 600 }}>{label}</Text>
      {rows.map(row => (
        <View
          key={row.name}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}
        >
          {row.color && (
            <View
              style={{
                width: 8,
                height: 8,
                borderRadius: 4,
                backgroundColor: row.color,
              }}
            />
          )}
          <Text style={{ flex: 1 }}>{row.name}</Text>
          <FinancialText style={{ marginLeft: 12 }}>
            {formatValue(row.value)}
          </FinancialText>
        </View>
      ))}
      {showTotal && rows.length > 1 && (
        <View style={{ flexDirection: 'row', gap: 6, fontWeight: 600 }}>
          <Text style={{ flex: 1 }}>
            <Trans>Total</Trans>
          </Text>
          <FinancialText style={{ marginLeft: 12 }}>
            {formatValue(total)}
          </FinancialText>
        </View>
      )}
    </View>
  );
}
