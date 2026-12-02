import { LoadingSpinner, Text } from '@tloncorp/ui';
import { View, YStack } from 'tamagui';

import {
  useShownTabBarPins,
  useTabBarPinState,
  useTabBarPinToggle,
} from '../../hooks/useTabBarPins';
import { PINNED_TABS } from '../../navigation/topLevelTabs';
import { Button } from '../../ui';
import ChannelScreen from './ChannelScreen';

type Props = {
  route: { key: string; name: string };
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
          params: { channelId, groupId: target.group?.id },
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
