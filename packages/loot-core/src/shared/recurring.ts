// Detection of recurring payments and subscriptions from transaction history.
//
// Amounts are integers (pence). Payment amounts are positive numbers.

import type { InsightsPayee, InsightsTransaction } from './insights';
import * as monthUtils from './months';

export type RecurringFrequency = 'weekly' | 'monthly' | 'yearly';

export type RecurringPayment = {
  payeeId: string;
  payeeName: string;
  frequency: RecurringFrequency;
  /** How many payments make up the series. */
  count: number;
  /** The usual amount: the median of the series. */
  typicalAmount: number;
  latestAmount: number;
  /** The latest amount differs from the usual one by more than 5%. */
  hasPriceChange: boolean;
  /** What a year costs at the latest amount. */
  yearlyCost: number;
  lastDate: string;
  /** The latest payment, for creating a schedule from it. */
  lastTransactionId: string;
  nextDate: string;
};

type FrequencyRule = {
  frequency: RecurringFrequency;
  minDays: number;
  maxDays: number;
  perYear: number;
};

// Weekly ±2 days, monthly ±5 days (months are 28 to 31 days long) and
// yearly ±15 days
const FREQUENCY_RULES: FrequencyRule[] = [
  { frequency: 'weekly', minDays: 7 - 2, maxDays: 7 + 2, perYear: 52 },
  { frequency: 'monthly', minDays: 28 - 5, maxDays: 31 + 5, perYear: 12 },
  { frequency: 'yearly', minDays: 365 - 15, maxDays: 366 + 15, perYear: 1 },
];

export const RECURRING_LOOKBACK_MONTHS = 12;
const MIN_PAYMENTS = 3;
const AMOUNT_TOLERANCE = 0.15;
const PRICE_CHANGE_THRESHOLD = 0.05;
// A new price is still the same subscription up to this much of a change
const PRICE_CHANGE_LIMIT = 0.5;

type Payment = {
  id: string;
  date: string;
  amount: number;
};

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? sorted[middle]
    : Math.round((sorted[middle - 1] + sorted[middle]) / 2);
}

function isWithin(amount: number, typical: number, tolerance: number) {
  return Math.abs(amount - typical) <= typical * tolerance;
}

function getGap(from: string, to: string): number {
  return monthUtils.differenceInCalendarDays(to, from);
}

function matchesRule(gap: number, rule: FrequencyRule) {
  return gap >= rule.minDays && gap <= rule.maxDays;
}

function getNextDate(date: string, frequency: RecurringFrequency): string {
  switch (frequency) {
    case 'weekly':
      return monthUtils.addWeeks(date, 1);
    case 'monthly':
      return addMonthsToDay(date, 1);
    case 'yearly':
      return addMonthsToDay(date, 12);
    default:
      return date;
  }
}

// The same day of a later month, or that month's last day when it is shorter
function addMonthsToDay(date: string, months: number): string {
  const month = monthUtils.addMonths(monthUtils.monthFromDate(date), months);
  const lastDay = monthUtils.lastDayOfMonth(month);
  const sameDay = `${month}-${date.slice(8, 10)}`;
  return sameDay > lastDay ? lastDay : sameDay;
}

/**
 * Groups payments of a similar size (each within ±15% of the group's
 * median). A payee can have a subscription and one-off purchases too.
 */
function groupBySimilarAmount(payments: Payment[]): Payment[][] {
  const groups: Payment[][] = [];
  const bySize = [...payments].sort((a, b) => a.amount - b.amount);
  for (const payment of bySize) {
    const group = groups.at(-1);
    if (
      group &&
      isWithin(
        payment.amount,
        median(group.map(member => member.amount)),
        AMOUNT_TOLERANCE,
      )
    ) {
      group.push(payment);
    } else {
      groups.push([payment]);
    }
  }
  return groups.map(group =>
    group.sort((a, b) => a.date.localeCompare(b.date)),
  );
}

function findSeries(
  payments: Payment[],
  today: string,
): Omit<RecurringPayment, 'payeeId' | 'payeeName'> | null {
  const lookbackStart = monthUtils.subMonths(today, RECURRING_LOOKBACK_MONTHS);

  for (const group of groupBySimilarAmount(payments)) {
    for (const rule of FREQUENCY_RULES) {
      // Weekly and monthly payments are judged on the last 12 months; a
      // yearly one needs every year there is
      const series =
        rule.frequency === 'yearly'
          ? group
          : group.filter(payment => payment.date >= lookbackStart);
      if (series.length < MIN_PAYMENTS) {
        continue;
      }
      const isRegular = series.every(
        (payment, index) =>
          index === 0 ||
          matchesRule(getGap(series[index - 1].date, payment.date), rule),
      );
      if (!isRegular) {
        continue;
      }

      const typicalAmount = median(series.map(payment => payment.amount));
      let latest = series[series.length - 1];

      // A payment after the series, on schedule but at a new price, is the
      // same subscription with a price change
      const repriced = payments.find(
        payment =>
          payment.date > latest.date &&
          matchesRule(getGap(latest.date, payment.date), rule) &&
          isWithin(payment.amount, typicalAmount, PRICE_CHANGE_LIMIT),
      );
      if (repriced) {
        latest = repriced;
      }

      const nextDate = getNextDate(latest.date, rule.frequency);
      // More than a whole cycle overdue: it has been cancelled
      if (getGap(nextDate, today) > rule.maxDays) {
        continue;
      }

      return {
        frequency: rule.frequency,
        count: series.length + (repriced ? 1 : 0),
        typicalAmount,
        latestAmount: latest.amount,
        hasPriceChange: !isWithin(
          latest.amount,
          typicalAmount,
          PRICE_CHANGE_THRESHOLD,
        ),
        yearlyCost: latest.amount * rule.perYear,
        lastDate: latest.date,
        lastTransactionId: latest.id,
        nextDate,
      };
    }
  }
  return null;
}

/**
 * Finds the payees paid on a regular schedule: three or more payments at
 * weekly, monthly or yearly intervals for similar amounts. Pass at least 12
 * months of transactions, and more for yearly payments to be found.
 * Transfers and money in are ignored. The most expensive come first.
 */
export function detectRecurringPayments(
  transactions: readonly InsightsTransaction[],
  payees: readonly InsightsPayee[],
  today: string,
): RecurringPayment[] {
  const paymentsByPayee = new Map<string, Payment[]>();
  for (const transaction of transactions) {
    if (
      transaction.payee === null ||
      transaction.isTransfer ||
      transaction.isStartingBalance ||
      transaction.amount >= 0 ||
      transaction.date > today
    ) {
      continue;
    }
    const payments = paymentsByPayee.get(transaction.payee) ?? [];
    payments.push({
      id: transaction.id,
      date: transaction.date,
      amount: -transaction.amount,
    });
    paymentsByPayee.set(transaction.payee, payments);
  }

  const namesById = new Map(payees.map(payee => [payee.id, payee.name]));
  const recurring: RecurringPayment[] = [];
  for (const [payeeId, payments] of paymentsByPayee) {
    const series = findSeries(payments, today);
    if (series) {
      recurring.push({
        payeeId,
        payeeName: namesById.get(payeeId) ?? '',
        ...series,
      });
    }
  }

  return recurring.sort(
    (a, b) =>
      b.yearlyCost - a.yearlyCost || a.payeeName.localeCompare(b.payeeName),
  );
}
