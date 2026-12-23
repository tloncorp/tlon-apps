// One app window per shortcut. Chrome's HTTP/1.1 limit applies across
// all windows sharing a profile. Each Messenger window holds a stream.
import { execFileSync } from 'node:child_process';
import { lstatSync, readlinkSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as pause } from 'node:timers/promises';

export function profileFor(home, workspace) {
  if (workspace && !/^team-[a-z0-9-]{1,96}$/.test(workspace)) {
    throw Error('Expected a local team workspace.');
  }
  return join(
    home,
    workspace ? 'native-chrome-workspace' : 'native-chrome-settings'
  );
}

export function profileOwner(profile, link, commandFor) {
  const match = /-(\d+)$/.exec(link);
  if (!match) throw Error('Unexpected Chrome profile lock.');
  const pid = Number(match[1]);
  if (!Number.isSafeInteger(pid) || pid < 2 || pid > 2147483647) {
    throw Error('Invalid Chrome profile owner.');
  }
  const command = commandFor(pid);
  if (
    !command.includes('/Google Chrome.app/Contents/MacOS/Google Chrome ') ||
    !(' ' + command.trim() + ' ').includes(
      ' --user-data-dir=' + profile + ' '
    ) ||
    command.includes(' --type=')
  ) {
    throw Error('Chrome profile owner did not match the dedicated demo.');
  }
  return pid;
}

export function readOwner(profile) {
  const lock = join(profile, 'SingletonLock');
  const info = lstatSync(lock, { throwIfNoEntry: false });
  if (!info) return null;
  if (!info.isSymbolicLink() || info.uid !== process.getuid()) {
    throw Error('Unexpected Chrome profile lock.');
  }
  return profileOwner(profile, readlinkSync(lock), (pid) =>
    execFileSync('/bin/ps', ['-ww', '-p', String(pid), '-o', 'command='], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    })
  );
}

// Activation is scoped to the dedicated process. Never attach a debugger
// to a user's running browser or open a port for remote control.
export function demoWindow(pid, activate) {
  const helper = fileURLToPath(new URL('./demo-window.swift', import.meta.url));
  const result = execFileSync(
    '/usr/bin/swift',
    [helper, String(pid), activate ? 'focus' : 'check'],
    { encoding: 'utf8', timeout: 30000 }
  ).trim();
  if (!['present', 'absent'].includes(result)) {
    throw Error('Cannot verify the dedicated demo window.');
  }
  return result === 'present';
}

// The calling shell holds a per-demo launch lock until Chrome owns the
// profile. A double-click cannot start a second copy during sign-in.
export async function startOrFocus(
  profile,
  launch,
  owner = readOwner,
  window = demoWindow
) {
  const pid = owner(profile);
  if (pid && window(pid, true)) return 'reused';
  await launch();
  const deadline = Date.now() + 12000;
  while (Date.now() < deadline) {
    await pause(150);
    const opened = owner(profile);
    if (opened && window(opened, false)) return 'opened';
  }
  throw Error('The dedicated demo window did not appear.');
}
