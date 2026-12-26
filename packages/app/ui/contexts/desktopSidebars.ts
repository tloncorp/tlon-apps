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
