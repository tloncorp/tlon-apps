import { ConfirmDialog, triggerHaptic } from '@tloncorp/ui';
import { useMemo, useState } from 'react';

import type { McpProviderRow } from '../../lib/mcpProviders';
import { McpProviderLogo } from './McpProviderLogo';
import {
  type SettingsRowModel,
  type SettingsSectionModel,
  SettingsListScreenView,
} from './SettingsList';

interface BotSettingsScreenViewProps {
  available: boolean;
  busyProviderId: string | null;
  initialLoading: boolean;
  onBackPressed: () => void;
  onConnectProvider: (providerId: string) => void;
  onDisconnectProvider: (providerId: string) => void;
  onRefresh: () => void;
  providers: McpProviderRow[];
  refreshing: boolean;
  showUnavailableNotice: boolean;
}

export function BotSettingsScreenView({
  available,
  busyProviderId,
  initialLoading,
  onBackPressed,
  onConnectProvider,
  onDisconnectProvider,
  onRefresh,
  providers,
  refreshing,
  showUnavailableNotice,
}: BotSettingsScreenViewProps) {
  const [search, setSearch] = useState('');
  // The provider outlives the dialog's open state, so its name stays in the
  // title while the dialog animates closed.
  const [disconnectTarget, setDisconnectTarget] =
    useState<McpProviderRow | null>(null);
  const [disconnectDialogOpen, setDisconnectDialogOpen] = useState(false);

  const sections = useMemo<SettingsSectionModel[]>(() => {
    const disabled = !available || !!busyProviderId;
    const providerRow = (provider: McpProviderRow): SettingsRowModel => {
      const isConnected = provider.status === 'connected';
      const busy = busyProviderId === provider.id;
      return {
        key: provider.id,
        title: provider.displayName,
        value: busy
          ? isConnected
            ? 'Disconnecting…'
            : 'Connecting…'
          : isConnected
            ? 'Active'
            : undefined,
        leading: {
          kind: 'element',
          render: ({ compact }) => (
            <McpProviderLogo
              compact={compact}
              displayName={provider.displayName}
              logoUrl={provider.logoUrl}
              providerId={provider.id}
            />
          ),
        },
        disabled,
        // Connecting signs in on the provider's site; disconnecting asks first.
        accessory: isConnected ? 'none' : 'external',
        onPress: () => {
          triggerHaptic('baseButtonClick');
          if (isConnected) {
            setDisconnectTarget(provider);
            setDisconnectDialogOpen(true);
          } else {
            onConnectProvider(provider.id);
          }
        },
      };
    };

    const connected = providers.filter((p) => p.status === 'connected');
    const others = providers.filter((p) => p.status !== 'connected');
    const query = search.trim().toLowerCase();
    const matches = query
      ? others.filter(
          ({ displayName, id }) =>
            displayName.toLowerCase().includes(query) ||
            id.toLowerCase().includes(query)
        )
      : others;
    const result: SettingsSectionModel[] = [
      ...(connected.length > 0
        ? [
            {
              key: 'connected',
              title: 'Connected',
              rows: connected.map(providerRow),
            },
          ]
        : []),
      ...(others.length > 0
        ? [
            {
              key: 'search',
              rows: [
                {
                  key: 'search',
                  title: 'Search available services',
                  testID: 'SearchAvailableServices',
                  textField: {
                    search: true,
                    placeholder: 'Search',
                    value: search,
                    onChangeText: setSearch,
                  },
                },
              ],
            },
            {
              key: 'available',
              title: 'Available',
              rows: matches.length
                ? matches.map(providerRow)
                : [{ key: 'no-matches', title: 'No matching services' }],
            },
          ]
        : []),
    ];
    if (!showUnavailableNotice) {
      return result;
    }
    const notice = 'Service connections are unavailable for this account.';
    // With no providers to hang it under, the notice is all there is to show.
    return result.length > 0
      ? [{ ...result[0], footer: notice }, ...result.slice(1)]
      : [{ key: 'unavailable', rows: [{ key: 'unavailable', title: notice }] }];
  }, [
    available,
    busyProviderId,
    onConnectProvider,
    providers,
    search,
    showUnavailableNotice,
  ]);

  return (
    <SettingsListScreenView
      title="Connect services"
      sections={sections}
      onBackPressed={onBackPressed}
      loading={initialLoading}
      loadingSubtitle={refreshing && !initialLoading ? 'Refreshing' : null}
      rightActions={[
        {
          id: 'refresh-providers',
          icon: 'Refresh',
          label: 'Refresh providers',
          onPress: onRefresh,
        },
      ]}
    >
      {disconnectTarget ? (
        <ConfirmDialog
          cancelText="Cancel"
          confirmText="Disconnect"
          description={`${disconnectTarget.displayName} will no longer be available to your bot.`}
          destructive
          onConfirm={() => onDisconnectProvider(disconnectTarget.id)}
          onOpenChange={setDisconnectDialogOpen}
          open={disconnectDialogOpen}
          title={`Disconnect ${disconnectTarget.displayName}?`}
        />
      ) : null}
    </SettingsListScreenView>
  );
}
