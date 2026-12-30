import {
  createFixtureTransactions,
  fixtureMonths,
  fixtureRecurringPayments,
  fixtureVendingMachinePayee,
} from '#mocks/fixture-budget';

import type { InsightsTransaction } from './insights';
import { detectRecurringPayments } from './recurring';

let nextId = 0;

function payment(
  payee: string,
  date: string,
  amount: number,
  fields: Partial<InsightsTransaction> = {},
): InsightsTransaction {
  nextId += 1;
  return {
    id: `t${nextId}`,
    date,
    amount,
    category: null,
    payee,
    notes: null,
    isTransfer: false,
    isStartingBalance: false,
    isOffBudget: false,
    ...fields,
  };
}

const payees = [
  { id: 'gym', name: 'Gym' },
  { id: 'paper', name: 'Newspaper' },
  { id: 'insurance', name: 'Insurance' },
  { id: 'shop', name: 'Corner shop' },
];

describe('detectRecurringPayments', () => {
  it('finds a monthly payment and predicts the next one', () => {
    const latest = payment('gym', '2026-06-01', -2500);
    const [gym] = detectRecurringPayments(
      [
        payment('gym', '2026-03-01', -2500),
        payment('gym', '2026-04-01', -2500),
        payment('gym', '2026-05-03', -2500),
        latest,
      ],
      payees,
      '2026-06-10',
    );
    expect(gym).toEqual({
      payeeId: 'gym',
      payeeName: 'Gym',
      frequency: 'monthly',
      count: 4,
      typicalAmount: 2500,
      latestAmount: 2500,
      hasPriceChange: false,
      yearlyCost: 30000,
      lastDate: '2026-06-01',
      lastTransactionId: latest.id,
      nextDate: '2026-07-01',
    });
  });

  it('finds weekly payments within two days of the week', () => {
    const [paper] = detectRecurringPayments(
      [
        payment('paper', '2026-06-01', -350),
        payment('paper', '2026-06-08', -350),
        payment('paper', '2026-06-17', -350),
        payment('paper', '2026-06-22', -350),
      ],
      payees,
      '2026-06-23',
    );
    expect(paper.frequency).toBe('weekly');
    expect(paper.yearlyCost).toBe(350 * 52);
    expect(paper.nextDate).toBe('2026-06-29');
  });

  it('finds yearly payments from more than 12 months of history', () => {
    const [insurance] = detectRecurringPayments(
      [
        payment('insurance', '2024-05-10', -30000),
        payment('insurance', '2025-05-12', -31000),
        payment('insurance', '2026-05-08', -32000),
      ],
      payees,
      '2026-06-01',
    );
    expect(insurance.frequency).toBe('yearly');
    expect(insurance.yearlyCost).toBe(32000);
    expect(insurance.nextDate).toBe('2027-05-08');
  });

  it('needs three payments', () => {
    expect(
      detectRecurringPayments(
        [
          payment('gym', '2026-05-01', -2500),
          payment('gym', '2026-06-01', -2500),
        ],
        payees,
        '2026-06-10',
      ),
    ).toEqual([]);
  });

  it('ignores irregular intervals', () => {
    expect(
      detectRecurringPayments(
        [
          payment('shop', '2026-03-01', -500),
          payment('shop', '2026-03-04', -500),
          payment('shop', '2026-04-20', -500),
          payment('shop', '2026-06-01', -500),
        ],
        payees,
        '2026-06-10',
      ),
    ).toEqual([]);
  });

  it('ignores amounts that differ by more than 15%', () => {
    expect(
      detectRecurringPayments(
        [
          payment('shop', '2026-03-01', -500),
          payment('shop', '2026-04-01', -900),
          payment('shop', '2026-05-01', -1500),
          payment('shop', '2026-06-01', -2600),
        ],
        payees,
        '2026-06-10',
      ),
    ).toEqual([]);
  });

  it('finds a subscription among one-off purchases from the same payee', () => {
    const [found] = detectRecurringPayments(
      [
        payment('shop', '2026-03-05', -899),
        payment('shop', '2026-03-19', -4350),
        payment('shop', '2026-04-05', -899),
        payment('shop', '2026-04-11', -1720),
        payment('shop', '2026-05-05', -899),
        payment('shop', '2026-06-05', -899),
      ],
      payees,
      '2026-06-10',
    );
    expect(found.typicalAmount).toBe(899);
    expect(found.count).toBe(4);
  });

  it('marks a price change of more than 5%', () => {
    const [gym] = detectRecurringPayments(
      [
        payment('gym', '2026-02-01', -2500),
        payment('gym', '2026-03-01', -2500),
        payment('gym', '2026-04-01', -2500),
        payment('gym', '2026-05-01', -2500),
        payment('gym', '2026-06-01', -3200),
      ],
      payees,
      '2026-06-10',
    );
    expect(gym.typicalAmount).toBe(2500);
    expect(gym.latestAmount).toBe(3200);
    expect(gym.hasPriceChange).toBe(true);
    expect(gym.yearlyCost).toBe(3200 * 12);
    expect(gym.lastDate).toBe('2026-06-01');
  });

  it('has no price change within 5%', () => {
    const [gym] = detectRecurringPayments(
      [
        payment('gym', '2026-04-01', -2500),
        payment('gym', '2026-05-01', -2500),
        payment('gym', '2026-06-01', -2600),
      ],
      payees,
      '2026-06-10',
    );
    expect(gym.hasPriceChange).toBe(false);
  });

  it('drops a payment that stopped more than a cycle ago', () => {
    expect(
      detectRecurringPayments(
        [
          payment('gym', '2026-01-01', -2500),
          payment('gym', '2026-02-01', -2500),
          payment('gym', '2026-03-01', -2500),
        ],
        payees,
        '2026-06-10',
      ),
    ).toEqual([]);
  });

  it('ignores transfers, starting balances and money in', () => {
    expect(
      detectRecurringPayments(
        [
          payment('gym', '2026-04-01', -2500, { isTransfer: true }),
          payment('gym', '2026-05-01', -2500, { isTransfer: true }),
          payment('gym', '2026-06-01', -2500, { isTransfer: true }),
          payment('paper', '2026-04-01', 2500),
          payment('paper', '2026-05-01', 2500),
          payment('paper', '2026-06-01', 2500),
        ],
        payees,
        '2026-06-10',
      ),
    ).toEqual([]);
  });

  it('keeps the day of the month when a month is shorter', () => {
    const [gym] = detectRecurringPayments(
      [
        payment('gym', '2025-11-30', -2500),
        payment('gym', '2025-12-31', -2500),
        payment('gym', '2026-01-31', -2500),
      ],
      payees,
      '2026-02-02',
    );
    expect(gym.nextDate).toBe('2026-02-28');
  });
});

describe('detectRecurringPayments on the fixture budget', () => {
  const fixture = createFixtureTransactions();
  const today = `${fixtureMonths[fixtureMonths.length - 1]}-30`;
  const recurring = detectRecurringPayments(
    fixture.map((transaction, index): InsightsTransaction => ({
      id: String(index),
      date: transaction.date,
      amount: transaction.amount,
      category: transaction.category,
      // The fixture has one payee per name
      payee: transaction.payee,
      notes: transaction.notes ?? null,
      isTransfer: transaction.transferTo != null,
      isStartingBalance: false,
      isOffBudget: false,
    })),
    [...new Set(fixture.map(transaction => transaction.payee))].map(name => ({
      id: name,
      name,
    })),
    today,
  );
  const byPayee = new Map(recurring.map(row => [row.payeeName, row]));

  it.each(fixtureRecurringPayments)(
    'finds $payee as a monthly payment',
    ({ payee, amount }) => {
      const found = byPayee.get(payee);
      expect(found).toBeDefined();
      expect(found?.frequency).toBe('monthly');
      expect(found?.typicalAmount).toBe(-amount);
      expect(found?.count).toBe(fixtureMonths.length);
      expect(found?.hasPriceChange).toBe(false);
    },
  );

  it('does not flag the vending machine purchases', () => {
    expect(
      fixture.filter(
        transaction => transaction.payee === fixtureVendingMachinePayee,
      ).length,
    ).toBeGreaterThan(20);
    expect(byPayee.has(fixtureVendingMachinePayee)).toBe(false);
  });

  it('finds only the standing orders, direct debits and subscriptions', () => {
    expect([...byPayee.keys()].sort()).toEqual([
      'DARTFORD BOROUGH COUNCIL',
      'HOMELET LETTINGS',
      'MIDJOURNEY INC.',
      'MONEYBOX',
      'VODAFONE LTD',
      'YONDER MEMBERSHIP',
    ]);
  });
});
