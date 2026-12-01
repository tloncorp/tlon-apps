import type * as db from '@tloncorp/shared/db';
import { Pressable, Text } from '@tloncorp/ui';
import { XStack, YStack } from 'tamagui';

import { useCurrentUserId } from '../../contexts/appDataContext';
import { useChatOptions } from '../../contexts/chatOptions';
import { useGroupTitle } from '../../utils';
import { useIsAdmin } from '../../utils/channelUtils';
import { GroupAvatar } from '../GroupAvatar';

/** What a project's main chat says until anyone posts. */
export function ProjectEmptyChat({
  group,
  hasPanel,
  onPressAddChannel,
}: {
  group: db.Group;
  hasPanel: boolean;
  onPressAddChannel?: () => void;
}) {
  const { onPressInvite } = useChatOptions();
  const isAdmin = useIsAdmin(group.id, useCurrentUserId());
  const title = useGroupTitle(group);
  const place = hasPanel ? 'side panel' : 'sidebar';

  return (
    <YStack
      flex={1}
      alignItems="center"
      paddingTop={168}
      paddingHorizontal={32}
      testID="ProjectEmptyChat"
    >
      <YStack width="100%" maxWidth={360} alignItems="center" gap="$m">
        <GroupAvatar
          model={group}
          size="custom"
          width={64}
          height={64}
          borderRadius="$m"
        />
        <Text
          size="$label/xl"
          marginBottom={0}
          fontSize={20}
          lineHeight={26}
          marginTop="$m"
          color="$primaryText"
          textAlign="center"
        >
          {title}
        </Text>
        <Text
          size="$label/l"
          marginTop={0}
          marginBottom={0}
          lineHeight={23}
          color="$secondaryText"
          textAlign="center"
        >
          {isAdmin
            ? `This is the main chat. Other channels go in the ${place}, and you can pin them here.`
            : `This is the main chat. Other channels are in the ${place}.`}
        </Text>
        {isAdmin ? (
          <XStack width="100%" gap="$m" marginTop="$l">
            {onPressAddChannel ? (
              <EmptyChatButton
                label="Add a channel"
                onPress={onPressAddChannel}
                testID="ProjectEmptyChatAddChannel"
              />
            ) : null}
            <EmptyChatButton
              label="Invite people"
              onPress={onPressInvite}
              testID="ProjectEmptyChatInvite"
            />
          </XStack>
        ) : null}
      </YStack>
    </YStack>
  );
}

function EmptyChatButton({
  label,
  onPress,
  testID,
}: {
  label: string;
  onPress?: () => void;
  testID: string;
}) {
  return (
    <Pressable
      flex={1}
      height={44}
      borderRadius="$l"
      borderWidth={1}
      borderColor="$border"
      backgroundColor="$background"
      alignItems="center"
      justifyContent="center"
      paddingHorizontal="$m"
      onPress={onPress}
      accessibilityRole="button"
      testID={testID}
    >
      <Text size="$label/l" color="$primaryText" numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}
