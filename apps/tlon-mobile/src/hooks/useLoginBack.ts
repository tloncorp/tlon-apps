import { useFocusEffect } from '@react-navigation/native';
import { changeShip } from '@tloncorp/app/lib/changeShip.native';
import { getShipDirectory } from '@tloncorp/app/lib/shipProfiles';
import { useCallback } from 'react';
import { Alert, BackHandler } from 'react-native';

export function useLoginBack(navigation: {
  canGoBack: () => boolean;
  goBack: () => void;
}) {
  const cancelAdding = useCallback(() => {
    if (navigation.canGoBack() || !getShipDirectory()?.adding) return false;
    changeShip({ remove: true }).catch((error: Error) =>
      Alert.alert('Couldn’t return to your ships', error.message)
    );
    return true;
  }, [navigation]);
  useFocusEffect(
    useCallback(() => {
      if (!getShipDirectory()?.adding) return;
      const subscription = BackHandler.addEventListener(
        'hardwareBackPress',
        cancelAdding
      );
      return () => subscription.remove();
    }, [cancelAdding])
  );

  return useCallback(() => {
    if (!cancelAdding()) navigation.goBack();
  }, [cancelAdding, navigation]);
}
