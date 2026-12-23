import * as api from '@tloncorp/api';

import type {
  SettingsRowModel,
  SettingsSectionModel,
} from '../../../ui/components/SettingsList';
import { formatAutomationSchedule } from '../../../ui/components/formatAutomationSchedule';
import { modelLabel, providerName } from './planetBotModels';
import { itemGrant, taskDestination } from './planetBotSources';

export const pageTitles = {
  home: 'My bots',
  global: 'Global memory',
  connections: 'Connections',
  memory: 'Private memory',
  permissions: 'Tools and approvals',
  sources: 'Shared context',
  workspaces: 'Workspaces',
  skill: 'Skills',
  file: 'Working files',
  tasks: 'Scheduled tasks',
  activity: 'Recent runs',
};

export type BotPage = keyof typeof pageTitles;
export type EntryKind = 'global' | 'memory' | 'skill' | 'file';

export type EntryDraft =
  | { kind: 'create' }
  | { kind: 'profile'; nickname: string; avatar: string; bio: string }
  | {
      kind: 'model';
      model: string;
      provider?: api.BotProvider;
      revision?: string;
      zdr?: boolean;
    }
  | { kind: EntryKind; name?: string; body?: string; fact?: api.BotMemoryFact };

const toolLabels: Record<api.VirtualBotTool, string> = {
  calculate: 'Calculator',
  current_time: 'Current time',
  memory: 'Memory',
  history: 'Private conversation history',
  channel_history: 'Current workspace chat history',
  reactions: 'Message reactions',
  edit_skills: 'Edit skills',
  work: 'Private projects',
  skills: 'Skills',
  files: 'Working files',
  schedule: 'Scheduling',
  projects: 'Project search',
  subagents: 'Subagents',
  web: 'Web search and page reading',
  curl: 'HTTPS requests',
};

export function rosterSections(
  data: api.VirtualBots,
  select: (botShip: string) => void,
  create: () => void,
  global: () => void,
  connections: () => void
): SettingsSectionModel[] {
  return [
    {
      key: 'owner',
      title: 'Owner settings',
      rows: [
        {
          key: 'global',
          title: pageTitles.global,
          leading: { kind: 'icon', icon: 'ChannelNote' },
          badge: String(data.global.length),
          onPress: global,
          testID: 'OwnerMemory',
        },
        ...(data.services
          ? [
              {
                key: 'connections',
                title: pageTitles.connections,
                subtitle: 'Sign in once and choose which bots have access.',
                leading: { kind: 'icon' as const, icon: 'Link' as const },
                badge: String(data.services.length),
                onPress: connections,
                testID: 'OwnerConnections',
              },
            ]
          : []),
      ],
      footer: data.serviceWorkspaces
        ? 'New bots inherit global memory and connections set to All my bots.'
        : data.services
          ? 'New bots inherit global memory. Access to services starts off.'
          : 'New bots inherit global memory.',
    },
    {
      key: 'bots',
      title: 'On this planet',
      rows: [
        ...data.bots.map(
          (bot): SettingsRowModel => ({
            key: bot.id,
            title: bot.nickname || bot.id,
            subtitle: bot.id,
            leading: { kind: 'contact', contactId: bot.id },
            onPress: () => select(bot.id),
            testID: `PlanetBotRow:${bot.id}`,
          })
        ),
        {
          key: 'create',
          title: 'Create bot',
          leading: { kind: 'icon', icon: 'Add' },
          action: true,
          onPress: create,
          testID: 'CreatePlanetBot',
        },
      ],
    },
  ];
}

function conversations(
  bot: api.VirtualBot,
  targets: { name: string; title: string; subtitle?: string }[],
  busy: boolean,
  update: (edit: api.VirtualBotEdit) => void
): SettingsSectionModel[] {
  if (!targets.length) return [];
  return [
    {
      key: 'conversations',
      title: 'Conversations',
      rows: targets.map(({ name, title, subtitle }) => ({
        key: `chat-${name}`,
        title: `Chat about ${title}`,
        subtitle,
        leading: { kind: 'icon', icon: 'Send' },
        badge: bot.focus === name ? 'Active' : undefined,
        disabled: busy,
        onPress: () => update({ op: 'focus', bot: bot.id, name }),
        testID: `ChatAbout:${name}`,
      })),
      footer: 'Each conversation keeps its own history in the same DM.',
    },
  ];
}

function activeConversation(data: api.VirtualBots, name?: string) {
  if (!name) return;
  if (name.startsWith('file/')) return `Working file · ${name.slice(5)}`;
  const source = data.sources.find((entry) => entry.id === name);
  if (source) return `Channel · ${source.title || name}`;
  const item = itemGrant(data.sources, name);
  return item ? `${item.title} · ${item.kind}` : name;
}

export function memoryAndFiles(
  kind: EntryKind,
  data: api.VirtualBots,
  bot: api.VirtualBot | undefined,
  edit: (entry: EntryDraft) => void,
  busy: boolean,
  update: (edit: api.VirtualBotEdit) => void
): SettingsSectionModel[] {
  const facts = kind === 'global' ? data.global : (bot?.memory ?? []);
  const entries =
    kind === 'file' || kind === 'skill'
      ? Object.entries((kind === 'file' ? bot?.files : bot?.skills) ?? {}).map(
          ([name, body]) => ({ name, body, fact: undefined })
        )
      : facts.map((fact) => ({ name: fact.name, body: fact.body, fact }));
  entries.sort((a, b) => a.name.localeCompare(b.name));
  const description = {
    global:
      'Defaults for every bot, including future bots. Edit a saved fact to correct it for everyone.',
    memory: `Only ${bot?.nickname} uses these facts. A correction here can override a global preference for this bot.`,
    skill:
      'Each skill contains instructions for a repeatable task. Tool permissions still apply.',
    file: bot?.tools.includes('files')
      ? 'These text files belong to this bot and persist across conversations.'
      : 'Enable Working files in Tools and approvals to chat about these files.',
  };
  const addTitle = {
    global: 'Add global memory',
    memory: 'Add private memory',
    skill: 'Add skill',
    file: 'Add file',
  };
  return [
    ...(kind === 'file' && bot?.tools.includes('files')
      ? conversations(
          bot,
          entries.map(({ name }) => ({ name: `file/${name}`, title: name })),
          busy,
          update
        )
      : []),
    {
      key: kind,
      title: kind === 'file' && entries.length ? 'Edit files' : undefined,
      footer: description[kind],
      rows: [
        ...entries.map(({ name, body, fact }) => ({
          key: `entry-${name}`,
          title: name,
          subtitle: body,
          onPress: () => edit({ kind, name, body, fact }),
          testID: `BotEntry:${kind}:${name}`,
        })),
        {
          key: 'add',
          title: addTitle[kind],
          action: true,
          leading: { kind: 'icon', icon: 'Add' },
          onPress: () => edit({ kind }),
          testID: `AddBotEntry:${kind}`,
        },
      ],
    },
  ];
}

const toolDescriptions: Partial<Record<api.VirtualBotTool, string>> = {
  channel_history:
    'Read everyone’s messages in the current chat or thread, starting now.',
  reactions:
    'DM reactions require history. Workspace reactions require chat history and permission to act without approval.',
  work: 'Use /work in the main DM to review drafts and tasks. Only you and this bot have access.',
  edit_skills:
    'Let this bot edit and delete its own skills in DMs. Enable Skills first. Rehearsals also need Subagents.',
};

export function permissions(
  bot: api.VirtualBot,
  busy: boolean,
  update: (edit: api.VirtualBotEdit) => void,
  openConnections?: () => void
): SettingsSectionModel[] {
  const toggle = (name: api.VirtualBotTool): SettingsRowModel => ({
    key: name,
    title: toolLabels[name],
    subtitle: toolDescriptions[name],
    expanded: true,
    disabled: busy,
    toggle: {
      value: bot.tools.includes(name),
      onValueChange: (enabled) =>
        update({ op: 'tool', bot: bot.id, name, enabled }),
    },
    testID: `BotTool:${name}`,
  });
  const external = (name: api.VirtualBotTool) =>
    name === 'web' || name === 'curl';
  const network = api.virtualBotTools.filter(
    (name) => external(name) && bot.availableTools?.includes(name)
  );
  const sections: SettingsSectionModel[] = [
    {
      key: 'policy',
      title: 'Autonomous changes',
      rows: (
        [
          ['ask', 'Ask first'],
          ['allow', 'Allow'],
          ['deny', 'Deny'],
        ] as const
      ).map(([policy, title]) => ({
        key: policy,
        title,
        selected: policy === bot.policy,
        disabled: busy,
        onPress: () => update({ op: 'policy', bot: bot.id, body: policy }),
        testID: `BotPolicy:${policy}`,
      })),
      footer:
        'When asked, copy the full /approve or /deny command, including its confirmation code, into this bot’s DM. Disabled tools stay off.',
    },
    {
      key: 'tools',
      title: 'Allowed tools',
      rows: api.virtualBotTools
        .filter(
          (name) =>
            !external(name) &&
            (!toolDescriptions[name] || bot.availableTools?.includes(name))
        )
        .map(toggle),
    },
  ];
  if (network.length)
    sections.push({
      key: 'network',
      title: 'External requests',
      rows: network.map((name) => ({
        ...toggle(name),
        subtitle:
          name === 'web'
            ? 'Send search terms to the configured search service and read public pages.'
            : 'Send headers and data to external services, including requests that make changes.',
      })),
      footer:
        'Off by default. Requests may include information from this bot’s context. Choose Ask first above to review each outbound request.',
    });
  if (openConnections) {
    sections.push({
      key: 'services',
      rows: [
        {
          key: 'connections',
          title: pageTitles.connections,
          subtitle: 'Choose which connected services this bot can use.',
          onPress: openConnections,
          disabled: busy,
          testID: 'BotPage:connections',
        },
      ],
    });
  } else if (bot.connectors?.length)
    sections.push({
      key: 'connectors',
      title: 'MCP connectors',
      rows: bot.connectors.map((connector) => ({
        key: connector.id,
        title: connector.name || connector.id,
        subtitle: connector.id,
        expanded: true,
        disabled: busy,
        toggle: {
          value: connector.enabled,
          onValueChange: (enabled) =>
            update({
              op: 'connector',
              bot: bot.id,
              name: connector.id,
              permission: connector.permission,
              enabled,
            }),
        },
        testID: `BotConnector:${connector.id}`,
      })),
      footer:
        'Grant access to one configured service for this bot’s private conversations. Its tools can read and change data on that service.',
    });
  return sections;
}

export function sharedContext(
  data: api.VirtualBots,
  bot: api.VirtualBot,
  search: string,
  busy: boolean,
  update: (edit: api.VirtualBotEdit) => void,
  preview?: (name: string) => void
): SettingsSectionModel[] {
  const allowed = new Set(bot.grants);
  // Retain grants for sources that left the index, so the owner can revoke
  // them before a channel is rejoined or a document becomes available again.
  const sources = new Map(data.sources.map((source) => [source.id, source]));
  const channels = new Set(sources.keys());
  for (const id of allowed) {
    if (sources.has(id)) continue;
    const item = itemGrant(data.sources, id);
    sources.set(
      id,
      item ? { ...item, id } : { id, title: id, kind: 'Unavailable' }
    );
  }
  const item = itemGrant(data.sources, search);
  const channelAllowed =
    item &&
    data.sources.some(
      (source) => item.id.startsWith(`${source.id}/`) && allowed.has(source.id)
    );
  const term = search.trim().toLowerCase();
  const matches = (item ? [item] : [...sources.values()])
    .filter(
      ({ title, id, kind }) =>
        item ||
        [title, id, kind].some((text) => text.toLowerCase().includes(term))
    )
    // Keep source order stable as the owner grants or revokes access.
    .sort((a, b) => a.title.localeCompare(b.title) || a.id.localeCompare(b.id));
  const projects = bot.tools.includes('projects');
  const targets = matches
    .filter(({ id, kind }) => allowed.has(id) && kind !== 'Unavailable')
    .map(({ id, title, kind }) => ({
      name: id,
      title: title || id,
      subtitle: channels.has(id) ? id : kind,
    }));
  const rows = matches.map(
    ({ id, title, kind }): SettingsRowModel => ({
      key: id,
      title: title || id,
      subtitle: channels.has(id) ? `Entire channel · ${id}` : kind,
      disabled: busy || (allowed.size >= 16 && !allowed.has(id)),
      toggle: {
        value: allowed.has(id),
        onValueChange: (enabled) =>
          update({ op: 'grant', bot: bot.id, name: id, enabled }),
      },
      testID: `BotSource:${id}`,
    })
  );
  const help = !projects
    ? 'Project search is off. Enable it in Tools and approvals to use these sources.'
    : !item
      ? 'Paste a Messenger link for one note, file, message or reply. A channel switch grants the whole channel.'
      : channelAllowed
        ? 'This bot can access the whole channel. To limit it to this item, enable this switch and turn off the channel.'
        : 'This switch grants access only to this item.';
  return [
    ...(projects ? conversations(bot, targets, busy, update) : []),
    ...(projects &&
    preview &&
    bot.previewGrants &&
    targets.some(
      ({ name }) => !channels.has(name) && name.startsWith('buckets/')
    )
      ? [
          {
            key: 'bucket-previews',
            title: 'File contents',
            rows: targets
              .filter(
                ({ name }) => !channels.has(name) && name.startsWith('buckets/')
              )
              .map(({ name, title, subtitle }): SettingsRowModel => {
                const attached = bot.previewGrants?.includes(name);
                return {
                  key: 'share-' + name,
                  title: attached ? 'Text shared' : 'Share text and chat',
                  subtitle: `${title} · ${subtitle}`,
                  disabled: busy || attached,
                  testID: `SharePreview:${name}`,
                  onPress: () => preview(name),
                };
              }),
          },
        ]
      : []),
    {
      key: 'sources',
      title: item
        ? 'Access to one item'
        : `${allowed.size} of 16 sources allowed`,
      footer: `${help} Buckets share metadata by default. Allow a single file to share its text. Revoking access starts a fresh context.`,
      rows: rows.length
        ? rows
        : [
            {
              key: 'empty',
              title: term ? 'No matching sources' : 'No sources available',
              accessory: 'none',
            },
          ],
    },
  ];
}

function monthlyUsage(bot: api.VirtualBot): SettingsRowModel[] {
  if (!bot.tokenUsage) return [];
  const { startDate, totals } = bot.tokenUsage;
  return [
    {
      key: 'monthly-usage',
      title: 'Tokens this month',
      value: totals.totalTokens.toLocaleString(),
      subtitle: `${totals.input.toLocaleString()} input · ${totals.output.toLocaleString()} output across all providers since ${startDate} UTC`,
      accessory: 'none',
      testID: 'PlanetBotTokenUsage',
    },
  ];
}

export function botSections(
  data: api.VirtualBots,
  bot: api.VirtualBot,
  actions: {
    profile: () => void;
    message: () => void;
    mainDm: () => void;
    busy: boolean;
    systemPrompts: () => void;
    open: (page: BotPage) => void;
    edit: (entry: EntryDraft) => void;
    reset: () => void;
    retire: () => void;
  }
): SettingsSectionModel[] {
  const link = (page: BotPage, count?: number): SettingsRowModel => ({
    key: page,
    title: pageTitles[page],
    onPress: () => actions.open(page),
    badge: count === undefined ? undefined : String(count),
    testID: `BotPage:${page}`,
  });
  return [
    {
      key: 'identity',
      rows: [
        {
          key: 'profile',
          title: bot.nickname || bot.id,
          subtitle: bot.id,
          leading: { kind: 'contact', contactId: bot.id },
          prominent: true,
          value: 'Edit',
          onPress: actions.profile,
          testID: 'EditPlanetBotProfile',
        },
        {
          key: 'dm',
          title: 'Message',
          subtitle: activeConversation(data, bot.focus),
          leading: { kind: 'icon', icon: 'Send' },
          onPress: actions.message,
          testID: 'MessagePlanetBot',
        },
        ...(bot.focus
          ? [
              {
                key: 'main-dm',
                title: 'Return to main DM',
                action: true,
                disabled: actions.busy,
                onPress: actions.mainDm,
                testID: 'ReturnToMainDm',
              },
            ]
          : []),
      ],
    },
    {
      key: 'behavior',
      title: 'Behavior',
      rows: [
        {
          key: 'model',
          title: 'Default model',
          subtitle: bot.provider ? providerName(bot.provider) : undefined,
          value: modelLabel({ id: bot.model }),
          onPress: () =>
            actions.edit({
              kind: 'model',
              model: bot.model,
              provider: bot.provider,
              revision: bot.modelRevision,
              zdr: bot.zdr,
            }),
          testID: 'EditPlanetBotModel',
        },
        {
          key: 'prompts',
          title: 'System Prompts',
          onPress: actions.systemPrompts,
          testID: 'PlanetBotSystemPrompts',
        },
        ...(data.services
          ? [
              {
                ...link('connections'),
                value: String(
                  bot.connectors?.filter((c) => c.enabled).length ?? 0
                ),
              },
            ]
          : []),
        link('permissions'),
        link('skill', Object.keys(bot.skills).length),
        ...(bot.coordination
          ? [link('workspaces', bot.coordination.channels.length)]
          : []),
      ],
    },
    {
      key: 'knowledge',
      title: 'Memory and access',
      rows: [
        link('global', data.global.length),
        link('memory', bot.memory.length),
        link('sources', bot.grants.length),
      ],
      footer:
        'All your bots inherit global memory in your private conversations. Each has separate private memory and project access.',
    },
    {
      key: 'workspace',
      title: 'Files and tasks',
      rows: [
        link('file', Object.keys(bot.files).length),
        link('tasks', bot.tasks.length),
        ...(bot.runInspector ? [link('activity')] : []),
        ...monthlyUsage(bot),
        {
          key: 'reset',
          title: bot.focus ? 'Reset this conversation' : 'Reset DM context',
          accessory: 'none',
          onPress: actions.reset,
          testID: 'ResetPlanetBotDm',
        },
      ],
    },
    {
      key: 'retire',
      rows: [
        {
          key: 'retire',
          title: 'Delete bot',
          destructive: true,
          onPress: actions.retire,
          testID: 'DeletePlanetBot',
        },
      ],
    },
  ];
}

export function scheduledTasks(
  bot: api.VirtualBot,
  sources: api.VirtualBots['sources'],
  busy: boolean,
  actions: {
    edit: (task?: api.VirtualBotTask) => void;
    publicTask: () => void;
    remove: (task: api.VirtualBotTask, settled: boolean) => void;
    update: (edit: api.VirtualBotEdit) => void;
    message: () => void;
  }
): SettingsSectionModel[] {
  const allowed = bot.tools.includes('schedule');
  const sections: SettingsSectionModel[] = [
    {
      key: 'tasks',
      title: bot.tasks.length ? 'Scheduled tasks' : 'No scheduled tasks',
      rows: [
        ...(bot.taskControls
          ? [
              {
                key: 'add-task',
                title: 'New task',
                action: true,
                disabled: busy || !allowed,
                testID: 'NewPlanetBotTask',
                onPress: () => actions.edit(),
              },
            ]
          : []),
        ...(bot.taskControls && bot.taskChannels?.length
          ? [
              {
                key: 'add-public-task',
                title: 'New workspace task',
                action: true,
                disabled: busy || !allowed,
                testID: 'NewWorkspaceTask',
                onPress: actions.publicTask,
              },
            ]
          : []),
        {
          key: 'message',
          title: `Message ${bot.nickname}`,
          action: true,
          onPress: actions.message,
        },
      ],
      footer: !allowed
        ? 'Scheduling is off. Enable it in Tools and approvals to create a task.'
        : bot.taskControls
          ? 'Create a recurring task here or ask for a reminder in your DM.'
          : 'To add a schedule, ask this bot in your DM.',
    },
  ];
  for (const task of bot.tasks) {
    const { id, revision, label, state, workspace } = task;
    const target = workspace ? { workspace } : {};
    const live = state === 'active' || state === 'paused';
    const editable =
      live &&
      bot.taskControls &&
      revision &&
      !task.once &&
      task.kind === 'prompt';
    const time = !task.schedule
      ? undefined
      : task.once
        ? task.schedule
        : formatAutomationSchedule({
            schedule: { kind: 'cron', expr: task.schedule, tz: task.timezone },
          });
    const rows: SettingsRowModel[] = [
      {
        key: id,
        title: label,
        expanded: true,
        subtitle: [
          workspace
            ? taskDestination(sources, workspace)
            : bot.taskChannels?.length
              ? task.thread
                ? 'DM thread'
                : 'DM'
              : null,
          task.deliveryMode === 'none' ? 'Quiet' : null,
          time,
          state,
          task.remaining != null ? `${task.remaining} left` : null,
        ]
          .filter(Boolean)
          .join(' · '),
        disabled: busy || !!task.busy || !allowed,
        onPress: editable ? () => actions.edit(task) : undefined,
        testID: `PlanetBotTask:${id}`,
      },
    ];
    if (live && bot.taskControls && revision) {
      rows.push({
        key: `active-${id}`,
        title: 'Active',
        testID: `TogglePlanetBotTask:${id}`,
        disabled: busy || !!task.busy || (state === 'paused' && !allowed),
        toggle: {
          value: state === 'active',
          onValueChange: (on) =>
            actions.update({
              ...target,
              op: on ? 'resume' : 'pause',
              bot: bot.id,
              name: id,
              revision,
            }),
        },
      });
    }
    if (task.execution || task.delivery) {
      rows.push({
        key: `last-${id}`,
        title: 'Last run',
        subtitle: [task.execution, task.delivery].filter(Boolean).join(' · '),
      });
    }
    if (task.retryable && revision && bot.taskControls && allowed) {
      rows.push({
        key: `retry-${id}`,
        title: 'Retry failed run',
        action: true,
        disabled: busy || !!task.busy,
        onPress: () =>
          actions.update({
            op: 'retry',
            bot: bot.id,
            name: id,
            revision,
            ...target,
          }),
      });
    }
    if (live || (task.clearable && revision && bot.taskControls)) {
      rows.push({
        key: `remove-${id}`,
        title: live ? 'Cancel task' : 'Clear task',
        destructive: true,
        disabled: busy,
        accessory: 'none',
        testID: live ? `CancelPlanetBotTask:${id}` : `ClearPlanetBotTask:${id}`,
        onPress: () => actions.remove(task, !live),
      });
    }
    sections.push({
      key: `task-${id}`,
      rows,
      footer: task.reason || undefined,
    });
  }
  return sections;
}
