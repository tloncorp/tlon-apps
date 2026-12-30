import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(
  new URL('./tag-mobile-builds.mjs', import.meta.url)
);

function setup(t) {
  const cwd = mkdtempSync(join(tmpdir(), 'mobile-tags-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const git = (...args) =>
    execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
  git('init', '-q');
  git('init', '-q', '--bare', 'remote.git');
  git('remote', 'add', 'origin', './remote.git');
  git('config', 'user.name', 'CI');
  git('config', 'user.email', 'ci@example.com');
  git('config', 'commit.gpgSign', 'false');
  git('commit', '--allow-empty', '-qm', 'build');
  const commit = git('rev-parse', 'HEAD');
  const build = (platform, appBuildVersion, buildProfile = 'production') => ({
    id: `build-${platform}`,
    status: 'FINISHED',
    platform,
    appBuildVersion,
    buildProfile,
    gitCommitHash: git('rev-parse', 'HEAD'),
  });
  function run(builds, profile = 'production', platform = 'all') {
    return spawnSync(process.execPath, [script, profile, platform], {
      cwd,
      env: { ...process.env, PATH: `${cwd}:${process.env.PATH}` },
      input: JSON.stringify(builds),
      encoding: 'utf8',
    });
  }
  const tags = () => git('ls-remote', '--tags', 'origin');
  return { cwd, git, commit, build, run, tags };
}

test('tags the exact production receipts by platform and permits retries', (t) => {
  const { git, commit, build, run, tags } = setup(t);
  git('tag', 'unrelated');
  const receipts = [build('IOS', '493'), build('ANDROID', '461')];
  for (let attempt = 0; attempt < 2; attempt++) {
    const result = run(receipts);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(
      tags(),
      `${commit}\trefs/tags/android-production-461\n${commit}\trefs/tags/ios-production-493`
    );
  }
});

test('publishes only the selected preview platform', (t) => {
  const { commit, build, run, tags } = setup(t);
  const result = run([build('IOS', '802', 'preview')], 'preview', 'ios');
  assert.equal(result.status, 0, result.stderr);
  assert.equal(tags(), `${commit}\trefs/tags/ios-preview-802`);
});

test('refreshes a pending auto-submit receipt by ID and requires a finished match', (t) => {
  const { cwd, commit, build, run, tags } = setup(t);
  const android = build('ANDROID', '461');
  const pending = { ...android, status: 'IN_QUEUE', appBuildVersion: null };
  writeFileSync(
    join(cwd, 'eas'),
    `#!/bin/bash
[[ "$*" == "build:view build-ANDROID --json" ]] || exit 1
cat build.json
`,
    { mode: 0o755 }
  );
  function refresh(result) {
    writeFileSync(join(cwd, 'build.json'), JSON.stringify(result));
    return run([pending], 'production', 'android');
  }
  assert.notEqual(refresh(pending).status, 0);
  assert.notEqual(refresh({ ...android, id: 'other' }).status, 0);
  assert.notEqual(refresh({ ...android, platform: 'IOS' }).status, 0);
  assert.equal(tags(), '');
  const result = refresh(android);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(tags(), `${commit}\trefs/tags/android-production-461`);
});

test('rejects incomplete, ambiguous or mismatched receipts before publishing', (t) => {
  const { build, run, tags } = setup(t);
  const android = build('ANDROID', '461');
  const ios = build('IOS', '493');
  for (const receipts of [
    [android],
    [android, android],
    [android, { ...ios, buildProfile: 'preview' }],
    [android, { ...ios, gitCommitHash: 'other' }],
    [android, { ...ios, status: 'ERRORED' }],
    [android, { ...ios, appBuildVersion: null }],
    [android, { ...ios, appBuildVersion: 'unknown' }],
  ]) {
    assert.notEqual(run(receipts).status, 0);
    assert.equal(tags(), '');
  }
});

test('one conflicting remote tag blocks both updates', (t) => {
  const { git, commit, build, run, tags } = setup(t);
  git('push', '-q', 'origin', 'HEAD:refs/tags/ios-production-493');
  git('commit', '--allow-empty', '-qm', 'next');
  const result = run([build('ANDROID', '461'), build('IOS', '493')]);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /rejected/);
  assert.equal(tags(), `${commit}\trefs/tags/ios-production-493`);
});
