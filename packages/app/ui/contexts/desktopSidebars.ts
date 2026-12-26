import {
  DESKTOP_SIDEBAR_WIDTH,
  DESKTOP_TOPLEVEL_SIDEBAR_WIDTH,
} from '@tloncorp/ui';
import { createContext, useContext } from 'react';

const DesktopSidebarsWidthContext = createContext(
  DESKTOP_TOPLEVEL_SIDEBAR_WIDTH + DESKTOP_SIDEBAR_WIDTH
);

/** How much of a wide window the sidebars around this screen take. */
export const useDesktopSidebarsWidth = () =>
  useContext(DesktopSidebarsWidthContext);

export const DesktopSidebarsWidthProvider =
  DesktopSidebarsWidthContext.Provider;

/**
 * The workspace whose visitor reopened the chat list over it. Opening a
 * workspace closes the list, so it is open only for the one it was asked for in.
 */
const ReopenedChatListContext = createContext<{
  reopenedFor: string | null;
  setReopenedFor: (groupId: string | null) => void;
}>({ reopenedFor: null, setReopenedFor: () => {} });

export const useReopenedChatList = () => useContext(ReopenedChatListContext);

export const ReopenedChatListProvider = ReopenedChatListContext.Provider;
