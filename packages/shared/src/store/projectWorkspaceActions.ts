import * as db from '../db';
import * as logic from '../logic';
import { updateWorkspaceConfig } from './groupActions';

/** Open the workspace on this chat. Admins only; the ship enforces it. */
export async function setMainChat(groupId: string, channelId: string) {
  await updateWorkspaceConfig(
    groupId,
    (config) => logic.withMainChat(config, channelId),
    { shouldThrow: true }
  );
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

/** Pins these channels, in this order, after the ones already pinned. */
export async function pinChannelsToProject(
  groupId: string,
  channelIds: readonly string[]
) {
  await updateWorkspaceConfig(
    groupId,
    (config) => logic.withProjectPins(config, channelIds),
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
