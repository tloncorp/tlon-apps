// @vitest-environment jsdom
import { clearMocks, mockIPC, mockWindows } from '@tauri-apps/api/mocks';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { DesktopTitleBarContext } from '@tloncorp/app/navigation/desktop/titleBar';
import { createElement, useContext } from 'react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

import { DesktopWindow } from './DesktopWindow';

vi.mock('@tloncorp/shared', () => ({
  createDevLogger: () => ({ trackError: vi.fn() }),
}));
vi.mock('@tloncorp/ui', () => ({ DESKTOP_SIDEBAR_WIDTH: 325 }));
vi.mock('tamagui', () => ({}));
vi.mock('@tloncorp/app/ui', () => ({
  ContactAvatar: () => null,
  Icon: { Graphic: () => null },
}));
vi.mock('@tloncorp/app/features/top/CreateChatSheet', () => ({
  CreateChatSheet: () => null,
}));

const ipc = vi.fn();
beforeEach(() => {
  mockWindows('main');
  mockIPC(ipc, { shouldMockEvents: true });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  clearMocks();
  ipc.mockReset();
});

test('macOS uses the native window buttons and Updates menu', () => {
  vi.spyOn(navigator, 'platform', 'get').mockReturnValue('MacIntel');
  render(createElement(DesktopWindow));
  const bar = screen.getByRole('banner');
  expect(bar.dataset.mac).toBe('true');
  expect(bar.querySelector('button')).toBeNull();
  expect(bar.textContent).toBe('');
});

test('the window can be closed and updates opened before sign-in', () => {
  render(createElement(DesktopWindow));
  fireEvent.click(screen.getByLabelText('Updates'));
  expect(ipc).toHaveBeenCalledWith(
    'show_updates_menu',
    expect.objectContaining({ x: 0, y: 4 })
  );
  fireEvent.click(screen.getByLabelText('Close'));
  expect(ipc).toHaveBeenCalledWith('plugin:window|close', { label: 'main' });
});

test('drawer controls move into the title bar and leave with the drawer', () => {
  const onSelectTab = vi.fn();
  const onSearch = vi.fn();
  const onQuickJump = vi.fn();
  function Drawer() {
    const bar = useContext(DesktopTitleBarContext)!;
    return createElement(bar.Navigation, {
      activeTab: 'Messages',
      userId: '~zod',
      botUnread: false,
      activityUnread: true,
      onSelectTab,
      onSearch,
      onQuickJump,
      onInvite: vi.fn(),
    });
  }
  const view = render(
    createElement(DesktopWindow, null, createElement(Drawer))
  );
  expect(screen.getByLabelText('Messages').getAttribute('aria-current')).toBe(
    'page'
  );
  fireEvent.click(screen.getByLabelText('Activity'));
  expect(onSelectTab).toHaveBeenCalledWith('Activity');
  fireEvent.click(screen.getByTestId('HomeSearchTrigger'));
  fireEvent.click(screen.getByLabelText('Quick jump'));
  expect(onSearch).toHaveBeenCalledTimes(1);
  expect(onQuickJump).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByLabelText('Hide sidebar'));
  expect(
    screen.getByLabelText('Show sidebar').getAttribute('aria-expanded')
  ).toBe('false');
  view.rerender(createElement(DesktopWindow));
  expect(screen.queryByLabelText('Main navigation')).toBeNull();
  expect(screen.getByLabelText('Close')).toBeTruthy();
});
