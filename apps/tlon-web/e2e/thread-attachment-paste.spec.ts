import { expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import * as helpers from './helpers';
import { test } from './test-fixtures';

test('pasting images in a thread leaves the channel composer empty', async ({
  zodPage: page,
}) => {
  test.skip(
    !process.env.E2E_S3_ENDPOINT ||
      !process.env.E2E_S3_ACCESS_KEY_ID ||
      !process.env.E2E_S3_SECRET_ACCESS_KEY ||
      !process.env.E2E_S3_BUCKET_NAME,
    'Requires upload storage on the test ship to send image replies'
  );
  await helpers.createGroup(page);
  const message = page.getByRole('textbox', { name: 'Message', exact: true });
  const add = page.getByRole('button', { name: 'Add attachment' });
  const send = page.getByRole('button', { name: 'Send message' });
  await message.fill('Parent for clipboard test');
  await message.press('Shift+Tab');
  await expect(add).toBeFocused();
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    add.press('Enter'),
  ]);
  await chooser.setFiles([]);
  await message.focus();
  await message.press('Tab');
  await expect(send).toBeFocused();
  await send.press('Space');
  await expect(
    page.getByText('Parent for clipboard test', { exact: true }).first()
  ).toBeVisible();
  await helpers.startThread(page, 'Parent for clipboard test');

  const reply = page.getByPlaceholder('Reply', { exact: true });
  await expect(reply).toBeVisible();
  const jpeg = readFileSync(
    join(__dirname, 'assets', 'test-group-icon.jpg')
  ).toString('base64');
  await reply.evaluate((input, bytes) => {
    const data = Uint8Array.from(atob(bytes), (c) => c.charCodeAt(0));
    const items = new DataTransfer();
    items.items.add(new File([data], 'one.jpg', { type: 'image/jpeg' }));
    items.items.add(new File([data], 'two.jpg', { type: 'image/jpeg' }));
    input.dispatchEvent(
      new ClipboardEvent('paste', { clipboardData: items, bubbles: true })
    );
  }, jpeg);

  const remove = page.getByRole('button', { name: 'Remove attachment' });
  await expect(remove).toHaveCount(2);
  await reply.fill('Two images in this thread');
  await reply.press('Enter');
  await expect(reply).toHaveValue('');
  await expect(remove).toHaveCount(0);
  await expect(
    page.getByText('Two images in this thread', { exact: true }).last()
  ).toBeVisible();
  await helpers.navigateBack(page);
  await expect(page.getByPlaceholder('Message', { exact: true })).toHaveValue(
    ''
  );
  await expect(remove).toHaveCount(0);
  await expect(send).toBeDisabled();
});
