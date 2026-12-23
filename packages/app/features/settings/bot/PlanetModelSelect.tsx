import type { TlawnSubscriptionModel } from '@tloncorp/api';
import { Icon, Pressable, Text } from '@tloncorp/ui';
import { type PropsWithChildren, useId, useRef, useState } from 'react';
import { Platform, ScrollView, type TextInputProps } from 'react-native';
import { XStack, YStack } from 'tamagui';

import { TextInput, type TextInputRef } from '../../../ui/components/Form';
import {
  SettingsDivider,
  SettingsSection,
} from '../../../ui/components/SettingsSection';
import { MAX_VISIBLE_MODELS } from './constants';
import { filterModels, modelLabel } from './planetBotModels';

type Model = TlawnSubscriptionModel;

// Keep focus on the input while selecting with a mouse. A click elsewhere
// can then dismiss the menu without making typed search text the model.
const keepFocus = (event: { preventDefault(): void }) => event.preventDefault();

// Native accessibility uses a list. The web combobox needs a listbox
// target for aria-controls and keyboard focus.
export function PickerOptions({
  id,
  children,
  label,
}: PropsWithChildren<{ id: string; label: string }>) {
  if (Platform.OS === 'web') {
    return (
      <div role="listbox" id={id} aria-label={label}>
        {children}
      </div>
    );
  }
  return (
    <YStack id={id} role="list" aria-label={label}>
      {children}
    </YStack>
  );
}

export function PlanetModelSelect({
  models,
  value,
  onChange,
  disabled,
  description,
}: {
  models: Model[];
  value: string;
  onChange: (id: string) => void;
  disabled: boolean;
  description?: string;
}) {
  const input = useRef<TextInputRef>(null);
  const list = useId();
  const [search, setSearch] = useState<string | null>(null);
  const [highlight, setHighlight] = useState(0);
  const open = search !== null && !disabled;
  const current = models.find((item) => item.id === value);
  const label = current ? modelLabel(current) : value;
  const ordered = current
    ? [current, ...models.filter((item) => item !== current)]
    : models;
  const matches = open ? filterModels(ordered, search) : [];
  const options = matches.slice(0, MAX_VISIBLE_MODELS);
  const active = options[highlight];
  const close = () => {
    setSearch(null);
    input.current?.blur();
  };
  const filter = (text: string) => {
    setSearch(text);
    setHighlight(0);
  };
  const select = (model: Model) => {
    if (disabled) return;
    onChange(model.id);
    close();
  };
  const onKeyPress: TextInputProps['onKeyPress'] = (event) => {
    const { key } = event.nativeEvent;
    if (!open || Platform.OS !== 'web') return;
    if (key === 'Escape') {
      event.preventDefault();
      close();
    } else if (key === 'Enter') {
      if ('isComposing' in event.nativeEvent && event.nativeEvent.isComposing)
        return;
      event.preventDefault();
      if (active) select(active);
    } else if (key === 'ArrowDown' || key === 'ArrowUp') {
      event.preventDefault();
      if (!options.length) return;
      const index =
        (highlight + (key === 'ArrowDown' ? 1 : -1) + options.length) %
        options.length;
      setHighlight(index);
      document
        .getElementById(`${list}-${index}`)
        ?.scrollIntoView({ block: 'nearest' });
    }
  };

  return (
    <SettingsSection title="Model" variant="grouped" description={description}>
      <TextInput
        ref={input}
        frameStyle={{ borderWidth: 0, paddingLeft: '$l' }}
        testID="BotEditor:model"
        role="combobox"
        aria-label="Model"
        aria-expanded={open}
        aria-controls={open ? list : undefined}
        aria-autocomplete="list"
        aria-activedescendant={
          open && active ? `${list}-${highlight}` : undefined
        }
        autoCorrect={false}
        autoCapitalize="none"
        autoComplete="off"
        placeholder={open ? 'Search models' : 'Select a model'}
        icon={open ? 'Search' : undefined}
        value={open ? search : label}
        disabled={disabled}
        onChangeText={filter}
        onFocus={() => filter('')}
        onBlur={() => setSearch(null)}
        onKeyPress={onKeyPress}
        onSubmitEditing={() => {
          if (active) select(active);
        }}
        rightControls={
          <Pressable
            role="button"
            aria-label={
              search ? 'Clear search' : open ? 'Close models' : 'Choose model'
            }
            disabled={disabled}
            padding="$m"
            marginRight={-8}
            onMouseDown={keepFocus}
            onPress={() => {
              if (search) filter('');
              else if (open) close();
              else input.current?.focus();
            }}
          >
            <Icon
              type={search ? 'Close' : 'ChevronDown'}
              size="$m"
              color="$secondaryText"
              rotate={open && !search ? '180deg' : '0deg'}
            />
          </Pressable>
        }
      />
      {open && (
        <>
          <SettingsDivider />
          <ScrollView
            keyboardShouldPersistTaps="always"
            nestedScrollEnabled
            style={{ maxHeight: 276 }}
          >
            <YStack padding="$s">
              <PickerOptions id={list} label="Models">
                {options.map((item, index) => (
                  <Pressable
                    key={item.id}
                    id={`${list}-${index}`}
                    testID={`PlanetModel:${item.id}`}
                    role="option"
                    aria-selected={value === item.id}
                    tabIndex={-1}
                    paddingHorizontal="$m"
                    borderRadius="$m"
                    backgroundColor={
                      index === highlight ? '$secondaryBackground' : undefined
                    }
                    hoverStyle={{ backgroundColor: '$secondaryBackground' }}
                    onMouseDown={keepFocus}
                    onPress={() => select(item)}
                  >
                    <XStack alignItems="center" minHeight={44} gap="$m">
                      <Text flex={1} numberOfLines={1} size="$label/l">
                        {modelLabel(item)}
                      </Text>
                      {value === item.id ? (
                        <Icon
                          type="Checkmark"
                          size="$m"
                          color="$positiveActionText"
                        />
                      ) : null}
                    </XStack>
                  </Pressable>
                ))}
              </PickerOptions>
              {!options.length || matches.length > options.length ? (
                <Text
                  role="status"
                  color="$secondaryText"
                  size="$label/m"
                  padding="$m"
                >
                  {!options.length
                    ? 'No models match your search'
                    : 'Search to narrow the list.'}
                </Text>
              ) : null}
            </YStack>
          </ScrollView>
        </>
      )}
    </SettingsSection>
  );
}
