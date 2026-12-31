import type {
  SlashCommandArgumentCandidate,
  SlashCommandArgumentCompletion,
  SlashCommandOption,
} from '@tloncorp/shared/domain';
import React, { PropsWithRef } from 'react';
import { Platform, Pressable } from 'react-native';
import { Portal, View, YStack } from 'tamagui';

import { useIsWindowNarrow } from '../Emoji';
import SlashCommandPopup, {
  type SlashCommandController,
} from '../SlashCommandPopup';
import { useInputPopupBottomOffset } from './useInputPopupBottomOffset';

function InputSlashCommandPopupInternal(
  {
    containerHeight,
    inputBarHeight,
    isSlashCommandModeActive,
    options,
    query,
    argument,
    argumentCommand,
    onSelectSlashCommand,
    onSelectArgument,
    onDismiss,
  }: PropsWithRef<{
    containerHeight: number;
    // Measured height of the actual input bar, used to stop the mobile
    // dismiss backdrop above a multi-line composer. Falls back to
    // containerHeight (static) when unavailable.
    inputBarHeight?: number;
    isSlashCommandModeActive: boolean;
    options: SlashCommandOption[];
    // What is typed after the slash.
    query: string;
    argument?: SlashCommandArgumentCompletion | null;
    argumentCommand?: SlashCommandOption | null;
    onSelectSlashCommand: (option: SlashCommandOption) => void;
    onSelectArgument?: (candidate: SlashCommandArgumentCandidate) => void;
    onDismiss?: () => void;
  }>,
  ref: React.ForwardedRef<SlashCommandController>
) {
  const isNarrow = useIsWindowNarrow();
  const { bottomOffset, backdropBottom } = useInputPopupBottomOffset(
    containerHeight,
    inputBarHeight
  );
  const isMobile = Platform.OS !== 'web';

  const shownArgument = argument && onSelectArgument ? argument : null;
  const hasContent = shownArgument
    ? shownArgument.candidates.length > 0 ||
      !!shownArgument.help ||
      !!shownArgument.freeKind ||
      shownArgument.loading
    : options.length > 0;
  if (!isSlashCommandModeActive || !hasContent) {
    return null;
  }

  // Match the native mention-popup path: render in a Portal so Android
  // ancestor clipping cannot hide the list and taps outside can dismiss it.
  if (isMobile) {
    return (
      <Portal>
        {onDismiss ? (
          <Pressable
            onPress={onDismiss}
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              bottom: backdropBottom,
            }}
          />
        ) : null}
        <View
          position="absolute"
          bottom={bottomOffset}
          left={0}
          right={0}
          alignItems="center"
          pointerEvents="box-none"
        >
          <View
            width="90%"
            maxWidth={isNarrow ? undefined : 500}
            pointerEvents="box-none"
          >
            <SlashCommandPopup
              onPress={onSelectSlashCommand}
              options={options}
              query={query}
              argument={shownArgument}
              argumentCommand={argumentCommand}
              onPressArgument={onSelectArgument}
              ref={ref}
            />
          </View>
        </View>
      </Portal>
    );
  }

  return (
    <YStack
      position="absolute"
      bottom={containerHeight + 24}
      zIndex={15}
      width="90%"
      maxWidth={isNarrow ? 'unset' : 500}
    >
      <View position="relative" top={0} left={8}>
        <SlashCommandPopup
          onPress={onSelectSlashCommand}
          options={options}
          query={query}
          argument={shownArgument}
          argumentCommand={argumentCommand}
          onPressArgument={onSelectArgument}
          ref={ref}
        />
      </View>
    </YStack>
  );
}

const InputSlashCommandPopup = React.forwardRef(InputSlashCommandPopupInternal);
export default InputSlashCommandPopup;
