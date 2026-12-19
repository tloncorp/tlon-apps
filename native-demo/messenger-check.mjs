// Transient browser acceptance test only. The production bundle is served by Eyre.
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
const mode = process.argv[2] || 'inspect';
const width = Number(process.argv[3] || '1280');
const browser = await chromium.launch({ headless: true });
const ctx = await browser.newContext({
  viewport: { width, height: 850 },
  acceptDownloads: false,
});
const page = await ctx.newPage();
const tid = (id) => page.getByTestId(id);
const shot = async (label) =>
  await page.screenshot({ path: join(evidence, label + '-' + width + '.png') });
const diagnostics = [];
const report = (message) => {
  if (
    /(token|cookie|authorization|urbauth|password|\/~\/login|[a-zA-Z0-9_]{64})/i.test(
      message
    )
  )
    return;
  if (diagnostics.length < 15 && !diagnostics.includes(message)) {
    diagnostics.push(message);
    console.log(message.slice(0, 200));
  }
};
page.on('pageerror', (e) => report('Error ' + e.message));
page.on('console', (m) => {
  if (m.type() === 'error') report('Console ' + m.text());
});
page.on('response', (r) => {
  if (!r.ok() && r.status() >= 400)
    report('HTTP ' + r.status() + ' ' + new URL(r.url()).pathname);
});
try {
  await signIn(ctx);
  page.setDefaultTimeout(21000);
  await page.goto(base + '/apps/groups/settings', {
    waitUntil: 'domcontentloaded',
  });
  await tid('SettingsPlanetBotsRow').waitFor({
    state: 'visible',
    timeout: 40000,
  });
  await tid('SettingsPlanetBotsRow').click();
  await tid('OwnerMemory').waitFor({ state: 'visible' });
  const rows = tid(/^PlanetBotRow:/);
  await rows.nth(1).waitFor({ state: 'visible' });
  console.log('bots', await rows.allTextContents());
  await shot('my-bots');
  if (
    ['exercise', 'create', 'edit', 'history', 'owner', 'contacts'].includes(
      mode
    )
  ) {
    const { exercise } = await import('./live-ui.mjs');
    await exercise({ base, ctx, page, tid, rows, shot, mode });
  } else {
    const row = rows.filter({ hasText: 'Scout' }).first();
    const moon = (await row.getAttribute('data-testid')).split(':')[1];
    await row.click();
    await expect(tid('EditPlanetBotProfile')).toContainText(moon);
    await shot('scout-settings');
    await tid('MessagePlanetBot').click();
    await tid('ChannelHeaderBotSettingsButton').waitFor({ state: 'visible' });
    await shot('scout-dm');
    console.log('DM', new URL(page.url()).pathname);
    await tid('ChannelHeaderBotSettingsButton').click();
    await expect(tid('EditPlanetBotProfile')).toContainText(moon);
    await expect(tid('BotPage:global')).toBeVisible();
    await expect(tid('BotPage:memory')).toBeVisible();
    await tid('PlanetBotSystemPrompts').click();
    await expect(tid(/^BotPromptFileRow:/)).toHaveCount(7);
    await shot('prompts');
    await tid('BotPromptFileRow:MEMORY.md').click();
    await tid('BotPromptFileEdit').click();
    await tid('BotSystemPromptEditor').waitFor({ state: 'visible' });
  }
  console.log('PASS', width);
} catch (e) {
  console.log('FAIL', e.message.slice(0, 460));
  console.log('URL', new URL(page.url()).pathname);
  console.log('Screen', (await page.locator('body').innerText()).slice(0, 720));
  console.log(
    'Targets',
    (
      await page
        .locator('[data-testid]')
        .evaluateAll((els) => els.map((e) => e.dataset.testid))
    ).slice(-42)
  );
  await shot('error');
  process.exitCode = 1;
} finally {
  await browser.close();
}
