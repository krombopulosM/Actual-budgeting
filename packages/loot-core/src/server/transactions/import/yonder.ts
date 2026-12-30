import type { BankStatementTransaction } from './bank-statement';

const MONTHS: Record<string, number> = {
  jan: 1,
  feb: 2,
  mar: 3,
  apr: 4,
  may: 5,
  jun: 6,
  jul: 7,
  aug: 8,
  sep: 9,
  sept: 9,
  oct: 10,
  nov: 11,
  dec: 12,
};

// A date at the start of a line: "12 Dec", "12 Dec 2026", "12/12/2026", "12-12-26"
const DATE_RE =
  /^\s*(?<d>\d{1,2})(?:st|nd|rd|th)?[ /.-]+(?<m>[A-Za-z]{3,9}|\d{1,2})(?:[ /.,-]+(?<y>\d{4}|\d{2}))?(?=\s|$)/;

// A full date (with a year) anywhere in the statement
const FULL_DATE_RE =
  /\b(\d{1,2})(?:st|nd|rd|th)?[ /.-]+([A-Za-z]{3,9}|\d{1,2})[ /.,-]+(\d{4})\b/g;

// Money: optional sign, optional £, digits with commas, exactly 2 decimals, optional CR/DR
const MONEY_RE =
  /(?<sign>[-+−])?\s?£?\s?(?<sign2>[-+−])?(?<num>\d{1,3}(?:,\d{3})*\.\d{2}|\d+\.\d{2})(?:\s?(?<crdr>CR|DR|cr|dr))?(?![\d%])/g;

// Lines that look like transactions but are statement summaries
const SKIP_WORDS =
  /\b(balance|total|opening|closing|minimum (?:payment|repayment)|payment due|credit limit|available credit|statement|interest rate|apr\b|estimated interest|previous|new balance)\b/i;

// Reward points shown next to a purchase, e.g. "23 pts", "+23 points"
const POINTS_RE = /\s+\+?\d[\d,]*\s*(?:pts?|points?)\b/gi;

// Payee text that means money coming in (a payment to the card or a refund)
const INFLOW_WORDS =
  /\b(payment received|payment - thank|thank you|direct debit payment|refund|reversal|cashback|credit adjustment|payment from)\b/i;

type DateParts = { day: number; month: number; year: number | null };

type SkippedLine = { reason: string; line: string };

export type YonderStatementResult = {
  transactions: BankStatementTransaction[];
  skipped: SkippedLine[];
};

function parseMonth(value: string): number | null {
  if (/^\d+$/.test(value)) {
    const month = parseInt(value, 10);
    return month >= 1 && month <= 12 ? month : null;
  }
  return (
    MONTHS[value.slice(0, 4).toLowerCase()] ??
    MONTHS[value.slice(0, 3).toLowerCase()] ??
    null
  );
}

function parseYear(value: string | undefined): number | null {
  if (value == null) {
    return null;
  }
  const year = parseInt(value, 10);
  return year < 100 ? year + 2000 : year;
}

function isValidDate(year: number, month: number, day: number): boolean {
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

function formatDate(year: number, month: number, day: number): string {
  return [
    String(year).padStart(4, '0'),
    String(month).padStart(2, '0'),
    String(day).padStart(2, '0'),
  ].join('-');
}

/**
 * The latest full date (with a year) anywhere in the statement. It is used
 * to fill in the year for transactions that only show a day and month.
 */
function getStatementEnd(
  text: string,
  today: Date,
): { year: number; month: number; day: number } | null {
  let latest: { year: number; month: number; day: number } | null = null;

  for (const match of text.matchAll(FULL_DATE_RE)) {
    const month = parseMonth(match[2]);
    const day = parseInt(match[1], 10);
    const year = parseInt(match[3], 10);
    if (month == null || !isValidDate(year, month, day)) {
      continue;
    }
    // Ignore far-future dates such as the card expiry
    if (year > today.getFullYear() + 1) {
      continue;
    }
    if (
      latest == null ||
      formatDate(year, month, day) >
        formatDate(latest.year, latest.month, latest.day)
    ) {
      latest = { year, month, day };
    }
  }

  return latest;
}

function takeLeadingDate(line: string): {
  date: DateParts | null;
  rest: string;
} {
  const match = line.match(DATE_RE);
  if (!match?.groups) {
    return { date: null, rest: line };
  }

  const month = parseMonth(match.groups.m);
  const day = parseInt(match.groups.d, 10);
  if (month == null || day < 1 || day > 31) {
    return { date: null, rest: line };
  }

  return {
    date: { day, month, year: parseYear(match.groups.y) },
    rest: line.slice(match[0].length),
  };
}

export function isYonderStatement(text: string): boolean {
  return /\byonder\b/i.test(text);
}

/**
 * Turns the layout text of a Yonder credit card statement into
 * transactions. Spending is negative and payments/refunds are positive,
 * which is what a credit card account expects.
 *
 * The parser is deliberately tolerant: any line that starts with a date and
 * ends with a money amount is treated as a transaction, unless it reads
 * like a statement summary.
 */
export function parseYonderStatement(
  text: string,
  today: Date = new Date(),
): YonderStatementResult {
  const end = getStatementEnd(text, today);
  const fallbackYear = end ? end.year : today.getFullYear();
  const transactions: BankStatementTransaction[] = [];
  const skipped: SkippedLine[] = [];

  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) {
      continue;
    }

    const { date: first, rest: afterFirst } = takeLeadingDate(line);
    if (!first) {
      if (line.match(MONEY_RE)) {
        skipped.push({ reason: 'no date at start', line });
      }
      continue;
    }

    // Many statements show two dates (transaction date, posting date) - use the first
    const { date: second, rest: afterSecond } = takeLeadingDate(afterFirst);
    const rest = second ? afterSecond : afterFirst;

    const amounts = [...rest.matchAll(MONEY_RE)];
    if (amounts.length === 0) {
      skipped.push({ reason: 'no amount', line });
      continue;
    }

    const firstAmount = amounts[0];
    // Use the last money value on the line (handles a foreign-currency
    // amount shown before the sterling amount)
    const lastAmount = amounts[amounts.length - 1];

    let payee = rest
      .slice(0, firstAmount.index)
      .trim()
      .replace(/^[\s\-–:]+|[\s\-–:]+$/g, '');
    if (!payee) {
      skipped.push({ reason: 'no payee', line });
      continue;
    }
    if (SKIP_WORDS.test(payee)) {
      skipped.push({ reason: 'summary line', line });
      continue;
    }

    const groups = lastAmount.groups ?? {};
    const value = parseFloat(groups.num.replace(/,/g, ''));
    const sign = (groups.sign || groups.sign2 || '').replace('−', '-');
    const crdr = (groups.crdr || '').toUpperCase();

    let isInflow =
      sign === '-' || sign === '+' || crdr === 'CR' || INFLOW_WORDS.test(payee);
    if (crdr === 'DR') {
      isInflow = false;
    }
    const amount = isInflow ? value : -value;

    // Anything after the payee but before the final amount (e.g. "USD 12.00") goes in the notes
    let notes =
      amounts.length > 1
        ? rest.slice(firstAmount.index, lastAmount.index).trim()
        : '';

    // Tidy the payee: drop reward points ("23 pts") and move a trailing
    // currency code ("USD") into the notes with its foreign amount
    payee = payee.replace(POINTS_RE, '').trim();
    const currency = payee.match(/\s+([A-Z]{3})$/);
    if (currency && notes) {
      notes = `${currency[1]} ${notes}`;
      payee = payee.slice(0, currency.index).trim();
    }
    payee = payee.replace(/\s{2,}/g, ' ');

    let year = first.year;
    if (year == null) {
      year = fallbackYear;
      // A statement ending in January can include December transactions
      if (end && first.month > end.month) {
        year -= 1;
      }
    }
    if (!isValidDate(year, first.month, first.day)) {
      skipped.push({ reason: 'bad date', line });
      continue;
    }

    transactions.push({
      date: formatDate(year, first.month, first.day),
      payee_name: payee,
      imported_payee: payee,
      notes,
      amount,
    });
  }

  return { transactions, skipped };
}
