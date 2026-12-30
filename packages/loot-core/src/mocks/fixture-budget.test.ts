import {
  createFixtureTransactions,
  fixtureMonths,
  fixtureRecurringPayments,
  fixtureVendingMachinePayee,
} from './fixture-budget';

describe('fixture budget', () => {
  const transactions = createFixtureTransactions();

  test('is deterministic', () => {
    expect(createFixtureTransactions()).toEqual(transactions);
  });

  test('covers six months in date order', () => {
    expect(fixtureMonths).toHaveLength(6);
    expect(transactions[0].date.slice(0, 7)).toBe(fixtureMonths[0]);
    expect(transactions.at(-1)?.date.slice(0, 7)).toBe(fixtureMonths.at(-1));
    expect(transactions.map(t => t.date)).toEqual(
      transactions.map(t => t.date).sort(),
    );
  });

  test('has each recurring payment once a month', () => {
    for (const recurring of fixtureRecurringPayments) {
      const payments = transactions.filter(t => t.payee === recurring.payee);
      expect(payments).toHaveLength(fixtureMonths.length);
      expect(payments.every(t => t.amount === recurring.amount)).toBe(true);
    }
  });

  test('pays the card with a monthly transfer from Barclays', () => {
    const transfers = transactions.filter(t => t.transferTo);
    expect(transfers).toHaveLength(fixtureMonths.length);
    expect(
      transfers.every(
        t => t.account === 'Barclays' && t.transferTo === 'Yonder',
      ),
    ).toBe(true);
    expect(transfers.every(t => t.category === null)).toBe(true);
  });

  test('includes refunds as positive amounts in an expense category', () => {
    const refunds = transactions.filter(
      t => t.amount > 0 && t.category === 'Random purchases',
    );
    expect(refunds.length).toBeGreaterThan(0);
  });

  test('has frequent, irregular vending machine purchases', () => {
    const purchases = transactions.filter(
      t => t.payee === fixtureVendingMachinePayee,
    );
    expect(purchases.length).toBeGreaterThan(fixtureMonths.length * 8);
    expect(new Set(purchases.map(t => t.amount)).size).toBeGreaterThan(3);
  });
});
