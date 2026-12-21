import { View, useWindowDimensions } from 'react-native';

import { ConversationSkeleton } from '../ui/components/Channel/ConversationSkeleton';
import { FixtureWrapper } from './FixtureWrapper';

function SkeletonFixture({ fullScreen = false }: { fullScreen?: boolean }) {
  // The absolutely positioned skeleton needs a parent with a height in web Cosmos.
  const { height } = useWindowDimensions();
  return (
    <FixtureWrapper fillWidth fillHeight verticalAlign="top">
      <View style={{ height }}>
        <ConversationSkeleton fullScreen={fullScreen} />
      </View>
    </FixtureWrapper>
  );
}

export default {
  Inline: <SkeletonFixture />,
  'Full screen': <SkeletonFixture fullScreen />,
};
