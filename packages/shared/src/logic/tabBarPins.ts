// Groups and channels a person pins to the phone's tab bar. The list is a
// personal setting, synced through %settings as `tabBarPins`. iOS shows five
// tabs; Workspaces, Activity and Settings take three, leaving two for pins,
// or one beside the bot's tab. A list saved when there was more room keeps
// its extra pins, past the slots shown.

export const MAX_TAB_BAR_PINS = 2;

/** How many pinned tabs fit beside the others. */
export function getTabBarPinSlots(hasBotTab: boolean) {
  return hasBotTab ? MAX_TAB_BAR_PINS - 1 : MAX_TAB_BAR_PINS;
}

/** A group's id is `~host/name`; a channel's starts with its kind. */
export function isGroupTabBarPin(id: string) {
  return id.startsWith('~');
}

export class TabBarFullError extends Error {
  constructor() {
    super('The tab bar is full.');
    this.name = 'TabBarFullError';
  }
}

/**
 * Pin to the end of the shown slots. When they are full, `replaceId` takes the
 * place of a shown pin; without one, it throws TabBarFullError. Pins past the
 * shown slots are kept, after the new one.
 */
export function withTabBarPin(
  pins: readonly string[],
  id: string,
  slots: number,
  replaceId?: string
): string[] {
  const rest = pins.filter((pin) => pin !== id);
  const shown = rest.slice(0, slots);
  const hidden = rest.slice(slots);
  if (replaceId && shown.includes(replaceId)) {
    return [...shown.map((pin) => (pin === replaceId ? id : pin)), ...hidden];
  }
  if (shown.length >= slots) {
    throw new TabBarFullError();
  }
  return [...shown, id, ...hidden];
}

/** Unpin, keeping every other pin, shown or not. */
export function withoutTabBarPin(pins: readonly string[], id: string) {
  return pins.filter((pin) => pin !== id);
}
