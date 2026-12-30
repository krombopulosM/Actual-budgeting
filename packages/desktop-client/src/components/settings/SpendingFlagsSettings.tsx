import { useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';

import { Button } from '@actual-app/components/button';
import { ColorPicker } from '@actual-app/components/color-picker';
import {
  SvgCheveronDown,
  SvgCheveronUp,
  SvgTrash,
} from '@actual-app/components/icons/v1';
import { Input } from '@actual-app/components/input';
import { Text } from '@actual-app/components/text';
import { theme } from '@actual-app/components/theme';
import { spacing } from '@actual-app/components/tokens';
import { View } from '@actual-app/components/view';
import {
  defaultSpendingFlags,
  makeSpendingFlagTag,
} from '@actual-app/core/shared/spending-flags';
import type { SpendingFlag } from '@actual-app/core/shared/spending-flags';

import { useSpendingFlags } from '#hooks/useSpendingFlags';

import { SettingsGroup } from './SettingsGroup';
import { SettingsRow } from './SettingsRow';

const NEW_FLAG_COLOR = defaultSpendingFlags[1].color;

export function SpendingFlagsSettings() {
  const { t } = useTranslation();
  const { isEnabled, flags, setFlags } = useSpendingFlags();
  const [newFlagName, setNewFlagName] = useState('');

  if (!isEnabled) {
    return null;
  }

  const updateFlag = (tag: string, changes: Partial<SpendingFlag>) =>
    setFlags(
      flags.map(flag => (flag.tag === tag ? { ...flag, ...changes } : flag)),
    );

  const moveFlag = (index: number, offset: number) => {
    const reordered = [...flags];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(index + offset, 0, moved);
    setFlags(reordered);
  };

  const addFlag = () => {
    const name = newFlagName.trim();
    if (!name) {
      return;
    }
    const tag = makeSpendingFlagTag(
      name,
      flags.map(flag => flag.tag),
    );
    setFlags([...flags, { name, tag, color: NEW_FLAG_COLOR }]);
    setNewFlagName('');
  };

  return (
    <SettingsGroup
      title={t('Spending flags')}
      description={t(
        "A transaction can carry one flag. It is saved as a tag in the transaction's notes, so removing a flag here leaves the tag on its transactions.",
      )}
    >
      {flags.map((flag, index) => (
        <SettingsRow
          key={flag.tag}
          title={
            <Input
              aria-label={t('Flag name')}
              defaultValue={flag.name}
              onUpdate={name =>
                name.trim() &&
                name.trim() !== flag.name &&
                updateFlag(flag.tag, { name: name.trim() })
              }
              style={{ width: '100%', maxWidth: 220 }}
            />
          }
          description={`#${flag.tag}`}
          control={
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.xs,
              }}
            >
              <ColorPicker
                value={flag.color}
                onChange={color =>
                  updateFlag(flag.tag, { color: color.toString('hex') })
                }
              >
                <Button
                  variant="bare"
                  aria-label={t('Flag colour')}
                  style={{ padding: 6 }}
                >
                  <View
                    style={{
                      width: 18,
                      height: 18,
                      borderRadius: 9,
                      backgroundColor: flag.color,
                    }}
                  />
                </Button>
              </ColorPicker>
              <Button
                variant="bare"
                aria-label={t('Move up')}
                isDisabled={index === 0}
                onPress={() => moveFlag(index, -1)}
              >
                <SvgCheveronUp width={16} height={16} />
              </Button>
              <Button
                variant="bare"
                aria-label={t('Move down')}
                isDisabled={index === flags.length - 1}
                onPress={() => moveFlag(index, 1)}
              >
                <SvgCheveronDown width={16} height={16} />
              </Button>
              <Button
                variant="bare"
                aria-label={t('Remove flag')}
                onPress={() =>
                  setFlags(flags.filter(other => other.tag !== flag.tag))
                }
              >
                <SvgTrash
                  width={14}
                  height={14}
                  style={{ color: theme.errorText }}
                />
              </Button>
            </View>
          }
        />
      ))}
      <SettingsRow
        title={
          <Input
            aria-label={t('New flag name')}
            placeholder={t('New flag, e.g. Treat')}
            value={newFlagName}
            onChangeValue={setNewFlagName}
            onEnter={addFlag}
            style={{ width: '100%', maxWidth: 220 }}
          />
        }
        control={
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <Button isDisabled={!newFlagName.trim()} onPress={addFlag}>
              <Trans>Add flag</Trans>
            </Button>
            <Button
              variant="bare"
              onPress={() => setFlags(defaultSpendingFlags)}
            >
              <Text>
                <Trans>Reset to defaults</Trans>
              </Text>
            </Button>
          </View>
        }
      />
    </SettingsGroup>
  );
}
