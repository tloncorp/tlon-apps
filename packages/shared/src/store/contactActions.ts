import * as api from '@tloncorp/api';

import * as db from '../db';
import { createDevLogger } from '../debug';
import { AnalyticsEvent } from '../domain';
import * as logic from '../logic';
import * as GroupActions from './groupActions';
import { syncContacts } from './sync/syncContacts';
import { syncGroup } from './sync/syncGroup';

const logger = createDevLogger('ContactActions', false);

export async function addContact(contactId: string) {
  logger.trackEvent(AnalyticsEvent.ActionContactAdded, { count: 1 });
  // Optimistic update
  await db.upsertContact({
    id: contactId,
    isContact: true,
    isContactSuggestion: false,
  });

  try {
    await api.addContact(contactId);
  } catch (e) {
    console.error('Error adding contact', e);
    // Rollback the update
    await db.updateContact({ id: contactId, isContact: false });
  }
}

export type AddContactsResult = {
  addedContactIds: string[];
  failedContactIds: string[];
};

export async function addContacts(
  contactIds: string[]
): Promise<AddContactsResult> {
  const contacts = [...new Set(contactIds)];
  logger.trackEvent(AnalyticsEvent.ActionContactAdded, {
    count: contacts.length,
  });
  const previousContacts = await db.getContactsBatch({ contactIds: contacts });
  const previousById = new Map(previousContacts.map((c) => [c.id, c]));
  const rollback = (contactIds: string[]) =>
    Promise.all(
      contactIds.map((id) =>
        db.updateContact({
          id,
          isContact: previousById.get(id)?.isContact ?? false,
          isContactSuggestion:
            previousById.get(id)?.isContactSuggestion ?? false,
        })
      )
    );

  // Use upsert (matching the singular addContact) so a contact row is
  // created locally if one doesn't exist yet. Otherwise downstream
  // writes that target an existing row by id (e.g. markContactsAsMatched
  // for the lanyard match flow) silently no-op until %contacts pushes
  // a subscription event back, by which point the matchedAt window
  // has already passed.
  const optimisticUpdates = contacts.map((contactId) =>
    db.upsertContact({
      id: contactId,
      isContact: true,
      isContactSuggestion: false,
    })
  );
  await Promise.all(optimisticUpdates);
  logger.log('Optimistic updates complete', {
    optimisticUpdates,
    contacts,
  });

  let existingContacts: db.Contact[];
  try {
    // Backend will balk if we try to add the same contact twice, so filter out
    // any that are already contacts
    existingContacts = await api.getContacts();
  } catch (e) {
    logger.trackError('Error adding contacts', e);
    await rollback(contacts);
    return { addedContactIds: [], failedContactIds: contacts };
  }

  const existingIds = new Set(
    existingContacts.filter((c) => c.isContact).map((c) => c.id)
  );
  const newContacts = contacts.filter((id) => !existingIds.has(id));
  const results = await Promise.allSettled(
    newContacts.map((id) => api.addContact(id))
  );
  const failedContactIds = results.flatMap((result, index) => {
    if (result.status === 'fulfilled') return [];
    logger.trackError('Error adding contact', result.reason);
    return [newContacts[index]];
  });
  if (failedContactIds.length > 0) {
    await rollback(failedContactIds);
  }
  const failedIds = new Set(failedContactIds);
  return {
    addedContactIds: contacts.filter((id) => !failedIds.has(id)),
    failedContactIds,
  };
}

export async function removeContact(contactId: string) {
  logger.trackEvent(AnalyticsEvent.ActionContactRemoved, { count: 1 });
  // Optimistic update
  await db.updateContact({ id: contactId, isContact: false });

  try {
    await api.removeContact(contactId);
  } catch (e) {
    console.error('Error removing contact', e);
    // Rollback the update
    await db.updateContact({ id: contactId, isContact: true });
  }
}

export async function removeContactSuggestion(contactId: string) {
  logger.trackEvent(AnalyticsEvent.ActionRemoveContactSuggestion, { count: 1 });
  // Optimistic update
  await db.updateContact({ id: contactId, isContactSuggestion: false });

  try {
    await api.removeContactSuggestion(contactId);
  } catch (e) {
    // Rollback the update
    console.error('Error removing contact suggestion', e);
    await db.updateContact({ id: contactId, isContactSuggestion: true });
  }
}

export async function addContactSuggestions(contactIds: string[]) {
  const contacts = await db.getContactsBatch({ contactIds });
  const toUpdate = contacts.filter(
    (c) => !c.isContact && !c.isContactSuggestion
  );
  await db.markContactSuggestions(toUpdate.map((c) => c.id));

  try {
    await api.addContactSuggestions(contactIds);
    return true;
  } catch (e) {
    logger.trackError('Failed to persist contact suggestions', e);
    await Promise.all(
      toUpdate.map(({ id, isContactSuggestion }) =>
        db.updateContact({ id, isContactSuggestion })
      )
    );
    return false;
  }
}

export async function findContactSuggestions(groupIds: string[]) {
  const runContext: Record<string, any> = {
    joinedGroups: groupIds.length,
    hasFewGroups: true,
  };
  const currentUserId = api.getCurrentUserId();
  const GROUP_SIZE_LIMIT = 14; // arbitrary smaller than trimmed member max
  const MAX_SUGGESTIONS = 6; // arbitrary

  try {
    // if we've already added suggestions recently, don't do it again
    const lastAddedSuggestionsAt = await db.lastAddedSuggestionsAt.getValue();
    const oneDayAgo = Date.now() - 24 * 60 * 60 * 1000;
    if (lastAddedSuggestionsAt > oneDayAgo) {
      logger.log('Suggestions added recently, skipping');
      return;
    }

    const numExistingSuggestions = await db.getSuggestedContacts();
    if (numExistingSuggestions.length >= MAX_SUGGESTIONS) {
      logger.log('Sufficient suggestions already exist, skipping');
      return;
    }

    await Promise.all(groupIds.map((id) => syncGroup(id)));

    const groupchats = await db.getGroupsWithMemberThreshold(GROUP_SIZE_LIMIT);
    runContext.groupsWithinSizeLimit = groupchats.length;
    const groupsFromLastRun = await db.groupsUsedForSuggestions.getValue();
    const haveSomeNewGroups = groupchats.some(
      (gc) => !groupsFromLastRun.includes(gc.id)
    );
    runContext.haveSomeNewGroups = haveSomeNewGroups;
    if (groupchats.length > 0 && haveSomeNewGroups) {
      logger.crumb('Found groups under size limit');
      const allRelevantMembers = Array.from(
        new Set(
          groupchats.flatMap((group) =>
            group.members.map((member) => member.contactId)
          )
        )
      ).filter((id) => id !== currentUserId);

      logger.crumb(`Found ${allRelevantMembers.length} relevant members`);

      if (!allRelevantMembers.length) return false;
      await api.syncUserProfiles(allRelevantMembers);
      // hack: we don't track when the profiles actually populate, so wait a bit then resync
      await new Promise((resolve) => setTimeout(resolve, 5000));
      await syncContacts();

      logger.crumb('Synced profiles and contacts');

      const candidates =
        await db.getContactSuggestionCandidates(allRelevantMembers);
      runContext.relevantMembers = candidates.length;
      const suggestions = candidates.slice(0, MAX_SUGGESTIONS);
      runContext.suggestions = suggestions.length;

      logger.crumb(`Found ${suggestions.length} suggestions`);

      if (
        suggestions.length > 0 &&
        (await addContactSuggestions(suggestions))
      ) {
        await db.groupsUsedForSuggestions.setValue(groupchats.map((g) => g.id));
        await db.lastAddedSuggestionsAt.setValue(Date.now());
        logger.trackEvent('Client Contact Suggestions', {
          ...runContext,
          suggestionsFound: true,
        });
        return true;
      }
    }
    logger.trackEvent('Client Contact Suggestions', {
      ...runContext,
      suggestionsFound: false,
    });
  } catch (e) {
    logger.trackError('Client Contact Suggestions Failure', e);
  }
  logger.log('No suggestions added');
  return false;
}

export async function updateContactMetadata(
  contactId: string,
  metadata: {
    nickname?: string | null;
    avatarImage?: string | null;
  }
) {
  logger.trackEvent(AnalyticsEvent.ActionContactEdited, {
    hasCustomNickname: !!metadata.nickname,
    hasCustomAvatar: !!metadata.avatarImage,
  });
  const { nickname, avatarImage } = metadata;

  const [existingContact] = await db.getContactsBatch({
    contactIds: [contactId],
  });

  // optimistic update
  await db.updateContact({
    id: contactId,
    customNickname: nickname,
    customAvatarImage: avatarImage,
  });

  try {
    await api.updateContactMetadata(contactId, {
      nickname: nickname ? nickname : nickname === null ? '' : undefined,
      avatarImage: avatarImage
        ? avatarImage
        : avatarImage === null
          ? ''
          : undefined,
    });
    return true;
  } catch (e) {
    logger.trackError('Error updating contact metadata', e);
    // rollback the update
    await db.updateContact({
      id: contactId,
      customNickname: existingContact?.customNickname,
      customAvatarImage: existingContact?.customAvatarImage,
    });
    return false;
  }
}

export async function updateCurrentUserProfile(
  update: api.ProfileUpdate,
  config?: { shouldThrow?: boolean }
) {
  const currentUserId = api.getCurrentUserId();
  const currentUserContact = await db.getProfileFields(currentUserId);

  const editedFields = {
    peerNickname: update.nickname,
    status: update.status,
    bio: update.bio,
    peerAvatarImage: update.avatarImage,
    coverImage: update.coverImage,
  };
  const hasNicknameUpdate = update.nickname !== undefined;
  const changedNickname =
    hasNicknameUpdate && currentUserContact?.peerNickname !== update.nickname;

  logger.trackEvent(AnalyticsEvent.ActionUpdatedProfile, {
    editedNickname: !!update.nickname,
    editedStatus: !!update.status,
    editedBio: !!update.bio,
    editedAvatarImage: !!update.avatarImage,
    editedPinnedGroups: false,
  });

  // The directory omits empty profiles, including our own before the first edit.
  await db.upsertContactFields({ id: currentUserId, ...editedFields });

  try {
    await api.updateCurrentUserProfile(update);
  } catch (e) {
    // A separate color edit can succeed while this request is in flight.
    const rollback: Partial<db.Contact> = {};
    for (const key of Object.keys(
      editedFields
    ) as (keyof typeof editedFields)[]) {
      if (editedFields[key] !== undefined) {
        rollback[key] = currentUserContact?.[key] ?? null;
      }
    }
    await db.updateContact({ id: currentUserId, ...rollback });
    if (config?.shouldThrow) {
      throw e;
    }
    logger.trackError('Error updating profile', e);
    return;
  }

  if (!changedNickname) return;
  const { groupId } = logic.getPersonalGroupKeys(currentUserId);
  const [personalGroup] = await db.getGroupPreviews([groupId]);
  if (personalGroup && logic.personalGroupHasDefaultTitle(personalGroup)) {
    const title = logic.generatePersonalGroupTitle({
      id: currentUserId,
      nickname: update.nickname,
    });
    await GroupActions.updateGroupMeta({ ...personalGroup, title }, config);
  }
}

export async function addPinnedGroupToProfile(groupId: string) {
  // Optimistic update
  await db.addPinnedGroup({ groupId });

  try {
    await api.addPinnedGroup(groupId);
  } catch (e) {
    console.error('Error adding pinned group', e);
    // Rollback the update
    await db.removePinnedGroup({ groupId });
  }
}

export async function removePinnedGroupFromProfile(groupId: string) {
  // Optimistic update
  await db.removePinnedGroup({ groupId });

  try {
    await api.removePinnedGroup(groupId);
  } catch (e) {
    console.error('Error removing pinned group', e);
    // Rollback the update
    await db.addPinnedGroup({ groupId });
  }
}

export async function updateProfilePinnedGroups(newPinned: db.Group[]) {
  logger.trackEvent(AnalyticsEvent.ActionUpdatedProfile, {
    editedPinnedGroups: true,
    pinnedGroupsCount: newPinned.length,
  });

  const currentUserId = api.getCurrentUserId();
  const existingContact = await db.getContact({ id: currentUserId });
  const existingPinnedIds =
    existingContact?.pinnedGroups.map((pg) => pg.groupId) ?? [];
  const newPinnedIds = newPinned.map((g) => g.id);

  // Optimistic update TODO
  await db.setPinnedGroups({ groupIds: newPinnedIds });

  try {
    await api.setPinnedGroups(newPinnedIds);
  } catch (e) {
    // Rollback the update
    await db.setPinnedGroups({ groupIds: existingPinnedIds });
  }
}

export async function updateSigilColor(color: string | null) {
  logger.trackEvent(AnalyticsEvent.ActionUpdatedProfile, {
    editedSigilColor: true,
  });
  const currentUserId = api.getCurrentUserId();
  const existingContact = await db.getProfileFields(currentUserId);
  const existingColor = existingContact?.color ?? null;
  await db.upsertContactFields({ id: currentUserId, color });
  try {
    await api.updateSigilColor(color);
  } catch (e) {
    logger.trackError('Error updating sigil color', e);
    await db.updateContact({ id: currentUserId, color: existingColor });
  }
}
