// macOS handoff. Use a dedicated local browser profile. Authenticate only
// to the guarded fake Eyre. Exit once Chrome takes over the visible window.
import { execFileSync } from 'node:child_process';
import { mkdirSync, lstatSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { base, signIn } from './browser-lab.mjs';
import { profileFor, readOwner, startOrFocus } from './launch-window.mjs';

const require = createRequire(
  new URL('../apps/tlon-web/package.json', import.meta.url)
);
const { chromium } = require('@playwright/test');
const home = fileURLToPath(new URL('../../runtime/', import.meta.url));
// Only accept a local group slug. A launcher argument cannot choose a host.
const arg = process.argv.indexOf('--workspace');
const workspace = arg < 0 ? null : process.argv[arg + 1];
if (arg >= 0 && !/^team-[a-z0-9-]{1,96}$/.test(workspace ?? ''))
  throw Error('Use --workspace team-… with a local workspace name.');
const group = '~sampel-sampel/' + workspace;
const dest = workspace
  ? base +
    '/apps/groups/group/' +
    encodeURIComponent(group) +
    '/channel/' +
    encodeURIComponent('chat/' + group)
  : base + '/apps/groups/settings/bots';
const check = process.argv.includes('--check');
const profile = profileFor(home, workspace);

for (const dir of [home, profile]) {
  mkdirSync(dir, { mode: 0o700, recursive: true });
  const stat = lstatSync(dir);
  if (!stat.isDirectory() || stat.uid !== process.getuid() || stat.mode & 0o077)
    throw Error('Use a private demo folder.');
}

const opts = {
  channel: 'chrome',
  headless: true,
  acceptDownloads: false,
  ignoreDefaultArgs: ['--use-mock-keychain', '--password-store=basic'],
  args: [
    '--disable-background-networking',
    '--disable-sync',
    '--no-default-browser-check',
    '--no-first-run',
  ],
};
const locked = readOwner(profile);
if (!locked) {
  const ctx = await chromium.launchPersistentContext(profile, opts);
  try {
    const res = await ctx.request.get(base + '/session.js', {
      maxRedirects: 0,
    });
    if (res.status() !== 200) await signIn(ctx);
  } finally {
    await ctx.close();
  }
  // Check persistence by opening a new process without submitting a login.
  const verify = await chromium.launchPersistentContext(profile, opts);
  try {
    const page = verify.pages()[0] || (await verify.newPage());
    await page.goto(dest, { waitUntil: 'domcontentloaded' });
    if (workspace) {
      await page.getByTestId('MessageInput').waitFor({ timeout: 35000 });
      if (!page.url().includes(encodeURIComponent(group)))
        throw Error('Workspace unavailable on the demo planet.');
      console.log('Opened the requested local workspace', workspace);
    } else {
      await page.getByTestId('OwnerMemory').waitFor({ timeout: 35000 });
      const rows = page.getByTestId(/^PlanetBotRow:/);
      // The owner can delete any or all bots and still needs the creation UI.
      console.log(
        'Authenticated Tlon Messenger on the isolated planet. Visible bots:',
        await rows.count()
      );
    }
  } finally {
    await verify.close();
  }
} else if (check) {
  throw Error(
    'Close the separate native demo window to check its saved session.'
  );
}

if (!check) {
  const outcome = await startOrFocus(profile, () =>
    execFileSync('/usr/bin/open', [
      '-na',
      'Google Chrome',
      '--args',
      '--user-data-dir=' + profile,
      ...opts.args,
      '--window-size=1300,875',
      '--app=' + dest,
    ])
  );
  console.log('Messenger window:', outcome);
}
