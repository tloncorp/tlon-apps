import type { Entry } from './types';

// The owner's side of the automation module: the mirror of a bot's scheduled
// tasks and the edit loop. The routes are a release older than their `since`,
// which is the release that added a task's delivery block: the client always
// reads and sends one.
//
// Still bot-facing, and excluded by oxlint/desk-request-scope.json: the bot's
// own side of automation (the harness feed and its finalize route).
export const steward = {
  automationTasks: {
    kind: 'scry',
    agent: 'steward',
    path: '/v1/automation/tasks',
    since: '12.3.1',
    guardedBy: 'deskSupportsAutomations',
  },
  automationTasksFeed: {
    kind: 'subscribe',
    agent: 'steward',
    path: '/v1/automation/tasks',
    since: '12.3.1',
    guardedBy: 'deskSupportsAutomations',
  },
  automationTasksHttp: {
    kind: 'http',
    agent: 'steward',
    method: 'GET',
    path: '/steward/~/v1/automation/tasks',
    since: '12.3.1',
    guardedBy: 'deskSupportsAutomations',
  },
  automationEdit: {
    kind: 'http',
    agent: 'steward',
    method: 'POST',
    path: '/steward/~/v1/automation',
    since: '12.3.1',
    guardedBy: 'deskSupportsAutomations',
  },
  automationRequest: {
    kind: 'http',
    agent: 'steward',
    method: 'GET',
    path: '/steward/~/v1/automation/request/{requestId}',
    since: '12.3.1',
    guardedBy: 'deskSupportsAutomations',
  },
  lensRecent: {
    kind: 'scry',
    agent: 'steward',
    path: '/v1/lens/recent',
    since: '12.2.0',
  },
  lensRecentN: {
    kind: 'scry',
    agent: 'steward',
    path: '/v1/lens/recent/{count}',
    since: '12.2.0',
  },
  lensRun: {
    kind: 'scry',
    agent: 'steward',
    path: '/v1/lens/run/{bot}/{lens}',
    since: '12.2.0',
  },
  lensSince: {
    kind: 'scry',
    agent: 'steward',
    path: '/v1/lens/since/{time}',
    since: '12.2.0',
  },
  bots: {
    kind: 'scry',
    agent: 'steward',
    path: '/v1/bots',
    since: '12.5.0',
    guardedBy: 'deskSupportsStewardBots',
  },
  // Every slash command list the owner's ship holds, and the local feed of
  // their changes.
  commands: {
    kind: 'scry',
    agent: 'steward',
    path: '/v1/commands',
    since: '12.7.0',
    guardedBy: 'deskSupportsBotCommands',
  },
  commandsFeed: {
    kind: 'subscribe',
    agent: 'steward',
    path: '/v1/commands/lists',
    since: '12.7.0',
    guardedBy: 'deskSupportsBotCommands',
  },
  // The values one of a bot's live command arguments takes, read from the bot
  // through the owner's ship: one answer, then the path is closed. `address`
  // is a single segment, written as (scot %t); `names` is the command and any
  // subcommands, and `index` the argument's 1-based place among theirs.
  commandsCompletions: {
    kind: 'subscribe',
    agent: 'steward',
    path: '/v1/commands/completions/{bot}/{address}/{names*}/{index}',
    since: '12.7.0',
    guardedBy: 'deskSupportsCommandCompletions',
  },
  // Every bot's default and pinned models the owner's ship holds, the local
  // feed of their changes, and a change to one conversation's model: the
  // client watches the request path, then pokes the edit, and the bot's
  // answer arrives there once before the path is closed.
  models: {
    kind: 'scry',
    agent: 'steward',
    path: '/v1/models',
    since: '12.7.0',
    guardedBy: 'deskSupportsBotModels',
  },
  modelsFeed: {
    kind: 'subscribe',
    agent: 'steward',
    path: '/v1/models/entries',
    since: '12.7.0',
    guardedBy: 'deskSupportsBotModels',
  },
  modelsRequest: {
    kind: 'subscribe',
    agent: 'steward',
    path: '/v1/models/request/{bot}/{requestId}',
    since: '12.7.0',
    guardedBy: 'deskSupportsBotModels',
  },
  modelsAction: {
    kind: 'poke',
    agent: 'steward',
    mark: 'steward-models-action-1',
    since: '12.7.0',
    guardedBy: 'deskSupportsBotModels',
  },
  // What one of a bot's conversations can be switched to, read from the bot
  // through the owner's ship: one answer, then the path is closed. `address`
  // and `provider` are single segments, written as (scot %t).
  modelsCatalogProviders: {
    kind: 'subscribe',
    agent: 'steward',
    path: '/v1/models/catalog/{bot}/{requestId}/providers/{address}',
    since: '12.7.0',
    guardedBy: 'deskSupportsBotModels',
  },
  modelsCatalogListing: {
    kind: 'subscribe',
    agent: 'steward',
    path: '/v1/models/catalog/{bot}/{requestId}/models/{provider}/{address}',
    since: '12.7.0',
    guardedBy: 'deskSupportsBotModels',
  },
  lensFeed: {
    kind: 'subscribe',
    agent: 'steward',
    path: '/v1/lens',
    since: '12.2.0',
  },
  // One scheduled task's runs, a page at a time.
  lensCronPage: {
    kind: 'scry',
    agent: 'steward',
    path: '/v1/lens/cron/{bot}/{job}/{count}',
    since: '12.5.0',
    guardedBy: 'deskSupportsTaskRuns',
  },
  lensCronPageBefore: {
    kind: 'scry',
    agent: 'steward',
    path: '/v1/lens/cron/{bot}/{job}/{count}/{before}',
    since: '12.5.0',
    guardedBy: 'deskSupportsTaskRuns',
  },
  action: {
    kind: 'poke',
    agent: 'steward',
    mark: 'steward-action-1',
    since: '12.2.0',
  },
  gatewayAction: {
    kind: 'poke',
    agent: 'steward',
    mark: 'steward-gateway-action-1',
    since: '12.2.0',
  },
  lensAction: {
    kind: 'poke',
    agent: 'steward',
    mark: 'steward-lens-action-1',
    since: '12.2.0',
  },
  promptFiles: {
    kind: 'http',
    agent: 'steward',
    method: 'GET',
    path: '/steward/~/v1/prompts/files',
    since: '12.4.0',
    guardedBy: 'deskSupportsStewardPrompts',
  },
  promptEdit: {
    kind: 'http',
    agent: 'steward',
    method: 'POST',
    path: '/steward/~/v1/prompts',
    since: '12.4.0',
    guardedBy: 'deskSupportsStewardPrompts',
  },
  promptRequest: {
    kind: 'http',
    agent: 'steward',
    method: 'GET',
    path: '/steward/~/v1/prompts/request/{requestId}',
    since: '12.4.0',
    guardedBy: 'deskSupportsStewardPrompts',
  },
  promptFeed: {
    kind: 'subscribe',
    agent: 'steward',
    path: '/v1/prompts/files',
    since: '12.4.0',
    guardedBy: 'deskSupportsStewardPrompts',
  },
} as const satisfies Record<string, Entry>;
