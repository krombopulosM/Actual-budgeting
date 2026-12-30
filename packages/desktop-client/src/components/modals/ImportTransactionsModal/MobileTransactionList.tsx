import { Trans, useTranslation } from 'react-i18next';

import { styles } from '@actual-app/components/styles';
import { Text } from '@actual-app/components/text';
import { theme } from '@actual-app/components/theme';
import { spacing } from '@actual-app/components/tokens';
import { View } from '@actual-app/components/view';
import { amountToCurrency } from '@actual-app/core/shared/util';
import type { CategoryEntity } from '@actual-app/core/types/models';

import { FinancialText } from '#components/FinancialText';
import { Checkbox } from '#components/forms';
import { MIN_TAP_TARGET } from '#components/mobile/utils';

import {
  applyFieldMappings,
  formatDate,
  parseAmountFields,
  parseDate,
} from './utils';
import type { DateFormat, FieldMapping, ImportTransaction } from './utils';

type MobileTransactionListProps = {
  transactions: ImportTransaction[];
  fieldMappings: FieldMapping | null;
  showParsed: boolean;
  parseDateFormat: DateFormat | null;
  dateFormat: string;
  splitMode: boolean;
  inOutMode: boolean;
  outValue: string;
  flipAmount: boolean;
  multiplierAmount: string;
  categories: CategoryEntity[];
  onCheckTransaction: (transactionId: string) => void;
  reconcile: boolean;
};

export function MobileTransactionList({
  transactions,
  categories,
  ...props
}: MobileTransactionListProps) {
  const { t } = useTranslation();
  const categoryNames = new Set(categories.map(category => category.name));
  // The existing transaction of a match is listed right after the imported
  // one. On mobile it is folded into the imported transaction's row.
  const rows = transactions.filter(trans => !trans.isMatchedTransaction);

  return (
    <View
      role="list"
      aria-label={t('Transactions to import')}
      style={{
        // Take the free space ahead of the import options below the list
        flex: '100 1 200px',
        minHeight: 200,
        overflowY: 'auto',
        border: `1px solid ${theme.tableBorder}`,
        borderRadius: 6,
        backgroundColor: theme.tableBackground,
      }}
    >
      {rows.length === 0 ? (
        <View
          style={{
            textAlign: 'center',
            marginTop: 25,
            color: theme.tableHeaderText,
            fontStyle: 'italic',
          }}
        >
          <Trans>No transactions found</Trans>
        </View>
      ) : (
        rows.map(transaction => (
          <MobileTransaction
            key={transaction.trx_id}
            transaction={transaction}
            categoryNames={categoryNames}
            {...props}
          />
        ))
      )}
    </View>
  );
}

type MobileTransactionProps = Omit<
  MobileTransactionListProps,
  'transactions' | 'categories'
> & {
  transaction: ImportTransaction;
  categoryNames: Set<string>;
};

function MobileTransaction({
  transaction: rawTransaction,
  fieldMappings,
  showParsed,
  parseDateFormat,
  dateFormat,
  splitMode,
  inOutMode,
  outValue,
  flipAmount,
  multiplierAmount,
  categoryNames,
  onCheckTransaction,
  reconcile,
}: MobileTransactionProps) {
  const { t } = useTranslation();

  const transaction = fieldMappings
    ? applyFieldMappings(rawTransaction, fieldMappings)
    : rawTransaction;
  const { amount } = parseAmountFields(
    transaction,
    splitMode,
    inOutMode,
    outValue,
    flipAmount,
    multiplierAmount,
  );

  const date =
    showParsed && parseDateFormat
      ? parseDate(transaction.date ?? null, parseDateFormat)
      : (transaction.date ?? null);
  const isSelected = Boolean(transaction.selected && !transaction.tombstone);
  const status = transaction.tombstone
    ? t('Deleted by rules')
    : transaction.ignored
      ? t('Already imported')
      : transaction.existing
        ? transaction.selected_merge
          ? t('Updates existing')
          : t('Import again')
        : null;
  const category =
    transaction.category && categoryNames.has(transaction.category)
      ? transaction.category
      : null;
  const checkboxId = `import-transaction-${transaction.trx_id}`;

  return (
    <View
      role="listitem"
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        flexShrink: 0,
        gap: spacing.md,
        minHeight: MIN_TAP_TARGET,
        padding: `${spacing.sm}px ${spacing.md}px`,
        borderBottom: `1px solid ${theme.tableBorder}`,
        textDecoration: transaction.tombstone ? 'line-through' : 'none',
        color: isSelected ? theme.tableText : theme.tableTextInactive,
      }}
    >
      {reconcile && (
        <label
          htmlFor={checkboxId}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
            width: MIN_TAP_TARGET,
            height: MIN_TAP_TARGET,
            margin: `-${spacing.sm}px 0 -${spacing.sm}px -${spacing.md}px`,
          }}
        >
          <Checkbox
            id={checkboxId}
            aria-label={t('Import {{payee}}', {
              payee: transaction.payee_name,
            })}
            checked={isSelected}
            disabled={Boolean(transaction.tombstone)}
            onChange={() => onCheckTransaction(transaction.trx_id)}
            style={{ width: 20, height: 20, margin: 0 }}
          />
        </label>
      )}
      <View style={{ flex: 1, minWidth: 0, gap: spacing.xxs }}>
        <Text
          style={{ ...styles.ellipsisText, fontWeight: 500 }}
          title={transaction.imported_payee || transaction.payee_name}
        >
          {transaction.payee_name}
        </Text>
        <Text
          style={{
            ...styles.smallText,
            ...styles.ellipsisText,
            color: theme.tableTextInactive,
          }}
        >
          {formatDate(date, dateFormat) ?? (
            <Text style={{ color: theme.errorText }}>
              <Trans>Invalid date</Trans>
            </Text>
          )}
          {category && <> · {category}</>}
          {status && <> · {status}</>}
        </Text>
      </View>
      <FinancialText
        style={{
          flexShrink: 0,
          ...(amount === null && { color: theme.errorText }),
        }}
      >
        {amountToCurrency(amount || 0)}
      </FinancialText>
    </View>
  );
}
