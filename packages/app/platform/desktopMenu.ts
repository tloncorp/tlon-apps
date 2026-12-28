import { isTauri } from '@tauri-apps/api/core';
import { LogicalPosition } from '@tauri-apps/api/dpi';
import { Menu, type MenuOptions } from '@tauri-apps/api/menu';
import { createDevLogger } from '@tloncorp/shared/debug';
import { useEffect, useRef } from 'react';

import type { Action, ActionGroup } from '../ui/components/ActionSheet';

const logger = createDevLogger('desktopMenu', false);

export type DesktopMenuPosition = LogicalPosition;

export function desktopMenuPosition(event: MouseEvent) {
  return isTauri()
    ? new LogicalPosition(event.clientX, event.clientY)
    : undefined;
}

type MenuGroup = {
  accent?: ActionGroup['accent'];
  actions: (Action & { submenu?: MenuGroup[] })[];
};

function menuItems(groups: MenuGroup[]) {
  const items: NonNullable<MenuOptions['items']> = [];
  for (const { actions, accent: groupAccent } of groups) {
    if (!actions.length) continue;
    if (items.length) items.push({ item: 'Separator' });
    for (const {
      title,
      action,
      disabled,
      accent,
      selected,
      submenu,
    } of actions) {
      // A single ampersand introduces a keyboard mnemonic on Windows and GTK.
      const text = title.replaceAll('&', '&&');
      const enabled = !disabled && (accent ?? groupAccent) !== 'disabled';
      if (submenu) {
        items.push({ text, enabled, items: menuItems(submenu) });
      } else {
        items.push({
          text,
          enabled: enabled && !!action,
          checked: selected,
          // Tauri passes the menu id. App callbacks expect no arguments.
          action: enabled && action ? () => action() : undefined,
        });
      }
    }
  }
  return items;
}

export async function showDesktopMenu(
  position: DesktopMenuPosition,
  groups: MenuGroup[]
) {
  const items = menuItems(groups);
  if (!items.length) return false;
  let menu: Menu | undefined;
  try {
    menu = await Menu.new({ items });
    await menu.popup(position);
    return true;
  } catch (error) {
    logger.trackError('Failed to open context menu', { error });
    return false;
  } finally {
    await menu?.close().catch((error) => {
      logger.trackError('Failed to release context menu', { error });
    });
  }
}

// Menus that need React data mount once it is ready. A live query refreshing
// that data while the OS menu is open must not present a second menu.
export function useDesktopMenu(
  position: DesktopMenuPosition | undefined,
  groups: MenuGroup[],
  onDismiss: (shown: boolean) => void
) {
  const presented = useRef<DesktopMenuPosition | null>(null);
  useEffect(() => {
    if (!position || presented.current === position) return;
    presented.current = position;
    void showDesktopMenu(position, groups).then(onDismiss);
  }, [position, groups, onDismiss]);
}
