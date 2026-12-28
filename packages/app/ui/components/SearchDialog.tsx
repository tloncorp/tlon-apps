import type { KeyboardEvent, PropsWithChildren } from 'react';
import type { KeyDownEvent } from 'react-native';
import { Dialog, VisuallyHidden } from 'tamagui';

import { useDialogFocus } from './useDialogFocus';

export function SearchDialog({
  title,
  maxWidth,
  testID,
  onOpenChange,
  children,
}: PropsWithChildren<{
  title: string;
  maxWidth: number;
  testID?: string;
  onOpenChange: (open: boolean) => void;
}>) {
  const focus = useDialogFocus();
  return (
    <Dialog open modal onOpenChange={onOpenChange}>
      <Dialog.Portal render="div" aria-modal={undefined}>
        <Dialog.Overlay
          backgroundColor="rgba(0, 0, 0, 0.5)"
          testID={testID ? `${testID}Scrim` : undefined}
        />
        {/* Delayed autofocus can move from an already active input to Close
            after typing starts, sending Enter to the wrong control. */}
        <Dialog.FocusScope
          focusOnIdle={false}
          onMountAutoFocus={focus.onOpenAutoFocus}
          onUnmountAutoFocus={focus.onCloseAutoFocus}
        >
          <Dialog.Content
            onKeyDown={(event: KeyboardEvent<HTMLElement> | KeyDownEvent) => {
              if ('key' in event && event.key === 'Escape') {
                event.preventDefault();
                onOpenChange(false);
              }
            }}
            testID={testID}
            aria-describedby={undefined}
            borderRadius="$l"
            backgroundColor="$background"
            padding="$l"
            width="90%"
            maxWidth={maxWidth}
            maxHeight="92%"
            gap="$l"
            borderWidth="$2xs"
            borderColor="$activeBorder"
            overflow="hidden"
          >
            <VisuallyHidden>
              <Dialog.Title>{title}</Dialog.Title>
            </VisuallyHidden>
            {children}
          </Dialog.Content>
        </Dialog.FocusScope>
      </Dialog.Portal>
    </Dialog>
  );
}
