import * as api from '@tloncorp/api';
import {
  GroupTemplateId,
  TemplateChannel,
  groupTemplatesById,
} from '@tloncorp/api/types/groupTemplates';
import { createSectionId, getChannelKindFromType } from '@tloncorp/api/urbit';
import isEqual from 'lodash/isEqual';

import * as db from '../db';
import { QueryCtx, batchEffects } from '../db/query';
import { GroupPrivacy } from '../db/schema';
import { createDevLogger } from '../debug';
import { AnalyticsEvent } from '../domain';
import * as logic from '../logic';
import { getRandomId } from '../logic';
import { createChannel } from './channelActions';
import { getClientGeneration } from './session';

const logger = createDevLogger('groupActions', false);

interface CreateGroupParams {
  groupId?: string;
  defaultChannelId?: string;
  title?: string;
  image?: string;
  memberIds?: string[];
}

export async function createDefaultGroup(
  params: CreateGroupParams
): Promise<db.Group> {
  const currentUserId = api.getCurrentUserId();
  const groupSlug = getRandomId();
  const groupId = params.groupId ?? `${currentUserId}/${groupSlug}`;

  // build the group
  const newGroup: db.Group = {
    id: groupId,
    title: params.title ?? '',

    currentUserIsMember: true,
    currentUserIsHost: true,
    hostUserId: currentUserId,
    privacy: 'secret',
  };

  // build the default channel channel
  const channelId =
    params.defaultChannelId ?? `chat/${currentUserId}/${getRandomId()}`;
  const defaultChannel: db.Channel = {
    id: channelId,
    groupId,
    type: 'chat',
    title: 'General',
    currentUserIsMember: true,
    lastPostSequenceNum: 0,
  };
  newGroup.channels = [defaultChannel];

  return createGroup({ group: newGroup, memberIds: params.memberIds ?? [] });
}

interface CreateGroupFromTemplateParams {
  templateId: GroupTemplateId;
  memberIds?: string[];
  title?: string;
}

export async function createGroupFromTemplate(
  params: CreateGroupFromTemplateParams
): Promise<db.Group> {
  const template = groupTemplatesById[params.templateId];
  const currentUserId = api.getCurrentUserId();
  const groupSlug = getRandomId();
  const groupId = `${currentUserId}/${groupSlug}`;

  const newGroup: db.Group = {
    id: groupId,
    title: params.title ?? template.title,
    currentUserIsMember: true,
    isPersonalGroup: false,
    hostUserId: currentUserId,
    currentUserIsHost: true,
    privacy: 'secret',
  };

  // %channels kinds (chat/gallery) ride the group-creation poke as nests. A
  // %notes notebook can't — it's created against the %notes API and then bound
  // to the group — so it has to follow once the group exists.
  const pokeChannelTemplates = template.channels.filter(
    (channelTemplate) => channelTemplate.type !== 'notes'
  );
  const notesChannelTemplates = template.channels.filter(
    (channelTemplate) => channelTemplate.type === 'notes'
  );

  newGroup.channels = pokeChannelTemplates.map((channelTemplate) => {
    const channelSlug = getRandomId();
    const channelKind = getChannelKindFromType(channelTemplate.type);
    const channelId = `${channelKind}/${currentUserId}/${channelSlug}`;
    return {
      id: channelId,
      groupId,
      type: channelTemplate.type,
      title: channelTemplate.title,
      description: channelTemplate.description,
      lastPostSequenceNum: 0,
      currentUserIsMember: true,
    };
  });

  const group = await createGroup({
    group: newGroup,
    memberIds: params.memberIds ?? [],
    templateId: params.templateId,
  });

  const notesChannels = await addTemplateNotesChannels(
    group.id,
    notesChannelTemplates
  );

  return notesChannels.length
    ? { ...group, channels: [...(group.channels ?? []), ...notesChannels] }
    : group;
}

/**
 * Add a template's %notes notebooks to a group that already exists.
 *
 * A notebook that fails to appear leaves the group usable, so this reports the
 * failure and returns what it managed to create rather than rejecting and
 * stranding the caller with a created group it thinks failed. The template's
 * channel `description` is dropped: `createChannel` doesn't carry one onto the
 * %notes path.
 */
async function addTemplateNotesChannels(
  groupId: string,
  channelTemplates: readonly TemplateChannel[]
): Promise<db.Channel[]> {
  const created: db.Channel[] = [];
  for (const channelTemplate of channelTemplates) {
    try {
      created.push(
        await createChannel({
          groupId,
          title: channelTemplate.title,
          channelType: 'notes',
        })
      );
    } catch (e) {
      logger.trackError('Failed to create template notes channel', {
        error: e,
        groupId,
        channelTitle: channelTemplate.title,
      });
    }
  }
  return created;
}

export async function createGroup(params: {
  group: db.Group;
  memberIds?: string[];
  templateId?: GroupTemplateId;
}): Promise<db.Group> {
  const placeHolderTitle = await getPlaceholderTitle(params);

  // optimistic update
  await db.insertGroups({
    groups: [params.group],
  });

  try {
    const resultGroup = await api.createGroup({
      group: params.group,
      placeHolderTitle,
      memberIds: params.memberIds,
    });

    // insert the real one
    await db.insertGroups({ groups: [resultGroup] });

    logger.trackEvent(AnalyticsEvent.ActionCreateGroup, {
      ...logic.getModelAnalytics({ group: params.group }),
      initialMemberCount: params.memberIds?.length ?? 0,
      templateId: params.templateId,
    });

    return resultGroup;
  } catch (e) {
    // rollback optimistic update
    await db.deleteGroup(params.group.id);

    logger.error(`${params.group.id}: failed to create group`, e);
    logger.trackEvent(AnalyticsEvent.ErrorCreateGroup, {
      error: e,
    });
    throw new Error('Something went wrong');
  }
}

async function getPlaceholderTitle({ memberIds, title }: CreateGroupParams) {
  // No need to set a placeholder title if the user has already set a title
  if (title) {
    return;
  }
  const currentUserId = api.getCurrentUserId();
  const contactIds = [...(memberIds ?? []), currentUserId];
  const memberContacts = await Promise.all(
    contactIds.map(
      async (id): Promise<db.Contact> => (await db.getContact({ id })) ?? { id }
    )
  );
  // Use peerNickname (what people call themselves) instead of nickname (which
  // includes customNickname/pet names) to avoid leaking pet names to other
  // group members via the global group title stored on backend
  return memberContacts.map((c) => c?.peerNickname ?? c?.id).join(', ');
}

export async function acceptGroupInvitation(group: db.Group) {
  logger.log('accepting group invitation', group.id);
  logger.trackEvent(
    AnalyticsEvent.ActionAcceptGroupInvite,
    logic.getModelAnalytics({ group })
  );
  await db.updateGroup({ id: group.id, joinStatus: 'joining' });

  try {
    await api.joinGroup(group.id);
  } catch (e) {
    logger.error('Failed to accept group invitation', e);
    await db.updateGroup({ id: group.id, joinStatus: 'errored' });
  }
}

export async function rejectGroupInvitation(group: db.Group) {
  logger.log('rejecting group invitation', group.id);
  logger.trackEvent(
    AnalyticsEvent.ActionRejectGroupInvite,
    logic.getModelAnalytics({ group })
  );
  // optimistic update
  await db.deleteGroup(group.id);

  try {
    await api.rejectGroupInvitation(group.id);
  } catch (e) {
    logger.error('Failed to reject group invitation', e);
    // rollback optimistic update
    await db.insertGroups({ groups: [group] });
  }
}

export async function requestGroupInvitation(group: db.Group) {
  logger.log('requesting group invitation', group.id);
  logger.trackEvent(
    AnalyticsEvent.ActionRequestGroupInvite,
    logic.getModelAnalytics({ group })
  );
  // optimistic update
  await db.updateGroup({ id: group.id, haveRequestedInvite: true });
  try {
    await api.requestGroupInvitation(group.id);
  } catch (e) {
    logger.error('Failed to request group invitation', e);
    await db.updateGroup({ id: group.id, haveRequestedInvite: false });
  }
}

export async function rescindGroupInvitationRequest(group: db.Group) {
  logger.log('rejecting group invitation', group.id);
  // optimistic update
  await db.updateGroup({ id: group.id, haveRequestedInvite: false });

  try {
    await api.rescindGroupInvitationRequest(group.id);
  } catch (e) {
    logger.error('Failed to rescind group invitation request', e);
    // rollback optimistic update
    await db.updateGroup({ id: group.id, haveRequestedInvite: true });
  }
}

// Token deletion can arrive after the tracked poke times out. Keep the
// recipient only for this session and only until the next invitation.
const pendingRevokes = new Map<
  string,
  { groupId: string; contactId: string; token?: string; timedOut: boolean }
>();
api.onClientSessionChange(() => pendingRevokes.clear());

function revokeKey(groupId: string, contactId: string) {
  return `${groupId}/${contactId}`;
}

async function clearInvitation(
  groupId: string,
  contactId: string,
  ctx: QueryCtx
) {
  const contactIds = [contactId];
  await db.deleteGroupInvites({ groupId, contactIds }, ctx);
  // A join can win the race with revocation.
  await db.removeChatMembers(
    { chatId: groupId, contactIds, onlyInvited: true },
    ctx
  );
}

export async function handleGroupTokenDeletion(
  groupId: string,
  token: string,
  ctx: QueryCtx
) {
  for (const [key, pending] of pendingRevokes) {
    if (pending.groupId === groupId && pending.token === token) {
      pendingRevokes.delete(key);
      await clearInvitation(groupId, pending.contactId, ctx);
      return;
    }
  }
}

export async function inviteGroupMembers({
  groupId,
  contactIds,
}: {
  groupId: string;
  contactIds: string[];
}) {
  logger.log('inviting group members', groupId, contactIds);
  for (const contactId of contactIds) {
    pendingRevokes.delete(revokeKey(groupId, contactId));
  }

  const existingGroup = await db.getGroup({ id: groupId });

  if (!existingGroup) {
    logger.error('Group not found', groupId);
    return;
  }

  // optimistic update
  await db.addChatMembers({
    chatId: groupId,
    type: 'group',
    contactIds,
    joinStatus: 'invited',
  });

  logger.trackEvent(AnalyticsEvent.OnNetworkInvite, {
    ...logic.getModelAnalytics({ group: existingGroup }),
    numInvitesSent: contactIds.length,
  });

  try {
    await api.inviteGroupMembers({ groupId, contactIds });
  } catch (e) {
    logger.trackError('Failed to invite group members', e);
    // rollback optimistic update
    await db.removeChatMembers({
      chatId: groupId,
      contactIds,
    });
  }
}

export async function revokeGroupMemberInvite(
  groupId: string,
  contactId: string
) {
  const key = revokeKey(groupId, contactId);
  const previous = pendingRevokes.get(key);
  if (previous && !previous.timedOut) return;
  const attempt = {
    groupId,
    contactId,
    token: previous?.token,
    timedOut: false,
  };
  pendingRevokes.set(key, attempt);
  const generation = getClientGeneration();
  const current = () =>
    pendingRevokes.get(key) === attempt && generation === getClientGeneration();
  try {
    if (api.parseGroupId(groupId).host === api.getCurrentUserId()) {
      await api.revokeGroupMemberInvites({ groupId, contactIds: [contactId] });
    } else {
      const token = await api.getPersonalInviteToken(groupId, contactId);
      if (!current()) return;
      if (token === null) return 'unsupported' as const;
      if (token) {
        attempt.token = token;
        await api.revokePersonalGroupInvite(groupId, token);
      } else if (!attempt.token) {
        // Another device may have revoked it. A roster-sourced invitation
        // has joinedAt = 0. A local send still waiting for a token has null.
        const cached = await db.getChatMember({ chatId: groupId, contactId });
        if (cached?.status !== 'invited' || cached.joinedAt !== 0) {
          throw new Error('Invitation not found.');
        }
      }
    }
    if (!current()) return;
    await batchEffects('revokeGroupMemberInvites', async (ctx) => {
      if (current()) await clearInvitation(groupId, contactId, ctx);
    });
  } catch (e) {
    logger.trackError('Failed to revoke group member invite', e);
    attempt.timedOut = !!attempt.token && e instanceof api.TimeoutError;
    return 'failed' as const;
  } finally {
    if (!attempt.timedOut && pendingRevokes.get(key) === attempt) {
      pendingRevokes.delete(key);
    }
  }
}

export async function cancelGroupJoin(group: db.Group) {
  logger.log('canceling group join', group.id);
  logger.trackEvent(
    AnalyticsEvent.ActionCancelGroupJoin,
    logic.getModelAnalytics({ group })
  );
  // optimistic update
  await db.updateGroup({
    id: group.id,
    joinStatus: null,
  });

  try {
    await api.cancelGroupJoin(group.id);
  } catch (e) {
    logger.error('Failed to cancel group join', e);
    // rollback optimistic update
    await db.updateGroup({
      id: group.id,
      joinStatus: 'joining',
    });
  }
}

export async function joinGroup(group: db.Group) {
  logger.log('joining group', group.id);
  logger.trackEvent(
    AnalyticsEvent.ActionJoinGroup,
    logic.getModelAnalytics({ group })
  );
  // optimistic update
  await db.updateGroup({ id: group.id, joinStatus: 'joining' });

  try {
    await api.joinGroup(group.id);
  } catch (e) {
    logger.error('Failed to join group', e);
    // rollback optimistic update
    await db.updateGroup({ id: group.id, joinStatus: null });
  }
}

export async function markGroupNew(group: db.Group) {
  logger.log('marking new group', group.id);
  await db.updateGroup({ id: group.id, isNew: true });
}

export async function markGroupVisited(groupId: string) {
  await db.updateGroup({ id: groupId, isNew: false });
}

export async function updateGroupPrivacy(
  group: db.Group,
  newPrivacy: GroupPrivacy
) {
  logger.log('updating group privacy', group.id, newPrivacy);
  logger.trackEvent(AnalyticsEvent.ActionUpdatedGroupPrivacy, {
    ...logic.getModelAnalytics({ group }),
    newPrivacy,
  });

  const oldPrivacy = group.privacy ?? 'public';

  if (oldPrivacy === newPrivacy) {
    return;
  }

  // optimistic update
  await db.updateGroup({
    id: group.id,
    privacy: newPrivacy,
  });

  try {
    await api.updateGroupPrivacy({
      groupId: group.id,
      oldPrivacy,
      newPrivacy,
    });
  } catch (e) {
    // rollback optimistic update
    await db.updateGroup({
      id: group.id,
      privacy: oldPrivacy,
    });
  }
}

export async function updateGroupMeta(
  group: db.Group,
  config?: { shouldThrow?: boolean }
) {
  logger.log('updating group', group.id);
  logger.trackEvent(AnalyticsEvent.ActionCustomizedGroup, {
    ...logic.getModelAnalytics({ group }),
    hasTitle: !!group.title,
    hasDescription: !!group.description,
    hasCoverImage: !!group.coverImage,
    hasIconImage: !!group.iconImage,
  });

  const [existingGroup] = await db.getGroupPreviews([group.id]);

  // optimistic update
  await db.updateGroup(group);

  try {
    await api.updateGroupMeta({
      groupId: group.id,
      meta: {
        title: group.title ?? '',
        description: group.description ?? '',
        cover: group.coverImage ?? group.coverImageColor ?? '',
        image: group.iconImage ?? group.iconImageColor ?? '',
      },
    });
  } catch (e) {
    logger.error('Failed to update group', e);
    // rollback optimistic update
    if (existingGroup) {
      await db.updateGroup(existingGroup);
    }
    if (config?.shouldThrow) {
      throw e;
    }
  }
}

export async function updateGroupBlob(
  group: db.Group,
  blob: string | null,
  config?: { shouldThrow?: boolean }
) {
  const [existingGroup] = await db.getGroupPreviews([group.id]);
  return writeGroupBlob(group.id, existingGroup, blob, config);
}

async function writeGroupBlob(
  groupId: string,
  existingGroup: db.Group | undefined,
  blob: string | null,
  config?: { shouldThrow?: boolean }
) {
  logger.log('updating group blob', groupId);

  // The host emits no %blob update when the value is unchanged, so the tracked
  // poke would wait out its timeout and then roll back a write that was
  // already correct.
  if (existingGroup && (existingGroup.blob ?? null) === blob) {
    return;
  }

  // optimistic update
  await db.updateGroup({ id: groupId, blob });

  try {
    await api.updateGroupBlob({ groupId, blob });
  } catch (e) {
    logger.error('Failed to update group blob', e);
    // rollback optimistic update
    if (existingGroup) {
      await db.updateGroup({ id: groupId, blob: existingGroup.blob ?? null });
    }
    if (config?.shouldThrow) {
      throw e;
    }
  }
}

const workspaceConfigWrites = new Map<string, Promise<unknown>>();

/**
 * Edit a group's workspace config. The merge happens here on the client:
 * `update` sees the ship's blob and changes only the fields it owns;
 * everything else, unknown keys included, is written back as it was. Two
 * admins editing at once is last-writer-wins.
 *
 * The local row is not a safe base. A group fetched before an earlier write
 * can land after it and put the old blob back until the ship's update
 * arrives, and merging onto that would erase what was written. Writes to one
 * group also wait for each other, so each merges onto the one before.
 *
 * Throws WorkspaceConfigWriteError rather than overwrite a blob this client
 * can't interpret.
 */
export async function updateWorkspaceConfig(
  groupId: string,
  update: (config: api.WorkspaceConfig) => api.WorkspaceConfig,
  config?: { shouldThrow?: boolean }
) {
  const previous = workspaceConfigWrites.get(groupId);
  const write = (async () => {
    await previous?.catch(() => {});
    const [group] = await db.getGroupPreviews([groupId]);
    if (!group) {
      throw new Error(`group ${groupId} not found`);
    }
    const { blob: shipBlob } = await api.getGroup(groupId);
    // A desk without blobs omits the field; keep what is stored.
    const base = shipBlob === undefined ? group.blob : shipBlob;
    if ((group.blob ?? null) !== (base ?? null)) {
      await db.updateGroup({ id: groupId, blob: base ?? null });
    }
    const blob = api.updateWorkspaceConfigBlob(base, update);
    await writeGroupBlob(groupId, { ...group, blob: base }, blob, config);
  })();
  workspaceConfigWrites.set(groupId, write);
  try {
    await write;
  } finally {
    if (workspaceConfigWrites.get(groupId) === write) {
      workspaceConfigWrites.delete(groupId);
    }
  }
}

export async function deleteGroup(group: db.Group) {
  logger.log('deleting group', group.id);
  logger.trackEvent(
    AnalyticsEvent.ActionDeleteGroup,
    logic.getModelAnalytics({ group })
  );

  const generation = getClientGeneration();
  const pins = await db.deleteGroupWithPins(group.id);
  if (getClientGeneration() !== generation) return;

  try {
    await api.deleteGroup(group.id);
  } catch (e) {
    logger.trackError('Failed to delete group', e);
    if (getClientGeneration() !== generation) return;
    await db.insertGroups({ groups: [group] });
    for (const pin of pins) {
      if (getClientGeneration() !== generation) return;
      await db.insertPinnedItem(pin);
    }
    return;
  }

  // %groups-ui stores pins separately and returns them at the next init.
  if (getClientGeneration() !== generation) return;
  await Promise.all(
    pins.map(async ({ itemId }) => {
      try {
        await api.unpinItem(itemId);
      } catch (error) {
        logger.trackError('Failed to unpin deleted workspace item', error);
      }
    })
  );
}

export async function addNavSection(
  group: db.Group,
  navSectionMeta: db.ClientMeta
) {
  const newSectionId = createSectionId();
  const groupNavSectionId = `${group.id}-${newSectionId}`;

  logger.log('adding nav section', group.id, groupNavSectionId);

  const newNavSection: db.GroupNavSection = {
    id: groupNavSectionId,
    sectionId: newSectionId,
    title: navSectionMeta.title,
  };

  const existingGroup = await db.getGroup({ id: group.id });

  // optimistic update
  await db.updateGroup({
    ...group,
    navSections: [...(group.navSections ?? []), newNavSection],
  });

  await db.addNavSectionToGroup({
    id: groupNavSectionId,
    sectionId: newSectionId,
    groupId: group.id,
    meta: navSectionMeta,
  });

  try {
    await api.addNavSection({
      groupId: group.id,
      navSection: newNavSection,
    });
    logger.trackEvent(AnalyticsEvent.ActionAddedNavSection, {
      groupId: group.id,
    });
  } catch (e) {
    logger.trackError('Failed to add nav section', e);
    // rollback optimistic update
    if (existingGroup) {
      await db.updateGroup(existingGroup);
      await db.deleteNavSection(groupNavSectionId);
    }
  }
}

export async function updateChannelSections({
  groupId,
  navSectionId,
  channelId,
  index,
}: {
  groupId: string;
  navSectionId: string;
  channelId: string;
  index: number;
}): Promise<{
  sectionChannels: db.GroupNavSectionChannel[];
  group: db.Group;
} | null> {
  try {
    const group = await db.getGroup({ id: groupId });
    if (!group) {
      logger.error('Group not found');
      return null;
    }

    const navSections = group.navSections ?? [];
    const navSection = navSections.find(
      (section) => section.sectionId === navSectionId
    );

    if (!navSection && navSectionId !== 'default') {
      logger.error('Nav section not found');
      return null;
    }

    // Verify channel exists in this section
    const sectionChannels = navSection?.channels ?? [];
    const channelExists = sectionChannels.find(
      (c) => c.channelId === channelId
    );

    if (!channelExists) {
      logger.error('Channel not found in this section');
      return null;
    }

    // Validate index bounds
    if (index < 0 || index > sectionChannels.length) {
      logger.error('Invalid index');
      return null;
    }

    const newNavSections = navSections.map((section) => {
      if (section.sectionId !== navSectionId) {
        logger.log('section', section.sectionId, 'not updated');
        return section;
      }

      logger.log(
        'section',
        section.sectionId,
        'updated',
        'channels',
        section.channels
      );

      const channels = [
        ...(section.channels?.sort((a, b) => {
          const aIndex = a.channelIndex ?? 0;
          const bIndex = b.channelIndex ?? 0;
          return aIndex - bIndex;
        }) ?? []),
      ];
      const channelIndex = channels.findIndex((c) => c.channelId === channelId);
      const [channel] = channels.splice(channelIndex, 1);
      channels.splice(index, 0, channel);

      const updatedChannels = channels.map((c, idx) => ({
        ...c,
        channelIndex: idx,
      }));

      return {
        ...section,
        channels: updatedChannels,
      };
    });

    if (isEqual(newNavSections, navSections)) {
      logger.log('No change in channel order');
      return null;
    }

    await batchEffects('updateChannelSections', async (ctx) => {
      // optimistic update
      await db.updateGroup(
        {
          id: group.id,
          navSections: newNavSections,
        },
        ctx
      );

      // Update the channel indices in the groupNavSectionChannels table
      const updatedSection = newNavSections.find(
        (section) => section.sectionId === navSectionId
      );

      if (updatedSection && updatedSection.channels) {
        for (const channel of updatedSection.channels) {
          if (!channel.channelId) continue;
          logger.log(
            'updating channel index',
            channel.channelId,
            channel.channelIndex
          );
          await db.updateNavSectionChannel(
            {
              channelId: channel.channelId,
              groupNavSectionId: updatedSection.id,
              channelIndex: channel.channelIndex ?? 0,
            },
            ctx
          );
        }
      }
    });

    logger.trackEvent(AnalyticsEvent.ActionMoveChannel, {
      message: 'success',
    });
    return { sectionChannels, group };
  } catch (e) {
    logger.trackError('Error updating channel sections', e);
    return null;
  }
}

function buildChannelToSectionMap(
  navSections: db.GroupNavSection[]
): Map<string, string> {
  const map = new Map<string, string>();
  for (const section of navSections) {
    for (const channel of section.channels ?? []) {
      if (channel.channelId) {
        map.set(channel.channelId, section.id);
      }
    }
  }
  return map;
}

async function updateSectionsAndChannels(
  navSections: db.GroupNavSection[],
  ctx: QueryCtx
) {
  for (const section of navSections) {
    await db.updateNavSection(
      {
        ...section,
        sectionIndex: section.sectionIndex ?? 0,
      },
      ctx
    );

    for (const channel of section.channels ?? []) {
      if (channel.channelId) {
        await db.updateNavSectionChannel(
          {
            channelId: channel.channelId,
            groupNavSectionId: section.id,
            channelIndex: channel.channelIndex ?? 0,
          },
          ctx
        );
      }
    }
  }
}

export async function updateGroupNavigationBatch({
  group,
}: {
  group: db.Group;
}): Promise<void> {
  const existingGroup = await db.getGroup({ id: group.id });

  if (!existingGroup) {
    logger.error('Group not found', group.id);
    return;
  }

  const newChannelToSection = buildChannelToSectionMap(group.navSections ?? []);
  const oldChannelToSection = buildChannelToSectionMap(
    existingGroup.navSections ?? []
  );

  await batchEffects('updateGroupNavigationBatch', async (ctx) => {
    // Remove channels from old sections before adding to new ones
    for (const [channelId, oldSectionId] of oldChannelToSection) {
      const newSectionId = newChannelToSection.get(channelId);
      if (newSectionId && newSectionId !== oldSectionId) {
        await db.deleteChannelFromNavSection(
          { channelId, groupNavSectionId: oldSectionId },
          ctx
        );
      }
    }

    await db.updateGroup({ id: group.id, navSections: group.navSections }, ctx);

    for (const section of group.navSections ?? []) {
      await db.updateNavSection(
        {
          ...section,
          sectionIndex: section.sectionIndex ?? 0,
        },
        ctx
      );

      for (const channel of section.channels ?? []) {
        if (channel.channelId) {
          const oldSectionId = oldChannelToSection.get(channel.channelId);
          const channelMoved = !oldSectionId || oldSectionId !== section.id;

          if (channelMoved) {
            await db.addChannelToNavSection(
              {
                channelId: channel.channelId,
                groupNavSectionId: section.id,
                index: channel.channelIndex ?? 0,
              },
              ctx
            );
          } else {
            await db.updateNavSectionChannel(
              {
                channelId: channel.channelId,
                groupNavSectionId: section.id,
                channelIndex: channel.channelIndex ?? 0,
              },
              ctx
            );
          }
        }
      }
    }
  });

  try {
    await api.updateGroupNavigation({
      groupId: group.id,
      navSections: group.navSections ?? [],
    });
    logger.trackEvent(AnalyticsEvent.ActionUpdatedGroupNavigation, {
      groupId: group.id,
      sectionCount: group.navSections?.length ?? 0,
    });
  } catch (e) {
    logger.trackError('Failed to update group navigation in batch', e);
    await batchEffects('updateGroupNavigationBatch-rollback', async (ctx) => {
      for (const [channelId, oldSectionId] of oldChannelToSection) {
        const newSectionId = newChannelToSection.get(channelId);
        if (newSectionId && newSectionId !== oldSectionId) {
          const oldSection = existingGroup.navSections?.find(
            (s) => s.id === oldSectionId
          );
          const channelIndex =
            oldSection?.channels?.findIndex((c) => c.channelId === channelId) ??
            0;
          await db.addChannelToNavSection(
            { channelId, groupNavSectionId: oldSectionId, index: channelIndex },
            ctx
          );
        }
      }

      await db.updateGroup(existingGroup, ctx);
      await updateSectionsAndChannels(existingGroup.navSections ?? [], ctx);
    });
  }
}

export async function updateNavSection({
  group,
  navSection,
}: {
  group: db.Group;
  navSection: db.GroupNavSection;
}) {
  logger.log('updating nav section', group.id, navSection.id);

  const existingGroup = await db.getGroup({ id: group.id });
  const existingNavSection = group.navSections?.find(
    (section) => section.id === navSection.id
  );

  if (!existingNavSection) {
    logger.error('Nav section not found', navSection.id);
    return;
  }

  const newNavSections = (group.navSections ?? []).map((section) =>
    section.id === navSection.id ? navSection : section
  );

  logger.log('newNavSections', newNavSections);

  // optimistic update
  await db.updateGroup({
    ...group,
    navSections: newNavSections,
  });

  await db.updateNavSection({
    ...navSection,
  });

  try {
    await api.updateNavSection({
      groupId: group.id,
      navSection,
    });
    logger.trackEvent(AnalyticsEvent.ActionUpdatedNavSection, {
      groupId: group.id,
    });
  } catch (e) {
    logger.trackError('Failed to update nav section', e);
    // rollback optimistic update
    if (existingGroup) {
      await db.updateGroup(existingGroup);
      await db.updateNavSection({
        ...existingNavSection,
      });
    }
  }
}

export async function deleteNavSection(group: db.Group, navSectionId: string) {
  logger.log('deleting nav section', group.id, navSectionId);

  const existingGroup = await db.getGroup({ id: group.id });
  const existingNavSection = group.navSections?.find(
    (section) => section.id === navSectionId
  );

  if (!existingNavSection) {
    logger.error('Nav section not found', navSectionId);
    return;
  }

  // optimistic update
  await db.updateGroup({
    ...group,
    navSections: (group.navSections ?? []).filter(
      (section) => section.id !== navSectionId
    ),
  });

  await db.deleteNavSection(existingNavSection.id);

  try {
    await api.deleteNavSection({
      groupId: group.id,
      sectionId: existingNavSection.sectionId,
    });
    logger.trackEvent(AnalyticsEvent.ActionDeletedNavSection, {
      groupId: group.id,
    });
  } catch (e) {
    logger.trackError('Failed to delete nav section', e);
    // rollback optimistic update
    await db.updateGroup({
      id: group.id,
      ...existingGroup,
    });

    await db.addNavSectionToGroup({
      id: existingNavSection.id,
      sectionId: existingNavSection.sectionId,
      groupId: group.id,
      meta: {
        title: existingNavSection.title,
      },
    });
  }
}

export async function kickUserFromGroup({
  groupId,
  contactId,
}: {
  groupId: string;
  contactId: string;
}) {
  logger.log('kicking user from group', groupId, contactId);

  const existingGroup = await db.getGroup({ id: groupId });

  if (!existingGroup) {
    logger.error('Group not found', groupId);
    return;
  }

  logger.trackEvent(
    AnalyticsEvent.ActionKickUser,
    logic.getModelAnalytics({ group: existingGroup })
  );

  if (!existingGroup.members) {
    logger.error('Group members not found', groupId);
    return;
  }

  const memberToKick = existingGroup.members.find(
    (member) => member.contactId === contactId
  );

  if (!memberToKick) {
    logger.error('User not found in group', groupId, contactId);
    return;
  }

  const memberRoles = memberToKick.roles || [];
  const roleIds = memberRoles.map((role) => role.roleId);

  for (const roleId of roleIds) {
    await db.removeMembersFromRole({
      groupId,
      roleId,
      contactIds: [contactId],
    });
  }

  await db.removeChatMembers({
    chatId: groupId,
    contactIds: [contactId],
  });

  try {
    if (roleIds.length > 0) {
      await api.removeAllRolesFromMembers({
        groupId,
        contactIds: [contactId],
        roleIds,
      });
    }

    await api.kickUsersFromGroup({
      groupId,
      contactIds: [contactId],
    });
  } catch (e) {
    logger.error('Failed to kick user from group', e);
    for (const roleId of roleIds) {
      await db.addMembersToRole({
        groupId,
        roleId,
        contactIds: [contactId],
      });
    }
    await db.addChatMembers({
      chatId: groupId,
      type: 'group',
      contactIds: [contactId],
      joinStatus: 'joined',
    });
  }
}

export async function banUserFromGroup({
  groupId,
  contactId,
}: {
  groupId: string;
  contactId: string;
}) {
  logger.log('banning user from group', groupId, contactId);

  const existingGroup = await db.getGroup({ id: groupId });

  if (!existingGroup) {
    logger.error('Group not found', groupId);
    return;
  }

  logger.trackEvent(
    AnalyticsEvent.ActionBanUser,
    logic.getModelAnalytics({ group: existingGroup })
  );

  if (!existingGroup.members) {
    logger.error('Group members not found', groupId);
    return;
  }

  if (!existingGroup.members.find((member) => member.contactId === contactId)) {
    logger.error('User not found in group', groupId, contactId);
    return;
  }

  // Prevent banning the group owner
  if (contactId === existingGroup.hostUserId) {
    logger.error('Cannot ban group owner', groupId, contactId);
    return;
  }

  // Prevent banning admin users
  const targetMember = existingGroup.members.find(
    (member) => member.contactId === contactId
  );
  if (targetMember?.roles?.some((role) => role.roleId === 'admin')) {
    logger.error('Cannot ban admin users', groupId, contactId);
    return;
  }

  // optimistic update
  await db.addGroupMemberBans({
    groupId,
    contactIds: [contactId],
  });

  await db.removeChatMembers({
    chatId: groupId,
    contactIds: [contactId],
  });

  try {
    await api.kickUsersFromGroup({
      groupId,
      contactIds: [contactId],
    });

    await api.banUsersFromGroup({ groupId: groupId, contactIds: [contactId] });
  } catch (e) {
    logger.error('Failed to ban user from group', e);
    // rollback optimistic update
    await db.addChatMembers({
      chatId: groupId,
      type: 'group',
      contactIds: [contactId],
      joinStatus: 'joined',
    });

    await db.deleteGroupMemberBans({
      groupId,
      contactIds: [contactId],
    });
  }
}

export async function unbanUserFromGroup({
  groupId,
  contactId,
}: {
  groupId: string;
  contactId: string;
}) {
  logger.log('unbanning user from group', groupId, contactId);

  const existingGroup = await db.getGroup({ id: groupId });

  if (!existingGroup) {
    logger.error('Group not found', groupId);
    return;
  }

  logger.trackEvent(
    AnalyticsEvent.ActionUnbanUser,
    logic.getModelAnalytics({ group: existingGroup })
  );

  if (!existingGroup.members) {
    logger.error('Group members not found', groupId);
    return;
  }

  if (existingGroup.members.find((member) => member.contactId === contactId)) {
    logger.error('User is still in group', groupId, contactId);
    return;
  }

  // Verify user is actually in the banned list
  if (
    !existingGroup.bannedMembers?.find((ban) => ban.contactId === contactId)
  ) {
    logger.error('User is not in banned list', groupId, contactId);
    return;
  }

  // optimistic update
  await db.deleteGroupMemberBans({
    groupId,
    contactIds: [contactId],
  });

  try {
    await api.unbanUsersFromGroup({ groupId, contactIds: [contactId] });
  } catch (e) {
    logger.error('Failed to unban user from group', e);
    // rollback optimistic update
    await db.addGroupMemberBans({
      groupId,
      contactIds: [contactId],
    });
  }
}

export async function acceptUserJoin({
  groupId,
  contactId,
}: {
  groupId: string;
  contactId: string;
}) {
  logger.log('accepting user request to join group', groupId, contactId);

  const existingGroup = await db.getGroup({ id: groupId });

  if (!existingGroup) {
    logger.error('Group not found', groupId);
    return;
  }

  logger.trackEvent(
    AnalyticsEvent.ActionAcceptJoinRequest,
    logic.getModelAnalytics({ group: existingGroup })
  );

  if (!existingGroup.members) {
    logger.error('Group members not found', groupId);
    return;
  }

  if (
    existingGroup.members.find(
      (member) => member.contactId === contactId && member.status === 'joined'
    )
  ) {
    logger.error('User already in group', groupId, contactId);
    return;
  }

  if (!existingGroup.joinRequests) {
    logger.error('Group join requests not found', groupId);
    return;
  }

  const existingJoinRequest = existingGroup.joinRequests.find(
    (member) => member.contactId === contactId
  );
  if (!existingJoinRequest) {
    logger.error('User not found in join requests', groupId, contactId);
    return;
  }

  if (existingGroup.privacy !== 'private') {
    logger.error('Group is not private', groupId);
    return;
  }
  // optimistic update
  await db.addChatMembers({
    chatId: groupId,
    type: 'group',
    contactIds: [contactId],
    joinStatus: 'joined',
  });

  await db.deleteGroupJoinRequests({
    groupId,
    contactIds: [contactId],
  });

  try {
    await api.acceptGroupJoin({ groupId: groupId, contactIds: [contactId] });
  } catch (e) {
    logger.error('Failed to accept user join request', e);
    // rollback optimistic update
    await db.removeChatMembers({
      chatId: groupId,
      contactIds: [contactId],
    });

    await db.insertGroupJoinRequests([existingJoinRequest]);
  }
}

export async function rejectUserJoin({
  groupId,
  contactId,
}: {
  groupId: string;
  contactId: string;
}) {
  logger.log('reject user request to join group', groupId, contactId);

  const existingGroup = await db.getGroup({ id: groupId });

  if (!existingGroup) {
    logger.error('Group not found', groupId);
    return;
  }

  logger.trackEvent(
    AnalyticsEvent.ActionRejectJoinRequest,
    logic.getModelAnalytics({ group: existingGroup })
  );

  if (!existingGroup.joinRequests) {
    logger.error('Group join requests not found', groupId);
    return;
  }

  const existingRequest = existingGroup.joinRequests.find(
    (member) => member.contactId === contactId
  );
  if (!existingRequest) {
    logger.error('User not found in join requests', groupId, contactId);
    return;
  }

  if (existingGroup.privacy !== 'private') {
    logger.error('Group is not private', groupId);
    return;
  }
  // optimistic update
  await db.deleteGroupJoinRequests({
    groupId,
    contactIds: [contactId],
  });

  try {
    await api.rejectGroupJoin({ groupId: groupId, contactIds: [contactId] });
  } catch (e) {
    logger.error('Failed to accept user join request', e);
    // rollback optimistic update
    await db.insertGroupJoinRequests([existingRequest]);
  }
}

export async function leaveGroup(groupId: string) {
  logger.log('leaving group', groupId);

  const existingGroup = await db.getGroup({ id: groupId });

  if (!existingGroup) {
    logger.error('Group not found', groupId);
    return;
  }

  logger.trackEvent(
    AnalyticsEvent.ActionLeaveGroup,
    logic.getModelAnalytics({ group: existingGroup })
  );

  // optimistic update
  await db.deleteGroup(groupId);

  try {
    await api.leaveGroup(groupId);
  } catch (e) {
    logger.error('Failed to leave group', e);
    // rollback optimistic update
    await db.insertGroups({ groups: [existingGroup] });
  }
}

export async function markGroupRead(groupId: string, deep: boolean = false) {
  const group = await db.getGroupWithUnread(groupId);
  if (!group) {
    logger.error('Group not found', groupId);
    return false;
  }
  // optimistic update
  const existingUnread = group.unread;
  if (existingUnread) {
    await db.clearGroupUnread(group.id);
  }

  try {
    await api.readGroup(group, deep);
    return true;
  } catch (e) {
    logger.error('Failed to read group', e);
    // rollback optimistic update
    if (existingUnread) {
      await db.insertGroupUnreads([existingUnread]);
    }
    return false;
  }
}

export async function addGroupRole({
  groupId,
  roleId,
  meta,
}: {
  groupId: string;
  roleId: string;
  meta: db.ClientMeta;
}) {
  logger.log('adding group role', groupId, roleId);
  logger.trackEvent(
    AnalyticsEvent.ActionAddedRole,
    logic.getModelAnalytics({ group: { id: groupId } })
  );

  // optimistic update
  await db.addGroupRole({ groupId, roleId, meta });

  try {
    await api.addGroupRole({ groupId, roleId, meta });
  } catch (e) {
    logger.error('Failed to add group role', e);
    // rollback optimistic update
    await db.deleteGroupRole({ groupId, roleId: roleId });
  }
}

export async function updateGroupRole({
  groupId,
  roleId,
  meta,
}: {
  groupId: string;
  roleId: string;
  meta: db.ClientMeta;
}) {
  logger.log('updating group role', groupId, roleId);
  logger.trackEvent(
    AnalyticsEvent.ActionUpdatedRole,
    logic.getModelAnalytics({ group: { id: groupId } })
  );

  const existingRole = await db.getGroupRole({ groupId, roleId });

  if (!existingRole) {
    logger.error('Role not found', groupId, roleId);
    return;
  }

  // optimistic update
  await db.updateGroupRole({ groupId, roleId, meta });

  try {
    await api.updateGroupRole({ groupId, roleId, meta });
  } catch (e) {
    logger.error('Failed to update group role', e);
    // rollback optimistic update
    await db.updateGroupRole({
      groupId,
      roleId,
      meta: {
        title: existingRole.title,
        description: existingRole.description,
      },
    });
  }
}

export async function deleteGroupRole({
  groupId,
  roleId,
}: {
  groupId: string;
  roleId: string;
}) {
  logger.log('deleting group role', groupId, roleId);
  logger.trackEvent(
    AnalyticsEvent.ActionRemovedRole,
    logic.getModelAnalytics({ group: { id: groupId } })
  );

  const existingRole = await db.getGroupRole({ groupId, roleId });

  if (!existingRole) {
    logger.error('Role not found', groupId, roleId);
    return;
  }

  // optimistic update
  await db.deleteGroupRole({ groupId, roleId });

  try {
    await api.deleteGroupRole({ groupId, roleId });
  } catch (e) {
    logger.error('Failed to delete group role', e);
    // rollback optimistic update
    await db.addGroupRole({ groupId, roleId, meta: existingRole });
  }
}

export async function addMembersToRole({
  groupId,
  roleId,
  contactIds,
}: {
  groupId: string;
  roleId: string;
  contactIds: string[];
}) {
  logger.log('adding members to role', groupId, roleId, contactIds);
  logger.trackEvent(AnalyticsEvent.ActionAddMemberRole, {
    ...logic.getModelAnalytics({ group: { id: groupId } }),
    numMembersModified: contactIds.length,
  });

  const existingRole = await db.getGroupRole({ groupId, roleId });

  if (!existingRole) {
    logger.error('Role not found', groupId, roleId);
    return;
  }

  // optimistic update
  await db.addMembersToRole({ groupId, roleId, contactIds });

  try {
    await api.addMembersToRole({ groupId, roleId, ships: contactIds });
  } catch (e) {
    logger.error('Failed to add members to role', e);
    // rollback optimistic update
    await db.removeMembersFromRole({ groupId, roleId, contactIds });
  }
}

export async function removeMembersFromRole({
  groupId,
  roleId,
  contactIds,
}: {
  groupId: string;
  roleId: string;
  contactIds: string[];
}) {
  logger.log('removing members from role', groupId, roleId, contactIds);
  logger.trackEvent(AnalyticsEvent.ActionRemoveMemberRole, {
    ...logic.getModelAnalytics({ group: { id: groupId } }),
    numMembersModified: contactIds.length,
  });

  const existingRole = await db.getGroupRole({ groupId, roleId });

  if (!existingRole) {
    logger.error('Role not found', groupId, roleId);
    return;
  }

  // optimistic update
  await db.removeMembersFromRole({ groupId, roleId, contactIds });

  try {
    await api.removeMembersFromRole({ groupId, roleId, ships: contactIds });
  } catch (e) {
    logger.error('Failed to remove members from role', e);
    // rollback optimistic update
    await db.addMembersToRole({ groupId, roleId, contactIds });
  }
}
