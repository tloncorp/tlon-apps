import { NavigationContext } from '@react-navigation/native';
import type * as db from '@tloncorp/shared/db';
import { LoadingSpinner, Text } from '@tloncorp/ui';
import { useContext } from 'react';
import { View, YStack } from 'tamagui';

import {
  useShownTabBarPins,
  useTabBarPinState,
  useTabBarPinToggle,
} from '../../hooks/useTabBarPins';
import { PINNED_TABS } from '../../navigation/topLevelTabs';
import { useInstalledNavigationOptions } from '../../navigation/useInstalledNavigationOptions';
import { Button } from '../../ui';
import ChannelScreen from './ChannelScreen';

type Props = {
  route: {
    key: string;
    name: string;
    /** A post to jump to, or a draft to start, in the channel shown. */
    params?: { selectedPostId?: string | null; startDraft?: boolean };
  };
  navigation: unknown;
};

/**
 * A group or channel pinned to the tab bar: the channel itself, or the group's
 * main chat. The tab reads its pin from settings, so changing the pin swaps
 * the channel shown without moving the tab.
 */
export function PinnedTabScreen({ route, navigation }: Props) {
  const slot = (PINNED_TABS as readonly string[]).indexOf(route.name);
  const pins = useShownTabBarPins();
  const pinId = pins[slot];
  const { target, isGone } = useTabBarPinState(pinId);
  const channelId = target?.openChannelId;
  // Tabs share one native header, which chats and notebooks fill in. A
  // gallery, bulletin or bucket draws its own, and a tab with nothing open
  // yet has none, so the shared one has to go or the last tab's stays over it.
  const channelType =
    target?.channel?.type ??
    target?.group?.channels?.find((channel) => channel.id === channelId)?.type;
  useInstalledNavigationOptions(
    useContext(NavigationContext),
    hiddenHeader,
    !channelType || !fillsNativeHeader(channelType)
  );

  if (isGone || (target && !channelId)) {
    return (
      <NothingToOpen
        pinId={pinId}
        message={
          isGone
            ? 'What was pinned here is gone.'
            : 'This workspace has nothing to open yet.'
        }
      />
    );
  }

  if (!channelId) {
    return (
      <View flex={1} alignItems="center" justifyContent="center">
        <LoadingSpinner />
      </View>
    );
  }

  return (
    <ChannelScreen
      key={channelId}
      route={
        {
          ...route,
          params: {
            ...route.params,
            channelId,
            groupId: target.group?.id,
          },
        } as Parameters<typeof ChannelScreen>[0]['route']
      }
      navigation={
        navigation as Parameters<typeof ChannelScreen>[0]['navigation']
      }
    />
  );
}

/** A dead tab still holds a slot, so it offers its own way out. */
function NothingToOpen({
  pinId,
  message,
}: {
  pinId: string | undefined;
  message: string;
}) {
  const remove = useTabBarPinToggle(pinId, { title: 'this' });
  return (
    <YStack
      flex={1}
      alignItems="center"
      justifyContent="center"
      gap="$l"
      padding="$2xl"
      testID="PinnedTabGone"
    >
      <Text size="$body" color="$secondaryText" textAlign="center">
        {message}
      </Text>
      {remove ? (
        <Button
          preset="secondary"
          label={remove.title}
          onPress={remove.action}
        />
      ) : null}
    </YStack>
  );
}

const hiddenHeader = { headerShown: false };

/** The channel kinds whose screen fills the shared native header. */
function fillsNativeHeader(type: db.ChannelType) {
  return (
    type === 'chat' || type === 'dm' || type === 'groupDm' || type === 'notes'
  );
}
