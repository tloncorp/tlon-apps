import { afterEach, describe, expect, it, vi } from 'vitest';

import { UrbitHttpError } from './urbit/errors.js';
import {
  _testing,
  type WorkspaceShipApi,
  createWorkspacePinToolExecutor,
  isWorkspaceMainChatLive,
} from './workspace-pin-tool.js';

const FLAG = '~lux/test';
const GENERAL = 'chat/~lux/general';
const PHOTOS = 'heap/~lux/photos';

function makeShipApi(
  opts: {
    botShip?: string;
    blob?: string | null;
    scryError?: unknown;
    pokeError?: unknown;
    persistBlob?: boolean;
  } = {}
): WorkspaceShipApi & {
  pokes: Array<{ flag: string; blob: string | null }>;
} {
  const pokes: Array<{ flag: string; blob: string | null }> = [];
  let currentBlob: string | null = opts.blob ?? null;
  const persistBlob = opts.persistBlob ?? true;
  return {
    botShip: opts.botShip ?? '~nec',
    pokes,
    scryGroupsV3: vi.fn(async () => {
      if (opts.scryError) throw opts.scryError;
      return {
        [FLAG]: {
          meta: { title: 'Test' },
          blob: currentBlob,
          admins: ['admin'],
          seats: {
            '~nec': { roles: ['admin'], joined: 1700000000000 },
            '~bus': { roles: [], joined: 1700000000000 },
          },
          channels: {
            [GENERAL]: { meta: { title: 'General' }, readers: [], added: 10 },
            [PHOTOS]: { meta: { title: 'Photos' }, readers: [], added: 20 },
          },
        },
      };
    }),
    pokeGroupBlob: vi.fn(async (flag, blob) => {
      if (opts.pokeError) throw opts.pokeError;
      pokes.push({ flag, blob });
      if (persistBlob) currentBlob = blob;
    }),
  };
}

afterEach(() => {
  _testing.clearShipApiSlot();
});

describe('workspace-pin-tool', () => {
  it('pins a channel as an admin by writing the group blob', async () => {
    const api = makeShipApi();
    const pin = createWorkspacePinToolExecutor(true, { getShipApi: () => api });
    const res = await pin('1', { channel: PHOTOS });
    expect(res.content[0].text).toMatch(/^accepted: pinned/);
    expect(api.pokes).toHaveLength(1);
    expect(api.pokes[0]!.flag).toBe(FLAG);
    expect(JSON.parse(api.pokes[0]!.blob!)).toEqual({
      version: 2,
      pins: [PHOTOS],
    });
  });

  it('refuses non-admins', async () => {
    const api = makeShipApi({ botShip: '~bus' });
    const pin = createWorkspacePinToolExecutor(true, { getShipApi: () => api });
    const res = await pin('1', { channel: PHOTOS });
    expect(res.content[0].text).toMatch(/^error: only an admin/);
    expect(api.pokes).toHaveLength(0);
  });

  it('refuses pinning the main chat', async () => {
    const api = makeShipApi();
    const pin = createWorkspacePinToolExecutor(true, { getShipApi: () => api });
    const res = await pin('1', { channel: GENERAL });
    expect(res.content[0].text).toMatch(/^error: that is the main chat/);
    expect(api.pokes).toHaveLength(0);
  });

  it('leaves unreadable or newer-version blobs for the app', async () => {
    const api = makeShipApi({ blob: '{"version":3}' });
    const pin = createWorkspacePinToolExecutor(true, { getShipApi: () => api });
    const res = await pin('1', { channel: PHOTOS });
    expect(res.content[0].text).toMatch(/^error: this workspace's settings/);
    expect(api.pokes).toHaveLength(0);
  });

  it('no-ops cleanly when unpinning an unpinned channel', async () => {
    const api = makeShipApi();
    const unpin = createWorkspacePinToolExecutor(false, {
      getShipApi: () => api,
    });
    const res = await unpin('1', { channel: PHOTOS });
    expect(res.content[0].text).toBe('ok: was not pinned');
    expect(api.pokes).toHaveLength(0);
  });

  it('reports unsupported Groups desk on 404', async () => {
    const api = makeShipApi({
      scryError: new UrbitHttpError({ operation: 'scry', status: 404 }),
    });
    const pin = createWorkspacePinToolExecutor(true, { getShipApi: () => api });
    const res = await pin('1', { channel: PHOTOS });
    expect(res.content[0].text).toContain('predates workspace settings');
  });

  it('detects live main chat and returns not_main_chat on pre-blob Groups desk', async () => {
    const api = makeShipApi();
    expect(
      await isWorkspaceMainChatLive(GENERAL, { getShipApi: () => api })
    ).toBe('main_chat');
    expect(
      await isWorkspaceMainChatLive(PHOTOS, { getShipApi: () => api })
    ).toBe('not_main_chat');

    const oldApi = makeShipApi({
      scryError: new UrbitHttpError({ operation: 'scry', status: 404 }),
    });
    expect(
      await isWorkspaceMainChatLive(GENERAL, { getShipApi: () => oldApi })
    ).toBe('not_main_chat');
  });

  it('fails closed on non-404 owner or bot read errors without cached context', async () => {
    const botApi = makeShipApi();
    const ownerMain = 'chat/~owner/home';

    // Transient error reading owner's ship must NOT fall through to bot's ship.
    expect(
      await isWorkspaceMainChatLive(ownerMain, {
        actAs: 'owner',
        actingShip: '~owner',
        scryOwnerGroupsV3: vi.fn(async () => {
          throw new UrbitHttpError({ operation: 'scry', status: 503 });
        }),
        getShipApi: () => botApi,
      })
    ).toBe('unverified');

    // Missing/unreadable owner config when acting as owner also fails closed.
    expect(
      await isWorkspaceMainChatLive(ownerMain, {
        actAs: 'owner',
        actingShip: '~owner',
        scryOwnerGroupsV3: vi.fn(async () => undefined),
        getShipApi: () => botApi,
      })
    ).toBe('unverified');

    // Pre-blob owner Groups desk (404) still fails open.
    expect(
      await isWorkspaceMainChatLive(ownerMain, {
        actAs: 'owner',
        actingShip: '~owner',
        scryOwnerGroupsV3: vi.fn(async () => {
          throw new UrbitHttpError({ operation: 'scry', status: 404 });
        }),
        getShipApi: () => botApi,
      })
    ).toBe('not_main_chat');

    // Bot read error always fails closed unless cached context confirms it's a main chat.
    const failingBotApi = makeShipApi({
      scryError: new UrbitHttpError({ operation: 'scry', status: 500 }),
    });
    expect(
      await isWorkspaceMainChatLive(PHOTOS, {
        getShipApi: () => failingBotApi,
      })
    ).toBe('unverified');
    expect(
      await isWorkspaceMainChatLive(PHOTOS, {
        getShipApi: () => failingBotApi,
        fallback: () => false,
      })
    ).toBe('unverified');
    expect(
      await isWorkspaceMainChatLive(GENERAL, {
        getShipApi: () => failingBotApi,
        fallback: () => true,
      })
    ).toBe('main_chat');
  });

  it('waits for host echo before releasing the pin queue and reports unconfirmed writes', async () => {
    const NOTES = 'notes/~lux/notes';
    const FILES = 'buckets/~lux/files';
    // Simulate a remote host: poke acks immediately, and local scry reflects
    // the new blob only after two poll ticks.
    let localBlob: string | null = null;
    let pendingEcho: string | null = null;
    let pollsBeforeEcho = 0;
    const pokes: Array<string | null> = [];
    let clock = 1_000;
    const api: WorkspaceShipApi = {
      botShip: '~nec',
      scryGroupsV3: vi.fn(async () => {
        if (pendingEcho !== null) {
          if (pollsBeforeEcho <= 0) {
            localBlob = pendingEcho;
            pendingEcho = null;
          } else {
            pollsBeforeEcho -= 1;
          }
        }
        return {
          [FLAG]: {
            meta: { title: 'Test' },
            blob: localBlob,
            admins: ['admin'],
            seats: { '~nec': { roles: ['admin'], joined: 1700000000000 } },
            channels: {
              [GENERAL]: { meta: { title: 'General' }, readers: [], added: 10 },
              [PHOTOS]: { meta: { title: 'Photos' }, readers: [], added: 20 },
              [NOTES]: { meta: { title: 'Notes' }, readers: [], added: 30 },
              [FILES]: { meta: { title: 'Files' }, readers: [], added: 40 },
            },
          },
        };
      }),
      pokeGroupBlob: vi.fn(async (_flag, blob) => {
        pokes.push(blob);
        pendingEcho = blob;
        pollsBeforeEcho = 2;
      }),
    };

    const pin = createWorkspacePinToolExecutor(true, {
      getShipApi: () => api,
      now: () => clock,
      sleep: async (ms) => {
        clock += ms;
      },
      confirmTimeoutMs: 1_000,
      confirmPollIntervalMs: 100,
    });

    const [r1, r2, r3] = await Promise.all([
      pin('1', { channel: PHOTOS }),
      pin('2', { channel: NOTES }),
      pin('3', { channel: FILES }),
    ]);
    expect(r1.content[0].text).toMatch(/^accepted: pinned/);
    expect(r2.content[0].text).toMatch(/^accepted: pinned/);
    expect(r3.content[0].text).toMatch(/^accepted: pinned/);
    expect(JSON.parse(localBlob!)).toEqual({
      version: 2,
      pins: [PHOTOS, NOTES, FILES],
    });

    // If the host never echoes the write within the timeout, report unconfirmed.
    const droppedApi = makeShipApi({ persistBlob: false });
    const pinDropped = createWorkspacePinToolExecutor(true, {
      getShipApi: () => droppedApi,
      now: () => clock,
      sleep: async (ms) => {
        clock += ms;
      },
      confirmTimeoutMs: 250,
      confirmPollIntervalMs: 100,
    });
    const unconfirmed = await pinDropped('4', { channel: PHOTOS });
    expect(unconfirmed.content[0].text).toContain('not confirmed');
    expect(unconfirmed.details).toMatchObject({ status: 'error' });
  });

  it('keeps a group unresolved after a timeout so a queued pin cannot overwrite the slow write', async () => {
    const NOTES = 'notes/~lux/notes';
    let localBlob: string | null = null;
    const pokes: Array<string | null> = [];
    let clock = 1_000;
    const api: WorkspaceShipApi = {
      botShip: '~nec',
      scryGroupsV3: vi.fn(async () => ({
        [FLAG]: {
          meta: { title: 'Test' },
          blob: localBlob,
          admins: ['admin'],
          seats: { '~nec': { roles: ['admin'], joined: 1700000000000 } },
          channels: {
            [GENERAL]: { meta: { title: 'General' }, readers: [], added: 10 },
            [PHOTOS]: { meta: { title: 'Photos' }, readers: [], added: 20 },
            [NOTES]: { meta: { title: 'Notes' }, readers: [], added: 30 },
          },
        },
      })),
      pokeGroupBlob: vi.fn(async (_flag, blob) => {
        pokes.push(blob);
      }),
    };

    const pin = createWorkspacePinToolExecutor(true, {
      getShipApi: () => api,
      now: () => clock,
      sleep: async (ms) => {
        clock += ms;
      },
      confirmTimeoutMs: 250,
      confirmPollIntervalMs: 100,
      unresolvedTtlMs: 30_000,
    });

    // Queue A and B together: A times out, so B must refuse instead of overwriting A.
    const [r1, r2] = await Promise.all([
      pin('1', { channel: PHOTOS }),
      pin('2', { channel: NOTES }),
    ]);
    expect(r1.content[0].text).toContain('not confirmed');
    expect(r2.content[0].text).toContain('waiting for host confirmation');
    expect(pokes).toHaveLength(1);

    // Once A's delayed echo arrives, retrying B builds on A and succeeds.
    localBlob = pokes[0]!;
    api.pokeGroupBlob = vi.fn(async (_flag, blob) => {
      pokes.push(blob);
      localBlob = blob;
    });
    const r3 = await pin('3', { channel: NOTES });
    expect(r3.content[0].text).toMatch(/^accepted: pinned/);
    expect(JSON.parse(localBlob!)).toEqual({
      version: 2,
      pins: [PHOTOS, NOTES],
    });
  });

  it('bounds confirmation scries by remaining budget and rejects matches past the deadline', async () => {
    let clock = 1_000;
    let currentBlob: string | null = null;
    const scryTimeouts: Array<number | undefined> = [];
    const api: WorkspaceShipApi = {
      botShip: '~nec',
      scryGroupsV3: vi.fn(async (opts) => {
        scryTimeouts.push(opts?.timeoutMs);
        // Initial read runs before poke; confirmation read takes 600ms (> 250ms deadline).
        if (currentBlob !== null) {
          clock += 600;
        }
        return {
          [FLAG]: {
            meta: { title: 'Test' },
            blob: currentBlob,
            admins: ['admin'],
            seats: { '~nec': { roles: ['admin'], joined: 1700000000000 } },
            channels: {
              [GENERAL]: { meta: { title: 'General' }, readers: [], added: 10 },
              [PHOTOS]: { meta: { title: 'Photos' }, readers: [], added: 20 },
            },
          },
        };
      }),
      pokeGroupBlob: vi.fn(async (_flag, blob) => {
        currentBlob = blob;
      }),
    };

    const pin = createWorkspacePinToolExecutor(true, {
      getShipApi: () => api,
      now: () => clock,
      sleep: async (ms) => {
        clock += ms;
      },
      confirmTimeoutMs: 250,
      confirmPollIntervalMs: 100,
    });

    const res = await pin('1', { channel: PHOTOS });
    expect(res.content[0].text).toContain('not confirmed');
    expect(scryTimeouts[1]).toBe(250);
  });

  it('serializes concurrent pin mutations so neither clobbers the other', async () => {
    const NOTES = 'notes/~lux/notes';
    let currentBlob: string | null = null;
    const api: WorkspaceShipApi = {
      botShip: '~nec',
      scryGroupsV3: vi.fn(async () => {
        const snapshot = currentBlob;
        await new Promise((resolve) => setTimeout(resolve, 10));
        return {
          [FLAG]: {
            meta: { title: 'Test' },
            blob: snapshot,
            admins: ['admin'],
            seats: { '~nec': { roles: ['admin'], joined: 1700000000000 } },
            channels: {
              [GENERAL]: { meta: { title: 'General' }, readers: [], added: 10 },
              [PHOTOS]: { meta: { title: 'Photos' }, readers: [], added: 20 },
              [NOTES]: { meta: { title: 'Notes' }, readers: [], added: 30 },
            },
          },
        };
      }),
      pokeGroupBlob: vi.fn(async (_flag, blob) => {
        await new Promise((resolve) => setTimeout(resolve, 10));
        currentBlob = blob;
      }),
    };

    const pin = createWorkspacePinToolExecutor(true, { getShipApi: () => api });
    const [r1, r2] = await Promise.all([
      pin('1', { channel: PHOTOS }),
      pin('2', { channel: NOTES }),
    ]);
    expect(r1.content[0].text).toMatch(/^accepted: pinned/);
    expect(r2.content[0].text).toMatch(/^accepted: pinned/);
    expect(JSON.parse(currentBlob!)).toEqual({
      version: 2,
      pins: [PHOTOS, NOTES],
    });
  });

  it('checks the owner ship when acting as owner for an unjoined workspace', async () => {
    const botApi = makeShipApi();
    const ownerMain = 'chat/~owner/home';
    const scryOwnerGroupsV3 = vi.fn(async () => ({
      '~owner/private': {
        meta: { title: 'Private' },
        blob: null,
        admins: ['admin'],
        seats: {},
        channels: {
          [ownerMain]: { meta: { title: 'Home' }, readers: [], added: 10 },
        },
      },
    }));

    expect(
      await isWorkspaceMainChatLive(ownerMain, {
        actAs: 'owner',
        actingShip: '~owner',
        scryOwnerGroupsV3,
        getShipApi: () => botApi,
      })
    ).toBe('main_chat');
    expect(scryOwnerGroupsV3).toHaveBeenCalledWith('~owner');
  });
});
