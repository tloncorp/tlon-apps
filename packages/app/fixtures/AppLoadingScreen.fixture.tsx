import { useEffect, useState } from 'react';
import { View } from 'tamagui';

import {
  AppLoadingOverlay,
  AppLoadingScreen,
} from '../ui/components/AppLoadingScreen';
import { FixtureWrapper } from './FixtureWrapper';

/** Loads for `readyAfter` ms, shows a stand-in app, and starts over. */
function Launch({ readyAfter }: { readyAfter?: number }) {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (readyAfter == null) {
      return;
    }
    const timer = setTimeout(() => setReady(!ready), ready ? 2000 : readyAfter);
    return () => clearTimeout(timer);
  }, [ready, readyAfter]);

  return (
    <FixtureWrapper fillWidth fillHeight>
      {ready ? (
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
  'Ready while still drawing': <Launch readyAfter={600} />,
  'Ready after 1.5 s': <Launch readyAfter={1500} />,
  'Ready after 4 s': <Launch readyAfter={4000} />,
};
