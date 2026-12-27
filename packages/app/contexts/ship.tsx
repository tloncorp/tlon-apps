import crashlytics from '@react-native-firebase/crashlytics';
import { preSig } from '@tloncorp/api/lib/urbit';
import { AnalyticsEvent, createDevLogger } from '@tloncorp/shared';
import { ShipInfo, storage } from '@tloncorp/shared/db';
import type { ReactNode } from 'react';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { Platform, TurboModuleRegistry } from 'react-native';

import { checkShipLogin, shipProfiles } from '../lib/shipProfiles';
import { cancelNodeResumeNudge } from '../lib/notifications';
import { transformShipURL } from '../utils/string';
import { UrbitModuleSpec } from '../utils/urbitModule';

const logger = createDevLogger('useShip', false);

// Get UrbitModule (only available in native platforms)
const UrbitModule =
  Platform.OS !== 'web'
    ? (TurboModuleRegistry.get('UrbitModule') as UrbitModuleSpec)
    : null;

type State = ShipInfo & {
  contactId: string | undefined;
  isLoading: boolean;
  isAuthenticated: boolean;
};

type ContextValue = State & {
  setShip: (shipInfo: ShipInfo) => void;
  clearShip: () => void;
  startSplashSequence: (
    mode: NonNullable<ShipInfo['splashSequenceMode']>
  ) => boolean;
  clearNeedsSplashSequence: () => void;
};

const Context = createContext({} as ContextValue);

export const useShip = () => {
  const context = useContext(Context);

  if (!context) {
    throw new Error('Must call `useShip` within an `ShipProvider` component.');
  }

  return context;
};

const emptyShip: ShipInfo = {
  authType: 'hosted',
  ship: undefined,
  shipUrl: undefined,
  authCookie: undefined,
  needsSplashSequence: false,
};

export const ShipProvider = ({
  children,
  initialShipInfo,
}: {
  children: ReactNode;
  initialShipInfo?: ShipInfo;
}) => {
  const [isLoading, setIsLoading] = useState(!initialShipInfo);
  const [shipInfo, setShipInfo] = useState(initialShipInfo ?? emptyShip);
  // Lets a callback that was captured earlier tell whether the account it was
  // created for is still the current one.
  const shipInfoRef = useRef(shipInfo);
  // Counts sessions, not state objects. The object is replaced for reasons that
  // are not a new session -- the background cookie fetch below, clearing the
  // splash flag -- and a captured callback must not read those as one.
  const [sessionId, setSessionId] = useState(0);
  const sessionIdRef = useRef(0);
  // Every state change goes through here so both refs are exact from the moment
  // it happens. An effect would leave a window: setShip enqueues its state
  // update synchronously, but a ref would not catch up until passive effects
  // flush, and a splash completion firing in between would still see the old
  // session -- and then enqueue its own update behind the new one.
  const applyShipInfo = useCallback(
    (next: ShipInfo, { newSession = false }: { newSession?: boolean } = {}) => {
      if (newSession) {
        sessionIdRef.current += 1;
        setSessionId(sessionIdRef.current);
      }
      shipInfoRef.current = next;
      setShipInfo(next);
    },
    []
  );

  const setShip = useCallback(
    ({
      ship,
      shipUrl,
      authCookie,
      authType,
      needsSplashSequence,
      splashSequenceMode,
    }: ShipInfo) => {
      // Clear all saved ship info if either required field is empty
      if (!ship || !shipUrl) {
        // Remove from React Native storage
        storage.shipInfo.resetValue();

        // Clear context state
        applyShipInfo(emptyShip, { newSession: true });

        // Clear native storage (only in native platforms)
        if (UrbitModule) {
          UrbitModule.clearUrbit();
        }
        return;
      }

      checkShipLogin(ship, authType, undefined, authCookie);

      // The passed shipUrl should already be normalized, but defensively ensure it is
      const normalizedShipUrl = transformShipURL(shipUrl);
      const nextShipInfo = {
        ship,
        shipUrl: normalizedShipUrl,
        authCookie,
        authType,
        needsSplashSequence,
        splashSequenceMode,
      };

      // StorageItem queues its writes. On iOS the first request can start
      // before the queue drains, so install the checked credential first.
      if (
        Platform.OS === 'ios' &&
        shipProfiles &&
        !shipProfiles.setSession(JSON.stringify(nextShipInfo))
      ) {
        throw new Error('Could not save the login for this ship.');
      }
      storage.shipInfo.setValue(nextShipInfo);

      // Save context state
      applyShipInfo(nextShipInfo, { newSession: true });

      // Configure analytics (only on native platforms)
      // Skip for web/electron to avoid 'crashlytics is not a function' error
      if (Platform.OS !== 'web') {
        try {
          crashlytics().setAttribute(
            'isHosted',
            normalizedShipUrl.includes('.tlon.network') ? 'true' : 'false'
          );
        } catch (e) {
          console.log('Crashlytics not available:', e);
        }
      }

      // If cookie was passed in, use it, otherwise fetch from ship
      // TODO: This may not be necessary, as I *believe* auth cookie will always
      // be stored on successful login.
      if (authCookie) {
        // Save to native storage (only in native platforms)
        if (UrbitModule) {
          UrbitModule.setUrbit(ship, normalizedShipUrl, authCookie);
        }
      } else {
        // Run this in the background
        (async () => {
          // Fetch the root ship URL and parse headers
          const response = await fetch(normalizedShipUrl, {
            credentials: 'include',
          });
          const fetchedAuthCookie = response.headers.get('set-cookie');
          if (fetchedAuthCookie) {
            applyShipInfo({ ...nextShipInfo, authCookie: fetchedAuthCookie });
            storage.shipInfo.setValue({
              ...nextShipInfo,
              authCookie: fetchedAuthCookie,
            });
            // Save to native storage (only in native platforms)
            if (UrbitModule) {
              UrbitModule.setUrbit(ship, normalizedShipUrl, fetchedAuthCookie);
            }
          }
        })();
      }

      logger.trackEvent(AnalyticsEvent.NodeAuthSaved);
      setIsLoading(false);
    },
    [applyShipInfo]
  );

  useEffect(() => {
    if (initialShipInfo) {
      return;
    }

    const loadConnection = async () => {
      try {
        const storedShipInfo = await storage.shipInfo.getValue();
        if (storedShipInfo) {
          setShip(storedShipInfo);
        } else {
          setIsLoading(false);
        }
      } catch (err) {
        if (err instanceof Error && err.name !== 'NotFoundError') {
          console.error('Error reading ship connection from storage', err);
        }
        setIsLoading(false);
      }
    };

    loadConnection();
  }, [initialShipInfo, setShip]);

  const clearShip = useCallback(() => {
    applyShipInfo(emptyShip, { newSession: true });
    storage.shipInfo.resetValue();
  }, [applyShipInfo]);

  const startSplashSequence = useCallback(
    (mode: NonNullable<ShipInfo['splashSequenceMode']>) => {
      // The caller can be delayed until after a sheet closes. Its callback
      // belongs to the session from the render that created it, so do not let
      // it revive a logged-out account or replace a newer one.
      if (sessionIdRef.current !== sessionId) {
        return false;
      }

      const current = shipInfoRef.current;
      if (!current.ship || !current.shipUrl) {
        return false;
      }

      // This is not a login: update only the splash fields in both copies.
      // In particular, do not pass the provider's authCookie back through
      // setShip. That snapshot is intentionally not refreshed on reauth and
      // could overwrite the newer persisted and native cookie.
      applyShipInfo({
        ...current,
        needsSplashSequence: true,
        splashSequenceMode: mode,
      });
      storage.shipInfo.setValue((stored) => {
        // The updater can sit behind another write. Recheck the session when
        // it actually runs, then merge into that current record so a cookie
        // refreshed while this update was queued is preserved.
        if (
          sessionIdRef.current !== sessionId ||
          !stored ||
          stored.ship !== current.ship ||
          stored.shipUrl !== current.shipUrl
        ) {
          return stored;
        }
        return {
          ...stored,
          needsSplashSequence: true,
          splashSequenceMode: mode,
        };
      });
      return true;
    },
    [applyShipInfo, sessionId]
  );

  const clearNeedsSplashSequence = useCallback(() => {
    // SplashSequence awaits up to seven seconds before calling onCompleted, so
    // a completion can arrive through a callback still holding the session the
    // sequence ran for. Clearing the flag then would skip the current session's
    // own signup or revival sequence.
    //
    // Compared by session rather than by ship and url, which cannot tell a
    // logout and re-login to the *same* ship apart -- and not by object
    // identity either, since the background cookie fetch in setShip replaces
    // the object for a session that has not changed.
    if (sessionIdRef.current !== sessionId) {
      return;
    }

    // Rebuilt from the live snapshot rather than this callback's capture: that
    // cookie fetch may have landed since, and rebuilding from the capture would
    // drop the cookie it just fetched.
    const current = shipInfoRef.current;
    applyShipInfo({
      ...current,
      needsSplashSequence: false,
      splashSequenceMode: undefined,
    });
    // Partial update, applied inside StorageItem's write lock: this provider's
    // snapshot can be stale by the time splash completes -- notably authCookie,
    // which a mid-session reauth refreshes in storage but not here -- so
    // writing the whole snapshot back would clobber the fresher record. The
    // identity is rechecked against the record itself, since a switch can also
    // land between the check above and this write.
    storage.shipInfo.setValue((stored) =>
      stored &&
      stored.ship === current.ship &&
      stored.shipUrl === current.shipUrl
        ? {
            ...stored,
            needsSplashSequence: false,
            splashSequenceMode: undefined,
          }
        : stored
    );
  }, [applyShipInfo, sessionId]);

  useEffect(() => {
    if (shipInfo.ship && Platform.OS !== 'web') {
      // Only try to cancel nudges on native platforms
      // This avoids the error in desktop environment where cancelNodeResumeNudge isn't available
      try {
        cancelNodeResumeNudge().catch((err) => {
          logger.error('Failed cancelling node resume nudge', err);
        });
      } catch (err) {
        logger.error('Error accessing node resume nudge functionality', err);
      }
    }
  }, [shipInfo]);

  return (
    <Context.Provider
      value={{
        isLoading,
        isAuthenticated: !!shipInfo.ship && !!shipInfo.shipUrl,
        contactId: shipInfo.ship ? preSig(shipInfo.ship) : undefined,
        setShip,
        clearShip,
        startSplashSequence,
        clearNeedsSplashSequence,
        ...shipInfo,
      }}
    >
      {children}
    </Context.Provider>
  );
};
