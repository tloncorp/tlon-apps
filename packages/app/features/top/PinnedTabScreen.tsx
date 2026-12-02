import { LoadingSpinner } from '@tloncorp/ui';
import { View } from 'tamagui';

import {
  useShownTabBarPins,
  useTabBarPinTarget,
} from '../../hooks/useTabBarPins';
import { PINNED_TABS } from '../../navigation/topLevelTabs';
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
  const target = useTabBarPinTarget(pins[slot]);
  const channelId = target?.openChannelId;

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
