import * as db from '#server/db';
import { loadMappings } from '#server/db/mappings';

import { applyMessagesToSnapshot, getBudgetTotals } from './snapshot';

const MONTH = '2026-06';

let foodId: string;
let funId: string;
let incomeId: string;

function getDb() {
  const database = db.getDatabase();
  if (!database) {
    throw new Error('No test database');
  }
  return database;
}

// Categories by name; a new category is sorted before the older ones
function getCategory(name: string, month = MONTH) {
  return getBudgetTotals(getDb(), month).categories.find(
    category => category.name === name,
  );
}

function run(sql: string, params: Array<string | number | null> = []) {
  db.runQuery(sql, params);
}

beforeEach(async () => {
  await global.emptyDatabase()();
  await loadMappings();

  await db.insertAccount({ id: 'current', name: 'Current' });
  await db.insertAccount({ id: 'pension', name: 'Pension', offbudget: 1 });

  const everyday = await db.insertCategoryGroup({ name: 'Everyday' });
  foodId = await db.insertCategory({ name: 'Food', cat_group: everyday });
  funId = await db.insertCategory({ name: 'Fun', cat_group: everyday });
  const income = await db.insertCategoryGroup({ name: 'Income', is_income: 1 });
  incomeId = await db.insertCategory({
    name: 'Wages',
    cat_group: income,
    is_income: 1,
  });

  run(
    'INSERT INTO zero_budgets (id, month, category, amount) VALUES (?,?,?,?)',
    [`202606-${foodId}`, 202606, foodId, 30000],
  );
  run(
    'INSERT INTO zero_budgets (id, month, category, amount) VALUES (?,?,?,?)',
    [`202606-${funId}`, 202606, funId, 5000],
  );

  const add = (fields: Parameters<typeof db.insertTransaction>[0]) =>
    db.insertTransaction({ account: 'current', date: '2026-06-10', ...fields });

  await add({ id: 'food1', amount: -12000, category: foodId, notes: 'secret' });
  await add({ id: 'refund', amount: 2000, category: foodId });
  await add({ id: 'fun1', amount: -7500, category: funId });
  await add({ id: 'wages', amount: 200000, category: incomeId });
  await add({ id: 'loose', amount: -300 });
  // Not counted: another month, off budget, a transfer, a starting balance
  await add({ id: 'may', amount: -9900, category: foodId, date: '2026-05-31' });
  await add({ id: 'off', amount: -9900, category: foodId, account: 'pension' });
  await add({ id: 'moved', amount: -9900, transfer_id: 'elsewhere' });
  await add({ id: 'opening', amount: 50000, starting_balance_flag: true });
});

describe('getBudgetTotals', () => {
  it('sums spending, income and savings for the month', () => {
    const totals = getBudgetTotals(getDb(), MONTH);
    expect(totals.spent).toBe(12000 - 2000 + 7500 + 300);
    expect(totals.earned).toBe(200000);
    expect(totals.saved).toBe(200000 - 17800);
  });

  it('gives each expense category its budgeted and spent amounts', () => {
    const { categories } = getBudgetTotals(getDb(), MONTH);
    expect(categories).toHaveLength(2);
    expect(getCategory('Food')).toEqual({
      group: 'Everyday',
      name: 'Food',
      budgeted: 30000,
      spent: 10000,
    });
    expect(getCategory('Fun')).toEqual({
      group: 'Everyday',
      name: 'Fun',
      budgeted: 5000,
      spent: 7500,
    });
  });

  it('returns nothing but totals and category names', () => {
    const totals = getBudgetTotals(getDb(), MONTH);
    expect(JSON.stringify(totals)).not.toContain('secret');
    expect(Object.keys(totals).sort()).toEqual([
      'categories',
      'earned',
      'saved',
      'spent',
    ]);
  });

  it('reads the tracking budget table for a tracking budget', () => {
    run(
      `INSERT INTO preferences (id, value) VALUES ('budgetType', 'tracking')`,
    );
    run(
      'INSERT INTO reflect_budgets (id, month, category, amount) VALUES (?,?,?,?)',
      [`202606-${foodId}`, 202606, foodId, 11100],
    );
    expect(getCategory('Food')?.budgeted).toBe(11100);
    expect(getCategory('Fun')?.budgeted).toBe(0);
  });

  it('leaves out a hidden category unless it has numbers', () => {
    run('UPDATE categories SET hidden = 1 WHERE id = ?', [funId]);
    expect(getBudgetTotals(getDb(), MONTH).categories).toHaveLength(2);
    expect(
      getBudgetTotals(getDb(), '2026-01').categories.map(
        category => category.name,
      ),
    ).toEqual(['Food']);
  });
});

describe('applyMessagesToSnapshot', () => {
  const message = (
    timestamp: string,
    dataset: string,
    row: string,
    column: string,
    value: string,
  ) => ({ timestamp, dataset, row, column, value });

  it('applies newer changes and new rows', () => {
    applyMessagesToSnapshot(getDb(), [
      message(
        '2026-06-20T00:00:00.000Z-0000-a',
        'transactions',
        'fun1',
        'amount',
        'N:-9000',
      ),
      message(
        '2026-06-20T00:00:01.000Z-0000-a',
        'transactions',
        'new1',
        'acct',
        'S:current',
      ),
      message(
        '2026-06-20T00:00:01.000Z-0001-a',
        'transactions',
        'new1',
        'date',
        'N:20260620',
      ),
      message(
        '2026-06-20T00:00:01.000Z-0002-a',
        'transactions',
        'new1',
        'amount',
        'N:-1000',
      ),
      message(
        '2026-06-20T00:00:01.000Z-0003-a',
        'transactions',
        'new1',
        'category',
        `S:${funId}`,
      ),
      message(
        '2026-06-20T00:00:02.000Z-0000-a',
        'zero_budgets',
        `202606-${funId}`,
        'amount',
        'N:20000',
      ),
    ]);
    expect(getCategory('Fun')).toEqual({
      group: 'Everyday',
      name: 'Fun',
      budgeted: 20000,
      spent: 10000,
    });
  });

  it('keeps the newest of several changes to one cell', () => {
    applyMessagesToSnapshot(getDb(), [
      message(
        '2026-06-20T00:00:05.000Z-0000-a',
        'transactions',
        'fun1',
        'amount',
        'N:-100',
      ),
      message(
        '2026-06-20T00:00:03.000Z-0000-a',
        'transactions',
        'fun1',
        'amount',
        'N:-900',
      ),
    ]);
    expect(getCategory('Fun')?.spent).toBe(100);
  });

  it('skips a change the copy already has something newer for', () => {
    run(
      `INSERT INTO messages_crdt (timestamp, dataset, row, column, value)
         VALUES (?, 'transactions', 'fun1', 'amount', ?)`,
      ['2026-06-21T00:00:00.000Z-0000-b', 'N:-7500'],
    );
    applyMessagesToSnapshot(getDb(), [
      message(
        '2026-06-20T00:00:00.000Z-0000-a',
        'transactions',
        'fun1',
        'amount',
        'N:-1',
      ),
    ]);
    expect(getCategory('Fun')?.spent).toBe(7500);
  });

  it('applies deletions', () => {
    applyMessagesToSnapshot(getDb(), [
      message(
        '2026-06-20T00:00:00.000Z-0000-a',
        'transactions',
        'fun1',
        'tombstone',
        'N:1',
      ),
    ]);
    expect(getCategory('Fun')?.spent).toBe(0);
  });

  it('ignores tables and columns the totals do not need', () => {
    applyMessagesToSnapshot(getDb(), [
      message(
        '2026-06-20T00:00:00.000Z-0000-a',
        'transactions',
        'food1',
        'notes',
        'S:changed',
      ),
      message(
        '2026-06-20T00:00:00.000Z-0001-a',
        'payees',
        'p1',
        'name',
        'S:Someone',
      ),
      message(
        '2026-06-20T00:00:00.000Z-0002-a',
        'transactions; DROP TABLE accounts',
        'x',
        'amount',
        'N:1',
      ),
      message(
        '2026-06-20T00:00:00.000Z-0003-a',
        'transactions',
        'food1',
        'amount = 0, notes',
        'N:1',
      ),
      message(
        '2026-06-20T00:00:00.000Z-0004-a',
        'transactions',
        'food1',
        'amount',
        'X16:whatever',
      ),
    ]);
    const [row] = db.runQuery<{ notes: string; amount: number }>(
      'SELECT notes, amount FROM transactions WHERE id = ?',
      ['food1'],
      true,
    );
    expect(row).toEqual({ notes: 'secret', amount: -12000 });
    expect(
      db.runQuery('SELECT id FROM payees WHERE id = ?', ['p1'], true),
    ).toEqual([]);
  });
});
