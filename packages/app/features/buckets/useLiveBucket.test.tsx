import React from 'react';
import { act, create } from 'react-test-renderer';
import { expect, test, vi } from 'vitest';

import { setupReactTestEnvironment } from '../../test/sheetTestUtils';
import { useLiveBucket } from './useLiveBucket';

const mocks = vi.hoisted(() => ({
  folders: undefined as number[] | undefined,
  reselect: vi.fn(),
  rows: ['interrupted', 'cleanup-pending', 'cleanup-blocked', 'uploading'].map(
    (state) => ({
      id: state,
      state,
      parentId: 42,
      serverEntryId: null,
      name: 'file.txt',
      size: 12,
      progress: 0,
    })
  ),
}));
vi.mock('@tloncorp/api', () => ({
  formatBucketsChannelId: () => 'buckets/~zod/files',
  getCurrentUserId: () => '~zod',
}));
vi.mock('@tloncorp/shared/store', () => ({
  useBucket: () => ({
    data: mocks.folders && {
      entries: mocks.folders.map((entryId) => ({ kind: 'folder', entryId })),
    },
  }),
  useBucketUploads: () => ({ data: mocks.rows }),
}));
vi.mock('./bucketUploadJobs', () => ({
  hasUploadJob: () => true,
  hasRecoveredUploads: () => true,
  onUploadRecoveryChange: () => () => {},
  removeFailedUploads: vi.fn(),
  reselectUpload: mocks.reselect,
}));

setupReactTestEnvironment();

test('a deleted folder leaves recovery actions and reselection at the root', async () => {
  let live!: ReturnType<typeof useLiveBucket>;
  function Pane() {
    const bucket = useLiveBucket({ host: '~zod', name: 'files' });
    React.useEffect(() => {
      live = bucket;
    }, [bucket]);
    return null;
  }
  let tree!: ReturnType<typeof create>;
  act(() => {
    tree = create(<Pane />);
  });
  expect(live.uploads).toEqual(mocks.rows);
  mocks.folders = [42];
  act(() => tree.update(<Pane />));
  expect(live.uploads).toEqual(mocks.rows);
  mocks.folders = [];
  act(() => tree.update(<Pane />));
  expect(live.uploads).toMatchObject([
    { state: 'interrupted', parentId: null },
    { state: 'cleanup-pending', parentId: null },
    { state: 'cleanup-blocked', parentId: null },
    { state: 'uploading', parentId: 42 },
  ]);
  const file = { name: 'file.txt', size: 12 };
  await live.reselectUpload('interrupted', file);
  expect(mocks.reselect).toHaveBeenCalledWith(
    { ...mocks.rows[0], parentId: null },
    file
  );
  expect(mocks.rows[0].parentId).toBe(42);
  act(() => tree.unmount());
});
