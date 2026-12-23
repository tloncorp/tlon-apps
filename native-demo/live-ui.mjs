// The browser submits actual Tlon UI actions. Read back the planet's own
// state to distinguish an optimistic list entry from a delivered reply.
import { createRequire } from 'node:module';
const require = createRequire(
  new URL('../apps/tlon-web/package.json', import.meta.url)
);
const { expect } = require('@playwright/test');
export async function exercise({ base, ctx, page, tid, rows, shot, mode }) {
  const owner = '~sampel-sampel';
  const endpoint = base + '/~/scry/';
  const get = async (path) => {
    const res = await ctx.request.get(
      endpoint + path + '.json?_=' + Date.now()
    );
    if (!res.ok()) throw Error('Scry failed ' + res.status());
    return res.json();
  };
  const fleet = async () => {
    const data = await get('harness/v1/bots');
    if (data.owner !== owner) throw Error('Incorrect ship');
    return data;
  };
  const id = async (label) =>
    (await fleet()).bots.find((bot) => bot.nickname === label).id;
  const bot = async (moon) =>
    (await fleet()).bots.find((bot) => bot.id === moon);
  const roster = async () => {
    await page.goto(base + '/apps/groups/settings/bots', {
      waitUntil: 'domcontentloaded',
    });
    await tid('OwnerMemory').waitFor();
  };
  const select = async (moon) => {
    await tid('PlanetBotRow:' + moon).click();
    await expect(tid('EditPlanetBotProfile')).toContainText(moon);
  };
  const index = async (moon) => {
    const res = await ctx.request.get(
      endpoint +
        'chat/v4/dm/' +
        moon +
        '/writs/newest/12/light.json?_=' +
        Date.now()
    );
    if (res.status() === 404) return [];
    if (!res.ok()) throw Error('No DM');
    return Object.values((await res.json()).writs ?? {});
  };
  const plain = (value) => {
    if (typeof value === 'string') return value;
    return !value ? '' : Object.values(value).map(plain).join('');
  };
  const send = async (moon, message, pattern, caption) => {
    const input = tid('MessageInput');
    await input.waitFor({ state: 'visible' });
    await expect.poll(() => new URL(page.url()).pathname).toContain(moon);
    const seen = new Set((await index(moon)).map((m) => m.seal.id));
    await input.fill(message);
    await input.press('Enter');
    await expect(input).toHaveValue('');
    let output;
    await expect
      .poll(
        async () => {
          const incoming = (await index(moon)).filter(
            (m) =>
              (m.essay.author?.ship ?? m.essay.author) === moon &&
              !seen.has(m.seal.id)
          );
          output = incoming.map((m) => plain(m.essay.content)).join(' ');
          return output;
        },
        { timeout: 75000, intervals: [300, 600, 900] }
      )
      .toMatch(pattern);
    console.log('Confirmed', moon, output.slice(-240));
    await expect(page.getByText(pattern).last()).toBeVisible({
      timeout: 14000,
    });
    await shot(caption);
  };
  if (mode === 'owner') {
    const scout = await id('Scout');
    const quill = await id('Quill');
    const before = (await fleet()).global;
    const mark = String(Date.now()).slice(-6);
    const key = 'banner-' + mark;
    const first = 'Onyx ' + mark;
    const final = 'Citrine ' + mark;
    const lookup = async () =>
      (await fleet()).global.find((row) => row.name === key);
    if (await lookup()) throw Error('Unexpected test key collision');
    await select(scout);
    await tid('MessagePlanetBot').click();
    await send(
      scout,
      'Remember this for all my bots: ' +
        key +
        ': For the ' +
        mark +
        ' pilot, use the banner ' +
        first +
        '.',
      new RegExp('Saved ' + key + ' for all your bots', 'i'),
      'owner-teach'
    );
    const saved = await lookup();
    expect(saved.body).toContain(first);
    expect(saved.source).toContain(scout);
    const open = async () => {
      await roster();
      await tid('OwnerMemory').click();
      await tid('BotEntry:global:' + key).click();
    };
    const ask = async (pattern, caption) => {
      await roster();
      await select(quill);
      await tid('MessagePlanetBot').click();
      await send(
        quill,
        'What is my banner for the ' +
          mark +
          ' pilot? Only give the label, or UNKNOWN if it is no longer in memory.',
        pattern,
        caption
      );
    };
    await ask(new RegExp(first, 'i'), 'owner-inherit');
    await open();
    await tid('BotEditor:body').fill(
      'For the ' + mark + ' pilot, use the banner ' + final + '.'
    );
    await tid('SaveBotEntry').click();
    await expect.poll(async () => (await lookup())?.body).toContain(final);
    const revised = await lookup();
    expect(+revised.revision).toBeGreaterThan(+saved.revision);
    await tid('BotEntry:global:' + key).waitFor();
    await shot('owner-edit');
    await ask(new RegExp(final, 'i'), 'owner-correct');
    await open();
    if ((await lookup()).revision !== revised.revision)
      throw Error('Someone edited the test entry');
    await tid('DeleteBotEntry').click();
    await page.getByText('Delete', { exact: true }).last().click();
    await expect.poll(async () => Boolean(await lookup())).toBe(false);
    expect((await fleet()).global).toEqual(before);
    await ask(/UNKNOWN/i, 'owner-forget');
    console.log(
      'Verified the complete owner DM, edit, cross-bot inheritance and forget flow for',
      key
    );
    return;
  }
  if (mode === 'contacts') {
    const self = await get('contacts/v1/self');
    expect(self['bot-info']).toBeUndefined();
    expect(self['bot-liveness']).toBeUndefined();
    const claims = self.bots?.value ?? [];
    const moons = await get('harness/v1/bots/ids');
    // Narrow navigation keeps earlier profiles mounted behind this one.
    const current = tid('UserProfileScreen').last();
    const header = current.getByTestId('ProfileName');
    const suggestions = new Set(await get('groups-ui/suggested-contacts'));
    // The fixture has no manually suggested bots or pals. A long DM
    // history alone must not suggest adding a retired bot again.
    expect(claims.filter((c) => suggestions.has(c.value))).toEqual([]);
    for (const name of ['Scout', 'Quill']) {
      const moon = await id(name);
      const [baseProfile] = await get('contacts/v1/book/' + moon);
      expect(baseProfile.nickname.value).toBe(name);
      await page.goto(base + '/apps/groups/contacts', {
        waitUntil: 'domcontentloaded',
      });
      await tid('ContactsAddButton').waitFor({ timeout: 36000 });
      const contact = tid('ContactListItem').filter({
        has: page.getByText(name, { exact: true }),
      });
      await expect(contact).toContainText('Bot', { timeout: 13000 });
      await contact.click();
      await current.getByTestId('VirtualBotSettingsButton').waitFor();
      await current.getByTestId('ProfileOwnerCard').waitFor();
      expect(page.url()).toContain(moon);
      await expect(header.getByTestId('ProfileBotTag')).toBeVisible();
      await current.getByTestId('ProfileOwnerCard').click();
      await current.getByTestId('ProfileTlonbotCard').waitFor();
      await expect(header).toBeVisible();
      await expect(header.getByTestId('ProfileBotTag')).toHaveCount(0);
      await expect(current.getByTestId('ProfileBotStatus')).toHaveCount(0);
      for (const botId of moons) {
        await expect(current.getByTestId('ProfileBotRow-' + botId)).toHaveCount(
          1
        );
      }
      await shot('owner-profile');
      await current.getByTestId('ProfileBotRow-' + moon).click();
      await current.getByTestId('VirtualBotSettingsButton').waitFor();
      expect(page.url()).toContain(moon);
      await expect(header).toContainText(name);
      await expect(current.getByText('Node', { exact: true })).toHaveCount(0);
      if (baseProfile.bio?.value) {
        await expect(
          current.getByText(baseProfile.bio.value, { exact: true })
        ).toBeVisible();
      }
      await shot(name.toLowerCase() + '-profile');
      await current.getByTestId('ProfileMessageButton').click();
      await tid('MessageInput').waitFor();
      await tid('ChannelHeaderBotSettingsButton').waitFor();
      expect(page.url()).toContain('/dm/' + moon);
      console.log('Verified Contacts → profile → DM', name, moon);
    }
    return;
  }
  const newTestBot = async (prefix) => {
    const nickname = prefix + Math.random().toString(36).slice(2, 9);
    const initial = (await fleet()).bots;
    if (initial.some((row) => row.nickname === nickname))
      throw Error('Fixture name collision');
    await tid('CreatePlanetBot').click();
    await tid('BotEditor:nickname').fill(nickname);
    await tid('SaveBotEntry').click();
    await expect(tid('MessageInput')).toBeVisible({ timeout: 24000 });
    const moon = await id(nickname);
    if (
      !moon ||
      !moon.endsWith('-sampel-sampel') ||
      initial.some((row) => row.id === moon)
    )
      throw Error('Expected a new lab bot');
    await expect.poll(() => page.url()).toContain('/dm/' + moon);
    expect(await index(moon)).toHaveLength(0);
    await tid('ChannelHeaderBotSettingsButton').click();
    await expect(tid('EditPlanetBotProfile')).toContainText(nickname);
    console.log('Created and opened empty DM', nickname, moon);
    return moon;
  };
  const retireFromUI = async (added) => {
    await expect(tid('EditPlanetBotProfile')).toContainText(added);
    await tid('DeletePlanetBot').click();
    await page.getByText('Delete bot', { exact: true }).last().click();
    await expect
      .poll(async () => Boolean(await bot(added)), { timeout: 18000 })
      .toBe(false);
    await expect(tid('OwnerMemory')).toBeVisible();
    // Preserve the transcript. Hide only the retired fixture from the sidebar.
    if (
      !(added in ((await get('steward/v1/roster')).init ?? {})) &&
      (await index(added)).length
    ) {
      const res = await ctx.request.put(base + '/~/channel/ui-' + Date.now(), {
        data: [
          {
            action: 'poke',
            id: 1,
            ship: owner.slice(1),
            app: 'chat',
            mark: 'chat-dm-archive',
            json: added,
          },
        ],
      });
      if (!res.ok())
        throw Error('Could not archive the retired test conversation');
    }
    console.log('Retired', added);
  };
  if (mode === 'history') {
    const target = await newTestBot('Proof');
    await roster();
    const quill = await id('Quill');
    const key = 'review-' + String(Date.now()).slice(-5) + '.md';
    const first =
      '# Pilot walkthrough\n\nJules will meet the team on Thursday.\n\n- Open questions\n- Next steps';
    const second = '# Revised outline\n\nSee the handbook before Thursday.';
    const saveFile = async (value, n) => {
      await tid('BotEditor:body').fill(value);
      await tid('SaveBotEntry').click();
      await expect
        .poll(async () => (await bot(target)).fileHeads[key]?.revision)
        .toBe(n);
      expect((await bot(target)).files[key]).toBe(value);
      await tid('BotEntry:file:' + key).waitFor();
    };
    await select(target);
    await tid('BotPage:file').click();
    await tid('AddBotEntry:file').click();
    await tid('BotEditor:name').fill(key);
    await saveFile(first, '1');
    await tid('BotEntry:file:' + key).click();
    await saveFile(second, '2');
    await tid('BotEntry:file:' + key).click();
    await tid('BotFilePrevious').click();
    await expect(tid('BotFilePreview')).toHaveValue(first);
    await expect(tid('BotEditor:body')).toHaveValue(second);
    await expect(tid('BotFileVersion')).toContainText('Version 1 of 2');
    await shot('file-history');
    await tid('BotFileRestore').click();
    await expect(tid('BotEditor:body')).toHaveValue(first);
    expect((await bot(target)).files[key]).toBe(second);
    await tid('SaveBotEntry').click();
    await expect
      .poll(async () => (await bot(target)).fileHeads[key].revision)
      .toBe('3');
    const file = (await bot(target)).fileHeads[key];
    expect((await bot(target)).files[key]).toBe(first);
    expect(
      (await get('harness/v1/bots/' + target + '/files/' + file.id + '/2')).body
    ).toBe(second);
    expect((await bot(quill)).files[key]).toBeUndefined();
    console.log(
      'Saved versions 1 and 2. Previewed 1 and restored as 3 with both previous versions intact.'
    );
    await roster();
    await select(target);
    await retireFromUI(target);
    return;
  }
  if (mode === 'edit') {
    const target = await newTestBot('Proof');
    await roster();
    if (!target.endsWith('-sampel-sampel'))
      throw Error('Requires the disposable test moon');
    const quill = await id('Quill');
    const before = (await fleet()).global;
    const other = await bot(quill);
    const key = 'sample-' + String(Date.now()).slice(-8);
    const text = 'Use ' + key + ' when labeling proof copies.';
    await select(target);
    // Use an entirely new profile. Check both copies and reopen the
    // editor after a reload to avoid passing on stale local state.
    const bio = 'Editing test ' + key;
    for (const [original, next] of [
      ['', bio],
      [bio, ''],
    ]) {
      await tid('EditPlanetBotProfile').click();
      const input = tid('BotEditor:bio');
      await expect(input).toHaveValue(original);
      await input.fill(next);
      await tid('SaveBotEntry').click();
      await expect(input).toHaveCount(0, { timeout: 12000 });
      const [base] = await get('contacts/v1/book/' + target);
      const merged = await get('contacts/v1/contact/' + target);
      expect(base.bio?.value ?? '').toBe(next);
      expect(merged.bio?.value ?? '').toBe(next);
      await roster();
      await select(target);
    }
    console.log('Verified bot profile update and clearing in Contacts', target);
    await tid('BotPage:memory').click();
    await tid('AddBotEntry:memory').click();
    await tid('BotEditor:name').fill(key);
    await tid('BotEditor:body').fill(text);
    await tid('SaveBotEntry').click();
    await expect
      .poll(
        async () => (await bot(target)).memory.find((m) => m.name === key)?.body
      )
      .toBe(text);
    await expect(tid('BotEntry:memory:' + key)).toBeVisible();
    console.log('Saved a private fact via Settings on', target);
    await shot('private-fact');
    await roster();
    await select(target);
    await tid('PlanetBotSystemPrompts').click();
    await expect(tid(/^BotPromptFileRow:/)).toHaveCount(7);
    await tid('BotPromptFileRow:MEMORY.md').click();
    await tid('BotPromptFileEdit').click();
    await tid('BotSystemPromptEditor').fill(text);
    await tid('BotSystemPromptSave').click();
    await expect
      .poll(async () => (await bot(target)).prompts['MEMORY.md'])
      .toBe(text);
    await shot('saved-prompt');
    console.log('Saved MEMORY.md via the prompt editor');
    await roster();
    await select(target);
    await tid('BotPage:permissions').click();
    const toggle = tid('BotTool:calculate');
    const state = async () => (await bot(target)).tools.includes('calculate');
    const start = await state();
    for (const value of [!start, start]) {
      const control = toggle.getByRole('switch');
      if (await control.count()) await control.click();
      else await toggle.click();
      await expect.poll(state, { timeout: 7800 }).toBe(value);
      if (!value) await shot('tool-settings');
    }
    console.log('Disabled and restored calculator via Settings');
    const current = await bot(quill);
    expect(current.prompts).toEqual(other.prompts);
    expect(current.tools).toEqual(other.tools);
    expect(current.memory).toEqual(other.memory);
    expect((await fleet()).global).toEqual(before);
    console.log('Quill and owner memory unchanged');
    await roster();
    await select(target);
    await retireFromUI(target);
    return;
  }
  if (mode === 'exercise') {
    const scout = await id('Scout'),
      quill = await id('Quill');
    await select(scout);
    await tid('MessagePlanetBot').click();
    await send(
      scout,
      'Who leads the Lantern walkthrough, and what day is it? One line, please.',
      /Jules/i,
      'scout-live'
    );
    await roster();
    await select(quill);
    const note = (await bot(quill)).grants.find((source) =>
      source.startsWith('notes/')
    );
    if (!note) throw Error('Grant the test notebook entry to Quill first');
    await tid('BotPage:sources').click();
    await tid('ChatAbout:' + note).waitFor();
    await shot('sources');
    await tid('ChatAbout:' + note).click();
    await expect.poll(async () => (await bot(quill)).focus).toBe(note);
    await send(
      quill,
      'Write a single line naming the Cedar River mascot and Wednesday gathering time.',
      /puffin/i,
      'quill-note'
    );
    await tid('ChannelHeaderBotSettingsButton').click();
    await tid('ReturnToMainDm').click();
    await expect.poll(async () => (await bot(quill)).focus).toBe('');
    await send(
      quill,
      'What pilot report format do I prefer? If you know it give only the two words.',
      /copper triangle/i,
      'quill-live'
    );
    await tid('ChannelHeaderBotSettingsButton').click();
    await tid('BotPage:global').click();
    await expect(tid(/^BotEntry:global:/).first()).toBeVisible();
    await shot('owner-memory');
    return;
  }
  if (mode === 'create') {
    const before = (await fleet()).global;
    if (!before.length) throw Error('Need the demo owner preference');
    const added = await newTestBot('Paper');
    if ((await bot(added)).memory.length)
      throw Error('Expected empty bot memory');
    await tid('MessagePlanetBot').click();
    await send(
      added,
      'What is my preferred pilot report format? Answer with only the two words.',
      /copper triangle/i,
      'first-turn'
    );
    await tid('ChannelHeaderBotSettingsButton').click();
    await retireFromUI(added);
    expect((await fleet()).global).toEqual(before);
    console.log('Retired', added, 'and preserved the global knowledge base');
  }
}
