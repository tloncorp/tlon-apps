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
 * exists. A write that fails is tried again when the workspace is opened; until
 * then it is an ordinary one, and `isProject` is false.
 */
export async function startProjectWorkspace(params: {
  title: string;
  agentShipId?: string;
  requestId: string;
}): Promise<AgentGroupFurnishingStart & { isProject: boolean }> {
  const started = await startAgentGroupFurnishing({
    ...params,
    skipNotebook: true,
  });
  const { group, chatChannel } = started;

  await db.pendingProjectLayouts.setValue((current) => ({
    ...current,
    [group.id]: chatChannel.id,
  }));
  const isProject = await writeProjectLayout(group.id, chatChannel.id);

  // An unfinished earlier creation is resumed under the title it had.
  if (group.title !== params.title) {
    // Re-read: the created group is older than the layout just written, and
    // the update writes every column it is given.
    const latest = (await db.getGroup({ id: group.id })) ?? group;
    await updateGroupMeta({ ...latest, title: params.title });
  }

  return { ...started, isProject };
}

/** Write a project's layout if an earlier try failed. */
export async function finishProjectLayout(groupId: string) {
  const mainChatId = (await db.pendingProjectLayouts.getValue())[groupId];
  if (mainChatId) {
    await writeProjectLayout(groupId, mainChatId);
  }
}

async function writeProjectLayout(groupId: string, mainChatId: string) {
  try {
    await logic.withRetry(
      () =>
        updateWorkspaceConfig(
          groupId,
          (config) => logic.withProjectLayout(config, mainChatId),
          { shouldThrow: true }
        ),
      { numOfAttempts: 3, startingDelay: 500 }
    );
  } catch (error) {
    logger.trackError('Failed to write project layout', { error, groupId });
    return false;
  }
  await db.pendingProjectLayouts.setValue(
    ({ [groupId]: _written, ...rest }) => rest
  );
  return true;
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
