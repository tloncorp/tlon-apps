import * as api from '@tloncorp/api';
import { getConstants } from '@tloncorp/api/types/constants';
import * as store from '@tloncorp/shared/store';

import { MOBILE_VIEWPORT_QUERY } from '../constants';

function canShowWebSplash() {
  if (
    typeof window === 'undefined' ||
    !window.matchMedia(MOBILE_VIEWPORT_QUERY).matches
  ) {
    return false;
  }

  try {
    const constants = getConstants();
    if (constants.DISABLE_SPLASH_MODAL) {
      return false;
    }
  } catch (e) {
    // Constants unavailable (e.g. test environment); fall through.
  }

  try {
    return api.getCurrentUserIsHosted();
  } catch (e) {
    // getCurrentUserIsHosted() can throw before client init; hide modal until ready.
    return false;
  }
}

export const useShowWebSplashModal = () => {
  const { data: wayfinding, isLoading } = store.useWayfindingCompletion();
  const eligible =
    !isLoading && wayfinding?.completedSplash === false && canShowWebSplash();
  const { data: personalGroup } = store.usePersonalGroup({ enabled: eligible });
  return eligible && !!personalGroup;
};
