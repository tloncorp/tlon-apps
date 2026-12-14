import { createDevLogger } from '@tloncorp/shared';
import * as sharedDb from '@tloncorp/shared/db';
import { perfMark } from '@tloncorp/shared/perfLog';
import { sql } from 'drizzle-orm';
import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';
import { useEffect, useMemo, useState } from 'react';

export const enableLogger = false;
export const logger = createDevLogger('db', enableLogger);

export const changeLogTable = sqliteTable('__change_log', {
  id: integer('id').primaryKey(),
  table_name: text('table_name').notNull(),
  operation: text('operation').notNull(),
  row_id: integer('row_id'),
  row_data: text('row_data'),
  timestamp: integer('timestamp').default(sql`(strftime('%s', 'now'))`),
});

export function useMigrations(db: BaseDb) {
  const [hasSucceeded, setHasSucceeded] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    logger.log('running migrations');
    const startTime = Date.now();
    db.runMigrations()
      .then(() => setHasSucceeded(true))
      .catch((e) => {
        logger.log('failed to migrate database', e);
        setError(e);
      })
      .finally(() =>
        logger.log('migrations complete in', Date.now() - startTime + 'ms')
      );
  }, [db]);

  return useMemo(
    () => ({
      success: hasSucceeded,
      error: error,
    }),
    [hasSucceeded, error]
  );
}

export async function resetDbSyncState() {
  await sharedDb.headsSyncedAt.resetValue();
  await sharedDb.changesSyncedAt.resetValue();
  await sharedDb.didSyncInitialPosts.resetValue();
  await sharedDb.userHasCompletedFirstSync.resetValue();
}

export abstract class BaseDb {
  protected client: any = null;
  protected isPolling = false;

  abstract setupDb(): Promise<void>;
  abstract purgeDb(): Promise<void>;
  abstract getDbPath(): Promise<string | undefined>;
  abstract runMigrations(): Promise<void>;

  protected async processChanges() {
    if (!this.client) return;

    const perfStop = perfMark('processChanges');
    try {
      // A separate DELETE could discard rows written while the SELECT
      // result was in transit from SQLite.
      const changes = await this.client.delete(changeLogTable).returning({
        table_name: changeLogTable.table_name,
        operation: changeLogTable.operation,
        row_data: changeLogTable.row_data,
      });
      for (const change of changes) {
        sharedDb.handleChange({
          table: change.table_name,
          operation: change.operation as 'INSERT' | 'UPDATE' | 'DELETE',
          row: JSON.parse(change.row_data ?? ''),
        });
      }
      perfStop({ changes: changes.length });
    } catch (e) {
      logger.error('failed to process changes:', e);
      perfStop({ error: 'true' });
    }
  }

  async resetDb() {
    await this.purgeDb();
    await this.runMigrations();
  }
}
