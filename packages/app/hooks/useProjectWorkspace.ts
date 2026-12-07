import * as db from '@tloncorp/shared/db';
import * as domain from '@tloncorp/shared/domain';
import * as logic from '@tloncorp/shared/logic';
import { useMemo } from 'react';

/** The chat a workspace opens on, or null when it has none. */
export function useProjectMainChat(
  group: db.Group | null | undefined
): db.Channel | null {
  return useMemo(() => logic.getProjectMainChat(group), [group]);
}

/** The bot a project was made with, or the one bot that can be told apart. */
export function useProjectBotId(
  group: db.Group | null | undefined
): string | undefined {
  const groupAgents = db.agentGroupAgents.useValue();
  return useMemo(() => {
    if (!group) {
      return undefined;
    }
    const bots = (group.members ?? []).filter((member) =>
      domain.isBotContact({
        id: member.contactId,
        botInfo: member.contact?.botInfo,
      })
    );
    return (
      groupAgents[group.id] ??
      (bots.length === 1 ? bots[0].contactId : undefined)
    );
  }, [group, groupAgents]);
}
