import { Trans, useTranslation } from 'react-i18next';

import { Button } from '@actual-app/components/button';
import { Input } from '@actual-app/components/input';
import { theme } from '@actual-app/components/theme';
import { View } from '@actual-app/components/view';
import { PERIOD_MONTH_OPTIONS } from '@actual-app/core/shared/insights';
import type { InsightsPeriod } from '@actual-app/core/shared/insights';

import { MIN_TAP_TARGET } from '#components/mobile/utils';

import type { PeriodSelection } from './usePeriodSelection';

type PeriodSelectorProps = {
  selection: PeriodSelection;
  /** The days the current selection covers, used to start a custom range. */
  period: InsightsPeriod;
  onChange: (selection: PeriodSelection) => void;
  allowCustom?: boolean;
};

export function PeriodSelector({
  selection,
  period,
  onChange,
  allowCustom = true,
}: PeriodSelectorProps) {
  const { t } = useTranslation();

  const optionStyle = (isSelected: boolean) => ({
    minHeight: MIN_TAP_TARGET,
    minWidth: MIN_TAP_TARGET,
    padding: '0 12px',
    borderRadius: 22,
    fontWeight: isSelected ? 600 : 400,
    color: isSelected ? theme.buttonPrimaryText : theme.pageText,
    backgroundColor: isSelected ? theme.buttonPrimaryBackground : undefined,
  });

  return (
    <View style={{ gap: 8, flexShrink: 0 }}>
      <View
        role="group"
        aria-label={t('Period')}
        style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4 }}
      >
        {PERIOD_MONTH_OPTIONS.map(months => {
          const isSelected =
            selection.type === 'months' && selection.months === months;
          return (
            <Button
              key={months}
              variant="bare"
              aria-pressed={isSelected}
              style={optionStyle(isSelected)}
              onPress={() => onChange({ type: 'months', months })}
            >
              {months === 1
                ? t('This month')
                : t('{{count}} months', { count: months })}
            </Button>
          );
        })}
        {allowCustom && (
          <Button
            variant="bare"
            aria-pressed={selection.type === 'custom'}
            style={optionStyle(selection.type === 'custom')}
            onPress={() => onChange({ type: 'custom', ...period })}
          >
            <Trans>Custom</Trans>
          </Button>
        )}
      </View>
      {selection.type === 'custom' && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Input
            type="date"
            aria-label={t('From')}
            value={selection.start}
            onChangeValue={start => start && onChange({ ...selection, start })}
            style={{ minHeight: MIN_TAP_TARGET, flex: 1, maxWidth: 180 }}
          />
          <Input
            type="date"
            aria-label={t('To')}
            value={selection.end}
            onChangeValue={end => end && onChange({ ...selection, end })}
            style={{ minHeight: MIN_TAP_TARGET, flex: 1, maxWidth: 180 }}
          />
        </View>
      )}
    </View>
  );
}
