import * as api from '@tloncorp/api';
import { desig } from '@tloncorp/api/lib/urbit';

import * as db from '../db';
import { createDevLogger } from '../debug';
import * as logic from '../logic';
import {
  createChannel,
  deleteChannel,
  unpinItem,
  upsertDmChannel,
} from './channelActions';
import { createDefaultGroup, updateGroupMeta } from './groupActions';
import { finalizeAndSendPost } from './postActions';

const logger = createDevLogger('agentGroupOnboarding', false);
const wait = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));
const DEFAULT_AGENT_GROUP_TITLE = 'My agent workspace';
const MAX_GENERATED_GROUP_TITLE_LENGTH = 32;
const PENDING_GROUP_ADOPTION_ATTEMPTS = 8;
const PENDING_GROUP_ADOPTION_DELAY_MS = 500;
const notesChannelFlights = new Map<string, Promise<db.Channel>>();
type AgentStandingFlight = {
  readyToReveal: Promise<void>;
  complete: Promise<void>;
};

const agentStandingFlights = new Map<string, AgentStandingFlight>();
const agentGroupFurnishingFlights = new Map<
  string,
  Promise<AgentGroupFurnishingStart>
>();

export function rememberGroupAgent(groupId: string, agentShipId: string) {
  return db.agentGroupAgents.setValue((current) => ({
    ...current,
    [groupId]: agentShipId,
  }));
}

function getClientDateTimeContext() {
  const resolved = Intl.DateTimeFormat().resolvedOptions();
  return {
    timezone: resolved.timeZone?.trim() || 'UTC',
    locale: resolved.locale?.trim() || 'en-US',
  };
}

export type AgentGroupFurnishing = {
  group: db.Group;
  chatChannelId: string;
  agentShipId: string;
  /** Membership is visible and the admin grant request has been accepted. */
  readyToReveal: Promise<void>;
  /** Seating and admin verification deliberately overlap the intro wait. */
  tail: Promise<void>;
};

export type AgentGroupFurnishingStart = {
  group: db.Group;
  chatChannel: db.Channel;
  agentShipId: string;
  /** First-run setup, or the later group's greeting, continues after chat opens. */
  complete: Promise<AgentGroupFurnishing>;
};

type FurnishParams = {
  /** Omit to create a new group; provide to adopt a provisioned home group. */
  groupId?: string;
  title?: string;
  /** Local/sandbox escape hatch when there is no hosting account. */
  agentShipId?: string;
  /** Lets the bot introduce the provisioned home group as the user's first. */
  isFirstGroup?: boolean;
  /** Only the new-account signup path opts into campaign enrollment. */
  campaignEligible?: boolean;
  /** Distinguishes explicit later creations while preserving remount retries. */
  requestId?: string;
  /**
   * Let onboarding name a group it adopted. Adoption otherwise keeps whatever
   * name the group arrived with, since the caller usually hands in a group the
   * user already owns — but onboarding's home group arrives under a generated
   * placeholder that exists to be replaced. Honoured only while the title
   * still is such a placeholder (`isProvisionedAgentGroupTitle`).
   */
  canRenameGroup?: boolean;
  /**
   * Remove the pin Hosting places on the provisioned group. Only the splash's
   * pre-handoff pass asks: a repair after the app is visible could otherwise
   * remove a pin the user has since placed.
   */
  removeProvisionedPin?: boolean;
};

/**
 * Establish an agent group with its chat, the bot's place in it and the
 * request that starts the bot's onboarding.
 */
export async function ensureAgentGroupFurnished(
  params: FurnishParams = {}
): Promise<AgentGroupFurnishing> {
  const started = await startAgentGroupFurnishing(params);
  return started.complete;
}

/**
 * Establish enough of an agent group to open its chat, then finish its
 * first-run setup or later-group greeting without blocking navigation.
 */
export async function startAgentGroupFurnishing(
  params: FurnishParams = {}
): Promise<AgentGroupFurnishingStart> {
  const flightKey = agentGroupFurnishingFlightKey(
    params,
    api.getCurrentUserId()
  );
  return startAgentGroupFurnishingFlight(flightKey, () =>
    startAgentGroupFurnishingOnce(params)
  );
}

function agentGroupFurnishingFlightKey(
  params: Pick<FurnishParams, 'groupId' | 'requestId'>,
  currentUserId: string
) {
  return params.groupId ?? params.requestId ?? `new:${currentUserId}`;
}

function startAgentGroupFurnishingFlight(
  flightKey: string,
  start: () => Promise<AgentGroupFurnishingStart>
): Promise<AgentGroupFurnishingStart> {
  const existingFlight = agentGroupFurnishingFlights.get(flightKey);
  if (existingFlight) return existingFlight;

  const clearFlight = () => {
    if (agentGroupFurnishingFlights.get(flightKey) === flight) {
      agentGroupFurnishingFlights.delete(flightKey);
    }
  };
  const flight = start().then(
    (started) => ({
      ...started,
      // Remounts must share the completion pass too; clearing after only the
      // quick start phase can race duplicate intro posts into the same chat.
      complete: started.complete.finally(clearFlight),
    }),
    (error) => {
      clearFlight();
      throw error;
    }
  );
  agentGroupFurnishingFlights.set(flightKey, flight);
  return flight;
}

async function startAgentGroupFurnishingOnce(
  params: FurnishParams
): Promise<AgentGroupFurnishingStart> {
  const resolved = await resolveAgent(params.agentShipId);
  if (!resolved.agentShipId) {
    throw new Error('Your agent is not available right now.');
  }

  const group = params.groupId
    ? await adoptGroup(params.groupId)
    : await createOrResumeAgentGroup({
        agentShipId: resolved.agentShipId,
        title: params.title ?? DEFAULT_AGENT_GROUP_TITLE,
      });
  const chatChannel = await ensureChatChannel(group);
  await rememberGroupAgent(group.id, resolved.agentShipId);
  const initialGroupTitle = group.title ?? null;
  // A newly created placeholder can be renamed for any agent group. An
  // adopted group needs explicit permission and must still have a Hosting
  // placeholder title, so a name the owner chose is never overwritten.
  const canRenameGroup =
    params.canRenameGroup == null
      ? params.groupId
        ? false
        : params.title == null || params.title === DEFAULT_AGENT_GROUP_TITLE
      : params.canRenameGroup &&
        isProvisionedAgentGroupTitle(initialGroupTitle, await ownerNaming());

  await db.agentGroupOnboardingLocks.setValue((current) => ({
    ...current,
    [group.id]: furnishingLockMarker(current[group.id], {
      initialGroupTitle,
      canRenameGroup,
      now: Date.now(),
    }),
  }));
  const complete = finishAgentGroupFurnishing({
    group,
    chatChannel,
    agentShipId: resolved.agentShipId,
    hostedShipId: resolved.hostedShipId,
    isFirstGroup: params.isFirstGroup ?? false,
    removeProvisionedPin: params.removeProvisionedPin ?? false,
    campaignEligible: params.campaignEligible ?? false,
  });

  return {
    group,
    chatChannel,
    agentShipId: resolved.agentShipId,
    complete,
  };
}

async function createOrResumeAgentGroup({
  agentShipId,
  title,
}: {
  agentShipId: string;
  title: string;
}) {
  const currentUserId = api.getCurrentUserId();
  const pending = await db.pendingAgentGroupCreation.getValue();
  const pendingGroupId =
    typeof pending === 'string' ? pending : pending?.groupId;
  const groupId = pendingGroupId ?? `${currentUserId}/${logic.getRandomId()}`;
  const defaultChannelId =
    typeof pending === 'object' && pending
      ? pending.defaultChannelId
      : `chat/${currentUserId}/${logic.getRandomId()}`;

  if (pendingGroupId) {
    let completedPendingGroup = false;
    try {
      const pendingGroup = await waitForPendingGroupWithChat(() =>
        adoptGroup(groupId)
      );
      const pendingChat = pendingGroup.channels?.find(
        (channel) => channel.type === 'chat'
      );
      if (
        pendingChat &&
        (await channelHasAgentIntroRequest(
          pendingGroup.id,
          pendingChat.id,
          currentUserId
        ))
      ) {
        completedPendingGroup = true;
      } else {
        return pendingGroup;
      }
    } catch {
      // Retrying the exact group/channel payload is safe even if an ambiguous
      // earlier request finishes late, and recovers definitive pre-send
      // failures without stranding the persisted pending marker.
      if (typeof pending === 'string') {
        await db.pendingAgentGroupCreation.setValue({
          groupId,
          defaultChannelId,
        });
      }
      try {
        return await createDefaultGroup({
          groupId,
          defaultChannelId,
          memberIds: [agentShipId],
          title,
        });
      } catch (createError) {
        try {
          return await waitForPendingGroupWithChat(() => adoptGroup(groupId), {
            attempts: 2,
          });
        } catch {
          throw createError;
        }
      }
    }

    if (completedPendingGroup) {
      // The intro request is the last step of furnishing. If it is already
      // durable, this marker survived a crash between that post and
      // the local clear; treating it as unfinished would reopen a completed
      // onboarding instead of creating the group the user asked for now.
      await db.pendingAgentGroupCreation.setValue((current) =>
        (typeof current === 'string' ? current : current?.groupId) === groupId
          ? null
          : current
      );
      return createOrResumeAgentGroup({ agentShipId, title });
    }
  }

  await db.pendingAgentGroupCreation.setValue({ groupId, defaultChannelId });

  const local = await db.getGroup({ id: groupId });
  if (local) {
    try {
      return await adoptGroup(groupId);
    } catch {
      // The prior create may have failed before the ship persisted it. Retry
      // with the same id so a late success cannot leave a second group behind.
      if (local) await db.deleteGroup(groupId);
    }
  }
  return createDefaultGroup({
    groupId,
    defaultChannelId,
    memberIds: [agentShipId],
    title,
  });
}

async function waitForPendingGroupWithChat(
  loadGroup: () => Promise<db.Group>,
  {
    attempts = PENDING_GROUP_ADOPTION_ATTEMPTS,
    delayMs = PENDING_GROUP_ADOPTION_DELAY_MS,
  }: { attempts?: number; delayMs?: number } = {}
): Promise<db.Group> {
  let lastError: unknown;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      const group = await loadGroup();
      if (group.channels?.some((channel) => channel.type === 'chat')) {
        return group;
      }
      lastError = new Error(
        'The pending workspace is still creating its chat.'
      );
    } catch (error) {
      lastError = error;
    }
    if (attempt + 1 < attempts && delayMs > 0) await wait(delayMs);
  }
  throw lastError ?? new Error('The pending workspace is not ready yet.');
}

/**
 * The onboarding record a furnishing attempt leaves for its group. Every new
 * agent group starts with the same placeholder title, so rename provenance is
 * kept for all of them, and a late attempt keeps what an earlier one recorded.
 */
function furnishingLockMarker(
  existing: db.AgentGroupOnboardingLock | undefined,
  {
    initialGroupTitle,
    canRenameGroup,
    now,
  }: {
    initialGroupTitle: string | null;
    canRenameGroup: boolean;
    now: number;
  }
): db.AgentGroupOnboardingLock {
  return {
    ...existing,
    createdAt: existing?.createdAt ?? now,
    initialGroupTitle: existing?.initialGroupTitle ?? initialGroupTitle,
    canRenameGroup: existing?.canRenameGroup ?? canRenameGroup,
  };
}

async function finishAgentGroupFurnishing({
  group: initialGroup,
  chatChannel,
  agentShipId,
  hostedShipId,
  isFirstGroup,
  removeProvisionedPin,
  campaignEligible,
}: {
  group: db.Group;
  chatChannel: db.Channel;
  agentShipId: string;
  hostedShipId: string | null;
  isFirstGroup: boolean;
  removeProvisionedPin: boolean;
  campaignEligible: boolean;
}): Promise<AgentGroupFurnishing> {
  return retryAgentGroupFurnishCore(
    () =>
      finishAgentGroupFurnishingOnce({
        initialGroup,
        chatChannel,
        agentShipId,
        hostedShipId,
        isFirstGroup,
        removeProvisionedPin,
        campaignEligible,
      }),
    { groupId: initialGroup.id }
  );
}

async function finishAgentGroupFurnishingOnce({
  initialGroup: group,
  chatChannel,
  agentShipId,
  hostedShipId,
  isFirstGroup,
  removeProvisionedPin,
  campaignEligible,
}: {
  initialGroup: db.Group;
  chatChannel: db.Channel;
  agentShipId: string;
  hostedShipId: string | null;
  isFirstGroup: boolean;
  removeProvisionedPin: boolean;
  campaignEligible: boolean;
}): Promise<AgentGroupFurnishing> {
  if (removeProvisionedPin) await unpinProvisionedGroup(group.id);
  // A new workspace starts with its chat alone. The notebook a recurring-task
  // plan posts into is made when the owner confirms that plan.

  // The request goes where the user is. First-run onboarding happens in the
  // bot DM, so its request goes there — and, since a DM's nest names no group,
  // that request is how the bot learns which group is the user's. A later
  // workspace opens straight into its own chat, so its request goes there;
  // sending it to the DM would have the bot answer in a conversation the user
  // has just left.
  // The local agent override has no Hosting behind it and so no provisioned
  // DM row to post into — sending there throws and furnishing spins to its
  // deadline. It stays in the chat; only a hosted bot's first run uses the DM.
  await ensureIntroRequest(
    group.id,
    isFirstGroup && hostedShipId
      ? { channelId: agentShipId, channelType: 'dm' }
      : { channelId: chatChannel.id, channelType: 'chat' },
    isFirstGroup,
    campaignEligible
  );
  await db.pendingAgentGroupCreation.setValue((current) =>
    (typeof current === 'string' ? current : current?.groupId) === group.id
      ? null
      : current
  );

  logger.trackEvent('Agent Group Furnish Core Completed', {
    groupId: group.id,
    chatChannelId: chatChannel.id,
  });

  const standing = reconcileAgentStandingUntilReady({
    groupId: group.id,
    agentShipId,
    hostedShipId,
  });
  const tail = standing.complete.catch((error) => {
    logger.trackError('Agent Group Furnish Tail Failed', {
      error,
      groupId: group.id,
    });
    throw error;
  });

  return {
    group,
    chatChannelId: chatChannel.id,
    agentShipId,
    readyToReveal: standing.readyToReveal,
    tail,
  };
}

async function retryAgentGroupFurnishCore<T>(
  operation: () => Promise<T>,
  { groupId, delayMs = 1_000 }: { groupId: string; delayMs?: number }
): Promise<T> {
  return logic.withRetry(operation, {
    numOfAttempts: 2,
    startingDelay: delayMs,
    retry: (error) => {
      logger.trackError('Agent Group Furnish Core Failed; Retrying', {
        error,
        groupId,
      });
      return true;
    },
  });
}

export function buildAgentGroupTitle({
  purposeId,
  topics,
}: {
  purposeId: api.AgentOnboardingPurposeId;
  topics: readonly string[];
}) {
  const cleanTopics = topics.map((topic) => topic.trim()).filter(Boolean);
  const fallbackTopic =
    purposeId === 'agent-learning' ? 'Something new' : 'New';
  const primaryTopic = cleanTopics[0] || fallbackTopic;
  const countSuffix =
    cleanTopics.length > 1 ? ` + ${cleanTopics.length - 1} more` : '';
  const prefix = purposeId === 'agent-learning' ? 'Learning ' : '';
  const suffix =
    purposeId === 'agent-learning'
      ? ''
      : purposeId === 'agent-daily-digest'
        ? ' Updates'
        : ' Research';
  const maxPrimaryLength = Math.max(
    1,
    MAX_GENERATED_GROUP_TITLE_LENGTH -
      prefix.length -
      countSuffix.length -
      suffix.length
  );
  const clippedPrimary = (() => {
    if (primaryTopic.length <= maxPrimaryLength) return primaryTopic;

    const candidate = primaryTopic.slice(0, maxPrimaryLength + 1);
    const lastWordBoundary = candidate.lastIndexOf(' ');
    if (lastWordBoundary > 0) {
      return candidate.slice(0, lastWordBoundary).trimEnd();
    }
    return `${primaryTopic.slice(0, maxPrimaryLength - 1).trimEnd()}…`;
  })();

  return `${prefix}${clippedPrimary}${countSuffix}${suffix}`;
}

/** Rename only the untouched placeholder created or adopted for onboarding. */
function isAgentGroupTitleRenameEligible(
  lock: db.AgentGroupOnboardingLock,
  title: string | null
) {
  return (
    lock.canRenameGroup === true &&
    (title === lock.initialGroupTitle || title === lock.generatedGroupTitle)
  );
}

export async function renameAgentGroupFromOnboarding({
  groupId,
  purposeId,
  topics,
}: {
  groupId: string;
  purposeId: api.AgentOnboardingPurposeId;
  topics: readonly string[];
}) {
  try {
    const lock = (await db.agentGroupOnboardingLocks.getValue())[groupId];
    if (!lock) return;
    // The local row can lag a rename from another client. Re-read the ship
    // immediately before deciding whether the placeholder is still untouched.
    const group = await api.getGroup(groupId);
    if (!group || !isAgentGroupTitleRenameEligible(lock, group.title ?? null))
      return;

    const title = buildAgentGroupTitle({ purposeId, topics });
    if (title === group.title) return;
    let renameStillAllowed = false;
    await db.agentGroupOnboardingLocks.setValue((current) => {
      const currentLock = current[groupId];
      if (
        !currentLock ||
        !isAgentGroupTitleRenameEligible(currentLock, group.title ?? null)
      )
        return current;
      renameStillAllowed = true;
      return {
        ...current,
        [groupId]: { ...currentLock, generatedGroupTitle: title },
      };
    });
    if (!renameStillAllowed) return;
    await updateGroupMeta({ ...group, title });
  } catch (error) {
    // Naming is cosmetic and must never prevent the provision request.
    logger.trackError('Failed to name agent onboarding group', {
      error,
      groupId,
    });
  }
}

async function adoptGroup(groupId: string): Promise<db.Group> {
  const group = await api.getGroup(groupId);
  if (!group.currentUserIsMember || !group.currentUserIsHost) {
    throw new Error('Only the workspace owner can set up an agent workspace.');
  }
  await db.insertGroups({ groups: [group] });
  return group;
}

async function ensureChatChannel(group: db.Group): Promise<db.Channel> {
  const existing = group.channels?.find((channel) => channel.type === 'chat');
  if (existing) {
    await db.insertGroups({ groups: [group] });
    if (existing.currentUserIsMember) {
      await db.updateChannel({ id: existing.id, currentUserIsMember: true });
    }
    return existing;
  }

  // Older hosts can omit channels from the create response. Preserve the
  // remote check in that case so a slow response never creates a duplicate.
  const remote = await api.getGroup(group.id);
  const remoteExisting = remote.channels?.find(
    (channel) => channel.type === 'chat'
  );
  if (remoteExisting) {
    await db.insertGroups({ groups: [remote] });
    if (remoteExisting.currentUserIsMember) {
      await db.updateChannel({
        id: remoteExisting.id,
        currentUserIsMember: true,
      });
    }
    return remoteExisting;
  }
  return createChannel({
    groupId: group.id,
    title: 'General',
    channelType: 'chat',
  });
}

/**
 * Adopt a notebook the ship already lists.
 *
 * `insertGroups` (like `insertChannels`) leaves `currentUserIsMember` out of
 * its conflict-update set, so a row an earlier sync created as a non-member
 * stays that way no matter how often the group is re-inserted. For a notebook
 * the owner hosts and the ship reports as readable, that is simply wrong — it
 * puts their own notebook under "Available Channels" behind a Join button. A
 * direct update is the only write that clears it.
 */
async function adoptNotebook(
  remote: db.Group,
  notebook: db.Channel
): Promise<db.Channel> {
  await db.insertGroups({ groups: [remote] });
  if (notebook.currentUserIsMember) {
    await db.updateChannel({ id: notebook.id, currentUserIsMember: true });
  }
  return notebook;
}

export async function ensureAgentGroupNotebook(
  groupId: string
): Promise<db.Channel> {
  const existingFlight = notesChannelFlights.get(groupId);
  if (existingFlight) return existingFlight;

  const flight = ensureSingleNotesChannelOnce(groupId).finally(() => {
    if (notesChannelFlights.get(groupId) === flight) {
      notesChannelFlights.delete(groupId);
    }
  });
  notesChannelFlights.set(groupId, flight);
  return flight;
}

async function ensureSingleNotesChannelOnce(
  groupId: string
): Promise<db.Channel> {
  for (const delay of [0, 300, 800]) {
    if (delay) await wait(delay);
    const remote = await api.getGroup(groupId);
    const notebooks =
      remote.channels?.filter((channel) => channel.type === 'notes') ?? [];
    if (notebooks.length > 1) {
      throw ambiguousNotebooksError();
    }
    if (notebooks.length === 1) {
      return adoptNotebook(remote, notebooks[0]!);
    }
  }

  let createdNotebookId: string | undefined;
  try {
    const created = await createChannel({
      groupId,
      title: 'Updates',
      channelType: 'notes',
    });
    createdNotebookId = created.id;
    // The notes API assigns flags, so two devices cannot submit the same
    // creation id. Re-read and deterministically reconcile the duplicate
    // default notebooks instead of relying on this process-local flight.
    const remote = await api.getGroup(groupId);
    const notebooks =
      remote.channels?.filter((channel) => channel.type === 'notes') ?? [];
    if (notebooks.length === 0) {
      throw new Error('The onboarding notebook was not listed after creation.');
    }
    return notebooks.length === 1
      ? adoptNotebook(remote, notebooks[0]!)
      : reconcileCreatedOnboardingNotebook(
          groupId,
          notebooks,
          createdNotebookId
        );
  } catch (error) {
    // A timeout can hide a successful create. Adopt only an unambiguous result.
    const remote = await api.getGroup(groupId);
    const notebooks =
      remote.channels?.filter((channel) => channel.type === 'notes') ?? [];
    if (notebooks.length === 1) {
      return adoptNotebook(remote, notebooks[0]!);
    }
    if (notebooks.length > 1) {
      return createdNotebookId
        ? reconcileCreatedOnboardingNotebook(
            groupId,
            notebooks,
            createdNotebookId
          )
        : Promise.reject(ambiguousNotebooksError());
    }
    throw error;
  }
}

function ambiguousNotebooksError() {
  return new Error(
    'This workspace has multiple notebooks. Remove the extra notebook and try again.'
  );
}

function chooseCreatedNotebookResolution(
  notebooks: db.Channel[],
  createdNotebookId: string
) {
  const created = notebooks.find(
    (notebook) => notebook.id === createdNotebookId
  );
  const others = notebooks.filter(
    (notebook) => notebook.id !== createdNotebookId
  );
  if (!created || others.length !== 1) throw ambiguousNotebooksError();
  const [other] = others;
  // We can prove only this client's freshly returned notebook is disposable.
  // Use ID ordering solely to ensure two racing clients do not both delete
  // their own notebook. Never delete an existing channel based on its title.
  if (created.id.localeCompare(other!.id) < 0) throw ambiguousNotebooksError();
  return { created, keeper: other! };
}

async function reconcileCreatedOnboardingNotebook(
  groupId: string,
  notebooks: db.Channel[],
  createdNotebookId: string
) {
  const { created, keeper } = chooseCreatedNotebookResolution(
    notebooks,
    createdNotebookId
  );
  await deleteChannel({ channelId: created.id, groupId });
  for (const delay of [0, 300, 800]) {
    if (delay) await wait(delay);
    const reconciled = await api.getGroup(groupId);
    const remaining =
      reconciled.channels?.filter((channel) => channel.type === 'notes') ?? [];
    if (remaining.length === 1 && remaining[0]!.id === keeper.id) {
      return adoptNotebook(reconciled, remaining[0]!);
    }
  }
  throw new Error('Could not reconcile concurrent onboarding notebooks.');
}

function buildIntroRequest(
  groupId: string,
  isFirstGroup: boolean,
  campaignEligible: boolean
): api.PostBlobDataEntryAgentIntroRequest {
  const clientDateTime = getClientDateTimeContext();
  return {
    type: 'tlon-agent-intro-request',
    version: 1,
    groupId,
    ...(isFirstGroup ? { isFirstGroup: true } : {}),
    clientTimezone: clientDateTime.timezone,
    clientLocale: clientDateTime.locale,
    ...(isFirstGroup && campaignEligible ? { campaignVersion: 1 } : {}),
    timezone: clientDateTime.timezone,
  };
}

/**
 * The names Hosting could have built the group's title from. Signup persists
 * the chosen nickname locally before the profile update reaches the ship, and
 * revival defers that update, so the synced contact alone can lag the title.
 */
async function ownerNaming() {
  const id = api.getCurrentUserId();
  const [contact, splashNickname] = await Promise.all([
    db.getContact({ id }).catch(() => null),
    db.splashNickname.getValue().catch(() => ''),
  ]);
  return { id, nicknames: [contact?.nickname, splashNickname] };
}

/**
 * Hosting provisions the home group as "<owner>'s Group" — the ship, or the
 * nickname when one was set — and older flows used a few bare defaults. Only a
 * title still in that family is a placeholder onboarding may replace.
 */
function isProvisionedAgentGroupTitle(
  title: string | null,
  owner: { id: string; nicknames?: Array<string | null | undefined> }
) {
  const trimmed = title?.trim() ?? '';
  if (!trimmed || trimmed === DEFAULT_AGENT_GROUP_TITLE) return true;
  if (['Group', 'Home', 'Home Group', 'My agent group'].includes(trimmed)) {
    return true;
  }
  const possessive = /['\u2019]s Group$/;
  if (!possessive.test(trimmed)) return false;
  const named = trimmed.replace(possessive, '');
  return (
    named === owner.id ||
    named === desig(owner.id) ||
    (owner.nicknames ?? []).some((nickname) => {
      const candidate = nickname?.trim();
      return !!candidate && named === candidate;
    })
  );
}

async function unpinProvisionedGroup(groupId: string) {
  try {
    const pin = (await db.getPins()).find((entry) => entry.itemId === groupId);
    if (pin) await unpinItem(pin);
  } catch (error) {
    // A pin left in place is cosmetic; it must not fail furnishing.
    logger.trackError('Failed to unpin the provisioned agent group', { error });
  }
}

async function ensureIntroRequest(
  groupId: string,
  /** The bot DM (addressed by the bot's id) or the workspace's own chat. */
  { channelId, channelType }: { channelId: string; channelType: 'dm' | 'chat' },
  isFirstGroup: boolean,
  campaignEligible: boolean
) {
  const currentUserId = api.getCurrentUserId();
  // Before the early return, not after it. The row has to exist locally
  // whether or not the request still needs sending: the landing consumer
  // acknowledges the destination without waiting for sync, and `ChannelScreen`
  // renders null until the channel is there, so a request that already landed
  // remotely would otherwise strand the user on an empty screen. On a fresh
  // account the bot's DM may so far exist only on the ship -- Hosting made it,
  // sync has not caught up. Starting it from here is the same pending row the
  // New Message flow uses, and it is an upsert: an already-synced DM comes
  // back untouched.
  if (channelType === 'dm') {
    await upsertDmChannel({ participants: [channelId] });
  }
  const alreadyPosted = await channelHasAgentIntroRequest(
    groupId,
    channelId,
    currentUserId
  );
  if (alreadyPosted) return;

  const blob = logic.appendToPostBlob(
    undefined,
    buildIntroRequest(groupId, isFirstGroup, campaignEligible)
  );
  await finalizeAndSendPost(
    {
      channelId,
      channelType,
      // This post is a hidden, typed control-plane request. Empty copy avoids
      // making the conversation preview claim the owner said setup prose.
      content: [''],
      attachments: [],
      blob,
      replyToPostId: null,
      isEdit: false,
    },
    { rejectOnDefinitiveFailure: true }
  );
}

async function channelHasAgentIntroRequest(
  groupId: string,
  channelId: string,
  currentUserId: string
) {
  const history = await api.getChannelPosts({
    channelId,
    mode: 'newest',
    count: 50,
  });
  return historyHasAgentIntroRequest(history.posts, currentUserId, groupId);
}

function historyHasAgentIntroRequest(
  posts: Awaited<ReturnType<typeof api.getChannelPosts>>['posts'],
  currentUserId: string,
  groupId: string
) {
  return posts.some(
    (post) =>
      post.authorId === currentUserId &&
      logic.findPostBlobEntry(post.blob, 'tlon-agent-intro-request')
        ?.groupId === groupId
  );
}

/**
 * The owner's own bot, or null when they have none or it can't be found in
 * time. A slow or failed lookup leaves the bot out rather than holding up
 * what is waiting on it.
 */
export async function getOwnAgentShipId(
  explicit?: string,
  timeoutMs = 3000
): Promise<string | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      resolveAgent(explicit).then((resolved) => resolved.agentShipId),
      new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), timeoutMs);
      }),
    ]);
  } catch (error) {
    logger.trackError("Could not find the owner's bot", { error });
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function resolveAgent(explicit?: string): Promise<{
  agentShipId: string | null;
  hostedShipId: string | null;
}> {
  if (explicit) {
    return { agentShipId: api.preSig(explicit), hostedShipId: null };
  }
  const [trustedBots, enabled, hostedShipId] = await Promise.all([
    db.stewardBots.getValue(),
    db.hostingBotEnabled.getValue(),
    db.hostedUserNodeId.getValue(),
  ]);
  // The ship trusts the owner's bot in %steward, so it names the bot without
  // a Hosting session, whoever runs it. Hosting stays the source for desks
  // without steward bots.
  const currentUserId = api.getCurrentUserId();
  const trustedBot = logic.ownBotFromTrusted(trustedBots, currentUserId);
  if (trustedBot) {
    // Only Hosting's own bot moon can be cordoned and joined through Hosting;
    // a bot run elsewhere takes the invite like any other member.
    const isHostingBot = trustedBot === api.getBotUserIdForUser(currentUserId);
    return {
      agentShipId: trustedBot,
      hostedShipId: isHostingBot ? hostedShipId || null : null,
    };
  }
  if (!enabled || !hostedShipId) {
    return { agentShipId: null, hostedShipId: null };
  }
  const moon = await api.getTlawnMoon(hostedShipId);
  if (!moon) return { agentShipId: null, hostedShipId };
  const host = desig(hostedShipId.trim());
  const prefix = desig(moon.trim());
  return {
    agentShipId: api.preSig(
      prefix.endsWith(`-${host}`) ? prefix : `${prefix}-${host}`
    ),
    hostedShipId,
  };
}

async function reconcileAgentStanding({
  groupId,
  agentShipId,
  hostedShipId,
  onReadyToReveal,
  deps = {},
}: {
  groupId: string;
  agentShipId: string;
  hostedShipId: string | null;
  onReadyToReveal: () => void;
  deps?: {
    getGroup?: typeof api.getGroup;
    addMembersToRole?: typeof api.addMembersToRole;
    addCordonThenJoin?: typeof addCordonThenJoin;
  };
}) {
  const getGroup = deps.getGroup ?? api.getGroup;
  const addMembersToRole = deps.addMembersToRole ?? api.addMembersToRole;
  const cordonThenJoin = deps.addCordonThenJoin ?? addCordonThenJoin;
  let lastError: unknown;
  for (const delay of [0, 1_000, 2_000, 5_000, 10_000]) {
    if (delay) await wait(delay);
    try {
      let group = await getGroup(groupId);
      if (agentHasAdmin(group, agentShipId)) {
        onReadyToReveal();
        logger.trackEvent('Agent Group Furnish Tail Verified', { groupId });
        return;
      }
      if (hostedShipId && !agentHasJoined(group, agentShipId)) {
        const moon = desig(agentShipId);
        await cordonThenJoin(hostedShipId, groupId, moon);
        group = await getGroup(groupId);
      }
      if (agentHasJoined(group, agentShipId)) {
        await addMembersToRole({
          groupId,
          roleId: 'admin',
          ships: [agentShipId],
        });
        // The bot can consume the intro request as soon as it is joined. Keep
        // verifying the admin grant in the background, but do not hide the
        // already-mounted conversation while that read-back propagates.
        onReadyToReveal();
      }
      group = await getGroup(groupId);
      if (agentHasAdmin(group, agentShipId)) {
        logger.trackEvent('Agent Group Furnish Tail Verified', { groupId });
        return;
      }
    } catch (error) {
      lastError = error;
    }
  }
  throw new Error(
    `Could not verify the agent seat: ${String(lastError ?? '')}`
  );
}

function reconcileAgentStandingUntilReady(params: {
  groupId: string;
  agentShipId: string;
  hostedShipId: string | null;
}) {
  const existing = agentStandingFlights.get(params.groupId);
  if (existing) return existing;
  let resolveReadyToReveal!: () => void;
  let rejectReadyToReveal!: (error: unknown) => void;
  let revealSettled = false;
  const readyToReveal = new Promise<void>((resolve, reject) => {
    resolveReadyToReveal = () => {
      if (revealSettled) return;
      revealSettled = true;
      resolve();
    };
    rejectReadyToReveal = (error) => {
      if (revealSettled) return;
      revealSettled = true;
      reject(error);
    };
  });
  // Some furnishing callers only need the completion tail. Keep a rejected
  // reveal milestone from becoming an unhandled promise in those paths.
  void readyToReveal.catch(() => undefined);

  const complete = retryAgentStanding(
    () =>
      reconcileAgentStanding({
        ...params,
        onReadyToReveal: resolveReadyToReveal,
      }),
    params.groupId
  )
    .then(() => resolveReadyToReveal())
    .catch((error) => {
      rejectReadyToReveal(error);
      throw error;
    })
    .finally(() => agentStandingFlights.delete(params.groupId));
  const flight = { readyToReveal, complete };
  agentStandingFlights.set(params.groupId, flight);
  return flight;
}

async function retryAgentStanding(
  operation: () => Promise<void>,
  groupId: string,
  {
    startingDelay = 1_000,
    maxAttempts = 3,
  }: { startingDelay?: number; maxAttempts?: number } = {}
) {
  return logic.withRetry(operation, {
    numOfAttempts: maxAttempts,
    startingDelay,
    maxDelay: 30_000,
    timeMultiple: 2,
    retry: (error, attempt) => {
      logger.trackError('Agent Group Standing Repair Failed; Retrying', {
        error,
        groupId,
        attempt,
      });
      return true;
    },
  });
}

async function addCordonThenJoin(
  hostedShipId: string,
  groupId: string,
  moon: string,
  deps: {
    add?: typeof api.addTlawnToCordon;
    join?: typeof api.joinTlawnGroup;
  } = {}
) {
  // A previous attempt may have added the moon before its join failed.
  // Hosting reports that duplicate add as an error, but the required join is
  // still safe and must continue.
  try {
    await (deps.add ?? api.addTlawnToCordon)(hostedShipId, groupId, moon);
  } catch (error) {
    logger.trackError('Agent already cordoned or cordon add failed', {
      error,
      groupId,
    });
  }
  await (deps.join ?? api.joinTlawnGroup)(hostedShipId, groupId, moon);
}

function agentHasJoined(group: db.Group, agentShipId: string) {
  return Boolean(
    group.members?.some(
      (member) =>
        member.contactId === agentShipId && member.status !== 'invited'
    )
  );
}

function agentHasAdmin(group: db.Group, agentShipId: string) {
  const member = group.members?.find(
    (candidate) =>
      candidate.contactId === agentShipId && candidate.status !== 'invited'
  );
  return Boolean(
    member?.roles?.some((role: unknown) => {
      if (role === 'admin') return true;
      if (!role || typeof role !== 'object') return false;
      const value = role as { id?: unknown; roleId?: unknown };
      return value.id === 'admin' || value.roleId === 'admin';
    })
  );
}

export const agentGroupOnboardingTesting = {
  resolveAgent,
  buildIntroRequest,
  addCordonThenJoin,
  ensureIntroRequest,
  furnishingLockMarker,
  isProvisionedAgentGroupTitle,
  agentGroupFurnishingFlightKey,
  agentHasAdmin,
  retryAgentGroupFurnishCore,
  agentHasJoined,
  ensureSingleNotesChannel: ensureAgentGroupNotebook,
  historyHasAgentIntroRequest,
  isAgentGroupTitleRenameEligible,
  chooseCreatedNotebookResolution,
  retryAgentStanding,
  reconcileAgentStanding,
  startAgentGroupFurnishingFlight,
  waitForPendingGroupWithChat,
};
