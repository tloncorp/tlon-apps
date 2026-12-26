import { type MouseEvent, useCallback, useState } from 'react';
import { isWeb } from 'tamagui';

import {
  type DesktopMenuPosition,
  desktopMenuPosition,
} from '../../../platform/desktopMenu';
import { useChatOptions } from '../../contexts/chatOptions/useChatOptions';

export function useChatRowMenu(
  type: 'group' | 'channel',
  id: string,
  disabled: boolean
) {
  const { setChat } = useChatOptions(disabled);
  const [isHovered, setIsHovered] = useState(false);
  const [menu, setMenu] = useState<boolean | DesktopMenuPosition>(false);

  const handleHoverIn = useCallback(() => {
    if (isWeb) setIsHovered(true);
  }, []);
  const handleHoverOut = useCallback(() => {
    if (isWeb) setIsHovered(false);
  }, []);

  const handleContextMenu = useCallback(
    (event: MouseEvent<HTMLElement>) => {
      event.preventDefault();
      event.stopPropagation();
      setMenu(desktopMenuPosition(event.nativeEvent) ?? true);
      setChat({ type, id });
    },
    [id, type, setChat]
  );

  const handleOpenChange = useCallback(
    (open: boolean) => {
      setMenu(open);
      if (!open) {
        setChat(null);
        setIsHovered(false);
      }
    },
    [setChat]
  );

  return {
    onContextMenu: isWeb && !disabled ? handleContextMenu : undefined,
    isHovered,
    handleHoverIn,
    handleHoverOut,
    open: !!menu,
    contextMenu: typeof menu === 'object' ? menu : undefined,
    handleOpenChange,
  };
}
