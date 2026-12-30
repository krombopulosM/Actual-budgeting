import type { ReactNode } from 'react';

import { styles } from '@actual-app/components/styles';
import { Text } from '@actual-app/components/text';
import { theme } from '@actual-app/components/theme';
import { View } from '@actual-app/components/view';

import { FinancialText } from '#components/FinancialText';

import { InsightsSection } from './InsightsSection';

type InsightsFigureProps = {
  label: ReactNode;
  value: string;
  /** The change from the previous period, already formatted. */
  change?: string;
  /** Whether the change is good news, bad news, or neither. */
  changeTone?: 'good' | 'bad' | 'neutral';
};

/** One headline number with its change from the previous period. */
export function InsightsFigure({
  label,
  value,
  change,
  changeTone = 'neutral',
}: InsightsFigureProps) {
  return (
    <InsightsSection style={{ gap: 4, padding: 14 }}>
      <Text style={{ ...styles.smallText, color: theme.pageTextSubdued }}>
        {label}
      </Text>
      <FinancialText style={{ fontSize: 22, fontWeight: 600 }}>
        {value}
      </FinancialText>
      {change && (
        <View style={{ flexDirection: 'row' }}>
          <FinancialText
            style={{
              ...styles.smallText,
              color:
                changeTone === 'good'
                  ? theme.noticeTextDark
                  : changeTone === 'bad'
                    ? theme.errorText
                    : theme.pageTextSubdued,
            }}
          >
            {change}
          </FinancialText>
        </View>
      )}
    </InsightsSection>
  );
}
