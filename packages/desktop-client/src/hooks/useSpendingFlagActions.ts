import { send } from '@actual-app/core/platform/client/connection';
import { q } from '@actual-app/core/shared/query';
import {
  getSpendingFlagRuleTag,
  makeSpendingFlagRuleTemplate,
  setSpendingFlag,
} from '@actual-app/core/shared/spending-flags';
import type {
  PayeeEntity,
  RuleEntity,
  TransactionEntity,
} from '@actual-app/core/types/models';
import { useQueryClient } from '@tanstack/react-query';

import { pushModal } from '#modals/modalsSlice';
import { payeeQueries } from '#payees';
import { aqlQuery } from '#queries/aqlQuery';
import { useDispatch } from '#redux';

import { useSpendingFlags } from './useSpendingFlags';

// The rule made by "Always flag as…": one payee condition, one notes action
function findPayeeFlagRule(rules: RuleEntity[], payeeId: PayeeEntity['id']) {
  return rules.find(rule => {
    const [condition] = rule.conditions;
    const [action] = rule.actions;
    return (
      rule.conditions.length === 1 &&
      rule.actions.length === 1 &&
      condition.field === 'payee' &&
      condition.op === 'is' &&
      condition.value === payeeId &&
      action.op === 'set' &&
      action.field === 'notes' &&
      getSpendingFlagRuleTag(action.options?.template) !== null
    );
  });
}

/** The tag the payee's "always flag as" rule sets, if it has one. */
export async function getPayeeFlagRuleTag(payeeId: PayeeEntity['id']) {
  const rules = await send('payees-get-rules', { id: payeeId });
  const rule = findPayeeFlagRule(rules, payeeId);
  const [action] = rule?.actions ?? [];
  return action?.op === 'set'
    ? getSpendingFlagRuleTag(action.options?.template)
    : null;
}

export function useSpendingFlagActions() {
  const dispatch = useDispatch();
  const queryClient = useQueryClient();
  const { flags } = useSpendingFlags();

  /** Sets (or with `tag: null`, clears) the flag on the given transactions. */
  async function setTransactionsFlag(
    ids: Array<TransactionEntity['id']>,
    tag: string | null,
  ) {
    const { data } = await aqlQuery(
      q('transactions')
        .filter({ id: { $oneof: ids } })
        .select(['id', 'notes'])
        .options({ splits: 'all' }),
    );
    const transactions = data as Array<Pick<TransactionEntity, 'id' | 'notes'>>;

    const updated = transactions
      .map(transaction => ({
        id: transaction.id,
        notes: setSpendingFlag(transaction.notes, tag, flags) ?? '',
        previousNotes: transaction.notes ?? '',
      }))
      .filter(({ notes, previousNotes }) => notes !== previousNotes)
      .map(({ id, notes }) => ({ id, notes }));

    if (updated.length > 0) {
      await send('transactions-batch-update', { updated });
    }
  }

  /** Opens the flag picker; resolves the choice through `onSelect`. */
  function pickFlag({
    currentTag,
    onSelect,
  }: {
    currentTag?: string | null;
    onSelect: (tag: string | null) => void;
  }) {
    dispatch(
      pushModal({
        modal: {
          name: 'set-spending-flag',
          options: { currentTag, onSelect },
        },
      }),
    );
  }

  /**
   * Creates, updates or (with `tag: null`) removes the rule that flags every
   * new transaction for a payee.
   */
  async function setPayeeFlagRule(
    payeeId: PayeeEntity['id'],
    tag: string | null,
  ) {
    const rules = await send('payees-get-rules', { id: payeeId });
    const existingRule = findPayeeFlagRule(rules, payeeId);

    if (tag === null) {
      if (existingRule) {
        await send('rule-delete', existingRule.id);
        void queryClient.invalidateQueries(payeeQueries.ruleCounts());
      }
      return;
    }

    const actions: RuleEntity['actions'] = [
      {
        op: 'set',
        field: 'notes',
        value: '',
        type: 'string',
        options: { template: makeSpendingFlagRuleTemplate(tag, flags) },
      },
    ];

    if (existingRule) {
      await send('rule-update', { ...existingRule, actions });
    } else {
      await send('rule-add', {
        stage: null,
        conditionsOp: 'and',
        conditions: [{ op: 'is', field: 'payee', value: payeeId, type: 'id' }],
        actions,
      });
    }
    void queryClient.invalidateQueries(payeeQueries.ruleCounts());
  }

  return {
    setTransactionsFlag,
    pickFlag,
    setPayeeFlagRule,
  };
}
