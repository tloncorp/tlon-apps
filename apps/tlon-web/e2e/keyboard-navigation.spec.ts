import { expect } from '@playwright/test';

import * as helpers from './helpers';
import { test } from './test-fixtures';

test('dialogs contain Tab, return focus and leave the profile draft alone', async ({
  zodPage: page,
}) => {
  const start = page.getByRole('button', { name: 'Start a conversation' });
  await start.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Start a conversation' });
  const close = dialog.getByRole('button', { name: 'Close' });
  await expect(close).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(
    dialog.getByRole('button', { name: /Join a workspace/ })
  ).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(close).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(start).toBeFocused();

  await page
    .getByRole('button', { name: 'Contacts', exact: true })
    .press('Space');
  await page.getByRole('button', { name: 'Edit', exact: true }).press('Enter');
  const nickname = page.getByRole('textbox', { name: 'Nickname' });
  await nickname.fill('Profile draft');
  await page.keyboard.press('Control+k');
  const search = page.getByRole('dialog', { name: 'Search conversations' });
  await expect(search.getByRole('textbox')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(search.getByRole('button', { name: 'Close' })).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(search.getByRole('textbox')).toBeFocused();
  await page.keyboard.type('search text');
  await page.keyboard.press('Escape');
  await expect(nickname).toBeFocused();
  await expect(nickname).toHaveValue('Profile draft');
  await expect(
    page.getByRole('button', { name: 'Save', exact: true })
  ).toHaveAttribute('tabindex', '0');

  const colors = page.getByRole('radiogroup', { name: 'Avatar color' });
  const selected = colors.locator('[role=radio][tabindex="0"]');
  const original = await selected.getAttribute('aria-label');
  await selected.press('ArrowRight');
  await expect(selected).toBeFocused();
  await expect(selected).not.toHaveAttribute('aria-label', original!);
  await expect(selected).toHaveAttribute('aria-checked', 'true');
});

test('the last conversation and search hints fit in a short window', async ({
  zodPage: page,
}) => {
  await helpers.createGroup(page);
  for (const name of ['Match one', 'Match two', 'Match three', 'Match four']) {
    await page.getByTestId('edit-channels').click();
    await helpers.createChannel(page, name);
    await expect(page.getByTestId(`ChannelListItem-${name}`)).toBeVisible();
  }
  await page.getByTestId('MessagesNavIcon').click();
  const originalSize = page.viewportSize()!;
  try {
    await page.setViewportSize({ width: 915, height: 360 });
    await page.keyboard.press('Control+k');
    const dialog = page.getByRole('dialog', { name: 'Search conversations' });
    await dialog.getByRole('textbox').fill('Match ');
    const rows = dialog.getByTestId(/^ChannelListItem-Match /);
    await expect(rows).toHaveCount(4);
    await expect(dialog.getByRole('textbox')).toBeFocused();
    await expect(rows.first()).toBeInViewport({ ratio: 0.95 });
    for (let i = 0; i < 3; i++) {
      await page.keyboard.press('ArrowDown');
    }
    await expect(rows.last()).toBeInViewport({ ratio: 0.95 });
    await expect(dialog.getByText('to close')).toBeInViewport({ ratio: 1 });
    await page.keyboard.press('Escape');
    await expect(dialog).not.toBeVisible();
  } finally {
    await page.setViewportSize(originalSize);
  }
});

test('appearance has a named switch and one tab stop per choice group', async ({
  zodPage: page,
}) => {
  await page
    .getByRole('button', { name: 'Settings', exact: true })
    .press('Space');
  await page.getByText('Appearance', { exact: true }).first().click();
  const showDeleted = page.getByRole('switch', {
    name: 'Show deleted messages',
  });
  await expect(showDeleted).toBeVisible();
  const wasChecked = await showDeleted.isChecked();
  await showDeleted.press('Space');
  await expect(showDeleted).toBeChecked({ checked: !wasChecked });
  await showDeleted.press('Space');
  await expect(showDeleted).toBeChecked({ checked: wasChecked });
  const group = page.getByRole('radiogroup', { name: 'Theme' });
  const selected = group.locator('[role=radio][tabindex="0"]');
  await expect(selected).toHaveCount(1);
  const original = await selected.getAttribute('data-testid');
  try {
    await selected.press('ArrowDown');
    await expect(selected).toBeFocused();
    await expect(selected).not.toHaveAttribute('data-testid', original!);
    await expect(selected).toHaveAttribute('aria-checked', 'true');
  } finally {
    await page.getByTestId(original!).press('Space');
  }
});

test('a chat can be sent, managed and opened as a thread without a pointer', async ({
  zodPage: page,
}) => {
  await helpers.createGroup(page);
  const text =
    'The volunteer orientation will start at 4:30 pm. 📌 See you there.';
  await page.getByRole('textbox', { name: 'Message', exact: true }).fill(text);
  const send = page.getByRole('button', { name: 'Send message' });
  await expect(send).toBeEnabled();
  await send.press('Space');
  const menu = page.getByRole('button', {
    name: 'Message actions',
    exact: true,
  });
  await menu.press('Enter');
  const actions = page.getByRole('dialog', { name: 'Message actions' });
  await expect(
    actions.getByRole('button', { name: 'Edit message' })
  ).toHaveAttribute('tabindex', '0');
  await expect(
    actions.getByRole('button', { name: 'Delete message' })
  ).toHaveAttribute('tabindex', '0');
  await page.keyboard.press('Escape');
  await expect(menu).toBeFocused();
  await page.keyboard.press('Space');
  await actions
    .getByRole('button', { name: 'Reply', exact: true })
    .press('Enter');
  await expect(page.getByText(/Post in .*📌 See you there\./)).toBeVisible();
});

test('a gallery editor and post menu keep their names and focus', async ({
  zodPage: page,
}) => {
  await helpers.createGroup(page);
  await page.getByTestId('edit-channels').click();
  await helpers.createChannel(page, 'Designs', 'gallery');
  await page.getByTestId('ChannelListItem-Designs').click();
  await page.getByTestId('AddGalleryPost').press('Enter');
  const dialog = page.getByRole('dialog', { name: 'New gallery post' });
  await expect(
    dialog.getByRole('button', { name: 'Media or File' })
  ).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(
    dialog.getByRole('button', { name: 'Text', exact: true })
  ).toBeFocused();
  await page.keyboard.press('Space');
  const editor = page
    .frameLocator('iframe[title="Message editor"]')
    .getByRole('textbox', { name: 'Message' });
  await expect(editor).toHaveAttribute('aria-multiline', 'true');
  await expect(editor).toBeFocused();
  const text = 'Review this design';
  await page.keyboard.type(text);
  await expect(editor).toHaveText(text);
  const post = page.getByRole('button', { name: 'Post', exact: true });
  await expect(post).toBeEnabled();
  await post.press('Enter');
  await expect(page.getByTestId('GalleryPostContentPreview')).toContainText(
    text
  );
  const menu = page.getByRole('button', { name: 'Gallery post actions' });
  await menu.press('Space');
  await expect(
    page
      .getByRole('dialog', { name: 'Gallery post actions' })
      .getByRole('button', { name: 'Delete post' })
  ).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(menu).toBeFocused();
});

test('notebook search and the compact tree preserve the open draft', async ({
  zodPage: page,
}) => {
  await helpers.createGroup(page);
  await page.getByTestId('edit-channels').click();
  await helpers.createChannel(page, 'Ideas', 'notes');
  await page.getByTestId('ChannelListItem-Ideas').click();
  await page.getByTestId('NotesRootNewHeaderAction').click();
  await page.getByText('New note', { exact: true }).last().click();
  const body = page.getByTestId('NotesBodyInput');
  const draft = 'An idea for a shared garden 🌱';
  await body.fill(draft);
  await page.keyboard.press('Control+Shift+f');
  await expect(page.getByTestId('NotesSearchInput')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(body).toBeFocused();
  const originalSize = page.viewportSize()!;
  await page.setViewportSize({ width: 768, height: 840 });
  const tree = page.getByTestId('NotesShowTree');
  await expect(tree).toBeVisible();
  await expect
    .poll(async () => (await body.boundingBox())?.width)
    .toBeGreaterThan(300);
  await tree.press('Enter');
  // Only the tree is visible, but the editor remains mounted with its draft.
  const createPath = '**/notes/~/v1/notebooks/*/*/notes';
  await page.route(createPath, (route) =>
    route.request().method() === 'POST'
      ? route.fulfill({ status: 503, body: 'Notebook unavailable' })
      : route.continue()
  );
  await page.getByTestId('NotesRootNewHeaderAction').click();
  await page.getByText('New note', { exact: true }).last().click();
  const error = page
    .getByRole('alert')
    .filter({ hasText: 'Notebook unavailable' });
  await expect(error).toBeVisible();
  await page.unroute(createPath);
  await page.getByText('Untitled', { exact: true }).first().click();
  await expect(body).toHaveValue(draft);
  await page.setViewportSize(originalSize);
  await expect(tree).toBeHidden();
  await expect(body).toHaveValue(draft);
});

test('channels can be moved with buttons and a keyboard drag', async ({
  zodPage: page,
}) => {
  await helpers.createGroup(page);
  await page.getByTestId('edit-channels').click();
  await helpers.createChannel(page, 'Second');
  await page.getByTestId('edit-channels').click();
  await page.getByText('Sort', { exact: true }).click();
  await page.getByRole('button', { name: 'Move Second down' }).press('Enter');
  await expect(page.getByTestId('ChannelItem-Second-1')).toBeVisible();
  const handle = page.getByRole('button', { name: 'Reorder Second' });
  await handle.press('Space');
  await expect(handle).toHaveAttribute('aria-pressed', 'true');
  await expect(
    page.getByRole('status').filter({ hasText: 'Picked up Second' })
  ).toHaveCount(1);
  // dnd-kit attaches its keydown listener in the next task after pickup.
  await page.evaluate(
    () => new Promise<void>((resolve) => setTimeout(resolve, 0))
  );
  await page.keyboard.press('ArrowUp');
  await expect(
    page.getByRole('status').filter({ hasText: 'Moving Second over General' })
  ).toHaveCount(1);
  await page.keyboard.press('Space');
  await expect(page.getByTestId('ChannelItem-Second-0')).toBeVisible();
  await page.getByText('Done', { exact: true }).click();
});
