import type * as db from '@tloncorp/shared/db';
import React from 'react';
import { act, create } from 'react-test-renderer';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { setupReactTestEnvironment } from '../test/sheetTestUtils';
import { useMarkInvitesRead } from './useMarkInvitesRead';

const { markInvitesRead, appState } = vi.hoisted(() => ({
  markInvitesRead: vi.fn(() => Promise.resolve()),
  appState: {
    currentState: 'active',
    listeners: new Set<(state: string) => void>(),
    addEventListener(_type: 'change', listener: (state: string) => void) {
      this.listeners.add(listener);
      return { remove: () => this.listeners.delete(listener) };
    },
    set(state: string) {
      this.currentState = state;
      this.listeners.forEach((listener) => listener(state));
    },
  },
}));

vi.mock('react-native', () => ({ AppState: appState }));

vi.mock('@tloncorp/api', () => ({
  markInvitesRead,
  reportBackgroundFailure: () => () => {},
}));
vi.mock('@tloncorp/shared', () => ({ createDevLogger: () => ({}) }));
vi.mock('@tloncorp/shared/store', () => ({
  SyncPriority: { Medium: 1 },
  syncQueue: {
    add: (_name: string, _options: unknown, run: () => void) => run(),
  },
}));

type Props = Parameters<typeof useMarkInvitesRead>[0];

const list = (...chats: Partial<db.Chat>[]): Props['displayData'] => [
  { title: 'All', data: chats as db.Chat[] },
];
const group = (id: string, haveInvite: boolean) =>
  ({ type: 'group', id, group: { id, haveInvite } }) as db.Chat;
const workspace = group('mine', false);
const invitation = group('invited', true);
const messageRequest = { type: 'channel', isPending: true } as const;

function render(initial: Props) {
  function Probe(props: Props) {
    useMarkInvitesRead(props);
    return null;
  }
  let tree: ReturnType<typeof create>;
  act(() => {
    tree = create(<Probe {...initial} />);
  });
  return (next: Props) => act(() => tree.update(<Probe {...next} />));
}

setupReactTestEnvironment();

beforeEach(() => {
  vi.useFakeTimers();
  markInvitesRead.mockClear();
  appState.set('active');
});
afterEach(() => {
  vi.useRealTimers();
});

it('waits for the list to show an invitation', () => {
  const update = render({
    displayData: list(workspace, messageRequest),
    isVisible: true,
  });
  vi.advanceTimersByTime(5000);
  expect(markInvitesRead).not.toHaveBeenCalled();

  update({ displayData: list(workspace, invitation), isVisible: true });
  vi.advanceTimersByTime(1000);
  expect(markInvitesRead).toHaveBeenCalledTimes(1);
});

it('leaves invitations unread when the list goes away first', () => {
  const displayData = list(invitation);
  const update = render({ displayData, isVisible: true });
  vi.advanceTimersByTime(500);
  update({ displayData, isVisible: false });
  vi.advanceTimersByTime(5000);
  expect(markInvitesRead).not.toHaveBeenCalled();
});

it('leaves an invitation unread until the app is back in the foreground', () => {
  appState.set('background');
  render({ displayData: list(invitation), isVisible: true });
  vi.advanceTimersByTime(5000);
  expect(markInvitesRead).not.toHaveBeenCalled();

  appState.set('active');
  vi.advanceTimersByTime(1000);
  expect(markInvitesRead).toHaveBeenCalledTimes(1);
});

it('reads another invitation that arrives while the list stays open', () => {
  const update = render({ displayData: list(invitation), isVisible: true });
  vi.advanceTimersByTime(1000);
  expect(markInvitesRead).toHaveBeenCalledTimes(1);

  const another = group('another', true);
  update({ displayData: list(another, invitation), isVisible: true });
  vi.advanceTimersByTime(1000);
  expect(markInvitesRead).toHaveBeenCalledTimes(2);

  // The same invitations in another order are nothing new.
  update({ displayData: list(invitation, another), isVisible: true });
  vi.advanceTimersByTime(5000);
  expect(markInvitesRead).toHaveBeenCalledTimes(2);
});
