import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import {
  checkTag,
  feeds,
  manifest,
  newer,
  promotedVersion,
  testingVersion,
} from './release.mjs';

test('only matching stable and testing versions can publish', () => {
  checkTag('desktop-v0.3.0', '0.3.0');
  checkTag('desktop-v0.3.0-testing.1', '0.3.0-testing.1');
  assert.throws(() => checkTag('desktop-v0.3.0', '0.3.0-testing.1'));
  for (const v of ['0.3', '0.3.01', '0.3.0-beta', '0.3.0-testing.01']) {
    assert.throws(() => checkTag(`desktop-v${v}`, v));
  }
});

test('stable promotes testing without letting a late build downgrade either feed', () => {
  assert.deepEqual(feeds('0.3.0-testing.10'), ['desktop-testing']);
  assert.deepEqual(feeds('0.3.0'), ['desktop-stable', 'desktop-testing']);
  assert.ok(newer('0.3.0-testing.10', '0.3.0-testing.9'));
  assert.ok(newer('0.3.0', '0.3.0-testing.10'));
  assert.ok(!newer('0.3.0-testing.11', '0.3.0'));
  assert.ok(!newer('0.3.0', '0.4.0-testing.1'));
  assert.ok(!newer('0.3.0', '0.3.0'));
  assert.throws(() => newer('0.3.0', 'unexpected'));
});

test('testing builds count up to the next stable version', () => {
  const commits = new Map([
    ['desktop-v0.1.9.5', 'a'],
    ['desktop-v0.2.0', 'b'],
  ]);
  assert.equal(testingVersion('0.3.0', commits), '0.3.0-testing.1');
  commits.set('desktop-v0.3.0-testing.9', 'c');
  commits.set('desktop-v0.3.0-testing.10', 'd');
  assert.equal(testingVersion('0.3.0', commits), '0.3.0-testing.11');
  commits.set('desktop-v0.3.0', 'd');
  assert.equal(testingVersion('0.3.0', commits), '0.3.1-testing.1');
  assert.equal(testingVersion('0.4.0', commits), '0.4.0-testing.1');
  assert.throws(() => testingVersion('0.4.0-testing.1', commits));
});

test('stable ships a testing release once and never goes backward', () => {
  const commits = new Map([
    ['desktop-v0.3.0-testing.1', 'a'],
    ['desktop-v0.3.0-testing.2', 'b'],
  ]);
  assert.equal(promotedVersion('desktop-v0.3.0-testing.2', commits), '0.3.0');
  for (const tag of ['desktop-v0.3.0-testing.3', 'desktop-v0.3.0', 'v12.7.0']) {
    assert.throws(() => promotedVersion(tag, commits), /not a desktop testing/);
  }
  commits.set('desktop-v0.3.0', 'b');
  assert.equal(promotedVersion('desktop-v0.3.0-testing.2', commits), '0.3.0');
  assert.throws(
    () => promotedVersion('desktop-v0.3.0-testing.1', commits),
    /already shipped/
  );
  commits.set('desktop-v0.2.9-testing.1', 'c');
  assert.throws(
    () => promotedVersion('desktop-v0.2.9-testing.1', commits),
    /already shipped/
  );
});

test('updater targets embed signatures for the corresponding versioned assets', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'desktop-update-'));
  t.after(() => rmSync(dir, { recursive: true }));
  const version = '1.2.3-testing.4';
  const repo = 'tloncorp/tlon-apps';
  const fixture = (target, ext) => {
    const name = `sato-${target}-${version}.${ext}`;
    writeFileSync(join(dir, name), 'installer');
    writeFileSync(join(dir, name + '.sig'), target + '\n');
    return {
      url: `https://github.com/${repo}/releases/download/desktop-v${version}/${name}`,
      signature: target,
    };
  };
  const mac = fixture('mac-universal', 'app.tar.gz');
  const win = fixture('win-x64', 'exe');
  const linux = fixture('linux', 'AppImage');
  assert.deepEqual(manifest(repo, version, dir), {
    version,
    platforms: {
      'darwin-aarch64': mac,
      'darwin-x86_64': mac,
      'windows-x86_64': win,
      'linux-x86_64': linux,
    },
  });
  writeFileSync(join(dir, `sato-linux-${version}.AppImage.sig`), '');
  assert.throws(() => manifest(repo, version, dir), /Missing signature/);
});
