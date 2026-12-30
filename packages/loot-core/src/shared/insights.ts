// Metric definitions for the insights dashboard, the wasted-spending report
// and anything else that reports on spending. Every screen takes its numbers
// from here so that they agree with each other.
//
// Amounts are integers (pence). Spending totals are positive numbers.

import * as monthUtils from './months';
import { getSpendingFlag } from './spending-flags';
import type { SpendingFlag } from './spending-flags';

export type InsightsTransaction = {
  id: string;
  /** `yyyy-MM-dd` */
  date: string;
  amount: number;
  category: string | null;
  payee: string | null;
  notes: string | null;
  isTransfer: boolean;
  isStartingBalance: boolean;
  isOffBudget: boolean;
  /** The account, for screens that open or schedule the transaction. */
  account?: string | null;
};

export type InsightsCategory = {
  id: string;
  name: string;
  isIncome: boolean;
};

export type InsightsPayee = {
  id: string;
  name: string;
};

/** An inclusive range of days, `yyyy-MM-dd` to `yyyy-MM-dd`. */
export type InsightsPeriod = {
  start: string;
  end: string;
};

export const PERIOD_MONTH_OPTIONS = [1, 3, 6, 12] as const;
export type PeriodMonths = (typeof PERIOD_MONTH_OPTIONS)[number];

export const UNNECESSARY_TAG = 'unnecessary';
export const LUXURY_TAG = 'luxury';

// --- Periods ---------------------------------------------------------------

/** The last `months` calendar months, ending with the month of `today`. */
export function getMonthsPeriod(months: number, today: string): InsightsPeriod {
  const endMonth = monthUtils.monthFromDate(today);
  const startMonth = monthUtils.subMonths(endMonth, months - 1);
  return {
    start: monthUtils.firstDayOfMonth(startMonth),
    end: monthUtils.lastDayOfMonth(endMonth),
  };
}

export function getSingleMonthPeriod(month: string): InsightsPeriod {
  return {
    start: monthUtils.firstDayOfMonth(month),
    end: monthUtils.lastDayOfMonth(month),
  };
}

function isWholeMonths(period: InsightsPeriod): boolean {
  return (
    period.start === monthUtils.firstDayOfMonth(period.start) &&
    period.end === monthUtils.lastDayOfMonth(period.end)
  );
}

/** The months a period touches, oldest first, as `yyyy-MM`. */
export function getPeriodMonths(period: InsightsPeriod): string[] {
  return monthUtils.rangeInclusive(
    monthUtils.monthFromDate(period.start),
    monthUtils.monthFromDate(period.end),
  );
}

/** Every day of a period, oldest first. */
export function getPeriodDays(period: InsightsPeriod): string[] {
  return monthUtils.dayRangeInclusive(period.start, period.end);
}

/**
 * The length of a period in months, used for monthly averages. Whole calendar
 * months count exactly; any other range is measured in average-length months.
 */
export function getPeriodLengthInMonths(period: InsightsPeriod): number {
  if (isWholeMonths(period)) {
    return getPeriodMonths(period).length;
  }
  const days =
    monthUtils.differenceInCalendarDays(period.end, period.start) + 1;
  return days / (365.25 / 12);
}

/** The period of the same length immediately before the given one. */
export function getPreviousPeriod(period: InsightsPeriod): InsightsPeriod {
  if (isWholeMonths(period)) {
    const months = getPeriodMonths(period).length;
    const endMonth = monthUtils.subMonths(
      monthUtils.monthFromDate(period.start),
      1,
    );
    const startMonth = monthUtils.subMonths(endMonth, months - 1);
    return {
      start: monthUtils.firstDayOfMonth(startMonth),
      end: monthUtils.lastDayOfMonth(endMonth),
    };
  }

  const days =
    monthUtils.differenceInCalendarDays(period.end, period.start) + 1;
  const end = monthUtils.subDays(period.start, 1);
  return { start: monthUtils.subDays(end, days - 1), end };
}

export function isInPeriod(date: string, period: InsightsPeriod): boolean {
  return date >= period.start && date <= period.end;
}

export function filterByPeriod(
  transactions: readonly InsightsTransaction[],
  period: InsightsPeriod,
): InsightsTransaction[] {
  return transactions.filter(transaction =>
    isInPeriod(transaction.date, period),
  );
}

// --- Classification --------------------------------------------------------

function indexCategories(
  categories: readonly InsightsCategory[],
): Map<string, InsightsCategory> {
  return new Map(categories.map(category => [category.id, category]));
}

function isCounted(transaction: InsightsTransaction): boolean {
  return (
    !transaction.isOffBudget &&
    !transaction.isTransfer &&
    !transaction.isStartingBalance
  );
}

/**
 * Spending is a transaction in an on-budget account that isn't a transfer or
 * a starting balance, and is either in an expense category or uncategorised
 * with a negative amount. A refund (a positive amount in an expense category)
 * is spending too, with a negative value, so it reduces its category's total.
 */
function isSpending(
  transaction: InsightsTransaction,
  categoriesById: Map<string, InsightsCategory>,
): boolean {
  if (!isCounted(transaction)) {
    return false;
  }
  const category = transaction.category
    ? categoriesById.get(transaction.category)
    : undefined;
  if (category) {
    return !category.isIncome;
  }
  return transaction.amount < 0;
}

/** Income is a counted transaction in a category of the income group. */
function isIncome(
  transaction: InsightsTransaction,
  categoriesById: Map<string, InsightsCategory>,
): boolean {
  if (!isCounted(transaction) || !transaction.category) {
    return false;
  }
  return categoriesById.get(transaction.category)?.isIncome === true;
}

export function getSpendingTransactions(
  transactions: readonly InsightsTransaction[],
  categories: readonly InsightsCategory[],
): InsightsTransaction[] {
  const categoriesById = indexCategories(categories);
  return transactions.filter(transaction =>
    isSpending(transaction, categoriesById),
  );
}

function sumSpending(transactions: readonly InsightsTransaction[]): number {
  return transactions.reduce((total, { amount }) => total - amount, 0);
}

// --- Summary ---------------------------------------------------------------

export type InsightsSummary = {
  spent: number;
  earned: number;
  /** Earned minus spent. */
  saved: number;
  /** Spending flagged `#unnecessary`. */
  wasted: number;
  /** Spending flagged `#luxury`. */
  luxury: number;
  /** Luxury spending as a fraction of all spending, 0 when nothing is spent. */
  luxuryShare: number;
};

export function getFlagTag(
  transaction: InsightsTransaction,
  flags: readonly SpendingFlag[],
): string | null {
  return getSpendingFlag(transaction.notes, flags)?.tag ?? null;
}

export function summarise(
  transactions: readonly InsightsTransaction[],
  categories: readonly InsightsCategory[],
  flags: readonly SpendingFlag[],
): InsightsSummary {
  const categoriesById = indexCategories(categories);
  let spent = 0;
  let earned = 0;
  let wasted = 0;
  let luxury = 0;

  for (const transaction of transactions) {
    if (isSpending(transaction, categoriesById)) {
      spent -= transaction.amount;
      const tag = getFlagTag(transaction, flags);
      if (tag === UNNECESSARY_TAG) {
        wasted -= transaction.amount;
      } else if (tag === LUXURY_TAG) {
        luxury -= transaction.amount;
      }
    } else if (isIncome(transaction, categoriesById)) {
      earned += transaction.amount;
    }
  }

  return {
    spent,
    earned,
    saved: earned - spent,
    wasted,
    luxury,
    luxuryShare: spent > 0 ? luxury / spent : 0,
  };
}

// --- Breakdowns ------------------------------------------------------------

export type CategorySpending = {
  /** Null for uncategorised spending. */
  id: string | null;
  name: string | null;
  total: number;
  count: number;
};

/** Spending per category, largest first. */
export function getSpendingByCategory(
  transactions: readonly InsightsTransaction[],
  categories: readonly InsightsCategory[],
): CategorySpending[] {
  const categoriesById = indexCategories(categories);
  const rows = new Map<string | null, CategorySpending>();

  for (const transaction of getSpendingTransactions(transactions, categories)) {
    const category = transaction.category
      ? categoriesById.get(transaction.category)
      : undefined;
    const id = category?.id ?? null;
    const row = rows.get(id) ?? {
      id,
      name: category?.name ?? null,
      total: 0,
      count: 0,
    };
    row.total -= transaction.amount;
    row.count++;
    rows.set(id, row);
  }

  return [...rows.values()].sort((a, b) => b.total - a.total);
}

export type FlagSpending = {
  /** Null for unflagged spending. */
  tag: string | null;
  total: number;
  count: number;
};

/** Spending per flag in flag order, with unflagged spending last. */
export function getSpendingByFlag(
  transactions: readonly InsightsTransaction[],
  categories: readonly InsightsCategory[],
  flags: readonly SpendingFlag[],
): FlagSpending[] {
  const rows = new Map<string | null, FlagSpending>(
    [...flags.map(flag => flag.tag), null].map(tag => [
      tag,
      { tag, total: 0, count: 0 },
    ]),
  );

  for (const transaction of getSpendingTransactions(transactions, categories)) {
    const row = rows.get(getFlagTag(transaction, flags));
    if (row) {
      row.total -= transaction.amount;
      row.count++;
    }
  }

  return [...rows.values()];
}

export type MonthlySpending = {
  /** `yyyy-MM` */
  month: string;
  total: number;
  /** Totals keyed by flag tag; unflagged spending is under `unflagged`. */
  byFlag: Record<string, number>;
  unflagged: number;
};

/** Spending for each month the period touches, split by flag. */
export function getMonthlySpending(
  transactions: readonly InsightsTransaction[],
  categories: readonly InsightsCategory[],
  flags: readonly SpendingFlag[],
  period: InsightsPeriod,
): MonthlySpending[] {
  const months = new Map<string, MonthlySpending>(
    getPeriodMonths(period).map(month => [
      month,
      {
        month,
        total: 0,
        byFlag: Object.fromEntries(flags.map(flag => [flag.tag, 0])),
        unflagged: 0,
      },
    ]),
  );

  const inPeriod = filterByPeriod(transactions, period);
  for (const transaction of getSpendingTransactions(inPeriod, categories)) {
    const row = months.get(monthUtils.monthFromDate(transaction.date));
    if (!row) {
      continue;
    }
    row.total -= transaction.amount;
    const tag = getFlagTag(transaction, flags);
    if (tag === null) {
      row.unflagged -= transaction.amount;
    } else {
      row.byFlag[tag] -= transaction.amount;
    }
  }

  return [...months.values()];
}

/** The mean of the monthly totals, rounded to a whole penny. */
export function getAverageMonthlySpending(
  months: readonly MonthlySpending[],
): number {
  if (months.length === 0) {
    return 0;
  }
  const total = months.reduce((sum, month) => sum + month.total, 0);
  return Math.round(total / months.length);
}

export type DailySpending = {
  date: string;
  total: number;
};

/** Spending for every day of the period, including days with none. */
export function getDailySpending(
  transactions: readonly InsightsTransaction[],
  categories: readonly InsightsCategory[],
  period: InsightsPeriod,
): DailySpending[] {
  const days = new Map<string, number>(
    getPeriodDays(period).map(date => [date, 0]),
  );

  const inPeriod = filterByPeriod(transactions, period);
  for (const transaction of getSpendingTransactions(inPeriod, categories)) {
    days.set(
      transaction.date,
      (days.get(transaction.date) ?? 0) - transaction.amount,
    );
  }

  return [...days.entries()].map(([date, total]) => ({ date, total }));
}

/** 0 for Monday to 6 for Sunday. */
export function getWeekdayIndex(date: string): number {
  return (monthUtils._parse(date).getDay() + 6) % 7;
}

/** Spending totals by weekday, Monday first. */
export function getWeekdaySpending(
  transactions: readonly InsightsTransaction[],
  categories: readonly InsightsCategory[],
): number[] {
  const totals = [0, 0, 0, 0, 0, 0, 0];
  for (const transaction of getSpendingTransactions(transactions, categories)) {
    totals[getWeekdayIndex(transaction.date)] -= transaction.amount;
  }
  return totals;
}

// --- Wasted-spending report ------------------------------------------------

export type RankedSpending = {
  /** The payee or category id; null when the transaction has none. */
  id: string | null;
  name: string | null;
  total: number;
  count: number;
};

export type Ranking = 'total' | 'count';

function rank(
  transactions: readonly InsightsTransaction[],
  getKey: (transaction: InsightsTransaction) => string | null,
  names: Map<string, string>,
  ranking: Ranking,
  limit: number,
): RankedSpending[] {
  const rows = new Map<string | null, RankedSpending>();
  for (const transaction of transactions) {
    const id = getKey(transaction);
    const row = rows.get(id) ?? {
      id,
      name: id === null ? null : (names.get(id) ?? null),
      total: 0,
      count: 0,
    };
    row.total -= transaction.amount;
    row.count++;
    rows.set(id, row);
  }

  return [...rows.values()]
    .sort((a, b) =>
      ranking === 'total'
        ? b.total - a.total || b.count - a.count
        : b.count - a.count || b.total - a.total,
    )
    .slice(0, limit);
}

function getFlaggedSpending(
  transactions: readonly InsightsTransaction[],
  categories: readonly InsightsCategory[],
  flags: readonly SpendingFlag[],
  tag: string,
): InsightsTransaction[] {
  return getSpendingTransactions(transactions, categories).filter(
    transaction => getFlagTag(transaction, flags) === tag,
  );
}

/** Total spending carrying the given flag. */
export function getFlagTotal(
  transactions: readonly InsightsTransaction[],
  categories: readonly InsightsCategory[],
  flags: readonly SpendingFlag[],
  tag: string,
): number {
  return sumSpending(getFlaggedSpending(transactions, categories, flags, tag));
}

/** The stores with the most spending carrying the given flag. */
export function getTopStores(
  transactions: readonly InsightsTransaction[],
  categories: readonly InsightsCategory[],
  payees: readonly InsightsPayee[],
  flags: readonly SpendingFlag[],
  tag: string,
  ranking: Ranking,
  limit = 10,
): RankedSpending[] {
  return rank(
    getFlaggedSpending(transactions, categories, flags, tag),
    transaction => transaction.payee,
    new Map(payees.map(payee => [payee.id, payee.name])),
    ranking,
    limit,
  );
}

/** The categories with the most spending carrying the given flag. */
export function getTopCategories(
  transactions: readonly InsightsTransaction[],
  categories: readonly InsightsCategory[],
  flags: readonly SpendingFlag[],
  tag: string,
  ranking: Ranking,
  limit = 10,
): RankedSpending[] {
  return rank(
    getFlaggedSpending(transactions, categories, flags, tag),
    transaction => transaction.category,
    new Map(categories.map(category => [category.id, category.name])),
    ranking,
    limit,
  );
}

export type WhatIfSaving = {
  perMonth: number;
  perYear: number;
};

/**
 * What cutting a total by a fraction would save, based on the average
 * monthly spend over the period it was spent in.
 */
export function getWhatIfSaving(
  total: number,
  period: InsightsPeriod,
  fraction = 0.5,
): WhatIfSaving {
  const months = getPeriodLengthInMonths(period);
  const perMonth = months > 0 ? Math.round((total / months) * fraction) : 0;
  return { perMonth, perYear: perMonth * 12 };
}

// --- Monthly caps per flag -------------------------------------------------

/** Monthly caps keyed by flag tag, as integer amounts. */
export type FlagCaps = Record<string, number>;

/** Reads the caps from their synced preference; unreadable means no caps. */
export function parseFlagCaps(pref: string | null | undefined): FlagCaps {
  if (!pref) {
    return {};
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(pref);
  } catch {
    return {};
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return {};
  }
  const caps: FlagCaps = {};
  for (const [tag, cap] of Object.entries(parsed)) {
    if (typeof cap === 'number' && Number.isInteger(cap) && cap > 0) {
      caps[tag] = cap;
    }
  }
  return caps;
}

export function serializeFlagCaps(caps: FlagCaps): string {
  return JSON.stringify(caps);
}

export type CapProgress = {
  spent: number;
  cap: number;
  /** Spent as a fraction of the cap; above 1 when over. */
  fraction: number;
  remaining: number;
  isOver: boolean;
};

export function getCapProgress(spent: number, cap: number): CapProgress {
  return {
    spent,
    cap,
    fraction: cap > 0 ? spent / cap : 0,
    remaining: cap - spent,
    isOver: spent > cap,
  };
}
