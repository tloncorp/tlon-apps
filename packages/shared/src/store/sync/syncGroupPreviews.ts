import * as api from '@tloncorp/api';

import * as db from '../../db';

export async function syncGroupPreviews(groupIds: string[]) {
  const groups = await db.getGroupPreviews(groupIds);
  const byId = new Map(groups.map((group) => [group.id, group]));
  const promises = groupIds.map(async (groupId) => {
    const group = byId.get(groupId);
    if (group?.currentUserIsMember) {
      return group;
    }

    const groupPreview = await api.getGroupPreview(groupId);
    await db.insertUnjoinedGroups([groupPreview]);
    return groupPreview;
  });

  return Promise.all(promises);
}
