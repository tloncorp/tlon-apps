import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Button } from '@tloncorp/ui';
import { useState } from 'react';

import MediaViewerScreen from '../features/top/MediaViewerScreen';
import type { RootStackParamList } from '../navigation/types';
import { FixtureWrapper } from './FixtureWrapper';

type MediaViewerScreenProps = NativeStackScreenProps<
  RootStackParamList,
  'MediaViewer'
>;

function ViewerExample({ mediaType }: { mediaType: 'image' | 'video' }) {
  const [open, setOpen] = useState(false);
  const props = {
    navigation: { pop: () => setOpen(false) },
    route: {
      key: 'media-viewer',
      name: 'MediaViewer',
      params: {
        mediaType,
        uri:
          mediaType === 'image'
            ? 'https://d2w9rnfcy7mm78.cloudfront.net/25296321/original_81eb3ac8a95ce36dc8d64b1038234ec8.jpg'
            : 'https://d23dyxeqlo5psv.cloudfront.net/big_buck_bunny.mp4',
      },
    },
  } as unknown as MediaViewerScreenProps;

  return (
    <FixtureWrapper fillWidth fillHeight>
      <Button label={`Open ${mediaType}`} onPress={() => setOpen(true)} />
      {open && <MediaViewerScreen {...props} />}
    </FixtureWrapper>
  );
}

export default {
  basic: <ViewerExample mediaType="image" />,
  Video: <ViewerExample mediaType="video" />,
};
