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

  it('detects live main chat and returns false on pre-blob Groups desk', async () => {
    const api = makeShipApi();
    expect(
      await isWorkspaceMainChatLive(GENERAL, { getShipApi: () => api })
    ).toBe(true);
    expect(
      await isWorkspaceMainChatLive(PHOTOS, { getShipApi: () => api })
    ).toBe(false);

    const oldApi = makeShipApi({
      scryError: new UrbitHttpError({ operation: 'scry', status: 404 }),
    });
    expect(
      await isWorkspaceMainChatLive(GENERAL, { getShipApi: () => oldApi })
    ).toBe(false);
  });
});
