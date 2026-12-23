// One explicit Messenger test on a private, local, three-bot chat.
// Without --send this only opens the chat and checks its existing roll call.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { base, signIn } from './browser-lab.mjs';

const require = createRequire(
  new URL('../apps/tlon-web/package.json', import.meta.url)
);
const { chromium, expect } = require('@playwright/test');
const [slug, mode = '--read'] = process.argv.slice(2);
if (
  !/^[a-z][a-z0-9-]{1,96}$/.test(slug || '') ||
  !['--send', '--read', '--preview'].includes(mode)
) {
  throw Error('Use roll-call.mjs GROUP-NAME [--preview|--send|--read]');
}
const owner = '~sampel-sampel';
const group = owner + '/' + slug;
const chat = 'chat/' + group;
const prompt =
  'Please check in once with just your own name and READY. No handoffs.';
const out = fileURLToPath(new URL('../../evidence/invites/', import.meta.url));
mkdirSync(out, { recursive: true, mode: 0o700 });
const browser = await chromium.launch({ headless: true });
const ctx = await browser.newContext({
  acceptDownloads: false,
  viewport: { width: 1350, height: 900 },
});
const page = await ctx.newPage();
const tid = (id) => page.getByTestId(id);
const shot = async (key) => {
  await page.evaluate(() => document.fonts.ready.then(() => true));
  await page.screenshot({ path: join(out, key + '.png') });
};
const get = async (path) => {
  const r = await ctx.request.get(
    base + '/~/scry/' + path + '.json?_=' + Date.now()
  );
  if (!r.ok()) throw Error('Local read failed, HTTP ' + r.status());
  return r.json();
};
const author = (m) => m.author?.ship ?? m.author;
const posts = async () =>
  Object.values(
    (await get('channels/v5/' + chat + '/posts/newest/80/post')).posts
  )
    .map(({ essay }) => essay)
    .sort((a, b) => a.sent - b.sent);
const body = (m) =>
  m.content
    .flatMap((v) => v.inline || [])
    .filter((x) => typeof x === 'string')
    .join('')
    .trim();
const rollCall = (m) =>
  author(m) === owner &&
  body(m) === prompt &&
  m.content.some((v) => v.inline?.some((x) => x?.sect === null));

try {
  await signIn(ctx);
  const fleet = await get('harness/v1/bots');
  if (fleet.owner !== owner) throw Error('Wrong planet');
  const people = ['Scout', 'Quill', 'Jim'].map((name) => {
    const match = fleet.bots.filter((b) => b.nickname === name);
    if (match.length !== 1) throw Error('Expected exactly one ' + name);
    return match[0];
  });
  const ids = people.map((p) => p.id).sort();
  const check = async () => {
    const room = (await get('groups/v2/groups'))[group];
    if (
      room?.admissions?.privacy !== 'secret' ||
      !room['active-channels'].includes(chat) ||
      !room.seats[owner] ||
      !room.seats[people[2].id]?.joined ||
      Object.keys(room.seats).some((s) => s !== owner && !ids.includes(s)) ||
      Object.keys(room.admissions.invited || {}).length ||
      Object.keys(room.admissions.pending || {}).length
    )
      throw Error(
        'Expected the local secret workspace with Jim joined and no outside members or invitations'
      );
    const active = await get('harness/v1/bots/participants/' + group);
    expect(active.map((p) => p.id).sort()).toEqual(ids);
    if (
      people.some(
        (p) => !p.coordination.channels.some((c) => c.id === chat && !c.guests)
      )
    ) {
      throw Error('Expected three owner-only chat settings');
    }
  };
  await check();
  const url =
    base +
    '/apps/groups/group/' +
    encodeURIComponent(group) +
    '/channel/' +
    encodeURIComponent(chat);
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  const input = tid('MessageInput');
  await input.waitFor({ timeout: 45000 });
  await expect(input).toHaveValue('');
  if (mode !== '--read') {
    const previous = (await posts()).filter(rollCall);
    if (previous.length && mode === '--send')
      throw Error('The roll call already exists. Use --read.');
    await input.fill('@al');
    const option = tid('-all--group');
    await option.waitFor({ timeout: 15000 });
    await shot('all-mention');
    await option.click();
    await expect(input).toHaveValue(/^@all $/i);
    await input.pressSequentially(prompt);
    await expect(tid('SelectedMention--all-').first()).toBeVisible();
    await shot('all-composer');
    await check();
    if (mode === '--send') {
      await input.press('Enter');
      await expect(input).toHaveValue('');
      console.log(
        'Submitted one native All mention through the Messenger composer'
      );
    } else {
      await input.fill('');
      console.log('Native All mention ready. No message submitted.');
    }
  }
  if (mode !== '--preview') {
    const results = async () => {
      const rows = await posts();
      const sent = rows.findIndex(rollCall);
      if (sent < 0) return [];
      const following = rows.slice(sent + 1);
      const next = following.findIndex((m) => author(m) === owner);
      return following
        .slice(0, next < 0 ? following.length : next)
        .filter((m) => ids.includes(author(m)));
    };
    await expect
      .poll(async () => (await results()).map(author).sort(), {
        intervals: [600, 1000, 2000],
        timeout: 145000,
      })
      .toEqual(ids);
    await expect(tid('PostMention--all-').last()).toBeVisible();
    const replies = await results();
    for (const reply of replies) {
      const who = people.find((p) => p.id === author(reply));
      const text = body(reply);
      const valid = new RegExp(
        '^' + who.nickname + '[^a-z]*ready[^a-z]*$',
        'i'
      ).test(text);
      if (!valid) throw Error('Unexpected reply from ' + who.nickname);
      await expect(tid('Post').filter({ hasText: text }).last()).toBeVisible({
        timeout: 30000,
      });
      console.log(who.nickname, 'READY', reply.sent);
    }
    await expect.poll(async () => (await results()).length).toBe(3);
    await shot('three-replies');
    console.log('Verified three unique authors and their replies in Messenger');
  }
} finally {
  await browser.close();
}
