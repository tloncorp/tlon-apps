import { dirname } from 'node:path';
import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { expect, test } from 'vitest';

import { WEB_DB_INDEXES } from './dbIndexes';

test('web indexes install on both a fresh and an existing migrated cache', () => {
  const sqlite = new Database(':memory:');
  try {
    migrate(drizzle(sqlite), {
      migrationsFolder: dirname(
        require.resolve('@tloncorp/shared/db/migrations')
      ),
    });
    sqlite.exec(WEB_DB_INDEXES);
    sqlite.exec(WEB_DB_INDEXES);
    expect(
      sqlite
        .prepare(
          "SELECT name FROM sqlite_master WHERE type = 'index' AND name = 'activity_events_source_time'"
        )
        .get()
    ).toBeDefined();
  } finally {
    sqlite.close();
  }
});
