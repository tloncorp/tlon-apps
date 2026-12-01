import type * as db from '@tloncorp/shared/db';
import * as logic from '@tloncorp/shared/logic';
import { Icon, Pressable, Text } from '@tloncorp/ui';
import { Fragment } from 'react';
import { StyleSheet } from 'react-native';
import { View, XStack } from 'tamagui';

import { useProjectChannelMenu } from '../../../hooks/useProjectChannelMenu';
import { getChannelTypeIcon, useChannelTitle } from '../../utils';
import { HoldMenu } from '../HoldMenu';
import { PinnedBannerChrome } from './PinnedPostBanner';

/** What a channel needs to know about the project it is in. */
export interface ChannelProject {
  group: db.Group | null | undefined;
  isMainChat: boolean;
  pinnedChannels: db.Channel[];
  /** Absent where there is no side panel, as on desktop. */
  panel?: { onPress: () => void; hasUnreads: boolean };
  onPressPin: (channel: db.Channel) => void;
  onPressAddChannel?: () => void;
}

/** The channels pinned to a project's main chat, each an equal share. */
export function ProjectPinsBar({
  project,
  floating,
  floatingHeaderHeight,
}: {
  project: ChannelProject;
  floating: boolean;
  floatingHeaderHeight: number;
}) {
  const { group, pinnedChannels, panel, onPressPin } = project;
  const visible = logic.getVisibleProjectPins(pinnedChannels, !!panel);
  const hiddenCount = pinnedChannels.length - visible.length;

  return (
    <PinnedBannerChrome
      floating={floating}
      floatingHeaderHeight={floatingHeaderHeight}
      paddingHorizontal="$s"
    >
      <XStack flex={1} height="100%" alignItems="center" testID="ProjectPins">
        {visible.map((channel, index) => (
          <Fragment key={channel.id}>
            {index > 0 ? <PinDivider /> : null}
            <ProjectPin channel={channel} group={group} onPress={onPressPin} />
          </Fragment>
        ))}
        {panel && hiddenCount > 0 ? (
          <>
            <PinDivider />
            <Pressable
              onPress={panel.onPress}
              height="100%"
              paddingHorizontal="$l"
              justifyContent="center"
              accessibilityRole="button"
              accessibilityLabel={`${hiddenCount} more pinned ${
                hiddenCount === 1 ? 'channel' : 'channels'
              }`}
              testID="ProjectPinsMore"
            >
              <Text size="$label/m" color="$secondaryText">
                +{hiddenCount}
              </Text>
            </Pressable>
          </>
        ) : null}
      </XStack>
    </PinnedBannerChrome>
  );
}

function PinDivider() {
  return <View width={1} height={18} backgroundColor="$border" />;
}

function ProjectPin({
  channel,
  group,
  onPress,
}: {
  channel: db.Channel;
  group: db.Group | null | undefined;
  onPress: (channel: db.Channel) => void;
}) {
  const title = useChannelTitle(channel);
  const menuItems = useProjectChannelMenu({ channel, group, from: 'pin' });
  const hasUnreads = (channel.unread?.count ?? 0) > 0;
  const content = <ProjectPinContent channel={channel} />;

  return (
    <HoldMenu
      items={menuItems}
      align="center"
      gap={8}
      menuWidth={262}
      liftedInset={{ horizontal: 2, vertical: 4 }}
      liftedRadius={18}
      style={styles.pin}
      renderLifted={() => content}
    >
      {(openMenu) => (
        <Pressable
          onPress={() => onPress(channel)}
          onLongPress={openMenu}
          width="100%"
          height="100%"
          justifyContent="center"
          pressStyle={{ opacity: 0.6 }}
          accessibilityRole="button"
          accessibilityLabel={
            hasUnreads ? `${title ?? 'Channel'}, unread` : (title ?? 'Channel')
          }
          testID={`ProjectPin-${title}`}
        >
          {content}
        </Pressable>
      )}
    </HoldMenu>
  );
}

function ProjectPinContent({ channel }: { channel: db.Channel }) {
  const title = useChannelTitle(channel);
  const hasUnreads = (channel.unread?.count ?? 0) > 0;
  const notified = channel.unread?.notify ?? false;
  return (
    <XStack
      paddingHorizontal="$s"
      alignItems="center"
      justifyContent="center"
      gap="$s"
    >
      <View>
        <Icon
          type={getChannelTypeIcon(channel.type)}
          customSize={[16, 16]}
          color="$primaryText"
        />
        {hasUnreads ? (
          <View
            position="absolute"
            top={-3}
            right={-3}
            width={9}
            height={9}
            borderRadius={5}
            borderWidth={1.5}
            borderColor="$background"
            backgroundColor={notified ? '$positiveActionText' : '$tertiaryText'}
          />
        ) : null}
      </View>
      <Text
        size="$label/m"
        color="$primaryText"
        numberOfLines={1}
        ellipsizeMode="tail"
        flexShrink={1}
      >
        {title}
      </Text>
    </XStack>
  );
}

const styles = StyleSheet.create({
  pin: {
    flex: 1,
    minWidth: 0,
    height: '100%',
  },
});
