import * as db from '@tloncorp/shared/db';
import { ReactNode, createContext, useContext } from 'react';

import type { IndexedActivity } from '../components/Channel/useConversationComputingState';

type ChannelState = {
  channel: db.Channel;
  ownedBotShips?: string[];
  inspectThinking?: () => void;
} | null;

const Context = createContext<ChannelState>(null);
// Updating the live count should not rerender every post reading the channel.
const Activity = createContext<IndexedActivity | undefined>(undefined);

export function useChannelActivity(channelId: string, threadId?: string) {
  const index = useContext(Activity);
  return index?.channelId === channelId && index.threadId === threadId
    ? index
    : undefined;
}

export const useChannelContext = () => {
  const context = useContext(Context);

  if (!context) {
    throw new Error(
      'Must call `useChannelContext` within a `ChannelProvider` component.'
    );
  }

  return context.channel;
};

// Only a channel or thread provides the action to open a bot run.
export const useChannelBotShips = () => useContext(Context)?.ownedBotShips;

// A presence row can expose the owner inspector affordance. Only the
// owner read model behind that inspector can authorize or identify a run.
export const useThinkingAction = () => useContext(Context)?.inspectThinking;

export const useOptionalChannelContext = () => {
  return useContext(Context)?.channel ?? null;
};

export const ChannelProvider = ({
  children,
  value,
  activity,
}: {
  children: ReactNode;
  value: ChannelState;
  activity?: IndexedActivity;
}) => {
  return (
    <Context.Provider value={value}>
      <Activity.Provider value={activity}>{children}</Activity.Provider>
    </Context.Provider>
  );
};
