import type { TlawnSubscriptionModel, TlawnTokenUsage } from '../types/hosting';

/** A route names both the provider and the authentication method. */
export type BotProvider =
  | 'openai-device'
  | 'anthropic-device'
  | 'claude-code'
  | 'xai-device'
  | 'openai'
  | 'anthropic'
  | 'xai'
  | 'openrouter'
  | 'basic';

export type BotProviderOption = { id: BotProvider; connected: boolean };

export type BotConnectionRequest = {
  op: 'connect';
  provider: Exclude<BotProvider, 'basic'>;
  id: string;
  secret?: string;
};

export interface BotConnectionStatus {
  owner: string;
  provider: BotConnectionRequest['provider'];
  id: string;
  status: 'authenticating' | 'awaiting_browser' | 'complete' | 'error';
  url: string;
  code: string;
}

/** Only the owner can request a provider's visible models. */
export interface VirtualBotCatalog {
  owner: string;
  provider: BotProvider;
  defaultModel: string;
  status: 'ready' | 'disconnected' | 'unavailable';
  models: TlawnSubscriptionModel[];
}

/** The owner-only projection served by %harness. Never sync this into the
 * contact database. An ordinary DM needs only the separate list of IDs. */
export interface BotMemoryFact {
  name: string;
  body: string;
  revision: string;
  source: string;
  at: string;
  actor?: string;
  input?: string;
  explicit?: boolean;
}

export const virtualBotTools = [
  'calculate',
  'current_time',
  'memory',
  'history',
  'channel_history',
  'reactions',
  'edit_skills',
  'work',
  'skills',
  'files',
  'schedule',
  'projects',
  'subagents',
  'web',
  'curl',
] as const;
export type VirtualBotTool = (typeof virtualBotTools)[number];
export type BotApprovalPolicy = 'allow' | 'ask' | 'deny';

export type BotFileHead = { id: string; revision: string };

export interface BotFileRevision extends BotFileHead {
  owner: string;
  bot: string;
  author: string;
  at: string;
  body: string;
}

export interface WorkspaceAssignment {
  accept: boolean;
  create: boolean;
  role: string;
  brief: string;
  /** One owner-hosted chat. Older Harness versions omit project support. */
  project?: string;
}

export interface BotParticipant {
  id: string;
  nickname: string;
  handle: string;
  mode: BotParticipation['mode'];
}

export interface BotParticipation {
  id: string;
  group: string;
  mode: 'mentions' | 'all';
  guests: boolean;
  ownerListen?: boolean;
  since: string;
}

export interface BotCoordination extends WorkspaceAssignment {
  verifiedOwnerPosts?: boolean;
  ownerListen?: boolean;
  used: boolean;
  channels: BotParticipation[];
  pending: {
    id: string;
    title: string;
    step: 'group' | 'chat' | 'failed';
  }[];
}

// A public destination includes the enrollment cutoff. An expired
// membership must never fall back to a private conversation.
export type BotTaskWorkspace = Pick<BotParticipation, 'id' | 'since'> & {
  threadId?: string;
};
type TaskTarget = { workspace?: BotTaskWorkspace };

// Older planets project just id, label and state.
export interface VirtualBotTask extends TaskTarget {
  id: string;
  label: string;
  state: string;
  revision?: string;
  kind?: 'prompt' | 'reminder';
  once?: boolean;
  timezone?: string;
  schedule?: string;
  next?: string;
  thread?: boolean;
  deliveryMode?: 'announce' | 'none';
  remaining?: number | null;
  reason?: string;
  busy?: boolean;
  clearable?: boolean;
  retryable?: boolean;
  lastInput?: string | null;
  execution?: string | null;
  delivery?: string | null;
}

export interface BotTaskTiming {
  prompt: string;
  timezone: string;
  schedule: string;
  deliveryMode: 'announce' | 'none';
  runs?: string;
}

export type BotServiceMode = 'all' | 'selected';

export interface BotServiceWorkspace {
  id: string;
  title: string;
  /** The owner must approve the exact audience displayed in Messenger. */
  audience: string;
  others: string[];
}

export interface BotService {
  id: string;
  name: string;
  permission: string;
  enabled: boolean;
  /** Present only for services managed by this planet's OAuth desk. */
  provider?: string | null;
  /** Owner settings. Older desks expose individual grants only. */
  mode?: BotServiceMode;
  workspaces?: string[];
}

// Owner-only commands. Keep registration secrets out of stored settings edits.
export type BotServiceRequest =
  | {
      op: 'register-mcp';
      id: string;
      name: string;
      url: string;
      secret?: string;
    }
  | { op: 'remove-mcp'; id: string; permission: string }
  | { op: 'release-service'; provider: string; newConnection?: true };

export interface VirtualBot {
  id: string;
  nickname: string;
  model: string;
  provider?: BotProvider;
  modelRevision?: string;
  zdr?: boolean;
  prompts: Record<string, string>;
  memory: BotMemoryFact[];
  forgotten?: Record<string, string>;
  tools: VirtualBotTool[];
  availableTools?: VirtualBotTool[];
  connectors?: BotService[];
  grants: string[];
  /** Only source IDs. Preview bodies and object capabilities stay on the ship. */
  previewGrants?: string[];
  /** Exact grant, file/<name>, or empty/absent for the main DM. */
  focus?: string;
  skills: Record<string, string>;
  files: Record<string, string>;
  /** Older installations have no file history. Fetch a body only on selection. */
  fileHeads?: Record<string, BotFileHead>;
  policy: BotApprovalPolicy;
  tasks: VirtualBotTask[];
  taskControls?: boolean;
  taskChannels?: string[];
  runInspector?: boolean;
  /** UTC month across this bot's model routes and enrolled rooms. */
  tokenUsage?: Pick<TlawnTokenUsage, 'startDate' | 'endDate' | 'totals'>;
  timezone?: string | null;
  sessions: string[];
  /** Omitted by desks that support DMs only. */
  coordination?: BotCoordination;
}

export interface VirtualBots {
  owner: string;
  /** Older desks only list preconfigured connectors on individual bots. */
  services?: BotService[];
  /** Eligible secret workspaces hosted on this planet. */
  serviceWorkspaces?: BotServiceWorkspace[];
  oauth?: boolean;
  /** Older Harness installations serve only the ChatGPT subscription. */
  providers?: BotProviderOption[];
  defaultProvider?: BotProvider;
  global: BotMemoryFact[];
  forgotten?: Record<string, string>;
  sources: {
    id: string;
    title: string;
    kind: string;
    group?: string;
    workspace?: string;
  }[];
  bots: VirtualBot[];
}

// Global writes deliberately have no bot. Revisions are opaque strings so
// editing a fact never silently overwrites a more recent correction.
type FactEdit = { name: string; body: string; revision: string };
export type VirtualBotEdit =
  | ({ op: 'global'; bot?: never } & FactEdit)
  | ({ op: 'memory'; bot: string } & FactEdit)
  | { op: 'prompt' | 'skill'; bot: string; name: string; body: string }
  | { op: 'file'; bot: string; name: string; body: string; revision?: string }
  | { op: 'model'; bot: string; body: string }
  | {
      op: 'route';
      bot: string;
      provider: BotProvider;
      body: string;
      revision: string;
      zdr: boolean;
    }
  | { op: 'policy'; bot: string; body: BotApprovalPolicy }
  | { op: 'tool'; bot: string; name: VirtualBotTool; enabled: boolean }
  | {
      op: 'service-mode';
      bot?: never;
      name: string;
      permission: string;
      mode: BotServiceMode;
    }
  | {
      op: 'service-workspace';
      bot?: never;
      name: string;
      permission: string;
      group: string;
      audience: string;
      enabled: boolean;
      allowGuests: boolean;
    }
  | {
      op: 'connector';
      bot: string;
      name: string;
      permission: string;
      enabled: boolean;
    }
  | { op: 'grant'; bot: string; name: string; enabled: boolean }
  | { op: 'focus'; bot: string; name: string }
  | {
      op: 'preview';
      bot: string;
      name: string;
      label: string;
      updated: string;
      body: string;
    }
  | { op: 'listen'; bot: string; enabled: boolean }
  | ({ op: 'coordination'; bot: string } & WorkspaceAssignment)
  | {
      op: 'workspace';
      bot: string;
      name: string;
      key: string;
      title: string;
      body: string;
    }
  | {
      op: 'participate';
      bot: string;
      name: string;
      mode: BotParticipation['mode'] | 'off';
      guests: boolean;
      ownerListen?: boolean;
    }
  | { op: 'dismiss'; bot: string; name: string }
  | (TaskTarget & {
      op: 'cancel';
      bot: string;
      name: string;
      revision?: string;
    })
  | (TaskTarget & {
      op: 'pause' | 'resume' | 'clear' | 'retry';
      bot: string;
      name: string;
      revision: string;
    })
  | (TaskTarget & {
      op: 'schedule';
      bot: string;
      name: string;
      timing: BotTaskTiming;
    })
  | (TaskTarget & {
      op: 'reschedule';
      bot: string;
      name: string;
      revision: string;
      timing: BotTaskTiming;
    })
  | { op: 'reset'; bot: string };

export type BotRosterAction =
  | {
      mint: {
        nickname: string;
        avatar: string | null;
        harness: 'harness';
        model: string;
        persona: string;
      };
    }
  | {
      profile: {
        ship: string;
        edits: {
          nickname?: string;
          bio?: string | null;
          avatar?: string | null;
        };
      };
    }
  | { retire: { ship: string } };

/** Never put the contents of an owner edit in diagnostic logs or URLs. */
export function isPrivateBotMark(mark: string) {
  return mark === 'harness-fleet-1' || mark === 'steward-roster-action-1';
}

// Only the last recorded dispatch in this attempt. Never a live settings
// lookup. A null route means the attempt has no recognized dispatch.
export type BotRunRoute = { provider: BotProvider; model: string };
export interface PlanetRunSummary {
  botRoute?: BotRunRoute | null;
  botShip?: string;
  threadId?: string | null;
  lensId: string;
  createdAt: number;
  conversation: string;
  status: 'queued' | 'running' | 'failed' | 'completed' | 'cancelled';
  ownerListen: boolean;
  scheduled?: boolean;
  preview: string;
}
