import type {
  StewardCommand,
  StewardCommandArg,
  StewardSubcommand,
} from '@tloncorp/api';

// The commands a Harness bot publishes, written by hand from `+commands`,
// `+model-commands`, `+model-default-commands` and `+work-commands` in
// packages/harness/desk/sur/harness-command.hoon, in the JSON shape of the
// steward command list (TLON-7690).

const line = (help: string, optional = true): StewardCommandArg => ({
  type: 'line',
  help,
  optional,
});

const switchArg: StewardCommandArg = {
  type: { fork: [{ tell: 'on' }, { tell: 'off' }] },
  help: 'switch',
  optional: true,
};

const answerArgs: StewardCommandArg[] = [
  { type: 'word', help: 'request id', optional: true, live: true },
  { type: 'word', help: 'button token', optional: true },
];

const modelDefaultCommands: StewardSubcommand[] = [
  {
    name: 'all',
    description: 'Preview putting every conversation back on the default',
    args: [{ type: { tell: 'confirm' }, help: 'apply it', optional: true }],
  },
];

const modelCommands: StewardSubcommand[] = [
  {
    name: 'default',
    description: 'Follow the default model, including later changes',
    args: [
      {
        type: { cmd: modelDefaultCommands },
        help: 'every conversation',
        optional: true,
      },
    ],
  },
];

const work = (name: string, description: string, help: string) => ({
  name,
  description,
  args: [line(help)],
});

export const workCommands: StewardSubcommand[] = [
  work('help', 'Explain the work commands', 'topic'),
  work('projects', 'List projects', 'all, or a JSON filter'),
  work('project', 'Open a project', 'project'),
  work('tasks', 'List tasks', 'all, or a JSON filter'),
  work('task', 'Open a task', 'task'),
  work('proposals', 'List drafts waiting for review', 'JSON filter'),
  work('proposal', 'Open a draft', 'draft'),
  work('artifact', 'Read a saved document', 'document'),
  work('project-new', 'Create a project', 'title'),
  work('task-new', 'Create a task', 'title'),
  work('task-send', "Prepare sending a task's result here", 'task'),
  work('finish', 'Mark a task complete', 'task'),
  work('more', "Show a task's other actions", 'task'),
  work('accept', 'Accept a draft', 'draft'),
  work('decline', 'Decline a draft', 'draft'),
  work('result', 'Show a prepared change or its receipt', 'request'),
  work('confirm', 'Carry out a prepared change', 'request'),
  work('reject', 'Cancel a prepared change', 'request'),
  work('details', 'Show a prepared change in full', 'request'),
];

// Every command not named here weighs 0.
const weights: Record<string, number> = {
  help: 7,
  status: 6,
  model: 5,
  models: 4,
  context: 3,
  compact: 2,
  new: 1,
};

const command = (
  name: string,
  description: string,
  args: StewardCommandArg[],
  ownerOnly = false
): StewardCommand => ({
  name,
  description,
  ownerOnly,
  args,
  weight: weights[name] ?? 0,
});

export const harnessCommands: StewardCommand[] = [
  command('help', 'List conversation commands', []),
  command('status', 'Show model, tool grants and token usage', []),
  command('model', 'Show or change model and provider', [
    {
      type: { fork: [{ tell: 'list' }, { cmd: modelCommands }, 'word'] },
      help: 'model or provider/model',
      optional: true,
      live: true,
    },
  ]),
  command('models', "List connected providers or a provider's models", [
    { type: 'word', help: 'provider', optional: true, live: true },
    { type: { fork: [{ tell: 'all' }, 'numb'] }, help: 'page', optional: true },
  ]),
  command('zdr', 'Show or set zero data retention routing', [switchArg]),
  command('context', 'Inspect or change the working window', [
    {
      type: { fork: [{ tell: 'long' }, { tell: 'default' }] },
      help: 'window',
      optional: true,
    },
  ]),
  command(
    'compact',
    'Summarize older exchanges using the current provider',
    []
  ),
  command('new', 'Start a fresh session; settings and history are kept', []),
  command('memory', 'Inspect or control shared memory', [
    {
      type: { fork: [{ tell: 'on' }, { tell: 'off' }, 'line'] },
      help: 'switch or query',
      optional: true,
    },
  ]),
  command('remember', 'Save or replace a shared memory', [
    { type: 'word', help: 'name', optional: false },
    line('text', false),
  ]),
  command('forget', 'Forget a memory without erasing source history', [
    { type: 'word', help: 'name', optional: false, live: true },
  ]),
  command('work', 'Read work or prepare a human-confirmed change', [
    {
      type: { fork: [{ cmd: workCommands }, 'word'] },
      help: 'action',
      optional: true,
    },
    line('JSON for a Workspace action'),
  ]),
  command('proactive', 'Show or set unprompted messages in your DM', [
    switchArg,
  ]),
  command('stop', 'Cancel current and queued work', []),
  command('pending', 'List the open requests and their ids', [], true),
  command('banned', 'List blocked ships', [], true),
  command(
    'allow',
    'Approve a request, giving access where the ship asked',
    answerArgs,
    true
  ),
  command(
    'reject',
    'Decline a request; the ship may ask again',
    answerArgs,
    true
  ),
  command(
    'ban',
    'Decline a request and block the ship that sent it',
    answerArgs,
    true
  ),
  command(
    'unban',
    'Unblock a ship',
    [{ type: 'ship', help: 'ship', optional: false, live: true }],
    true
  ),
  command(
    'revoke',
    "Take back a ship's access in one place, dm or a channel",
    [
      { type: 'ship', help: 'ship', optional: false, live: true },
      {
        type: { fork: [{ tell: 'dm' }, 'word'] },
        help: 'dm or channel nest',
        optional: true,
      },
    ],
    true
  ),
  command(
    'owner-listen',
    'Show or set whether the owner is heard without a mention',
    [
      {
        type: { fork: [{ tell: 'all' }, 'word'] },
        help: 'channel nest',
        optional: false,
      },
      switchArg,
    ],
    true
  ),
];
