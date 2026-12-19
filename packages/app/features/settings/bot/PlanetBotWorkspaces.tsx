import type * as api from '@tloncorp/api';
import { newBotWorkspaceKey } from '@tloncorp/shared/store';
import { useState } from 'react';

import {
  type SettingsRowModel,
  type SettingsSectionModel,
  SettingsListScreenView,
} from '../../../ui/components/SettingsList';
import { planetBotHeading } from './planetBotHeading';

type Source = api.VirtualBots['sources'][number];
type Bot = api.VirtualBot & { coordination: api.BotCoordination };
export type WorkspaceDraft =
  | { kind: 'create' }
  | { kind: 'rules' }
  | { kind: 'chat'; id: string };

const size = (text: string) => new TextEncoder().encode(text).length;
const modes = [
  [
    'off',
    'Off',
    'Stop listening and clear this chat’s bot history. Messenger messages stay.',
  ],
  [
    'mentions',
    'Mentions and replies',
    'Respond when addressed by name or in a reply to this bot.',
  ],
  [
    'all',
    'All messages',
    'Also answer messages that don’t address another bot.',
  ],
] as const;

type Props = {
  data: api.VirtualBots;
  bot: Bot;
  busy: boolean;
  update: (edit: api.VirtualBotEdit) => void;
};
type WorkspaceListProps = Props & {
  search: string;
  edit: (draft: WorkspaceDraft) => void;
};

function channelName(source?: Source) {
  if (!source) return 'Unavailable chat';
  return (
    [source.workspace, source.title].filter(Boolean).join(' · ') || source.id
  );
}

function roleSummary(bot: Bot) {
  const { create, accept, used, brief, project } = bot.coordination;
  if (create && bot.policy === 'deny')
    return 'Creation blocked in Tools and approvals';
  if (create && project)
    return bot.policy === 'ask'
      ? 'Ask before sharing a project post'
      : 'Can start from a project chat';
  if (create && brief && !used) {
    return bot.policy === 'ask'
      ? 'Ask before starting'
      : 'One assignment ready';
  }
  if (used && create) return 'Assignment already used';
  return accept ? 'Can join other bots’ workspaces' : 'Manual setup only';
}

export function workspaceSections({
  data,
  bot,
  busy,
  edit,
  search,
  update,
}: WorkspaceListProps): SettingsSectionModel[] {
  const { channels, pending, ownerListen } = bot.coordination;
  const labels = new Map(data.sources.map((row) => [row.id, row]));
  const query = search.trim().toLowerCase();
  const visible = (id: string) =>
    !query ||
    `${id} ${channelName(labels.get(id))}`.toLowerCase().includes(query);
  const canPair = data.bots.length > 1;
  const sections: SettingsSectionModel[] = [
    {
      key: 'coordination',
      rows: [
        {
          key: 'new',
          title: 'Create workspace',
          leading: { kind: 'icon', icon: 'Add' },
          subtitle: canPair
            ? 'Choose a second bot and a shared task'
            : 'Create a second bot first',
          onPress: () => edit({ kind: 'create' }),
          disabled: busy || !canPair,
          testID: 'CreateBotWorkspace',
        },
        {
          key: 'automatic',
          title: 'Role and permissions',
          subtitle: roleSummary(bot),
          onPress: () => edit({ kind: 'rules' }),
          disabled: busy,
          testID: 'BotWorkspaceRules',
        },
      ],
      footer:
        'Bots in a chat use their public roles and that conversation. Your DMs, saved memories, files and project search stay private.',
    },
  ];
  if (pending.length)
    sections.push({
      key: 'starting',
      title: 'Setup',
      rows: pending.map((item) => ({
        key: item.id,
        title: item.title,
        subtitle:
          item.step === 'failed'
            ? 'Setup stopped. Check Workspaces for an empty group.'
            : item.step === 'chat'
              ? 'Connecting chat…'
              : 'Creating workspace…',
        ...(item.step === 'failed'
          ? {
              value: 'Dismiss',
              onPress: () =>
                update({ op: 'dismiss', bot: bot.id, name: item.id }),
            }
          : {}),
        disabled: busy,
      })),
    });
  if (ownerListen !== undefined)
    sections.push({
      key: 'listening',
      rows: [
        {
          key: 'owner-listen',
          title: 'Listen for my messages',
          toggle: {
            value: ownerListen,
            onValueChange: (enabled) =>
              update({ op: 'listen', bot: bot.id, enabled }),
          },
          disabled: busy,
          testID: 'BotOwnerListen',
        },
      ],
      footer:
        'In chats you host, this bot can hear you without a mention and stay quiet when a reply would not help. Each chat has a separate choice. All messages mode still applies.',
    });
  const joined = new Set(channels.map((c) => c.id));
  const chat = (id: string, seat?: api.BotParticipation): SettingsRowModel => {
    const source = labels.get(id);
    const others = data.bots.filter(
      (peer) =>
        peer.id !== bot.id &&
        peer.coordination?.channels.some((row) => row.id === id)
    );
    const detail = [
      seat?.mode === 'all'
        ? 'All messages'
        : seat?.ownerListen && ownerListen
          ? 'You and mentions'
          : 'Mentions',
      seat?.guests ? 'All members' : 'You and bots',
      ...others.map((entry) => entry.nickname || entry.id),
    ];
    return {
      key: id,
      title: channelName(source),
      subtitle: !source ? id : seat ? detail.join(' · ') : source.group || id,
      testID: `BotChatSettings:${id}`,
      disabled: busy,
      onPress: () => edit({ kind: 'chat', id }),
    };
  };
  const enabled = channels.filter((seat) => visible(seat.id));
  if (enabled.length)
    sections.push({
      key: 'active',
      title: 'Participating',
      rows: enabled.map((seat) => chat(seat.id, seat)),
      footer: `Type @${bot.nickname || bot.id} to ask this bot. Start a reply with a teammate’s name to pass work along.`,
    });
  const available = data.sources.filter(
    (row) => row.kind === 'chat' && !joined.has(row.id) && visible(row.id)
  );
  if (available.length || !enabled.length)
    sections.push({
      key: 'available',
      title: 'Add to an existing chat',
      rows: available.length
        ? available.slice(0, 50).map((source) => chat(source.id))
        : [
            {
              key: 'empty',
              title: query ? 'No matching chats' : 'No more chats available',
            },
          ],
      footer:
        available.length > 50
          ? 'Showing 50 chats. Search by chat or workspace name.'
          : 'You control participation separately for each bot and each chat.',
    });
  return sections;
}

type EditorProps = Props & {
  draft: WorkspaceDraft;
  close: () => void;
  openChat: (id: string, group: string) => void;
};

export function PlanetBotWorkspaceEditor({
  data,
  bot,
  busy,
  update,
  draft,
  close,
  openChat,
}: EditorProps) {
  const rules = bot.coordination;
  const peers = data.bots.filter((entry) => entry.id !== bot.id);
  const id = draft.kind === 'chat' ? draft.id : '';
  const slot = rules.channels.find((c) => c.id === id);
  const source = data.sources.find((entry) => entry.id === id);
  const [key] = useState(() =>
    draft.kind === 'create' ? newBotWorkspaceKey() : ''
  );
  const [peer, setPeer] = useState(peers.length === 1 ? peers[0].id : '');
  const [label, setLabel] = useState('');
  const [task, setTask] = useState('');
  const [accept, setAccept] = useState(rules.accept);
  const [create, setCreate] = useState(rules.create);
  const [publicRole, setPublicRole] = useState(rules.role);
  const [assignment, setAssignment] = useState(rules.brief);
  const [sourceId, setSourceId] = useState(rules.project ?? '');
  const [mode, setMode] = useState<api.BotParticipation['mode'] | 'off'>(
    slot?.mode ?? 'off'
  );
  const [members, setMembers] = useState(slot?.guests ?? false);
  const [listen, setListen] = useState(slot?.ownerListen ?? false);
  const sections: SettingsSectionModel[] = [];
  const name = bot.nickname || bot.id;
  const toggle = (
    key: string,
    title: string,
    value: boolean,
    onValueChange: (value: boolean) => void
  ): SettingsRowModel => ({
    key,
    title,
    toggle: { value, onValueChange },
    disabled: busy,
    testID: `BotWorkspace:${key}`,
  });
  const field = (
    key: string,
    title: string,
    value: string,
    onChangeText: (value: string) => void,
    placeholder: string,
    bytes: number,
    description?: string,
    lines = 4
  ) => {
    sections.push({
      key,
      title,
      rows: [
        {
          key,
          title,
          textField: {
            value,
            onChangeText,
            lines,
            placeholder,
            capitalization: 'sentences',
          },
          disabled: busy,
          testID: `BotWorkspace:${key}`,
        },
      ],
      footer:
        size(value.trim()) > bytes
          ? `Shorten this text to ${bytes} bytes.`
          : description,
    });
  };
  let title: string;
  let valid: boolean;
  let submit: api.VirtualBotEdit;
  if (draft.kind === 'create') {
    title = 'Create workspace';
    field(
      'title',
      'Workspace name',
      label,
      setLabel,
      'Launch planning',
      128,
      undefined,
      1
    );
    sections.push({
      key: 'peers',
      title: `Pair ${name} with`,
      rows: peers.map((entry) => ({
        key: entry.id,
        title: entry.nickname || entry.id,
        subtitle: entry.id,
        selected: peer === entry.id,
        disabled: busy,
        onPress: () => setPeer(entry.id),
        leading: { kind: 'contact', contactId: entry.id },
        testID: `BotTeammate:${entry.id}`,
      })),
    });
    field(
      'task',
      'Shared task',
      task,
      setTask,
      'Draft a launch announcement and review it together.',
      2048,
      `Your planet will host a secret workspace. ${name} will post this task, ask the other bot to respond, and answer your messages. Use @ to address either bot. No other people are invited.`
    );
    valid =
      !!label.trim() &&
      size(label.trim()) <= 128 &&
      !!task.trim() &&
      size(task.trim()) <= 2048 &&
      peers.some((b) => b.id === peer);
    submit = {
      op: 'workspace',
      bot: bot.id,
      name: peer,
      key,
      title: label.trim(),
      body: task.trim(),
    };
  } else if (draft.kind === 'rules') {
    title = 'Role and permissions';
    field(
      'role',
      'Public role',
      publicRole,
      setPublicRole,
      'Review plans and flag missing details.',
      1024,
      'These instructions apply in every chat this bot joins. Leave out private information.'
    );
    sections.push({
      key: 'autonomy',
      title: 'Working with other bots',
      rows: [
        toggle('accept', 'Accept tasks from other bots', accept, setAccept),
        toggle('create', 'Let this bot create workspaces', create, setCreate),
      ],
      footer:
        'Applies to new workspaces started by bots on this planet. You can still set up a workspace yourself. Existing chats have separate controls.',
    });
    const project = create ? sourceId : '';
    const candidates = data.sources.filter(
      (s) =>
        s.kind === 'chat' &&
        s.id.startsWith(`chat/${data.owner}/`) &&
        bot.tools.includes('projects') &&
        bot.grants.includes(s.id)
    );
    if (create) {
      const eligible = peers
        .filter(
          (b) =>
            b.coordination?.accept &&
            (!project ||
              (b.tools.includes('projects') && b.grants.includes(project)))
        )
        .map((b) => b.nickname);
      const note =
        bot.policy === 'deny'
          ? 'Changes are denied in Tools and approvals.'
          : eligible.length === 0
            ? project
              ? 'No eligible teammate yet. Another bot needs access to the same chat and “Accept tasks” enabled.'
              : 'Enable “Accept tasks” for at least one other bot.'
            : `${bot.policy === 'ask' ? 'You’ll need to approve the request in your DM.' : 'The bot can start during a DM or an authorized scheduled task.'} Eligible teammates include ${eligible.join(', ')}.`;
      if (rules.project !== undefined) {
        sections.push({
          key: 'source',
          title: 'Where tasks come from',
          rows: [
            {
              key: 'single',
              title: 'One approved assignment',
              selected: !project,
              onPress: () => setSourceId(''),
              disabled: busy,
              testID: 'BotWorkspace:single',
            },
            ...candidates.map((chat) => ({
              key: `project:${chat.id}`,
              title: channelName(chat),
              subtitle: 'Let this bot choose when to collaborate',
              selected: project === chat.id,
              onPress: () => setSourceId(chat.id),
              disabled: busy,
              testID: `BotWorkspace:project:${chat.id}`,
            })),
            ...(project && !candidates.some((chat) => chat.id === project)
              ? [
                  {
                    key: 'unavailable',
                    title: 'Project chat unavailable',
                    subtitle: 'Choose another source or turn off creation.',
                    disabled: true,
                  },
                ]
              : []),
          ],
          footer: project
            ? `${name} can copy your newest plain-text post from this chat into a secret workspace once. Only new posts after setup qualify. Edits, replies and other authors are excluded. Both bots need access to this chat in Shared context. ${note}`
            : 'To use a project chat, grant access to a chat you host in Shared context and enable project search.',
        });
      }
      if (!project)
        field(
          'brief',
          'Approved public assignment',
          assignment,
          setAssignment,
          'Prepare a weekly review of the launch plan.',
          2048,
          `The bot may post this exact assignment in one new secret workspace. ${note}`
        );
      if (!project && rules.used && assignment.trim() === rules.brief)
        sections.push({
          key: 'used',
          rows: [
            {
              key: 'used',
              title: 'Assignment already used',
              subtitle:
                'Enter a different assignment to authorize another workspace.',
            },
          ],
        });
    }
    const role = publicRole.trim();
    const brief = project ? '' : assignment.trim();
    valid =
      (!create ||
        (project ? candidates.some((chat) => chat.id === project) : !!brief)) &&
      size(brief) <= 2048 &&
      size(role) <= 1024 &&
      (create !== rules.create ||
        accept !== rules.accept ||
        role !== rules.role ||
        brief !== rules.brief ||
        project !== (rules.project ?? ''));
    submit = {
      op: 'coordination',
      bot: bot.id,
      accept,
      create,
      role,
      brief,
      ...(rules.project !== undefined && { project }),
    };
  } else {
    title = channelName(source);
    if (slot && source)
      sections.push({
        key: 'open',
        rows: [
          {
            key: 'open',
            title: 'Open chat',
            action: true,
            disabled: busy,
            testID: 'OpenWorkspaceChat',
            onPress: () => openChat(id, slot.group),
          },
        ],
      });
    sections.push({
      key: 'modes',
      title: `When should ${name} answer?`,
      rows: modes.map(([value, title, subtitle]) => ({
        key: value,
        title,
        subtitle,
        selected: value === mode,
        disabled: busy || (!source && value !== 'off'),
        onPress: () => setMode(value),
        testID: `BotAnswer:${value}`,
      })),
    });
    const remote = !id.startsWith(`chat/${data.owner}/`);
    const verified = !!rules.verifiedOwnerPosts;
    const canListen = !remote && rules.ownerListen !== undefined;
    if (mode === 'mentions' && canListen) {
      sections.push({
        key: 'owner-listen',
        rows: [
          toggle(
            'owner-listen',
            'Also listen for my messages',
            listen,
            setListen
          ),
        ],
        footer: rules.ownerListen
          ? 'Other members still need a mention or a direct reply.'
          : 'Turn on Listen for my messages in Workspaces for this choice to apply.',
      });
    }
    if (mode !== 'off')
      sections.push({
        key: 'audience',
        title: 'Who can ask?',
        rows: [toggle('members', 'Allow other members', members, setMembers)],
        footer: remote
          ? verified
            ? 'Your messages need a verified signature here. Turn on Allow other members for requests from others. Everyone in the chat can read replies.'
            : 'This chat is hosted by another ship. Enable members to accept messages from that host. All replies are visible to the chat.'
          : 'Only you and the bots you added here can trigger replies by default. Everyone with chat access can read them.',
      });
    const guests = mode !== 'off' && members;
    valid =
      (!remote || verified || guests || mode === 'off') &&
      (mode !== (slot?.mode ?? 'off') ||
        guests !== !!slot?.guests ||
        (canListen && mode === 'mentions' && listen !== !!slot?.ownerListen));
    submit = {
      op: 'participate',
      bot: bot.id,
      name: id,
      mode,
      guests,
      ...(canListen && mode !== 'off' ? { ownerListen: listen } : {}),
    };
    if (slot && valid)
      sections.push({
        key: 'change',
        rows: [
          {
            key: 'reset',
            title: 'This starts a fresh bot conversation',
            subtitle: 'Earlier messages stay in Messenger.',
          },
        ],
      });
  }
  return (
    <SettingsListScreenView
      title={planetBotHeading(title, bot, data.bots)}
      maxWidth={600}
      sections={sections}
      showsBackOnWideWindows
      onBackPressed={() => {
        if (!busy) close();
      }}
      loadingSubtitle={
        busy && draft.kind === 'create'
          ? 'Creating workspace and connecting bots…'
          : null
      }
      rightActions={[
        {
          id: 'save',
          text: busy ? 'Saving…' : draft.kind === 'create' ? 'Create' : 'Save',
          disabled: busy || !valid,
          prominent: true,
          onPress: !busy && valid ? () => update(submit) : undefined,
          testID: 'SaveWorkspaceSettings',
        },
      ]}
    />
  );
}
