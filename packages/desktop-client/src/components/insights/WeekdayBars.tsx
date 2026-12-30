import { useTranslation } from 'react-i18next';

import { theme } from '@actual-app/components/theme';
import { Bar, BarChart, CartesianGrid, Tooltip, XAxis, YAxis } from 'recharts';

import { useRechartsAnimation } from '#components/reports/chart-theme';
import { Container } from '#components/reports/Container';

import { ChartTooltip } from './ChartTooltip';
import { useInsightsFormat } from './useInsightsFormat';

type WeekdayBarsProps = {
  /** Spending totals for Monday to Sunday. */
  totals: number[];
};

export function WeekdayBars({ totals }: WeekdayBarsProps) {
  const { t } = useTranslation();
  const animationProps = useRechartsAnimation({ animationDuration: 400 });
  const { formatMoney, formatShort } = useInsightsFormat();

  const weekdays = [
    t('Mon'),
    t('Tue'),
    t('Wed'),
    t('Thu'),
    t('Fri'),
    t('Sat'),
    t('Sun'),
  ];
  const data = weekdays.map((name, index) => ({
    name,
    total: totals[index] ?? 0,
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
