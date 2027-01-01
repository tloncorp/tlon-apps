import { dirname } from 'node:path';
import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { expect, test } from 'vitest';

import { SHARED_DB_INDEXES, WEB_DB_INDEXES } from './dbIndexes';

test.each([
  ['native', SHARED_DB_INDEXES],
  ['web', WEB_DB_INDEXES],
])('%s indexes preserve pending sends on existing caches', (_, indexes) => {
  const sqlite = new Database(':memory:');
  try {
    migrate(drizzle(sqlite), {
      migrationsFolder: dirname(
        require.resolve('@tloncorp/shared/db/migrations')
      ),
    });
    sqlite.exec(`
      INSERT INTO posts (id, author_id, channel_id, type, received_at, sent_at, delivery_status)
      VALUES ('local', '~bus', 'chat', 'chat', 1, 1, 'pending'),
             ('synced', '~bus', 'chat', 'chat', 2, 1, NULL)
    `);
    sqlite.exec(indexes);
    sqlite.exec(indexes);
    expect(
      sqlite
        .prepare(
          "SELECT name FROM sqlite_master WHERE type = 'index' AND name = 'activity_events_source_time'"
        )
        .get()
    ).toBeDefined();
    // Match clearMatchedPendingPosts when a received post replaces a local send.
    const cleanup =
      'DELETE FROM posts WHERE delivery_status = ? AND sent_at IN (?)';
    expect(
      sqlite.prepare(`EXPLAIN QUERY PLAN ${cleanup}`).get('pending', 1)
    ).toMatchObject({ detail: expect.stringContaining('posts_pending') });
    expect(sqlite.prepare(cleanup).run('pending', 1).changes).toBe(1);
    expect(sqlite.prepare('SELECT id FROM posts').all()).toEqual([
      { id: 'synced' },
    ]);
  } finally {
    sqlite.close();
  }
});
