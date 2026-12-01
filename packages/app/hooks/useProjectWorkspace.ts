import * as db from '@tloncorp/shared/db';
import * as domain from '@tloncorp/shared/domain';
import * as logic from '@tloncorp/shared/logic';
import { useMemo } from 'react';

import { isEnabled, useFeatureFlag } from '../lib/featureFlags';

/**
 * The chat a project workspace opens on, or null when the group is laid out
 * as an ordinary workspace: it isn't a project, or the flag is off.
 */
export function useProjectMainChat(
  group: db.Group | null | undefined
): db.Channel | null {
  const [enabled] = useFeatureFlag('projectWorkspaces');
  return useMemo(
    () => (enabled ? logic.getProjectMainChat(group) : null),
    [enabled, group]
  );
}

/** Prefer `useProjectMainChat` in React. */
export function getEnabledProjectMainChat(
  group: db.Group | null | undefined
): db.Channel | null {
  return isEnabled('projectWorkspaces')
    ? logic.getProjectMainChat(group)
    : null;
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
