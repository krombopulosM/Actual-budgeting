// Bank statement formats that are converted straight into transactions,
// skipping the column-mapping step of a regular CSV import.
export const bankStatementFormats = ['barclays', 'yonder'] as const;

export type BankStatementFormat = (typeof bankStatementFormats)[number];

export type BankStatementTransaction = {
  date: string;
  payee_name: string;
  imported_payee: string;
  notes: string;
  amount: number;
};

export function isBankStatementFormat(
  format: string,
): format is BankStatementFormat {
  return bankStatementFormats.some(f => f === format);
}
