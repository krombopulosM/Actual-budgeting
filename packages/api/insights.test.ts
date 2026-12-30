// Checks the insights metric definitions against Actual's own budget page:
// for every month of the fixture budget, "Spent" and the per-category totals
// must be the same numbers.
import * as fs from 'fs/promises';
import * as path from 'path';

import {
  createFixtureTransactions,
  fixtureAccounts,
  fixtureCategoryGroups,
  fixtureMonths,
} from '@actual-app/core/mocks/fixture-budget';
import {
  filterByPeriod,
  getSingleMonthPeriod,
  getSpendingByCategory,
  summarise,
} from '@actual-app/core/shared/insights';
import type {
  InsightsCategory,
  InsightsTransaction,
} from '@actual-app/core/shared/insights';
import { defaultSpendingFlags } from '@actual-app/core/shared/spending-flags';
import { vi } from 'vitest';

import * as api from './index';

declare global {
  var IS_TESTING: boolean;
  var currentMonth: string | null;
}

vi.mock(
  '../loot-core/src/platform/server/fs/index.api',
  async importOriginal => {
    const actual = (await importOriginal()) as Record<string, unknown>;
    const pathMod = await import('path');
    const lootCoreRoot = pathMod.join(__dirname, '..', 'loot-core');
    return {
      ...actual,
      migrationsPath: pathMod.join(lootCoreRoot, 'migrations'),
      bundledDatabasePath: pathMod.join(lootCoreRoot, 'default-db.sqlite'),
      demoBudgetPath: pathMod.join(lootCoreRoot, 'demo-budget'),
    };
  },
);

const budgetName = 'insights-test-budget';
const budgetsPath = path.join(__dirname, '/mocks/budgets/');
const budgetPath = path.join(budgetsPath, budgetName);
const templatePath = path.join(
  __dirname,
  '/../loot-core/src/mocks/files/default-budget-template',
);

global.IS_TESTING = true;

let categories: InsightsCategory[] = [];
let transactions: InsightsTransaction[] = [];

beforeAll(async () => {
  await fs.rm(budgetPath, { force: true, recursive: true });
  await fs.mkdir(budgetPath, { recursive: true });
  for (const file of ['metadata.json', 'db.sqlite']) {
    await fs.copyFile(
      path.join(templatePath, file),
      path.join(budgetPath, file),
    );
  }

  global.currentMonth = fixtureMonths[fixtureMonths.length - 1];
  await api.init({ dataDir: budgetsPath });
  await api.loadBudget(budgetName);

  // Load the fixture budget
  const defaultGroups = await api.getCategoryGroups();
  const incomeGroup = defaultGroups.find(group => group.is_income);
  for (const group of defaultGroups) {
    if (!group.is_income) {
      await api.deleteCategoryGroup(group.id);
    }
  }
  const categoryIds = new Map<string, string>();
  for (const group of fixtureCategoryGroups) {
    const groupId = group.isIncome
      ? incomeGroup!.id
      : await api.createCategoryGroup({ name: group.name });
    for (const name of group.categories) {
      const existing = group.isIncome
        ? incomeGroup!.categories?.find(category => category.name === name)
        : undefined;
      categoryIds.set(
        name,
        existing?.id ??
          (await api.createCategory({
            name,
            group_id: groupId,
            is_income: group.isIncome,
          })),
      );
    }
  }

  const accountIds = new Map<string, string>();
  for (const account of fixtureAccounts) {
    accountIds.set(
      account.name,
      await api.createAccount(
        { name: account.name, offbudget: false },
        account.startingBalance,
      ),
    );
  }

  const payees = await api.getPayees();
  const fixtureTransactions = createFixtureTransactions();
  for (const account of fixtureAccounts) {
    await api.addTransactions(
      accountIds.get(account.name)!,
      fixtureTransactions
        .filter(transaction => transaction.account === account.name)
        .map(transaction => {
          const transferPayee = transaction.transferTo
            ? payees.find(
                payee =>
                  payee.transfer_acct ===
                  accountIds.get(transaction.transferTo!),
              )
            : undefined;
          return {
            date: transaction.date,
            amount: transaction.amount,
            notes: transaction.notes,
            ...(transferPayee
              ? { payee: transferPayee.id }
              : {
                  payee_name: transaction.payee,
                  category: transaction.category
                    ? categoryIds.get(transaction.category)
                    : undefined,
                }),
          };
        }),
      { runTransfers: true, learnCategories: false },
    );
  }

  // Reload so that budget months exist back to the first transaction
  await api.loadBudget(budgetName);

  // Read it back the way the insights screens see it
  categories = (await api.getCategories()).map(category => ({
    id: category.id,
    name: category.name,
    isIncome: Boolean(category.is_income),
  }));

  transactions = [];
  for (const accountId of accountIds.values()) {
    const rows = await api.getTransactions(
      accountId,
      '2000-01-01',
      '2100-01-01',
    );
    for (const row of rows) {
      transactions.push({
        id: row.id,
        date: row.date,
        amount: row.amount,
        category: row.category ?? null,
        payee: row.payee ?? null,
        notes: row.notes ?? null,
        isTransfer: Boolean(row.transfer_id),
        isStartingBalance: Boolean(row.starting_balance_flag),
        isOffBudget: false,
      });
    }
  }
}, 120_000);

afterAll(async () => {
  global.currentMonth = null;
  await api.shutdown();
  await fs.rm(budgetPath, { force: true, recursive: true });
});

describe('insights metrics against the budget page', () => {
  test('the fixture loaded', () => {
    expect(transactions.length).toBeGreaterThan(300);
  });

  test.each(fixtureMonths)('%s matches the budget page', async month => {
    const budget = await api.getBudgetMonth(month);
    const inMonth = filterByPeriod(transactions, getSingleMonthPeriod(month));

    // "Spent" on the budget page is negative; the insights total is positive
    const summary = summarise(inMonth, categories, defaultSpendingFlags);
    expect(summary.spent).toBeGreaterThan(0);
    expect(summary.spent + budget.totalSpent).toBe(0);

    const byCategory = new Map(
      getSpendingByCategory(inMonth, categories).map(row => [
        row.id,
        row.total,
      ]),
    );
    for (const group of budget.categoryGroups) {
      if (group.is_income) {
        continue;
      }
      for (const category of group.categories ?? []) {
        expect(
          (byCategory.get(String(category.id)) ?? 0) + Number(category.spent),
          `${month} ${String(category.name)}`,
        ).toBe(0);
      }
    }

    // Income matches what the budget page received in the month
    expect(summary.earned).toBe(budget.totalIncome);
  });
});
