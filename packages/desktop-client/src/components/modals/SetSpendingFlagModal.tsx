import { Trans, useTranslation } from 'react-i18next';

import { theme } from '@actual-app/components/theme';
import { View } from '@actual-app/components/view';

import { MobileSheet } from '#components/mobile/MobileSheet';
import { MobileSheetRow } from '#components/mobile/MobileSheetRow';
import { useSpendingFlags } from '#hooks/useSpendingFlags';
import type { Modal as ModalType } from '#modals/modalsSlice';

type SetSpendingFlagModalProps = Extract<
  ModalType,
  { name: 'set-spending-flag' }
>['options'];

export function SetSpendingFlagModal({
  currentTag,
  onSelect,
}: SetSpendingFlagModalProps) {
  const { t } = useTranslation();
  const { flags } = useSpendingFlags();

  return (
    <MobileSheet name="set-spending-flag" title={t('Set flag')}>
      {({ close }) => (
        <>
          {flags.map(flag => (
            <MobileSheetRow
              key={flag.tag}
              label={
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 10,
                    fontWeight: flag.tag === currentTag ? 600 : undefined,
                  }}
                >
                  <View
                    style={{
                      width: 12,
                      height: 12,
                      borderRadius: 6,
                      backgroundColor: flag.color,
                    }}
                  />
                  {flag.name}
                </View>
              }
              onPress={() => {
                close();
                onSelect(flag.tag);
              }}
            />
          ))}
          <MobileSheetRow
            label={
              <View style={{ color: theme.pageTextSubdued }}>
                <Trans>No flag</Trans>
              </View>
            }
            onPress={() => {
              close();
              onSelect(null);
            }}
          />
        </>
      )}
    </MobileSheet>
  );
}
