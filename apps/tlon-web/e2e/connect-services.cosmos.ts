import { expect, test } from '@playwright/test';

// From apps/tlon-web: pnpm exec playwright test -c playwright.cosmos.config.ts
test('clearing a service search keeps focus and connected accounts', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('link', { name: /^FirstRun\b/ }).click();
  await page.getByRole('link', { name: '7 All services' }).click();
  await page
    .getByTitle('After connecting', { exact: true })
    .locator('..')
    .getByRole('button')
    .click();

  const screen = page.frameLocator('iframe');
  const search = screen.getByRole('textbox', {
    name: 'Search available services',
  });
  const connected = screen.getByText('Google Calendar', { exact: true });
  const airtable = screen.getByText('Airtable', { exact: true });
  const drive = screen.getByText('Google Drive', { exact: true });
  const clear = screen.getByRole('button', { name: 'Clear search' });

  await expect(screen.getByText('Connected', { exact: true })).toBeVisible();
  await search.fill('no-such-service');
  await expect(screen.getByText('No matching services')).toBeVisible();
  await expect(connected).toBeVisible();
  await expect(airtable).toBeHidden();

  await clear.click();
  await expect(search).toBeFocused();
  await page.keyboard.type('AiR');
  await expect(search).toHaveValue('AiR');
  await expect(airtable).toBeVisible();
  await expect(drive).toBeHidden();
  await expect(connected).toBeVisible();

  await clear.click();
  await expect(search).toHaveValue('');
  await expect(drive).toBeVisible();
});
