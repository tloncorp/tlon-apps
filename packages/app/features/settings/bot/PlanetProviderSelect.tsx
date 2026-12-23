import type { BotProvider, BotProviderOption } from '@tloncorp/api';
import { Icon, Pressable, Text } from '@tloncorp/ui';
import { useId, useState } from 'react';
import { Platform } from 'react-native';
import { XStack, YStack } from 'tamagui';

import {
  SettingsDivider,
  SettingsSection,
} from '../../../ui/components/SettingsSection';
import { PickerOptions } from './PlanetModelSelect';
import { providerName } from './planetBotModels';

export function PlanetProviderSelect({
  providers,
  value,
  onChange,
  disabled,
  description,
}: {
  providers: BotProviderOption[];
  value: BotProvider;
  onChange: (provider: BotProvider) => void;
  disabled: boolean;
  description?: string;
}) {
  const list = useId();
  const options = [...providers].sort(
    (a, b) => Number(b.connected) - Number(a.connected)
  );
  const current = Math.max(
    0,
    options.findIndex((p) => p.id === value)
  );
  const [cursor, setCursor] = useState<number | null>(null);
  const open = cursor !== null && !disabled;
  const close = () => setCursor(null);
  const choose = (provider: BotProvider) => {
    close();
    if (provider !== value && !disabled) onChange(provider);
  };
  const keyboard =
    Platform.OS === 'web'
      ? {
          onKeyDown: (event: {
            key?: string;
            preventDefault(): void;
            stopPropagation(): void;
          }) => {
            if (disabled) return;
            const key = event.key ?? '';
            if (key === 'Tab') return close();
            if (
              ![
                'Enter',
                ' ',
                'Escape',
                'ArrowUp',
                'ArrowDown',
                'Home',
                'End',
              ].includes(key)
            )
              return;
            event.preventDefault();
            event.stopPropagation();
            if (key === 'Escape') return close();
            if (key === 'Enter' || key === ' ') {
              if (!open) return setCursor(current);
              if (options[cursor]) choose(options[cursor].id);
              return;
            }
            const next =
              key === 'Home'
                ? 0
                : key === 'End'
                  ? options.length - 1
                  : !open
                    ? current
                    : (cursor +
                        (key === 'ArrowDown' ? 1 : -1) +
                        options.length) %
                      options.length;
            setCursor(next);
            document
              .getElementById(`${list}-${next}`)
              ?.scrollIntoView({ block: 'nearest' });
          },
          onBlur: close,
        }
      : {};
  return (
    <SettingsSection
      title="Provider"
      variant="grouped"
      description={description}
    >
      <Pressable
        testID="PlanetModelProvider"
        role="combobox"
        aria-label="Provider"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? list : undefined}
        aria-activedescendant={open ? `${list}-${cursor}` : undefined}
        tabIndex={0}
        disabled={disabled}
        onPress={() => (open ? close() : setCursor(current))}
        {...keyboard}
      >
        <XStack
          alignItems="center"
          gap="$m"
          minHeight={56}
          paddingHorizontal="$l"
        >
          <Text flex={1} numberOfLines={1} size="$label/l">
            {providerName(value)}
          </Text>
          <Icon
            type="ChevronDown"
            size="$m"
            color="$secondaryText"
            rotate={open ? '180deg' : '0deg'}
          />
        </XStack>
      </Pressable>
      {open ? (
        <>
          <SettingsDivider />
          <YStack padding="$s">
            <PickerOptions id={list} label="Providers">
              {options.map(({ id, connected }, index) => (
                <Pressable
                  key={id}
                  testID={`PlanetProvider:${id}`}
                  id={`${list}-${index}`}
                  role="option"
                  aria-selected={value === id}
                  aria-label={providerName(id)}
                  tabIndex={-1}
                  borderRadius="$m"
                  backgroundColor={
                    cursor === index ? '$secondaryBackground' : undefined
                  }
                  hoverStyle={{ backgroundColor: '$secondaryBackground' }}
                  onMouseDown={(event) => event.preventDefault()}
                  onPress={() => choose(id)}
                >
                  <XStack
                    alignItems="center"
                    gap="$m"
                    minHeight={44}
                    paddingHorizontal="$m"
                  >
                    <Text flex={1} numberOfLines={1} size="$label/l">
                      {providerName(id)}
                    </Text>
                    {!connected && (
                      <Text size="$label/m" color="$secondaryText">
                        Set up
                      </Text>
                    )}
                    {value === id && (
                      <Icon
                        type="Checkmark"
                        size="$m"
                        color="$positiveActionText"
                      />
                    )}
                  </XStack>
                </Pressable>
              ))}
            </PickerOptions>
          </YStack>
        </>
      ) : null}
    </SettingsSection>
  );
}
