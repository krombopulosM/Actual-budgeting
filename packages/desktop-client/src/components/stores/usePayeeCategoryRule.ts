import { send } from '@actual-app/core/platform/client/connection';
import type {
  CategoryEntity,
  PayeeEntity,
  RuleEntity,
} from '@actual-app/core/types/models';
import { useQueryClient } from '@tanstack/react-query';

import { payeeQueries } from '#payees';

// The rule made by "Always categorise as…": one payee condition, one
// category action
function findPayeeCategoryRule(
  rules: RuleEntity[],
  payeeId: PayeeEntity['id'],
) {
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
      action.field === 'category'
    );
  });
}

/** The category the payee's "always categorise as" rule sets, if any. */
export async function getPayeeCategoryRuleCategory(
  payeeId: PayeeEntity['id'],
): Promise<CategoryEntity['id'] | null> {
  const rules = await send('payees-get-rules', { id: payeeId });
  const [action] = findPayeeCategoryRule(rules, payeeId)?.actions ?? [];
  return action?.op === 'set' && typeof action.value === 'string'
    ? action.value
    : null;
}

export function usePayeeCategoryRule() {
  const queryClient = useQueryClient();

  /**
   * Creates, updates or (with `categoryId: null`) removes the rule that
   * categorises every new transaction for a payee.
   */
  async function setPayeeCategoryRule(
    payeeId: PayeeEntity['id'],
    categoryId: CategoryEntity['id'] | null,
  ) {
    const rules = await send('payees-get-rules', { id: payeeId });
    const existingRule = findPayeeCategoryRule(rules, payeeId);

    if (categoryId === null) {
      if (existingRule) {
        await send('rule-delete', existingRule.id);
      }
    } else {
      const actions: RuleEntity['actions'] = [
        { op: 'set', field: 'category', value: categoryId, type: 'id' },
      ];
      if (existingRule) {
        await send('rule-update', { ...existingRule, actions });
      } else {
        await send('rule-add', {
          stage: null,
          conditionsOp: 'and',
          conditions: [
            { op: 'is', field: 'payee', value: payeeId, type: 'id' },
          ],
          actions,
        });
      }
    }
    void queryClient.invalidateQueries(payeeQueries.ruleCounts());
  }

  return { setPayeeCategoryRule };
}
