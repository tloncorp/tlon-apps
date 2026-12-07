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
  } = {}
): WorkspaceShipApi & {
  pokes: Array<{ flag: string; blob: string | null }>;
} {
  const pokes: Array<{ flag: string; blob: string | null }> = [];
  return {
    botShip: opts.botShip ?? '~nec',
    pokes,
    scryGroupsV3: vi.fn(async () => {
      if (opts.scryError) throw opts.scryError;
      return {
        [FLAG]: {
          meta: { title: 'Test' },
          blob: opts.blob ?? null,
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

    // Bot read error with no cached context fails closed; cached context decides when present.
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
        fallback: () => undefined,
      })
    ).toBe('unverified');
    expect(
      await isWorkspaceMainChatLive(PHOTOS, {
        getShipApi: () => failingBotApi,
        fallback: () => false,
      })
    ).toBe('not_main_chat');
    expect(
      await isWorkspaceMainChatLive(GENERAL, {
        getShipApi: () => failingBotApi,
        fallback: () => true,
      })
    ).toBe('main_chat');
  });

  it('preserves back-to-back pins on a remote-hosted group before host echo arrives', async () => {
    const NOTES = 'notes/~lux/notes';
    const FILES = 'buckets/~lux/files';
    // Simulate a remote host: poke resolves before the local ship's scry updates.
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
            [FILES]: { meta: { title: 'Files' }, readers: [], added: 40 },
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
    });

    // 1st pin: local ship still has null after poke acks.
    expect((await pin('1', { channel: PHOTOS })).content[0].text).toMatch(
      /^accepted: pinned/
    );
    // 2nd pin: local ship STILL has null, must build on 1st pin's blob.
    expect((await pin('2', { channel: NOTES })).content[0].text).toMatch(
      /^accepted: pinned/
    );
    // Host echoes the 1st blob asynchronously while the 2nd is still in flight.
    localBlob = pokes[0]!;
    // 3rd pin: sees superseded 1st blob, must still build on 2nd pin's blob.
    expect((await pin('3', { channel: FILES })).content[0].text).toMatch(
      /^accepted: pinned/
    );

    expect(JSON.parse(pokes[2]!)).toEqual({
      version: 2,
      pins: [PHOTOS, NOTES, FILES],
    });

    // An unrelated edit from the app supersedes the pending write.
    localBlob = JSON.stringify({ version: 2, pins: [FILES] });
    const unpin = createWorkspacePinToolExecutor(false, {
      getShipApi: () => api,
      now: () => clock,
    });
    expect((await unpin('4', { channel: NOTES })).content[0].text).toBe(
      'ok: was not pinned'
    );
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
