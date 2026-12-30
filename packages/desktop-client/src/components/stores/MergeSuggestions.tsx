import { Trans, useTranslation } from 'react-i18next';

import { Button } from '@actual-app/components/button';
import { styles } from '@actual-app/components/styles';
import { Text } from '@actual-app/components/text';
import { theme } from '@actual-app/components/theme';
import { View } from '@actual-app/components/view';
import { send } from '@actual-app/core/platform/client/connection';
import type { MergeSuggestion } from '@actual-app/core/shared/stores';
import { useQueryClient } from '@tanstack/react-query';

import { InsightsSection } from '#components/insights/InsightsSection';
import { MIN_TAP_TARGET } from '#components/mobile/utils';
import { pushModal } from '#modals/modalsSlice';
import { payeeQueries } from '#payees';
import { useDispatch } from '#redux';

type MergeSuggestionsProps = {
  suggestions: MergeSuggestion[];
  /** Number of transactions per payee, to keep the most used name. */
  visitsByPayee: Map<string, number>;
};

/**
 * Payees that look like the same store. Nothing is merged until the user
 * confirms in Actual's own merge dialog.
 */
export function MergeSuggestions({
  suggestions,
  visitsByPayee,
}: MergeSuggestionsProps) {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const queryClient = useQueryClient();

  if (suggestions.length === 0) {
    return null;
  }

  return (
    <InsightsSection
      title={t('Merge suggestions')}
      description={t(
        'These payees look like the same store. Merging moves their transactions and rules to one payee.',
      )}
    >
      {suggestions.map(suggestion => {
        // Keep the payee that is used most
        const [target, ...others] = [...suggestion.payees].sort(
          (a, b) =>
            (visitsByPayee.get(b.id) ?? 0) - (visitsByPayee.get(a.id) ?? 0),
        );
        return (
          <View
            key={target.id}
            style={{
              flexDirection: 'row',
              flexWrap: 'wrap',
              alignItems: 'center',
              gap: 8,
              paddingTop: 8,
              flexShrink: 0,
              borderTop: `1px solid ${theme.tableBorder}`,
            }}
          >
            <View style={{ flex: 1, minWidth: 180, gap: 2 }}>
              {suggestion.payees.map(payee => (
                <Text key={payee.id} style={styles.smallText}>
                  {payee.name}
                </Text>
              ))}
            </View>
            <Button
              style={{ minHeight: MIN_TAP_TARGET }}
              onPress={() =>
                dispatch(
                  pushModal({
                    modal: {
                      name: 'confirm-payees-merge',
                      options: {
                        payeeIds: others.map(payee => payee.id),
                        targetPayeeId: target.id,
                        onConfirm: async () => {
                          await send('payees-merge', {
                            targetId: target.id,
                            mergeIds: others.map(payee => payee.id),
                          });
                          void queryClient.invalidateQueries({
                            queryKey: payeeQueries.all(),
                          });
                        },
                      },
                    },
                  }),
                )
              }
            >
              <Trans>Merge into {{ name: target.name }}</Trans>
            </Button>
          </View>
        );
      })}
    </InsightsSection>
  );
}
