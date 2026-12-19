import { getConstants } from '../types/constants';
import type { ContactBookEntry, ContactBookProfile } from '../urbit/contact';
import type {
  BotConnectionRequest,
  BotConnectionStatus,
  BotProvider,
  BotRunRoute,
  BotFileRevision,
  PlanetRunSummary,
  BotParticipant,
  BotRosterAction,
  VirtualBotCatalog,
  VirtualBotEdit,
  VirtualBots,
} from '../urbit/virtualBots';
import {
  contacts,
  harness,
  pokeRequest,
  scryRequest,
  steward,
  subscribeOnceRequest,
  subscribeRequest,
} from './requests';

export * from '../urbit/virtualBots';

export function supportsVirtualBots() {
  return getConstants()?.NATIVE_BOTS === true;
}

function requireNativeBots() {
  if (!supportsVirtualBots()) {
    throw new Error('Native bot management is disabled');
  }
}

export async function getVirtualBotIds() {
  requireNativeBots();
  return scryRequest(harness.botIds)<string[]>({});
}

// Only return the selected moon’s command identifiers. Names must also match
// the client’s built-in list before the composer will offer them. Neither the
// discovery feed nor its help text can introduce a new executable control.
export async function getVirtualBotCommands(bot: string) {
  requireNativeBots();
  const lists = await scryRequest(steward.commands)<Record<string, unknown>>(
    {}
  );
  const items = lists?.[bot];
  if (items == null) return null; // older desk, no local projection yet
  if (!Array.isArray(items) || items.length > 64) return [];
  const names = new Set<string>();
  for (const item of items) {
    if (
      item?.ownerOnly !== true ||
      typeof item.name !== 'string' ||
      !/^[a-z][a-z0-9-]{0,31}$/.test(item.name) ||
      names.has(item.name)
    ) {
      return [];
    }
    names.add(item.name);
  }
  return Array.from(names);
}

export async function subscribeToVirtualBotCommands(
  bot: string,
  refresh: () => void
) {
  requireNativeBots();
  type Update = { set?: { ship: string }; gone?: { ship: string } };
  return subscribeRequest(steward.commandsFeed)<Update>(
    {},
    (fact) => {
      if (fact?.set?.ship === bot || fact?.gone?.ship === bot) refresh();
    },
    refresh,
    { onQuit: refresh }
  );
}

// The composer only needs the bot names enrolled in this specific chat.
export async function getBotParticipants(channelId: string) {
  requireNativeBots();
  const [kind, host, name, ...extra] = channelId.split('/');
  if (kind !== 'chat' || !host || !name || extra.length) return [];
  return scryRequest(harness.botParticipants)<BotParticipant[]>({ host, name });
}

export async function getVirtualBotProfile(ship: string) {
  requireNativeBots();
  // Only the base is the bot's public profile. A local override must
  // neither mask nor falsely confirm a change to the underlying fields.
  const [base] = await scryRequest(contacts.bookPage)<ContactBookEntry>({
    ship,
  });
  if (base && Object.keys(base).length) return base;
  // A moon removed from the address book can still be a known peer.
  return scryRequest(contacts.contact)<ContactBookProfile>({ ship });
}

export async function getVirtualBots(owner: string) {
  requireNativeBots();
  const snapshot = await scryRequest(harness.bots)<VirtualBots>({});
  if (snapshot.owner !== owner) {
    throw new Error('Bot settings belong to another account');
  }
  return snapshot;
}

// Harness supplies the route and authenticates the lookup on the planet.
// Only the model picker needs this watch. The normal roster stays local.
export async function getVirtualBotModels(
  owner: string,
  request: string,
  signal?: AbortSignal,
  provider: BotProvider = 'openai-device'
) {
  requireNativeBots();
  const options = { tag: 'getVirtualBotModels', signal };
  const result =
    provider === 'openai-device'
      ? await subscribeOnceRequest(harness.botModels)<VirtualBotCatalog>(
          { request },
          20_000,
          undefined,
          options
        )
      : await subscribeOnceRequest(
          harness.botProviderModels
        )<VirtualBotCatalog>({ provider, request }, 20_000, undefined, options);
  if (result.owner !== owner || result.provider !== provider) {
    throw new Error('Model list belongs to another account or provider');
  }
  return result;
}

// Do not put this payload in an ordinary saved bot edit, URL, or log.
export async function startBotConnection({
  provider,
  id,
  secret,
}: Omit<BotConnectionRequest, 'op'>) {
  requireNativeBots();
  await pokeRequest(harness.fleetAction)({
    op: 'connect',
    id,
    provider,
    ...(secret ? { secret } : {}),
  });
}

export async function getBotConnection(
  owner: string,
  provider: BotConnectionRequest['provider'],
  id: string
) {
  requireNativeBots();
  const status = await scryRequest(harness.botConnection)<BotConnectionStatus>({
    provider,
    id,
  });
  if (
    status.owner !== owner ||
    status.provider !== provider ||
    status.id !== id
  ) {
    throw new Error('Unexpected provider connection');
  }
  return status;
}

export async function getBotFileRevision(
  owner: string,
  bot: string,
  id: string,
  revision: string
) {
  requireNativeBots();
  const version = await scryRequest(harness.botFileRevision)<BotFileRevision>({
    bot,
    id,
    revision,
  });
  if (
    version.owner !== owner ||
    version.bot !== bot ||
    version.id !== id ||
    version.revision !== revision
  ) {
    throw new Error(
      'File revision does not match the selected account and bot'
    );
  }
  return version;
}

export async function editVirtualBot(edit: VirtualBotEdit) {
  requireNativeBots();
  if (edit.op === 'preview') {
    // A viewer item can also carry a temporary read URL. Never spread it
    // into a poke, even when a structurally compatible object is passed.
    const { op, bot, name, label, updated, body } = edit;
    await pokeRequest(harness.fleetAction)({
      op,
      bot,
      name,
      label,
      updated,
      body,
    });
    return;
  }
  await pokeRequest(harness.fleetAction)(edit);
}

// Steward preserves the runner's opaque model string. Include the route
// in the mint itself so even a first message sees the selected provider.
export async function editBotRoster(
  action: BotRosterAction,
  route?: { provider: BotProvider; zdr: boolean }
) {
  requireNativeBots();
  if ('mint' in action && route) {
    const model =
      'harness-1:' +
      JSON.stringify({
        provider: route.provider,
        model: action.mint.model,
        zdr: route.zdr,
      });
    return pokeRequest(steward.rosterAction)({
      mint: { ...action.mint, model },
    });
  }
  await pokeRequest(steward.rosterAction)(action);
}

export function isPlanetRun(lensId: string): boolean {
  return lensId.startsWith('virtual-');
}

function checkMoon(bot: string) {
  requireNativeBots();
  if (!/^~[a-z]+(?:-+[a-z]+)*$/.test(bot)) {
    throw new Error('Invalid bot id');
  }
}

export type ConversationBotRun = PlanetRunSummary & {
  botShip: string;
  threadId: string | null;
};

const postId = (value: unknown): value is string =>
  typeof value === 'string' &&
  value.length <= 60 &&
  /^\d{1,3}(?:\.\d{3})*$/.test(value);

// A channel query never downloads a fleet's DM summaries to filter locally.
export async function getConversationBotRuns(
  channelId: string,
  threadId?: string
) {
  requireNativeBots();
  if (threadId != null && !postId(threadId))
    throw new Error('Invalid thread id');
  const scope = threadId ?? 'all';
  let rows: ConversationBotRun[];
  const dm = channelId.startsWith('~');
  if (dm) {
    checkMoon(channelId);
    rows = await scryRequest(harness.recentBotDMRuns)<ConversationBotRun[]>({
      bot: channelId,
      scope,
    });
  } else {
    const [kind, host, name, ...other] = channelId.split('/');
    if (
      kind !== 'chat' ||
      !host ||
      !name ||
      !/^[a-z][a-z0-9-]*$/.test(name) ||
      other.length
    ) {
      throw new Error('Invalid chat');
    }
    checkMoon(host);
    rows = await scryRequest(harness.recentBotChatRuns)<ConversationBotRun[]>({
      host,
      name,
      scope,
    });
  }
  if (!Array.isArray(rows)) throw new Error('Unexpected history');
  for (const row of rows) {
    planetTarget(row.botShip, row.lensId);
    if (
      row.conversation !== channelId ||
      (dm && row.botShip !== channelId) ||
      (threadId && row.threadId !== threadId) ||
      (row.threadId !== null && !postId(row.threadId)) ||
      typeof row.preview !== 'string' ||
      !Number.isFinite(row.createdAt)
    ) {
      throw new Error('Unexpected conversation');
    }
  }
  return rows;
}

export async function getPlanetActivity(bot: string) {
  checkMoon(bot);
  const rows = await scryRequest(harness.botActivity)<PlanetRunSummary[]>({
    bot,
  });
  if (
    !Array.isArray(rows) ||
    rows.some(
      (row) =>
        !isPlanetRun(row.lensId) || (row.botShip != null && row.botShip !== bot)
    )
  ) {
    throw new Error('Invalid run history');
  }
  return rows;
}

// The local run marker is only a lookup hint. Never let post metadata
// supply an agent or arbitrary path, and never ask a remote gateway.
function planetTarget(bot: string, lensId: string) {
  checkMoon(bot);
  if (
    !/^virtual-0v[0-9a-v]+(?:\.[0-9a-v]+)*$/.test(lensId) ||
    lensId.length > 88
  ) {
    throw new Error('Invalid run id');
  }
  return { bot, id: lensId.slice('virtual-'.length) };
}

export async function retryPlanetRun(bot: string, lensId: string) {
  const { id } = planetTarget(bot, lensId);
  await pokeRequest(harness.fleetAction)({ op: 'retry-run', bot, name: id });
}

export async function getPlanetRun(bot: string, lensId: string) {
  const target = planetTarget(bot, lensId);
  const payload = await scryRequest(harness.botRun)<{
    schemaVersion: number;
    lens: {
      lensId: string;
      visibility: string;
      botShip?: string;
      botRoute?: BotRunRoute | null;
      status: string;
      createdAt: number;
    };
  }>(target);
  if (
    payload?.schemaVersion !== 1 ||
    payload.lens?.lensId !== lensId ||
    (payload.lens.botShip != null && payload.lens.botShip !== bot) ||
    payload.lens.visibility !== 'owner'
  ) {
    throw new Error('Unexpected run record');
  }
  return {
    botShip: bot,
    lensId,
    payload,
    receivedAt: payload.lens.createdAt,
    // The Hoon projection reports dispatching and tool_running while
    // the provider works. Stop polling only on a terminal run.
    complete: [
      'completed',
      'no_reply',
      'timed_out',
      'aborted',
      'error',
      'cancelled',
      'failed',
    ].includes(payload.lens.status),
  };
}
