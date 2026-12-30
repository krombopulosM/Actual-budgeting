// Group targets: a read-only comparison of budgets that people share with
// each other. Only totals leave the place where a budget is read; there are
// no payees, notes or transactions in these types.
//
// Amounts are integers (pence). Spending totals are positive numbers.

export type GroupTargetCategory = {
  group: string;
  name: string;
  budgeted: number;
  spent: number;
};

export type GroupTargetStatus =
  | 'ok'
  // End-to-end encrypted budgets can't be read for someone else
  | 'encrypted'
  // Not shared any more, the server is unreachable, or the file is unreadable
  | 'unavailable';

export type GroupTargetsMember = {
  fileId: string;
  /** The open budget, which is always shown first. */
  isSelf: boolean;
  budgetName: string;
  /** The budget owner's display name, when the server gives one. */
  ownerName: string | null;
  status: GroupTargetStatus;
  spent: number;
  earned: number;
  saved: number;
  categories: GroupTargetCategory[];
};

export type GroupTargetsCandidate = {
  fileId: string;
  budgetName: string;
  ownerName: string | null;
  isEncrypted: boolean;
};

export type TargetProgress = {
  /** Spent as a fraction of the budgeted amount; can pass 1. */
  fraction: number;
  /** Spending is within what was budgeted. */
  isOnTarget: boolean;
};

export function getTargetProgress(
  budgeted: number,
  spent: number,
): TargetProgress {
  return {
    fraction: budgeted > 0 ? Math.max(0, spent) / budgeted : spent > 0 ? 1 : 0,
    isOnTarget: spent <= budgeted,
  };
}

/** The budgets chosen for the page, stored as a JSON list of file ids. */
export function parseGroupTargetsMembers(
  pref: string | null | undefined,
): string[] {
  if (!pref) {
    return [];
  }
  try {
    const parsed: unknown = JSON.parse(pref);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return [
      ...new Set(
        parsed.filter(
          (value): value is string => typeof value === 'string' && value !== '',
        ),
      ),
    ];
  } catch {
    return [];
  }
}

export function serializeGroupTargetsMembers(fileIds: string[]): string {
  return JSON.stringify([...new Set(fileIds)]);
}
