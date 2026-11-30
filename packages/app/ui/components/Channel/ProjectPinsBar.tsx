import type * as db from '@tloncorp/shared/db';
import { Icon, Pressable, Text } from '@tloncorp/ui';
import { Fragment } from 'react';
import { View, XStack } from 'tamagui';

import { useChatOptions } from '../../contexts/chatOptions';
import { getChannelTypeIcon, useChannelTitle } from '../../utils';
import { PinnedBannerChrome } from './PinnedPostBanner';

const MAX_NARROW_PINS = 3;

/** What a channel needs to know about the project it is in. */
export interface ChannelProject {
  isMainChat: boolean;
  pinnedChannels: db.Channel[];
  /** Absent where there is no side panel, as on desktop. */
  panel?: { onPress: () => void; hasUnreads: boolean };
  onPressPin: (channel: db.Channel) => void;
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
  const { pinnedChannels, panel, onPressPin } = project;
  // The rest are in the panel. Without one there is room for them all.
  const visible = panel
    ? pinnedChannels.slice(0, MAX_NARROW_PINS)
    : pinnedChannels;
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
            <ProjectPin channel={channel} onPress={onPressPin} />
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
              accessibilityLabel={`${hiddenCount} more pinned channels`}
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
  onPress,
}: {
  channel: db.Channel;
  onPress: (channel: db.Channel) => void;
}) {
  const title = useChannelTitle(channel);
  const chatOptions = useChatOptions();
  const hasUnreads = (channel.unread?.count ?? 0) > 0;
  const notified = channel.unread?.notify ?? false;

  return (
    <Pressable
      onPress={() => onPress(channel)}
      onLongPress={() => chatOptions.open(channel.id, 'channel')}
      flex={1}
      minWidth={0}
      height="100%"
      paddingHorizontal="$s"
      flexDirection="row"
      alignItems="center"
      justifyContent="center"
      gap="$s"
      pressStyle={{ opacity: 0.6 }}
      accessibilityRole="button"
      accessibilityLabel={
        hasUnreads ? `${title ?? 'Channel'}, unread` : (title ?? 'Channel')
      }
      testID={`ProjectPin-${title}`}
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
            top={-2}
            right={-2}
            width={7}
            height={7}
            borderRadius={4}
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
    </Pressable>
  );
}
