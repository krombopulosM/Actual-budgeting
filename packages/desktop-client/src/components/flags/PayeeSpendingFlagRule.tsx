import { useEffect, useState } from 'react';
import { Trans } from 'react-i18next';

import { Button } from '@actual-app/components/button';
import { styles } from '@actual-app/components/styles';
import type { CSSProperties } from '@actual-app/components/styles';
import { Text } from '@actual-app/components/text';
import { theme } from '@actual-app/components/theme';
import type { PayeeEntity } from '@actual-app/core/types/models';

import {
  getPayeeFlagRuleTag,
  useSpendingFlagActions,
} from '#hooks/useSpendingFlagActions';
import { useSpendingFlags } from '#hooks/useSpendingFlags';

type PayeeSpendingFlagRuleProps = {
  payeeId: PayeeEntity['id'];
  style?: CSSProperties;
};

/**
 * The "Always flag this store as…" shortcut. It creates, updates or removes
 * an ordinary rule that puts the flag's tag in the notes of the store's new
 * transactions.
 */
export function PayeeSpendingFlagRule({
  payeeId,
  style,
}: PayeeSpendingFlagRuleProps) {
  const { isEnabled, flags } = useSpendingFlags();
  const { pickFlag, setPayeeFlagRule } = useSpendingFlagActions();
  const [ruleTag, setRuleTag] = useState<string | null>(null);

  useEffect(() => {
    let isCurrent = true;
    void getPayeeFlagRuleTag(payeeId).then(tag => {
      if (isCurrent) {
        setRuleTag(tag);
      }
    });
    return () => {
      isCurrent = false;
    };
  }, [payeeId]);

  if (!isEnabled) {
    return null;
  }

  const flag = flags.find(candidate => candidate.tag === ruleTag);

  return (
    <Button
      variant="bare"
      style={{
        minHeight: styles.mobileMinHeight,
        justifyContent: 'space-between',
        gap: 10,
        ...style,
      }}
      onPress={() =>
        pickFlag({
          currentTag: ruleTag,
          onSelect: async tag => {
            await setPayeeFlagRule(payeeId, tag);
            setRuleTag(tag);
          },
        })
      }
    >
      <Text>
        <Trans>Always flag this store as…</Trans>
      </Text>
      <Text style={{ color: theme.pageTextSubdued }}>
        {flag ? flag.name : ruleTag ? `#${ruleTag}` : <Trans>No flag</Trans>}
      </Text>
    </Button>
  );
}
