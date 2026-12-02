import type * as db from '@tloncorp/shared/db';
import * as logic from '@tloncorp/shared/logic';
import { Icon, Pressable, Text } from '@tloncorp/ui';
import { StyleSheet } from 'react-native';
import { useKeyboardState } from 'react-native-keyboard-controller';
import { View, XStack } from 'tamagui';

import { useProjectChannelMenu } from '../../../hooks/useProjectChannelMenu';
import { getChannelTypeIcon, useChannelTitle } from '../../utils';
import { HoldMenu } from '../HoldMenu';

/** What a channel needs to know about its workspace. */
export interface ChannelProject {
  group: db.Group | null | undefined;
  isMainChat: boolean;
  /** The main chat's bar: pins, then channels picked when it opened. */
  barChannels: db.Channel[];
  /** Absent where there is no side panel, as on desktop. */
  panel?: { onPress: () => void; hasUnreads: boolean };
  onPressPin: (channel: db.Channel) => void;
  onPressAddChannel?: () => void;
}

/**
 * A few of the workspace's channels, on the main chat's composer. It steps
 * aside while the keyboard is up.
 */
export function ProjectPinsBar({ project }: { project: ChannelProject }) {
  const { group, barChannels, panel, onPressPin } = project;
  const keyboardVisible = useKeyboardState((state) => state.isVisible);
  const visible = logic.getVisibleProjectPins(barChannels, !!panel);
  if (visible.length === 0 || keyboardVisible) {
    return null;
  }

  return (
    <XStack
      paddingHorizontal="$l"
      paddingTop="$s"
      gap="$s"
      alignItems="center"
      testID="ProjectPins"
    >
      {visible.map((channel) => (
        <ProjectPin
          key={channel.id}
          channel={channel}
          group={group}
          onPress={onPressPin}
        />
      ))}
    </XStack>
  );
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
      liftedRadius={16}
      style={styles.pin}
      renderLifted={() => content}
    >
      {(openMenu) => (
        <Pressable
          onPress={() => onPress(channel)}
          onLongPress={openMenu}
          height={32}
          borderRadius={16}
          justifyContent="center"
          backgroundColor="$secondaryBackground"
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
      paddingHorizontal="$m"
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
    flexShrink: 1,
    minWidth: 0,
  },
});
