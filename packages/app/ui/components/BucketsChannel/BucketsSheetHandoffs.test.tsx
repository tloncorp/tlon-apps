import React, { useState } from 'react';
import { act, create } from 'react-test-renderer';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { setupReactTestEnvironment } from '../../../test/sheetTestUtils';

import { ActionSheet } from '../ActionSheet';
import { NotesActionMenu } from '../NotesChannel/NotesActions';
import { BucketItem, BucketsNewSheet, BucketsPane } from './BucketsChannel';

const environment = vi.hoisted(() => ({
  platform: { OS: 'ios' },
  narrow: true,
}));
vi.mock('react-native', () => ({ Platform: environment.platform }));
vi.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ bottom: 0 }),
}));
vi.mock('@shopify/flash-list', () => ({
  FlashList: ({
    data,
    renderItem,
  }: {
    data: BucketItem[];
    renderItem: (info: { item: BucketItem }) => React.ReactNode;
  }) =>
    data.map((item) => (
      <React.Fragment key={item.id}>{renderItem({ item })}</React.Fragment>
    )),
}));
vi.mock('@tloncorp/ui', () => ({
  Button: () => null,
  FilePreview: Object.assign(() => null, { fileExtensionFrom: () => 'txt' }),
  Icon: () => null,
  Pressable: 'Pressable',
  Text: () => null,
  useIsWindowNarrow: () => environment.narrow,
}));
vi.mock('tamagui', () => {
  const Container = ({ children }: { children?: React.ReactNode }) => children;
  return {
    ScrollView: Container,
    View: Container,
    XStack: Container,
    YStack: Container,
    getTokenValue: () => 16,
  };
});
vi.mock('../ActionSheet', async () => {
  const { Passthrough, Empty, createActionGroups } =
    await import('../../../test/sheetTestUtils');
  return {
    ActionSheet: Object.assign(Passthrough, {
      Action: Empty,
      ActionGroup: Passthrough,
      Content: Passthrough,
      FormBlock: Passthrough,
      SimpleHeader: Empty,
    }),
    createActionGroups,
  };
});
vi.mock('../Badge', () => ({ Badge: () => null }));
vi.mock('../ContactNameV2', () => ({ useContactName: (id: string) => id }));
vi.mock('../Form', () => ({ TextInput: () => null }));
vi.mock('../ListItem', async () => {
  const { ListItem } = await import('../../../test/sheetTestUtils');
  return { ListItem };
});
vi.mock('../NotesChannel/NotesActions', () => ({
  NotesActionMenu: () => null,
}));
vi.mock('../IconMenu', () => ({ IconMenu: 'IconMenu' }));
vi.mock('../OverflowMenuButton', () => ({
  OverflowMenuLabel: () => null,
  OverflowTriggerButton: () => null,
}));
vi.mock('../ScreenHeader', () => ({ ScreenHeader: () => null }));
vi.mock('../SearchBar', () => ({ SearchBar: () => null }));
vi.mock('./BucketsDropTarget', () => ({
  BucketsDropTarget: ({ children }: { children?: React.ReactNode }) => children,
}));

setupReactTestEnvironment();
beforeEach(() => {
  environment.platform.OS = 'ios';
  environment.narrow = true;
});

function renderNewSheet() {
  let tree: ReturnType<typeof create>;
  const upload = vi.fn();
  const photos = vi.fn();
  function Probe() {
    const [open, setOpen] = useState(true);
    return (
      <BucketsNewSheet
        open={open}
        onOpenChange={setOpen}
        onNewFolder={vi.fn()}
        onChoosePhotos={photos}
        onUploadFiles={upload}
      />
    );
  }
  act(() => {
    tree = create(<Probe />);
  });
  const sheet = () => tree.root.findByType(ActionSheet);
  return {
    upload,
    photos,
    sheet,
    choose: (title: string) =>
      act(() => {
        tree.root
          .findAllByType(ActionSheet.Action)
          .find((node) => node.props.action?.title === title)!
          .props.action.action();
      }),
    unmount: () => act(() => tree.unmount()),
  };
}

describe('buckets new-sheet handoffs', () => {
  it.each([
    ['ios', 'Upload files', 'upload'],
    ['ios', 'Choose photos', 'photos'],
    ['android', 'Upload files', 'upload'],
    ['android', 'Choose photos', 'photos'],
  ] as const)(
    'opens the %s picker for "%s" only after the sheet has dismissed',
    (platform, title, picker) => {
      environment.platform.OS = platform;
      const sheet = renderNewSheet();
      sheet.choose(title);
      expect(sheet.sheet().props.open).toBe(false);
      expect(sheet[picker]).not.toHaveBeenCalled();
      const complete = sheet.sheet().props.onNativeDismissed;
      act(() => complete());
      act(() => complete());
      expect(sheet[picker]).toHaveBeenCalledTimes(1);
      sheet.unmount();
    }
  );

  it.each(['web', 'wide'])(
    'opens the picker in the same tick on %s, where nothing dismisses natively',
    (mode) => {
      if (mode === 'web') environment.platform.OS = 'web';
      else environment.narrow = false;
      const sheet = renderNewSheet();
      sheet.choose('Upload files');
      expect(sheet.sheet().props.open).toBe(false);
      expect(sheet.upload).toHaveBeenCalledTimes(1);
      sheet.unmount();
    }
  );
});

it('can remove unconfirmed and failed local uploads together but retries only failures', () => {
  const item = (state?: BucketItem['uploadState']): BucketItem => ({
    id: state ?? 'published',
    name: 'example.txt',
    kind: 'file',
    author: '~zod',
    modifiedLabel: 'now',
    uploadState: state,
  });
  const failed = item('failed');
  const lost = item('unconfirmed');
  const remove = vi.fn();
  const retry = vi.fn();
  let tree: ReturnType<typeof create>;
  act(() => {
    tree = create(
      <BucketsPane
        canEdit
        items={[
          item('uploading'),
          failed,
          item(),
          lost,
          item('cleanup-pending'),
          item('remote'),
        ]}
        onRemoveFailedUploads={remove}
        onRetryUpload={retry}
        onOpenItem={vi.fn()}
      />
    );
  });
  act(() => {
    tree.root
      .findByProps({ testID: 'BucketsRemoveFailedUploads' })
      .props.onPress();
    tree.root
      .findByProps({ testID: 'BucketsRetryFailedUploads' })
      .props.onPress();
  });
  expect(remove).toHaveBeenCalledWith([failed, lost]);
  expect(retry).toHaveBeenCalledOnce();
  expect(retry).toHaveBeenCalledWith(failed);
  act(() => tree.unmount());
});

describe('buckets row-menu handoffs', () => {
  const item: BucketItem = {
    id: '7',
    kind: 'file',
    name: 'notes.txt',
    author: '~zod',
    modifiedLabel: 'now',
  };

  function renderRow() {
    let tree: ReturnType<typeof create>;
    const rename = vi.fn();
    act(() => {
      tree = create(
        <BucketsPane
          canEdit
          items={[item]}
          onOpenItem={vi.fn()}
          onRenameItem={rename}
        />
      );
    });
    const menu = () => tree.root.findByType(NotesActionMenu);
    act(() =>
      tree.root
        .find((node) => (node.type as unknown) === 'Pressable')
        .props.onLongPress()
    );
    const renameAction = menu()
      .props.groups.flatMap(
        (group: { actions: { title: string; action: () => void }[] }) =>
          group.actions
      )
      .find((action: { title: string }) => action.title === 'Rename file');
    return {
      rename,
      menu,
      chooseRename: () => act(() => menu().props.onAction(renameAction.action)),
      unmount: () => act(() => tree.unmount()),
    };
  }

  it.each(['ios', 'android'])(
    'opens the %s rename sheet only after the menu has dismissed',
    (platform) => {
      environment.platform.OS = platform;
      const row = renderRow();
      expect(row.menu().props.open).toBe(true);
      row.chooseRename();
      expect(row.menu().props.open).toBe(false);
      expect(row.rename).not.toHaveBeenCalled();
      act(() => row.menu().props.onNativeDismissed());
      expect(row.rename).toHaveBeenCalledWith(item);
      row.unmount();
    }
  );

  it.each(['ios', 'android'])(
    'gives the %s overflow button a native menu that runs the action itself',
    (platform) => {
      environment.platform.OS = platform;
      let tree: ReturnType<typeof create>;
      const rename = vi.fn();
      act(() => {
        tree = create(
          <BucketsPane
            canEdit
            items={[item]}
            onOpenItem={vi.fn()}
            onRenameItem={rename}
            onDeleteItem={vi.fn()}
          />
        );
      });
      // The row hands its menu the overflow button to draw.
      const trigger = tree!.root.findByType(NotesActionMenu).props.trigger;
      expect(trigger.type).toBe('IconMenu');
      const items: { title: string; onPress: () => void }[] =
        trigger.props.items;
      expect(items.map((menuItem) => menuItem.title)).toEqual([
        'Open',
        'Download',
        'Rename file',
        'Delete file',
      ]);
      act(() => items.find((m) => m.title === 'Rename file')!.onPress());
      expect(rename).toHaveBeenCalledWith(item);
      act(() => tree!.unmount());
    }
  );

  it('runs the action in the same tick on web', () => {
    environment.platform.OS = 'web';
    const row = renderRow();
    row.chooseRename();
    expect(row.menu().props.open).toBe(false);
    expect(row.rename).toHaveBeenCalledWith(item);
    row.unmount();
  });
});
