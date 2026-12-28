import * as hostingApi from '@tloncorp/api';
import { AnalyticsEvent, AppInvite, createDevLogger } from '@tloncorp/shared';
import { HostedNodeStatus } from '@tloncorp/shared';
import * as db from '@tloncorp/shared/db';
import * as store from '@tloncorp/shared/store';

import { trackOnboardingAction } from '../utils/posthog';

const logger = createDevLogger('bootHelpers', true);

export default {
  reserveNode,
  checkNodeBooted,
  getInvitedGroupAndDm,
};

export async function reserveNode(hostingUserId: string): Promise<{
  id: string;
  code?: string;
  isReady: boolean;
  personalInviteToken: string | null;
}> {
  const { nodeId, code, isReady, personalInviteToken } =
    await hostingApi.assignShipToUser(hostingUserId);

  trackOnboardingAction({
    actionName: 'Urbit ID Selected',
    ship: nodeId,
  });

  await db.hostedUserNodeId.setValue(nodeId);

  return {
    id: nodeId,
    code,
    isReady,
    personalInviteToken,
  };
}

export async function checkNodeBooted(): Promise<boolean> {
  try {
    const { status: nodeStatus } = await store.checkHostingNodeStatus();
    return nodeStatus === HostedNodeStatus.Running;
  } catch (e) {
    return false;
  }
}

async function getInvitedGroupAndDm(lureMeta: AppInvite | null): Promise<{
  ready: boolean;
  invitedDm: db.Channel | null;
  tlonTeamDM: db.Channel | null;
  invitedGroup: db.Group | null;
  personalGroup: db.Group | null;
  botHomeGroup: db.Group | null;
}> {
  // The initial sync writes both existing and invited DMs before setting
  // startTime. Read the marker first so a concurrent sync cannot make an
  // earlier empty result look definitive.
  const synced = store.getSession()?.startTime !== undefined;
  const tlonTeam = `~wittyr-witbes`;
  const tlonTeamDM = await db.getChannel({ id: tlonTeam });
  const welcomeChecked = !!tlonTeamDM || synced;
  const personalGroup = await db.getPersonalGroup();
  const botHomeGroup = await db.getBotHomeGroup();

  if (!lureMeta) {
    return {
      ready: welcomeChecked,
      invitedDm: null,
      invitedGroup: null,
      tlonTeamDM,
      personalGroup,
      botHomeGroup,
    };
  }

  const { invitedGroupId, inviterUserId, inviteType } = lureMeta;
  const isPersonalInvite = inviteType === 'user';
  if (!inviterUserId || (!isPersonalInvite && !invitedGroupId)) {
    logger.trackEvent(AnalyticsEvent.InviteError, {
      message: 'invite is missing metadata',
      context:
        'this will prevent the group from being auto-joined, but an invite should still be delivered',
      invite: lureMeta,
    });
    throw new Error('invite is missing metadata');
  }
  // use api client to see if you have pending DM and group invite
  const invitedDm = await db.getChannel({ id: inviterUserId });
  const invitedGroup = isPersonalInvite
    ? null
    : await db.getGroup({ id: invitedGroupId! });

  return {
    // A cached group preview alone cannot be joined from this step.
    ready:
      welcomeChecked &&
      !!invitedDm &&
      (isPersonalInvite ||
        !!invitedGroup?.haveInvite ||
        !!invitedGroup?.currentUserIsMember),
    invitedDm,
    invitedGroup,
    tlonTeamDM,
    personalGroup,
    botHomeGroup,
  };
}
