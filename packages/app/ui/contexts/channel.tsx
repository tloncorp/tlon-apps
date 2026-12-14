import * as db from '@tloncorp/shared/db';
import { ReactNode, createContext, useContext } from 'react';

type ChannelState = {
  channel: db.Channel;
  ownedBotShips?: string[];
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
