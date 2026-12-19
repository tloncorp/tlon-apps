import assert from 'node:assert/strict';
import test from 'node:test';
import { profileFor, profileOwner, startOrFocus } from './launch-window.mjs';

const root = '/tmp/Tlon test';
const profile = profileFor(root, 'team-review');
const main = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const match =
  main + ' --user-data-dir=' + profile + ' --app=http://127.0.0.1:18872';

test('settings and workspace do not compete for the same connection pool', () => {
  assert.notEqual(profileFor(root, null), profile);
  assert.equal(profileFor(root, 'team-work'), profile);
  assert.throws(() => profileFor(root, '../prod'));
});

test('only the exact private profile process is eligible for activation', () => {
  assert.equal(
    profileOwner(profile, 'local-321', () => match),
    321
  );
  for (const cmd of [
    main,
    main + ' --user-data-dir=' + profile + '-backup',
    match + ' --type=renderer',
    'Different application --user-data-dir=' + profile,
  ]) {
    assert.throws(() => profileOwner(profile, 'local-321', () => cmd));
  }
  for (const lock of ['local', 'local-0', 'other-1', 'host-2147483648']) {
    assert.throws(() => profileOwner(profile, lock, () => match));
  }
});

test('eight shortcut launches open once and preserve the current view', async () => {
  let opens = 0,
    raised = 0;
  const launch = () => {
    opens++;
  };
  const owner = () => (opens ? 321 : null);
  const window = (pid, activate) => {
    assert.equal(pid, 321);
    if (activate) raised++;
    return true;
  };
  for (let i = 0; i < 8; ++i) {
    const result = await startOrFocus(profile, launch, owner, window);
    assert.equal(result, i === 0 ? 'opened' : 'reused');
  }
  assert.deepEqual([opens, raised], [1, 7]);
});

test('a windowless Mac process can reopen and a failed lookup never spawns another window', async () => {
  let opens = 0;
  const launch = () => {
    opens++;
  };
  const owner = () => 321;
  const result = await startOrFocus(profile, launch, owner, () => opens === 1);
  assert.equal(result, 'opened');
  await assert.rejects(
    startOrFocus(profile, launch, owner, () => {
      throw Error('no match');
    })
  );
  assert.equal(opens, 1);
});
