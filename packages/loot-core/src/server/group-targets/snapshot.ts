// Reads the group-targets totals out of a budget database: the open one, or
// a copy of someone else's that was downloaded into memory. Nothing here
// writes to the open budget or to the server.

import * as sqlite from '#platform/server/sqlite';
import type { Database } from '#platform/server/sqlite';
import { deserializeValue } from '#server/sync/serialization';
import type { GroupTargetCategory } from '#shared/group-targets';
import {
  getSingleMonthPeriod,
  getSpendingByCategory,
  summarise,
} from '#shared/insights';
import type { InsightsCategory, InsightsTransaction } from '#shared/insights';

export type SnapshotMessage = {
  timestamp: string;
  dataset: string;
  row: string;
  column: string;
  /** Serialised as the sync protocol sends it, e.g. `N:100`. */
  value: string;
};

export type BudgetTotals = {
  spent: number;
  earned: number;
  saved: number;
  categories: GroupTargetCategory[];
};

// The tables the totals are read from. Messages for anything else are
// skipped, so payees and notes are never brought up to date, let alone read.
const SNAPSHOT_COLUMNS: Record<string, readonly string[]> = {
  transactions: [
    'acct',
    'category',
    'amount',
    'date',
    'isParent',
    'isChild',
    'parent_id',
    'transferred_id',
    'starting_balance_flag',
    'tombstone',
  ],
  accounts: ['offbudget', 'tombstone'],
  categories: [
    'name',
    'is_income',
    'cat_group',
    'sort_order',
    'hidden',
    'tombstone',
  ],
  category_groups: ['name', 'is_income', 'sort_order', 'hidden', 'tombstone'],
  category_mapping: ['transferId'],
  zero_budgets: ['month', 'category', 'amount'],
  reflect_budgets: ['month', 'category', 'amount'],
  preferences: ['value'],
};

/**
 * Brings a downloaded copy up to date with the changes made since it was
 * uploaded. Like sync, the newest value of a cell wins; unlike sync, nothing
 * is recorded, because the copy is thrown away afterwards.
 */
export function applyMessagesToSnapshot(
  db: Database,
  messages: readonly SnapshotMessage[],
): void {
  // The newest message for each cell
  const latest = new Map<string, SnapshotMessage>();
  for (const message of messages) {
    if (!SNAPSHOT_COLUMNS[message.dataset]?.includes(message.column)) {
      continue;
    }
    const key = JSON.stringify([message.dataset, message.row, message.column]);
    const existing = latest.get(key);
    if (!existing || message.timestamp > existing.timestamp) {
      latest.set(key, message);
    }
  }

  for (const message of latest.values()) {
    const { dataset, row, column } = message;

    const [known] = sqlite.runQuery<{ timestamp: string }>(
      db,
      `SELECT timestamp FROM messages_crdt
         WHERE dataset = ? AND row = ? AND column = ?
         ORDER BY timestamp DESC LIMIT 1`,
      [dataset, row, column],
      true,
    );
    if (known && known.timestamp >= message.timestamp) {
      continue;
    }

    let value: string | number | null;
    try {
      value = deserializeValue(message.value);
    } catch {
      // Written by a newer version in a format this one can't read
      continue;
    }

    // `dataset` and `column` come from the list above, never from the
    // message itself
    const [exists] = sqlite.runQuery(
      db,
      `SELECT id FROM ${dataset} WHERE id = ?`,
      [row],
      true,
    );
    if (exists) {
      sqlite.runQuery(db, `UPDATE ${dataset} SET ${column} = ? WHERE id = ?`, [
        value,
        row,
      ]);
    } else {
      sqlite.runQuery(
        db,
        `INSERT INTO ${dataset} (id, ${column}) VALUES (?, ?)`,
        [row, value],
      );
    }
  }
}

type CategoryRow = {
  id: string;
  name: string;
  is_income: number;
  hidden: number;
  group_name: string;
  group_hidden: number;
};

type TransactionRow = {
  id: string;
  date: number;
  amount: number;
  category: string | null;
  transferred_id: string | null;
  starting_balance_flag: number | null;
};

function toDbDate(day: string): number {
  return parseInt(day.replace(/-/g, ''), 10);
}

function fromDbDate(date: number): string {
  const value = String(date);
  return `${value.slice(0, 4)}-${value.slice(4, 6)}-${value.slice(6, 8)}`;
}

/**
 * A month's totals and each expense category's budgeted and spent amounts.
 * Uses the insights definitions, so the numbers match the dashboard. Only
 * amounts, dates and category names are read.
 */
export function getBudgetTotals(db: Database, month: string): BudgetTotals {
  const period = getSingleMonthPeriod(month);

  const categoryRows = sqlite.runQuery<CategoryRow>(
    db,
    `SELECT c.id, c.name, c.is_income, c.hidden,
            g.name AS group_name, g.hidden AS group_hidden
       FROM categories c
       JOIN category_groups g ON g.id = c.cat_group
       WHERE c.tombstone = 0 AND g.tombstone = 0
       ORDER BY g.is_income, g.sort_order, g.id, c.sort_order, c.id`,
    [],
    true,
  );
  const categories: InsightsCategory[] = categoryRows.map(row => ({
    id: row.id,
    name: row.name,
    isIncome: row.is_income === 1,
  }));

  const transactionRows = sqlite.runQuery<TransactionRow>(
    db,
    `SELECT t.id, t.date, t.amount, t.transferred_id, t.starting_balance_flag,
            COALESCE(cm.transferId, t.category) AS category
       FROM transactions t
       JOIN accounts a ON a.id = t.acct
       LEFT JOIN category_mapping cm ON cm.id = t.category
       LEFT JOIN transactions p ON p.id = t.parent_id
       WHERE t.tombstone = 0
         AND t.isParent = 0
         AND NOT (t.isChild = 1 AND COALESCE(p.tombstone, 0) = 1)
         AND a.offbudget = 0
         AND t.date >= ? AND t.date <= ?`,
    [toDbDate(period.start), toDbDate(period.end)],
    true,
  );
  const transactions: InsightsTransaction[] = transactionRows.map(row => ({
    id: row.id,
    date: fromDbDate(row.date),
    amount: row.amount,
    category: row.category,
    payee: null,
    notes: null,
    isTransfer: row.transferred_id != null,
    isStartingBalance: row.starting_balance_flag === 1,
    isOffBudget: false,
  }));

  const [budgetType] = sqlite.runQuery<{ value: string }>(
    db,
    `SELECT value FROM preferences WHERE id = 'budgetType'`,
    [],
    true,
  );
  const budgetTable =
    budgetType?.value === 'tracking' ? 'reflect_budgets' : 'zero_budgets';
  const budgeted = new Map(
    sqlite
      .runQuery<{ category: string; amount: number | null }>(
        db,
        `SELECT category, amount FROM ${budgetTable} WHERE month = ?`,
        [parseInt(month.replace('-', ''), 10)],
        true,
      )
      .map(row => [row.category, row.amount ?? 0]),
  );

  const summary = summarise(transactions, categories, []);
  const spentByCategory = new Map(
    getSpendingByCategory(transactions, categories).map(row => [
      row.id,
      row.total,
    ]),
  );

  return {
    spent: summary.spent,
    earned: summary.earned,
    saved: summary.saved,
    categories: categoryRows
      .filter(row => row.is_income !== 1)
      .map(row => ({
        isHidden: row.hidden === 1 || row.group_hidden === 1,
        group: row.group_name,
        name: row.name,
        budgeted: budgeted.get(row.id) ?? 0,
        spent: spentByCategory.get(row.id) ?? 0,
      }))
      // A hidden or unused category is only worth a row when it has numbers
      .filter(row => row.budgeted !== 0 || row.spent !== 0 || !row.isHidden)
      .map(({ isHidden: _isHidden, ...category }) => category),
  };
}
