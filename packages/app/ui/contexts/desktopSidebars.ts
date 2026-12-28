import {
  DESKTOP_SIDEBAR_WIDTH,
  DESKTOP_TOPLEVEL_SIDEBAR_WIDTH,
} from '@tloncorp/ui';
import { createContext, useContext } from 'react';

import { DesktopTitleBarContext } from '../../navigation/desktop/titleBar';

const DesktopSidebarsWidthContext = createContext(DESKTOP_SIDEBAR_WIDTH);

/** How much of a wide window the sidebars around this screen take. */
export function useDesktopSidebarsWidth() {
  const titleBar = useContext(DesktopTitleBarContext);
  const sidebarsWidth = useContext(DesktopSidebarsWidthContext);
  // The desktop title bar replaces the top-level rail.
  return sidebarsWidth + (titleBar ? 0 : DESKTOP_TOPLEVEL_SIDEBAR_WIDTH);
}

/** The sidebars inside a tab, without the top-level rail. */
export const DesktopSidebarsWidthProvider =
  DesktopSidebarsWidthContext.Provider;
