import { useTranslation } from 'react-i18next';

import { Button } from '@actual-app/components/button';
import { SvgFlag } from '@actual-app/components/icons/v1';
import type { CSSProperties } from '@actual-app/components/styles';
import { theme } from '@actual-app/components/theme';
import { getSpendingFlag } from '@actual-app/core/shared/spending-flags';

import { useSpendingFlagActions } from '#hooks/useSpendingFlagActions';
import { useSpendingFlags } from '#hooks/useSpendingFlags';
import { useTagCSS } from '#hooks/useTagCSS';

type SpendingFlagChipProps = {
  notes: string | null | undefined;
  /** Called with the chosen tag, or null to clear the flag. */
  onChange: (tag: string | null) => void;
  isDisabled?: boolean;
  style?: CSSProperties;
};

/**
 * Shows a transaction's spending flag. Pressing it opens the flag picker.
 * An unflagged transaction shows an outline flag to press instead.
 */
export function SpendingFlagChip({
  notes,
  onChange,
  isDisabled = false,
  style,
}: SpendingFlagChipProps) {
  const { t } = useTranslation();
  const { flags } = useSpendingFlags();
  const { pickFlag } = useSpendingFlagActions();
  const getTagCSS = useTagCSS({ ellipsis: true });

  const flag = getSpendingFlag(notes, flags);
  const onPress = () =>
    pickFlag({ currentTag: flag?.tag ?? null, onSelect: onChange });

  return (
    <Button
      variant="bare"
      aria-label={
        flag ? t('Flag: {{name}}', { name: flag.name }) : t('Set flag')
      }
      isDisabled={isDisabled}
      onPress={onPress}
      style={{ flexShrink: 0, padding: '0 4px', ...style }}
    >
      {flag ? (
        <span
          className={getTagCSS(flag.tag, { color: flag.color, compact: true })}
          style={{ fontSize: 11, lineHeight: '18px' }}
        >
          {flag.name}
        </span>
      ) : (
        <SvgFlag
          width={11}
          height={11}
          style={{ color: theme.pageTextSubdued, opacity: 0.6 }}
        />
      )}
    </Button>
  );
}
