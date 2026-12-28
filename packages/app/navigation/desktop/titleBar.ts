import { DESKTOP_SIDEBAR_WIDTH } from '@tloncorp/ui';
import {
  createContext,
  useContext,
  type ComponentType,
  type RefObject,
} from 'react';
import { getVariableValue, useTheme } from 'tamagui';

import type { RootDrawerParamList } from '../types';

export type DesktopNavigation = {
  activeTab: keyof RootDrawerParamList;
  userId: string;
  botId?: string;
  botUnread: boolean;
  activityUnread: boolean;
  onSelectTab: (tab: keyof RootDrawerParamList) => void;
  onInvite: () => void;
  onSearch: () => void;
  onQuickJump: () => void;
};

// The desktop shell hosts the controls, but their navigation and sheet
// providers live inside the drawer.
export const DesktopTitleBarContext = createContext<{
  Navigation: ComponentType<DesktopNavigation>;
  createChatButton: RefObject<HTMLButtonElement | null>;
  sidebarVisible: boolean;
  setSidebarVisible: (visible: boolean) => void;
} | null>(null);

export function useDesktopSidebarStyle() {
  const titleBar = useContext(DesktopTitleBarContext);
  const theme = useTheme();
  return {
    width: DESKTOP_SIDEBAR_WIDTH,
    display: titleBar?.sidebarVisible === false ? 'none' : 'flex',
    backgroundColor: getVariableValue(theme.background),
    borderRightColor: getVariableValue(theme.border),
  } as const;
}
