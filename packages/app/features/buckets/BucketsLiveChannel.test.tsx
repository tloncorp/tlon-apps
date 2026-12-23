import { NavigationContext } from '@react-navigation/native';
import type { BucketsEntry } from '@tloncorp/api';
import { ConfirmDialog } from '@tloncorp/ui';
import React from 'react';
import { act, create } from 'react-test-renderer';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { setupReactTestEnvironment } from '../../test/sheetTestUtils';

import { BucketsLiveChannel } from './BucketsLiveChannel';
import { BucketsLiveFile } from './BucketsLiveFile';

const mocks = vi.hoisted(() => ({
  share: vi.fn(),
  canEdit: true,
  showToast: vi.fn(),
  deleteEntry: vi.fn().mockResolvedValue(undefined),
  entries: [] as unknown[],
  headerItem: null as { id: string; onPress?: () => void }[] | null,
  loading: false,
  manifestKnown: true,
  narrow: true,
  pane: vi.fn((_props: Record<string, unknown>) => null),
  search: vi.fn((_props: Record<string, unknown>) => null),
  viewer: vi.fn((_props: Record<string, unknown>) => null),
  readGrant: vi.fn<[], Promise<{ readUrl: string; expiresAt: string }>>(
    () => new Promise(() => {})
  ),
}));

vi.mock('@react-navigation/native', async () => {
  const { createContext } = await import('react');
  return {
    NavigationContext: createContext(undefined),
    StackActions: {
      push: (name: string, params: object) => ({
        type: 'PUSH',
        payload: { name, params },
      }),
    },
  };
});
vi.mock('@tloncorp/api', () => ({
  isBotUserId: () => false,
  supportsVirtualBots: () => true,
}));
vi.mock('./ShareBucketFileSheet', () => ({
  ShareBucketFileSheet: (props: unknown) => {
    mocks.share(props);
    return null;
  },
}));
vi.mock('@tloncorp/shared', () => ({
  useChannel: () => ({ data: { id: 'buckets/~zod/test' } }),
}));
vi.mock('@tloncorp/shared/db', () => ({}));
vi.mock('@tloncorp/ui', () => ({
  ConfirmDialog: () => null,
  LoadingSpinner: () => null,
  Text: () => null,
  useToast: () => mocks.showToast,
}));
vi.mock('expo-document-picker', () => ({}));
vi.mock('expo-image-picker', () => ({
  useMediaLibraryPermissions: () => [null, vi.fn()],
}));
vi.mock('react-native', () => ({
  Linking: { openURL: vi.fn() },
  useWindowDimensions: () => ({ height: 800, width: 400 }),
}));
vi.mock('../../ui/components/BucketsChannel/BucketFileViewer.shared', () => ({
  canPreviewFromText: () => false,
}));
vi.mock('../../ui/components/BucketsChannel', () => ({
  BucketFileViewer: mocks.viewer,
  BucketsHeaderActions: () => null,
  createBucketsHeaderActions: ({ onSearch }: { onSearch: () => void }) => [
    { id: 'BucketsSearchHeaderAction', onPress: onSearch },
  ],
  BucketsMoveSheet: () => null,
  BucketsNewSheet: () => null,
  BucketsPane: mocks.pane,
  BucketsRenameSheet: () => null,
  BucketsSearchScreen: mocks.search,
}));
vi.mock('../../ui', () => {
  const Container = ({ children }: { children?: React.ReactNode }) => children;
  return {
    ChannelHeader: () => null,
    ChannelHeaderItemsProvider: Container,
    ChannelNestedSidebar: Container,
    ScreenHeader: () => null,
    XStack: Container,
    YStack: Container,
    useCalm: () => ({ disableNicknames: false }),
    useCanWrite: () => mocks.canEdit,
    useContactIndex: () => ({}),
    useCurrentUserId: () => '~zod',
    useHideChannelHeader: () => undefined,
    useIsWindowNarrow: () => mocks.narrow,
    useRegisterChannelHeaderItem: (item: typeof mocks.headerItem) => {
      mocks.headerItem = item;
    },
  };
});
vi.mock('./bucketLinkCopy', () => ({}));
vi.mock('./bucketMediaPicker', () => ({}));
vi.mock('./bucketUploadReconciliation', () => ({
  findUploadShadowEntryIds: () => new Set(),
}));
vi.mock('./useLiveBucket', () => ({
  formatBucketTimestamp: () => 'Just now',
  formatFileSize: () => '1 KB',
  useLiveBucket: () => ({
    deleteEntry: mocks.deleteEntry,
    entries: mocks.entries,
    error: null,
    loading: mocks.loading,
    localItems: [],
    manifestKnown: mocks.manifestKnown,
    readGrant: mocks.readGrant,
    uploads: [],
  }),
}));

const stamps = {
  createdAt: 0,
  createdBy: '~zod',
  updatedAt: 0,
  updatedBy: '~zod',
};
const photos: BucketsEntry = {
  ...stamps,
  id: 1,
  kind: 'folder',
  name: 'Photos',
  parentId: null,
};
const notes: BucketsEntry = {
  ...stamps,
  file: {
    checksum: null,
    mime: 'text/plain',
    objectKey: 'notes',
    size: 1024,
    status: 'ready',
  },
  id: 2,
  kind: 'file',
  name: 'notes.txt',
  parentId: 1,
};
const channel = {
  groupId: '~zod/new-tlon',
  id: 'buckets/~zod/files',
  title: 'Bucket',
  type: 'buckets',
} as never;
const flag = { host: '~zod', name: 'files' };

type Navigation = {
  dispatch: ReturnType<typeof vi.fn>;
  goBack: ReturnType<typeof vi.fn>;
};

function navigationMock(): Navigation {
  return { dispatch: vi.fn(), goBack: vi.fn() };
}

function element(navigation: Navigation | undefined, folderId?: number) {
  const channelView = (
    <BucketsLiveChannel
      channel={channel}
      embedded
      flag={flag}
      folderId={folderId}
    />
  );
  return navigation ? (
    <NavigationContext.Provider value={navigation as never}>
      {channelView}
    </NavigationContext.Provider>
  ) : (
    channelView
  );
}

function render(navigation: Navigation | undefined, folderId?: number) {
  let tree!: ReturnType<typeof create>;
  act(() => {
    tree = create(element(navigation, folderId));
  });
  return {
    rerender: () => act(() => tree.update(element(navigation, folderId))),
  };
}

function stackPane() {
  const calls = mocks.pane.mock.calls.filter(
    ([props]) => props.layout === 'stack'
  );
  return calls[calls.length - 1][0] as {
    currentFolder?: string;
    items: { name: string }[];
    showBreadcrumb?: boolean;
    onOpenItem: (item: object) => void;
    onShareItem: (item: object) => void;
  };
}

function pushed(name: string, params: object) {
  return { type: 'PUSH', payload: { name, params } };
}

setupReactTestEnvironment();
beforeEach(() => {
  mocks.canEdit = true;
  mocks.deleteEntry.mockReset().mockResolvedValue(undefined);
  mocks.entries = [photos, notes];
  mocks.headerItem = null;
  mocks.loading = false;
  mocks.manifestKnown = true;
  mocks.narrow = true;
  mocks.pane.mockClear();
  mocks.search.mockClear();
  mocks.viewer.mockClear();
  mocks.readGrant.mockReset().mockImplementation(() => new Promise(() => {}));
});

it('loads the web folder and file views when opened directly', async () => {
  const views = await import('./BucketViews.web');
  let tree!: ReturnType<typeof create>;
  await act(async () => {
    tree = create(
      <views.BucketsLiveChannel
        channel={channel}
        flag={flag}
        folderId={1}
        embedded
      />
    );
  });
  expect(stackPane().items.map((item) => item.name)).toEqual(['notes.txt']);
  await act(async () => {
    tree.update(
      <views.BucketsLiveFile entryId={2} flag={flag} onClose={vi.fn()} />
    );
  });
  expect(mocks.viewer).toHaveBeenCalled();
  act(() => tree.unmount());
});

describe('BucketsLiveChannel on the narrow layout', () => {
  it('pushes a folder, so the stack can take it back a level', () => {
    const navigation = navigationMock();
    render(navigation);

    act(() => stackPane().onOpenItem(stackPane().items[0]));

    expect(navigation.dispatch).toHaveBeenCalledWith(
      pushed('BucketFolder', {
        channelId: 'buckets/~zod/files',
        folderId: 1,
        groupId: '~zod/new-tlon',
      })
    );
    expect(stackPane().currentFolder).toBeUndefined();
  });

  it('selects a discrete file for sharing without requesting storage credentials', () => {
    const navigation = navigationMock();
    render(navigation, 1);
    act(() => stackPane().onShareItem(stackPane().items[0]));
    expect(mocks.readGrant).not.toHaveBeenCalled();
    expect(mocks.share.mock.calls.at(-1)?.[0]).toMatchObject({
      sourceChannelId: 'buckets/~zod/files',
      entry: { name: 'notes.txt', id: 2 },
    });
    expect(mocks.share.mock.calls.at(-1)?.[0].entry).not.toHaveProperty('file');
    expect(navigation.dispatch).not.toHaveBeenCalled();
  });

  it('pushes a file rather than previewing it in place', () => {
    const navigation = navigationMock();
    render(navigation, 1);

    act(() => stackPane().onOpenItem(stackPane().items[0]));

    expect(navigation.dispatch).toHaveBeenCalledWith(
      pushed('BucketFile', {
        channelId: 'buckets/~zod/files',
        entryId: 2,
        groupId: '~zod/new-tlon',
      })
    );
    expect(mocks.viewer).not.toHaveBeenCalled();
  });

  it('lists a pushed folder without a breadcrumb, since its header leads back', () => {
    render(navigationMock(), 1);

    expect(stackPane().items.map((item) => item.name)).toEqual(['notes.txt']);
    expect(stackPane().currentFolder).toBe('Photos');
    expect(stackPane().showBreadcrumb).toBe(false);
  });

  it('leaves a pushed folder once when someone else deletes it', () => {
    const navigation = navigationMock();
    const { rerender } = render(navigation, 1);

    mocks.entries = [notes];
    rerender();
    mocks.loading = true;
    rerender();
    mocks.loading = false;
    rerender();

    expect(navigation.goBack).toHaveBeenCalledTimes(1);
  });

  it('stays on a folder opened cold until the manifest has arrived', () => {
    mocks.entries = [];
    mocks.manifestKnown = false;
    const navigation = navigationMock();
    const { rerender } = render(navigation, 1);

    mocks.entries = [photos, notes];
    mocks.manifestKnown = true;
    rerender();

    expect(navigation.goBack).not.toHaveBeenCalled();
    expect(stackPane().items.map((item) => item.name)).toEqual(['notes.txt']);
  });

  it('keeps pushing from a pushed folder when the window widens', () => {
    mocks.narrow = false;
    const navigation = navigationMock();
    render(navigation, 1);

    act(() => stackPane().onOpenItem(stackPane().items[0]));

    expect(navigation.dispatch).toHaveBeenCalledWith(
      pushed('BucketFile', {
        channelId: 'buckets/~zod/files',
        entryId: 2,
        groupId: '~zod/new-tlon',
      })
    );
  });

  it('pushes a search result and keeps the search open beneath it', () => {
    const navigation = navigationMock();
    const { rerender } = render(navigation);

    act(() =>
      mocks.headerItem
        ?.find((action) => action.id === 'BucketsSearchHeaderAction')
        ?.onPress?.()
    );
    const searchRenders = mocks.search.mock.calls.length;
    const paneRenders = mocks.pane.mock.calls.length;
    const { onOpenResult } = mocks.search.mock.lastCall?.[0] as {
      onOpenResult: (result: object) => void;
    };
    act(() =>
      onOpenResult({
        id: '2',
        kind: 'file',
        name: 'notes.txt',
        parentFolderId: '1',
      })
    );

    expect(navigation.dispatch).toHaveBeenCalledWith(
      pushed('BucketFile', {
        channelId: 'buckets/~zod/files',
        entryId: 2,
        groupId: '~zod/new-tlon',
      })
    );
    rerender();
    expect(mocks.search.mock.calls.length).toBeGreaterThan(searchRenders);
    expect(mocks.pane.mock.calls.length).toBe(paneRenders);
  });
});

describe('BucketsLiveChannel on the desktop split', () => {
  it('opens a folder in place, with the breadcrumb as the way up', () => {
    mocks.narrow = false;
    const navigation = navigationMock();
    render(navigation);

    act(() => stackPane().onOpenItem(stackPane().items[0]));

    expect(navigation.dispatch).not.toHaveBeenCalled();
    expect(stackPane().currentFolder).toBe('Photos');
    expect(stackPane().showBreadcrumb).toBe(true);
  });

  it('moves an open folder onto the stack when the window narrows', () => {
    const trip: BucketsEntry = {
      ...stamps,
      id: 3,
      kind: 'folder',
      name: 'Trip',
      parentId: 1,
    };
    mocks.entries = [photos, notes, trip];
    mocks.narrow = false;
    const navigation = navigationMock();
    const { rerender } = render(navigation);
    act(() => stackPane().onOpenItem(stackPane().items[0]));
    act(() =>
      stackPane().onOpenItem(
        stackPane().items.find((item) => item.name === 'Trip')!
      )
    );

    mocks.narrow = true;
    rerender();

    expect(navigation.dispatch.mock.calls.map(([action]) => action)).toEqual([
      pushed('BucketFolder', {
        channelId: 'buckets/~zod/files',
        folderId: 1,
        groupId: '~zod/new-tlon',
      }),
      pushed('BucketFolder', {
        channelId: 'buckets/~zod/files',
        folderId: 3,
        groupId: '~zod/new-tlon',
      }),
    ]);
    expect(stackPane().currentFolder).toBeUndefined();
  });

  it('moves an open file onto the stack when the window narrows', () => {
    mocks.narrow = false;
    const navigation = navigationMock();
    const { rerender } = render(navigation);
    act(() => stackPane().onOpenItem(stackPane().items[0]));
    act(() => stackPane().onOpenItem(stackPane().items[0]));
    expect(mocks.viewer).toHaveBeenCalled();

    mocks.narrow = true;
    rerender();

    expect(navigation.dispatch.mock.calls.map(([action]) => action)).toEqual([
      pushed('BucketFolder', {
        channelId: 'buckets/~zod/files',
        folderId: 1,
        groupId: '~zod/new-tlon',
      }),
      pushed('BucketFile', {
        channelId: 'buckets/~zod/files',
        entryId: 2,
        groupId: '~zod/new-tlon',
      }),
    ]);
  });
});

describe('BucketsLiveChannel outside a navigator', () => {
  it('keeps folders in the pane, where nothing could push them', () => {
    render(undefined);

    act(() => stackPane().onOpenItem(stackPane().items[0]));

    expect(stackPane().currentFolder).toBe('Photos');
    expect(stackPane().items.map((item) => item.name)).toEqual(['notes.txt']);
  });
});

describe('Bucket file preview navigation', () => {
  it('confirms deletion of the viewed file and closes only after success', async () => {
    const close = vi.fn();
    let renderer!: ReturnType<typeof create>;
    act(() => {
      renderer = create(
        <BucketsLiveFile entryId={2} flag={flag} onClose={close} />
      );
    });
    act(() => (mocks.viewer.mock.calls.at(-1)![0].onDelete as () => void)());
    expect(mocks.deleteEntry).not.toHaveBeenCalled();
    expect(renderer.root.findByType(ConfirmDialog).props.open).toBe(true);
    await act(async () =>
      renderer.root.findByType(ConfirmDialog).props.onConfirm()
    );
    expect(mocks.deleteEntry).toHaveBeenCalledWith(2, false);
    expect(close).toHaveBeenCalledOnce();
  });

  it('keeps the viewer open and reports a failed deletion', async () => {
    mocks.deleteEntry.mockRejectedValueOnce(new Error('Permission denied'));
    const close = vi.fn();
    let renderer!: ReturnType<typeof create>;
    act(() => {
      renderer = create(
        <BucketsLiveFile entryId={2} flag={flag} onClose={close} />
      );
    });
    act(() => (mocks.viewer.mock.calls.at(-1)![0].onDelete as () => void)());
    await act(async () =>
      renderer.root.findByType(ConfirmDialog).props.onConfirm()
    );
    expect(close).not.toHaveBeenCalled();
    expect(mocks.viewer.mock.calls.at(-1)![0].error).not.toBe(
      'Permission denied'
    );
    expect(mocks.showToast).toHaveBeenCalledWith({
      message: expect.stringContaining('Permission denied'),
    });
  });

  it.each(['navigate', 'unmount'])(
    'does not close a different screen after %s during deletion',
    async (action) => {
      let finish!: () => void;
      mocks.deleteEntry.mockReturnValueOnce(
        new Promise<void>((resolve) => {
          finish = resolve;
        })
      );
      const close = vi.fn();
      let renderer!: ReturnType<typeof create>;
      act(() => {
        renderer = create(
          <BucketsLiveFile entryId={2} flag={flag} onClose={close} />
        );
      });
      act(() => (mocks.viewer.mock.calls.at(-1)![0].onDelete as () => void)());
      act(() => renderer.root.findByType(ConfirmDialog).props.onConfirm());
      act(() => {
        if (action === 'unmount') renderer.unmount();
        else
          renderer.update(
            <BucketsLiveFile entryId={3} flag={flag} onClose={close} />
          );
      });
      await act(async () => finish());
      expect(close).not.toHaveBeenCalled();
    }
  );

  it('does not offer deletion to a reader', () => {
    mocks.canEdit = false;
    act(() => {
      create(<BucketsLiveFile entryId={2} flag={flag} onClose={vi.fn()} />);
    });
    expect(mocks.viewer.mock.calls.at(-1)![0].onDelete).toBeUndefined();
  });

  function viewer() {
    return mocks.viewer.mock.calls.at(-1)![0] as {
      item: { id?: string; name: string; uri?: string };
      navigation: {
        index: number;
        items: { name: string }[];
        onSelect: (index: number) => void;
      };
      onRetry?: () => void;
      error?: string;
      loading?: boolean;
    };
  }
  const secondFile = { ...notes, id: 3, name: 'photo.jpg' };

  it('moves between siblings on the same screen and ignores a late response for the previous file', async () => {
    mocks.entries = [photos, notes, secondFile];
    let first!: (grant: { readUrl: string; expiresAt: string }) => void;
    let second!: (grant: { readUrl: string; expiresAt: string }) => void;
    mocks.readGrant
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            first = resolve;
          })
      )
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            second = resolve;
          })
      );
    act(() => {
      create(<BucketsLiveFile entryId={2} flag={flag} onClose={vi.fn()} />);
    });
    expect(viewer().navigation.items.map((item) => item.name)).toEqual([
      'notes.txt',
      'photo.jpg',
    ]);
    act(() => viewer().navigation.onSelect(1));
    expect(viewer().item.name).toBe('photo.jpg');
    await act(async () =>
      second({
        readUrl: 'https://files.test/photo.jpg',
        expiresAt: new Date(Date.now() + 60000).toISOString(),
      })
    );
    await act(async () =>
      first({
        readUrl: 'https://files.test/notes.txt',
        expiresAt: new Date(Date.now() + 60000).toISOString(),
      })
    );
    expect(viewer().item.uri).toBe('https://files.test/photo.jpg');
    expect(viewer().navigation.index).toBe(1);
    const select = viewer().navigation.onSelect;
    mocks.viewer.mockClear();
    act(() => select(0));
    expect(viewer().item.name).toBe('notes.txt');
    expect(viewer().item.uri).toBe('https://files.test/notes.txt');
    expect(mocks.readGrant).toHaveBeenCalledTimes(2);
    expect(
      mocks.viewer.mock.calls.every(([props]) => props.loading === false)
    ).toBe(true);
  });

  it('allows moving to another file after a read grant fails', async () => {
    mocks.entries = [photos, notes, secondFile];
    mocks.readGrant.mockRejectedValueOnce(new Error('Offline'));
    await act(async () => {
      create(<BucketsLiveFile entryId={2} flag={flag} onClose={vi.fn()} />);
    });
    expect(viewer().error).toBe('Offline');
    act(() => viewer().navigation.onSelect(1));
    expect(viewer().item.name).toBe('photo.jpg');
    expect(viewer().error).toBeNull();
  });

  it('gives the desktop in-place preview the same sibling navigation', () => {
    mocks.narrow = false;
    mocks.entries = [photos, notes, secondFile];
    render(undefined, 1);
    act(() => stackPane().onOpenItem(stackPane().items[0]));
    expect(viewer().navigation.items.map((item) => item.name)).toEqual([
      'notes.txt',
      'photo.jpg',
    ]);
    act(() => viewer().navigation.onSelect(1));
    expect(viewer().item.name).toBe('photo.jpg');
  });
});

describe('Bucket file route synchronization', () => {
  it('updates selection in the route without clearing previews, and accepts external route changes', async () => {
    const secondFile = { ...notes, id: 3, name: 'photo.jpg' };
    mocks.entries = [photos, notes, secondFile];
    mocks.readGrant.mockResolvedValue({
      readUrl: 'https://files.test/file',
      expiresAt: new Date(Date.now() + 300000).toISOString(),
    });
    let changeRoute!: (entryId: number) => void;
    const routeChanged = vi.fn();
    function Route() {
      const [entryId, setEntryId] = React.useState(2);
      React.useLayoutEffect(() => {
        changeRoute = setEntryId;
      }, []);
      return (
        <BucketsLiveFile
          entryId={entryId}
          flag={flag}
          onClose={vi.fn()}
          onSelectEntry={(id) => {
            routeChanged(id);
            setEntryId(id);
          }}
        />
      );
    }
    const viewer = () =>
      mocks.viewer.mock.calls.at(-1)![0] as {
        item: { id: string; uri?: string };
        loading: boolean;
        error?: string;
        navigation: { onSelect: (index: number) => void };
      };
    let tree!: ReturnType<typeof create>;
    await act(async () => {
      tree = create(<Route />);
    });
    await act(async () => viewer().navigation.onSelect(1));
    expect(routeChanged).toHaveBeenLastCalledWith(3);
    expect(viewer().item.id).toBe('3');
    await act(async () => viewer().navigation.onSelect(0));
    expect(routeChanged).toHaveBeenLastCalledWith(2);
    expect(viewer().item.id).toBe('2');
    expect(viewer().loading).toBe(false);
    expect(mocks.readGrant).toHaveBeenCalledTimes(2);
    await act(async () => changeRoute(3));
    expect(viewer().item.id).toBe('3');
    expect(viewer().loading).toBe(false);
    expect(mocks.readGrant).toHaveBeenCalledTimes(2);
    await act(async () => changeRoute(999));
    expect(viewer().loading).toBe(false);
    expect(viewer().error).toBe('This file is no longer in the Bucket');
    expect(viewer().item.id).toBeUndefined();
    await act(async () => changeRoute(2));
    expect(viewer().item.id).toBe('2');
    expect(viewer().loading).toBe(false);
    expect(viewer().error).toBeNull();
    expect(mocks.readGrant).toHaveBeenCalledTimes(2);
    act(() => tree.unmount());
  });
});
