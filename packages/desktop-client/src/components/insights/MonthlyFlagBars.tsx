import { theme } from '@actual-app/components/theme';
import type { MonthlySpending } from '@actual-app/core/shared/insights';
import * as monthUtils from '@actual-app/core/shared/months';
import { Bar, BarChart, CartesianGrid, Tooltip, XAxis, YAxis } from 'recharts';

import { useRechartsAnimation } from '#components/reports/chart-theme';
import { Container } from '#components/reports/Container';
import { useLocale } from '#hooks/useLocale';

import { ChartTooltip } from './ChartTooltip';
import { useInsightsFormat } from './useInsightsFormat';

export type FlagSeries = {
  key: string;
  label: string;
  color: string;
};

type MonthlyFlagBarsProps = {
  months: MonthlySpending[];
  /** The flags to stack, bottom first; `unflagged` is a valid key. */
  series: FlagSeries[];
};

/** Monthly spending as stacked bars, one segment per flag. */
export function MonthlyFlagBars({ months, series }: MonthlyFlagBarsProps) {
  const locale = useLocale();
  const animationProps = useRechartsAnimation({ animationDuration: 400 });
  const { formatMoney, formatShort } = useInsightsFormat();

  const data = months.map(month => ({
    name: monthUtils.format(month.month, 'MMM yy', locale),
    ...Object.fromEntries(
      series.map(({ key }) => [
        key,
        key === 'unflagged' ? month.unflagged : (month.byFlag[key] ?? 0),
      ]),
    ),
  }));

  return (
    <Container style={{ height: 240 }}>
      {(width, height) => (
        <BarChart
          width={width}
          height={height}
          data={data}
          margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
          stackOffset="sign"
        >
          <CartesianGrid strokeDasharray="3 3" vertical={false} />
          <XAxis
            dataKey="name"
            tick={{ fill: theme.pageText, fontSize: 11 }}
            tickLine={false}
          />
          <YAxis
            width={52}
            tick={{ fill: theme.pageText, fontSize: 11 }}
            tickFormatter={formatShort}
            tickLine={false}
            axisLine={false}
          />
          <Tooltip
            cursor={{ fill: theme.tableRowBackgroundHover }}
            isAnimationActive={false}
            content={<ChartTooltip formatValue={formatMoney} showTotal />}
          />
          {series.map(({ key, label, color }) => (
            <Bar
              key={key}
              dataKey={key}
              name={label}
              stackId="flags"
              fill={color}
              maxBarSize={48}
              {...animationProps}
            />
          ))}
        </BarChart>
      )}
    </Container>
  );
}
