// A small, deterministic budget used to develop and test the additional
// features (statement import, spending flags, insights, stores, recurring
// payments). It contains no real data.
//
// This module has no imports on purpose: it is loaded by unit tests and by
// `packages/api/bin/create-fixture-budget.mts`, which runs it directly in Node.

export type FixtureAccountName = 'Barclays' | 'Yonder';

export type FixtureCategoryName =
  | 'Food'
  | 'Snacks'
  | 'Travel'
  | 'Bills'
  | 'Subscriptions'
  | 'Random purchases'
  | 'Gifts'
  | 'Old bills'
  | 'Savings'
  | 'Income';

export type FixtureTransaction = {
  account: FixtureAccountName;
  date: string;
  payee: string;
  // Integer amount in pence; spending is negative
  amount: number;
  category: FixtureCategoryName | null;
  notes?: string;
  // Set on the Barclays side of a card payment
  transferTo?: FixtureAccountName;
};

export const fixtureBudgetName = 'Fixture budget';

export const fixtureMonths = [
  '2026-07',
  '2026-08',
  '2026-09',
  '2026-10',
  '2026-11',
  '2026-12',
];

export const fixtureAccounts: Array<{
  name: FixtureAccountName;
  startingBalance: number;
}> = [
  { name: 'Barclays', startingBalance: 150000 },
  { name: 'Yonder', startingBalance: 0 },
];

export const fixtureCategoryGroups: Array<{
  name: string;
  isIncome: boolean;
  categories: FixtureCategoryName[];
}> = [
  {
    name: 'Usual Expenses',
    isIncome: false,
    categories: [
      'Food',
      'Snacks',
      'Travel',
      'Bills',
      'Subscriptions',
      'Random purchases',
      'Gifts',
      'Old bills',
    ],
  },
  { name: 'Investments and Savings', isIncome: false, categories: ['Savings'] },
  { name: 'Income', isIncome: true, categories: ['Income'] },
];

// Monthly budgeted amounts in pence
export const fixtureBudgets: Partial<Record<FixtureCategoryName, number>> = {
  Food: 30000,
  Snacks: 3000,
  Travel: 12000,
  Bills: 90000,
  Subscriptions: 3000,
  'Random purchases': 15000,
  Gifts: 5000,
  'Old bills': 4000,
  Savings: 20000,
};

// The payments that recurring-payment detection is expected to find
export const fixtureRecurringPayments = [
  { payee: 'VODAFONE LTD', amount: -1780, day: 10 },
  { payee: 'MIDJOURNEY INC.', amount: -940, day: 12 },
  { payee: 'YONDER MEMBERSHIP', amount: -1799, day: 3 },
];

export const fixtureVendingMachinePayee = 'SELECTA VENDING';

// mulberry32: a tiny seeded generator, so the fixture never changes
function createRandom(seed: number) {
  let state = seed;
  return function random() {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pad(value: number) {
  return String(value).padStart(2, '0');
}

function daysInMonth(month: string) {
  const [year, monthNumber] = month.split('-').map(Number);
  return new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
}

function weekday(date: string) {
  return new Date(`${date}T00:00:00Z`).getUTCDay();
}

export function createFixtureTransactions(): FixtureTransaction[] {
  const random = createRandom(20261230);
  const transactions: FixtureTransaction[] = [];

  function between(min: number, max: number) {
    return Math.round(min + random() * (max - min));
  }

  function pick<T>(items: T[]): T {
    return items[Math.floor(random() * items.length)];
  }

  function add(transaction: FixtureTransaction) {
    transactions.push(transaction);
  }

  fixtureMonths.forEach((month, monthIndex) => {
    const day = (value: number) => `${month}-${pad(value)}`;

    // Barclays: wages, bills and savings
    add({
      account: 'Barclays',
      date: day(28),
      payee: 'ACME STUDIOS LTD',
      amount: 215000,
      category: 'Income',
      notes: 'WAGES BGC, Counter Credit',
    });
    add({
      account: 'Barclays',
      date: day(1),
      payee: 'HOMELET LETTINGS',
      amount: -75000,
      category: 'Bills',
      notes: 'RENT STO, Standing Order',
    });
    add({
      account: 'Barclays',
      date: day(10),
      payee: 'VODAFONE LTD',
      amount: -1780,
      category: 'Bills',
      notes: '7099338635-1001 DDR, Direct Debit',
    });
    add({
      account: 'Barclays',
      date: day(15),
      payee: 'DARTFORD BOROUGH COUNCIL',
      amount: -12000,
      category: 'Bills',
      notes: 'COUNCIL TAX DDR, Direct Debit',
    });
    add({
      account: 'Barclays',
      date: day(29),
      payee: 'MONEYBOX',
      amount: -20000,
      category: 'Savings',
      notes: 'SAVINGS STO, Standing Order',
    });
    if (monthIndex < 3) {
      add({
        account: 'Barclays',
        date: day(20),
        payee: 'BRITISH GAS ARREARS',
        amount: -4000,
        category: 'Old bills',
        notes: 'REPAYMENT PLAN DDR, Direct Debit',
      });
    }
    if (monthIndex === 4) {
      add({
        account: 'Barclays',
        date: day(7),
        payee: 'Jbrownolfactive',
        amount: 10000,
        category: 'Income',
        notes: 'payout BGC, Counter Credit',
      });
    }

    // The card payment: a transfer from Barclays to Yonder
    add({
      account: 'Barclays',
      date: day(11),
      payee: 'JOSHUA BROWN',
      amount: -between(380, 620) * 100,
      category: null,
      notes: 'YOND59322 FT, Funds Transfer',
      transferTo: 'Yonder',
    });

    // Yonder: subscriptions
    add({
      account: 'Yonder',
      date: day(3),
      payee: 'YONDER MEMBERSHIP',
      amount: -1799,
      category: 'Subscriptions',
    });
    add({
      account: 'Yonder',
      // The charge occasionally lands a day late
      date: day(monthIndex % 3 === 1 ? 13 : 12),
      payee: 'MIDJOURNEY INC.',
      amount: -940,
      category: 'Subscriptions',
      notes: 'USD 12.00',
    });

    // Yonder: day-to-day spending
    for (let dayOfMonth = 1; dayOfMonth <= daysInMonth(month); dayOfMonth++) {
      const date = day(dayOfMonth);
      const isWeekend = weekday(date) === 0 || weekday(date) === 6;

      // Groceries roughly twice a week
      if (random() < 0.3) {
        add({
          account: 'Yonder',
          date,
          payee: pick([
            'TESCO STORES 2345 DARTFORD',
            'TESCO STORES 2345 DARTFORD',
            'Lidl GB Dartford',
            'SAINSBURYS S/MKTS',
          ]),
          amount: -between(900, 6200),
          category: 'Food',
        });
      }

      // Lunch out now and then
      if (!isWeekend && random() < 0.18) {
        add({
          account: 'Yonder',
          date,
          payee: pick(['PRET A MANGER', 'GREGGS PLC']),
          amount: -between(320, 890),
          category: 'Food',
        });
      }

      // Frequent, irregular vending machine purchases on work days
      if (!isWeekend) {
        const visits = random() < 0.55 ? (random() < 0.25 ? 2 : 1) : 0;
        for (let visit = 0; visit < visits; visit++) {
          add({
            account: 'Yonder',
            date,
            payee: fixtureVendingMachinePayee,
            amount: -pick([80, 100, 120, 150, 160, 180, 220]),
            category: 'Snacks',
          });
        }
      }

      // Commuting
      if (!isWeekend && random() < 0.7) {
        add({
          account: 'Yonder',
          date,
          payee: 'TFL TRAVEL CH',
          amount: -pick([280, 340, 560, 680, 810]),
          category: 'Travel',
        });
      }
      if (random() < 0.04) {
        add({
          account: 'Yonder',
          date,
          payee: 'TRAINLINE',
          amount: -between(1800, 6400),
          category: 'Travel',
        });
      }

      // Online shopping
      if (random() < 0.12) {
        add({
          account: 'Yonder',
          date,
          payee: pick([
            'AMAZON.CO.UK',
            'AMAZON.CO.UK',
            'Klarna*Ebay',
            'KLARNA* ARGOS UK',
            'STEAM PURCHASE',
          ]),
          amount: -between(499, 7500),
          category: 'Random purchases',
        });
      }
    }

    // Refunds
    if (monthIndex === 1 || monthIndex === 4) {
      add({
        account: 'Yonder',
        date: day(18),
        payee: 'AMAZON REFUND',
        amount: monthIndex === 1 ? 1299 : 2450,
        category: 'Random purchases',
      });
    }

    // Gifts
    if (monthIndex === 2 || monthIndex === 5) {
      add({
        account: 'Yonder',
        date: day(monthIndex === 5 ? 19 : 8),
        payee: 'JOHN LEWIS',
        amount: monthIndex === 5 ? -8500 : -3200,
        category: 'Gifts',
      });
    }
    if (monthIndex === 5) {
      add({
        account: 'Yonder',
        date: day(21),
        payee: 'NOTONTHEHIGHSTREET',
        amount: -2700,
        category: 'Gifts',
      });
    }
  });

  return transactions.sort((a, b) => (a.date < b.date ? -1 : 1));
}
