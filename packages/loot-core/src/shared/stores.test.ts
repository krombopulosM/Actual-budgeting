import type { InsightsCategory, InsightsTransaction } from './insights';
import { defaultSpendingFlags } from './spending-flags';
import {
  getMergeSuggestions,
  getStoreStats,
  normalizeStoreName,
  sortStores,
} from './stores';

const flags = defaultSpendingFlags;

const categories: InsightsCategory[] = [
  { id: 'food', name: 'Food', isIncome: false },
  { id: 'income', name: 'Income', isIncome: true },
];

const payees = [
  { id: 'tesco', name: 'Tesco' },
  { id: 'vending', name: 'Vending' },
  { id: 'employer', name: 'Employer' },
];

let nextId = 0;

function transaction(
  payee: string | null,
  date: string,
  amount: number,
  fields: Partial<InsightsTransaction> = {},
): InsightsTransaction {
  nextId += 1;
  return {
    id: `t${nextId}`,
    date,
    amount,
    category: 'food',
    payee,
    notes: null,
    isTransfer: false,
    isStartingBalance: false,
    isOffBudget: false,
    ...fields,
  };
}

const period = { start: '2026-05-01', end: '2026-06-30' };

const transactions = [
  // The period before
  transaction('tesco', '2026-03-10', -1000),
  transaction('vending', '2026-04-10', -900),
  // The period
  transaction('tesco', '2026-05-02', -2000, { notes: '#essential' }),
  transaction('tesco', '2026-05-20', -3000, { notes: 'treats #luxury' }),
  transaction('tesco', '2026-06-15', -1000),
  transaction('tesco', '2026-06-18', 500),
  transaction('vending', '2026-06-01', -150, { notes: '#unnecessary' }),
  transaction('vending', '2026-06-02', -150, { notes: '#unnecessary' }),
  transaction(null, '2026-06-03', -700),
  // Not spending
  transaction('employer', '2026-06-28', 200000, { category: 'income' }),
  transaction('tesco', '2026-06-20', -5000, { isTransfer: true }),
];

describe('getStoreStats', () => {
  const stores = getStoreStats(transactions, categories, payees, flags, period);
  const byId = new Map(stores.map(store => [store.id, store]));

  it('lists the stores with spending in the period', () => {
    expect([...byId.keys()].sort()).toEqual([null, 'tesco', 'vending'].sort());
  });

  it('counts visits, total, average and last visit', () => {
    const tesco = byId.get('tesco');
    expect(tesco?.name).toBe('Tesco');
    expect(tesco?.visits).toBe(3);
    // The refund lowers the total but is not a visit
    expect(tesco?.total).toBe(5500);
    expect(tesco?.average).toBe(1833);
    expect(tesco?.lastVisit).toBe('2026-06-15');
  });

  it('works out visits per week over the whole period', () => {
    // 61 days
    expect(byId.get('tesco')?.visitsPerWeek).toBeCloseTo(3 / (61 / 7));
  });

  it('gives a total for each month of the period', () => {
    expect(byId.get('tesco')?.monthly).toEqual([
      { month: '2026-05', total: 5000 },
      { month: '2026-06', total: 500 },
    ]);
    expect(byId.get('vending')?.monthly).toEqual([
      { month: '2026-05', total: 0 },
      { month: '2026-06', total: 300 },
    ]);
  });

  it('finds the dominant flag', () => {
    expect(byId.get('tesco')?.dominantFlag).toBe('luxury');
    expect(byId.get('vending')?.dominantFlag).toBe('unnecessary');
    expect(byId.get(null)?.dominantFlag).toBeNull();
  });

  it('compares with the previous period', () => {
    expect(byId.get('tesco')?.previousTotal).toBe(1000);
    expect(byId.get('tesco')?.increase).toBe(4500);
    expect(byId.get('vending')?.increase).toBe(-600);
  });
});

describe('sortStores', () => {
  const stores = getStoreStats(transactions, categories, payees, flags, period);

  it.each([
    ['total', ['tesco', null, 'vending']],
    ['visits', ['tesco', 'vending', null]],
    ['average', ['tesco', null, 'vending']],
    ['increase', ['tesco', null, 'vending']],
  ] as const)('sorts by %s', (sort, expected) => {
    expect(sortStores(stores, sort).map(store => store.id)).toEqual(expected);
  });
});

describe('normalizeStoreName', () => {
  it.each([
    ['KLARNA* ASOS', 'ASOS'],
    ['Klarna*Zalando', 'Zalando'],
    ['FENTY BEAUTY - NYX', 'FENTY BEAUTY'],
    ['TESCO STORES 2345', 'TESCO STORES'],
    ['COSTA COFFEE #431', 'COSTA COFFEE'],
    ['  PRET   A MANGER ', 'PRET A MANGER'],
    ['CO-OP 7', 'CO-OP 7'],
  ])('%s becomes %s', (name, expected) => {
    expect(normalizeStoreName(name)).toBe(expected);
  });
});

describe('getMergeSuggestions', () => {
  function suggest(names: string[]) {
    return getMergeSuggestions(names.map(name => ({ id: name, name }))).map(
      suggestion => ({
        name: suggestion.name,
        payees: suggestion.payees.map(payee => payee.name).sort(),
      }),
    );
  }

  it('groups a store with its payment-provider and numbered names', () => {
    expect(
      suggest(['ASOS', 'KLARNA* ASOS', 'TESCO STORES 2345', 'TESCO STORES 61']),
    ).toEqual([
      { name: 'ASOS', payees: ['ASOS', 'KLARNA* ASOS'] },
      {
        name: 'TESCO STORES',
        payees: ['TESCO STORES 2345', 'TESCO STORES 61'],
      },
    ]);
  });

  it('groups names with a long shared prefix', () => {
    expect(
      suggest(['SAINSBURYS S/MKTS', 'SAINSBURYS PETROL', 'Lidl GB Dartford']),
    ).toEqual([
      {
        name: 'SAINSBURYS PETROL',
        payees: ['SAINSBURYS PETROL', 'SAINSBURYS S/MKTS'],
      },
    ]);
  });

  it('ignores case and the NYX suffix', () => {
    expect(suggest(['Fenty Beauty', 'FENTY BEAUTY - NYX'])).toEqual([
      { name: 'Fenty Beauty', payees: ['FENTY BEAUTY - NYX', 'Fenty Beauty'] },
    ]);
  });

  it('keeps different stores apart', () => {
    expect(
      suggest(['AMAZON PRIME', 'AMAZON PRIMARK', 'TESCO', 'TFL TRAVEL CH']),
    ).toEqual([]);
    // A short shared prefix is not enough
    expect(suggest(['PRET A MANGER', 'PRETTY LITTLE THING'])).toEqual([]);
  });
});
