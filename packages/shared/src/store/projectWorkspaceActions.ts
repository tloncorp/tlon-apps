import * as db from '../db';
import { createDevLogger } from '../debug';
import * as logic from '../logic';
import {
  type AgentGroupFurnishingStart,
  startAgentGroupFurnishing,
} from './agentGroupOnboarding';
import { updateGroupMeta, updateWorkspaceConfig } from './groupActions';

const logger = createDevLogger('projectWorkspaceActions', false);

/**
 * Make a project: a workspace with the user's bot in it that opens on its one
 * chat. It is made the way New Workspace makes one, so the bot is invited and
 * made an admin.
 *
 * The create thread takes no blob, so the layout is written once the group
 * exists. If that write keeps failing the workspace is still usable, as an
 * ordinary one, and `isProject` is false.
 */
export async function startProjectWorkspace(params: {
  title: string;
  agentShipId?: string;
  requestId: string;
}): Promise<AgentGroupFurnishingStart & { isProject: boolean }> {
  const started = await startAgentGroupFurnishing(params);
  const { group, chatChannel } = started;

  let isProject = true;
  try {
    await logic.withRetry(
      () =>
        updateWorkspaceConfig(
          group.id,
          (config) => logic.withProjectLayout(config, chatChannel.id),
          { shouldThrow: true }
        ),
      { numOfAttempts: 3, startingDelay: 500 }
    );
  } catch (error) {
    isProject = false;
    logger.trackError('Failed to write project layout', {
      error,
      groupId: group.id,
    });
  }

  // An unfinished earlier creation is resumed under the title it had.
  if (group.title !== params.title) {
    // Re-read: the created group is older than the layout just written, and
    // the update writes every column it is given.
    const latest = (await db.getGroup({ id: group.id })) ?? group;
    await updateGroupMeta({ ...latest, title: params.title });
  }

  return { ...started, isProject };
}

export async function pinChannelToProject(groupId: string, channelId: string) {
  const group = await db.getGroup({
    id: groupId,
    // Pins for channels this admin hasn't joined still count and are kept.
    includeUnjoinedChannels: true,
  });
  const channelIds = new Set(group?.channels?.map((channel) => channel.id));
  await updateWorkspaceConfig(
    groupId,
    (config) => logic.withProjectPin(config, channelId, channelIds),
    { shouldThrow: true }
  );
}

export async function unpinChannelFromProject(
  groupId: string,
  channelId: string
) {
  await updateWorkspaceConfig(
    groupId,
    (config) => logic.withoutProjectPin(config, channelId),
    { shouldThrow: true }
  );
}

export async function moveProjectPinToFront(
  groupId: string,
  channelId: string
) {
  await updateWorkspaceConfig(
    groupId,
    (config) => logic.withProjectPinFirst(config, channelId),
    { shouldThrow: true }
  );
}
