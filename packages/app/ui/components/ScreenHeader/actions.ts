import type { ReactNode } from 'react';

import screenHeaderIcons from './icons.json';

/** Action declarations shared by content and native header renderers. */

export type ScreenHeaderIconName = keyof typeof screenHeaderIcons;

interface BaseAction {
  /** Stable identity for the action; also the default testID. */
  id: string;
  /** Excluded from every platform representation when false. */
  visible?: boolean;
  testID?: string;
}

export interface ScreenHeaderIconAction extends BaseAction {
  icon: ScreenHeaderIconName;
  label: string;
  onPress?: () => void;
  disabled?: boolean;
  /** Theme token (`$positiveActionText`) or raw color. */
  tint?: string;
  /** React-rendered header highlight behind the icon. */
  backgroundTint?: string;
  /** Count drawn on the icon, or blank for a dot; omit for none. */
  badge?: number | string;
  /** Badge color; the tint by default. */
  badgeTint?: string;
  /** Drawn around a dot; what is behind the icon. */
  badgeRing?: string;
}

export interface ScreenHeaderTextAction extends BaseAction {
  text: string;
  onPress?: () => void;
  disabled?: boolean;
  tint?: string;
  /**
   * iOS only: the screen's confirming action, such as Save, or the Done that
   * ends editing, filled with the tint as iOS 26 draws its prominent bar
   * buttons. Android and web keep tinted text, Material's form for it.
   */
  prominent?: boolean;
}

export interface ScreenHeaderMenuActionItem {
  id: string;
  label: string;
  destructive?: boolean;
  onPress: () => void;
}

export interface ScreenHeaderMenuAction extends BaseAction {
  icon: ScreenHeaderIconName;
  label: string;
  items: ScreenHeaderMenuActionItem[];
}

export type ScreenHeaderAction =
  | ScreenHeaderIconAction
  | ScreenHeaderTextAction
  | ScreenHeaderMenuAction;

export type ScreenHeaderActionPresentation =
  | Omit<ScreenHeaderIconAction, 'onPress' | 'visible'>
  | Omit<ScreenHeaderTextAction, 'onPress' | 'visible'>
  | (Omit<ScreenHeaderMenuAction, 'items' | 'visible'> & {
      items: Omit<ScreenHeaderMenuActionItem, 'onPress'>[];
    });

export interface UseNativeHeaderOptions {
  enabled: boolean;
  /** Keeps the header from installing while another has its place. */
  paused?: boolean;
  title: string;
  titleElement: ReactNode;
  usesCustomTitle: boolean;
  backgroundColor?: string;
  left: ScreenHeaderAction[];
  right: ScreenHeaderAction[];
}

export function visibleScreenHeaderActions(actions: ScreenHeaderAction[]) {
  return actions.filter((action) => action.visible !== false);
}

/**
 * Native header options are installed less often than React callbacks change.
 * Keep the installed wrappers stable while always dispatching to current data.
 */
export function attachLatestScreenHeaderActionCallbacks(
  presentation: ScreenHeaderActionPresentation[],
  actionsRef: { current: ScreenHeaderAction[] }
): ScreenHeaderAction[] {
  return presentation.map((action) => {
    if ('items' in action) {
      const actionId = action.id;
      return {
        ...action,
        items: action.items.map((item) => {
          const itemId = item.id;
          return {
            ...item,
            onPress: () => {
              const latestAction = actionsRef.current.find(
                (candidate) => candidate.id === actionId && 'items' in candidate
              );
              if (latestAction && 'items' in latestAction) {
                latestAction.items
                  .find((candidate) => candidate.id === itemId)
                  ?.onPress();
              }
            },
          };
        }),
      };
    }

    const actionId = action.id;
    return {
      ...action,
      onPress: () => {
        const latestAction = actionsRef.current.find(
          (candidate) => candidate.id === actionId && !('items' in candidate)
        );
        if (
          latestAction &&
          !('items' in latestAction) &&
          !latestAction.disabled
        ) {
          latestAction.onPress?.();
        }
      },
    };
  });
}

/** Serializable state shared by native and React header renderers. */
export function getScreenHeaderActionPresentation(
  actions: ScreenHeaderAction[],
  resolveColor: (color: string | undefined) => string | undefined
): ScreenHeaderActionPresentation[] {
  return visibleScreenHeaderActions(actions).map((action) => {
    if ('items' in action) {
      return {
        id: action.id,
        icon: action.icon,
        label: action.label,
        testID: action.testID,
        items: action.items.map(({ id, label, destructive }) => ({
          id,
          label,
          destructive,
        })),
      };
    }

    if ('text' in action) {
      return {
        id: action.id,
        text: action.text,
        disabled: action.disabled,
        tint: resolveColor(action.tint),
        prominent: action.prominent,
        testID: action.testID,
      };
    }

    return {
      id: action.id,
      icon: action.icon,
      label: action.label,
      disabled: action.disabled,
      tint: resolveColor(action.tint),
      backgroundTint: resolveColor(action.backgroundTint),
      badge: action.badge,
      badgeTint: resolveColor(action.badgeTint),
      badgeRing: resolveColor(action.badgeRing),
      testID: action.testID,
    };
  });
}
