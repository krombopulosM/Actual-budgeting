import { useEffect, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';

import { Button } from '@actual-app/components/button';
import { useResponsive } from '@actual-app/components/hooks/useResponsive';
import { styles } from '@actual-app/components/styles';
import { Text } from '@actual-app/components/text';
import { theme } from '@actual-app/components/theme';
import { View } from '@actual-app/components/view';
import { send } from '@actual-app/core/platform/client/connection';
import {
  getTargetProgress,
  parseGroupTargetsMembers,
  serializeGroupTargetsMembers,
} from '@actual-app/core/shared/group-targets';
import type {
  GroupTargetsCandidate,
  GroupTargetsMember,
} from '@actual-app/core/shared/group-targets';
import * as monthUtils from '@actual-app/core/shared/months';

import { FinancialText } from '#components/FinancialText';
import { Checkbox } from '#components/forms';
import { InsightsSection } from '#components/insights/InsightsSection';
import { useInsightsFormat } from '#components/insights/useInsightsFormat';
import { MobileBackButton } from '#components/mobile/MobileBackButton';
import { MIN_TAP_TARGET } from '#components/mobile/utils';
import { MobilePageHeader, Page } from '#components/Page';
import { LoadingIndicator } from '#components/reports/LoadingIndicator';
import { useLocale } from '#hooks/useLocale';
import { useNavigate } from '#hooks/useNavigate';
import { useSyncedPref } from '#hooks/useSyncedPref';
import { useSyncServerStatus } from '#hooks/useSyncServerStatus';

function getMemberName(
  member: Pick<GroupTargetsMember, 'ownerName' | 'budgetName'>,
) {
  return member.ownerName
    ? `${member.ownerName} (${member.budgetName})`
    : member.budgetName;
}

type MemberTargetsProps = {
  member: GroupTargetsMember;
};

/** One person's categories: budgeted, spent, a bar and a tick or cross. */
function MemberTargets({ member }: MemberTargetsProps) {
  const { t } = useTranslation();
  const { formatMoney } = useInsightsFormat();
  const rows = member.categories.filter(
    category => category.budgeted !== 0 || category.spent !== 0,
  );

  if (member.status !== 'ok') {
    return (
      <Text style={{ color: theme.pageTextSubdued }}>
        {member.status === 'encrypted' ? (
          <Trans>Not available: this budget is end-to-end encrypted.</Trans>
        ) : (
          <Trans>
            Not available: the budget could not be read. It may no longer be
            shared with you.
          </Trans>
        )}
      </Text>
    );
  }

  if (rows.length === 0) {
    return (
      <Text style={{ color: theme.pageTextSubdued }}>
        <Trans>Nothing budgeted or spent this month.</Trans>
      </Text>
    );
  }

  return (
    <View style={{ overflowX: 'auto' }}>
      <table
        style={{
          width: '100%',
          borderCollapse: 'collapse',
          ...styles.smallText,
        }}
      >
        <thead>
          <tr style={{ color: theme.pageTextSubdued }}>
            <th style={{ textAlign: 'left', padding: '4px 8px 4px 0' }}>
              <Trans>Category</Trans>
            </th>
            <th style={{ textAlign: 'right', padding: '4px 8px' }}>
              <Trans>Budgeted</Trans>
            </th>
            <th style={{ textAlign: 'right', padding: '4px 8px' }}>
              <Trans>Spent</Trans>
            </th>
            <th style={{ width: '30%', minWidth: 70, padding: '4px 8px' }}>
              <span style={styles.visuallyHidden}>
                <Trans>Progress</Trans>
              </span>
            </th>
            <th style={{ width: 24, padding: '4px 0' }}>
              <span style={styles.visuallyHidden}>
                <Trans>On target</Trans>
              </span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map(category => {
            const progress = getTargetProgress(
              category.budgeted,
              category.spent,
            );
            const percent = Math.round(progress.fraction * 100);
            return (
              <tr
                key={`${category.group}/${category.name}`}
                style={{ borderTop: `1px solid ${theme.tableBorder}` }}
              >
                <th
                  scope="row"
                  style={{
                    textAlign: 'left',
                    padding: '8px 8px 8px 0',
                    fontWeight: 400,
                  }}
                >
                  {category.name}
                </th>
                <td style={{ textAlign: 'right', padding: 8 }}>
                  <FinancialText>
                    {formatMoney(category.budgeted)}
                  </FinancialText>
                </td>
                <td style={{ textAlign: 'right', padding: 8 }}>
                  <FinancialText>{formatMoney(category.spent)}</FinancialText>
                </td>
                <td style={{ padding: 8 }}>
                  <View
                    role="progressbar"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={Math.min(100, percent)}
                    aria-label={t(
                      '{{category}}: {{percent}}% of budget spent',
                      {
                        category: category.name,
                        percent,
                      },
                    )}
                    title={`${percent}%`}
                    style={{
                      height: 8,
                      borderRadius: 4,
                      overflow: 'hidden',
                      backgroundColor: theme.tableBorder,
                    }}
                  >
                    <View
                      style={{
                        width: `${Math.min(100, percent)}%`,
                        height: '100%',
                        borderRadius: 4,
                        backgroundColor: progress.isOnTarget
                          ? theme.reportsGreen
                          : theme.reportsRed,
                      }}
                    />
                  </View>
                </td>
                <td
                  style={{
                    textAlign: 'center',
                    padding: '8px 0',
                    fontWeight: 600,
                    color: progress.isOnTarget
                      ? theme.noticeTextDark
                      : theme.errorText,
                  }}
                  aria-label={
                    progress.isOnTarget ? t('On target') : t('Over budget')
                  }
                >
                  {progress.isOnTarget ? '✓' : '✗'}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </View>
  );
}

export function GroupTargets() {
  const { t } = useTranslation();
  const locale = useLocale();
  const navigate = useNavigate();
  const { isNarrowWidth } = useResponsive();
  const { formatMoney } = useInsightsFormat();
  const serverStatus = useSyncServerStatus();
  const [membersPref, setMembersPref] = useSyncedPref('groupTargetsMembers');
  const [candidates, setCandidates] = useState<GroupTargetsCandidate[]>([]);
  const [members, setMembers] = useState<GroupTargetsMember[] | null>(null);
  const [refreshCount, setRefreshCount] = useState(0);

  const month = monthUtils.currentMonth();
  const isOnline = serverStatus === 'online';
  // Kept as a string so that the effects below only run when it changes
  const selectedIds = serializeGroupTargetsMembers(
    parseGroupTargetsMembers(membersPref),
  );

  useEffect(() => {
    if (!isOnline) {
      return;
    }
    let isCurrent = true;
    void send('group-targets-candidates').then(result => {
      if (isCurrent) {
        setCandidates(result);
      }
    });
    return () => {
      isCurrent = false;
    };
  }, [isOnline]);

  useEffect(() => {
    let isCurrent = true;
    void send('group-targets-get', {
      fileIds: isOnline ? parseGroupTargetsMembers(selectedIds) : [],
      month,
      refresh: refreshCount > 0,
    }).then(result => {
      if (isCurrent) {
        setMembers(result);
      }
    });
    return () => {
      isCurrent = false;
    };
  }, [isOnline, month, refreshCount, selectedIds]);

  const selected = parseGroupTargetsMembers(selectedIds);

  function onToggle(fileId: string, isSelected: boolean) {
    setMembersPref(
      serializeGroupTargetsMembers(
        isSelected
          ? [...selected, fileId]
          : selected.filter(id => id !== fileId),
      ),
    );
  }

  return (
    <Page
      header={
        isNarrowWidth ? (
          <MobilePageHeader
            title={t('Group targets')}
            leftContent={
              <MobileBackButton onPress={() => void navigate('/insights')} />
            }
          />
        ) : (
          t('Group targets')
        )
      }
      padding={0}
    >
      <View
        style={{
          gap: 14,
          padding: isNarrowWidth ? '12px 10px 24px' : '4px 20px 32px',
          flexShrink: 0,
        }}
      >
        <View
          style={{
            flexDirection: 'row',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
            flexShrink: 0,
          }}
        >
          <Text style={{ ...styles.smallText, color: theme.pageTextSubdued }}>
            {t('{{month}}: totals only, no payees, notes or transactions', {
              month: monthUtils.format(month, 'MMMM yyyy', locale),
            })}
          </Text>
          <Button
            style={{ minHeight: MIN_TAP_TARGET }}
            onPress={() => {
              setMembers(null);
              setRefreshCount(count => count + 1);
            }}
          >
            <Trans>Refresh</Trans>
          </Button>
        </View>

        <InsightsSection
          title={t('People')}
          description={t(
            'Choose whose budgets to show. Someone appears here once they give you access to their budget under User access.',
          )}
        >
          {!isOnline ? (
            <Text style={{ color: theme.pageTextSubdued }}>
              <Trans>
                Group targets needs a sync server that you are signed in to.
              </Trans>
            </Text>
          ) : candidates.length === 0 ? (
            <Text style={{ color: theme.pageTextSubdued }}>
              <Trans>Nobody has shared a budget with you yet.</Trans>
            </Text>
          ) : (
            candidates.map(candidate => (
              <label
                key={candidate.fileId}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  minHeight: MIN_TAP_TARGET,
                }}
              >
                <Checkbox
                  checked={selected.includes(candidate.fileId)}
                  onChange={event =>
                    onToggle(candidate.fileId, event.currentTarget.checked)
                  }
                />
                <Text>{getMemberName(candidate)}</Text>
                {candidate.isEncrypted && (
                  <Text
                    style={{
                      ...styles.smallText,
                      color: theme.pageTextSubdued,
                    }}
                  >
                    <Trans>Encrypted: not available</Trans>
                  </Text>
                )}
              </label>
            ))
          )}
          <Text style={{ ...styles.smallText, color: theme.pageTextSubdued }}>
            <Trans>
              This page shows totals only, but User access itself lets a person
              open the whole budget in Actual.
            </Trans>
          </Text>
        </InsightsSection>

        {members === null ? (
          <LoadingIndicator />
        ) : (
          <>
            <InsightsSection title={t('This month')}>
              <View style={{ overflowX: 'auto' }}>
                <table
                  style={{
                    width: '100%',
                    borderCollapse: 'collapse',
                    ...styles.smallText,
                  }}
                >
                  <thead>
                    <tr style={{ color: theme.pageTextSubdued }}>
                      <th
                        style={{ textAlign: 'left', padding: '4px 8px 4px 0' }}
                      >
                        <Trans>Person</Trans>
                      </th>
                      <th style={{ textAlign: 'right', padding: '4px 8px' }}>
                        <Trans>Spent</Trans>
                      </th>
                      <th style={{ textAlign: 'right', padding: '4px 8px' }}>
                        <Trans>Earned</Trans>
                      </th>
                      <th
                        style={{ textAlign: 'right', padding: '4px 0 4px 8px' }}
                      >
                        <Trans>Saved</Trans>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {members.map(member => (
                      <tr
                        key={member.fileId}
                        style={{ borderTop: `1px solid ${theme.tableBorder}` }}
                      >
                        <th
                          scope="row"
                          style={{
                            textAlign: 'left',
                            padding: '8px 8px 8px 0',
                            fontWeight: 500,
                          }}
                        >
                          {member.isSelf ? t('You') : getMemberName(member)}
                        </th>
                        {member.status === 'ok' ? (
                          <>
                            <td style={{ textAlign: 'right', padding: 8 }}>
                              <FinancialText>
                                {formatMoney(member.spent)}
                              </FinancialText>
                            </td>
                            <td style={{ textAlign: 'right', padding: 8 }}>
                              <FinancialText>
                                {formatMoney(member.earned)}
                              </FinancialText>
                            </td>
                            <td
                              style={{
                                textAlign: 'right',
                                padding: '8px 0 8px 8px',
                              }}
                            >
                              <FinancialText>
                                {formatMoney(member.saved)}
                              </FinancialText>
                            </td>
                          </>
                        ) : (
                          <td
                            colSpan={3}
                            style={{
                              textAlign: 'right',
                              padding: '8px 0 8px 8px',
                              color: theme.pageTextSubdued,
                            }}
                          >
                            <Trans>Not available</Trans>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </View>
            </InsightsSection>

            <View
              style={{
                display: 'grid',
                gridTemplateColumns:
                  isNarrowWidth || members.length < 2
                    ? 'minmax(0, 1fr)'
                    : 'repeat(2, minmax(0, 1fr))',
                gap: 14,
                alignItems: 'start',
              }}
            >
              {members.map(member => (
                <InsightsSection
                  key={member.fileId}
                  title={
                    member.isSelf
                      ? t('Your targets')
                      : t('{{name}}: targets', { name: getMemberName(member) })
                  }
                >
                  <MemberTargets member={member} />
                </InsightsSection>
              ))}
            </View>
          </>
        )}
      </View>
    </Page>
  );
}
