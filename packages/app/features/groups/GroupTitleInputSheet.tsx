import { useCallback, useState } from 'react';
import { View, YStack, getTokenValue } from 'tamagui';

import { ActionSheet, Button, TextInput, useIsWindowNarrow } from '../../ui';
import { useSheetBottomInset } from '../../ui/hooks/useSheetBottomInset';

interface GroupTitleInputSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmitTitle: (title: string) => void;
  title?: string;
  subtitle?: string;
  placeholder?: string;
  submitLabel?: string;
}

export function GroupTitleInputSheet({
  open,
  onOpenChange,
  onSubmitTitle,
  title: sheetTitle = 'Name your workspace',
  subtitle = 'Choose a name for your workspace',
  placeholder = 'Workspace name',
  submitLabel = 'Next',
}: GroupTitleInputSheetProps) {
  const bottom = useSheetBottomInset();
  const isWindowNarrow = useIsWindowNarrow();
  const [title, setTitle] = useState('');

  const handleNext = useCallback(() => {
    if (title.trim()) {
      onSubmitTitle(title.trim());
      setTitle('');
    }
  }, [title, onSubmitTitle]);

  const handleOpenChange = useCallback(
    (newOpen: boolean) => {
      if (!newOpen) {
        setTitle('');
      }
      onOpenChange(newOpen);
    },
    [onOpenChange]
  );

  const header = (
    <ActionSheet.SimpleHeader title={sheetTitle} subtitle={subtitle} />
  );

  const input = (
    <TextInput
      placeholder={placeholder}
      value={title}
      onChangeText={setTitle}
      autoFocus={!isWindowNarrow}
      onSubmitEditing={handleNext}
      returnKeyType="next"
    />
  );

  const nextButton = (
    <Button
      preset="primary"
      disabled={!title.trim()}
      onPress={handleNext}
      label={submitLabel}
      centered
    />
  );

  const content = isWindowNarrow ? (
    <YStack gap="$l">
      {header}
      <YStack paddingHorizontal="$xl">{input}</YStack>
      <YStack
        padding="$xl"
        paddingTop="$2xl"
        paddingBottom={bottom + getTokenValue('$xl', 'size')}
      >
        {nextButton}
      </YStack>
    </YStack>
  ) : (
    <YStack gap="$l">
      {header}
      <YStack gap="$l" paddingHorizontal="$xl">
        {input}
      </YStack>
      <YStack paddingHorizontal="$xl" paddingTop="$l">
        {nextButton}
      </YStack>
    </YStack>
  );

  const actionSheetProps = isWindowNarrow
    ? { modal: true }
    : {
        mode: 'dialog' as const,
        closeButton: true,
        dialogContentProps: { width: 600 },
      };

  return (
    <ActionSheet
      open={open}
      onOpenChange={handleOpenChange}
      {...actionSheetProps}
    >
      {isWindowNarrow ? content : <View padding="$m">{content}</View>}
    </ActionSheet>
  );
}
