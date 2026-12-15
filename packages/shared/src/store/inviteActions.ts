import {
  createInviteLink,
  enableGroup,
  getCurrentUserId,
  groupsDescribe,
} from '@tloncorp/api';
import * as api from '@tloncorp/api';
import { desig } from '@tloncorp/api/lib/urbit';

import { trackEvent } from '../analytics';
import * as db from '../db';
import { createDevLogger } from '../debug';
import { AnalyticsEvent, HostedShipInfo, getConstants } from '../domain';
import * as logic from '../logic';
import {
  checkInviteServiceLinkExists,
  createDeepLink,
  extractNormalizedInviteLink,
  extractTokenFromInviteLink,
  getFlagParts,
  withRetry,
} from '../logic';
import { syncGroupPreviews } from './sync/syncGroupPreviews';

const logger = createDevLogger('inviteActions', false);

export async function initializeCachedHostedInviteLinks({
  personalLureToken,
  nodeId,
  source,
}: {
  personalLureToken?: HostedShipInfo['personalLureToken'] | null;
  nodeId?: string | null;
  source: string;
}) {
  await initializeCachedHostedInviteLink({
    token: personalLureToken,
    storageItem: db.personalInviteLink,
    label: 'personal',
    nodeId,
    source,
  });
}

async function initializeCachedHostedInviteLink({
  token,
  storageItem,
  label,
  nodeId,
  source,
}: {
  token?: string | null;
  storageItem: typeof db.personalInviteLink;
  label: 'personal';
  nodeId?: string | null;
  source: string;
}) {
  const existingInviteLink = await storageItem.getValue();
  if (existingInviteLink) {
    return;
  }

  if (!token) {
    return;
  }

  if (!token.startsWith('0v')) {
    logger.trackError('Hosted invite token invalid', {
      label,
      nodeId,
      source,
      tokenReceived: token,
    });
    return;
  }

  const env = getConstants();
  const inviteLink = extractNormalizedInviteLink(
    `https://${env.BRANCH_DOMAIN}/${token}`
  );

  if (!inviteLink) {
    logger.trackError('Hosted invite token normalization failed', {
      label,
      nodeId,
      source,
      tokenReceived: token,
    });
    return;
  }

  const latestInviteLink = await storageItem.getValue();
  if (!latestInviteLink) {
    logger.trackEvent('Cached invite link from hosting', {
      label,
      nodeId,
      source,
    });
    await storageItem.setValue(inviteLink);
  }
}

export async function verifyUserInviteLink() {
  try {
    // An attempt is under way: whatever the last one left behind, the link is
    // loading again until this one settles.
    await db.personalInviteLinkUnavailable.setValue(false);
    const cachedInviteLink = await db.personalInviteLink.getValue();
    if (cachedInviteLink) {
      logger.log('have cached invite link', cachedInviteLink);
      // links persisted by older versions carry the old share domain —
      // re-normalize so updaters share canonical links, not just fresh installs
      const normalized = extractNormalizedInviteLink(cachedInviteLink);
      if (normalized && normalized !== cachedInviteLink) {
        await db.personalInviteLink.setValue(normalized);
      }
      return;
    }

    let finalInviteLink = '';
    const inviteLink = await api.checkExistingUserInviteLink();

    if (!inviteLink) {
      // if we don't have one on the provider, create it
      finalInviteLink = await withRetry(() => createUserInviteLink());
      logger.trackEvent('Created personal invite link');
    } else {
      // otherwise, make sure we have the corresponding link on the invite service
      const inviteId = extractTokenFromInviteLink(inviteLink);
      if (!inviteId) {
        throw new Error(`Provider returned invalid link ${inviteLink}`);
      }
      const serviceInviteLinkExists =
        await checkInviteServiceLinkExists(inviteId);
      if (!serviceInviteLinkExists) {
        await withRetry(() => createPersonalInviteLinkOnService(inviteLink!));
      }
      finalInviteLink = extractNormalizedInviteLink(inviteLink) ?? '';
    }

    if (finalInviteLink) {
      await db.personalInviteLink.setValue(finalInviteLink);
      logger.trackEvent(AnalyticsEvent.PersonalInviteLinkReady);
    } else {
      throw new Error('finalInviteLink is falsy');
    }
  } catch (e) {
    logger.trackError('Failed to verify personal invite link', e);
    // Nothing retries from here, so record the failure: a screen waiting on
    // the link would otherwise read its absence as loading indefinitely.
    await db.personalInviteLinkUnavailable
      .setValue(true)
      .catch(() => undefined);
  }
}

async function getInviteCreator() {
  const currentUserId = getCurrentUserId();
  const [user] = await db.getContactsBatch({ contactIds: [currentUserId] });
  return { currentUserId, user };
}

export async function createUserInviteLink(): Promise<string> {
  const creator = await getInviteCreator();
  const tlonNetworkUrl = await api.createPersonalInviteLink(creator.user);
  return createPersonalInviteLinkOnService(tlonNetworkUrl, creator);
}

export async function createPersonalInviteLinkOnService(
  tlonNetworkUrl: string,
  creator?: Awaited<ReturnType<typeof getInviteCreator>>
) {
  if (!tlonNetworkUrl) {
    throw new Error(
      'upsertExistingPersonalInviteDeeplink: Failed to get invite link from reel'
    );
  }

  const { currentUserId, user } = creator ?? (await getInviteCreator());
  // create on branch
  const inviteLink = await createDeepLink({
    fallbackUrl: tlonNetworkUrl,
    type: 'lure',
    path: 'stub', // doesn't matter in this case
    metadata: {
      inviterUserId: currentUserId,
      inviterNickname: user?.nickname ?? '',
      inviterAvatarImage: user?.avatarImage ?? '',
      inviterColor: user?.color ?? '',
      inviteType: 'user',
      invitedGroupId: '',
    },
  });

  if (!inviteLink) {
    throw new Error(
      'upsertExistingPersonalInviteDeeplink: Failed to wrap self invite deep link'
    );
  }

  return inviteLink;
}

export async function enableGroupLinks(groupId: string) {
  const { name } = getFlagParts(groupId);
  return enableGroup(name);
}

export async function getGroupInviteDetails(groupId: string) {
  const [[group], creator] = await Promise.all([
    db.getGroupPreviews([groupId]),
    getInviteCreator(),
  ]);
  return { ...creator, group };
}

export async function createGroupInviteLink(groupId: string) {
  const details = await getGroupInviteDetails(groupId);
  const { currentUserId, group, user } = details;

  if (!group || !user) {
    logger.trackError('[describe] Error looking up group or user', {
      groupId,
      group,
      user,
    });
  }

  try {
    await createInviteLink(
      groupId,
      groupsDescribe({
        inviteType: 'group',
        inviterUserId: currentUserId,
        inviterNickname: user?.nickname ?? '',
        inviterAvatarImage: user?.avatarImage ?? '',
        invitedGroupId: groupId,
        invitedGroupTitle: group?.title ?? '',
        invitedGroupDescription: group?.description ?? '',
        invitedGroupIconImageUrl: group?.iconImage ?? '',
      })
    );
  } catch (e) {
    logger.trackError(AnalyticsEvent.InviteError, {
      error: e,
      context: 'reel describe failed',
    });
  }
  return details;
}

export async function redeemInviteIfNeeded(invite: logic.AppInvite) {
  const constants = getConstants();
  const currentUserId = api.getCurrentUserId();
  if (invite.inviteType && invite.inviteType === 'user') {
    return;
  }

  const groupId = invite.invitedGroupId || invite.group;
  if (!groupId) {
    logger.trackEvent(AnalyticsEvent.InviteError, {
      context: 'Invite missing group identifier',
      inviteId: invite.id,
    });
    return;
  }

  const [group] = await db.getGroupPreviews([groupId]);

  if (!group) {
    syncGroupPreviews([groupId]);
  }

  const isJoined = group && group.currentUserIsMember;
  const haveInvite = group && group.haveInvite;
  const shouldRedeem = !isJoined && !haveInvite;

  if (shouldRedeem) {
    logger.trackEvent(AnalyticsEvent.InviteDebug, {
      context: 'attempting to bite lure',
      inviteId: invite.id,
    });
    try {
      const endpoint = `${constants.INVITE_PROVIDER}/lure/${invite.id}`;
      const options = {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: `ship=%7E${desig(currentUserId)}`,
      };

      try {
        // Browsers may return an opaque response when CORS hides the status.
        const response = await fetch(endpoint, options);
        if (!response.ok && response.type !== 'opaque') {
          logger.trackError(AnalyticsEvent.InviteError, {
            context: 'invite provider rejected lure',
            inviteId: invite.id,
            status: response.status,
          });
          return;
        }
      } catch (e) {
        logger.trackError(AnalyticsEvent.InviteError, {
          error: e,
          context: 'failed to bite lure',
          inviteId: invite.id,
        });
        return;
      }
      logger.trackEvent(AnalyticsEvent.InviteDebug, {
        context: 'Success, bit invite deeplink lure while logged in',
        lure: invite.id,
      });
      trackEvent(AnalyticsEvent.InviteRedeemed);
    } catch (err) {
      logger.trackEvent(AnalyticsEvent.InviteError, {
        error: err,
        context: 'Failed to bite lure on invite deeplink while logged in',
        lure: invite.id,
      });
    }
  } else {
    logger.trackEvent(AnalyticsEvent.InviteDebug, {
      context: 'Invite redemption not needed, skipping',
      inviteId: invite.id,
      isJoined,
      haveInvite,
      shouldRedeem,
    });
  }
}
