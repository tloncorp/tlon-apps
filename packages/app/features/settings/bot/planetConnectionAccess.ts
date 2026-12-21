import type * as api from '@tloncorp/api';

import type {
  SettingsRowModel,
  SettingsSectionModel,
} from '../../../ui/components/SettingsList';

type Update = (edit: api.VirtualBotEdit) => void;
export type WorkspaceReview = {
  room: api.BotServiceWorkspace;
  edit: Extract<api.VirtualBotEdit, { op: 'service-workspace' }>;
};

export function permission(bot: api.VirtualBot, service: api.BotService) {
  return bot.connectors?.find(
    (c) => c.id === service.id && c.permission === service.permission
  );
}

export function accessToggle(
  bot: api.VirtualBot,
  service: api.BotService,
  update: Update
) {
  const grant = permission(bot, service);
  return {
    value: grant?.enabled ?? false,
    onValueChange: (enabled: boolean) => {
      if (grant && grant.enabled !== enabled)
        update({
          op: 'connector',
          bot: bot.id,
          name: service.id,
          permission: grant.permission,
          enabled,
        });
    },
  };
}

const modes = [
  ['all', 'All my bots', 'Every current and future bot can use this account.'],
  [
    'selected',
    'Selected bots',
    'Choose individual bots below. New bots start without access.',
  ],
] as const;

export function connectionAccessSections(
  data: api.VirtualBots,
  service: api.BotService,
  disabled: boolean,
  update: Update,
  review: (request: WorkspaceReview) => void
): SettingsSectionModel[] {
  const sections: SettingsSectionModel[] = [];
  const target = { name: service.id, permission: service.permission };
  if (service.mode)
    sections.push({
      key: 'mode',
      title: 'Bot access',
      rows: modes.map(([mode, title, subtitle]) => ({
        key: mode,
        title,
        subtitle,
        selected: mode === service.mode,
        disabled,
        onPress: () => {
          if (mode !== service.mode)
            update({ op: 'service-mode', ...target, mode });
        },
        testID: `ServiceMode:${mode}`,
      })),
    });
  if (data.bots.length || !service.mode)
    sections.push({
      key: 'access',
      title: service.mode ? 'Bots' : 'Bot access',
      rows: [...data.bots]
        .sort(
          (a, b) =>
            a.nickname.localeCompare(b.nickname) || a.id.localeCompare(b.id)
        )
        .map((bot) => {
          const grant = permission(bot, service);
          const restriction =
            service.mode && grant?.enabled && bot.policy !== 'allow'
              ? bot.policy === 'ask'
                ? 'DMs only (Ask first)'
                : 'Blocked by Deny'
              : undefined;
          return {
            key: bot.id,
            title: bot.nickname || bot.id,
            subtitle: [bot.nickname && bot.id, restriction]
              .filter(Boolean)
              .join(' · '),
            leading: { kind: 'contact', contactId: bot.id },
            disabled: disabled || !grant,
            toggle: accessToggle(bot, service, update),
            testID: `ServiceAccess:${bot.id}`,
          };
        }),
      footer: !data.bots.length
        ? 'Create a bot in My bots to give it access.'
        : service.mode === 'all'
          ? 'Turning off a bot switches to Selected bots. Tools can read or change account data.'
          : 'These tools can read or change account data. Each bot’s approval policy still applies.',
    });
  const workspaces = data.serviceWorkspaces;
  const granted = service.workspaces;
  if (workspaces && granted) {
    const rows = [...workspaces]
      .sort(
        (a, b) => a.title.localeCompare(b.title) || a.id.localeCompare(b.id)
      )
      .map((room): SettingsRowModel => {
        const count = room.others.length;
        const value = granted.includes(room.id);
        const members = count
          ? `${count} other ${count === 1 ? 'member' : 'members'}`
          : 'Just you and your bots';
        return {
          key: room.id,
          title: room.title || room.id,
          subtitle: room.title ? `${members} · ${room.id}` : members,
          expanded: true,
          disabled,
          toggle: {
            value,
            onValueChange: (enabled) => {
              if (enabled === value) return;
              const edit: WorkspaceReview['edit'] = {
                op: 'service-workspace',
                ...target,
                group: room.id,
                audience: room.audience,
                enabled,
                allowGuests: enabled && count > 0,
              };
              if (edit.allowGuests) review({ room, edit });
              else update(edit);
            },
          },
          testID: `ServiceWorkspace:${room.id}`,
        };
      });
    sections.push({
      key: 'workspaces',
      title: 'Workspace access',
      rows: rows.length
        ? rows
        : [{ key: 'empty', title: 'No eligible workspaces' }],
      footer: rows.length
        ? 'Only your requests can use this connection. Bots need access above and Allow in Tools and approvals. Everyone in the chat can see what they post.'
        : 'Invite a bot to a secret workspace you host. Check back once all invitations have been accepted.',
    });
  }
  return sections;
}

// List every additional member in a scrollable view. A fixed-height
// confirmation can hide part of the audience on a small screen.
export function workspaceReviewSections(
  review: WorkspaceReview,
  serviceName: string,
  current: boolean,
  disabled: boolean,
  confirm: () => void,
  cancel: () => void
): SettingsSectionModel[] {
  const { room } = review;
  return [
    {
      key: 'workspace',
      rows: [
        {
          key: 'room',
          title: room.title || room.id,
          subtitle: room.title ? room.id : undefined,
        },
      ],
      footer: current
        ? `When you ask a bot to use ${serviceName}, everyone in the chat can see the account data it posts. Other members cannot use your connection themselves.`
        : 'Workspace access changed. Go back and review the current members.',
    },
    {
      key: 'others',
      title: 'Other members',
      rows: room.others.map((id) => ({
        key: id,
        title: id,
        leading: { kind: 'contact', contactId: id },
      })),
    },
    {
      key: 'review',
      rows: [
        {
          key: 'allow',
          title: 'Allow in this workspace',
          action: true,
          disabled: disabled || !current,
          onPress: current && !disabled ? confirm : undefined,
          testID: 'ConfirmServiceWorkspace',
        },
        { key: 'cancel', title: 'Cancel', accessory: 'none', onPress: cancel },
      ],
    },
  ];
}
