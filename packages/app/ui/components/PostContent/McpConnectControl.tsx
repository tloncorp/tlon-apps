import { useFocusEffect } from '@react-navigation/native';
import { useQuery } from '@tanstack/react-query';
import * as api from '@tloncorp/api';
import { A2UI } from '@tloncorp/shared/logic';
import { Icon, LoadingSpinner, Text } from '@tloncorp/ui';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { XStack, YStack } from 'tamagui';

import { useCurrentUserId } from '../../../hooks/useCurrentUser';
import {
  type McpProviderRow,
  buildProviderRows,
  mcpProviderQueryKeys,
  mcpProvidersQuery,
  prioritizeMcpMenuProviders,
  selectMcpMenuProviders,
} from '../../../lib/mcpProviders';
import { McpProviderLogo } from '../McpProviderLogo';
import { A2UIMenuRow } from './A2UIMenuRow';
import {
  A2UICardButton,
  A2UIChoiceIndicator,
  A2UIOptionCard,
  A2UI_OPTION_ROW_PADDING,
  A2UI_TYPE,
} from './a2uiCardParts';
import { useOneShotAction } from './useOneShotAction';

const MAX_PROVIDER_SELECTIONS = api.AGENT_PROTOCOL_LIMITS.providerCount;
// A service row: logo, name and status line.
const ROW_HEIGHT = 52;
type PendingProviderSelection = {
  providerIds: string[];
  configuredKey: string | null;
};
const pendingProviderSelections = new Map<string, PendingProviderSelection>();
const pendingProviderAuthorizations = new Map<
  string,
  {
    providerId: string;
    leftSurface: boolean;
    refreshing: boolean;
    returned: boolean;
  }
>();
const clampProviderIds = (providerIds: string[]) =>
  providerIds.slice(0, MAX_PROVIDER_SELECTIONS);

export function McpConnectControl({
  component,
  selectionsPending,
  surfaceId,
  configuredProviderIds,
  completionConsumed,
  completionSelection,
  onConfigure,
  onComplete,
  onNavigate,
}: {
  component: A2UI.McpConnect;
  /** True until durable completion receipts have finished loading. */
  selectionsPending?: boolean;
  surfaceId: string;
  configuredProviderIds?: string[];
  /** True when a durable post already answered the completion action. */
  completionConsumed?: boolean;
  /** Durable record to attach to the post the completion action creates. */
  completionSelection?: api.PostBlobDataEntryA2UISelection;
  onConfigure?: (
    action: A2UI.ConfigureAgentProvidersAction
  ) => void | Promise<void>;
  onComplete?: (
    action: A2UI.SendMessageAction,
    selection?: api.PostBlobDataEntryA2UISelection
  ) => void | Promise<void>;
  onNavigate?: (action: A2UI.NavigateAction) => void | Promise<void>;
}) {
  const { failed, loading, providersLoaded, providers, refreshProviders } =
    useMcpProviders();
  return (
    <McpConnectMenu
      component={component}
      selectionsPending={selectionsPending}
      surfaceId={surfaceId}
      configuredProviderIds={configuredProviderIds}
      failed={failed}
      loading={loading}
      providersLoaded={providersLoaded}
      completionConsumed={completionConsumed}
      completionSelection={completionSelection}
      onConfigure={onConfigure}
      onComplete={onComplete}
      onNavigate={onNavigate}
      onRefreshProviders={refreshProviders}
      providers={providers}
    />
  );
}

/** The services an account can connect and which it has, for the menu. */
export function useMcpProviders() {
  const currentUserId = useCurrentUserId();
  const providersQuery = useQuery({
    ...mcpProvidersQuery,
    // React Query owns the single app/window focus listener. Historical cards
    // share this cache instead of each installing its own refresh listeners.
    refetchOnWindowFocus: 'always',
    retry: false,
  });
  const statusQuery = useQuery({
    queryKey: mcpProviderQueryKeys.status(currentUserId),
    queryFn: () => api.getTlawnOAuthStatus(currentUserId),
    enabled: Boolean(currentUserId),
    staleTime: 30 * 1000,
    refetchOnWindowFocus: 'always',
    retry: false,
  });

  const refreshProviders = useCallback(async () => {
    const [, statusResult] = await Promise.all([
      providersQuery.refetch(),
      currentUserId ? statusQuery.refetch() : Promise.resolve(null),
    ]);
    return Boolean(currentUserId && statusResult && statusResult.isSuccess);
  }, [currentUserId, providersQuery.refetch, statusQuery.refetch]);

  const providers = useMemo(
    () =>
      statusQuery.data?.available === false
        ? []
        : prioritizeMcpMenuProviders(
            buildProviderRows(
              providersQuery.data ?? [],
              statusQuery.data?.grants ?? []
            )
          ),
    [providersQuery.data, statusQuery.data]
  );

  const hasProviderData = providersQuery.data !== undefined;
  const hasStatusData = statusQuery.data !== undefined;
  const failed =
    (providersQuery.isError && !hasProviderData) ||
    (statusQuery.isError && !hasStatusData);

  return {
    failed,
    loading: !failed && (!hasProviderData || !hasStatusData),
    providersLoaded: hasProviderData && hasStatusData,
    providers,
    refreshProviders,
  };
}

export type McpConnectMenuProps = {
  component: A2UI.McpConnect;
  selectionsPending?: boolean;
  surfaceId: string;
  configuredProviderIds?: string[];
  completionConsumed?: boolean;
  completionSelection?: api.PostBlobDataEntryA2UISelection;
  failed?: boolean;
  loading?: boolean;
  providersLoaded?: boolean;
  onConfigure?: (
    action: A2UI.ConfigureAgentProvidersAction
  ) => void | Promise<void>;
  onComplete?: (
    action: A2UI.SendMessageAction,
    selection?: api.PostBlobDataEntryA2UISelection
  ) => void | Promise<void>;
  onNavigate?: (action: A2UI.NavigateAction) => void | Promise<void>;
  onRefreshProviders?: () => Promise<boolean>;
  providers: McpProviderRow[];
};

/**
 * The service menu's state: which services are picked, the authorization
 * round trip, and configuring and completing.
 */
export function useMcpConnectMenu({
  component,
  selectionsPending = false,
  surfaceId,
  configuredProviderIds,
  completionConsumed = false,
  completionSelection,
  failed = false,
  loading = false,
  providersLoaded = true,
  onConfigure,
  onComplete,
  onNavigate,
  onRefreshProviders,
  providers,
}: McpConnectMenuProps) {
  const selectionKey = `${component.configureAction.event.context.groupId}\u0000${component.configureAction.event.context.provisionId}\u0000${surfaceId}\u0000${component.id}`;
  const storedSelection = pendingProviderSelections.get(selectionKey);
  const [selectedProviderIds, setSelectedProviderIds] = useState<string[]>(
    () =>
      storedSelection?.providerIds ??
      clampProviderIds(configuredProviderIds ?? [])
  );
  const [submitting, setSubmitting] = useState(false);
  const [authorizationReturnVersion, setAuthorizationReturnVersion] =
    useState(0);
  const authorizationIsReconciling = () => {
    const pending = pendingProviderAuthorizations.get(selectionKey);
    return pending?.refreshing === true || pending?.returned === true;
  };
  const [authorizationRefreshPending, setAuthorizationRefreshPending] =
    useState(authorizationIsReconciling);
  const authorizationRefreshPendingRef = useRef(authorizationIsReconciling());
  const configuringRef = useRef(false);
  const storedSelectionRef = useRef(storedSelection);
  const initializedRef = useRef(false);
  const configuredKeyRef = useRef<string | null>(null);
  const completionAction = useOneShotAction(completionConsumed);
  const connectedProviderIds = useMemo(
    () =>
      providers
        .filter((provider) => provider.status === 'connected')
        .map((provider) => provider.id),
    [providers]
  );

  const markAuthorizationLeftSurface = useCallback(() => {
    const pending = pendingProviderAuthorizations.get(selectionKey);
    if (pending) pending.leftSurface = true;
  }, [selectionKey]);

  const finishAuthorizationRoundTrip = useCallback(() => {
    const pending = pendingProviderAuthorizations.get(selectionKey);
    if (!pending?.leftSurface || pending.returned) return;
    // Claim this return before refreshing so a focus + visibility pair cannot
    // start duplicate refreshes for the same browser round trip.
    pending.leftSurface = false;
    pending.refreshing = true;
    authorizationRefreshPendingRef.current = true;
    setAuthorizationRefreshPending(true);
    const refresh = onRefreshProviders?.() ?? Promise.resolve(true);
    const finish = (succeeded: boolean) => {
      const current = pendingProviderAuthorizations.get(selectionKey);
      if (current === pending) {
        if (!succeeded) {
          current.leftSurface = true;
          current.refreshing = false;
          authorizationRefreshPendingRef.current = false;
          setAuthorizationRefreshPending(false);
          return;
        }
        current.returned = true;
        setAuthorizationReturnVersion((version) => version + 1);
      } else {
        authorizationRefreshPendingRef.current = false;
        setAuthorizationRefreshPending(false);
      }
    };
    void refresh.then(finish, () => finish(false));
  }, [onRefreshProviders, selectionKey]);

  useFocusEffect(
    useCallback(() => {
      finishAuthorizationRoundTrip();
      return markAuthorizationLeftSurface;
    }, [finishAuthorizationRoundTrip, markAuthorizationLeftSurface])
  );

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        markAuthorizationLeftSurface();
      } else {
        finishAuthorizationRoundTrip();
      }
    };
    window.addEventListener('blur', markAuthorizationLeftSurface);
    window.addEventListener('focus', finishAuthorizationRoundTrip);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('blur', markAuthorizationLeftSurface);
      window.removeEventListener('focus', finishAuthorizationRoundTrip);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [finishAuthorizationRoundTrip, markAuthorizationLeftSurface]);

  useEffect(() => {
    const connected = new Set(connectedProviderIds);
    if (!initializedRef.current) {
      if (loading || !providersLoaded || selectionsPending) return;
      initializedRef.current = true;
      const configuredKey =
        configuredProviderIds === undefined
          ? null
          : configuredProviderIds.join('\u0000');
      configuredKeyRef.current = configuredKey;
      const stored = storedSelectionRef.current;
      setSelectedProviderIds(
        stored?.configuredKey === configuredKey
          ? stored.providerIds.filter((id) => connected.has(id))
          : clampProviderIds(
              configuredProviderIds === undefined
                ? connectedProviderIds
                : configuredProviderIds.filter((id) => connected.has(id))
            )
      );
      return;
    }

    // Shared OAuth queries update every historical control. Auto-select only
    // the provider whose setup this exact surface initiated; a grant made in
    // settings or another group must not silently change this group's config.
    const pendingAuthorization =
      pendingProviderAuthorizations.get(selectionKey);
    const configuredKey =
      configuredProviderIds === undefined
        ? null
        : configuredProviderIds.join('\u0000');
    const configurationChanged = configuredKey !== configuredKeyRef.current;
    configuredKeyRef.current = configuredKey;
    const authorizedProviderId = pendingAuthorization?.providerId;
    const newlyConnected =
      pendingAuthorization?.returned === true &&
      authorizedProviderId !== undefined &&
      connected.has(authorizedProviderId)
        ? [authorizedProviderId]
        : [];
    if (pendingAuthorization?.returned) {
      // A returned OAuth round trip owns exactly one refresh. Clear the marker
      // whether it connected, failed, or was canceled so a later settings
      // change cannot be mistaken for this control's authorization.
      pendingProviderAuthorizations.delete(selectionKey);
    }
    setSelectedProviderIds((current) => {
      const configuredConnected = (configuredProviderIds ?? []).filter((id) =>
        connected.has(id)
      );
      const next = clampProviderIds([
        ...new Set([
          ...(configurationChanged
            ? configuredConnected
            : current.filter((id) => connected.has(id))),
          ...newlyConnected,
        ]),
      ]);
      return next.length === current.length &&
        next.every((id, index) => id === current[index])
        ? current
        : next;
    });
    if (pendingAuthorization?.returned) {
      // Keep the menu locked until this selection update is committed in the
      // same render as the unlock. This prevents an OAuth return from briefly
      // submitting the pre-authorization provider set.
      authorizationRefreshPendingRef.current = false;
      setAuthorizationRefreshPending(false);
    }
  }, [
    authorizationReturnVersion,
    configuredProviderIds,
    connectedProviderIds,
    loading,
    providersLoaded,
    selectionsPending,
    selectionKey,
  ]);

  useEffect(() => {
    if (!initializedRef.current) return;
    pendingProviderSelections.set(selectionKey, {
      providerIds: selectedProviderIds,
      configuredKey: configuredKeyRef.current,
    });
  }, [selectedProviderIds, selectionKey]);

  useEffect(() => {
    if (completionConsumed) {
      pendingProviderSelections.delete(selectionKey);
      pendingProviderAuthorizations.delete(selectionKey);
    }
  }, [completionConsumed, selectionKey]);

  const visibleProviders = useMemo(
    () => selectMcpMenuProviders(providers, component.maxVisible),
    [component.maxVisible, providers]
  );
  const showSeeAll = providers.length > visibleProviders.length;
  const completionLocked =
    selectionsPending ||
    authorizationRefreshPending ||
    completionAction.consumed ||
    completionAction.pending;
  const completionDisabled = !onComplete || submitting || completionLocked;

  const toggleProvider = useCallback(
    (providerId: string) => {
      if (
        selectionsPending ||
        authorizationRefreshPendingRef.current ||
        configuringRef.current ||
        completionAction.isLocked()
      ) {
        return;
      }
      setSelectedProviderIds((current) => {
        if (current.includes(providerId)) {
          return current.filter((id) => id !== providerId);
        }
        return current.length < MAX_PROVIDER_SELECTIONS
          ? [...current, providerId]
          : current;
      });
    },
    [completionAction, selectionsPending]
  );

  const configure = useCallback(async () => {
    if (
      !onConfigure ||
      selectionsPending ||
      authorizationRefreshPendingRef.current ||
      configuringRef.current ||
      completionAction.isLocked()
    ) {
      return;
    }
    configuringRef.current = true;
    setSubmitting(true);
    try {
      await onConfigure({
        event: {
          ...component.configureAction.event,
          context: {
            ...component.configureAction.event.context,
            providerIds: clampProviderIds(selectedProviderIds),
          },
        },
      });
    } catch {
      // The post transport records the failure and the control below is
      // released for retry. Consume the rejected callback so a failed send
      // does not also reach the platform's unhandled-rejection handler.
    } finally {
      configuringRef.current = false;
      setSubmitting(false);
    }
  }, [
    completionAction,
    component.configureAction.event,
    onConfigure,
    selectionsPending,
    selectedProviderIds,
  ]);

  const complete = useCallback(async () => {
    if (
      !component.completionAction ||
      !onComplete ||
      selectionsPending ||
      authorizationRefreshPendingRef.current ||
      configuringRef.current ||
      completionAction.isLocked()
    ) {
      return;
    }
    await completionAction.run(() =>
      onComplete(component.completionAction!, completionSelection)
    );
  }, [
    completionAction,
    completionSelection,
    component.completionAction,
    onComplete,
    selectionsPending,
  ]);

  const navigate = useCallback(
    (providerId?: string) => {
      if (
        !onNavigate ||
        selectionsPending ||
        authorizationRefreshPendingRef.current ||
        configuringRef.current ||
        completionAction.isLocked()
      ) {
        return;
      }
      const target = component.action.event.context.target;
      if (target.type !== 'screen') return;
      if (providerId) {
        pendingProviderAuthorizations.set(selectionKey, {
          providerId,
          leftSurface: false,
          refreshing: false,
          returned: false,
        });
      } else {
        pendingProviderAuthorizations.delete(selectionKey);
      }
      void onNavigate({
        event: {
          ...component.action.event,
          context: {
            target: {
              ...target,
              providerId,
            },
          },
        },
      });
    },
    [
      completionAction,
      component.action.event,
      onNavigate,
      selectionKey,
      selectionsPending,
    ]
  );

  const providerRows = visibleProviders.map((provider) => {
    const connected = provider.status === 'connected';
    const selected = selectedProviderIds.includes(provider.id);
    const selectionLimitReached =
      connected &&
      !selected &&
      selectedProviderIds.length >= MAX_PROVIDER_SELECTIONS;
    const enabled = connected
      ? Boolean(onConfigure) &&
        !submitting &&
        !completionLocked &&
        !selectionLimitReached
      : Boolean(onNavigate) && !submitting && !completionLocked;
    const disabled = connected
      ? !onConfigure || submitting || completionLocked || selectionLimitReached
      : !onNavigate || submitting || completionLocked;
    return { provider, connected, selected, enabled, disabled };
  });
  const seeAllDisabled = !onNavigate || submitting || completionLocked;
  const showSubmit = !loading && !failed && connectedProviderIds.length > 0;
  const submitDisabled = !onConfigure || submitting || completionLocked;
  const completionLabel = component.completionAction
    ? component.completionLabel
    : undefined;
  const showCompletion = Boolean(completionLabel);
  // Reserve the visible providers plus the usual “See all” row while queries
  // load so the conversation does not jump when they resolve.
  const loadingMinHeight = loading
    ? (component.maxVisible + 1) * ROW_HEIGHT
    : undefined;

  return {
    component,
    loading,
    failed,
    providerRows,
    showSeeAll,
    seeAllDisabled,
    toggleProvider,
    navigate,
    onNavigate,
    showSubmit,
    showCompletion,
    submitDisabled,
    submitting,
    configure,
    completionLabel,
    completionDisabled,
    completionAction,
    complete,
    loadingMinHeight,
  };
}

export function McpConnectMenu(props: McpConnectMenuProps) {
  const {
    component,
    loading,
    failed,
    providerRows,
    showSeeAll,
    seeAllDisabled,
    toggleProvider,
    navigate,
    onNavigate,
    showSubmit,
    showCompletion,
    submitDisabled,
    submitting,
    configure,
    completionLabel,
    completionDisabled,
    completionAction,
    complete,
    loadingMinHeight,
  } = useMcpConnectMenu(props);
  const rows = loading ? (
    <XStack
      minHeight={ROW_HEIGHT}
      paddingHorizontal={A2UI_OPTION_ROW_PADDING}
      alignItems="center"
      justifyContent="center"
      backgroundColor="$background"
    >
      <LoadingSpinner size="small" />
    </XStack>
  ) : failed || providerRows.length === 0 ? (
    <ProviderFallbackRow disabled={seeAllDisabled} onPress={() => navigate()} />
  ) : (
    <>
      {providerRows.map(
        ({ provider, connected, selected, enabled, disabled }, index) => (
          <A2UIMenuRow
            key={provider.id}
            testID={`A2UIMcpConnect-${provider.id}`}
            accessibilityLabel={provider.displayName}
            accessibilityState={{
              disabled,
              selected,
            }}
            disabled={disabled}
            onPress={
              connected
                ? () => toggleProvider(provider.id)
                : onNavigate
                  ? () => navigate(provider.id)
                  : undefined
            }
            minHeight={ROW_HEIGHT}
            paddingVertical={6}
            dividerAfter={index < providerRows.length - 1 || showSeeAll}
            dimmed={!enabled}
            label={provider.displayName}
            subtitle={connected ? 'Connected' : undefined}
            leading={
              <McpProviderLogo
                compact
                displayName={provider.displayName}
                logoUrl={provider.logoUrl}
                providerId={provider.id}
              />
            }
            trailing={
              connected ? (
                <A2UIChoiceIndicator selected={selected} shape="square" />
              ) : (
                <ConnectPill />
              )
            }
          />
        )
      )}
      {showSeeAll ? (
        <A2UIMenuRow
          testID="A2UIMcpConnectSeeAll"
          accessibilityLabel={component.seeAllLabel}
          disabled={seeAllDisabled}
          onPress={() => navigate()}
          dimmed={seeAllDisabled}
          label={component.seeAllLabel}
          labelWeight="500"
          minHeight={ROW_HEIGHT}
          trailing={
            <Icon
              type="ChevronRight"
              color="$secondaryText"
              customSize={[16, 16]}
            />
          }
        />
      ) : null}
    </>
  );
  return (
    <A2UIOptionCard
      footerDirection="column"
      footer={
        showSubmit || showCompletion ? (
          <>
            {showSubmit ? (
              <A2UICardButton
                testID="A2UIMcpConnectSubmit"
                tone={showCompletion ? 'secondary' : 'primary'}
                flex={undefined}
                label={component.submitLabel}
                disabled={submitDisabled}
                loading={submitting}
                onPress={configure}
              />
            ) : null}
            {completionLabel ? (
              <A2UICardButton
                testID="A2UIMcpConnectComplete"
                tone="primary"
                flex={undefined}
                label={completionLabel}
                disabled={completionDisabled}
                loading={completionAction.pending}
                onPress={complete}
              />
            ) : null}
          </>
        ) : undefined
      }
    >
      <YStack width="100%" minHeight={loadingMinHeight}>
        {rows}
      </YStack>
    </A2UIOptionCard>
  );
}

function ConnectPill() {
  return (
    <XStack
      paddingVertical={5}
      paddingHorizontal={12}
      borderRadius={999}
      backgroundColor="$secondaryBackground"
      alignItems="center"
      flexShrink={0}
    >
      <Text
        size="$label/m"
        {...A2UI_TYPE.noteStrong}
        color="$primaryText"
        trimmed={false}
      >
        Connect
      </Text>
    </XStack>
  );
}

function ProviderFallbackRow({
  disabled,
  onPress,
}: {
  disabled: boolean;
  onPress: () => void;
}) {
  return (
    <A2UIMenuRow
      accessibilityLabel="See all services"
      disabled={disabled}
      onPress={onPress}
      dimmed={disabled}
      label="See all services"
      labelWeight="500"
      minHeight={ROW_HEIGHT}
      trailing={
        <Icon
          type="ChevronRight"
          color="$secondaryText"
          customSize={[16, 16]}
        />
      }
    />
  );
}
