import { describe, expect, it, vi } from 'vitest';

import { fetchGroupChanges, fetchInitData } from './discovery.js';

function createRuntime() {
  return {
    log: vi.fn(),
    error: vi.fn(),
    exit: vi.fn(),
  };
}

describe('channel discovery logging', () => {
  it('does not log routine successful discovery or pending invite counts', async () => {
    const runtime = createRuntime();
    const api = {
      scry: vi.fn().mockResolvedValue({
        groups: {
          '~zod/test': {
            channels: {
              'chat/~zod/general': { meta: { title: 'General' } },
            },
          },
        },
        foreigns: {
          '~nec/invited': {
            invites: [{ from: '~nec', valid: true }],
          },
        },
      }),
    };

    const result = await fetchInitData(api, runtime);

    expect(result.channels).toEqual(['chat/~zod/general']);
    expect(result.foreigns).toEqual({
      '~nec/invited': {
        invites: [{ from: '~nec', valid: true }],
      },
    });
    expect(runtime.log).not.toHaveBeenCalled();
    expect(runtime.error).not.toHaveBeenCalled();
  });

  it('keeps discovery failures observable at error level', async () => {
    const runtime = createRuntime();
    const api = {
      scry: vi.fn().mockRejectedValue(new Error('groups unavailable')),
    };

    const result = await fetchInitData(api, runtime);

    expect(result.channels).toEqual([]);
    expect(runtime.log).not.toHaveBeenCalled();
    expect(runtime.error).toHaveBeenCalledWith(
      '[tlon] Init data fetch failed: groups unavailable'
    );
  });

  it('forwards cancellation to the init scry', async () => {
    const runtime = createRuntime();
    const api = { scry: vi.fn().mockResolvedValue({}) };
    const controller = new AbortController();

    await fetchInitData(api, runtime, { signal: controller.signal });

    expect(api.scry).toHaveBeenCalledWith('/groups-ui/v7/init.json', {
      signal: controller.signal,
    });
  });

  it('rethrows cancellation from the init scry', async () => {
    const runtime = createRuntime();
    const controller = new AbortController();
    const reason = new DOMException('stopped', 'AbortError');
    const api = {
      scry: vi.fn().mockImplementation(async () => {
        controller.abort(reason);
        throw reason;
      }),
    };

    await expect(
      fetchInitData(api, runtime, { signal: controller.signal })
    ).rejects.toBe(reason);
    expect(runtime.error).not.toHaveBeenCalled();
  });

  it('seeds the bot roles per group from its seat and the admin roles', async () => {
    const runtime = createRuntime();
    // Literal v9 `group-ui` shape: desk/lib/groups-json.hoon `++ group-ui`
    // (seats, admins) and `++ seat` (roles, joined).
    const api = {
      scry: vi.fn().mockResolvedValue({
        groups: {
          '~zod/test': {
            meta: { title: 'Test' },
            seats: {
              '~zod': { roles: ['admin'], joined: 0 },
              '~bus': { roles: ['member', 'mod'], joined: 0 },
            },
            admins: ['admin'],
            channels: {
              'chat/~zod/general': { meta: { title: 'General' }, readers: [] },
            },
          },
          '~nec/other': {
            meta: { title: 'Other' },
            seats: { '~nec': { roles: [], joined: 0 } },
            admins: ['admin'],
            channels: {},
          },
        },
        foreigns: {},
      }),
    };

    const seeded = await fetchInitData(api, runtime, { botShip: '~bus' });
    expect(seeded.groupRoles.get('~zod/test')).toEqual({
      botSects: ['member', 'mod'],
      bloc: ['admin'],
    });
    // No seat in the group: roles stay unknown rather than empty.
    expect(seeded.groupRoles.has('~nec/other')).toBe(false);

    const unseeded = await fetchInitData(api, runtime);
    expect(unseeded.groupRoles.size).toBe(0);
    expect(runtime.error).not.toHaveBeenCalled();
  });

  it('reads the joined set from the %channels init without filtering discovery', async () => {
    const runtime = createRuntime();
    // Literal ui-init-7 shape: `channel.channels` is the %channels init,
    // keyed by nest (desk/mar/ui/init-7.hoon).
    const api = {
      scry: vi.fn().mockResolvedValue({
        groups: {
          '~zod/test': {
            channels: {
              'chat/~zod/general': { meta: { title: 'General' } },
              'chat/~zod/left': { meta: { title: 'Left' } },
            },
          },
        },
        channel: { channels: { 'chat/~zod/general': {} } },
      }),
    };

    const result = await fetchInitData(api, runtime);

    expect(result.joinedChannels).toEqual(new Set(['chat/~zod/general']));
    expect(result.channels).toEqual(['chat/~zod/general', 'chat/~zod/left']);
  });

  it.each([
    { case: 'missing', init: { groups: {} } },
    { case: 'malformed', init: { channel: { channels: ['chat/~zod/x'] } } },
    { case: 'null', init: { channel: { channels: null } } },
  ])('leaves the joined set unknown when it is $case', async ({ init }) => {
    const api = { scry: vi.fn().mockResolvedValue(init) };
    const result = await fetchInitData(api, createRuntime());
    expect(result.joinedChannels).toBeNull();
  });

  it('leaves the joined set unknown when the init scry fails', async () => {
    const api = { scry: vi.fn().mockRejectedValue(new Error('down')) };
    const result = await fetchInitData(api, createRuntime());
    expect(result.joinedChannels).toBeNull();
  });

  it('does not log successful incremental discovery but retains failures', async () => {
    const runtime = createRuntime();
    const api = { scry: vi.fn().mockResolvedValue({ changes: [] }) };

    await expect(fetchGroupChanges(api, runtime)).resolves.toEqual({
      changes: [],
    });
    expect(runtime.log).not.toHaveBeenCalled();

    api.scry.mockRejectedValueOnce(new Error('changes unavailable'));
    await expect(fetchGroupChanges(api, runtime)).resolves.toBeNull();
    expect(runtime.error).toHaveBeenCalledWith(
      '[tlon] Failed to fetch changes (falling back to full init): changes unavailable'
    );
  });

  it('loads workspace blobs from /groups/v3/groups.json with older-desk fallback', async () => {
    const runtime = createRuntime();
    const savedBlob = JSON.stringify({
      version: 2,
      mainChat: 'chat/~zod/general',
      pins: ['heap/~zod/photos'],
    });
    const api = {
      scry: vi.fn(async (path: string) => {
        if (path === '/groups-ui/v7/init.json') {
          return {
            groups: {
              '~zod/test': {
                meta: { title: 'Test' },
                channels: {
                  'chat/~zod/general': { meta: { title: 'General' } },
                  'heap/~zod/photos': { meta: { title: 'Photos' } },
                },
              },
            },
          };
        }
        if (path === '/groups/v3/groups.json') {
          return { '~zod/test': { blob: savedBlob } };
        }
        throw new Error(`unexpected path ${path}`);
      }),
    };

    const result = await fetchInitData(api, runtime, { botShip: '~zod' });
    expect(result.groupContexts.get('~zod/test')?.blob).toBe(savedBlob);

    const legacyApi = {
      scry: vi.fn(async (path: string) => {
        if (path === '/groups-ui/v7/init.json') {
          return {
            groups: {
              '~zod/test': {
                meta: { title: 'Test' },
                channels: {
                  'chat/~zod/general': { meta: { title: 'General' } },
                },
              },
            },
          };
        }
        throw new Error('404');
      }),
    };
    const legacyResult = await fetchInitData(legacyApi, runtime, {
      botShip: '~zod',
    });
    expect(legacyResult.groupContexts.get('~zod/test')?.blob).toBeUndefined();
    expect(runtime.error).not.toHaveBeenCalled();
  });
});
