import * as api from '@tloncorp/api';
import * as db from '@tloncorp/shared/db';
import { triggerHaptic } from '@tloncorp/ui';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Linking, Platform } from 'react-native';

import { useCurrentUserId } from '../../hooks/useCurrentUser';
import { mcpProviderQueryKeys } from '../../lib/mcpProviders';
import { getShipDirectory } from '../../lib/shipProfiles';
import { trackTlonbotSettingUpdated } from './bot/botSettingsTelemetry';
import {
  MCP_TELEMETRY_EVENTS,
  buildProviderRows,
  getFinalRedirectUrl,
  parseOAuthCompletionUrl,
  trackMcpError,
  trackMcpEvent,
} from './botMcpSettingsHelpers';
import { openOAuthUrl } from './openOAuthUrl';

/**
 * What happened to a connection attempt or a status load. Screens decide how
 * to show it: settings shows toasts, onboarding updates the service's row.
 */
export type McpConnectionEvent =
  | { type: 'load-failed' }
  | {
      type: 'completed';
      providerId: string | null;
      success: boolean;
      message: string;
    }
  | { type: 'canceled'; providerId: string }
  | { type: 'start-failed'; providerId: string }
  /** Back in the app after the provider's page, with no completion link. */
  | { type: 'returned'; providerId: string }
  | { type: 'disconnected'; providerId: string }
  | { type: 'disconnect-failed'; providerId: string };

export type ConnectStart = 'started' | 'busy' | 'unavailable';

/**
 * The connector catalog, this account's grants, and connecting or
 * disconnecting a service through the provider's own sign-in. Shared by the
 * Connect services screen and the first run's services step.
 */
export function useMcpConnections({
  onEvent,
}: {
  onEvent?: (event: McpConnectionEvent) => void;
} = {}) {
  const currentUserId = useCurrentUserId();
  const [providerConfigs, setProviderConfigs] = useState<
    api.TlawnOAuthProvider[]
  >([]);
  const [status, setStatus] = useState<api.TlawnOAuthStatus | null>(null);
  const [hostingSessionUnavailable, setHostingSessionUnavailable] =
    useState(false);
  const [initialLoading, setInitialLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [startingProviderId, setStartingProviderId] = useState<string | null>(
    null
  );
  const [disconnectingProviderId, setDisconnectingProviderId] = useState<
    string | null
  >(null);
  const handledCompletionUrls = useRef(new Set<string>());
  // Read by the completion handler, which can run before a re-render.
  const startingProviderIdRef = useRef<string | null>(null);
  const setStarting = useCallback((providerId: string | null) => {
    startingProviderIdRef.current = providerId;
    setStartingProviderId(providerId);
  }, []);
  const isMounted = useRef(true);
  const onEventRef = useRef(onEvent);
  useEffect(() => {
    onEventRef.current = onEvent;
  }, [onEvent]);
  const emit = useCallback((event: McpConnectionEvent) => {
    onEventRef.current?.(event);
  }, []);

  useEffect(() => {
    isMounted.current = true;
    return () => {
      isMounted.current = false;
    };
  }, []);

  const refreshStatus =
    useCallback(async (): Promise<api.TlawnOAuthStatus | null> => {
      if (!currentUserId) {
        setInitialLoading(false);
        trackMcpError('OAuth status requested without current user', {
          action: 'loadStatus',
        });
        emit({ type: 'load-failed' });
        return null;
      }

      const reportLoadFailure = (error: unknown) => {
        trackMcpError('Failed to load OAuth status', {
          action: 'loadStatus',
          error,
        });
        if (isMounted.current) {
          emit({ type: 'load-failed' });
        }
      };

      setRefreshing(true);
      try {
        const [authToken, hostingUserId] = await Promise.all([
          db.hostingAuthToken.getValue(),
          db.hostingUserId.getValue(),
        ]);
        if (!authToken || !hostingUserId) {
          if (isMounted.current) {
            setHostingSessionUnavailable(true);
            setProviderConfigs([]);
            setStatus(null);
          }
          return null;
        }

        if (isMounted.current) {
          setHostingSessionUnavailable(false);
        }
        const [providersResult, statusResult] = await Promise.allSettled([
          api.getTlawnOAuthProviders(),
          api.getTlawnOAuthStatus(currentUserId),
        ]);
        // These screens own mutations to connector grants. Publish their
        // authoritative refresh into the shared cache so mounted chat
        // controls reflect changes made here. A status is kept even when the
        // catalog fails, so a sign-in can still be confirmed.
        if (providersResult.status === 'fulfilled') {
          db.queryClient.setQueryData(
            mcpProviderQueryKeys.providers,
            providersResult.value
          );
        }
        if (statusResult.status === 'fulfilled') {
          db.queryClient.setQueryData(
            mcpProviderQueryKeys.status(currentUserId),
            statusResult.value
          );
        }
        if (isMounted.current) {
          if (statusResult.status === 'fulfilled') {
            setStatus(statusResult.value);
            // Rows without a status would show every service as not
            // connected, so the catalog waits for one.
            if (providersResult.status === 'fulfilled') {
              setProviderConfigs(providersResult.value);
            }
          }
        }
        const failed = [providersResult, statusResult].find(
          (result) => result.status === 'rejected'
        );
        if (failed) reportLoadFailure(failed.reason);
        return statusResult.status === 'fulfilled' ? statusResult.value : null;
      } catch (err) {
        reportLoadFailure(err);
        return null;
      } finally {
        if (isMounted.current) {
          setInitialLoading(false);
          setRefreshing(false);
        }
      }
    }, [currentUserId, emit]);

  const handleOAuthCompletion = useCallback(
    (url: string) => {
      if (handledCompletionUrls.current.has(url)) {
        return;
      }

      const completion = parseOAuthCompletionUrl(url);
      if (!completion) {
        return;
      }

      handledCompletionUrls.current.add(url);
      const providerId =
        completion.providerId ?? startingProviderIdRef.current ?? null;
      setStarting(null);
      if (!completion.success) {
        trackMcpError('OAuth flow completed with error', {
          action: 'completeOAuth',
          providerId: completion.providerId,
          completionMessage: completion.message,
        });
      } else {
        trackMcpEvent(MCP_TELEMETRY_EVENTS.connected, {
          providerId: completion.providerId,
        });
        trackTlonbotSettingUpdated({
          setting: 'connected_service',
          action: 'connected',
          provider: completion.providerId ?? undefined,
        });
        triggerHaptic('success');
      }
      emit({
        type: 'completed',
        providerId,
        success: completion.success,
        message: completion.message,
      });
      refreshStatus();
    },
    [emit, refreshStatus, setStarting]
  );

  useEffect(() => {
    if (!getShipDirectory()?.switched) {
      Linking.getInitialURL().then((initialUrl) => {
        if (initialUrl) {
          handleOAuthCompletion(initialUrl);
        }
      });
    }

    if (Platform.OS !== 'android') {
      return;
    }
    // Android can dismiss the Expo session while its browser task stays open.
    // An active session owns its result; later callbacks still need a listener.
    const subscription = Linking.addEventListener('url', ({ url }) => {
      if (!startingProviderIdRef.current) {
        handleOAuthCompletion(url);
      }
    });
    return () => subscription.remove();
  }, [handleOAuthCompletion]);

  useEffect(() => {
    // Native sessions own completion: foregrounding can precede their result.
    if (Platform.OS !== 'web' || !startingProviderId) {
      return;
    }

    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState !== 'active') {
        return;
      }

      setStarting(null);
      emit({ type: 'returned', providerId: startingProviderId });
      refreshStatus();
    });

    return () => {
      subscription.remove();
    };
  }, [emit, refreshStatus, setStarting, startingProviderId]);

  const providers = useMemo(
    () => buildProviderRows(providerConfigs, status?.grants ?? []),
    [providerConfigs, status?.grants]
  );

  /**
   * Start a provider's sign-in. Says whether it started: another connect or
   * disconnect in flight makes it "busy", and no signed-in user makes it
   * "unavailable". Once started, the outcome arrives as an event.
   */
  const connect = useCallback(
    async (providerId: string): Promise<ConnectStart> => {
      if (!currentUserId) return 'unavailable';
      // The ref also catches a second tap before the first one re-renders.
      if (
        startingProviderIdRef.current ||
        startingProviderId ||
        disconnectingProviderId
      ) {
        return 'busy';
      }

      handledCompletionUrls.current.clear();
      setStarting(providerId);
      trackMcpEvent(MCP_TELEMETRY_EVENTS.initiatedOAuth, { providerId });
      try {
        const finalRedirectUrl = getFinalRedirectUrl();
        const response = await api.startTlawnOAuth(currentUserId, {
          providerId,
          finalRedirectUrl,
        });
        const openResult = await openOAuthUrl(
          response.authUrl,
          finalRedirectUrl
        );
        if (openResult.type === 'completed') {
          handleOAuthCompletion(openResult.url);
        } else if (
          openResult.type === 'canceled' ||
          openResult.type === 'returned'
        ) {
          setStarting(null);
          emit({ type: openResult.type, providerId });
          refreshStatus();
        }
      } catch (err) {
        trackMcpError('Failed to start OAuth flow', {
          action: 'startOAuth',
          providerId,
          error: err,
        });
        setStarting(null);
        emit({ type: 'start-failed', providerId });
      }
      return 'started';
    },
    [
      currentUserId,
      disconnectingProviderId,
      emit,
      handleOAuthCompletion,
      refreshStatus,
      setStarting,
      startingProviderId,
    ]
  );

  const disconnect = useCallback(
    async (providerId: string) => {
      if (!currentUserId || startingProviderId || disconnectingProviderId) {
        return;
      }

      setDisconnectingProviderId(providerId);
      try {
        await api.deleteTlawnOAuthGrant(currentUserId, providerId);
        trackMcpEvent(MCP_TELEMETRY_EVENTS.disconnected, { providerId });
        trackTlonbotSettingUpdated({
          setting: 'connected_service',
          action: 'disconnected',
          provider: providerId,
        });
        triggerHaptic('success');
        emit({ type: 'disconnected', providerId });
        await refreshStatus();
      } catch (err) {
        trackMcpError('Failed to disconnect OAuth provider', {
          action: 'disconnectOAuth',
          providerId,
          error: err,
        });
        emit({ type: 'disconnect-failed', providerId });
      } finally {
        if (isMounted.current) {
          setDisconnectingProviderId(null);
        }
      }
    },
    [
      currentUserId,
      disconnectingProviderId,
      emit,
      refreshStatus,
      startingProviderId,
    ]
  );

  return {
    providerConfigs,
    providers,
    status,
    hostingSessionUnavailable,
    initialLoading,
    refreshing,
    startingProviderId,
    busyProviderId: startingProviderId ?? disconnectingProviderId,
    refreshStatus,
    connect,
    disconnect,
  };
}
