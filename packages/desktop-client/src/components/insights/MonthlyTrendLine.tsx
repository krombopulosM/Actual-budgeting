import { useTranslation } from 'react-i18next';

import { theme } from '@actual-app/components/theme';
import type { MonthlySpending } from '@actual-app/core/shared/insights';
import * as monthUtils from '@actual-app/core/shared/months';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

import { useRechartsAnimation } from '#components/reports/chart-theme';
import { Container } from '#components/reports/Container';
import { useLocale } from '#hooks/useLocale';

import { ChartTooltip } from './ChartTooltip';
import { useInsightsFormat } from './useInsightsFormat';

type MonthlyTrendLineProps = {
  months: MonthlySpending[];
  average: number;
};

/** Monthly spending as a line, with the average as a dashed line. */
export function MonthlyTrendLine({ months, average }: MonthlyTrendLineProps) {
  const { t } = useTranslation();
  const locale = useLocale();
  const animationProps = useRechartsAnimation({ animationDuration: 400 });
  const { formatMoney, formatShort } = useInsightsFormat();

  const data = months.map(month => ({
    name: monthUtils.format(month.month, 'MMM yy', locale),
    total: month.total,
  }));

  return (
    <Container style={{ height: 220 }}>
      {(width, height) => (
        <LineChart
          width={width}
          height={height}
          data={data}
          margin={{ top: 16, right: 16, bottom: 0, left: 0 }}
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
            domain={[0, 'auto']}
          />
          <Tooltip
            isAnimationActive={false}
            content={<ChartTooltip formatValue={formatMoney} />}
          />
          <ReferenceLine
            y={average}
            stroke={theme.pageTextSubdued}
            strokeDasharray="6 4"
            label={{
              value: t('Average {{amount}}', { amount: formatShort(average) }),
              position: 'insideBottomRight',
              fill: theme.pageTextSubdued,
              fontSize: 11,
            }}
          />
          <Line
            type="monotone"
            dataKey="total"
            name={t('Spent')}
            stroke={theme.reportsBlue}
            strokeWidth={2}
            dot={{ r: 3, fill: theme.reportsBlue }}
            activeDot={{ r: 5 }}
            {...animationProps}
          />
        </LineChart>
      )}
    </Container>
  );
}
