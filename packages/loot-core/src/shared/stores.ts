// Store (payee) statistics and payee merge suggestions for the Stores pages.
// The spending rules come from `insights.ts`, so a store's total agrees with
// the dashboard.
//
// Amounts are integers (pence). Spending totals are positive numbers.

import {
  filterByPeriod,
  getFlagTag,
  getPeriodDays,
  getPeriodMonths,
  getPreviousPeriod,
  getSpendingTransactions,
} from './insights';
import type {
  InsightsCategory,
  InsightsPayee,
  InsightsPeriod,
  InsightsTransaction,
} from './insights';
import * as monthUtils from './months';
import type { SpendingFlag } from './spending-flags';

export type StoreMonth = {
  month: string;
  total: number;
};

export type StoreStats = {
  /** Payee id, or null for spending without a payee. */
  id: string | null;
  name: string | null;
  /** Number of payments. Refunds lower the total but aren't visits. */
  visits: number;
  total: number;
  /** Total divided by visits. */
  average: number;
  lastVisit: string | null;
  visitsPerWeek: number;
  /** One entry per month of the period, oldest first. */
  monthly: StoreMonth[];
  /** The flag with the most spending, or null when most is unflagged. */
  dominantFlag: string | null;
  /** Total for the period of the same length immediately before. */
  previousTotal: number;
  /** Total minus the previous total. */
  increase: number;
};

export const STORE_SORT_OPTIONS = [
  'total',
  'visits',
  'average',
  'increase',
] as const;
export type StoreSort = (typeof STORE_SORT_OPTIONS)[number];

type StoreAccumulator = {
  visits: number;
  total: number;
  lastVisit: string | null;
  monthly: Map<string, number>;
  byFlag: Map<string | null, number>;
  previousTotal: number;
};

/**
 * Spending grouped by payee for a period. `transactions` should also cover
 * the period before it, which the increase is measured against.
 */
export function getStoreStats(
  transactions: readonly InsightsTransaction[],
  categories: readonly InsightsCategory[],
  payees: readonly InsightsPayee[],
  flags: readonly SpendingFlag[],
  period: InsightsPeriod,
): StoreStats[] {
  const months = getPeriodMonths(period);
  const stores = new Map<string | null, StoreAccumulator>();

  function getStore(id: string | null) {
    let store = stores.get(id);
    if (!store) {
      store = {
        visits: 0,
        total: 0,
        lastVisit: null,
        monthly: new Map(months.map(month => [month, 0])),
        byFlag: new Map(),
        previousTotal: 0,
      };
      stores.set(id, store);
    }
    return store;
  }

  const spending = getSpendingTransactions(transactions, categories);

  for (const transaction of filterByPeriod(spending, period)) {
    const store = getStore(transaction.payee);
    const month = monthUtils.monthFromDate(transaction.date);
    store.total -= transaction.amount;
    store.monthly.set(
      month,
      (store.monthly.get(month) ?? 0) - transaction.amount,
    );
    const tag = getFlagTag(transaction, flags);
    store.byFlag.set(tag, (store.byFlag.get(tag) ?? 0) - transaction.amount);
    if (transaction.amount < 0) {
      store.visits += 1;
      if (store.lastVisit === null || transaction.date > store.lastVisit) {
        store.lastVisit = transaction.date;
      }
    }
  }

  const previousPeriod = getPreviousPeriod(period);
  for (const transaction of filterByPeriod(spending, previousPeriod)) {
    // Only stores used in this period are listed
    const store = stores.get(transaction.payee);
    if (store) {
      store.previousTotal -= transaction.amount;
    }
  }

  const weeks = getPeriodDays(period).length / 7;
  const namesById = new Map(payees.map(payee => [payee.id, payee.name]));

  return [...stores.entries()].map(([id, store]) => {
    let dominantFlag: string | null = null;
    let dominantTotal = 0;
    for (const [tag, total] of store.byFlag) {
      if (total > dominantTotal) {
        dominantFlag = tag;
        dominantTotal = total;
      }
    }

    return {
      id,
      name: id === null ? null : (namesById.get(id) ?? null),
      visits: store.visits,
      total: store.total,
      average: store.visits > 0 ? Math.round(store.total / store.visits) : 0,
      lastVisit: store.lastVisit,
      visitsPerWeek: weeks > 0 ? store.visits / weeks : 0,
      monthly: months.map(month => ({
        month,
        total: store.monthly.get(month) ?? 0,
      })),
      dominantFlag,
      previousTotal: store.previousTotal,
      increase: store.total - store.previousTotal,
    };
  });
}

/** Sorts stores, largest first; ties are broken by name. */
export function sortStores(
  stores: readonly StoreStats[],
  sort: StoreSort,
): StoreStats[] {
  return [...stores].sort(
    (a, b) =>
      b[sort] - a[sort] ||
      b.total - a.total ||
      (a.name ?? '').localeCompare(b.name ?? ''),
  );
}

// Shortest shared prefix that suggests two payees are the same store
const MIN_SHARED_PREFIX = 8;

/**
 * The store's name without the wrappers banks and payment providers add:
 * `KLARNA* <store>`, `<name> - NYX` and trailing store numbers.
 */
export function normalizeStoreName(name: string): string {
  return name
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/^KLARNA\s*\*\s*/i, '')
    .replace(/\s+-\s+NYX$/i, '')
    .replace(/\s+#?\d{2,}$/, '')
    .trim();
}

function getSharedPrefixLength(a: string, b: string): number {
  const limit = Math.min(a.length, b.length);
  let length = 0;
  while (length < limit && a[length] === b[length]) {
    length += 1;
  }
  return length;
}

/** Whether two normalised names look like the same store. */
function isSameStore(a: string, b: string): boolean {
  if (a === b) {
    return true;
  }
  const shared = getSharedPrefixLength(a, b);
  if (shared < MIN_SHARED_PREFIX) {
    return false;
  }
  // The prefix has to end on a word boundary in both names, so that
  // "AMAZON PRIME" and "AMAZON PRIMARK" stay apart
  const endsWord = (name: string) =>
    shared === name.length || name[shared] === ' ' || name[shared - 1] === ' ';
  return endsWord(a) && endsWord(b);
}

export type MergeSuggestion = {
  /** The cleaned-up name the payees share. */
  name: string;
  payees: InsightsPayee[];
};

/**
 * Groups of payees that look like the same store. Nothing is merged here:
 * the user confirms each group and Actual's own payee merge does the work.
 * Pass only real payees, not transfer payees.
 */
export function getMergeSuggestions(
  payees: readonly InsightsPayee[],
): MergeSuggestion[] {
  const named = payees
    .map(payee => ({
      payee,
      normalized: normalizeStoreName(payee.name).toUpperCase(),
    }))
    .filter(entry => entry.normalized !== '')
    .sort(
      (a, b) =>
        a.normalized.localeCompare(b.normalized) ||
        a.payee.name.localeCompare(b.payee.name),
    );

  const groups: Array<typeof named> = [];
  for (const entry of named) {
    const group = groups.find(candidates =>
      candidates.some(candidate =>
        isSameStore(candidate.normalized, entry.normalized),
      ),
    );
    if (group) {
      group.push(entry);
    } else {
      groups.push([entry]);
    }
  }

  return groups
    .filter(group => group.length > 1)
    .map(group => {
      const shortest = group.reduce((best, entry) =>
        entry.normalized.length < best.normalized.length ? entry : best,
      );
      return {
        name: normalizeStoreName(shortest.payee.name),
        payees: group.map(entry => entry.payee),
      };
    });
}
