import { Trans, useTranslation } from 'react-i18next';

import { styles } from '@actual-app/components/styles';
import { Text } from '@actual-app/components/text';
import { theme } from '@actual-app/components/theme';
import { View } from '@actual-app/components/view';
import { getWeekdayIndex } from '@actual-app/core/shared/insights';
import type { DailySpending } from '@actual-app/core/shared/insights';
import * as monthUtils from '@actual-app/core/shared/months';

import { useLocale } from '#hooks/useLocale';

import { useInsightsFormat } from './useInsightsFormat';

const CELL_SIZE = 14;
const CELL_GAP = 3;

type SpendingHeatMapProps = {
  days: DailySpending[];
};

/**
 * A calendar of daily spending: one column per week, Monday at the top, with
 * darker cells for heavier days.
 */
export function SpendingHeatMap({ days }: SpendingHeatMapProps) {
  const { t } = useTranslation();
  const locale = useLocale();
  const { formatMoney } = useInsightsFormat();

  const max = Math.max(0, ...days.map(day => day.total));

  // Pad the first week so that every column starts on a Monday
  const firstWeekday = days.length > 0 ? getWeekdayIndex(days[0].date) : 0;
  const cells: Array<DailySpending | null> = [
    ...Array.from({ length: firstWeekday }, () => null),
    ...days,
  ];
  const weeks: Array<Array<DailySpending | null>> = [];
  for (let index = 0; index < cells.length; index += 7) {
    weeks.push(cells.slice(index, index + 7));
  }

  const weekdayLabels = [t('Mon'), '', t('Wed'), '', t('Fri'), '', t('Sun')];

  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', gap: 6 }}>
        <View style={{ gap: CELL_GAP, paddingTop: 16 }}>
          {weekdayLabels.map((label, index) => (
            <Text
              key={index}
              style={{
                height: CELL_SIZE,
                lineHeight: `${CELL_SIZE}px`,
                fontSize: 10,
                color: theme.pageTextSubdued,
              }}
            >
              {label}
            </Text>
          ))}
        </View>
        <View
          style={{
            flexDirection: 'row',
            gap: CELL_GAP,
            overflowX: 'auto',
            paddingBottom: 4,
          }}
        >
          {weeks.map((week, weekIndex) => {
            const firstDay = week.find(day => day !== null);
            const startsMonth = week.some(
              day => day !== null && day.date.endsWith('-01'),
            );
            return (
              <View key={weekIndex} style={{ gap: CELL_GAP, flexShrink: 0 }}>
                <Text
                  style={{
                    height: 13,
                    width: CELL_SIZE,
                    overflow: 'visible',
                    whiteSpace: 'nowrap',
                    fontSize: 10,
                    color: theme.pageTextSubdued,
                  }}
                >
                  {firstDay && (startsMonth || weekIndex === 0)
                    ? monthUtils.format(
                        week.find(
                          day => day !== null && day.date.endsWith('-01'),
                        )?.date ?? firstDay.date,
                        'MMM',
                        locale,
                      )
                    : ''}
                </Text>
                {week.map((day, dayIndex) =>
                  day === null ? (
                    <View
                      key={dayIndex}
                      style={{ width: CELL_SIZE, height: CELL_SIZE }}
                    />
                  ) : (
                    <View
                      key={day.date}
                      title={`${monthUtils.format(day.date, 'EEE d MMM yyyy', locale)}: ${formatMoney(day.total)}`}
                      style={{
                        width: CELL_SIZE,
                        height: CELL_SIZE,
                        borderRadius: 3,
                        backgroundColor: theme.tableBorder,
                        overflow: 'hidden',
                      }}
                    >
                      {day.total > 0 && max > 0 && (
                        <View
                          style={{
                            flex: 1,
                            backgroundColor: theme.reportsBlue,
                            opacity: 0.2 + 0.8 * (day.total / max),
                          }}
                        />
                      )}
                    </View>
                  ),
                )}
              </View>
            );
          })}
        </View>
      </View>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 4,
          ...styles.smallText,
          color: theme.pageTextSubdued,
        }}
      >
        <Text>
          <Trans>Less</Trans>
        </Text>
        {[0, 0.25, 0.5, 0.75, 1].map(step => (
          <View
            key={step}
            style={{
              width: CELL_SIZE,
              height: CELL_SIZE,
              borderRadius: 3,
              backgroundColor: theme.tableBorder,
              overflow: 'hidden',
            }}
          >
            {step > 0 && (
              <View
                style={{
                  flex: 1,
                  backgroundColor: theme.reportsBlue,
                  opacity: 0.2 + 0.8 * step,
                }}
              />
            )}
          </View>
        ))}
        <Text>
          <Trans>More</Trans>
        </Text>
        {max > 0 && (
          <Text style={{ marginLeft: 8 }}>
            {t('Busiest day: {{amount}}', { amount: formatMoney(max) })}
          </Text>
        )}
      </View>
    </View>
  );
}
