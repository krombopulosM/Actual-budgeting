import type { IntegerAmount } from '@actual-app/core/shared/util';

import { useFormat } from './useFormat';

/**
 * Formats an integer amount as money for the additional features. When the
 * budget has no currency configured, amounts are shown in pounds.
 */
export function usePoundFormat() {
  const format = useFormat();

  return (value: IntegerAmount) => {
    const formatted = format(value, 'financial');
    if (format.currency.symbol) {
      return formatted;
    }
    return formatted.replace(/^([-−]?)/, '$1£');
  };
}
