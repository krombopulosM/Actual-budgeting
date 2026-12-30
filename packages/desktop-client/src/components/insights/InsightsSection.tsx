import type { ReactNode } from 'react';

import { styles } from '@actual-app/components/styles';
import type { CSSProperties } from '@actual-app/components/styles';
import { Text } from '@actual-app/components/text';
import { theme } from '@actual-app/components/theme';
import { View } from '@actual-app/components/view';

type InsightsSectionProps = {
  title?: ReactNode;
  description?: ReactNode;
  style?: CSSProperties;
  children: ReactNode;
};

/** A card on an insights page. */
export function InsightsSection({
  title,
  description,
  style,
  children,
}: InsightsSectionProps) {
  return (
    <View
      style={{
        flexShrink: 0,
        gap: 10,
        padding: 16,
        borderRadius: 8,
        backgroundColor: theme.tableBackground,
        boxShadow: styles.cardShadow,
        minWidth: 0,
        ...style,
      }}
    >
      {title && (
        <View style={{ gap: 2 }}>
          <h2 style={{ ...styles.mediumText, fontWeight: 600, margin: 0 }}>
            {title}
          </h2>
          {description && (
            <Text style={{ ...styles.smallText, color: theme.pageTextSubdued }}>
              {description}
            </Text>
          )}
        </View>
      )}
      {children}
    </View>
  );
}
