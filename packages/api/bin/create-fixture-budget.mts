#!/usr/bin/env node
// Creates the fixture budget used to develop and test the additional
// features, and writes it as an Actual export that can be imported from the
// "Import my budget" → "Actual" screen (or with `api.importBudget`).
//
// Usage (after `yarn build:api`):
//   node packages/api/bin/create-fixture-budget.mts [output.zip]
//
// Never use real data for development; use this budget instead.
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

import * as api from '@actual-app/api';
import {
  createFixtureTransactions,
  fixtureAccounts,
  fixtureBudgetName,
  fixtureBudgets,
  fixtureCategoryGroups,
  fixtureMonths,
} from '@actual-app/core/mocks/fixture-budget';

const output = resolve(process.argv[2] ?? 'data/fixture-budget.zip');
const dataDir = mkdtempSync(join(tmpdir(), 'actual-fixture-'));

await api.init({ dataDir });

try {
  await api.runImport(fixtureBudgetName, async () => {
    // Replace the default categories with the fixture's own
    const defaultGroups = await api.getCategoryGroups();
    const incomeGroup = defaultGroups.find(group => group.is_income);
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

    for (const group of defaultGroups) {
      if (!group.is_income) {
        await api.deleteCategoryGroup(group.id);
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
    const transactions = createFixtureTransactions();

    for (const account of fixtureAccounts) {
      await api.addTransactions(
        accountIds.get(account.name)!,
        transactions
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
              cleared: true,
              ...(transferPayee
                ? { payee: transferPayee.id }
                : {
                    payee_name: transaction.payee,
                    imported_payee: transaction.payee,
                    category: transaction.category
                      ? categoryIds.get(transaction.category)
                      : undefined,
                  }),
            };
          }),
        { runTransfers: true, learnCategories: false },
      );
    }

    await api.setPreference('dateFormat', 'dd/MM/yyyy');

    for (const month of fixtureMonths) {
      for (const [name, amount] of Object.entries(fixtureBudgets)) {
        await api.setBudgetAmount(month, categoryIds.get(name)!, amount);
      }
    }
  });

  writeFileSync(output, await api.exportBudget());
  console.log(`Fixture budget written to ${output}`);
} finally {
  await api.shutdown();
  rmSync(dataDir, { recursive: true, force: true });
}
