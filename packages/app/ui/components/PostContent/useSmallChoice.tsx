import {
  AGENT_PROTOCOL_LIMITS,
  type PostBlobDataEntryA2UISelection,
} from '@tloncorp/api';
import { A2UI } from '@tloncorp/shared/logic';
import { Button, Icon, Pressable, Text } from '@tloncorp/ui';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { KeyboardController } from 'react-native-keyboard-controller';
import { XStack, YStack, isWeb } from 'tamagui';

import { useConversationScrollEndAnchor } from '../../contexts/scroll';
import { ActionSheet } from '../ActionSheet';
import { TextInput } from '../Form';
import { shouldDismissKeyboardForChoice } from './a2uiActionConsumption';
import { useOneShotAction } from './useOneShotAction';

export type SmallChoiceProps = {
  component: A2UI.SmallChoice;
  /** false when there is no action handler at all */
  canSend: boolean;
  /** Durable answer recovered from the viewer's own posts after remount. */
  consumedSelection?: PostBlobDataEntryA2UISelection;
  onSubmit: (
    action: A2UI.ButtonAction,
    selection: PostBlobDataEntryA2UISelection
  ) => void | Promise<void>;
  sourcePostId?: string;
  surfaceId: string;
};

/**
 * A compact questionnaire's state: which answers are picked, the free-text
 * answers and their sheet, and submitting them. Selection is local until
 * submit; there is no per-tap posting.
 */
export function useSmallChoice({
  component,
  canSend,
  consumedSelection,
  onSubmit,
  sourcePostId,
  surfaceId,
}: SmallChoiceProps) {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [customTopics, setCustomTopics] = useState<string[]>([]);
  const [customDraft, setCustomDraft] = useState('');
  const [customInputOpen, setCustomInputOpen] = useState(false);
  const customInputMountedRef = useRef(true);
  const customInputOpenRef = useRef(false);
  const conversationScrollEndAnchor = useConversationScrollEndAnchor();
  const oneShot = useOneShotAction(Boolean(consumedSelection));
  const isSingleSelect = component.selectionMode === 'single';

  const setCustomInputVisibility = useCallback(
    (open: boolean) => {
      customInputOpenRef.current = open;
      if (open) {
        conversationScrollEndAnchor?.capture();
        setCustomInputOpen(true);
        return;
      }

      setCustomInputOpen(false);
      void KeyboardController.dismiss().finally(() => {
        if (customInputMountedRef.current && !customInputOpenRef.current) {
          requestAnimationFrame(() => {
            conversationScrollEndAnchor?.restore();
          });
        }
      });
    },
    [conversationScrollEndAnchor]
  );

  useEffect(
    () => () => {
      customInputMountedRef.current = false;
    },
    []
  );

  useEffect(() => {
    if (!shouldDismissKeyboardForChoice(canSend, Boolean(consumedSelection))) {
      return;
    }
    // A choice is the next interaction after an owner message. Keep the
    // composer's keyboard from covering half the newly arrived options while
    // still allowing the first tap on a row to select it.
    void KeyboardController.dismiss();
  }, [canSend, consumedSelection]);

  const toggle = useCallback(
    (id: string) => {
      if (oneShot.isLocked()) {
        return;
      }
      if (isSingleSelect) {
        setCustomTopics([]);
        setSelectedIds((previous) => (previous.includes(id) ? [] : [id]));
        return;
      }
      setSelectedIds((previous) => {
        if (previous.includes(id)) {
          return previous.filter((selected) => selected !== id);
        }
        if (
          previous.length + customTopics.length >=
          AGENT_PROTOCOL_LIMITS.topicCount
        ) {
          return previous;
        }
        return [...previous, id];
      });
    },
    [customTopics.length, isSingleSelect, oneShot]
  );

  const messageForSelection = useMemo(
    () => A2UI.buildSmallChoiceMessage(component, selectedIds, customTopics),
    [component, customTopics, selectedIds]
  );
  const valuesForSelection = useMemo(
    () => [
      ...component.options
        .filter((option) => selectedIds.includes(option.id))
        .map((option) => option.label),
      ...customTopics,
    ],
    [component.options, customTopics, selectedIds]
  );
  const actionForSelection = useMemo<A2UI.ButtonAction>(
    () =>
      component.action.event.name === A2UI.action.provisionAgent
        ? {
            event: {
              ...component.action.event,
              context: {
                ...component.action.event.context,
                topics: valuesForSelection,
              },
            },
          }
        : {
            event: {
              name: A2UI.action.sendMessage,
              context: { text: messageForSelection },
            },
          },
    [component.action.event, messageForSelection, valuesForSelection]
  );
  const isProvisionAction =
    component.action.event.name === A2UI.action.provisionAgent;
  const hasValidSelection = isProvisionAction
    ? valuesForSelection.length > 0
    : Boolean(messageForSelection);

  const handleSubmit = useCallback(async () => {
    if (!hasValidSelection || oneShot.isLocked()) {
      return;
    }
    await oneShot.run(() =>
      onSubmit(actionForSelection, {
        type: 'tlon-a2ui-selection',
        version: 1,
        sourcePostId,
        surfaceId,
        componentId: component.id,
        clientTimezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        values: valuesForSelection,
      })
    );
  }, [
    actionForSelection,
    component.id,
    hasValidSelection,
    onSubmit,
    oneShot,
    sourcePostId,
    surfaceId,
    valuesForSelection,
  ]);

  const completed = oneShot.consumed;
  const disabled = oneShot.pending || completed || !canSend;
  const submitDisabled = disabled || !hasValidSelection;
  const customChoiceLabel =
    component.freeTextPlaceholder?.replace(/…+$/, '') || '';
  const completedTopics = oneShot.consumedLocally
    ? valuesForSelection
    : (consumedSelection?.values ?? []);
  const completedOptionLabels = new Set(
    component.options
      .filter((option) => completedTopics.includes(option.label))
      .map((option) => option.label)
  );
  const completedCustomTopics = completedTopics.filter(
    (topic) => !completedOptionLabels.has(topic)
  );
  const displayedCustomTopics = completed
    ? completedCustomTopics
    : customTopics;
  const displayedCustomTopicSummary = displayedCustomTopics.join(', ');

  const openCustomInput = useCallback(() => {
    if (oneShot.isLocked()) {
      return;
    }
    setCustomDraft('');
    setCustomInputVisibility(true);
  }, [oneShot, setCustomInputVisibility]);

  const closeSavedCustomInput = useCallback(() => {
    customInputOpenRef.current = false;
    void KeyboardController.dismiss().finally(() => {
      if (!customInputMountedRef.current || customInputOpenRef.current) {
        return;
      }

      // Keep the sheet over the conversation until its keyboard has fully
      // settled. Closing it first exposes the floating composer's native
      // bottom-edge effect while it still has keyboard-sized geometry, and a
      // scroll-to-end during that transition anchors against the wrong inset.
      conversationScrollEndAnchor?.restore();
      requestAnimationFrame(() => {
        if (customInputMountedRef.current && !customInputOpenRef.current) {
          setCustomInputOpen(false);
        }
      });
    });
  }, [conversationScrollEndAnchor]);

  const saveCustomInput = useCallback(() => {
    if (oneShot.isLocked()) {
      return;
    }
    const topic = customDraft.trim();
    if (!topic) return;

    const matchingOption = component.options.find(
      (option) => option.label.toLocaleLowerCase() === topic.toLocaleLowerCase()
    );
    if (matchingOption) {
      if (isSingleSelect) {
        setCustomTopics([]);
        setSelectedIds([matchingOption.id]);
        closeSavedCustomInput();
        return;
      }
      setSelectedIds((previous) =>
        previous.includes(matchingOption.id) ||
        previous.length + customTopics.length >=
          AGENT_PROTOCOL_LIMITS.topicCount
          ? previous
          : [...previous, matchingOption.id]
      );
    } else {
      if (isSingleSelect) {
        setSelectedIds([]);
        setCustomTopics([topic]);
        closeSavedCustomInput();
        return;
      }
      setCustomTopics((previous) => {
        if (
          selectedIds.length + previous.length >=
          AGENT_PROTOCOL_LIMITS.topicCount
        ) {
          return previous;
        }
        return previous.some(
          (existing) =>
            existing.toLocaleLowerCase() === topic.toLocaleLowerCase()
        )
          ? previous
          : [...previous, topic];
      });
    }
    closeSavedCustomInput();
  }, [
    closeSavedCustomInput,
    component.options,
    customDraft,
    customTopics.length,
    isSingleSelect,
    oneShot,
    selectedIds.length,
  ]);

  const removeCustomTopic = useCallback(
    (topic: string) => {
      if (oneShot.isLocked()) {
        return;
      }
      setCustomTopics((previous) =>
        previous.filter((existing) => existing !== topic)
      );
    },
    [oneShot]
  );

  const hasCustomRow = Boolean(
    component.freeTextPlaceholder || displayedCustomTopics.length
  );
  const isOptionSelected = (option: A2UI.SmallChoice['options'][number]) =>
    completed
      ? completedOptionLabels.has(option.label)
      : selectedIds.includes(option.id);

  return {
    component,
    isSingleSelect,
    completed,
    disabled,
    submitDisabled,
    isOptionSelected,
    hasCustomRow,
    displayedCustomTopics,
    displayedCustomTopicSummary,
    customChoiceLabel,
    toggle,
    handleSubmit,
    openCustomInput,
    customInputOpen,
    setCustomInputVisibility,
    customTopics,
    removeCustomTopic,
    setCustomDraft,
    customDraft,
    saveCustomInput,
  };
}

export type SmallChoiceState = ReturnType<typeof useSmallChoice>;

/** The sheet where a questionnaire's own answers are typed. */
export function SmallChoiceSheet({ choice }: { choice: SmallChoiceState }) {
  const {
    component,
    customInputOpen,
    setCustomInputVisibility,
    customTopics,
    removeCustomTopic,
    customDraft,
    setCustomDraft,
    saveCustomInput,
  } = choice;
  return component.freeTextPlaceholder ? (
    <ActionSheet
      moveOnKeyboardChange
      modal
      open={customInputOpen}
      onOpenChange={setCustomInputVisibility}
      unmountOnClose
    >
      <ActionSheet.SimpleHeader title="Add your own" />
      <ActionSheet.Content testID="A2UISmallChoiceCustomSheet">
        {customTopics.length ? (
          <ActionSheet.FormBlock>
            <YStack width="100%">
              {customTopics.map((topic, index) => (
                <Pressable
                  key={topic}
                  testID={`A2UISmallChoiceCustom-${index}`}
                  accessibilityLabel={`Remove ${topic}`}
                  onPress={() => removeCustomTopic(topic)}
                >
                  <XStack
                    minHeight={48}
                    // Matches the input's text inset below.
                    paddingHorizontal="$xl"
                    alignItems="center"
                    gap="$m"
                    borderBottomWidth={
                      index === customTopics.length - 1 ? 0 : 1
                    }
                    borderBottomColor="$border"
                  >
                    <Text
                      size="$label/l"
                      color="$primaryText"
                      trimmed={false}
                      flex={1}
                      numberOfLines={1}
                    >
                      {topic}
                    </Text>
                    <Icon
                      type="Close"
                      color="$secondaryText"
                      customSize={[14, 14]}
                    />
                  </XStack>
                </Pressable>
              ))}
            </YStack>
          </ActionSheet.FormBlock>
        ) : null}
        <ActionSheet.FormBlock>
          <TextInput
            testID="A2UISmallChoiceFreeText"
            autoFocus
            // Echoing a controlled value back mid-IME-composition
            // duplicates the composed text on Android (stale
            // mostRecentEventCount), so native stays uncontrolled; the
            // sheet unmounts on close, so each open starts empty.
            value={isWeb ? customDraft : undefined}
            onChangeText={setCustomDraft}
            maxLength={AGENT_PROTOCOL_LIMITS.topicLength}
            placeholder={component.freeTextPlaceholder}
            returnKeyType="done"
            onSubmitEditing={saveCustomInput}
          />
        </ActionSheet.FormBlock>
        <ActionSheet.FormBlock>
          <Button
            preset="primary"
            label="Save"
            centered
            onPress={saveCustomInput}
          />
        </ActionSheet.FormBlock>
      </ActionSheet.Content>
    </ActionSheet>
  ) : null;
}
