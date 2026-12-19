import type { BucketsEntry, VirtualBot } from '@tloncorp/api';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { setupReactTestEnvironment } from '../../../test/sheetTestUtils';
import { BotBucketPreview } from './BotBucketPreview';

const mocks = vi.hoisted(() => ({
  readGrant: vi.fn(),
  entries: [] as BucketsEntry[],
  fetch: vi.fn(),
  send: vi.fn(),
  toast: vi.fn(),
  close: vi.fn(),
}));
vi.mock('../../buckets/useLiveBucket', () => ({
  useLiveBucket: () => ({
    entries: mocks.entries,
    loading: false,
    readGrant: mocks.readGrant,
  }),
}));
vi.mock('@tloncorp/ui', () => ({
  ConfirmDialog: 'ConfirmDialog',
  useToast: () => mocks.toast,
}));
setupReactTestEnvironment();

const source = 'buckets/~zod/work/1.024';
const file: Extract<BucketsEntry, { kind: 'file' }> = {
  id: 1024,
  kind: 'file',
  parentId: null,
  createdAt: 4,
  updatedAt: 5,
  createdBy: '~zod',
  updatedBy: '~zod',
  name: 'brief.md',
  file: {
    mime: 'text/markdown',
    status: 'ready',
    size: 7,
    objectKey: 'no-object-key',
    checksum: null,
  },
};
const bot = {
  id: '~a',
  nickname: 'Scout',
  grants: [source],
  tools: ['projects'],
} as VirtualBot;
const render = (selected = bot) => (
  <BotBucketPreview
    source={source}
    bot={selected}
    close={mocks.close}
    send={mocks.send}
  />
);
let tree: ReactTestRenderer;
const dialog = () =>
  tree.root.find((node) => (node.type as unknown) === 'ConfirmDialog').props;
beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal('fetch', mocks.fetch);
  mocks.readGrant.mockResolvedValue({
    readUrl: 'https://files.example/private?signed=example',
  });
  mocks.fetch.mockImplementation(async () => new Response('Lantern'));
  mocks.entries = [file];
  act(() => {
    tree = create(render());
  });
});
afterEach(() => {
  act(() => tree.unmount());
  vi.unstubAllGlobals();
});

it.each(['web', 'native'])(
  'only shares exact confirmed text on %s',
  async (surface) => {
    expect(mocks.readGrant).not.toHaveBeenCalled();
    const d = dialog();
    expect(d.title).toContain('brief.md');
    await act(async () => {
      if (surface === 'native') d.onOpenChange(false);
      d.onConfirm();
      d.onConfirm();
      if (surface === 'web') d.onOpenChange(false);
    });
    expect(mocks.readGrant).toHaveBeenCalledTimes(1);
    expect(mocks.readGrant).toHaveBeenCalledWith(1024);
    expect(mocks.send).toHaveBeenCalledTimes(1);
    expect(mocks.send).toHaveBeenCalledWith({
      op: 'preview',
      bot: '~a',
      name: source,
      label: 'brief.md',
      updated: '5',
      body: 'Lantern',
    });
    expect(mocks.close).toHaveBeenCalledOnce();
  }
);

it('cancels without fetching a file', async () => {
  await act(async () => dialog().onOpenChange(false));
  expect(mocks.close).toHaveBeenCalledOnce();
  expect(mocks.readGrant).not.toHaveBeenCalled();
});

it.each(['edit', 'revoke', 'account', 'bot'])(
  'drops a late download after %s',
  async (change) => {
    let complete!: (res: Response) => void;
    mocks.fetch.mockImplementation(
      () =>
        new Promise((resolve) => {
          complete = resolve;
        })
    );
    await act(async () => dialog().onConfirm());
    act(() => {
      if (change === 'account') tree.unmount();
      if (change === 'edit') {
        mocks.entries = [{ ...file, updatedAt: 6 }];
        tree.update(render());
      }
      if (change === 'revoke') tree.update(render({ ...bot, grants: [] }));
      if (change === 'bot') tree.update(render({ ...bot, id: '~b' }));
    });
    await act(async () => complete(new Response('Lantern')));
    expect(mocks.send).not.toHaveBeenCalled();
  }
);

it.each(['long', 'binary', 'short', 'redirect'])(
  'rejects a %s response without echoing the URL',
  async (kind) => {
    if (kind === 'redirect')
      mocks.readGrant.mockResolvedValue({
        readUrl: 'http://files.example/private',
      });
    else
      mocks.fetch.mockResolvedValue(
        new Response(
          kind === 'long'
            ? 'x'.repeat(32769)
            : kind === 'binary'
              ? 'ABC\0DEF'
              : 'a'
        )
      );
    await act(async () => dialog().onConfirm());
    expect(mocks.send).not.toHaveBeenCalled();
    expect(mocks.toast).toHaveBeenCalledOnce();
    expect(JSON.stringify(mocks.toast.mock.calls)).not.toContain(
      'files.example'
    );
  }
);
