// Explicit, one-shot, local Messenger check. This is never part of the runtime.
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { base, signIn } from './browser-lab.mjs';

const require = createRequire(
  new URL('../apps/tlon-web/package.json', import.meta.url)
);
const { chromium, expect } = require('@playwright/test');
const evidence = fileURLToPath(new URL('../../evidence/', import.meta.url));
mkdirSync(evidence, { recursive: true, mode: 0o700 });
const width = Number(process.argv[3] || '1240');
const mode = process.argv[2] || 'view';
const owner = '~sampel-sampel';
const target = process.argv[4];
if (target && !/^team-[a-z0-9-]{1,96}$/.test(target))
  throw Error('Expected a team-… group name');
const browser = await chromium.launch({ headless: true });
const ctx = await browser.newContext({
  viewport: { width, height: 890 },
  acceptDownloads: false,
});
const page = await ctx.newPage();
page.setDefaultTimeout(18000);
const tid = (id) => page.getByTestId(id);
const shot = async (label) =>
  page.screenshot({ path: join(evidence, label + '-' + width + '.png') });
const get = async (path) => {
  const resp = await ctx.request.get(
    base + '/~/scry/' + path + '.json?_=' + Date.now()
  );
  if (!resp.ok()) throw Error('Scry failed ' + resp.status());
  return resp.json();
};
const roster = () => get('harness/v1/bots');
const groups = () => get('groups/v2/groups');
const posts = async (nest) =>
  Object.values(
    (await get('channels/v5/' + nest + '/posts/newest/20/post')).posts
  )
    .map((row) => row.essay)
    .sort((a, b) => a.sent - b.sent);
// Wait for Messenger to render the actual prose. A receipt can arrive first.
const rendered = async (essay) => {
  const collect = (value) =>
    typeof value === 'string'
      ? value
      : value && typeof value === 'object'
        ? Object.values(value).map(collect).join(' ')
        : '';
  const normalize = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
  const snippet = normalize(collect(essay.content)).slice(0, 30);
  if (!snippet) throw Error('Expected a message body');
  await expect
    .poll(
      async () =>
        normalize((await tid('Post').allTextContents()).join(' ')).includes(
          snippet
        ),
      { timeout: 25000 }
    )
    .toBe(true);
  await page.evaluate(() => document.fonts.ready.then(() => true));
};
const find = async (who) =>
  (await roster()).bots.find((b) => b.nickname === who);
const selected = async (moon) => {
  await page.goto(base + '/apps/groups/settings/bots', {
    waitUntil: 'domcontentloaded',
  });
  await tid('PlanetBotRow:' + moon).click({ timeout: 36000 });
  await tid('BotPage:workspaces').click();
  await tid('CreateBotWorkspace').waitFor();
};
const type = async (words) => {
  const input = tid('MessageInput');
  await input.fill(words);
  await input.press('Enter');
  await expect(input).toHaveValue('');
};
page.on('pageerror', (e) => console.warn('Messenger page error', e.name));
try {
  await signIn(ctx);
  if ((await roster()).owner !== owner) throw Error('Incorrect planet');
  const lead = await find('Scout'),
    peer = await find('Quill');
  await selected(lead.id);
  await shot('workspace-list');
  if (mode === 'view') {
    await tid('BotWorkspaceRules').click();
    await tid('BotWorkspace:role').waitFor();
    await shot('workspace-rules');
    console.log('Settings visible for', lead.nickname);
  } else if (mode === 'project') {
    // Preview the standing option and leave this bot's saved permissions alone.
    const source = 'chat/' + owner + '/project-log';
    const expected = lead.coordination.project;
    await tid('BotWorkspaceRules').click();
    if (!lead.coordination.create) await tid('BotWorkspace:create').click();
    const row = tid('BotWorkspace:project:' + source);
    await row.click();
    await expect(tid('BotWorkspace:brief')).toHaveCount(0);
    const details = page.getByText(/Only new posts after setup qualify/i);
    await details.scrollIntoViewIfNeeded();
    await expect(details).toBeVisible();
    await shot('workspace-project');
    if ((await find('Scout')).coordination.project !== expected)
      throw Error('Selection should wait for Save');
    console.log('Shared project option visible. No save requested.');
  } else if (mode === 'create') {
    const label = 'Lantern studio ' + String(Date.now()).slice(-5);
    await tid('CreateBotWorkspace').click();
    await tid('BotWorkspace:title').fill(label);
    await tid('BotTeammate:' + peer.id).click();
    await tid('BotWorkspace:task').fill(
      'Draft a one-sentence invitation to the Lantern pilot for 36 independent studios. Ask Scout to review it.'
    );
    await shot('workspace-create');
    await tid('SaveWorkspaceSettings').click();
    const opened = async () =>
      Object.entries(await groups()).find(([, g]) => g.meta.title === label);
    await expect
      .poll(async () => (await opened())?.[1]['active-channels'].length, {
        timeout: 23000,
      })
      .toBe(1);
    const [flag, g] = await opened();
    if (
      g.admissions.privacy !== 'secret' ||
      Object.keys(g.seats).join(',') !== owner
    )
      throw Error('Expected secret owner-hosted group');
    const nest = g['active-channels'][0];
    console.log('Created', flag, nest);
    await tid('MessageInput').waitFor({ timeout: 29000 });
    await expect.poll(() => page.url()).toContain(flag.split('/')[1]);
    await expect
      .poll(async () => (await posts(nest)).map((p) => p.author?.ship), {
        timeout: 115000,
      })
      .toEqual([lead.id, peer.id, lead.id]);
    await expect(page.getByText(/independent studios/i).last()).toBeVisible();
    await rendered((await posts(nest)).at(-1));
    await shot('workspace-handoff');
    const before = (await posts(nest)).length;
    await type(
      '@Quill Please give me the final sentence alone. Address me directly.'
    );
    await expect
      .poll(
        async () =>
          (await posts(nest))
            .slice(before)
            .map((p) => p.author?.ship ?? p.author),
        { timeout: 105000 }
      )
      .toEqual(expect.arrayContaining([owner, peer.id]));
    await rendered((await posts(nest))[before + 1]);
    await shot('workspace-conversation');
    console.log(
      'Confirmed both bot authors and human reply in Messenger',
      new URL(page.url()).pathname
    );
  } else if (mode === 'channel' || mode === 'mention') {
    const entry = lead.coordination.channels.find(
      (c) =>
        c.id.startsWith('chat/' + owner + '/team-') &&
        (!target || c.group === owner + '/' + target) &&
        peer.coordination.channels.some((a) => a.id === c.id)
    );
    if (!entry) throw Error('No matching demo workspace');
    const room = (await groups())[entry.group];
    const local = new Set([owner, ...(await roster()).bots.map((b) => b.id)]);
    if (
      room?.admissions?.privacy !== 'secret' ||
      !room.seats[owner] ||
      Object.keys(room.seats).some((id) => !local.has(id)) ||
      Object.keys(room.admissions.invited ?? {}).length > 0 ||
      Object.keys(room.admissions.pending ?? {}).length > 0
    )
      throw Error(
        'This check requires a secret local group with no outside members or pending invites'
      );
    await tid('BotChatSettings:' + entry.id).click();
    await tid('OpenWorkspaceChat').waitFor();
    await shot('workspace-chat-rules');
    await tid('OpenWorkspaceChat').click();
    await tid('MessageInput').waitFor();
    await expect.poll(() => page.url()).toContain(entry.group.split('/')[1]);
    if (width >= 800) {
      const count = Object.keys(room.seats).length;
      const label = count > 1 ? count + ' members' : 'You';
      await expect(page.getByText(label + ' · ').first()).toBeVisible();
    }
    const current = await posts(entry.id);
    if (current.length) await rendered(current.at(-1));
    await shot('workspace-open');
    if (mode === 'mention') {
      const input = tid('MessageInput');
      const before = new Set(
        current.map((p) => JSON.stringify([p.author, p.sent]))
      );
      const fresh = async () =>
        (await posts(entry.id)).filter(
          (p) => !before.has(JSON.stringify([p.author, p.sent]))
        );
      await input.fill('@Qu');
      const option = tid(peer.id + '-contact');
      await option.waitFor({ state: 'visible', timeout: 10000 });
      await shot('workspace-mention');
      await option.click();
      await expect(input).toHaveValue('@Quill ');
      await input.pressSequentially(
        'Give me a subject line for that invitation in six words or fewer.'
      );
      await input.press('Enter');
      await expect(input).toHaveValue('');
      await expect
        .poll(
          async () => (await fresh()).map((p) => p.author?.ship ?? p.author),
          { timeout: 80000 }
        )
        .toContain(peer.id);
      const message = (await fresh()).find((p) => p.author === owner);
      if (!JSON.stringify(message.content).includes(peer.id))
        throw Error('Expected native mention');
      const response = (await fresh()).find((p) => p.author?.ship === peer.id);
      await rendered(response);
      await shot('workspace-reply');
      console.log(
        'Confirmed native ship mention and peer response rendered in Messenger'
      );
    }
    console.log('Opened', entry.group);
  } else {
    throw Error('Unknown workspace test mode');
  }
} catch (err) {
  await shot('workspace-error-' + mode);
  throw err;
} finally {
  await browser.close();
}
