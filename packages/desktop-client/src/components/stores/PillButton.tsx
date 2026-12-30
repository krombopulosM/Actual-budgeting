import type { ReactNode } from 'react';

import { Button } from '@actual-app/components/button';
import { theme } from '@actual-app/components/theme';

import { MIN_TAP_TARGET } from '#components/mobile/utils';

type PillButtonProps = {
  isSelected: boolean;
  onPress: () => void;
  children: ReactNode;
};

/** One choice in a row of options, like the period selector's. */
export function PillButton({ isSelected, onPress, children }: PillButtonProps) {
  return (
    <Button
      variant="bare"
      aria-pressed={isSelected}
      style={{
        minHeight: MIN_TAP_TARGET,
        minWidth: MIN_TAP_TARGET,
        padding: '0 12px',
        borderRadius: 22,
        fontWeight: isSelected ? 600 : 400,
        color: isSelected ? theme.buttonPrimaryText : theme.pageText,
        backgroundColor: isSelected ? theme.buttonPrimaryBackground : undefined,
      }}
      onPress={onPress}
    >
      {children}
    </Button>
  );
}
