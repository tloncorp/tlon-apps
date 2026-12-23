import { LensButton } from './LensButton';
import * as db from '@tloncorp/shared/db';
import { Icon } from '@tloncorp/ui';
import { useMemo } from 'react';
import { Platform } from 'react-native';

import { useChannelBotShips } from '../../../contexts/channel';
import { useContactName } from '../../ContactNameV2';
import { getOwnContextLensStamp } from './lensPost';

export function ContextLensButton({
  post,
  onPress,
}: {
  post: db.Post;
  onPress?: (post: db.Post) => void;
}) {
  const author = useContactName({
    contactId: post.authorId,
    expandLongIds: true,
  });
  const ownedBotShips = useChannelBotShips();
  const stamp = useMemo(
    () => getOwnContextLensStamp(post, ownedBotShips ?? []),
    [ownedBotShips, post]
  );

  if (!stamp || !onPress) {
    return null;
  }

  return (
    <LensButton
      onPress={() => onPress(post)}
      accessibilityLabel={`View bot run for ${author || stamp.botShip}`}
      cursor="pointer"
      width={Platform.OS === 'web' ? 20 : 24}
      height={Platform.OS === 'web' ? 20 : 24}
      hitSlop={Platform.OS === 'web' ? 6 : 10}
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
    </LensButton>
  );
}
