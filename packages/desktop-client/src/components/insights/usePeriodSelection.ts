import { useState } from 'react';

import {
  getMonthsPeriod,
  PERIOD_MONTH_OPTIONS,
} from '@actual-app/core/shared/insights';
import type {
  InsightsPeriod,
  PeriodMonths,
} from '@actual-app/core/shared/insights';
import * as monthUtils from '@actual-app/core/shared/months';

export type PeriodSelection =
  | { type: 'months'; months: PeriodMonths }
  | { type: 'custom'; start: string; end: string };

export function getSelectedPeriod(
  selection: PeriodSelection,
  today: string,
): InsightsPeriod {
  if (selection.type === 'months') {
    return getMonthsPeriod(selection.months, today);
  }
  // A custom range entered backwards is read the right way round
  return selection.start <= selection.end
    ? { start: selection.start, end: selection.end }
    : { start: selection.end, end: selection.start };
}

/** The period chosen on an insights page, and its inclusive day range. */
export function usePeriodSelection(defaultMonths: PeriodMonths = 1) {
  const today = monthUtils.currentDay();
  const [selection, setSelection] = useState<PeriodSelection>({
    type: 'months',
    months: PERIOD_MONTH_OPTIONS.includes(defaultMonths) ? defaultMonths : 1,
  });

  return {
    today,
    selection,
    setSelection,
    period: getSelectedPeriod(selection, today),
  };
}
