import * as db from '@tloncorp/shared/db';
import { Icon, Pressable } from '@tloncorp/ui';
import { useMemo } from 'react';
import { Platform } from 'react-native';

import { useChannelBotShips } from '../../../contexts/channel';
import { getOwnContextLensStamp } from './lensPost';

export function ContextLensButton({
  post,
  onPress,
}: {
  post: db.Post;
  onPress?: (post: db.Post) => void;
}) {
  const ownedBotShips = useChannelBotShips();
  const stamp = useMemo(
    () => getOwnContextLensStamp(post, ownedBotShips ?? []),
    [ownedBotShips, post]
  );

  if (!stamp || !onPress) {
    return null;
  }

  return (
    <Pressable
      onPress={(event) => {
        event.stopPropagation();
        onPress(post);
      }}
      accessibilityLabel="View bot run"
      accessibilityRole="button"
      cursor="pointer"
      width={Platform.OS === 'web' ? 20 : 24}
      height={Platform.OS === 'web' ? 20 : 24}
      hitSlop={6}
      alignItems="center"
      justifyContent="center"
      borderRadius="$xs"
      pressStyle={{ backgroundColor: '$activeBorder' }}
      hoverStyle={{ backgroundColor: '$activeBorder' }}
      testID="ContextLensPostButton"
    >
      <Icon
        type="InfoCircle"
        customSize={Platform.OS === 'web' ? [16, 16] : [20, 20]}
        color="$tertiaryText"
      />
    </Pressable>
  );
}
