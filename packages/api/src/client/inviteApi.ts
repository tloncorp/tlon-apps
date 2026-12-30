import { createDevLogger } from '../lib/logger';
import { InviteLinkMetadata } from '../types/invite.types';
import type * as db from '../types/models';
import { GroupMeta } from '../urbit';
import { base, pokeRequest, reel, subscribeOnceRequest } from './requests';
import { getCurrentUserId, getDeskServesLureOnReelState } from './urbit';

const logger = createDevLogger('inviteApi', false);

const ID_LINK_TIMEOUT = 3 * 1000;

// Note: Ideally we could avoid "faking" a groupId for these invites, but for now:
// 1. Must be present for %reel to make any sense of it
// 2. Must be flag shaped for %reel's redeem to accept it
const SELF_INVITE_KEY = '~zod/personal-invite-link';

export function groupsDescribe(meta: InviteLinkMetadata) {
  return {
    tag: 'groups-0',
    fields: { ...meta }, // makes typescript happy
  };
}

export async function createInviteLink(
  token: string,
  metadata: { tag: string; fields: Record<string, string | undefined> }
) {
  return pokeRequest(reel.describe)({
    token,
    metadata,
  });
}

// %reel takes grouper-enable from %groups 12.7.0; older desks still
// run %grouper. While the desk version is unresolved, try %reel and fall back.
// If both fail, the %grouper error is thrown with the %reel one as its cause:
// on an unresolved desk either could be the real reason.
export async function enableGroup(name: string) {
  const onReel = getDeskServesLureOnReelState();
  if (onReel === false) {
    return await pokeRequest(base.grouperEnable)(name);
  }
  let reelError: unknown;
  try {
    return await pokeRequest(reel.enableGroup)(name);
  } catch (e) {
    if (onReel === true) {
      throw e;
    }
    reelError = e;
  }
  logger.log('enableGroup: %reel failed, falling back to %grouper', reelError);
  try {
    return await pokeRequest(base.grouperEnable)(name);
  } catch (e) {
    if (e instanceof Error && e.cause === undefined) {
      e.cause = reelError;
    }
    throw e;
  }
}

export async function checkExistingUserInviteLink(): Promise<string | null> {
  try {
    const tlonNetworkUrl = await subscribeOnceRequest(reel.idLink)<string>(
      { id: SELF_INVITE_KEY },
      ID_LINK_TIMEOUT,
      undefined,
      { tag: 'checkExistingUserInviteLink' }
    );

    if (!tlonNetworkUrl) {
      return null;
    }

    return tlonNetworkUrl;
  } catch (e) {
    // expected to throw if it times out. Could harden this handling, but for
    // now just assume that means it's not there
    return null;
  }
}

export async function createPersonalInviteLink(
  currentUser?: db.Contact | null
): Promise<string> {
  const currentUserId = getCurrentUserId();

  // first enable our fake group so the bite is processed correctly
  await enableGroup(SELF_INVITE_KEY);

  // then create the invite link entry on the providers
  await createInviteLink(
    SELF_INVITE_KEY,
    groupsDescribe({
      inviterUserId: currentUserId,
      inviterNickname: currentUser?.nickname ?? '',
      inviterAvatarImage: currentUser?.avatarImage ?? '',
      inviterColor: currentUser?.color ?? '',
      inviteType: 'user',
      invitedGroupId: '',
    })
  );

  const tlonNetworkUrl = await checkExistingUserInviteLink();
  if (!tlonNetworkUrl) {
    throw new Error('Failed to get invite link from reel');
  }

  return tlonNetworkUrl;
}
