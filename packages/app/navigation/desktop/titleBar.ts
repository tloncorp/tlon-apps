import { DESKTOP_SIDEBAR_WIDTH } from '@tloncorp/ui';
import { createContext, type ComponentType, type RefObject } from 'react';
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

/** The open workspace's sidebar: the whole list, or a rail of icons. */
export type WorkspaceSidebar = { expanded: boolean; toggle: () => void };

// The desktop shell hosts the controls, but their navigation and sheet
// providers live inside the drawer.
export const DesktopTitleBarContext = createContext<{
  Navigation: ComponentType<DesktopNavigation>;
  createChatButton: RefObject<HTMLButtonElement | null>;
  /** Set while a workspace is open: the sidebar button expands its rail. */
  setWorkspaceSidebar: (sidebar: WorkspaceSidebar | null) => void;
} | null>(null);

export function useDesktopSidebarStyle() {
  const theme = useTheme();
  return {
    width: DESKTOP_SIDEBAR_WIDTH,
    backgroundColor: getVariableValue(theme.background),
    borderRightColor: getVariableValue(theme.border),
  } as const;
}
