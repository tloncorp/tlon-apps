import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { WebDbDriver } from './webDbDriver';

class TestDriver extends WebDbDriver {
  get connection() {
    return this.db!;
  }
}

const driver = new TestDriver();

beforeEach(async () => {
  await driver.init({ databasePath: ':memory:' });
});

afterEach(async () => {
  await driver.destroy();
});

it('reuses a read without retaining results or bindings', async () => {
  const prepare = vi.spyOn(driver.connection, 'prepare');
  const sql = 'select ? as label, ? as value';
  expect(await driver.exec({ sql, params: ['a', 1], method: 'get' })).toEqual({
    columns: ['label', 'value'],
    rows: ['a', 1],
  });
  expect(await driver.exec({ sql, params: ['b'], method: 'all' })).toEqual({
    columns: ['label', 'value'],
    rows: [['b', null]],
  });
  expect(prepare).toHaveBeenCalledTimes(1);
});

it('reuses writes across transactions without keeping rolled back values', async () => {
  await driver.exec({
    sql: 'create table items (id integer primary key, label text)',
  });
  const prepare = vi.spyOn(driver.connection, 'prepare');
  const sql = 'insert into items values (?, ?)';
  const write = async (label: string) => {
    await driver.exec({ sql: 'BEGIN', method: 'run' });
    expect(
      await driver.exec({ sql, params: [1, label], method: 'run' })
    ).toEqual({
      columns: [],
      rows: [],
    });
  };
  await write('discarded');
  await driver.exec({ sql: 'ROLLBACK', method: 'run' });
  await write('saved');
  await driver.exec({ sql: 'COMMIT', method: 'run' });
  expect(prepare.mock.calls.filter(([query]) => query === sql)).toHaveLength(1);
  expect((await driver.exec({ sql: 'select label from items' })).rows).toEqual([
    ['saved'],
  ]);
});

it('finishes RETURNING writes even when the caller discards rows', async () => {
  await driver.exec({ sql: 'create table items (id integer primary key)' });
  const sql = 'insert into items values (?), (?) returning id';
  expect(await driver.exec({ sql, params: [1, 2], method: 'run' })).toEqual({
    columns: ['id'],
    rows: [],
  });
  await expect(driver.exec({ sql, params: [3, 2] })).rejects.toThrow();
  expect(await driver.exec({ sql, params: [3, 4] })).toEqual({
    columns: ['id'],
    rows: expect.arrayContaining([[3], [4]]),
  });
  expect(
    (await driver.exec({ sql: 'select id from items order by id' })).rows
  ).toEqual([[1], [2], [3], [4]]);
});

it('decodes only one row for get and still steps the entire write', async () => {
  await driver.exec({ sql: 'create table items (id integer primary key)' });
  const sql = 'insert into items values (?), (?), (?) returning id';
  const statement = driver.connection.prepare(sql);
  const step = vi.spyOn(statement, 'step');
  const get = vi.spyOn(statement, 'get');
  vi.spyOn(driver.connection, 'prepare').mockReturnValueOnce(statement);
  const result = await driver.exec({ sql, params: [1, 2, 3], method: 'get' });
  expect(result.rows).toHaveLength(1);
  expect(step).toHaveBeenCalledTimes(4);
  expect(get.mock.calls.filter(([arg]) => Array.isArray(arg))).toHaveLength(1);
  expect(
    (await driver.exec({ sql, params: [4, 5, 6], method: 'all' })).rows
  ).toHaveLength(3);
  expect(
    (await driver.exec({ sql: 'select count(*) from items' })).rows
  ).toEqual([[6]]);
});

it('preserves multi-statement execution and reads the restored snapshot', async () => {
  await driver.exec({ sql: 'create table items (id integer)' });
  const sql = 'select id from items';
  const snapshot = await driver.export();
  expect((await driver.exec({ sql, method: 'get' })).rows).toEqual([]);
  await driver.exec({ sql: 'select 1; insert into items values (1), (2)' });
  expect((await driver.exec({ sql })).rows).toEqual([[1], [2]]);
  await driver.import(snapshot.data);
  expect(driver.connection.openStatementCount()).toBe(0);
  expect((await driver.exec({ sql })).rows).toEqual([]);
});

it('releases evicted and failed statements', async () => {
  for (let i = 0; i < 100; i++) await driver.exec({ sql: 'select ' + i });
  expect(driver.connection.openStatementCount()).toBe(32);
  const sql = 'select json(?)';
  await expect(driver.exec({ sql, params: ['['] })).rejects.toThrow();
  expect(driver.connection.openStatementCount()).toBe(32);
  expect((await driver.exec({ sql, params: ['[]'] })).rows).toEqual([['[]']]);
});
