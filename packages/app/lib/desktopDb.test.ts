import { invoke } from '@tauri-apps/api/core';
import { handleChange, headsSyncedAt, setClient } from '@tloncorp/shared/db';
import { migrations } from '@tloncorp/shared/db/migrations';
import { sql } from 'drizzle-orm';
import { beforeEach, describe, expect, test, vi } from 'vitest';

import { DesktopDb } from './desktopDb';

vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn() }));
vi.mock('@tloncorp/shared', () => ({
  createDevLogger: () => ({ error: vi.fn(), trackError: vi.fn() }),
}));
vi.mock('@tloncorp/shared/perfLog', () => ({ perfMark: () => vi.fn() }));
vi.mock('@tloncorp/shared/db', () => ({
  changesSyncedAt: { resetValue: vi.fn() },
  didSyncInitialPosts: { resetValue: vi.fn() },
  handleChange: vi.fn(),
  headsSyncedAt: { resetValue: vi.fn() },
  schema: {},
  setClient: vi.fn(),
  userHasCompletedFirstSync: { resetValue: vi.fn() },
}));
vi.mock('@tloncorp/shared/db/migrations', () => ({
  migrations: {
    journal: { entries: [{ tag: '0000_test' }] },
    migrations: {
      m0000:
        'CREATE TABLE posts(id TEXT);--> statement-breakpoint\nCREATE INDEX posts_idx ON posts(id);',
    },
  },
}));

describe('DesktopDb', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test('surfaces an open failure at the migration gate and lets the user retry', async () => {
    vi.mocked(invoke)
      .mockRejectedValueOnce('Cannot open database')
      .mockResolvedValueOnce({ applied: ['0000_test'] });
    const db = new DesktopDb();
    await db.setupDb();
    await expect(db.runMigrations()).rejects.toBe('Cannot open database');
    await expect(db.runMigrations()).resolves.toBeUndefined();
    expect(invoke).not.toHaveBeenCalledWith('db_purge');
  });

  test('rebuilds an obsolete baseline, resets cursors and installs the complete schema once', async () => {
    vi.mocked(invoke)
      .mockResolvedValueOnce({ applied: ['0000_old'] })
      .mockResolvedValueOnce(undefined)
      .mockResolvedValueOnce({ applied: [] });
    const db = new DesktopDb();
    await db.setupDb();
    await db.runMigrations();
    await db.runMigrations();

    expect(invoke).toHaveBeenCalledWith('db_purge');
    expect(headsSyncedAt.resetValue).toHaveBeenCalledTimes(1);
    const calls = vi
      .mocked(invoke)
      .mock.calls.filter(([cmd]) => cmd === 'db_migrate');
    expect(calls.map(([, args]) => args)).toMatchObject([
      { migrations: [{ tag: '0000_test', sql: migrations.migrations.m0000 }] },
      { migrations: [] },
    ]);
  });

  test('maps single rows and dispatches committed changes from SQLite', async () => {
    vi.mocked(invoke)
      .mockResolvedValueOnce({ applied: ['0000_test'] })
      .mockResolvedValueOnce(undefined)
      .mockResolvedValueOnce({ rows: [['~zod', null]], changed: false })
      .mockResolvedValueOnce({ rows: [], changed: true })
      .mockResolvedValueOnce({
        rows: [['posts', 'INSERT', '{"id":"1"}']],
        changed: false,
      });
    const db = new DesktopDb();
    await db.setupDb();
    await db.runMigrations();
    const client = vi.mocked(setClient).mock.calls[0][0];

    expect(headsSyncedAt.resetValue).not.toHaveBeenCalled();
    expect(await client.get(sql`SELECT '~zod', NULL`)).toEqual(['~zod', null]);
    await client.run(sql`COMMIT`);
    expect(handleChange).toHaveBeenCalledWith({
      table: 'posts',
      operation: 'INSERT',
      row: { id: '1' },
    });
  });
});
