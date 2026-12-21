import {
  type QueryClient,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import * as api from '@tloncorp/api';
import { useCallback, useEffect, useMemo, useReducer } from 'react';
import { v4 as uuidv4 } from 'uuid';

type BotRoute = { provider: api.BotProvider; zdr: boolean };
type RosterChange = api.BotRosterAction & { route?: BotRoute };
export type BotSettingsChange = api.VirtualBotEdit | RosterChange;

function assertAccount(owner: string, generation: number) {
  if (
    api.getClientGeneration() !== generation ||
    api.getCurrentUserId() !== owner
  ) {
    throw new Error('Account changed while editing bots');
  }
}

// A single on-demand read. Never persist private drafts to SQLite or keep
// another owner's historical text in the query cache.
export async function loadBotFileRevision(
  owner: string,
  bot: string,
  id: string,
  revision: string
) {
  const generation = api.getClientGeneration();
  assertAccount(owner, generation);
  const result = await api.getBotFileRevision(owner, bot, id, revision);
  assertAccount(owner, generation);
  return result;
}

export async function loadVirtualBotModels(
  owner: string,
  generation: number,
  signal?: AbortSignal,
  provider: api.BotProvider = 'openai-device'
) {
  assertAccount(owner, generation);
  const catalog = await api.getVirtualBotModels(
    owner,
    uuidv4(),
    signal,
    provider
  );
  assertAccount(owner, generation);
  return catalog;
}

// Only the two editors need provider discovery. Do not save the catalog
// into the contact database or fetch it on every fleet refresh.
export function useVirtualBotModels(
  owner: string,
  active: boolean,
  provider: api.BotProvider = 'openai-device'
) {
  const enabled = Boolean(active && owner && api.supportsVirtualBots());
  const generation = enabled ? api.getClientGeneration() : 0;
  const result = useQuery({
    queryKey: ['virtualBotModels', owner, generation, provider],
    enabled,
    gcTime: 0,
    staleTime: Infinity,
    retry: false,
    queryFn: ({ signal }) =>
      loadVirtualBotModels(owner, generation, signal, provider),
  });
  return {
    catalog: enabled && !result.isError ? result.data : undefined,
    loading: enabled && result.isPending && !result.isError,
    retry: () => {
      if (enabled) void result.refetch();
    },
  };
}

const idKey = (owner: string, generation: number) =>
  ['virtualBotIds', owner, generation] as const;
const settingsKey = (owner: string, generation: number) =>
  ['virtualBotSettings', owner, generation] as const;

// No secret in a mutation cache, request ID, or polling state.
export async function startVirtualBotConnection(
  owner: string,
  generation: number,
  provider: api.BotConnectionRequest['provider'],
  secret?: string
) {
  assertAccount(owner, generation);
  const id = 'bot-' + uuidv4();
  await api.startBotConnection({ provider, id, secret });
  assertAccount(owner, generation);
  return { owner, generation, provider, id };
}

export type BotConnection = Awaited<
  ReturnType<typeof startVirtualBotConnection>
>;

export async function checkVirtualBotConnection({
  owner,
  generation,
  id,
  provider,
}: BotConnection) {
  assertAccount(owner, generation);
  const status = await api.getBotConnection(owner, provider, id);
  assertAccount(owner, generation);
  return status;
}

export function useBotConnection(
  owner: string,
  provider: api.BotConnectionRequest['provider']
) {
  const client = useQueryClient();
  const generation = api.getClientGeneration();
  const start = (secret?: string) =>
    startVirtualBotConnection(owner, generation, provider, secret);
  const check = useCallback(
    async (connection: BotConnection) => {
      const result = await checkVirtualBotConnection(connection);
      if (result.status === 'complete') {
        await client.invalidateQueries({
          queryKey: settingsKey(owner, generation),
        });
        assertAccount(owner, generation);
      }
      return result;
    },
    [client, owner, generation]
  );
  return { start, check };
}

// A DM must never need the owner's memory, files, or even bot profiles to
// decide whether to offer a shortcut to settings.
export function useVirtualBotIds(owner: string, active = true) {
  const enabled = Boolean(active && owner && api.supportsVirtualBots());
  const generation = enabled ? api.getClientGeneration() : 0;
  const query = useQuery({
    queryKey: idKey(owner, generation),
    enabled,
    staleTime: 30_000,
    retry: false,
    queryFn: async () => {
      assertAccount(owner, generation);
      const ids = await api.getVirtualBotIds();
      assertAccount(owner, generation);
      return ids;
    },
  });
  return enabled ? query.data : undefined;
}

// The local command mirror streams changes only. Read it after installing
// the watch and again on reconnect. Advance the query key so that a slower
// read for the previous grant can never replace a newer one.
export function watchVirtualBotCommands(
  owner: string,
  generation: number,
  bot: string,
  refresh: () => void
) {
  let closed = false;
  let watch: number | undefined;
  const current = () =>
    api.getClientGeneration() === generation &&
    api.getCurrentUserId() === owner;
  const invalidate = () => {
    if (!closed && current()) refresh();
  };
  const release = () => {
    if (watch !== undefined && current()) {
      void api.unsubscribe(watch).catch(() => {});
      watch = undefined;
    }
  };
  if (current()) {
    void api.subscribeToVirtualBotCommands(bot, invalidate).then((id) => {
      watch = id;
      if (closed) release();
      else invalidate();
    }, invalidate);
  }
  return () => {
    closed = true;
    release();
  };
}

export function useVirtualBotCommands(owner: string, bot: string | null) {
  const enabled = Boolean(owner && bot && api.supportsVirtualBots());
  const generation = enabled ? api.getClientGeneration() : 0;
  const [revision, refresh] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    if (enabled && bot) {
      return watchVirtualBotCommands(owner, generation, bot, refresh);
    }
  }, [owner, generation, bot, enabled]);
  const query = useQuery({
    queryKey: ['virtualBotCommands', owner, generation, bot, revision],
    enabled,
    gcTime: 0,
    staleTime: 0,
    retry: false,
    queryFn: async () => {
      assertAccount(owner, generation);
      const names = await api.getVirtualBotCommands(bot ?? '');
      assertAccount(owner, generation);
      return names;
    },
  });
  return enabled && !query.isError ? query.data : undefined;
}

const participantKey = (owner: string, generation: number) =>
  ['workspaceBots', owner, generation] as const;

// Enrollment is a ship-side grant, independent of ordinary group membership.
// This read is restricted to public bot identities for one open chat.
export function useWorkspaceBots(owner: string, channelId?: string) {
  const enabled =
    !!owner && !!channelId?.startsWith('chat/') && api.supportsVirtualBots();
  const generation = enabled ? api.getClientGeneration() : 0;
  const query = useQuery({
    queryKey: [...participantKey(owner, generation), channelId],
    enabled,
    staleTime: 0,
    gcTime: 0,
    retry: false,
    queryFn: async () => {
      assertAccount(owner, generation);
      const result = await api.getBotParticipants(channelId ?? '');
      assertAccount(owner, generation);
      return result;
    },
  });
  return enabled && !query.isError ? query.data : undefined;
}

export function useIsVirtualBot(owner: string, contactId?: string | null) {
  const ids = useVirtualBotIds(owner, Boolean(contactId));
  return Boolean(contactId && ids?.includes(contactId));
}

export function mintedBot(
  before: api.VirtualBots,
  after: api.VirtualBots,
  nickname: string
) {
  if (before.owner !== after.owner) return undefined;
  const added = after.bots.filter(
    (bot) =>
      bot.nickname === nickname &&
      !before.bots.some((previous) => previous.id === bot.id)
  );
  // A different client could also have created a bot with that name.
  return added.length === 1 ? added[0] : undefined;
}

function rosterUpdated(
  before: api.VirtualBots,
  after: api.VirtualBots,
  edit: RosterChange
) {
  if ('mint' in edit) {
    const created = mintedBot(before, after, edit.mint.nickname);
    if (!created || !edit.route) return !!created;
    return matchesRoute(created, edit.route, edit.mint.model);
  }
  if ('retire' in edit) {
    return !after.bots.some((bot) => bot.id === edit.retire.ship);
  }
  const bot = after.bots.find((item) => item.id === edit.profile.ship);
  return (
    !!bot &&
    (!edit.profile.edits.nickname ||
      bot.nickname === edit.profile.edits.nickname)
  );
}

// Keep a stable key for the lifetime of a draft. A late acknowledgement or
// a second click can never create a different workspace for that draft.
export const newBotWorkspaceKey = () => `team-${uuidv4()}`;

function matchesRoute(bot: api.VirtualBot, route: BotRoute, model: string) {
  return (
    bot.provider === route.provider &&
    bot.zdr === route.zdr &&
    (route.provider === 'basic' ? model === 'default' : bot.model === model)
  );
}

export class BotMemoryConflict extends Error {}
export class BotUpdatePending extends Error {}

// Match a saved target literally. A grant to one note never implies a
// grant to its channel, and a working file belongs to one bot only.
function canFocus(bot: api.VirtualBot | undefined, name: string) {
  if (!bot) return false;
  if (name === '') return true;
  return name.startsWith('file/')
    ? bot.tools.includes('files') && Object.hasOwn(bot.files, name.slice(5))
    : bot.tools.includes('projects') && bot.grants.includes(name);
}

type ServiceEdit = Extract<
  api.VirtualBotEdit,
  { op: 'service-mode' | 'service-workspace' }
>;

// Bind a workspace confirmation to the members seen when it opened.
// The same provider or workspace name can outlive that authorization.
function serviceTarget(fleet: api.VirtualBots, edit: ServiceEdit) {
  const service = fleet.services?.find(
    (s) => s.id === edit.name && s.permission === edit.permission
  );
  if (!service?.mode) return;
  if (edit.op === 'service-workspace') {
    const room = fleet.serviceWorkspaces?.find((row) => row.id === edit.group);
    if (
      !service.workspaces ||
      !room ||
      room.audience !== edit.audience ||
      edit.allowGuests !== (edit.enabled && room.others.length > 0)
    )
      return;
  }
  return service;
}

function reflectsEdit(after: api.VirtualBots, edit: api.VirtualBotEdit) {
  if (edit.op === 'service-mode' || edit.op === 'service-workspace') {
    const service = serviceTarget(after, edit);
    if (!service) return false;
    if (edit.op === 'service-workspace')
      return service.workspaces?.includes(edit.group) === edit.enabled;
    return (
      service.mode === edit.mode &&
      (edit.mode === 'selected' ||
        after.bots.every((bot) =>
          bot.connectors?.some(
            (c) =>
              c.id === edit.name &&
              c.permission === edit.permission &&
              c.enabled
          )
        ))
    );
  }
  const bot = after.bots.find((item) => item.id === edit.bot);
  if (edit.op === 'global' || edit.op === 'memory') {
    const memory = edit.op === 'global' ? after.global : bot?.memory;
    const fact = memory?.find((item) => item.name === edit.name);
    if (!memory || (edit.body ? fact?.body !== edit.body : !!fact)) {
      throw new BotMemoryConflict();
    }
    return true;
  }
  if (!bot) return false;
  switch (edit.op) {
    case 'policy':
      return bot.policy === edit.body;
    case 'coordination': {
      const saved = bot.coordination;
      return (
        saved?.create === edit.create &&
        saved.accept === edit.accept &&
        saved.role === edit.role &&
        saved.brief === edit.brief &&
        (saved.project ?? '') === (edit.project ?? '')
      );
    }
    case 'listen':
      return bot.coordination?.ownerListen === edit.enabled;
    case 'participate': {
      const seat = bot.coordination?.channels.find(
        (row) => row.id === edit.name
      );
      if (edit.mode === 'off') return !!bot.coordination && !seat;
      return (
        seat?.mode === edit.mode &&
        seat.guests === edit.guests &&
        (edit.ownerListen === undefined ||
          edit.ownerListen === seat.ownerListen)
      );
    }
    case 'dismiss':
      return (
        !!bot.coordination &&
        !bot.coordination.pending.some((row) => row.id === edit.name)
      );
    case 'workspace': {
      if (
        bot.coordination?.pending.some(
          (row) => row.id === edit.key && row.step === 'failed'
        )
      ) {
        throw new Error('Workspace setup failed');
      }
      const group = `${after.owner}/${edit.key}`;
      const joined = (id: string) =>
        after.bots
          .find((b) => b.id === id)
          ?.coordination?.channels.some(
            (seat) => seat.group === group && seat.id === `chat/${group}`
          );
      return edit.bot !== edit.name && joined(edit.bot) && joined(edit.name);
    }
    case 'model':
      return bot.model === edit.body;
    case 'route':
      return matchesRoute(bot, edit, edit.body);
    case 'tool':
      return bot.tools.includes(edit.name) === edit.enabled;
    case 'connector':
      return bot.connectors?.some(
        (c) =>
          c.id === edit.name &&
          c.permission === edit.permission &&
          c.enabled === edit.enabled
      );
    case 'grant':
      return bot.grants.includes(edit.name) === edit.enabled;
    case 'preview':
      return (
        bot.focus === edit.name &&
        canFocus(bot, edit.name) &&
        bot.previewGrants?.includes(edit.name) === true
      );
    case 'focus':
      return (bot.focus ?? '') === edit.name && canFocus(bot, edit.name);
    case 'prompt':
    case 'skill':
    case 'file': {
      const entries =
        edit.op === 'prompt'
          ? bot.prompts
          : edit.op === 'skill'
            ? bot.skills
            : bot.files;
      return (
        (Object.hasOwn(entries, edit.name) ? entries[edit.name] : '') ===
        edit.body
      );
    }
    case 'schedule':
    case 'reschedule': {
      const task = bot.tasks.find((item) => item.id === edit.name);
      const { prompt, schedule, timezone, deliveryMode, runs } = edit.timing;
      return (
        !!task &&
        sameTaskAudience(task.workspace, edit.workspace) &&
        task.label === prompt &&
        task.schedule === schedule &&
        task.timezone === timezone &&
        task.deliveryMode === deliveryMode &&
        (runs === undefined || task.remaining === Number(runs))
      );
    }
    case 'clear':
      return !bot.tasks.some((item) => item.id === edit.name);
    case 'pause':
    case 'resume':
    case 'retry': {
      const task = bot.tasks.find((item) => item.id === edit.name);
      if (
        !task ||
        !sameTaskAudience(task.workspace, edit.workspace) ||
        task.revision === edit.revision
      )
        return false;
      if (edit.op === 'retry') return !!task.lastInput && !task.retryable;
      return task.state === (edit.op === 'pause' ? 'paused' : 'active');
    }
    case 'cancel': {
      const task = bot.tasks.find((item) => item.id === edit.name);
      return (
        !task ||
        (sameTaskAudience(task.workspace, edit.workspace) &&
          (task.state === 'cancelled' || task.state === 'complete'))
      );
    }
    case 'reset':
      // Reset starts a new DM, so the session key can still exist.
      return true;
  }
}

function sameTaskAudience(a?: api.BotTaskWorkspace, b?: api.BotTaskWorkspace) {
  return (
    a?.id === b?.id && a?.since === b?.since && a?.threadId === b?.threadId
  );
}

// A poke acknowledgement is not proof that an edit took effect. In
// particular %steward publishes roster updates asynchronously. Poll only
// reads, never replay a mint or other write when an ack is ambiguous.
export async function applyBotSettingsChange(
  before: api.VirtualBots,
  generation: number,
  edit: BotSettingsChange
) {
  const owner = before.owner;
  assertAccount(owner, generation);
  if ('op' in edit) {
    if (edit.op === 'service-mode' || edit.op === 'service-workspace') {
      const service = serviceTarget(before, edit);
      if (!service) {
        throw new Error('Connection or audience changed. Review access again.');
      }
      if (
        edit.op === 'service-mode'
          ? service.mode === edit.mode
          : service.workspaces?.includes(edit.group) === edit.enabled
      )
        return before;
    }
    if (edit.op === 'connector') {
      const bot = before.bots.find((row) => row.id === edit.bot);
      if (
        !bot?.connectors?.some(
          (c) => c.id === edit.name && c.permission === edit.permission
        )
      ) {
        throw new Error('Connection changed. Reopen it and try again.');
      }
    }
    if (
      (edit.op === 'focus' || edit.op === 'preview') &&
      !canFocus(
        before.bots.find((bot) => bot.id === edit.bot),
        edit.name
      )
    ) {
      throw new Error('Conversation unavailable');
    }
    if (
      edit.op === 'preview' &&
      !/^buckets\/[^/]+\/[^/]+\/[1-9][\d.]*$/.test(edit.name)
    ) {
      throw new Error('An exact Bucket file grant is required');
    }
    if (
      edit.op === 'reschedule' ||
      edit.op === 'pause' ||
      edit.op === 'resume' ||
      edit.op === 'clear' ||
      edit.op === 'retry' ||
      (edit.op === 'cancel' && edit.revision !== undefined)
    ) {
      const task = before.bots
        .find((bot) => bot.id === edit.bot)
        ?.tasks.find((item) => item.id === edit.name);
      if (
        !task ||
        !sameTaskAudience(task.workspace, edit.workspace) ||
        task.revision !== edit.revision
      ) {
        throw new Error('Task changed. Reopen it and try again.');
      }
    }
    if (
      (edit.op === 'schedule' ||
        edit.op === 'reschedule' ||
        edit.op === 'resume' ||
        edit.op === 'retry') &&
      edit.workspace
    ) {
      const bot = before.bots.find((row) => row.id === edit.bot);
      const target = edit.workspace;
      if (
        !bot?.taskChannels?.includes(target.id) ||
        !bot.coordination?.channels.some(
          (slot) => slot.id === target.id && slot.since === target.since
        )
      ) {
        throw new Error('Workspace access changed. Choose a current chat.');
      }
    }
    await api.editVirtualBot(edit);
  } else if ('mint' in edit && edit.route) {
    if (
      !before.providers?.some(
        (p) => p.id === edit.route?.provider && p.connected
      )
    ) {
      throw new Error('Connect this provider before creating a bot');
    }
    await api.editBotRoster({ mint: edit.mint }, edit.route);
  } else {
    await api.editBotRoster(edit);
  }
  const delays =
    'op' in edit && edit.op !== 'workspace'
      ? [0]
      : [0, 150, 350, 500, 1000, 2000, 3000];
  for (const delay of delays) {
    if (delay) await new Promise((resolve) => setTimeout(resolve, delay));
    assertAccount(owner, generation);
    const after = await api.getVirtualBots(owner);
    assertAccount(owner, generation);
    if (!('op' in edit)) {
      if (!rosterUpdated(before, after, edit)) continue;
      if ('profile' in edit) {
        // The roster knows the name. Contacts owns the complete profile
        // and can publish its page after the roster has already changed.
        const actual = await api.getVirtualBotProfile(edit.profile.ship);
        assertAccount(owner, generation);
        const { nickname, bio, avatar } = edit.profile.edits;
        if (
          !actual ||
          (nickname !== undefined && nickname !== actual.nickname?.value) ||
          (bio !== undefined && bio !== (actual.bio?.value ?? null)) ||
          (avatar !== undefined && avatar !== (actual.avatar?.value ?? null))
        )
          continue;
      }
      return after;
    }
    if (!reflectsEdit(after, edit)) {
      if (edit.op === 'workspace') continue;
      throw new Error('Unconfirmed bot update');
    }
    return after;
  }
  throw new BotUpdatePending();
}

function resetBotRuns(
  client: QueryClient,
  owner: string,
  generation: number,
  bot?: string
) {
  return Promise.all(
    ['planetRun', 'planetActivity', 'conversationBotRuns'].map((name) =>
      client.resetQueries({
        queryKey:
          bot && name !== 'conversationBotRuns'
            ? [name, owner, generation, bot]
            : [name, owner, generation],
      })
    )
  );
}

// Registration secrets never enter a mutation key, mutation observer or
// persisted query. Disconnect can retire private runs for several bots.
export function usePlanetServices(owner: string) {
  const client = useQueryClient();
  const generation = api.getClientGeneration();
  return useMemo(() => {
    const planet = api.planetServiceClient(owner, generation);
    const refresh = async (removed = false) => {
      assertAccount(owner, generation);
      if (removed) await resetBotRuns(client, owner, generation);
      const queryKey = settingsKey(owner, generation);
      await client.cancelQueries({ queryKey });
      assertAccount(owner, generation);
      const snapshot = await api.getVirtualBots(owner);
      assertAccount(owner, generation);
      if (client.getQueryState(queryKey))
        client.setQueryData(queryKey, snapshot);
      return snapshot;
    };
    async function edit(
      request: Exclude<api.BotServiceRequest, { op: 'release-service' }>
    ) {
      await planet.edit(request);
      const snapshot = await refresh(request.op !== 'register-mcp');
      const saved = snapshot.services?.find((s) => s.id === request.id);
      if (!!saved !== (request.op === 'register-mcp')) {
        throw new Error('Unconfirmed service update');
      }
      return saved?.permission;
    }
    return {
      planet,
      refresh,
      add: (name: string, url: string, secret: string) =>
        edit({
          op: 'register-mcp',
          id: `custom-${uuidv4()}`,
          name,
          url,
          ...(secret ? { secret } : {}),
        }),
      remove: (service: api.BotService) =>
        edit({
          op: 'remove-mcp',
          id: service.id,
          permission: service.permission,
        }),
    };
  }, [owner, generation, client]);
}

// Owner settings are live, ephemeral reads. Never mirror them to the
// synced contacts DB, persist drafts, or keep a dormant memory cache.
export function useVirtualBots(owner: string, focused: boolean) {
  const client = useQueryClient();
  const enabled = !!owner && api.supportsVirtualBots();
  const generation = enabled ? api.getClientGeneration() : 0;
  // Disabled React Query observers still retain their old data. Detach
  // when the drawer goes out of focus so the full projection can expire.
  const queryKey = focused
    ? settingsKey(owner, generation)
    : (['virtualBotInactive'] as const);
  const ids = idKey(owner, generation);
  const query = useQuery({
    queryKey,
    enabled: enabled && focused,
    staleTime: 0,
    gcTime: 0,
    retry: false,
    queryFn: async () => {
      assertAccount(owner, generation);
      const snapshot = await api.getVirtualBots(owner);
      assertAccount(owner, generation);
      return snapshot;
    },
  });
  const change = useMutation({
    scope: { id: JSON.stringify(queryKey) },
    gcTime: 0,
    retry: false,
    mutationFn: async (edit: BotSettingsChange) => {
      const before = client.getQueryData<api.VirtualBots>(queryKey);
      if (!enabled || !focused || !before || before.owner !== owner) {
        throw new Error('Bot settings are unavailable');
      }
      const after = await applyBotSettingsChange(before, generation, edit);
      if (
        !('op' in edit) ||
        edit.op === 'participate' ||
        edit.op === 'workspace'
      ) {
        await client.invalidateQueries({
          queryKey: participantKey(owner, generation),
        });
      }
      // A permission edit can rotate the engine, hide a binding, or
      // remove the room entirely. Drop any visible private snapshot
      // before rechecking a pinned/finished run under the new grants.
      const changed =
        'retire' in edit
          ? edit.retire.ship
          : 'op' in edit &&
              [
                'grant',
                'tool',
                'participate',
                'reset',
                'policy',
                'coordination',
                'connector',
                'focus',
                'listen',
              ].includes(edit.op)
            ? edit.bot
            : undefined;
      if (
        changed ||
        ('op' in edit &&
          (edit.op === 'service-mode' || edit.op === 'service-workspace'))
      ) {
        await resetBotRuns(client, owner, generation, changed);
      }
      await Promise.all([
        client.cancelQueries({ queryKey }),
        client.cancelQueries({ queryKey: ids }),
      ]);
      assertAccount(owner, generation);
      if (client.getQueryState(queryKey)) client.setQueryData(queryKey, after);
      client.setQueryData(
        ids,
        after.bots.map((bot) => bot.id)
      );
      return after;
    },
    onError: async () => {
      if (generation === api.getClientGeneration()) {
        await Promise.all([
          client.invalidateQueries({ queryKey }),
          client.invalidateQueries({ queryKey: ids }),
          client.invalidateQueries({
            queryKey: participantKey(owner, generation),
          }),
        ]);
      }
    },
  });
  return { query, save: change.mutateAsync, busy: change.isPending };
}

// Read-through only. Do not mirror local run details into the shared
// SQLite Lens cache, or retain them across an account/revision change.
export async function loadPlanetRun(bot: string, lensId: string) {
  const generation = api.getClientGeneration();
  const owner = api.getCurrentUserId();
  assertAccount(owner, generation);
  const run = await api.getPlanetRun(bot, lensId);
  assertAccount(owner, generation);
  return run;
}

export function usePlanetActivity(owner: string, bot: string) {
  const generation = api.getClientGeneration();
  return useQuery({
    queryKey: ['planetActivity', owner, generation, bot],
    queryFn: async () => {
      assertAccount(owner, generation);
      const rows = await api.getPlanetActivity(bot);
      assertAccount(owner, generation);
      return rows;
    },
    enabled: Boolean(owner && bot && api.supportsVirtualBots()),
    gcTime: 0,
    refetchInterval: 5000,
    retry: false,
  });
}

// Fetch one audience only while its inspector is mounted. Auth and the
// account generation are checked both before and after the read. No Lens
// previews or private run records are copied into the shared SQLite cache.
export function useConversationBotRuns(
  owner: string,
  channelId?: string,
  threadId?: string,
  focused = true
) {
  const enabled = !!(
    owner &&
    focused &&
    api.supportsVirtualBots() &&
    (channelId?.startsWith('chat/') || channelId?.startsWith('~'))
  );
  const generation = enabled ? api.getClientGeneration() : 0;
  return useQuery({
    queryKey: ['conversationBotRuns', owner, generation, channelId, threadId],
    queryFn: async () => {
      assertAccount(owner, generation);
      const result = await api.getConversationBotRuns(channelId!, threadId);
      assertAccount(owner, generation);
      return result;
    },
    enabled,
    gcTime: 0,
    retry: false,
    refetchInterval: (query) =>
      query.state.error
        ? false
        : query.state.data?.some(
              (row) => row.status === 'running' || row.status === 'queued'
            )
          ? 2000
          : 10000,
  });
}
