import * as db from '@tloncorp/shared/db';
import * as logic from '@tloncorp/shared/logic';
import { useMemo } from 'react';

/** The chat a workspace opens on, or null when it has none. */
export function useProjectMainChat(
  group: db.Group | null | undefined
): db.Channel | null {
  return useMemo(() => logic.getProjectMainChat(group), [group]);
}
