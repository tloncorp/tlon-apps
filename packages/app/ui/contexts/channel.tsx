import * as db from '@tloncorp/shared/db';
import { ReactNode, createContext, useContext } from 'react';

type ChannelState = {
  channel: db.Channel;
  ownedBotShips?: string[];
  inspectThinking?: () => void;
} | null;

const Context = createContext<ChannelState>(null);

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
}: {
  children: ReactNode;
  value: ChannelState;
}) => {
  return <Context.Provider value={value}>{children}</Context.Provider>;
};
