import React, { useRef } from 'react';
import type { ReactNode } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { animated, config, useSpring } from 'react-spring';

import { Button } from '@actual-app/components/button';
import { SvgFlag, SvgTag, SvgTrash } from '@actual-app/components/icons/v1';
import { styles } from '@actual-app/components/styles';
import { theme } from '@actual-app/components/theme';
import { View } from '@actual-app/components/view';
import { getSpendingFlag } from '@actual-app/core/shared/spending-flags';
import type { TransactionEntity } from '@actual-app/core/types/models';
import { useDrag } from '@use-gesture/react';

import { MIN_TAP_TARGET } from '#components/mobile/utils';
import { useSpendingFlagActions } from '#hooks/useSpendingFlagActions';
import { useSpendingFlags } from '#hooks/useSpendingFlags';
import { useTransactionBatchActions } from '#hooks/useTransactionBatchActions';
import { hapticThresholdCrossed } from '#util/haptics';

// Swiping right past this distance opens the category picker on release
const CATEGORY_THRESHOLD = 72;
// Width of each action revealed by swiping left
const ACTION_WIDTH = 80;
// The press that ends a swipe can arrive a moment after the swipe itself
const PRESS_AFTER_SWIPE_MS = 400;

type SwipeableTransactionListItemProps = {
  transaction: TransactionEntity;
  isDisabled?: boolean;
  children: (props: {
    // Wraps a press handler so that it is ignored at the end of a swipe
    guardPress: <T extends unknown[]>(
      handler: (...args: T) => void,
    ) => (...args: T) => void;
  }) => ReactNode;
};

/**
 * Adds swipe gestures to a transaction row: swipe right to set the
 * category, swipe left to reveal the flag and delete actions.
 */
export function SwipeableTransactionListItem({
  transaction,
  isDisabled = false,
  children,
}: SwipeableTransactionListItemProps) {
  const { t } = useTranslation();
  const { onBatchEdit, onBatchDelete } = useTransactionBatchActions();
  const { isEnabled: isSpendingFlagsEnabled, flags } = useSpendingFlags();
  const { pickFlag, setTransactionsFlag } = useSpendingFlagActions();
  // Swiping left reveals the flag action (when flags are on) and delete
  const actionsWidth = isSpendingFlagsEnabled ? ACTION_WIDTH * 2 : ACTION_WIDTH;

  const isSwipingRef = useRef(false);
  const lastSwipeEndRef = useRef(0);
  const isPastThresholdRef = useRef(false);
  const dragStartXRef = useRef(0);

  const [{ x }, api] = useSpring(
    () => ({ from: { x: 0 }, config: config.stiff }),
    [],
  );

  const close = () => {
    void api.start({ to: { x: 0 } });
  };

  const onSetCategory = () => {
    void onBatchEdit({ name: 'category', ids: [transaction.id] });
  };

  const onSetFlag = () => {
    close();
    pickFlag({
      currentTag: getSpendingFlag(transaction.notes, flags)?.tag ?? null,
      onSelect: tag => void setTransactionsFlag([transaction.id], tag),
    });
  };

  const onDelete = () => {
    close();
    void onBatchDelete({ ids: [transaction.id] });
  };

  const bind = useDrag(
    ({ active, first, movement: [mx], velocity: [vx], tap }) => {
      if (tap) {
        return;
      }

      // Start from where the row actually is, so a swipe that interrupts a
      // snap animation continues from the current position.
      if (first) {
        dragStartXRef.current = x.get();
      }
      const currentX = Math.max(
        -actionsWidth,
        Math.min(CATEGORY_THRESHOLD * 1.5, dragStartXRef.current + mx),
      );

      // Tick when the drag crosses a point where letting go does something
      const isPastThreshold =
        currentX >= CATEGORY_THRESHOLD || currentX < -actionsWidth / 2;
      if (first) {
        isPastThresholdRef.current = isPastThreshold;
      } else if (active && isPastThreshold !== isPastThresholdRef.current) {
        isPastThresholdRef.current = isPastThreshold;
        hapticThresholdCrossed();
      }

      if (active) {
        isSwipingRef.current = true;
        void api.start({ to: { x: currentX }, immediate: true });
        return;
      }

      isSwipingRef.current = false;
      lastSwipeEndRef.current = Date.now();

      if (currentX >= CATEGORY_THRESHOLD) {
        close();
        onSetCategory();
        return;
      }

      const shouldReveal =
        currentX < -actionsWidth / 2 ||
        (vx > 0.5 && mx < 0 && currentX < -actionsWidth / 5);
      void api.start({ to: { x: shouldReveal ? -actionsWidth : 0 } });
    },
    {
      axis: 'x',
      filterTaps: true,
      enabled: !isDisabled,
      // The row's own press handling stops pointer events from bubbling,
      // so listen for them on the way down instead.
      eventOptions: { capture: true },
    },
  );

  const guardPress =
    <T extends unknown[]>(handler: (...args: T) => void) =>
    (...args: T) => {
      if (
        isSwipingRef.current ||
        Date.now() - lastSwipeEndRef.current < PRESS_AFTER_SWIPE_MS
      ) {
        return;
      }
      // A press on a row with its actions revealed puts the row back
      if (x.get() !== 0) {
        close();
        return;
      }
      handler(...args);
    };

  if (isDisabled) {
    return children({ guardPress });
  }

  return (
    <View
      style={{
        position: 'relative',
        // Not 'hidden': focusing an off-screen action must not scroll it in
        overflow: 'clip',
        width: '100%',
      }}
    >
      <View
        aria-hidden
        style={{
          position: 'absolute',
          inset: 0,
          flexDirection: 'row',
          alignItems: 'stretch',
          justifyContent: 'space-between',
        }}
      >
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 6,
            flex: 1,
            paddingLeft: 16,
            color: theme.noticeText,
            backgroundColor: theme.noticeBackgroundLight,
            ...styles.smallText,
            fontWeight: 500,
          }}
        >
          <SvgTag width={15} height={15} />
          <Trans>Category</Trans>
        </View>
        <View
          style={{
            width: actionsWidth,
            backgroundColor: theme.errorBackground,
          }}
        />
      </View>
      <animated.div
        {...bind()}
        style={{
          transform: x.to(value => `translate3d(${value}px,0,0)`),
          display: 'flex',
          touchAction: 'pan-y',
        }}
      >
        <View style={{ flex: 1, minWidth: '100%' }}>
          {children({ guardPress })}
        </View>
        {isSpendingFlagsEnabled && (
          <Button
            variant="bare"
            aria-label={t('Flag transaction')}
            excludeFromTabOrder
            style={{
              flexDirection: 'column',
              gap: 4,
              width: ACTION_WIDTH,
              minWidth: ACTION_WIDTH,
              minHeight: MIN_TAP_TARGET,
              borderRadius: 0,
              color: theme.warningText,
              backgroundColor: theme.warningBackground,
              ...styles.smallText,
            }}
            onPress={onSetFlag}
          >
            <SvgFlag width={16} height={16} />
            <Trans>Flag</Trans>
          </Button>
        )}
        <Button
          variant="bare"
          aria-label={t('Delete transaction')}
          excludeFromTabOrder
          style={{
            flexDirection: 'column',
            gap: 4,
            width: ACTION_WIDTH,
            minWidth: ACTION_WIDTH,
            minHeight: MIN_TAP_TARGET,
            borderRadius: 0,
            color: theme.errorText,
            backgroundColor: theme.errorBackground,
            ...styles.smallText,
          }}
          onPress={onDelete}
        >
          <SvgTrash width={16} height={16} />
          <Trans>Delete</Trans>
        </Button>
      </animated.div>
    </View>
  );
}
