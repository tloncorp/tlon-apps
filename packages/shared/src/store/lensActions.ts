import * as api from '@tloncorp/api';

import * as db from '../db';
import { createDevLogger } from '../debug';

const logger = createDevLogger('lensActions', false);

/**
 * Opening an entry refreshes the owner's canonical copy. A finalized run can
 * still receive a browser observation while a client is offline.
 */
export async function ensureContextLensRun({
  botShip,
  lensId,
}: {
  botShip: string;
  lensId: string;
}): Promise<db.ContextLensRun | null> {
  const generation = api.getClientGeneration();
  try {
    const run = await api.getLensRun(botShip, lensId);
    if (generation !== api.getClientGeneration()) return null;
    if (run) await db.insertContextLensRuns([run]);
  } catch {
    // The local inspector remains usable while disconnected or on older desks.
    logger.log('lens run refresh unavailable', botShip, lensId);
  }
  if (generation !== api.getClientGeneration()) return null;
  // A newer feed revision may have arrived while the snapshot was in flight.
  return db.getContextLensRun({ botShip, lensId });
}

/** How many of a scheduled task's runs one fetch brings in. */
export const CRON_JOB_RUN_PAGE_SIZE = 50;

/**
 * Bring a page of one scheduled task's runs from the owner ship into the
 * local store: the newest, or with `before` (the cursor of the page before)
 * the next older page. Resolves with how many runs of the task the ship
 * holds, whether this page came back full, so a caller knows whether to offer
 * more, the cursor to ask for the page after it, and when the page's oldest
 * run was received.
 */
export async function syncCronJobRuns({
  botShip,
  jobId,
  before,
}: {
  botShip: string;
  jobId: string;
  before?: string;
}): Promise<{
  total: number;
  hasMore: boolean;
  cursor?: string;
  oldestAt?: number;
}> {
  const { total, runs, cursor } = await api.getLensCronRuns({
    botShip,
    jobId,
    count: CRON_JOB_RUN_PAGE_SIZE,
    before,
  });
  await db.insertContextLensRuns(runs);
  return {
    total,
    hasMore: runs.length === CRON_JOB_RUN_PAGE_SIZE,
    cursor,
    oldestAt: runs.at(-1)?.receivedAt,
  };
}

/**
 * Request a re-run of a failed lens run. Best-effort: the poke acks when our
 * ship accepts it; success is observable as a new run (trigger "retry")
 * arriving via lens sync.
 */
export async function retryLensRun({
  botShip,
  lensId,
}: {
  botShip: string;
  lensId: string;
}): Promise<void> {
  logger.log('requesting lens run retry', botShip, lensId);
  await api.retryLensRun({ botShip, lensId });
}
