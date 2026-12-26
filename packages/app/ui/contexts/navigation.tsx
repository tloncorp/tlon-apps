import * as db from '@tloncorp/shared/db';
import { createContext, useContext, useMemo } from 'react';
import { Linking } from 'react-native';

type State = {
  onPressRef?: (channel: db.Channel, post: db.Post) => void;
  onPressGroupRef?: (group: db.Group) => void;
  onPressChannelRef?: (channel: db.Channel) => void;
  onPressGoToDm?: (participants: string[]) => void;
  onGoToUserProfile?: (userId: string) => void;
  onGoToGroupSettings?: () => void;
  openExternalLink: (url: string) => Promise<void>;
  focusedChannelId?: string;
  focusedGroupId?: string;
};

type ContextValue = State;

const Context = createContext<ContextValue>({
  onPressRef: () => {
    console.log(`onPressRef called, but missing from context`);
  },
  onPressGroupRef: () => {
    console.log(`onPressGroupRef called, but missing from context`);
  },
  onPressGoToDm: () => {
    console.log(`onPressGoToDm called, but missing from context`);
  },
  onGoToUserProfile: () => {
    console.log(`onGoToUserProfile called, but missing from context`);
  },
  onGoToGroupSettings: () => {
    console.log(`onGoToGroupSettings called, but missing from context`);
  },
  openExternalLink: (url) => Linking.openURL(url),
});

export const useNavigation = () => {
  const context = useContext(Context);
  if (!context) {
    throw new Error(
      'Must call `useNavigation` within an `NavigationProvider` component.'
    );
  }
  return context;
};

export const NavigationProvider = ({
  children,
  onPressRef,
  onPressGroupRef,
  onPressChannelRef,
  onPressGoToDm,
  onGoToUserProfile,
  onGoToGroupSettings,
  focusedChannelId,
  focusedGroupId,
}: {
  children: React.ReactNode;
  onPressRef?: (channel: db.Channel, post: db.Post) => void;
  onPressGroupRef?: (group: db.Group) => void;
  onPressChannelRef?: (channel: db.Channel) => void;
  onPressGoToDm?: (participants: string[]) => void;
  onGoToUserProfile?: (userId: string) => void;
  onGoToGroupSettings?: () => void;
  focusedChannelId?: string;
  focusedGroupId?: string;
}) => {
  const value = useMemo(
    () => ({
      onPressRef,
      onPressGroupRef,
      onPressChannelRef,
      onPressGoToDm,
      onGoToUserProfile,
      onGoToGroupSettings,
      openExternalLink: (url: string) => {
        return Linking.openURL(url);
      },
      focusedChannelId,
      focusedGroupId,
    }),
    [
      onPressRef,
      onPressGroupRef,
      onPressChannelRef,
      onPressGoToDm,
      onGoToUserProfile,
      onGoToGroupSettings,
      focusedChannelId,
      focusedGroupId,
    ]
  );
  return <Context.Provider value={value}>{children}</Context.Provider>;
};
