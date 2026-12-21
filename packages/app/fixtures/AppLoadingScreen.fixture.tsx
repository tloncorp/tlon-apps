import { useEffect, useState } from 'react';
import { View } from 'tamagui';

import {
  AppLoadingOverlay,
  AppLoadingScreen,
  useKeepLoadingFlower,
} from '../ui/components/AppLoadingScreen';
import { BrushFlower } from '../ui/components/BrushFlower';
import { SatoFlowerSpot } from '../ui/components/SatoFlower';
import { FixtureWrapper } from './FixtureWrapper';

function Welcome() {
  useKeepLoadingFlower();
  return (
    <View flex={1}>
      <SatoFlowerSpot>
        <BrushFlower settles />
      </SatoFlowerSpot>
    </View>
  );
}

/** Loads for `readyAfter` ms, shows a stand-in app, and starts over. */
function Launch({
  readyAfter,
  welcome,
}: {
  readyAfter?: number;
  welcome?: boolean;
}) {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (readyAfter == null) {
      return;
    }
    const timer = setTimeout(
      () => setReady(!ready),
      ready ? (welcome ? 3500 : 2000) : readyAfter
    );
    return () => clearTimeout(timer);
  }, [ready, readyAfter, welcome]);

  return (
    <FixtureWrapper fillWidth fillHeight>
      {ready && welcome ? (
        <Welcome />
      ) : ready ? (
        <View flex={1} padding="$2xl" gap="$2xl">
          {Array.from({ length: 8 }, (_, index) => (
            <View
              key={index}
              height="$4xl"
              borderRadius="$l"
              backgroundColor="$secondaryBackground"
            />
          ))}
        </View>
      ) : (
        <AppLoadingScreen />
      )}
      <AppLoadingOverlay />
    </FixtureWrapper>
  );
}

export default {
  'Keeps loading': <Launch />,
  'Ready in 0.3 s': <Launch readyAfter={300} />,
  'Ready in 2 s': <Launch readyAfter={2000} />,
  'Ready in 4 s': <Launch readyAfter={4000} />,
  'Ends on the welcome screen': <Launch readyAfter={2000} welcome />,
};
