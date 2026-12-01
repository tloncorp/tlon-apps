import { useQuery, useQueryClient } from '@tanstack/react-query';
import * as api from '@tloncorp/api';
import { AnalyticsEvent, trackEvent } from '@tloncorp/shared';
import * as store from '@tloncorp/shared/store';
import { useToast } from '@tloncorp/ui';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { isWeb } from 'tamagui';

import {
  TOAST_BOTTOM_OFFSET,
  connectionEventMessage,
} from '../../../../features/settings/botMcpSettingsHelpers';
import {
  type McpConnectionEvent,
  useMcpConnections,
} from '../../../../features/settings/useMcpConnections';
import { useContactPermissions } from '../../../../hooks/useContactPermissions';
import {
  buildProviderRows,
  mcpProvidersQuery,
} from '../../../../lib/mcpProviders';
import {
  CONTACTS_SERVICE_ID,
  FIRST_RUN_FALLBACK_CATALOG,
  type ServiceAttempt,
  attemptAfterCheck,
  attemptAfterRefusedStart,
  catalogOffersFeatured,
  contactsService,
  hasConnectedService,
  selectFeaturedServices,
  shouldAnnounceConnectionEvent,
} from './firstRunServices';

type VerifyOutcome = 'completed' | 'returned' | 'rechecked';

/**
 * The services screen's live data: the catalog, this account's grants, and
 * where each featured service's sign-in stands. A row says connected only after
 * a status check confirms the grant. What the rows can't show, such as a failed
 * disconnect in the full services list, gets the settings screen's toast. The
 * featured rows are there from the first render, from the built-in list until
 * the live catalog arrives.
 */
export function useFirstRunServices() {
  const showToast = useToast();
  const allServicesOpenRef = useRef(false);
  const featuredIdsRef = useRef<string[]>([]);
  const [attempts, setAttempts] = useState<
    Record<string, ServiceAttempt | undefined>
  >({});
  const setAttempt = useCallback(
    (providerId: string, attempt: ServiceAttempt | undefined) =>
      setAttempts((current) => ({ ...current, [providerId]: attempt })),
    []
  );
  const verifyRef = useRef<
    (providerId: string, outcome: VerifyOutcome) => void
  >(() => {});

  const handleEvent = useCallback(
    (event: McpConnectionEvent) => {
      const message = connectionEventMessage(event);
      if (
        message &&
        shouldAnnounceConnectionEvent(event, {
          allServicesOpen: allServicesOpenRef.current,
          featuredIds: featuredIdsRef.current,
        })
      ) {
        showToast({ message, bottomOffset: TOAST_BOTTOM_OFFSET });
      }
      switch (event.type) {
        case 'completed':
          if (!event.providerId) return;
          if (event.success) {
            verifyRef.current(event.providerId, 'completed');
          } else {
            setAttempt(event.providerId, 'failed');
          }
          return;
        case 'returned':
          verifyRef.current(event.providerId, 'returned');
          return;
        case 'canceled':
          setAttempt(event.providerId, 'cancelled');
          return;
        case 'start-failed':
          setAttempt(event.providerId, 'failed');
          return;
        default:
          return;
      }
    },
    [setAttempt, showToast]
  );

  const connections = useMcpConnections({ onEvent: handleEvent });
  const { refreshStatus } = connections;

  const verify = useCallback(
    async (providerId: string, outcome: VerifyOutcome) => {
      setAttempt(providerId, 'checking');
      const status = await refreshStatus();
      const connected =
        status?.grants.some(
          (grant) =>
            grant.provider.toLowerCase() === providerId.toLowerCase() &&
            grant.connected &&
            !grant.expired
        ) ?? false;
      setAttempt(providerId, attemptAfterCheck(connected, outcome));
    },
    [refreshStatus, setAttempt]
  );
  useEffect(() => {
    verifyRef.current = verify;
  }, [verify]);

  useEffect(() => {
    void refreshStatus();
  }, [refreshStatus]);

  // The catalog is the same for every account, so it never waits on this
  // account's status, and it keeps retrying until it loads.
  const queryClient = useQueryClient();
  const catalogQuery = useQuery({
    ...mcpProvidersQuery,
    retry: true,
    retryDelay: (failures) => Math.min(1000 * 2 ** failures, 10_000),
  });
  const liveCatalog = catalogQuery.data;
  const catalog = liveCatalog ?? FIRST_RUN_FALLBACK_CATALOG;
  const grants = connections.status?.grants;
  const rows = useMemo(
    () => buildProviderRows(catalog, grants ?? []),
    [catalog, grants]
  );

  // Another connect or disconnect (say, from the full services list) blocks
  // a new sign-in, so the rows wait for it instead of starting one the hook
  // would refuse.
  const busy = connections.busyProviderId !== null;
  const { connect } = connections;
  const contacts = useFirstRunContacts(setAttempt);
  const { connect: connectContacts } = contacts;
  const startConnect = useCallback(
    (providerId: string) => {
      if (providerId === CONTACTS_SERVICE_ID) {
        void connectContacts();
        return;
      }
      if (connections.busyProviderId) return;
      setAttempt(providerId, 'connecting');
      void (async () => {
        // A row from the built-in list starts only once the live catalog
        // confirms the access its sheet described.
        if (!liveCatalog) {
          const confirmed = await api.getTlawnOAuthProviders().then(
            (next) => {
              queryClient.setQueryData(mcpProvidersQuery.queryKey, next);
              return catalogOffersFeatured(next, providerId);
            },
            () => false
          );
          if (!confirmed) {
            setAttempt(providerId, 'failed');
            return;
          }
        }
        const refused = attemptAfterRefusedStart(await connect(providerId));
        if (refused) setAttempt(providerId, refused.attempt);
      })();
    },
    [
      connect,
      connectContacts,
      connections.busyProviderId,
      liveCatalog,
      queryClient,
      setAttempt,
    ]
  );

  const checkAgain = useCallback(
    (providerId: string) => void verify(providerId, 'rechecked'),
    [verify]
  );

  const { service: contactsRow } = contacts;
  const featured = useMemo(
    () => [
      ...selectFeaturedServices(catalog, rows),
      ...(contactsRow ? [contactsRow] : []),
    ],
    [catalog, contactsRow, rows]
  );
  useEffect(() => {
    featuredIdsRef.current = featured.map((service) =>
      service.row.id.toLowerCase()
    );
  }, [featured]);

  /** The full services list reports its own open and close. */
  const setAllServicesOpen = useCallback((open: boolean) => {
    allServicesOpenRef.current = open;
  }, []);

  const { refetch: refetchCatalog } = catalogQuery;
  const refresh = useCallback(() => {
    void refetchCatalog();
    void refreshStatus();
  }, [refetchCatalog, refreshStatus]);

  return {
    connections,
    featured,
    /** Every service, once the live catalog is in. */
    allServices: liveCatalog ? rows : null,
    attempts,
    /** No hosting session to connect through, or a live catalog with nothing. */
    unavailable: connections.hostingSessionUnavailable || rows.length === 0,
    anyConnected:
      hasConnectedService(rows) || contactsRow?.row.status === 'connected',
    busy,
    startConnect,
    checkAgain,
    refresh,
    setAllServicesOpen,
  };
}

/**
 * The phone's contacts, as a service: Connect brings up the system's prompt,
 * then matches them as the app's other contact prompts do. The system asks
 * once, so after a no, connecting goes through the app's settings.
 */
function useFirstRunContacts(
  setAttempt: (providerId: string, attempt: ServiceAttempt | undefined) => void
) {
  const {
    hasPermission,
    permissionDenied,
    checkPermissions,
    openSettings,
    requestPermissions,
  } = useContactPermissions();
  // Discovery matches by the owner's phone number, so without one (an email
  // signup) the row could never find anyone; leave it out.
  const { data: self } = store.useContact({ id: api.getCurrentUserId() });
  const hasPhone =
    self?.attestations?.some(
      ({ attestation }) => attestation?.type === 'phone' && !!attestation.value
    ) ?? false;
  const service = useMemo(
    () => (isWeb || !hasPhone ? null : contactsService(hasPermission)),
    [hasPermission, hasPhone]
  );

  useEffect(() => {
    if (!permissionDenied) return;
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void checkPermissions();
    });
    return () => subscription.remove();
  }, [checkPermissions, permissionDenied]);

  const connect = useCallback(async () => {
    if (permissionDenied) {
      void openSettings();
      return;
    }
    const granted = (await requestPermissions()) === 'granted';
    setAttempt(CONTACTS_SERVICE_ID, granted ? undefined : 'cancelled');
    if (!granted) return;
    try {
      await store.syncSystemContacts();
      const result = await store.syncContactDiscovery();
      if (result.didDiscover) {
        trackEvent(AnalyticsEvent.ContactDiscoveryCompleted);
      }
    } catch {
      // Both report their own failures, and run again on the next sync.
    }
  }, [openSettings, permissionDenied, requestPermissions, setAttempt]);

  return { service, connect };
}
