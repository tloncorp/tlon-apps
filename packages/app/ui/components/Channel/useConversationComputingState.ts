import {
  type ComputingToolCall,
  type PresenceStatus,
  getComputingStatusText,
  parseComputingStatus,
} from '@tloncorp/api';
import { useConversationPresence } from '@tloncorp/shared';
import { useMemo } from 'react';

import { useCalm, useContactIndex } from '../../contexts/appDataContext';
import { resolveContactNameProps } from '../contactNameResolver';

export type ShipComputingState = {
  ship: string;
  /** An aggregate row whose work is entirely inside replies. */
  inThread?: boolean;
  /** Public threads in this presence update. Null denotes the main chat. */
  surfaces?: (string | null)[];
  label: string;
  /** Tool calls to list beside the label; one that repeats it is dropped. */
  toolCalls: ComputingToolCall[];
  /** Every tool call the bot reports, for motion that follows its work. */
  activeToolCalls: ComputingToolCall[];
};

export type ConversationComputingState = {
  ships: ShipComputingState[];
  label: string;
  toolCalls: ComputingToolCall[];
  activeToolCalls: ComputingToolCall[];
};

/** What one presence entry says a bot is doing, or null if it isn't working. */
export function readComputingStatus(
  status: PresenceStatus,
  threadId?: string
): ShipComputingState | null {
  if (status.key.topic !== 'computing') {
    return null;
  }

  const parsedStatus = parseComputingStatus(status.display.blob);
  if (parsedStatus && !parsedStatus.thinking) {
    return null;
  }

  const threads = parsedStatus?.threads;
  const selected = threadId
    ? threads?.find((row) => row.parentId === threadId)
    : null;
  if (threads && (!threads.length || (threadId && !selected))) return null;
  // Only use tools from this thread. The conversation aggregates the
  // moon once, even if it is working in several threads at the same time.
  const activeToolCalls = selected?.toolCalls ?? parsedStatus?.toolCalls ?? [];
  const inThread =
    !!threads && !threadId && threads.every((row) => row.parentId !== null);
  const label =
    (!selected && status.display.text?.trim()) ||
    (parsedStatus
      ? getComputingStatusText({ thinking: true, toolCalls: activeToolCalls })
      : null) ||
    'Thinking...';
  const toolCalls = activeToolCalls.filter((toolCall) => {
    return activeToolCalls.length > 1 || toolCall.label !== label;
  });

  return {
    ship: status.key.ship,
    label,
    toolCalls,
    activeToolCalls,
    ...(inThread ? { inThread } : {}),
    ...(threads ? { surfaces: threads.map((row) => row.parentId) } : {}),
  };
}

// Match run history to live presence. A bot can have many runs, and
// two bots can share a display name. Only distinct ships need disambiguation.
export function botDisplayNames(
  ships: string[],
  contacts: ReturnType<typeof useContactIndex>,
  calmDisableNicknames: boolean
) {
  const byName = new Map<string, string>();
  const ambiguous = new Set<string>();
  const names = ships.map((ship) => {
    const name =
      resolveContactNameProps({
        contact: contacts?.[ship] ?? null,
        contactId: ship,
        calmDisableNicknames,
      }).children || ship;
    const key = name.trim().normalize().toLowerCase();
    const previous = byName.get(key);
    if (previous && previous !== ship) ambiguous.add(key);
    byName.set(key, ship);
    return { name, key, ship };
  });
  return names.map(({ name, key, ship }) => (ambiguous.has(key) ? ship : name));
}

export function thinkingLabel(
  ships: ShipComputingState[],
  names: string[],
  isChat: boolean
) {
  const [first, second] = names;
  const thread = ships.every((s) => s.inThread)
    ? ships.length === 1
      ? ' in a thread'
      : ' in threads'
    : '';
  if (ships.length === 1) {
    const text = ships[0].label;
    if (text === 'Thinking...' || text === 'Thinking…') {
      return isChat
        ? `${first} is thinking${thread}...`
        : `Thinking${thread}...`;
    }
    return isChat ? `${first} · ${text}${thread}` : `${text}${thread}`;
  }
  const who =
    names.length === 2
      ? `${first} and ${second}`
      : names.length === 3
        ? `${first}, ${second} and ${names[2]}`
        : `${first}, ${second} and ${names.length - 2} others`;
  return `${who} are thinking${thread}...`;
}

export type IndexedActivity = {
  channelId: string;
  threadId?: string;
  local: string[];
  active: Map<string, Set<string | null>>;
};

// One indicator per moon, even when a chat and several threads are busy.
// A presence packet may lead or trail the run index. Never attach an old
// thread's tool label to newly confirmed work on a different surface.
export function indexedComputingShips(
  presence: ShipComputingState[],
  { local, active, threadId }: IndexedActivity
) {
  const ships = presence.filter((item) => !local.includes(item.ship));
  for (const [ship, surfaces] of active) {
    const state = presence.find((item) => item.ship === ship);
    if (
      state &&
      (threadId ||
        (state.surfaces?.length === surfaces.size &&
          state.surfaces.every((id) => surfaces.has(id))))
    ) {
      ships.push(state);
    } else {
      ships.push({
        ship,
        label: 'Thinking...',
        activeToolCalls: [],
        toolCalls: [],
        inThread: !threadId && !surfaces.has(null),
      });
    }
  }
  return ships;
}

export function useConversationComputingState(
  conversationId: string,
  threadId?: string,
  index?: IndexedActivity
) {
  const presenceStates = useConversationPresence(conversationId);
  const contactIndex = useContactIndex();
  const calm = useCalm();

  return useMemo<ConversationComputingState | null>(() => {
    const present: ShipComputingState[] = [];

    for (const status of presenceStates) {
      const shipState = readComputingStatus(status, threadId);
      if (shipState) {
        present.push(shipState);
      }
    }

    const ships = index ? indexedComputingShips(present, index) : present;
    if (ships.length === 0) {
      return null;
    }

    // Sort by ship (not timing.since) so heartbeat re-publishes don't reorder.
    ships.sort((left, right) => left.ship.localeCompare(right.ship));

    const names = botDisplayNames(
      ships.map(({ ship }) => ship),
      contactIndex,
      calm.disableNicknames
    );
    return {
      ships,
      label: thinkingLabel(ships, names, conversationId.startsWith('chat/')),
      toolCalls: ships.length === 1 ? ships[0].toolCalls : [],
      activeToolCalls: ships.flatMap((ship) => ship.activeToolCalls),
    };
  }, [
    presenceStates,
    contactIndex,
    calm.disableNicknames,
    conversationId,
    threadId,
    index,
  ]);
}
