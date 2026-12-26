import { useCallback, useEffect, useRef, useState } from 'react';
import { TamaguiWebElement, isWeb } from 'tamagui';

import { useChatOptions } from '../../contexts/chatOptions/useChatOptions';

/**
 * A sidebar row's options menu on web: it opens on right-click, and from the
 * overflow button that shows while the row is hovered or its menu is open.
 */
export function useRowOptionsMenu({
  type,
  id,
  disabled,
}: {
  type: 'group' | 'channel';
  id: string;
  disabled: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const { setChat } = useChatOptions(disabled);
  const containerRef = useRef<TamaguiWebElement>(null);

  const onMouseEnter = useCallback(() => {
    if (isWeb) {
      setIsHovered(true);
    }
  }, []);

  const onMouseLeave = useCallback(() => {
    if (isWeb) {
      setIsHovered(false);
    }
  }, []);

  useEffect(() => {
    if (isWeb && !disabled && containerRef.current) {
      const handleContextMenu = (e: MouseEvent) => {
        e.preventDefault();
        setOpen(true);
        setChat({ type, id });
      };

      const element = containerRef.current;
      element.addEventListener('contextmenu', handleContextMenu);

      return () => {
        element.removeEventListener('contextmenu', handleContextMenu);
      };
    }
  }, [disabled, id, setChat, type]);

  const onOpenChange = useCallback(
    (isOpen: boolean) => {
      setOpen(isOpen);
      if (!isOpen) {
        setChat(null);
        setIsHovered(false);
      }
    },
    [setChat]
  );

  return {
    containerRef,
    open,
    onOpenChange,
    isHovered,
    showTrigger: isWeb && !disabled && (isHovered || open),
    hoverHandlers: { onMouseEnter, onMouseLeave },
  };
}
