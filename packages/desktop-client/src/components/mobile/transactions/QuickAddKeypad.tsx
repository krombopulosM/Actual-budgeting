import React from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from '@actual-app/components/button';
import { styles } from '@actual-app/components/styles';
import { theme } from '@actual-app/components/theme';
import { View } from '@actual-app/components/view';

import { hapticKeyPress } from '#util/haptics';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'del'];

type QuickAddKeypadProps = {
  onKeyPress: (key: string) => void;
};

export function QuickAddKeypad({ onKeyPress }: QuickAddKeypadProps) {
  const { t } = useTranslation();

  return (
    <View
      role="group"
      aria-label={t('Amount keypad')}
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(3, 1fr)',
        gap: 8,
      }}
    >
      {KEYS.map(key => (
        <Button
          key={key}
          aria-label={key === 'del' ? t('Delete digit') : key}
          style={{
            ...styles.largeText,
            ...styles.tnum,
            height: 52,
            borderRadius: 8,
            color: theme.buttonNormalText,
          }}
          onPress={() => {
            hapticKeyPress();
            onKeyPress(key);
          }}
        >
          {key === 'del' ? '⌫' : key}
        </Button>
      ))}
    </View>
  );
}
