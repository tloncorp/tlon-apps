import { dirname } from 'node:path';
import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { beforeEach, expect, test } from 'vitest';

import { SHARED_DB_INDEXES, WEB_DB_INDEXES } from './dbIndexes';

let sqlite: Database.Database;

beforeEach(() => {
  sqlite = new Database(':memory:');
  migrate(drizzle(sqlite), {
    migrationsFolder: dirname(
      require.resolve('@tloncorp/shared/db/migrations')
    ),
  });
  return () => sqlite.close();
});

test.each([
  ['native', SHARED_DB_INDEXES],
  ['web', WEB_DB_INDEXES],
])(
  '%s indexes install on both a fresh and an existing migrated cache',
  (_, indexes) => {
    sqlite.exec(indexes);
    sqlite.exec(indexes);
    const installed = sqlite
      .prepare("SELECT name FROM sqlite_master WHERE type = 'index'")
      .pluck()
      .all();
    expect(installed).toContain('activity_events_source_time');
    expect(installed).toContain('posts_pending');
  }
);

test('native indexes preserve pending sends and let cleanup skip delivered posts', () => {
  sqlite.exec(`
    INSERT INTO posts (id, author_id, channel_id, type, received_at, sent_at, delivery_status)
    VALUES ('sent', '~bus', 'chat/~zod/test', 'chat', 1, 1, NULL),
           ('pending', '~zod', 'chat/~zod/test', 'chat', 1, 1, 'pending');
  `);
  sqlite.exec(SHARED_DB_INDEXES);
  expect(sqlite.prepare("PRAGMA index_list('posts')").all()).toContainEqual(
    expect.objectContaining({ name: 'posts_pending', partial: 1 })
  );
  const cleanup =
    'DELETE FROM posts WHERE delivery_status = ? AND sent_at IN (?)';
  const plan = sqlite
    .prepare(`EXPLAIN QUERY PLAN ${cleanup}`)
    .all('pending', 1);
  expect(plan).toContainEqual(
    expect.objectContaining({
      detail: expect.stringContaining('posts_pending'),
    })
  );
  expect(sqlite.prepare(cleanup).run('pending', 1).changes).toBe(1);
  expect(sqlite.prepare('SELECT id FROM posts').pluck().all()).toEqual([
    'sent',
  ]);
});
