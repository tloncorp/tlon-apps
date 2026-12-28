import {
  DESKTOP_SIDEBAR_WIDTH,
  DESKTOP_TOPLEVEL_SIDEBAR_WIDTH,
} from '@tloncorp/ui';
import { createContext, useContext } from 'react';

import { DesktopTitleBarContext } from '../../navigation/desktop/titleBar';

const DesktopSidebarsWidthContext = createContext<number | null>(null);

/** How much of a wide window the sidebars around this screen take. */
export function useDesktopSidebarsWidth() {
  const titleBar = useContext(DesktopTitleBarContext);
  const defaultWidth =
    titleBar?.sidebarVisible === false ? 0 : DESKTOP_SIDEBAR_WIDTH;
  const sidebarsWidth = useContext(DesktopSidebarsWidthContext) ?? defaultWidth;
  // The desktop title bar replaces the top-level rail.
  return sidebarsWidth + (titleBar ? 0 : DESKTOP_TOPLEVEL_SIDEBAR_WIDTH);
}

/** The sidebars inside a tab, without the top-level rail. */
export const DesktopSidebarsWidthProvider =
  DesktopSidebarsWidthContext.Provider;
