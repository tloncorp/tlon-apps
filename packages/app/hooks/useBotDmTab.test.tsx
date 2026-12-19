import React from 'react';
import { act, create } from 'react-test-renderer';
import { afterEach, expect, it, vi } from 'vitest';

import { useVirtualBotDmLink } from './useBotDmTab';

const local = vi.hoisted(() => ({
  ids: vi.fn<[string, boolean], string[] | undefined>(),
  upsert: vi.fn(async () => undefined),
}));
vi.mock('@tloncorp/shared/store', () => ({
  useVirtualBotIds: local.ids,
  upsertDmChannel: local.upsert,
}));
vi.mock('@tloncorp/shared', () => ({ createDevLogger: () => ({}) }));
vi.mock('@tloncorp/api/client', () => ({
  isDmChannelId: (id: string) => id.startsWith('~'),
}));
vi.mock('./useCurrentUser', () => ({ useCurrentUserId: () => '~zod' }));

function Link({ id, owner = '~zod' }: { id: string | null; owner?: string }) {
  useVirtualBotDmLink(owner, id);
  return null;
}

afterEach(() => {
  vi.resetAllMocks();
});

it('opens an empty virtual DM once the owner roster arrives without sending anything', () => {
  let view!: ReturnType<typeof create>;
  act(() => {
    view = create(<Link id="~moon" />);
  });
  expect(local.ids).toHaveBeenCalledWith('~zod', true);
  expect(local.upsert).not.toHaveBeenCalled();
  local.ids.mockReturnValue(['~moon']);
  act(() => view.update(<Link id="~moon" />));
  local.ids.mockReturnValue(['~second', '~moon']);
  act(() => view.update(<Link id="~moon" />));
  expect(local.upsert).toHaveBeenCalledTimes(1);
  expect(local.upsert).toHaveBeenCalledWith({ participants: ['~moon'] });
  act(() => view.unmount());
});

it('skips existing channels, groups, other contacts and a roster from another account', () => {
  local.ids.mockImplementation((owner, enabled) =>
    owner === '~zod' && enabled ? ['~moon'] : undefined
  );
  let view!: ReturnType<typeof create>;
  act(() => {
    view = create(<Link id={null} />);
  });
  expect(local.ids).toHaveBeenLastCalledWith('~zod', false);
  act(() => view.update(<Link id="chat/~zod/lab" />));
  expect(local.ids).toHaveBeenLastCalledWith('~zod', false);
  act(() => view.update(<Link id="~external" />));
  act(() => view.update(<Link id="~moon" owner="~nec" />));
  expect(local.ids).toHaveBeenLastCalledWith('~nec', true);
  expect(local.upsert).not.toHaveBeenCalled();
  act(() => view.unmount());
});

it('ignores a late roster after the owner leaves the empty DM', () => {
  let view!: ReturnType<typeof create>;
  act(() => {
    view = create(<Link id="~moon" />);
  });
  local.ids.mockReturnValue(['~moon', '~second']);
  act(() => view.update(<Link id={null} />));
  expect(local.upsert).not.toHaveBeenCalled();
  act(() => view.update(<Link id="~second" />));
  expect(local.upsert).toHaveBeenCalledTimes(1);
  expect(local.upsert).toHaveBeenCalledWith({ participants: ['~second'] });
  act(() => view.unmount());
});
