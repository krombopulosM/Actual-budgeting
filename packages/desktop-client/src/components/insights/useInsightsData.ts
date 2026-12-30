import type {
  InsightsCategory,
  InsightsPayee,
  InsightsPeriod,
  InsightsTransaction,
} from '@actual-app/core/shared/insights';
import { q } from '@actual-app/core/shared/query';

import { useCategories } from '#hooks/useCategories';
import { usePayees } from '#hooks/usePayees';
import { useQuery } from '#hooks/useQuery';

type TransactionRow = {
  id: string;
  date: string;
  amount: number;
  category: string | null;
  payee: string | null;
  account: string | null;
  notes: string | null;
  transfer_id: string | null;
  starting_balance_flag: boolean | null;
};

type InsightsData = {
  transactions: InsightsTransaction[];
  categories: InsightsCategory[];
  payees: InsightsPayee[];
  isLoading: boolean;
};

/**
 * Loads what the insights metrics need for a range of days: the on-budget
 * transactions (split transactions as their parts), categories and payees.
 * The result updates as the budget changes.
 */
export function useInsightsData(range: InsightsPeriod): InsightsData {
  const { data, isLoading } = useQuery<TransactionRow>(
    () =>
      q('transactions')
        .filter({
          $and: [
            { date: { $gte: range.start } },
            { date: { $lte: range.end } },
          ],
          'account.offbudget': false,
        })
        .select([
          'id',
          'date',
          'amount',
          'category',
          'payee',
          'account',
          'notes',
          'transfer_id',
          'starting_balance_flag',
        ])
        .options({ splits: 'inline' }),
    [range.start, range.end],
  );
  const { data: { list: categoryList } = { list: [] } } = useCategories();
  const { data: payeeList = [] } = usePayees();

  return {
    transactions: (data ?? []).map(row => ({
      id: row.id,
      date: row.date,
      amount: row.amount,
      category: row.category,
      payee: row.payee,
      notes: row.notes,
      isTransfer: row.transfer_id != null,
      isStartingBalance: Boolean(row.starting_balance_flag),
      isOffBudget: false,
      account: row.account,
    })),
    categories: categoryList.map(category => ({
      id: category.id,
      name: category.name,
      isIncome: Boolean(category.is_income),
    })),
    payees: payeeList.map(payee => ({ id: payee.id, name: payee.name })),
    isLoading,
  };
}
