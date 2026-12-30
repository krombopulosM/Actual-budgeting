import {
  filterByPeriod,
  getAverageMonthlySpending,
  getCapProgress,
  getDailySpending,
  getFlagTotal,
  getMonthlySpending,
  getMonthsPeriod,
  getPeriodLengthInMonths,
  getPeriodMonths,
  getPreviousPeriod,
  getSpendingByCategory,
  getSpendingByFlag,
  getTopCategories,
  getTopStores,
  getWeekdayIndex,
  getWeekdaySpending,
  getWhatIfSaving,
  parseFlagCaps,
  serializeFlagCaps,
  summarise,
} from './insights';
import type { InsightsCategory, InsightsTransaction } from './insights';
import { defaultSpendingFlags } from './spending-flags';

const flags = defaultSpendingFlags;

const categories: InsightsCategory[] = [
  { id: 'food', name: 'Food', isIncome: false },
  { id: 'snacks', name: 'Snacks', isIncome: false },
  { id: 'income', name: 'Income', isIncome: true },
];

const payees = [
  { id: 'tesco', name: 'Tesco' },
  { id: 'vending', name: 'Vending' },
  { id: 'greggs', name: 'Greggs' },
];

let nextId = 0;
function tx(
  date: string,
  amount: number,
  category: string | null,
  extra: Partial<InsightsTransaction> = {},
): InsightsTransaction {
  return {
    id: `t${nextId++}`,
    date,
    amount,
    category,
    payee: null,
    notes: null,
    isTransfer: false,
    isStartingBalance: false,
    isOffBudget: false,
    ...extra,
  };
}

describe('periods', () => {
  it('builds the last N calendar months ending with the current month', () => {
    expect(getMonthsPeriod(1, '2026-12-15')).toEqual({
      start: '2026-12-01',
      end: '2026-12-31',
    });
    expect(getMonthsPeriod(3, '2026-12-15')).toEqual({
      start: '2026-10-01',
      end: '2026-12-31',
    });
    expect(getMonthsPeriod(12, '2026-02-10')).toEqual({
      start: '2025-03-01',
      end: '2026-02-28',
    });
  });

  it('finds the previous period of whole months', () => {
    expect(getPreviousPeriod(getMonthsPeriod(1, '2026-03-15'))).toEqual({
      start: '2026-02-01',
      end: '2026-02-28',
    });
    expect(getPreviousPeriod(getMonthsPeriod(3, '2026-12-15'))).toEqual({
      start: '2026-07-01',
      end: '2026-09-30',
    });
  });

  it('finds the previous period of a custom range by its length in days', () => {
    expect(
      getPreviousPeriod({ start: '2026-12-10', end: '2026-12-19' }),
    ).toEqual({ start: '2026-11-30', end: '2026-12-09' });
  });

  it('lists months and measures length', () => {
    const period = getMonthsPeriod(3, '2026-12-15');
    expect(getPeriodMonths(period)).toEqual(['2026-10', '2026-11', '2026-12']);
    expect(getPeriodLengthInMonths(period)).toBe(3);
    expect(
      getPeriodLengthInMonths({ start: '2026-01-01', end: '2026-12-30' }),
    ).toBeCloseTo(11.96, 1);
  });

  it('filters transactions to a period, inclusive', () => {
    const rows = [
      tx('2026-11-30', -100, 'food'),
      tx('2026-12-01', -100, 'food'),
      tx('2026-12-31', -100, 'food'),
      tx('2027-01-01', -100, 'food'),
    ];
    expect(
      filterByPeriod(rows, getMonthsPeriod(1, '2026-12-15')).map(r => r.date),
    ).toEqual(['2026-12-01', '2026-12-31']);
  });
});

describe('summarise', () => {
  it('counts spending, income and saved', () => {
    const summary = summarise(
      [
        tx('2026-12-01', 200000, 'income'),
        tx('2026-12-02', -5000, 'food'),
        tx('2026-12-03', -250, 'snacks'),
      ],
      categories,
      flags,
    );
    expect(summary.spent).toBe(5250);
    expect(summary.earned).toBe(200000);
    expect(summary.saved).toBe(194750);
  });

  it('lets a refund reduce spending', () => {
    const summary = summarise(
      [tx('2026-12-02', -5000, 'food'), tx('2026-12-05', 1200, 'food')],
      categories,
      flags,
    );
    expect(summary.spent).toBe(3800);
    expect(summary.earned).toBe(0);
  });

  it('counts uncategorised money out as spending but not money in', () => {
    const summary = summarise(
      [tx('2026-12-02', -700, null), tx('2026-12-03', 900, null)],
      categories,
      flags,
    );
    expect(summary.spent).toBe(700);
    expect(summary.earned).toBe(0);
  });

  it('ignores transfers, starting balances and off-budget accounts', () => {
    const summary = summarise(
      [
        tx('2026-12-02', -40000, null, { isTransfer: true }),
        tx('2026-12-02', 40000, null, { isTransfer: true }),
        tx('2026-12-02', -9900, 'food', { isTransfer: true }),
        tx('2026-12-01', -50000, 'income', { isStartingBalance: true }),
        tx('2026-12-01', 150000, 'income', { isStartingBalance: true }),
        tx('2026-12-04', -1000, 'food', { isOffBudget: true }),
        tx('2026-12-04', 1000, 'income', { isOffBudget: true }),
      ],
      categories,
      flags,
    );
    expect(summary).toEqual({
      spent: 0,
      earned: 0,
      saved: 0,
      wasted: 0,
      luxury: 0,
      luxuryShare: 0,
    });
  });

  it('measures wasted spending and the luxury share', () => {
    const summary = summarise(
      [
        tx('2026-12-02', -6000, 'food', { notes: 'big shop #essential' }),
        tx('2026-12-03', -3000, 'food', { notes: '#luxury' }),
        tx('2026-12-04', -1000, 'snacks', { notes: '#unnecessary' }),
        tx('2026-12-05', 100000, 'income', { notes: '#unnecessary' }),
      ],
      categories,
      flags,
    );
    expect(summary.spent).toBe(10000);
    expect(summary.wasted).toBe(1000);
    expect(summary.luxury).toBe(3000);
    expect(summary.luxuryShare).toBeCloseTo(0.3);
  });
});

describe('breakdowns', () => {
  const rows = [
    tx('2026-11-02', -4000, 'food', { payee: 'tesco', notes: '#essential' }),
    tx('2026-11-03', -160, 'snacks', {
      payee: 'vending',
      notes: '#unnecessary',
    }),
    tx('2026-12-01', -220, 'snacks', {
      payee: 'vending',
      notes: '#unnecessary',
    }),
    tx('2026-12-01', -180, 'snacks', {
      payee: 'vending',
      notes: '#unnecessary',
    }),
    tx('2026-12-02', -900, 'food', { payee: 'greggs', notes: '#unnecessary' }),
    tx('2026-12-07', -2500, 'food', { payee: 'tesco' }),
    tx('2026-12-08', -300, null, { payee: 'greggs', notes: '#luxury' }),
    tx('2026-12-09', 500, 'food', { payee: 'tesco' }),
    tx('2026-12-10', 210000, 'income'),
  ];
  const period = { start: '2026-11-01', end: '2026-12-31' };

  it('totals spending by category, largest first', () => {
    expect(getSpendingByCategory(rows, categories)).toEqual([
      { id: 'food', name: 'Food', total: 6900, count: 4 },
      { id: 'snacks', name: 'Snacks', total: 560, count: 3 },
      { id: null, name: null, total: 300, count: 1 },
    ]);
  });

  it('totals spending by flag with unflagged last', () => {
    expect(getSpendingByFlag(rows, categories, flags)).toEqual([
      { tag: 'essential', total: 4000, count: 1 },
      { tag: 'luxury', total: 300, count: 1 },
      { tag: 'unnecessary', total: 1460, count: 4 },
      { tag: null, total: 2000, count: 2 },
    ]);
  });

  it('the breakdowns add up to the total spent', () => {
    const { spent } = summarise(rows, categories, flags);
    const sum = (values: Array<{ total: number }>) =>
      values.reduce((total, value) => total + value.total, 0);
    expect(sum(getSpendingByCategory(rows, categories))).toBe(spent);
    expect(sum(getSpendingByFlag(rows, categories, flags))).toBe(spent);
    expect(sum(getMonthlySpending(rows, categories, flags, period))).toBe(
      spent,
    );
    expect(sum(getDailySpending(rows, categories, period))).toBe(spent);
    expect(
      getWeekdaySpending(rows, categories).reduce((a, b) => a + b, 0),
    ).toBe(spent);
  });

  it('splits monthly spending by flag and averages it', () => {
    const months = getMonthlySpending(rows, categories, flags, period);
    expect(months).toEqual([
      {
        month: '2026-11',
        total: 4160,
        byFlag: { essential: 4000, luxury: 0, unnecessary: 160 },
        unflagged: 0,
      },
      {
        month: '2026-12',
        total: 3600,
        byFlag: { essential: 0, luxury: 300, unnecessary: 1300 },
        unflagged: 2000,
      },
    ]);
    expect(getAverageMonthlySpending(months)).toBe(3880);
    expect(getAverageMonthlySpending([])).toBe(0);
  });

  it('includes months and days with no spending', () => {
    const quiet = { start: '2026-09-01', end: '2026-11-30' };
    expect(
      getMonthlySpending(rows, categories, flags, quiet).map(m => m.total),
    ).toEqual([0, 0, 4160]);
    const days = getDailySpending(rows, categories, {
      start: '2026-12-01',
      end: '2026-12-03',
    });
    expect(days).toEqual([
      { date: '2026-12-01', total: 400 },
      { date: '2026-12-02', total: 900 },
      { date: '2026-12-03', total: 0 },
    ]);
  });

  it('groups spending by weekday, Monday first', () => {
    // 2026-12-07 is a Monday
    expect(getWeekdayIndex('2026-12-07')).toBe(0);
    expect(getWeekdayIndex('2026-12-13')).toBe(6);
    const totals = getWeekdaySpending(
      [tx('2026-12-07', -100, 'food'), tx('2026-12-13', -300, 'food')],
      categories,
    );
    expect(totals).toEqual([100, 0, 0, 0, 0, 0, 300]);
  });

  it('ranks top stores for a flag by total and by count', () => {
    expect(
      getTopStores(rows, categories, payees, flags, 'unnecessary', 'total'),
    ).toEqual([
      { id: 'greggs', name: 'Greggs', total: 900, count: 1 },
      { id: 'vending', name: 'Vending', total: 560, count: 3 },
    ]);
    expect(
      getTopStores(rows, categories, payees, flags, 'unnecessary', 'count').map(
        row => row.id,
      ),
    ).toEqual(['vending', 'greggs']);
    expect(
      getTopStores(rows, categories, payees, flags, 'unnecessary', 'total', 1),
    ).toHaveLength(1);
  });

  it('ranks top categories for a flag', () => {
    expect(
      getTopCategories(rows, categories, flags, 'unnecessary', 'total'),
    ).toEqual([
      { id: 'food', name: 'Food', total: 900, count: 1 },
      { id: 'snacks', name: 'Snacks', total: 560, count: 3 },
    ]);
    expect(
      getTopCategories(rows, categories, flags, 'luxury', 'total'),
    ).toEqual([{ id: null, name: null, total: 300, count: 1 }]);
  });

  it('totals a flag', () => {
    expect(getFlagTotal(rows, categories, flags, 'unnecessary')).toBe(1460);
    expect(getFlagTotal(rows, categories, flags, 'luxury')).toBe(300);
  });
});

describe('what-if', () => {
  it('halves the average monthly spend', () => {
    const period = getMonthsPeriod(3, '2026-12-15');
    expect(getWhatIfSaving(9000, period)).toEqual({
      perMonth: 1500,
      perYear: 18000,
    });
  });

  it('takes another fraction', () => {
    expect(
      getWhatIfSaving(10000, getMonthsPeriod(1, '2026-12-15'), 0.25),
    ).toEqual({ perMonth: 2500, perYear: 30000 });
  });
});

describe('flag caps', () => {
  it('round-trips caps', () => {
    const caps = { unnecessary: 5000, luxury: 12000 };
    expect(parseFlagCaps(serializeFlagCaps(caps))).toEqual(caps);
  });

  it('ignores unreadable or invalid caps', () => {
    expect(parseFlagCaps(undefined)).toEqual({});
    expect(parseFlagCaps('nope')).toEqual({});
    expect(parseFlagCaps('[1]')).toEqual({});
    expect(
      parseFlagCaps('{"a":0,"b":-5,"c":"9","d":12.5,"unnecessary":5000}'),
    ).toEqual({ unnecessary: 5000 });
  });

  it('reports progress against a cap', () => {
    expect(getCapProgress(2500, 5000)).toEqual({
      spent: 2500,
      cap: 5000,
      fraction: 0.5,
      remaining: 2500,
      isOver: false,
    });
    expect(getCapProgress(6000, 5000)).toMatchObject({
      fraction: 1.2,
      remaining: -1000,
      isOver: true,
    });
  });
});
