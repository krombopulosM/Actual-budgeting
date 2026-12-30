import { useTranslation } from 'react-i18next';

import { theme } from '@actual-app/components/theme';
import * as monthUtils from '@actual-app/core/shared/months';
import { Bar, BarChart, CartesianGrid, Tooltip, XAxis, YAxis } from 'recharts';

import { useRechartsAnimation } from '#components/reports/chart-theme';
import { Container } from '#components/reports/Container';
import { useLocale } from '#hooks/useLocale';

import { ChartTooltip } from './ChartTooltip';
import { useInsightsFormat } from './useInsightsFormat';

type MonthlyTotalBarsProps = {
  /** Spending totals, oldest month first. */
  months: Array<{ month: string; total: number }>;
};

export function MonthlyTotalBars({ months }: MonthlyTotalBarsProps) {
  const { t } = useTranslation();
  const locale = useLocale();
  const animationProps = useRechartsAnimation({ animationDuration: 400 });
  const { formatMoney, formatShort } = useInsightsFormat();

  const data = months.map(({ month, total }) => ({
    name: monthUtils.format(month, 'MMM yy', locale),
    total,
  }));

  return (
    <Container style={{ height: 200 }}>
      {(width, height) => (
        <BarChart
          width={width}
          height={height}
          data={data}
          margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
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
            content={<ChartTooltip formatValue={formatMoney} />}
          />
          <Bar
            dataKey="total"
            name={t('Spent')}
            fill={theme.reportsBlue}
            radius={[4, 4, 0, 0]}
            maxBarSize={48}
            {...animationProps}
          />
        </BarChart>
      )}
    </Container>
  );
}
