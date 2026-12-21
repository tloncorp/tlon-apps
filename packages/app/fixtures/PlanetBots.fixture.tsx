import type { BotProvider, VirtualBot, VirtualBots } from '@tloncorp/api';
import { useState } from 'react';

import { PlanetModelSelect } from '../features/settings/bot/PlanetModelSelect';
import { PlanetProviderSelect } from '../features/settings/bot/PlanetProviderSelect';
import {
  PlanetBotWorkspaceEditor,
  workspaceSections,
} from '../features/settings/bot/PlanetBotWorkspaces';
import { PlanetBotEditor } from '../features/settings/bot/PlanetBotEditor';
import { connectionAccessSections } from '../features/settings/bot/planetConnectionAccess';
import {
  permissions,
  rosterSections,
  sharedContext,
} from '../features/settings/bot/planetBotSections';
import { SettingsList } from '../ui/components/SettingsList';

const scout: VirtualBot = {
  id: '~sampel-sampel',
  nickname: 'Scout',
  model: 'gpt-6.3-astra',
  files: {},
  skills: {},
  memory: [],
  tasks: [],
  sessions: [],
  prompts: {},
  tools: ['calculate', 'projects'],
  policy: 'ask',
  grants: ['chat/~zod/roadmap'],
};
const example: VirtualBots = {
  owner: '~zod',
  bots: [scout, { ...scout, id: '~marzod', nickname: 'Quill' }],
  global: [
    {
      name: 'timezone',
      body: 'Eastern time',
      revision: '5',
      at: '~2026.12.17',
      source: 'Settings',
    },
  ],
  sources: [
    { id: 'chat/~zod/roadmap', kind: 'chat', title: 'Roadmap' },
    { id: 'notes/~zod/notebook', kind: 'notes', title: 'Product notes' },
    { id: 'buckets/~zod/builds', kind: 'buckets', title: 'Design files' },
  ],
};
const seated = {
  ...scout,
  coordination: {
    accept: true,
    create: false,
    brief: '',
    role: 'Check the facts.',
    used: false,
    channels: [],
    pending: [],
  },
};
const noop = () => {};

const service = {
  id: 'oauth-github',
  permission: 'oauth/github/demo',
  name: 'GitHub',
  provider: 'github',
  mode: 'selected' as const,
  workspaces: ['~zod/review'],
  enabled: false,
};
const connections: VirtualBots = {
  ...example,
  services: [service],
  bots: example.bots.map((bot) => ({
    ...bot,
    policy: 'allow',
    connectors: [{ ...service, enabled: bot.id === scout.id }],
  })),
  serviceWorkspaces: [
    { id: '~zod/review', title: 'Code review', audience: 'one', others: [] },
    { id: '~zod/roadmap', title: 'Roadmap', audience: 'two', others: ['~nec'] },
  ],
};

function ModelField() {
  const [provider, setProvider] = useState<BotProvider>('openai-device');
  const [model, setModel] = useState<string>();
  const models =
    provider === 'openai-device'
      ? [
          { id: scout.model, name: 'GPT-6.3 Astra' },
          { id: 'gpt-6-luna', name: 'GPT-6 Luna' },
        ]
      : provider === 'claude-code'
        ? [
            { id: 'claude-sonnet', name: 'Claude Sonnet' },
            { id: 'claude-opus', name: 'Claude Opus' },
          ]
        : [];
  return (
    <SettingsList
      maxWidth={600}
      sections={[
        {
          key: 'provider',
          rows: [],
          element: (
            <PlanetProviderSelect
              providers={[
                { id: 'openai-device', connected: true },
                { id: 'claude-code', connected: true },
                { id: 'xai-device', connected: false },
                { id: 'openrouter', connected: false },
              ]}
              value={provider}
              onChange={(next) => {
                setProvider(next);
                setModel(undefined);
              }}
              disabled={false}
              description="Changes apply only to Scout."
            />
          ),
        },
        {
          key: 'model',
          rows: [],
          element: (
            <PlanetModelSelect
              key={provider}
              models={models}
              value={model ?? models[0]?.id ?? ''}
              onChange={setModel}
              disabled={!models.length}
              description={
                models.length
                  ? undefined
                  : 'Connect this provider to choose a model.'
              }
            />
          ),
        },
      ]}
    />
  );
}
export default {
  Model: <ModelField />,
  ConnectionAccess: (
    <SettingsList
      maxWidth={600}
      sections={connectionAccessSections(
        connections,
        service,
        false,
        noop,
        noop
      )}
    />
  ),
  Workspaces: (
    <SettingsList
      maxWidth={600}
      sections={workspaceSections({
        data: example,
        bot: seated,
        search: '',
        busy: false,
        edit: noop,
        update: noop,
      })}
    />
  ),
  WorkspaceRules: (
    <PlanetBotWorkspaceEditor
      data={example}
      bot={seated}
      busy={false}
      update={noop}
      close={noop}
      openChat={noop}
      draft={{ kind: 'rules' }}
    />
  ),
  Roster: (
    <SettingsList
      maxWidth={600}
      sections={rosterSections(example, noop, noop, noop, noop)}
    />
  ),
  Permissions: (
    <SettingsList maxWidth={600} sections={permissions(scout, false, noop)} />
  ),
  Sources: (
    <SettingsList
      maxWidth={600}
      sections={sharedContext(example, scout, '', false, noop)}
    />
  ),
  Memory: (
    <PlanetBotEditor
      draft={{ kind: 'global', ...example.global[0], fact: example.global[0] }}
      data={example}
      busy={false}
      close={noop}
      save={noop}
    />
  ),
};
