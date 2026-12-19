import { expect, test } from '@playwright/test';

// This suite needs a local, already authenticated fake planet with the
// %harness desk and at least two virtual bots. Run with --no-deps to leave
// standard Rube ships alone. Never record private memory or prompt contents.
const url = process.env.TLON_NATIVE_BOTS_URL;
const storageState = process.env.TLON_NATIVE_BOTS_STORAGE_STATE;
test.use({ storageState, trace: 'off', screenshot: 'off', video: 'off' });
test.skip(
  !url || !storageState,
  'Requires a dedicated native-bots fake planet'
);

for (const width of [1280, 390]) {
  test(`the planet picker stages and cancels a provider and model at ${width}px`, async ({
    page,
  }) => {
    const target = new URL(url!);
    expect(['localhost', '127.0.0.1', '[::1]']).toContain(target.hostname);
    await page.setViewportSize({ width, height: 850 });
    await page.goto(new URL('/apps/groups/settings/bots', target).href);
    await page
      .getByTestId(/^PlanetBotRow:/)
      .first()
      .click();
    const edit = page.getByTestId('EditPlanetBotModel');
    await expect(edit).toContainText('Default model');
    await edit.click();
    const provider = page.getByTestId('PlanetModelProvider');
    await expect(provider).toBeVisible();
    const saved = await provider.innerText();
    const save = page.getByTestId('SaveBotEntry');
    const field = page.getByRole('combobox', { name: 'Model' });
    const retry = page.getByTestId('RetryPlanetModels');
    const setup = page.getByTestId('PlanetProviderSetup');
    const ready = field
      .or(retry)
      .or(setup)
      .or(page.getByText('Choose another provider'))
      .or(page.getByText('Tlon manages this model and its fallbacks.'));
    await expect(ready).toBeVisible({ timeout: 25_000 });
    await expect(save).toHaveAttribute('aria-disabled', 'true');
    if (await retry.isVisible()) {
      await page.getByTestId('EnterPlanetModel').click();
      await page.getByTestId('BotEditor:model').fill('unsaved-id');
      await expect(save).not.toHaveAttribute('aria-disabled', 'true');
    } else if (await field.isVisible()) {
      await field.click();
      const choices = page.getByRole('option');
      await expect(choices.first()).toBeVisible();
      await field.fill('no-model-should-match-this-query');
      await expect(page.getByText('No models match your search')).toBeVisible();
      await page.getByRole('button', { name: 'Clear search' }).click();
      const other = page.getByRole('option', { selected: false }).first();
      if (await other.count()) {
        await other.click();
        await expect(save).not.toHaveAttribute('aria-disabled', 'true');
      } else {
        await field.press('Escape');
      }
    }
    await provider.click();
    const option = (name: string) => page.getByTestId(`PlanetProvider:${name}`);
    for (const id of [
      'openai-device',
      'claude-code',
      'xai-device',
      'openai',
      'anthropic',
      'openrouter',
      'xai',
    ]) {
      await expect(option(id)).toBeVisible();
    }
    const alternate = saved.includes('OpenRouter') ? 'anthropic' : 'openrouter';
    await option(alternate).click();
    await expect(provider).not.toHaveText(saved);
    await expect(ready).toBeVisible({ timeout: 25_000 });
    if (await setup.isVisible()) {
      await expect(save).toHaveAttribute('aria-disabled', 'true');
      const key = page.getByTestId('PlanetProviderSecret');
      await expect(key).toHaveAttribute('type', 'password');
      await key.fill('unsent');
      await provider.click();
      await option('claude-code').click();
      await expect(ready).toBeVisible({ timeout: 25_000 });
      await expect(key).toHaveCount(0);
      if (await setup.isVisible()) {
        await expect(
          page.getByTestId('PlanetClaudeInstructions')
        ).toBeVisible();
      }
      await provider.click();
      await option(alternate).click();
      await expect(key).toHaveValue('');
    }
    await page.getByTestId('HeaderBackButton').last().click();
    await edit.click();
    await expect(provider).toHaveText(saved);
    await expect(ready).toBeVisible({ timeout: 25_000 });
    await expect(save).toHaveAttribute('aria-disabled', 'true');
  });

  test(`a new bot can choose a provider without losing its name at ${width}px`, async ({
    page,
  }) => {
    const target = new URL(url!);
    expect(['localhost', '127.0.0.1', '[::1]']).toContain(target.hostname);
    await page.setViewportSize({ width, height: 850 });
    await page.goto(new URL('/apps/groups/settings/bots', target).href);
    const add = page.getByTestId('CreatePlanetBot');
    await add.click();
    const name = page.getByTestId('BotEditor:nickname');
    await name.fill('Unsubmitted name');
    const provider = page.getByTestId('PlanetModelProvider');
    await provider.click();
    await page.getByTestId('PlanetProvider:xai-device').click();
    await expect(provider).toContainText('Grok');
    await expect(name).toHaveValue('Unsubmitted name');
    await page.getByTestId('HeaderBackButton').last().click();
    await expect(add).toBeVisible();
  });

  test(`owner and bot connections share a private, cancelable MCP editor at ${width}px`, async ({
    page,
  }) => {
    const target = new URL(url!);
    expect(['localhost', '127.0.0.1', '[::1]']).toContain(target.hostname);
    await page.setViewportSize({ width, height: 850 });
    await page.goto(new URL('/apps/groups/settings/bots', target).href);
    const ownerConnections = page.getByTestId('OwnerConnections');
    const add = page.getByTestId('AddPlanetServer');
    const back = page.getByTestId('HeaderBackButton').last();
    await ownerConnections.click();
    await add.click();
    const save = page.getByTestId('SavePlanetServer');
    const token = page.getByTestId('ServiceField:token');
    const address = page.getByTestId('ServiceField:url');
    await page.getByTestId('ServiceField:name').fill('Unsaved server');
    await address.fill('http://example.org/mcp');
    await expect(save).toHaveAttribute('aria-disabled', 'true');
    await address.fill('https://example.org/mcp');
    await expect(token).toHaveAttribute('type', 'password');
    await token.fill('unsent');
    await expect(save).not.toHaveAttribute('aria-disabled', 'true');
    await back.click();
    await expect(add).toBeVisible();
    await back.click();
    await expect(ownerConnections).toBeVisible();
    await page
      .getByTestId(/^PlanetBotRow:/)
      .first()
      .click();
    await page.getByTestId('BotPage:connections').click();
    await add.click();
    await expect(token).toHaveValue('');
    await expect(address).toHaveValue('');
    await back.click();
    await expect(add).toBeVisible();
  });

  test(`bot settings and prompts open for the selected DM at ${width}px`, async ({
    page,
  }) => {
    const target = new URL(url!);
    expect(['localhost', '127.0.0.1', '[::1]']).toContain(target.hostname);
    await page.setViewportSize({ width, height: 850 });
    await page.goto(new URL('/apps/groups/settings', target).href);
    await page.getByTestId('SettingsPlanetBotsRow').click();
    await expect(page.getByTestId('OwnerMemory')).toBeVisible();
    const rows = page.getByTestId(/^PlanetBotRow:/);
    await expect(rows.nth(1)).toBeVisible();
    const row = rows.first();
    const ship = (await row.getAttribute('data-testid'))!.split(':')[1];
    expect(ship).toMatch(/^~[a-z-]+$/);
    await row.click();
    await expect(page.getByTestId('EditPlanetBotProfile')).toContainText(ship);
    await page.getByTestId('MessagePlanetBot').click();
    await page.getByTestId('ChannelHeaderBotSettingsButton').click();
    await expect(page.getByTestId('EditPlanetBotProfile')).toContainText(ship);
    await expect(page.getByTestId('BotPage:global')).toBeVisible();
    await expect(page.getByTestId('BotPage:memory')).toBeVisible();
    await page.getByTestId('PlanetBotSystemPrompts').click();
    await expect(page.getByTestId(/^BotPromptFileRow:/)).toHaveCount(7);
    await page.getByTestId('BotPromptFileRow:MEMORY.md').click();
    await page.getByTestId('BotPromptFileEdit').click();
    await expect(page.getByTestId('BotSystemPromptEditor')).toBeVisible();
  });
}
