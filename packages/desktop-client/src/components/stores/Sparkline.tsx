import { theme } from '@actual-app/components/theme';
import { Line, LineChart, YAxis } from 'recharts';

type SparklineProps = {
  /** Values oldest first. */
  values: number[];
  width?: number;
  height?: number;
};

/** A small trend line without axes; the surrounding text carries the numbers. */
export function Sparkline({ values, width = 72, height = 28 }: SparklineProps) {
  const data = values.map((value, index) => ({ index, value }));

  return (
    <LineChart
      width={width}
      height={height}
      data={data}
      margin={{ top: 3, right: 3, bottom: 3, left: 3 }}
      aria-hidden="true"
    >
      <YAxis hide domain={[0, 'dataMax']} />
      <Line
        type="monotone"
        dataKey="value"
        stroke={theme.reportsBlue}
        strokeWidth={1.5}
        dot={false}
        isAnimationActive={false}
      />
    </LineChart>
  );
}
