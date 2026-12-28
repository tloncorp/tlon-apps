// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { afterEach, expect, it, vi } from 'vitest';

import { useMessageMenu } from './HoverMessageActions';

vi.mock('tamagui', () => ({ isWeb: true }));
vi.mock('@tloncorp/shared/store', () => ({}));
vi.mock('@tloncorp/shared/logic', () => ({}));
vi.mock('@tloncorp/ui', () => ({}));
vi.mock('./EmojiToolbar', () => ({}));
vi.mock('./MessageActions', () => ({}));
vi.mock('../nativeMessageMenu', () => ({}));

function Message() {
  const { menu, onContextMenu } = useMessageMenu(true);
  return (
    <div onContextMenu={onContextMenu}>
      <span>Hello</span>
      <a href="/channel">Channel</a>
      <input aria-label="Edit" />
      {typeof menu === 'object' && (
        <output>
          {menu.x},{menu.y}
        </output>
      )}
    </div>
  );
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it('reserves the message menu for desktop right-clicks outside text selections, links and editors', () => {
  render(<Message />);
  const text = screen.getByText('Hello');
  expect(fireEvent.contextMenu(text)).toBe(true);

  vi.stubGlobal('isTauri', true);
  expect(fireEvent.contextMenu(screen.getByRole('link'))).toBe(true);
  expect(fireEvent.contextMenu(screen.getByRole('textbox'))).toBe(true);
  const selection = window.getSelection()!;
  selection.selectAllChildren(text);
  expect(fireEvent.contextMenu(text)).toBe(true);
  expect(screen.queryByRole('status')).toBeNull();

  selection.removeAllRanges();
  expect(fireEvent.contextMenu(text, { clientX: 37, clientY: 95 })).toBe(false);
  expect(screen.getByRole('status').textContent).toBe('37,95');
});
