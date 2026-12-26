import { invoke } from '@tauri-apps/api/core';
import { schema, setClient } from '@tloncorp/shared/db';
import { migrations } from '@tloncorp/shared/db/migrations';
import { sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/sqlite-proxy';

import {
  BaseDb,
  resetDbSyncState,
  useMigrations as useMigrationsBase,
} from './baseDb';
import { WEB_DB_INDEXES } from './dbIndexes';
import { pendingDesktopMigrations } from './desktopMigrations';
import { TRIGGER_SETUP } from './triggers';

type DbInfo = { databasePath: string; applied: string[] };
type QueryResult = { rows: unknown[][]; changed: boolean };

export class DesktopDb extends BaseDb {
  private info: DbInfo | null = null;

  async setupDb() {
    if (this.client) return;
    this.client = drizzle(
      async (sql, params, method) => {
        const first = method === 'get';
        const { rows, changed } = await invoke<QueryResult>('db_execute', {
          sql,
          params,
          first,
        });
        if (changed) await this.processChanges();
        return { rows: first ? (rows[0] ?? []) : rows };
      },
      { schema }
    );
    setClient(this.client);
  }

  async purgeDb() {
    await invoke('db_purge');
    this.info = null;
  }

  async getDbPath() {
    return this.info?.databasePath;
  }

  async checkDb() {
    if (!this.info) return;
    const [[databaseSizeBytes]] = await this.client.values(sql`
      SELECT page_count * page_size FROM pragma_page_count(), pragma_page_size()
    `);
    return { databasePath: await this.getDbPath(), databaseSizeBytes };
  }

  async runMigrations() {
    // Open the file inside the migration gate. An IPC or disk failure here
    // reaches the root error boundary, and Try again can reopen the file.
    if (!this.info) {
      const info = await invoke<DbInfo>('db_init');
      if (!info.applied.length) {
        // The WebView can retain its sync cursors after the cache file is gone.
        await resetDbSyncState();
      }
      this.info = info;
    }
    const pending = pendingDesktopMigrations(migrations, this.info.applied);
    if (!pending) {
      // The shared migration generator replaces the entire baseline on schema
      // changes. Applying it on top of an older schema would miss new columns.
      await this.resetDb();
      return;
    }

    await invoke('db_migrate', {
      migrations: pending,
      setup: TRIGGER_SETUP + WEB_DB_INDEXES,
    });
    this.info.applied.push(...pending.map(({ tag }) => tag));
  }
}

const desktopDb = new DesktopDb();
export const setupDb = () => desktopDb.setupDb();
export const resetDb = () => desktopDb.resetDb();
export const useMigrations = () => useMigrationsBase(desktopDb);
export const checkDb = () => desktopDb.checkDb();
