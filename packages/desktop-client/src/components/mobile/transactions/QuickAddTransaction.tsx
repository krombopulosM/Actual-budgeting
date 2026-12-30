import React, { useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';

import { Button, ButtonWithLoading } from '@actual-app/components/button';
import { Input } from '@actual-app/components/input';
import { styles } from '@actual-app/components/styles';
import { Text } from '@actual-app/components/text';
import { theme } from '@actual-app/components/theme';
import { View } from '@actual-app/components/view';
import { send } from '@actual-app/core/platform/client/connection';
import { currentDay } from '@actual-app/core/shared/months';
import { q } from '@actual-app/core/shared/query';
import { getSpendingFlag } from '@actual-app/core/shared/spending-flags';
import type {
  CategoryEntity,
  PayeeEntity,
  TransactionEntity,
} from '@actual-app/core/types/models';
import { useQueryClient } from '@tanstack/react-query';
import { v4 as uuidv4 } from 'uuid';

import { FinancialText } from '#components/FinancialText';
import { SpendingFlagChip } from '#components/flags/SpendingFlagChip';
import { MobileBackButton } from '#components/mobile/MobileBackButton';
import { MIN_TAP_TARGET } from '#components/mobile/utils';
import { MobilePageHeader, Page } from '#components/Page';
import { useAccounts } from '#hooks/useAccounts';
import { useCategories } from '#hooks/useCategories';
import { useCommonPayees } from '#hooks/useCommonPayees';
import { useNavigate } from '#hooks/useNavigate';
import { usePayees } from '#hooks/usePayees';
import { usePoundFormat } from '#hooks/usePoundFormat';
import { useSpendingFlags } from '#hooks/useSpendingFlags';
import { useSyncedPref } from '#hooks/useSyncedPref';
import { pushModal } from '#modals/modalsSlice';
import { addNotification } from '#notifications/notificationsSlice';
import { payeeQueries } from '#payees';
import { aqlQuery } from '#queries/aqlQuery';
import { useDispatch } from '#redux';

import { applyKeypadKey, keypadValueToInteger } from './quickAdd';
import { QuickAddKeypad } from './QuickAddKeypad';

const MAX_SUGGESTIONS = 6;

export function QuickAddTransaction() {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const formatPounds = usePoundFormat();

  const { data: accounts = [] } = useAccounts();
  const { data: payees = [] } = usePayees();
  const { data: commonPayees = [] } = useCommonPayees();
  const { data: { list: categories } = { list: [] } } = useCategories();
  const [defaultAccountId, setDefaultAccountId] =
    useSyncedPref('quickAddAccount');
  const [learnCategories = 'true'] = useSyncedPref('learn-categories');

  const [amount, setAmount] = useState('');
  const [isIncome, setIsIncome] = useState(false);
  const [payeeName, setPayeeName] = useState('');
  const [payee, setPayee] = useState<PayeeEntity | null>(null);
  const [categoryId, setCategoryId] = useState<CategoryEntity['id'] | null>(
    null,
  );
  const { isEnabled: isSpendingFlagsEnabled, flags: spendingFlags } =
    useSpendingFlags();
  const [flagTag, setFlagTag] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const openAccounts = accounts.filter(account => !account.closed);
  const account =
    openAccounts.find(account => account.id === defaultAccountId) ??
    openAccounts.find(account => !account.offbudget) ??
    openAccounts[0];
  const category = categories.find(category => category.id === categoryId);

  const integerAmount = keypadValueToInteger(amount);
  const search = payeeName.trim().toLowerCase();
  const suggestions = (
    search
      ? payees.filter(
          candidate =>
            !candidate.transfer_acct &&
            candidate.name.toLowerCase().includes(search),
        )
      : commonPayees
  )
    .filter(candidate => candidate.id !== payee?.id)
    .slice(0, MAX_SUGGESTIONS);

  const onSelectPayee = async (selected: PayeeEntity) => {
    setPayee(selected);
    setPayeeName(selected.name);

    // Carry over the category of the most recent transaction with this payee
    const { data } = await aqlQuery(
      q('transactions')
        .filter({ payee: selected.id, category: { $ne: null } })
        .orderBy({ date: 'desc' })
        .limit(1)
        .select(['category']),
    );
    const latest: Pick<TransactionEntity, 'category'> | undefined = data[0];
    if (latest?.category) {
      setCategoryId(latest.category);
    }

    // ...and its flag
    if (isSpendingFlagsEnabled) {
      const { data: latestNotes } = await aqlQuery(
        q('transactions')
          .filter({ payee: selected.id })
          .orderBy({ date: 'desc' })
          .limit(1)
          .select(['notes']),
      );
      const latestFlag = getSpendingFlag(latestNotes[0]?.notes, spendingFlags);
      if (latestFlag) {
        setFlagTag(latestFlag.tag);
      }
    }
  };

  const onChangePayeeName = (name: string) => {
    setPayeeName(name);
    if (payee && payee.name !== name) {
      setPayee(null);
    }
  };

  const onSelectAccount = () => {
    dispatch(
      pushModal({
        modal: {
          name: 'account-autocomplete',
          options: {
            onSelect: accountId => setDefaultAccountId(accountId),
          },
        },
      }),
    );
  };

  const onSelectCategory = () => {
    dispatch(
      pushModal({
        modal: {
          name: 'category-autocomplete',
          options: {
            showNoneOption: true,
            onSelect: selectedId => setCategoryId(selectedId),
          },
        },
      }),
    );
  };

  const onSave = async () => {
    if (!account || integerAmount === 0) {
      return;
    }
    setIsSaving(true);

    const name = payeeName.trim();
    let payeeId = payee?.id ?? null;
    if (!payeeId && name) {
      const existing = payees.find(
        candidate =>
          !candidate.transfer_acct &&
          candidate.name.toLowerCase() === name.toLowerCase(),
      );
      payeeId = existing?.id ?? (await send('payee-create', { name }));
      if (!existing) {
        void queryClient.invalidateQueries(payeeQueries.list());
      }
    }

    const transaction: TransactionEntity = {
      id: uuidv4(),
      account: account.id,
      date: currentDay(),
      amount: isIncome ? integerAmount : -integerAmount,
      payee: payeeId,
      category: categoryId ?? undefined,
      notes: isSpendingFlagsEnabled && flagTag ? `#${flagTag}` : undefined,
      cleared: false,
    };

    await send('transactions-batch-update', {
      added: [transaction],
      learnCategories: String(learnCategories) === 'true',
    });

    dispatch(
      addNotification({
        notification: {
          type: 'message',
          message: name
            ? t('Added {{amount}} at {{payee}} to {{account}}.', {
                amount: formatPounds(transaction.amount),
                payee: name,
                account: account.name,
              })
            : t('Added {{amount}} to {{account}}.', {
                amount: formatPounds(transaction.amount),
                account: account.name,
              }),
        },
      }),
    );
    void navigate(-1);
  };

  return (
    <Page
      header={
        <MobilePageHeader
          title={t('Quick add')}
          leftContent={<MobileBackButton />}
        />
      }
      padding={0}
    >
      <View
        style={{
          flex: 1,
          gap: 12,
          padding: '12px 16px',
          paddingBottom: 'calc(12px + env(safe-area-inset-bottom))',
          overflowY: 'auto',
        }}
      >
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
          }}
        >
          <Button
            variant="bare"
            aria-label={t('Account: {{account}}', {
              account: account?.name ?? t('None'),
            })}
            style={{
              minHeight: MIN_TAP_TARGET,
              color: theme.pageTextSubdued,
            }}
            onPress={onSelectAccount}
          >
            {account ? account.name : <Trans>Choose an account</Trans>}
          </Button>
          <Button
            variant="bare"
            aria-pressed={isIncome}
            style={{
              minHeight: MIN_TAP_TARGET,
              color: theme.pageTextSubdued,
            }}
            onPress={() => setIsIncome(!isIncome)}
          >
            {isIncome ? <Trans>Money in</Trans> : <Trans>Money out</Trans>}
          </Button>
        </View>

        <FinancialText
          aria-live="polite"
          style={{
            fontSize: 44,
            fontWeight: 600,
            textAlign: 'center',
            color: integerAmount === 0 ? theme.pageTextSubdued : theme.pageText,
          }}
        >
          {amount === ''
            ? formatPounds(0)
            : formatPounds(isIncome ? integerAmount : -integerAmount)}
        </FinancialText>

        <View style={{ gap: 8 }}>
          <Input
            aria-label={t('Payee')}
            placeholder={t('Payee')}
            value={payeeName}
            onChangeValue={onChangePayeeName}
            style={{ height: MIN_TAP_TARGET }}
          />
          {suggestions.length > 0 && (
            <View
              role="group"
              aria-label={t('Payee suggestions')}
              style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}
            >
              {suggestions.map(suggestion => (
                <Button
                  key={suggestion.id}
                  style={{
                    minHeight: MIN_TAP_TARGET,
                    maxWidth: '100%',
                    borderRadius: 22,
                    padding: '0 14px',
                  }}
                  onPress={() => void onSelectPayee(suggestion)}
                >
                  <Text style={styles.ellipsisText}>{suggestion.name}</Text>
                </Button>
              ))}
            </View>
          )}
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Button
              variant="bare"
              style={{
                flex: 1,
                minHeight: MIN_TAP_TARGET,
                justifyContent: 'flex-start',
                color: category ? theme.pageText : theme.pageTextSubdued,
              }}
              onPress={onSelectCategory}
            >
              {category ? (
                <Trans>Category: {{ category: category.name }}</Trans>
              ) : (
                <Trans>No category</Trans>
              )}
            </Button>
            {isSpendingFlagsEnabled && (
              <SpendingFlagChip
                notes={flagTag ? `#${flagTag}` : null}
                onChange={setFlagTag}
                style={{
                  minWidth: MIN_TAP_TARGET,
                  minHeight: MIN_TAP_TARGET,
                }}
              />
            )}
          </View>
        </View>

        <View style={{ flex: 1 }} />

        <QuickAddKeypad
          onKeyPress={key => setAmount(value => applyKeypadKey(value, key))}
        />

        <ButtonWithLoading
          variant="primary"
          isDisabled={!account || integerAmount === 0}
          isLoading={isSaving}
          style={{ height: 52, flexShrink: 0, ...styles.mediumText }}
          onPress={() => void onSave()}
        >
          <Trans>Save</Trans>
        </ButtonWithLoading>
      </View>
    </Page>
  );
}
