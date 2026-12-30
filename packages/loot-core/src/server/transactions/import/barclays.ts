import { parse as csv2json } from 'csv-parse/sync';

import type { BankStatementTransaction } from './bank-statement';

// Barclays online-banking exports have these columns, with or without a
// header row: Number, Date, Account, Amount, Subcategory, Memo
const BARCLAYS_HEADER = [
  'number',
  'date',
  'account',
  'amount',
  'subcategory',
  'memo',
];

function parseRows(contents: string): string[][] {
  return csv2json(contents, {
    bom: true,
    delimiter: ',',
    quote: '"',
    // The memo column pads the payee and reference apart with spaces, and
    // occasionally contains stray quotes.
    relax_quotes: true,
    relax_column_count: true,
    skip_empty_lines: true,
  });
}

function parseDate(str: string): string | null {
  const value = str.trim();

  let match = value.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4}|\d{2})$/);
  let year: number, month: number, day: number;
  if (match) {
    day = parseInt(match[1], 10);
    month = parseInt(match[2], 10);
    year = parseInt(match[3], 10);
    if (match[3].length === 2) {
      year += 2000;
    }
  } else {
    match = value.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    if (!match) {
      return null;
    }
    year = parseInt(match[1], 10);
    month = parseInt(match[2], 10);
    day = parseInt(match[3], 10);
  }

  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }

  return [
    String(year).padStart(4, '0'),
    String(month).padStart(2, '0'),
    String(day).padStart(2, '0'),
  ].join('-');
}

function parseAmount(str: string): number | null {
  const cleaned = str.replace(/[,£\s]/g, '');
  if (!/^[-+]?(\d+\.?\d*|\.\d+)$/.test(cleaned)) {
    return null;
  }
  return parseFloat(cleaned);
}

/**
 * Barclays puts the shop name and a reference together in its "Memo"
 * column, padded apart with spaces or a tab, e.g.
 * "KLARNA* ARGOS UK           ON 05 DEC BCC". The shop name comes first,
 * then the reference after a run of spaces or a tab.
 */
export function splitBarclaysMemo(memo: string): {
  payee: string;
  reference: string;
} {
  const normalised = memo.replace(/\t/g, '  ').trim();
  const match = normalised.match(/^(.*?)\s{2,}(.*)$/s);
  const payee = match ? match[1] : normalised;
  const reference = match ? match[2] : '';

  return {
    payee: payee.replace(/\s+/g, ' ').trim(),
    reference: reference.replace(/\s+/g, ' ').trim(),
  };
}

/**
 * Detects a Barclays export, either by its header row or, for files
 * without one, by six columns with a date in the second column.
 */
export function isBarclaysCsv(contents: string): boolean {
  let rows: string[][];
  try {
    rows = parseRows(contents);
  } catch {
    return false;
  }

  const first = rows.find(row => row.some(cell => cell.trim() !== ''));
  if (!first) {
    return false;
  }

  const cells = first.map(cell => cell.trim());
  if (
    cells.length >= BARCLAYS_HEADER.length &&
    BARCLAYS_HEADER.every((name, index) => cells[index].toLowerCase() === name)
  ) {
    return true;
  }

  return (
    cells.length === BARCLAYS_HEADER.length &&
    parseDate(cells[1]) != null &&
    parseAmount(cells[3]) != null
  );
}

export type BarclaysCsvResult = {
  transactions: BankStatementTransaction[];
  skipped: number;
};

/**
 * Tidies a Barclays CSV export: splits the memo into a payee and notes,
 * converts dates to YYYY-MM-DD and drops the account number column.
 */
export function parseBarclaysCsv(contents: string): BarclaysCsvResult {
  const transactions: BankStatementTransaction[] = [];
  let skipped = 0;

  for (const row of parseRows(contents)) {
    const cells = row.map(cell => cell.trim());

    if (cells.length < BARCLAYS_HEADER.length) {
      if (cells.some(cell => cell !== '')) {
        skipped++;
      }
      continue;
    }

    const [, dateCell, , amountCell, subcategory, memo] = cells;

    const date = parseDate(dateCell);
    if (date == null) {
      // Header row or junk
      continue;
    }

    const amount = parseAmount(amountCell);
    if (amount == null) {
      skipped++;
      continue;
    }

    const { payee, reference } = splitBarclaysMemo(memo);
    const payeeName = payee || subcategory;

    transactions.push({
      date,
      payee_name: payeeName,
      imported_payee: payeeName,
      notes: [reference, subcategory].filter(Boolean).join(', '),
      amount,
    });
  }

  return { transactions, skipped };
}
