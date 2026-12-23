import type * as api from '@tloncorp/api';
import { usePlanetServices } from '@tloncorp/shared/store';
import { ConfirmDialog, useToast } from '@tloncorp/ui';
import { useCallback, useEffect, useState } from 'react';

import { BotSettingsScreenView } from '../../../ui/components/BotSettingsScreenView';
import { McpProviderLogo } from '../../../ui/components/McpProviderLogo';
import {
  type SettingsRowModel,
  type SettingsSectionModel,
  SettingsListScreenView,
} from '../../../ui/components/SettingsList';
import { connectionEventMessage } from '../botMcpSettingsHelpers';
import { useMcpConnections } from '../useMcpConnections';
import {
  accessToggle,
  connectionAccessSections,
  permission,
  type WorkspaceReview,
  workspaceReviewSections,
} from './planetConnectionAccess';
import { PlanetServerEditor } from './PlanetServerEditor';
import { planetBotHeading, planetBotLabel } from './planetBotHeading';

type Props = {
  data: api.VirtualBots;
  bot?: api.VirtualBot;
  busy: boolean;
  update: (edit: api.VirtualBotEdit) => void;
  back: () => void;
};

export function PlanetConnections({ data, bot, busy, update, back }: Props) {
  const { planet, refresh, add, remove } = usePlanetServices(data.owner);
  const [selected, setSelected] = useState<string>();
  const [review, setReview] = useState<WorkspaceReview>();
  const [adding, setAdding] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [manage, setManage] = useState(false);
  const toast = useToast();
  const reload = useCallback(
    (retire = false, connectedProvider?: string | null) => {
      void refresh(retire).then(
        ({ services }) => {
          if (!connectedProvider || !services) return;
          // The newly connected row moves above the catalog. Open its
          // current permission unless the owner already chose another row.
          const linked = services.find((s) => s.provider === connectedProvider);
          if (!linked) return;
          setSelected((existing) =>
            services.some((s) => s.permission === existing)
              ? existing
              : linked.permission
          );
        },
        () => toast({ message: 'Couldn’t refresh bot access. Try again.' })
      );
    },
    [refresh, toast]
  );
  const {
    providers,
    providerConfigs,
    status,
    refreshStatus,
    connect,
    disconnect,
    initialLoading,
    refreshing,
    busyProviderId,
    stopWaiting,
  } = useMcpConnections({
    planet,
    onEvent(event) {
      const message = connectionEventMessage(event);
      if (message) toast({ message });
      if (event.type === 'disconnected') setSelected(undefined);
      if (event.type !== 'load-failed') {
        reload(
          true,
          event.type === 'completed' && event.success ? event.providerId : null
        );
      }
    },
  });
  useEffect(() => {
    if (data.oauth) void refreshStatus();
  }, [data.oauth, refreshStatus]);

  const services = data.services ?? [];
  const service = services.find((s) => s.permission === selected);
  const allByDefault = !!data.serviceWorkspaces;
  const current = manage ? undefined : bot;
  const disabled = busy || removing || !!busyProviderId;
  const details = (s: api.BotService) =>
    providerConfigs.find((p) => p.id === s.provider);
  const label = (s: api.BotService) =>
    details(s)?.displayName || s.name || s.id;
  const close = () => {
    if (busy || removing) return;
    if (service) setSelected(undefined);
    else if (manage) setManage(false);
    else back();
  };
  if (adding)
    return (
      <PlanetServerEditor
        add={add}
        allBots={allByDefault}
        close={(permission) => {
          setAdding(false);
          if (permission) setSelected(permission);
        }}
      />
    );

  if (service) {
    const title = label(service);
    if (review && review.edit.permission === service.permission) {
      const unchanged = data.serviceWorkspaces?.some(
        (room) =>
          room.id === review.room.id && room.audience === review.room.audience
      );
      const cancel = () => setReview(undefined);
      return (
        <SettingsListScreenView
          key="review"
          title="Review workspace access"
          maxWidth={600}
          showsBackOnWideWindows
          onBackPressed={cancel}
          sections={workspaceReviewSections(
            review,
            title,
            !!unchanged,
            disabled,
            () => {
              cancel();
              update(review.edit);
            },
            cancel
          )}
        />
      );
    }
    const removable = !!service.provider || service.id.startsWith('custom-');
    const revoke = async () => {
      if (disabled) return;
      if (service.provider) {
        await disconnect(service.provider);
        return;
      }
      setRemoving(true);
      try {
        await remove(service);
        setSelected(undefined);
      } catch {
        toast({
          message: 'Couldn’t verify removal. Refresh your connections.',
        });
      }
      setRemoving(false);
    };
    const scopes = status?.grants.find(
      (g) => g.provider === service.provider
    )?.scopes;
    const sections = connectionAccessSections(
      data,
      service,
      disabled,
      update,
      setReview
    );
    if (scopes)
      sections.push({
        key: 'scopes',
        title: 'Account permissions',
        rows: [
          { key: 'scopes', title: scopes, expanded: true, accessory: 'none' },
        ],
      });
    if (removable)
      sections.push({
        key: 'disconnect',
        rows: [
          {
            key: 'disconnect',
            title: 'Disconnect for all bots',
            destructive: true,
            disabled,
            onPress: () => setConfirm(true),
            testID: 'DisconnectPlanetService',
          },
        ],
      });
    return (
      <SettingsListScreenView
        title={title}
        maxWidth={600}
        showsBackOnWideWindows
        onBackPressed={close}
        sections={sections}
      >
        <ConfirmDialog
          title={`Disconnect ${title}?`}
          open={confirm}
          description="This removes the connection from your planet and turns off access for every bot. You can reconnect later."
          confirmText="Disconnect"
          cancelText="Cancel"
          destructive
          onOpenChange={setConfirm}
          onConfirm={() => void revoke()}
        />
      </SettingsListScreenView>
    );
  }

  function row(s: api.BotService): SettingsRowModel {
    const title = label(s);
    const allowed = data.bots.filter((b) => permission(b, s)?.enabled);
    const icon = details(s)?.logoUrl;
    return {
      key: s.id,
      title,
      leading: s.provider
        ? {
            kind: 'element',
            render: ({ compact }) => (
              <McpProviderLogo
                compact={compact}
                displayName={title}
                logoUrl={icon}
                providerId={s.provider!}
              />
            ),
          }
        : { kind: 'icon', icon: 'Link' },
      subtitle: s.provider ? undefined : 'MCP server',
      disabled: disabled || !!(current && !permission(current, s)),
      ...(current
        ? {
            toggle: accessToggle(current, s, update),
            testID: `BotConnector:${s.id}`,
          }
        : {
            value:
              s.mode === 'all'
                ? 'All my bots'
                : allowed.length === 1
                  ? '1 bot'
                  : `${allowed.length} bots`,
            onPress: () => setSelected(s.permission),
            testID: `PlanetService:${s.id}`,
          }),
    };
  }
  const sections: SettingsSectionModel[] = [];
  if (services.length)
    sections.push({
      key: 'connected',
      title: current
        ? `Access for ${planetBotLabel(current, data.bots)}`
        : 'Connected',
      rows: services.map(row),
      footer: allByDefault
        ? current
          ? 'Turning off this bot keeps access for other bots. Manage connections to choose workspaces and access for future bots.'
          : 'Choose a connection to manage which bots and workspaces can use it.'
        : current
          ? 'Allow this bot to use the selected services in your private conversations. Access can include reading and changing data.'
          : 'Choose a service to manage access. New bots start with no access.',
    });
  const options: SettingsRowModel[] = [];
  if (current && services.length)
    options.push({
      key: 'manage',
      title: 'Manage connections for all bots',
      onPress: () => setManage(true),
      disabled,
      testID: 'ManagePlanetServices',
    });
  options.push({
    key: 'add',
    title: 'Add MCP server',
    leading: { kind: 'icon', icon: 'Add' },
    action: true,
    disabled,
    onPress: () => setAdding(true),
    testID: 'AddPlanetServer',
  });
  sections.push({
    key: 'setup',
    rows: options,
    footer: !data.oauth
      ? 'OAuth needs the OAuth and MCP Proxy agents running on your planet. You can still add an HTTPS server.'
      : !providers.length && !initialLoading
        ? 'No sign-in providers are available on this planet. You can add an HTTPS MCP server above.'
        : allByDefault
          ? 'New connections give all current and future bots access in DMs. Choose workspaces separately. Review access after reconnecting an expired service.'
          : 'Sign in once on your planet. You choose which bots can use the account.',
  });
  return (
    <BotSettingsScreenView
      title={planetBotHeading('Connections', current, data.bots)}
      accessSections={sections}
      available={!!status?.available && !busy && !removing}
      initialLoading={!!data.oauth && initialLoading}
      providers={providers}
      busyProviderId={busyProviderId}
      onBackPressed={close}
      onConnectProvider={connect}
      onDisconnectProvider={disconnect}
      refreshing={refreshing}
      onRefresh={() => {
        stopWaiting();
        reload();
        if (data.oauth) void refreshStatus();
      }}
      showUnavailableNotice={false}
    />
  );
}
