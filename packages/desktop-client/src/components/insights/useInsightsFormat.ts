import { usePoundFormat } from '#hooks/usePoundFormat';

/** Money and change formatting shared by the insights pages. */
export function useInsightsFormat() {
  const formatMoney = usePoundFormat();

  // Whole pounds, for chart axes and other tight spots
  const formatShort = (value: number) =>
    formatMoney(Math.round(value / 100) * 100).replace(/[.,]00$/, '');

  // A change from the previous period, e.g. "▲ £84"
  const formatChange = (change: number) =>
    `${change > 0 ? '▲' : change < 0 ? '▼' : '•'} ${formatShort(Math.abs(change))}`;

  const formatPercent = (fraction: number) =>
    `${(fraction * 100).toFixed(1).replace(/\.0$/, '')}%`;

  return { formatMoney, formatShort, formatChange, formatPercent };
}
