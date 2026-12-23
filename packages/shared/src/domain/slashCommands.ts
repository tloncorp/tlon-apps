import type { StewardCommand } from '@tloncorp/api';

export type BotAgentType = 'openclaw' | 'hermes' | 'harness';

export interface SlashCommandOption {
  command: `/${string}`;
  title: string;
  subtitle?: string;
  // Icon NAME string, not an IconType: the shared layer must not depend on
  // @tloncorp/ui. The popup maps the string to an IconType with a 'Command'
  // fallback; packages/app's icon test asserts every name here resolves.
  icon?: string;
  keywords?: string[];
  // Static tiebreaker only; ranking is otherwise driven by the query match.
  // This — not array position — is what orders the popup (rankSlashCommands).
  priority: number;
  // Defaults to `${command} ` when omitted.
  insertText?: string;
  // The input the command takes, as the bot describes it. Not shown.
  hint?: string;
  // Answered only for the bot's owner. Set on the Harness list only.
  ownerOnly?: boolean;
}

export interface SlashCommandManifest {
  agent?: BotAgentType;
  commands: SlashCommandOption[];
}

// ── The bot-info identity claim ─────────────────────────────────────────────
// A bot publishes who it is — harness and versions — in its own contact
// profile, under BOT_INFO_CONTACT_KEY, as a %text value whose text is JSON:
//   {"v":1,"harness":"openclaw","version":"0.19.0","harnessVersion":"..."}
// The command lists are app-static (below), selected by `harness`, except
// that the owner of a Harness bot gets the list the bot publishes.
// See docs/harness/bot-info.md for the wire contract.

export const BOT_INFO_CONTACT_KEY = 'bot-info';

// The claim is three short strings. These are abuse bounds on an identity
// field, not a data budget: nothing here should ever grow toward them.
export const BOT_INFO_MAX_RAW_BYTES = 512;
export const BOT_INFO_MAX_FIELD_CHARS = 64;

export interface BotInfo {
  // Matched case-sensitively against known harness ids by isBotAgentType.
  // Unknown values are kept (they are what the bot claims) but select the
  // fallback command list.
  harness: string;
  // The plugin/adapter's own version — first-party knowledge.
  version: string;
  // The underlying agent runtime's version. Optional by design: it is a
  // diagnostic rider on an identity claim, and a missing rider must never
  // invalidate the claim.
  harnessVersion?: string;
}

export function utf8ByteLength(value: string): number {
  return new TextEncoder().encode(value).byteLength;
}

/**
 * Parse a bot's identity claim off a synced contact record. Takes `unknown` —
 * the value comes from the network and the TS declaration of the contact field
 * proves nothing at runtime. Returns null when the claim is absent, malformed,
 * over-long, or the wrong version; callers then treat the bot as unidentified
 * and fall back to the default command list.
 */
export function parseBotInfo(raw: unknown): BotInfo | null {
  if (typeof raw !== 'string') {
    return null;
  }
  if (utf8ByteLength(raw) > BOT_INFO_MAX_RAW_BYTES) {
    return null;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return null;
  }

  const claim = parsed as Record<string, unknown>;
  if (claim.v !== 1) {
    return null;
  }

  const harness = readClaimField(claim.harness);
  const version = readClaimField(claim.version);
  if (harness === null || version === null) {
    return null;
  }

  const info: BotInfo = { harness, version };
  // Absent is fine; present-but-unusable is not — a claim carrying a number,
  // an array, or an empty string where a version string belongs is malformed.
  // Unknown object fields are ignored (forward compatibility).
  if (claim.harnessVersion !== undefined) {
    const harnessVersion = readClaimField(claim.harnessVersion);
    if (harnessVersion === null) {
      return null;
    }
    info.harnessVersion = harnessVersion;
  }
  return info;
}

// Caps count code points, not UTF-16 code units: an astral character (emoji,
// most CJK extensions) is one character to a publisher but two `.length` units.
function readClaimField(value: unknown): string | null {
  if (typeof value !== 'string' || value.length === 0) {
    return null;
  }
  return Array.from(value).length <= BOT_INFO_MAX_FIELD_CHARS ? value : null;
}

// ── Static per-harness command lists ────────────────────────────────────────
// Each list is split into two explicitly named parts:
//
//   *_RUNTIME_COMMANDS — what the runtime itself handles. CI-bound: the shared
//     drift contract (runtimeCommandContract.test.ts) asserts these tokens
//     equal the runtime's committed token fixture, so adding, removing, or
//     duplicating a command in a runtime turns the contract red.
//   *_CORE_COMMANDS — host-provided commands the runtime neither registers nor
//     dispatches. No CI binding is possible (neither host exposes its registry
//     to us), so these are deliberate, audit-pinned constants: changing one
//     means re-auditing the host first. Harness has no host, so it has no
//     core half; its second half, HARNESS_TLON_COMMANDS, is what its Tlon
//     hand handles before the runtime.
//
// Harness is the exception to the first rule. Its owner gets the list the
// bot publishes, and both Harness halves are only the fallback for when there
// is none, so the drift contract holds the whole fallback to what Harness
// publishes: a subset of it, with the same `ownerOnly` flags.
//
// The split is display-neutral. Presentation order comes from `priority`
// (rankSlashCommands sorts by it and never by array position), so membership
// lives in the two arrays and ordering lives in the priorities.

const OPENCLAW_RUNTIME_COMMANDS: SlashCommandOption[] = [
  {
    command: '/owner-listen',
    title: 'Owner listen',
    subtitle: 'Let the owner session listen in this channel',
    icon: 'Command',
    keywords: ['owner', 'listen', 'agent'],
    priority: 1,
  },
  {
    command: '/pending',
    title: 'Pending approvals',
    subtitle: 'List pending DM, channel, and workspace requests',
    icon: 'Clock',
    keywords: ['approval', 'requests', 'owner'],
    priority: 5,
  },
  {
    command: '/allow',
    title: 'Allow request',
    subtitle: 'Approve a pending request by id',
    icon: 'Checkmark',
    keywords: ['approve', 'approval', 'request'],
    priority: 6,
  },
  {
    command: '/reject',
    title: 'Reject request',
    subtitle: 'Decline a pending request by id',
    icon: 'Close',
    keywords: ['deny', 'decline', 'approval', 'request'],
    priority: 7,
  },
  {
    command: '/ban',
    title: 'Ban request',
    subtitle: 'Block a ship and deny its pending request',
    icon: 'EyeClosed',
    keywords: ['block', 'deny', 'ship', 'approval'],
    priority: 8,
  },
  {
    command: '/banned',
    title: 'Banned ships',
    subtitle: 'List currently banned ships',
    icon: 'EyeClosed',
    keywords: ['blocked', 'ships', 'list'],
    priority: 9,
  },
  {
    command: '/unban',
    title: 'Unban ship',
    subtitle: 'Remove a ship from the ban list',
    icon: 'EyeOpen',
    keywords: ['unblock', 'ship', 'allow'],
    priority: 10,
  },
  {
    command: '/tlon-version',
    title: 'Sato plugin version',
    subtitle: 'Show the installed OpenClaw Sato plugin version',
    icon: 'Info',
    keywords: ['version', 'plugin', 'openclaw'],
    priority: 11,
  },
  {
    command: '/tlon',
    title: 'Sato diagnostics',
    subtitle: 'Sato plugin diagnostics. Usage: /tlon version',
    icon: 'Info',
    keywords: ['tlon', 'diagnostics', 'version'],
    priority: 12,
  },
  {
    command: '/migrate',
    title: 'Migrate diary to notes',
    subtitle: 'Run or clean up a diary-to-notes migration',
    icon: 'Copy',
    keywords: ['migrate', 'diary', 'notes', 'migration'],
    priority: 13,
  },
];

// OpenClaw core. Audit-verified against core at the plugin's dev pin
// (2026.5.28): the keys "help", "status", "new", "model" in core's builtin
// command registry (src/auto-reply/commands-registry.shared.ts) — "model" as
// `textAlias: "/model"`, tier "essential", ungated. The registry is exported
// from neither the package entry nor plugin-sdk and offers no runtime
// enumeration — hence a pinned constant rather than a CI-bound list. The
// plugin supports hosts >= 2026.5.7, older than the audited pin.
const OPENCLAW_CORE_COMMANDS: SlashCommandOption[] = [
  {
    command: '/status',
    title: 'Status',
    subtitle: 'Show the current OpenClaw session status',
    icon: 'Info',
    keywords: ['openclaw', 'session', 'model'],
    priority: 2,
  },
  {
    command: '/help',
    title: 'Help',
    subtitle: 'Show available OpenClaw commands',
    icon: 'Info',
    keywords: ['openclaw', 'commands'],
    priority: 3,
  },
  {
    command: '/new',
    title: 'New session',
    subtitle: 'Start a fresh OpenClaw session',
    icon: 'Add',
    keywords: ['reset', 'session', 'openclaw'],
    priority: 4,
  },
  {
    command: '/model',
    title: 'Switch model',
    subtitle: 'Show or change the active model',
    icon: 'Settings',
    keywords: ['model', 'provider', 'switch'],
    priority: 14,
  },
];

const HERMES_RUNTIME_COMMANDS: SlashCommandOption[] = [
  {
    command: '/owner-listen',
    title: 'Owner listen',
    subtitle: 'Let the owner session listen in this channel',
    icon: 'Command',
    keywords: ['owner', 'listen', 'agent'],
    priority: 4,
  },
  {
    command: '/migrate',
    title: 'Migrate diary to notes',
    subtitle: 'Run or clean up a diary-to-notes migration',
    icon: 'Copy',
    keywords: ['migrate', 'diary', 'notes', 'migration'],
    priority: 5,
  },
  {
    command: '/tlon',
    title: 'Sato diagnostics',
    subtitle: 'Sato adapter diagnostics. Usage: /tlon version',
    icon: 'Info',
    keywords: ['tlon', 'diagnostics', 'version', 'status'],
    priority: 6,
  },
  {
    command: '/allow',
    title: 'Allow request',
    subtitle: 'Approve a pending request by id',
    icon: 'Checkmark',
    keywords: ['approve', 'approval', 'request'],
    priority: 7,
  },
  {
    command: '/reject',
    title: 'Reject request',
    subtitle: 'Decline a pending request by id',
    icon: 'Close',
    keywords: ['deny', 'decline', 'approval', 'request'],
    priority: 8,
  },
  {
    command: '/ban',
    title: 'Ban request',
    subtitle: 'Block a ship and deny its pending request',
    icon: 'EyeClosed',
    keywords: ['block', 'deny', 'ship', 'approval'],
    priority: 9,
  },
  {
    command: '/unban',
    title: 'Unban ship',
    subtitle: 'Remove a ship from the ban list',
    icon: 'EyeOpen',
    keywords: ['unblock', 'ship', 'allow'],
    priority: 10,
  },
  {
    command: '/pending',
    title: 'Pending approvals',
    subtitle: 'List pending DM, channel, and workspace requests',
    icon: 'Clock',
    keywords: ['approval', 'requests', 'owner'],
    priority: 11,
  },
  {
    command: '/banned',
    title: 'Banned ships',
    subtitle: 'List currently banned ships',
    icon: 'EyeClosed',
    keywords: ['blocked', 'ships', 'list'],
    priority: 12,
  },
  {
    command: '/channel-access',
    title: 'Channel access',
    subtitle: 'Open or restrict a channel, or show its access status',
    icon: 'Lock',
    keywords: ['channel', 'access', 'open', 'restricted'],
    priority: 13,
  },
];

// Hermes core. Verified user-invocable by a source audit of the pinned
// hermes-agent runtime (tag v2026.6.19, commit 2bd1977): each is defined in
// core's command registry (hermes_cli/commands.py), dispatched by the gateway
// (gateway/run.py), not cli_only, and carries no per-command
// gateway_config_gate. Hermes' standard slash-access policy
// (gateway/slash_access.py) still applies on top: /help is always allowed, the
// other five can require admin or allowlisting — the same ceiling the adapter's
// own owner-only commands already sit under, so it changes nothing here. The
// ~40 other verified core commands work when typed but are not suggested.
const HERMES_CORE_COMMANDS: SlashCommandOption[] = [
  {
    command: '/help',
    title: 'Help',
    subtitle: 'Show available Hermes commands',
    icon: 'Info',
    keywords: ['hermes', 'commands'],
    priority: 1,
  },
  {
    command: '/status',
    title: 'Status',
    subtitle: 'Show the current Hermes session status',
    icon: 'Info',
    keywords: ['hermes', 'session', 'model'],
    priority: 2,
  },
  {
    command: '/new',
    title: 'New session',
    subtitle: 'Start a fresh Hermes session',
    icon: 'Add',
    keywords: ['reset', 'session', 'hermes'],
    priority: 3,
  },
  {
    command: '/stop',
    title: 'Stop',
    subtitle: 'Stop the work currently in flight',
    icon: 'Stop',
    keywords: ['halt', 'cancel', 'interrupt'],
    priority: 14,
  },
  {
    command: '/usage',
    title: 'Token usage',
    subtitle: 'Show token usage for this session',
    icon: 'Info',
    keywords: ['tokens', 'cost', 'usage'],
    priority: 15,
  },
  {
    command: '/model',
    title: 'Switch model',
    subtitle: 'Show or change the active model',
    icon: 'Settings',
    keywords: ['model', 'provider', 'switch'],
    priority: 16,
  },
];

// Subtitles follow Harness's own descriptions (++advertised in
// packages/harness/desk/lib/harness-command.hoon).
const HARNESS_RUNTIME_COMMANDS: SlashCommandOption[] = [
  {
    command: '/help',
    title: 'Help',
    subtitle: 'List conversation commands',
    icon: 'Info',
    keywords: ['commands'],
    priority: 1,
  },
  {
    command: '/status',
    title: 'Status',
    subtitle: 'Show model, tool grants and token usage',
    icon: 'Info',
    keywords: ['model', 'tools', 'tokens', 'usage'],
    priority: 2,
  },
  {
    command: '/model',
    title: 'Model',
    subtitle: "Show or change this conversation's model",
    icon: 'Settings',
    keywords: ['model', 'provider', 'switch', 'default'],
    priority: 3,
  },
  {
    command: '/models',
    title: 'Models',
    subtitle: "List connected providers or a provider's models",
    icon: 'Settings',
    keywords: ['model', 'provider', 'list', 'catalog'],
    priority: 4,
    ownerOnly: true,
  },
  {
    command: '/context',
    title: 'Context',
    subtitle: 'Inspect context budgets and checkpoint usage',
    icon: 'Info',
    keywords: ['context', 'budget', 'tokens', 'checkpoint'],
    priority: 5,
  },
  {
    command: '/compact',
    title: 'Compact conversation',
    subtitle: 'Summarize older exchanges using the current provider',
    icon: 'Command',
    keywords: ['compress', 'summarize', 'context'],
    priority: 6,
    ownerOnly: true,
  },
  {
    command: '/new',
    title: 'New session',
    subtitle: 'Start a fresh session; settings and history are kept',
    icon: 'Add',
    keywords: ['reset', 'fresh', 'session'],
    priority: 7,
    ownerOnly: true,
  },
  {
    command: '/memory',
    title: 'Shared memory',
    subtitle: 'Inspect or control shared memory',
    icon: 'Info',
    keywords: ['memory', 'memories', 'search'],
    priority: 8,
  },
  {
    command: '/remember',
    title: 'Remember',
    subtitle: 'Save or replace a shared memory',
    icon: 'Add',
    keywords: ['memory', 'save', 'note'],
    priority: 9,
    ownerOnly: true,
  },
  {
    command: '/forget',
    title: 'Forget',
    subtitle: 'Forget a memory without erasing source history',
    icon: 'Close',
    keywords: ['memory', 'delete', 'remove'],
    priority: 10,
    ownerOnly: true,
  },
  {
    command: '/work',
    title: 'Work',
    subtitle: 'Read work or prepare a human-confirmed change',
    icon: 'Checkmark',
    keywords: ['action', 'confirm', 'reject', 'result'],
    priority: 11,
  },
  {
    command: '/stop',
    title: 'Stop',
    subtitle: 'Cancel current and queued work',
    icon: 'Stop',
    keywords: ['halt', 'cancel', 'interrupt'],
    priority: 12,
  },
];

// The owner's commands that Harness's Tlon hand handles in a DM before a
// message reaches the runtime (`+read-order` in
// packages/harness/desk/lib/harness-tlon-approval.hoon). The runtime does not
// advertise them, so they are not in its fixture, but Harness publishes them.
// Subtitles follow OpenClaw's entries for the same commands, except
// /owner-listen's: Harness's takes its channel as an argument and works only
// in a DM with the bot.
const HARNESS_TLON_COMMANDS: SlashCommandOption[] = [
  {
    command: '/pending',
    title: 'Pending approvals',
    subtitle: 'List pending approval requests',
    icon: 'Clock',
    keywords: ['approval', 'requests', 'owner'],
    priority: 13,
    ownerOnly: true,
  },
  {
    command: '/allow',
    title: 'Allow request',
    subtitle: 'Approve a pending request by id',
    icon: 'Checkmark',
    keywords: ['approve', 'approval', 'request'],
    priority: 14,
    ownerOnly: true,
  },
  {
    command: '/reject',
    title: 'Reject request',
    subtitle: 'Decline a pending request by id',
    icon: 'Close',
    keywords: ['deny', 'decline', 'approval', 'request'],
    priority: 15,
    ownerOnly: true,
  },
  {
    command: '/ban',
    title: 'Ban request',
    subtitle: 'Block a ship and deny its pending request',
    icon: 'EyeClosed',
    keywords: ['block', 'deny', 'ship', 'approval'],
    priority: 16,
    ownerOnly: true,
  },
  {
    command: '/banned',
    title: 'Banned ships',
    subtitle: 'List currently banned ships',
    icon: 'EyeClosed',
    keywords: ['blocked', 'ships', 'list'],
    priority: 17,
    ownerOnly: true,
  },
  {
    command: '/unban',
    title: 'Unban ship',
    subtitle: 'Remove a ship from the ban list',
    icon: 'EyeOpen',
    keywords: ['unblock', 'ship', 'allow'],
    priority: 18,
    ownerOnly: true,
  },
  {
    command: '/revoke',
    title: 'Revoke access',
    subtitle: "Take back a ship's access in one place",
    icon: 'Close',
    keywords: ['remove', 'access', 'grant', 'ship'],
    priority: 19,
    ownerOnly: true,
  },
  {
    command: '/owner-listen',
    title: 'Owner listen',
    subtitle: 'Turn owner-listen on or off, in a DM with the bot',
    icon: 'Command',
    keywords: ['owner', 'listen', 'channel', 'mute'],
    priority: 20,
    ownerOnly: true,
  },
];

// This is selected only from the owner's local Harness roster. A contact
// claiming "harness" must never acquire the planet's private controls.
export const VIRTUAL_BOT_MANIFEST: SlashCommandManifest = {
  agent: 'harness',
  commands: [
    ...HARNESS_RUNTIME_COMMANDS.filter(({ command }) =>
      [
        '/help',
        '/status',
        '/model',
        '/models',
        '/context',
        '/compact',
        '/new',
        '/stop',
      ].includes(command)
    ),
    {
      command: '/memory',
      title: 'Private memory',
      subtitle: 'Search this bot’s memory or turn it on or off',
      priority: 8,
    },
    {
      command: '/remember',
      title: 'Remember',
      subtitle: 'Save a private memory for this bot',
      priority: 9,
    },
    {
      command: '/forget',
      title: 'Forget',
      subtitle: 'Remove one private memory by name',
      priority: 10,
    },
    {
      command: '/global',
      title: 'Remember for all bots',
      subtitle: 'Save an owner default with a name and value',
      priority: 13,
    },
    {
      command: '/private',
      title: 'Remember for this bot',
      subtitle: 'Save a fact for this bot alone',
      priority: 14,
    },
    {
      command: '/forget-global',
      title: 'Forget for all bots',
      subtitle: 'Remove an owner default by name',
      priority: 15,
    },
    {
      command: '/focus',
      title: 'Focus',
      subtitle: 'Discuss an authorized item or return with /focus dm',
      priority: 16,
    },
    {
      command: '/pending',
      title: 'Pending change',
      subtitle: 'Review the change waiting in this DM',
      priority: 17,
    },
    {
      command: '/approve',
      title: 'Approve change',
      subtitle: 'Include the code from the review',
      priority: 18,
    },
    {
      command: '/deny',
      title: 'Deny change',
      subtitle: 'Include the code from the review',
      priority: 19,
    },
    {
      command: '/owner-listen',
      title: 'Owner listening',
      subtitle: 'Choose a channel or all, then on or off',
      priority: 20,
    },
    {
      command: '/zdr',
      title: 'Zero data retention',
      subtitle: 'Check or change this conversation’s provider requirement',
      priority: 21,
    },
    {
      command: '/proactive',
      title: 'Proactive messages',
      subtitle:
        'Review the main DM hourly during waking hours. Choose on or off.',
      priority: 22,
    },
    {
      command: '/work',
      title: 'Private projects',
      subtitle: 'Review drafts and track tasks',
      keywords: ['tasks', 'projects', 'drafts', 'review'],
      priority: 23,
    },
  ],
};

// The CI-bound half of each list, keyed by harness. The drift contract reads
// this; nothing else should need it. Harness is bound as a whole instead.
export const RUNTIME_COMMANDS: Record<
  Exclude<BotAgentType, 'harness'>,
  SlashCommandOption[]
> = {
  openclaw: OPENCLAW_RUNTIME_COMMANDS,
  hermes: HERMES_RUNTIME_COMMANDS,
};

// Concatenation order is arbitrary — `priority` is what users see.
export const STATIC_MANIFESTS: Record<BotAgentType, SlashCommandManifest> = {
  openclaw: {
    agent: 'openclaw',
    commands: [...OPENCLAW_RUNTIME_COMMANDS, ...OPENCLAW_CORE_COMMANDS],
  },
  hermes: {
    agent: 'hermes',
    commands: [...HERMES_RUNTIME_COMMANDS, ...HERMES_CORE_COMMANDS],
  },
  harness: {
    agent: 'harness',
    commands: [...HARNESS_RUNTIME_COMMANDS, ...HARNESS_TLON_COMMANDS],
  },
};

export function isBotAgentType(value: unknown): value is BotAgentType {
  return value === 'openclaw' || value === 'hermes' || value === 'harness';
}

/**
 * The command list for a harness id, as claimed in a bot's `bot-info`. An
 * unknown or absent harness gets the OpenClaw list: a claim we cannot place is
 * as untrusted as no claim at all, and third-party bots cannot advertise their
 * own commands under this design.
 */
export function getStaticSlashCommandManifest(
  harness: string | null | undefined
): SlashCommandManifest {
  return isBotAgentType(harness)
    ? STATIC_MANIFESTS[harness]
    : STATIC_MANIFESTS.openclaw;
}

const HARNESS_DECORATIONS = new Map(
  STATIC_MANIFESTS.harness.commands.map((option) => [option.command, option])
);

// `owner-listen` reads as "Owner listen".
function titleFromName(name: string): string {
  const words = name.replace(/-/g, ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/**
 * The popup's list for a Harness bot from the list it publishes, in the bot's
 * order and with its descriptions. The bot does not publish an icon, a title
 * or search keywords, so a command the static list knows takes its own, and
 * one it does not gets a title made from its name and the generic icon.
 */
export function buildPublishedHarnessManifest(
  published: readonly StewardCommand[]
): SlashCommandManifest {
  return {
    agent: 'harness',
    commands: published.map((entry, index) => {
      const command = `/${entry.name}` as const;
      const known = HARNESS_DECORATIONS.get(command);
      return {
        command,
        title: known?.title ?? titleFromName(entry.name),
        subtitle: entry.description,
        icon: known?.icon,
        keywords: known?.keywords,
        priority: index + 1,
        hint: entry.hint,
        ownerOnly: entry.ownerOnly,
      };
    }),
  };
}
