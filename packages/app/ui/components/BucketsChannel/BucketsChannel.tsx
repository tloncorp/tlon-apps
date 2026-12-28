import { FlashList, FlashListRef } from '@shopify/flash-list';
import type { BucketUpload } from '@tloncorp/shared/db';
import { formatBucketContents } from '@tloncorp/shared/logic';
import {
  Button,
  FilePreview,
  Icon,
  Pressable,
  Text,
  useIsWindowNarrow,
} from '@tloncorp/ui';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ScrollView, View, XStack, YStack, getTokenValue } from 'tamagui';

import { calculateBucketUploadProgress } from '../../../utils/bucketUploadProgress';
import { useSheetDismissalAction } from '../../hooks/useSheetDismissalAction';
import { ActionSheet, createActionGroups } from '../ActionSheet';
import { Badge } from '../Badge';
import { useContactName } from '../ContactNameV2';
import { TextInput } from '../Form';
import { IconMenu } from '../IconMenu';
import { ListItem } from '../ListItem';
import { NotesActionMenu } from '../NotesChannel/NotesActions';
import {
  OverflowMenuLabel,
  OverflowTriggerButton,
} from '../OverflowMenuButton';
import { actionGroupsToMenuItems } from '../actionMenuItems';
import { ScreenHeader, type ScreenHeaderAction } from '../ScreenHeader';
import { SearchBar } from '../SearchBar';
import { BucketsDropTarget } from './BucketsDropTarget';
import { BucketUploadCandidate } from './BucketsDropTarget.types';

export type BucketUploadState =
  | Exclude<BucketUpload['state'], 'completed'>
  | 'remote'
  | 'unconfirmed';

export type BucketItem = {
  id: string;
  kind: 'file' | 'folder';
  name: string;
  /** The last editor's user id. Rows show their name as the app does. */
  author: string;
  isBot?: boolean;
  modifiedLabel: string;
  sizeLabel?: string;
  /** Folder-only: what the folder holds, through every level beneath it. */
  fileCount?: number;
  folderCount?: number;
  mimeType?: string;
  previewUri?: string;
  /** Object identity used to invalidate session-local previews after replacement. */
  previewCacheKey?: string;
  previewCached?: boolean;
  previewImageLoaded?: boolean;
  /** Bytes, from the manifest. Present for published files. */
  size?: number;
  textContent?: string;
  uploadError?: string;
  uploadProgress?: number;
  uploadSize?: number;
  uploadState?: BucketUploadState;
};

export type BucketsPaneState = 'empty' | 'loading' | 'populated';

export type BucketSearchResult = BucketItem & {
  parentFolderId: string | null;
  pathLabel: string;
};

const bucketRowHeight = 72;
const bucketRowGap = 4;

/**
 * A Bucket's search and new buttons for a channel header, which the native
 * header shows as it does a notes channel's.
 */
export function createBucketsHeaderActions({
  canEdit,
  onNew,
  onSearch,
  showSearch = true,
}: {
  canEdit: boolean;
  onNew: () => void;
  onSearch: () => void;
  showSearch?: boolean;
}): ScreenHeaderAction[] {
  return [
    {
      id: 'BucketsSearchHeaderAction',
      icon: 'Search',
      label: 'Search files',
      onPress: onSearch,
      visible: showSearch,
      testID: 'BucketsSearchHeaderAction',
    },
    {
      id: 'BucketsNewHeaderAction',
      icon: 'Add',
      label: 'New',
      onPress: onNew,
      visible: canEdit,
      testID: 'BucketsNewHeaderAction',
    },
  ];
}

export function BucketsHeaderActions({
  canEdit,
  onNew,
  onSearch,
  showSearch = true,
}: {
  canEdit: boolean;
  onNew: () => void;
  onSearch: () => void;
  showSearch?: boolean;
}) {
  return (
    <>
      {showSearch ? (
        <ScreenHeader.IconButton
          accessibilityLabel="Search files"
          alignItems="center"
          aria-label="Search files"
          onPress={onSearch}
          testID="BucketsSearchHeaderAction"
          type="Search"
        />
      ) : null}
      {canEdit ? (
        <ScreenHeader.IconButton
          aria-label="New"
          onPress={onNew}
          testID="BucketsNewHeaderAction"
          type="Add"
        />
      ) : null}
    </>
  );
}

export function BucketsSearchScreen({
  bucketTitle = 'Project Files',
  query,
  results,
  onChangeQuery,
  onClose,
  onOpenResult,
}: {
  bucketTitle?: string;
  query: string;
  results: BucketSearchResult[];
  onChangeQuery: (query: string) => void;
  onClose: () => void;
  onOpenResult: (result: BucketSearchResult) => void;
}) {
  const isWindowNarrow = useIsWindowNarrow();
  const hasQuery = query.trim().length > 0;

  return (
    <YStack
      flex={1}
      minWidth={0}
      width="100%"
      height="100%"
      backgroundColor="$background"
    >
      <ScreenHeader
        backAction={onClose}
        borderBottom
        title={`Search ${bucketTitle}`}
        useHorizontalTitleLayout={!isWindowNarrow}
      />
      <YStack
        flex={1}
        minHeight={0}
        width="100%"
        maxWidth={760}
        marginHorizontal="auto"
        paddingHorizontal="$l"
        paddingTop="$2xl"
      >
        <XStack flexShrink={0} width="100%">
          <SearchBar
            autoFocus
            initialValue={query}
            onChangeQuery={onChangeQuery}
            onPressCancel={onClose}
            placeholder={`Search ${bucketTitle}`}
          />
        </XStack>

        {!hasQuery ? (
          <YStack alignItems="center" gap="$s" paddingTop="$3xl">
            <Text color="$secondaryText" size="$label/l" textAlign="center">
              Enter a search term to get started
            </Text>
            <Text color="$tertiaryText" size="$label/m" textAlign="center">
              Search filenames, folders, and members across this Bucket.
            </Text>
          </YStack>
        ) : results.length === 0 ? (
          <YStack alignItems="center" gap="$s" paddingTop="$3xl">
            <Text color="$secondaryText" size="$label/l" textAlign="center">
              No results found
            </Text>
            <Text color="$tertiaryText" size="$label/m" textAlign="center">
              Searched the entire Bucket.
            </Text>
          </YStack>
        ) : (
          <YStack flex={1} minHeight={0} paddingTop="$2xl">
            <XStack
              alignItems="center"
              justifyContent="space-between"
              gap="$l"
              paddingHorizontal="$s"
              paddingBottom="$m"
            >
              <Text color="$secondaryText" numberOfLines={1} size="$label/m">
                {results.length === 1
                  ? '1 result'
                  : `${results.length} results`}
              </Text>
              <Text color="$tertiaryText" numberOfLines={1} size="$label/m">
                Entire Bucket
              </Text>
            </XStack>
            <FlashList
              data={results}
              contentContainerStyle={{
                paddingBottom: getTokenValue('$2xl', 'size'),
              }}
              ItemSeparatorComponent={() => (
                <View height={getTokenValue('$xs', 'space')} />
              )}
              keyExtractor={(result) =>
                `${result.parentFolderId ?? 'root'}-${result.id}`
              }
              renderItem={({ item: result }) => (
                <BucketSearchRow result={result} onOpenResult={onOpenResult} />
              )}
            />
          </YStack>
        )}
      </YStack>
    </YStack>
  );
}

export function BucketsPane({
  canEdit,
  currentFolder,
  items,
  layout = 'stack',
  rootLabel = 'Project Files',
  selectedItemId,
  showBreadcrumb = true,
  state = 'populated',
  uploadAggregateProgress,
  uploadItems,
  onCopyItemLink,
  onDeleteItem,
  onDownloadItem,
  onCancelUpload,
  onFilesDropped,
  onMoveItem,
  onNavigateRoot,
  onOpenItem,
  onRenameItem,
  onRemoveFailedUploads,
  onRetryUpload,
}: {
  canEdit: boolean;
  currentFolder?: string | null;
  items: BucketItem[];
  layout?: 'stack' | 'takeover';
  rootLabel?: string;
  selectedItemId?: string | null;
  /** Off where the header above already names `currentFolder`. */
  showBreadcrumb?: boolean;
  state?: BucketsPaneState;
  uploadAggregateProgress?: number;
  uploadItems?: BucketItem[];
  onCopyItemLink?: (item: BucketItem) => void;
  onDeleteItem?: (item: BucketItem) => void;
  onDownloadItem?: (item: BucketItem) => void;
  onCancelUpload?: (item: BucketItem) => void;
  onFilesDropped?: (files: BucketUploadCandidate[]) => void;
  onMoveItem?: (item: BucketItem) => void;
  onNavigateRoot?: () => void;
  onOpenItem: (item: BucketItem) => void;
  onRenameItem?: (item: BucketItem) => void;
  onRemoveFailedUploads?: (items: BucketItem[]) => void;
  onRetryUpload?: (item: BucketItem) => void;
}) {
  const listRef = useRef<FlashListRef<BucketItem>>(null);
  const selectedIndex = selectedItemId
    ? items.findIndex((item) => item.id === selectedItemId)
    : -1;
  const trayItems = uploadItems ?? items.filter((item) => uploadStateFor(item));

  useEffect(() => {
    if (selectedIndex < 0) return;
    const timer = setTimeout(() => {
      listRef.current?.scrollToIndex({
        animated: true,
        index: selectedIndex,
        viewPosition: 0.5,
      });
    }, 0);

    return () => clearTimeout(timer);
  }, [selectedIndex]);

  const populated = state === 'populated' && items.length > 0;
  const breadcrumbShown = !!currentFolder && showBreadcrumb;
  const horizontalPadding = getTokenValue('$l', 'size');
  const topPadding = getTokenValue(breadcrumbShown ? '$xs' : '$m', 'size');

  return (
    <BucketsDropTarget
      disabled={!canEdit}
      dropLabel={currentFolder ?? rootLabel}
      flex={1}
      minHeight={0}
      onFilesDropped={onFilesDropped}
    >
      <YStack flex={1} minHeight={0} backgroundColor="$background">
        {currentFolder && breadcrumbShown ? (
          <BucketBreadcrumb
            rootLabel={rootLabel}
            folderLabel={currentFolder}
            onNavigateRoot={onNavigateRoot}
          />
        ) : null}
        {populated ? (
          <FlashList
            ref={listRef}
            data={items}
            contentContainerStyle={{
              paddingBottom: getTokenValue('$2xl', 'size'),
              paddingTop: topPadding,
            }}
            extraData={selectedItemId}
            ItemSeparatorComponent={() => <View height={bucketRowGap} />}
            keyExtractor={(item) => item.id}
            renderItem={({ item }) => (
              <YStack
                width="100%"
                maxWidth={layout === 'takeover' ? 'unset' : 760}
                marginHorizontal="auto"
                paddingHorizontal={horizontalPadding}
              >
                <BucketRow
                  canEdit={canEdit}
                  item={item}
                  selected={selectedItemId === item.id}
                  onCopyItemLink={onCopyItemLink}
                  onDeleteItem={onDeleteItem}
                  onDownloadItem={onDownloadItem}
                  onCancelUpload={onCancelUpload}
                  onMoveItem={onMoveItem}
                  onOpenItem={onOpenItem}
                  onRenameItem={onRenameItem}
                  onRetryUpload={onRetryUpload}
                />
              </YStack>
            )}
          />
        ) : (
          <ScrollView flex={1}>
            <YStack
              width="100%"
              maxWidth={layout === 'takeover' ? 'unset' : 760}
              marginHorizontal="auto"
              paddingHorizontal="$l"
              paddingTop={breadcrumbShown ? '$xs' : '$m'}
              paddingBottom="$2xl"
            >
              {state === 'loading' ? (
                <BucketsLoadingRows />
              ) : (
                <BucketsEmptyState canEdit={canEdit} />
              )}
            </YStack>
          </ScrollView>
        )}
        {trayItems.length > 0 ? (
          <BucketsUploadTray
            aggregateProgress={uploadAggregateProgress}
            items={trayItems}
            onRemoveFailedUploads={onRemoveFailedUploads}
            onRetryUpload={onRetryUpload}
          />
        ) : null}
      </YStack>
    </BucketsDropTarget>
  );
}

function BucketRow({
  canEdit,
  item,
  selected,
  onCopyItemLink,
  onDeleteItem,
  onDownloadItem,
  onCancelUpload,
  onMoveItem,
  onOpenItem,
  onRenameItem,
  onRetryUpload,
}: {
  canEdit: boolean;
  item: BucketItem;
  selected: boolean;
  onCopyItemLink?: (item: BucketItem) => void;
  onDeleteItem?: (item: BucketItem) => void;
  onDownloadItem?: (item: BucketItem) => void;
  onCancelUpload?: (item: BucketItem) => void;
  onMoveItem?: (item: BucketItem) => void;
  onOpenItem: (item: BucketItem) => void;
  onRenameItem?: (item: BucketItem) => void;
  onRetryUpload?: (item: BucketItem) => void;
}) {
  const [isHovered, setIsHovered] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
  const [open, setOpen] = useState(false);
  const isWindowNarrow = useIsWindowNarrow();
  const authorName = useContactName(item.author);
  // From the long-press sheet, rename, move and preview each present another
  // sheet, so they wait for it to finish dismissing. The overflow button's
  // native menu has already closed when it runs a command.
  const { dismissThenRun, onDismissed, presentationKey } =
    useSheetDismissalAction({
      open,
      onOpenChange: setOpen,
      waitForDismissal: Platform.OS !== 'web',
    });
  // Focus counts as well as hover. Keeping the trigger out of the DOM until
  // a pointer arrives put every action behind it -- delete included -- out of
  // reach of the keyboard and of anything driving the page through one.
  const showOverflow =
    Platform.OS !== 'web' || isWindowNarrow || isHovered || isFocused || open;
  const uploadState = uploadStateFor(item);
  const groups = useMemo(
    () =>
      createActionGroups(
        [
          'neutral',
          {
            title: item.kind === 'folder' ? 'Open folder' : 'Open',
            startIcon: item.kind === 'folder' ? 'Folder' : 'EyeOpen',
            action: () => onOpenItem(item),
          },
          item.kind === 'file' && {
            title: 'Download',
            startIcon: 'ArrowDown',
            action: () => onDownloadItem?.(item),
          },
          item.kind === 'file' &&
            onCopyItemLink && {
              title: 'Copy link',
              startIcon: 'Link',
              action: () => onCopyItemLink(item),
            },
        ],
        canEdit &&
          (onRenameItem || onMoveItem) && [
            'neutral',
            onRenameItem && {
              title: `Rename ${item.kind}`,
              startIcon: 'EditList',
              action: () => onRenameItem(item),
            },
            onMoveItem && {
              title: `Move ${item.kind}`,
              startIcon: 'Folder',
              action: () => onMoveItem(item),
            },
          ],
        canEdit &&
          onDeleteItem && [
            'negative',
            {
              title: `Delete ${item.kind}`,
              startIcon: 'Trash',
              action: () => onDeleteItem(item),
            },
          ]
      ),
    [
      item,
      canEdit,
      onOpenItem,
      onDownloadItem,
      onCopyItemLink,
      onRenameItem,
      onMoveItem,
      onDeleteItem,
    ]
  );
  const menuItems = useMemo(() => actionGroupsToMenuItems(groups), [groups]);
  // On a phone the row's overflow button opens a native menu. A long press on
  // the row still opens the sheet below, header and all.
  const trigger =
    Platform.OS !== 'web' ? (
      <IconMenu
        items={menuItems}
        accessibilityLabel={`Actions for ${item.name}`}
        testID={`BucketsItemActions-${item.id}`}
      >
        <OverflowMenuLabel paddingHorizontal="$xs" paddingVertical="$xs" />
      </IconMenu>
    ) : showOverflow ? (
      <OverflowTriggerButton
        aria-label={`Actions for ${item.name}`}
        onFocus={() => setIsFocused(true)}
        onBlur={() => setIsFocused(false)}
        onPress={(event) => {
          event.stopPropagation();
          if (isWindowNarrow) {
            setOpen((currentOpen) => !currentOpen);
          }
        }}
        paddingHorizontal="$xs"
        paddingVertical="$xs"
        testID={`BucketsItemActions-${item.id}`}
      />
    ) : null;

  return (
    <Pressable
      accessible={Platform.OS === 'web' ? undefined : !uploadState}
      aria-label={
        uploadState
          ? undefined
          : `${item.kind === 'folder' ? 'Folder' : 'File'} ${item.name}`
      }
      onLongPress={() => {
        if (!uploadState) setOpen(true);
      }}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      // The row takes focus before the trigger does, so revealing it only on
      // the trigger's own focus would mean tab could never reach it.
      onFocus={() => setIsFocused(true)}
      onBlur={() => setIsFocused(false)}
      onPress={() => {
        if (!uploadState) onOpenItem(item);
      }}
      testID={`BucketsItem-${item.id}`}
    >
      <ListItem
        alignItems="stretch"
        backgroundColor={selected ? '$shadow' : '$transparent'}
        borderRadius="$xl"
        gap="$l"
        hoverStyle={{ backgroundColor: '$secondaryBackground' }}
        minHeight={bucketRowHeight}
        padding="$l"
      >
        <BucketItemIcon item={item} />
        <ListItem.MainContent
          minWidth={0}
          minHeight="$4xl"
          height="auto"
          gap={uploadState ? '$xs' : undefined}
        >
          <ListItem.Title
            color="$primaryText"
            fontWeight="400"
            letterSpacing={0}
            size="$body"
          >
            {item.name}
          </ListItem.Title>
          <BucketItemMetadata authorName={authorName} item={item} />
        </ListItem.MainContent>
        <ListItem.EndContent minWidth="$3xl">
          {uploadState === 'failed' ||
          uploadState === 'interrupted' ||
          uploadState === 'unconfirmed' ? (
            <XStack alignItems="center" gap="$xs">
              <UploadAction
                accessibilityLabel={`Remove ${item.name} from uploads`}
                label="Remove"
                onPress={() => onCancelUpload?.(item)}
                testID={`BucketsRemoveUpload-${item.id}`}
              />
              <UploadAction
                accessibilityLabel={
                  uploadState === 'interrupted'
                    ? `Select ${item.name} again`
                    : uploadState === 'unconfirmed'
                      ? `Check upload of ${item.name}`
                      : `Retry uploading ${item.name}`
                }
                accent="positive"
                label={
                  uploadState === 'interrupted'
                    ? 'Select file'
                    : uploadState === 'unconfirmed'
                      ? 'Check'
                      : 'Retry'
                }
                onPress={() => onRetryUpload?.(item)}
                testID={`BucketsRetryUpload-${item.id}`}
              />
            </XStack>
          ) : uploadState === 'cleanup-blocked' ||
            uploadState === 'cleanup-pending' ? (
            <XStack alignItems="center" gap="$xs">
              {item.uploadError && (
                <UploadAction
                  accessibilityLabel={`Dismiss cleanup notice for ${item.name}`}
                  label="Dismiss"
                  onPress={() => onCancelUpload?.(item)}
                  testID={`BucketsDismissCleanup-${item.id}`}
                />
              )}
              <UploadAction
                accessibilityLabel={`Retry cleanup of ${item.name}`}
                label="Retry"
                onPress={() => onRetryUpload?.(item)}
                testID={`BucketsRetryCleanup-${item.id}`}
              />
            </XStack>
          ) : uploadState === 'canceling' ||
            uploadState === 'remote' ? null : uploadState ? (
            <UploadAction
              accessibilityLabel={`Cancel uploading ${item.name}`}
              label="Cancel"
              onPress={() => onCancelUpload?.(item)}
              testID={`BucketsCancelUpload-${item.id}`}
            />
          ) : showOverflow ? (
            <NotesActionMenu
              key={presentationKey}
              groups={groups}
              header={{
                icon: item.kind === 'folder' ? 'Folder' : 'Attachment',
                subtitle: metadataLabel(item, authorName),
                title: item.name,
              }}
              open={open}
              onAction={(action) => dismissThenRun(() => action?.())}
              onOpenChange={setOpen}
              onNativeDismissed={onDismissed}
              trigger={trigger}
            />
          ) : item.kind === 'folder' ? (
            <Icon color="$tertiaryText" size="$m" type="ChevronRight" />
          ) : null}
        </ListItem.EndContent>
      </ListItem>
    </Pressable>
  );
}

function BucketSearchRow({
  result,
  onOpenResult,
}: {
  result: BucketSearchResult;
  onOpenResult: (result: BucketSearchResult) => void;
}) {
  const authorName = useContactName(result.author);
  return (
    <Pressable
      aria-label={`Open ${result.name} in ${result.pathLabel}`}
      onPress={() => onOpenResult(result)}
      testID={`BucketsSearchResult-${result.id}`}
    >
      <ListItem
        alignItems="stretch"
        borderRadius="$xl"
        gap="$l"
        hoverStyle={{ backgroundColor: '$secondaryBackground' }}
        padding="$l"
      >
        <BucketItemIcon item={result} />
        <ListItem.MainContent minWidth={0}>
          <ListItem.Title
            color="$primaryText"
            fontWeight="400"
            letterSpacing={0}
            numberOfLines={1}
            size="$body"
          >
            {result.name}
          </ListItem.Title>
          <XStack alignItems="center" gap="$xs" minWidth={0}>
            <Text
              color="$tertiaryText"
              flexShrink={1}
              numberOfLines={1}
              size="$label/m"
            >
              {result.pathLabel}
              {result.kind === 'file' && authorName ? ` · ${authorName}` : ''}
            </Text>
            {result.isBot ? (
              <Badge type="neutral" size="micro" text="Bot" />
            ) : null}
          </XStack>
        </ListItem.MainContent>
        <ListItem.EndContent minWidth="$xl">
          <Icon color="$tertiaryText" size="$m" type="ChevronRight" />
        </ListItem.EndContent>
      </ListItem>
    </Pressable>
  );
}

/** Rename one entry. Mirrors the new-folder form. */
export function BucketsRenameSheet({
  item,
  onOpenChange,
  onRename,
}: {
  item: BucketItem | null;
  onOpenChange: (open: boolean) => void;
  onRename: (name: string) => void;
}) {
  const [name, setName] = useState('');
  const isWeb = Platform.OS === 'web';
  const trimmed = name.trim();

  useEffect(() => {
    if (item) setName(item.name);
  }, [item]);

  const submit = () => {
    if (!trimmed || trimmed === item?.name) return;
    onRename(trimmed);
    onOpenChange(false);
  };

  return (
    <ActionSheet
      closeButton={isWeb}
      dialogContentProps={{ width: 420, maxWidth: '90%', minWidth: 320 }}
      moveOnKeyboardChange
      open={item !== null}
      onOpenChange={onOpenChange}
      modal
      snapPointsMode="fit"
      title="Rename"
      unmountOnClose
    >
      <ActionSheet.SimpleHeader
        title="Rename"
        subtitle={
          item?.kind === 'folder' ? 'Rename this folder' : 'Rename this file'
        }
      />
      <ActionSheet.Content testID="BucketsRenameForm">
        <ActionSheet.FormBlock>
          <YStack gap="$s">
            <Text color="$secondaryText" size="$label/s">
              Name
            </Text>
            <TextInput
              autoFocus
              maxLength={120}
              onChangeText={setName}
              onSubmitEditing={submit}
              placeholder="Name"
              returnKeyType="done"
              testID="BucketsRenameNameInput"
              value={name}
            />
          </YStack>
        </ActionSheet.FormBlock>
        <ActionSheet.FormBlock>
          <XStack alignItems="center" gap="$m" justifyContent="flex-end">
            <Button
              label="Cancel"
              onPress={() => onOpenChange(false)}
              preset="minimal"
            />
            <Button
              centered
              disabled={!trimmed || trimmed === item?.name}
              label="Rename"
              onPress={submit}
              preset="primary"
            />
          </XStack>
        </ActionSheet.FormBlock>
      </ActionSheet.Content>
    </ActionSheet>
  );
}

/**
 * Move one entry into another folder.
 *
 * Destinations exclude the entry itself and everything under it -- the host
 * refuses both, and offering them would only produce an error.
 */
export function BucketsMoveSheet({
  destinations,
  item,
  rootLabel,
  onMove,
  onOpenChange,
}: {
  destinations: { id: number; name: string }[];
  item: BucketItem | null;
  rootLabel: string;
  onMove: (parentId: number | null) => void;
  onOpenChange: (open: boolean) => void;
}) {
  const isWeb = Platform.OS === 'web';
  const choose = (parentId: number | null) => {
    onMove(parentId);
    onOpenChange(false);
  };

  return (
    <ActionSheet
      closeButton={isWeb}
      dialogContentProps={{ width: 420, maxWidth: '90%', minWidth: 320 }}
      open={item !== null}
      onOpenChange={onOpenChange}
      modal
      snapPointsMode="fit"
      title="Move"
      unmountOnClose
    >
      <ActionSheet.SimpleHeader
        title="Move"
        subtitle={item ? `Choose where to put ${item.name}` : 'Choose a folder'}
      />
      <ActionSheet.Content testID="BucketsMoveForm">
        <ActionSheet.ActionGroup accent="neutral">
          <ActionSheet.Action
            action={{
              title: rootLabel,
              startIcon: 'Home',
              action: () => choose(null),
            }}
            testID="BucketsMoveToRoot"
          />
          {destinations.map((folder) => (
            <ActionSheet.Action
              key={folder.id}
              action={{
                title: folder.name,
                startIcon: 'Folder',
                action: () => choose(folder.id),
              }}
              testID={`BucketsMoveTo-${folder.id}`}
            />
          ))}
        </ActionSheet.ActionGroup>
      </ActionSheet.Content>
    </ActionSheet>
  );
}

export function BucketsNewSheet({
  open,
  onChoosePhotos,
  onNewFolder,
  onOpenChange,
  onUploadFiles,
}: {
  open: boolean;
  onChoosePhotos: () => void;
  onNewFolder: (name: string) => void;
  onOpenChange: (open: boolean) => void;
  onUploadFiles: () => void;
}) {
  const [view, setView] = useState<'actions' | 'folder'>('actions');
  const [folderName, setFolderName] = useState('');
  const isWeb = Platform.OS === 'web';
  const normalizedFolderName = folderName.trim();
  // The system pickers cannot present while the sheet is still dismissing.
  const { dismissThenRun, onDismissed, presentationKey } =
    useSheetDismissalAction({
      open,
      onOpenChange,
    });

  useEffect(() => {
    if (open) {
      setView('actions');
      setFolderName('');
    }
  }, [open]);

  const createFolder = () => {
    if (!normalizedFolderName) return;
    onNewFolder(normalizedFolderName);
    onOpenChange(false);
  };

  return (
    <ActionSheet
      key={presentationKey}
      closeButton={isWeb}
      dialogContentProps={{ width: 420, maxWidth: '90%', minWidth: 320 }}
      moveOnKeyboardChange
      open={open}
      onOpenChange={onOpenChange}
      onNativeDismissed={onDismissed}
      modal
      snapPointsMode="fit"
      title={view === 'folder' ? 'New folder' : 'New'}
      unmountOnClose
    >
      {view === 'actions' ? (
        <>
          <ActionSheet.SimpleHeader
            title="New"
            subtitle="Add something to this folder"
          />
          <ActionSheet.Content>
            <ActionSheet.ActionGroup accent="neutral">
              <ActionSheet.Action
                action={{
                  title: 'Upload files',
                  startIcon: 'Attachment',
                  action: () => dismissThenRun(onUploadFiles),
                }}
                testID="BucketsUploadFilesAction"
              />
              <ActionSheet.Action
                action={{
                  title: 'Choose photos',
                  startIcon: 'Camera',
                  action: () => dismissThenRun(onChoosePhotos),
                }}
                testID="BucketsChoosePhotosAction"
              />
              <ActionSheet.Action
                action={{
                  title: 'New folder',
                  startIcon: 'Folder',
                  action: () => setView('folder'),
                }}
                testID="BucketsNewFolderAction"
              />
            </ActionSheet.ActionGroup>
          </ActionSheet.Content>
        </>
      ) : (
        <>
          <ActionSheet.SimpleHeader
            title="New folder"
            subtitle="Add it to this folder"
          />
          <ActionSheet.Content testID="BucketsNewFolderForm">
            <ActionSheet.FormBlock>
              <YStack gap="$s">
                <Text color="$secondaryText" size="$label/s">
                  Name
                </Text>
                <TextInput
                  autoFocus
                  maxLength={120}
                  onChangeText={setFolderName}
                  onSubmitEditing={createFolder}
                  placeholder="Folder name"
                  returnKeyType="done"
                  testID="BucketsNewFolderNameInput"
                  value={folderName}
                />
              </YStack>
            </ActionSheet.FormBlock>
            <ActionSheet.FormBlock>
              <XStack alignItems="center" gap="$m" justifyContent="flex-end">
                <Button
                  label="Cancel"
                  onPress={() => onOpenChange(false)}
                  preset="minimal"
                />
                <Button
                  centered
                  disabled={!normalizedFolderName}
                  label="Create folder"
                  onPress={createFolder}
                  preset="primary"
                />
              </XStack>
            </ActionSheet.FormBlock>
          </ActionSheet.Content>
        </>
      )}
    </ActionSheet>
  );
}

function BucketItemIcon({ item }: { item: BucketItem }) {
  if (item.kind === 'folder') {
    return <ListItem.SystemIcon icon="Folder" />;
  }

  return (
    <YStack
      width="$4xl"
      height="$4xl"
      alignItems="center"
      justifyContent="center"
      borderRadius="$s"
      backgroundColor="$secondaryBackground"
      overflow="hidden"
    >
      <FilePreview
        fileExtensionLabel={
          FilePreview.fileExtensionFrom({
            filename: item.name,
            mimeType: item.mimeType,
          }) ?? undefined
        }
        size="s"
      />
    </YStack>
  );
}

function BucketItemMetadata({
  authorName,
  item,
}: {
  authorName: string;
  item: BucketItem;
}) {
  if (item.kind === 'folder') {
    return <ListItem.Subtitle>{folderContentsLabel(item)}</ListItem.Subtitle>;
  }

  const uploadState = uploadStateFor(item);
  if (uploadState === 'failed') {
    return (
      <XStack alignItems="center" gap="$xs" minWidth={0}>
        <Text
          aria-live="polite"
          color="$negativeActionText"
          numberOfLines={2}
          size="$label/m"
        >
          Upload failed
          {item.uploadError ? ` · ${item.uploadError}` : ''}
        </Text>
      </XStack>
    );
  }

  if (uploadState && uploadState !== 'queued' && uploadState !== 'uploading') {
    const label = {
      canceling: 'Canceling…',
      confirming: 'Finishing…',
      'cleanup-pending': item.uploadError ?? 'Cleanup pending',
      'cleanup-blocked': item.uploadError ?? 'Cleanup could not be confirmed',
      interrupted: item.uploadError ?? 'Interrupted — select the file again',
      remote: item.uploadError ?? 'Upload pending',
      unconfirmed: item.uploadError ?? 'Awaiting confirmation',
    }[uploadState];
    return (
      <Text
        aria-live="polite"
        color="$tertiaryText"
        numberOfLines={3}
        size="$label/m"
      >
        {label}
      </Text>
    );
  }

  if (uploadState === 'queued') {
    return (
      <Text color="$tertiaryText" numberOfLines={1} size="$label/m">
        Waiting to upload
      </Text>
    );
  }

  if (uploadState === 'uploading') {
    return (
      <XStack alignItems="center" gap="$s" minWidth={0}>
        <XStack alignItems="center" gap="$xs" flex={1} minWidth={0}>
          <Text
            color="$tertiaryText"
            flexShrink={1}
            numberOfLines={1}
            size="$label/m"
          >
            {authorName}
          </Text>
          {item.isBot ? <Badge type="neutral" size="micro" text="Bot" /> : null}
          <Text
            color="$tertiaryText"
            flexShrink={1}
            numberOfLines={1}
            size="$label/m"
          >
            · Uploading
          </Text>
        </XStack>
        <UploadProgress progress={item.uploadProgress ?? 0} />
      </XStack>
    );
  }

  return (
    <XStack alignItems="center" gap="$xs" minWidth={0}>
      <Text
        color="$tertiaryText"
        flexShrink={1}
        numberOfLines={1}
        size="$label/m"
      >
        {authorName}
      </Text>
      {item.isBot ? <Badge type="neutral" size="micro" text="Bot" /> : null}
      <Text
        color="$tertiaryText"
        flexShrink={1}
        numberOfLines={1}
        size="$label/m"
      >
        · {item.modifiedLabel}
        {item.sizeLabel ? ` · ${item.sizeLabel}` : ''}
      </Text>
    </XStack>
  );
}

// The root segment navigates to the root, not up one level. The crumb is
// abbreviated to "Root / <current>", so from Root/A/B it reads as though it
// would land at the root -- going to A instead is the label lying.
function BucketBreadcrumb({
  folderLabel,
  rootLabel,
  onNavigateRoot,
}: {
  folderLabel: string;
  rootLabel: string;
  onNavigateRoot?: () => void;
}) {
  return (
    <XStack
      alignItems="center"
      gap="$m"
      maxWidth={760}
      width="100%"
      marginHorizontal="auto"
      paddingHorizontal="$xl"
      paddingTop="$l"
      paddingBottom="$s"
    >
      {onNavigateRoot ? (
        <Pressable onPress={onNavigateRoot} hitSlop={8}>
          <Text color="$secondaryText" size="$label/l">
            {rootLabel}
          </Text>
        </Pressable>
      ) : (
        <Text color="$secondaryText" size="$label/l">
          {rootLabel}
        </Text>
      )}
      <Text color="$tertiaryText" size="$label/l">
        /
      </Text>
      <Text color="$primaryText" numberOfLines={1} size="$label/l">
        {folderLabel}
      </Text>
    </XStack>
  );
}

function UploadProgress({ progress }: { progress: number }) {
  const normalizedProgress = Math.max(0, Math.min(100, progress));
  return (
    <XStack alignItems="center" gap="$s" flexShrink={0}>
      <View
        width={54}
        height={2}
        backgroundColor="$border"
        borderRadius="$xl"
        overflow="hidden"
      >
        <View
          height="100%"
          width={`${normalizedProgress}%`}
          backgroundColor="$positiveActionText"
        />
      </View>
      <Text color="$positiveActionText" size="$label/m">
        {normalizedProgress}%
      </Text>
    </XStack>
  );
}

function BucketsUploadTray({
  aggregateProgress,
  items,
  onRemoveFailedUploads,
  onRetryUpload,
}: {
  aggregateProgress?: number;
  items: BucketItem[];
  onRemoveFailedUploads?: (items: BucketItem[]) => void;
  onRetryUpload?: (item: BucketItem) => void;
}) {
  const insets = useSafeAreaInsets();
  // Unconfirmed uploads may already have published. Include them in
  // session-only removal, never in the action that restarts file transfers.
  const removable = items.filter((item) => {
    const state = uploadStateFor(item);
    return state === 'failed' || state === 'unconfirmed';
  });
  const failedItems = removable.filter(
    (item) => uploadStateFor(item) === 'failed'
  );
  const activeItems = items.filter((item) => {
    const state = uploadStateFor(item);
    return (
      state === 'queued' || state === 'uploading' || state === 'confirming'
    );
  });
  const pendingCount = items.length - activeItems.length - failedItems.length;
  const activeProgress =
    aggregateProgress ??
    calculateBucketUploadProgress(
      activeItems.map((item) => ({
        progress: item.uploadProgress ?? 0,
        size: item.uploadSize ?? 0,
      }))
    );
  const title =
    activeItems.length > 0
      ? `${activeItems.length} ${activeItems.length === 1 ? 'upload' : 'uploads'} in progress`
      : failedItems.length > 0
        ? `${failedItems.length} ${failedItems.length === 1 ? 'upload' : 'uploads'} failed`
        : 'Upload status';

  return (
    <XStack
      aria-live="polite"
      alignItems="center"
      borderTopColor="$border"
      borderTopWidth={1}
      backgroundColor="$background"
      gap="$m"
      minHeight={64}
      paddingHorizontal="$l"
      paddingTop="$l"
      paddingBottom={Math.max(insets.bottom, 16)}
    >
      <YStack
        width="$3xl"
        height="$3xl"
        alignItems="center"
        justifyContent="center"
        borderRadius="$l"
        backgroundColor={
          failedItems.length > 0
            ? '$negativeBackground'
            : '$secondaryBackground'
        }
      >
        <Icon
          color={
            failedItems.length > 0
              ? '$negativeActionText'
              : '$positiveActionText'
          }
          size="$m"
          type="Attachment"
        />
      </YStack>
      <YStack flex={1} minWidth={0} gap="$xs">
        <Text color="$primaryText" numberOfLines={1} size="$label/l">
          {title}
        </Text>
        <Text color="$tertiaryText" numberOfLines={1} size="$label/s">
          {pendingCount || (activeItems.length && failedItems.length)
            ? [
                pendingCount && `${pendingCount} pending`,
                activeItems.length &&
                  failedItems.length &&
                  `${failedItems.length} failed`,
              ]
                .filter(Boolean)
                .join(' · ')
            : 'You can keep browsing'}
        </Text>
      </YStack>
      {removable.length > 0 && onRemoveFailedUploads ? (
        <UploadAction
          accessibilityLabel={
            removable.length !== failedItems.length
              ? 'Remove failed and unconfirmed uploads'
              : failedItems.length === 1
                ? 'Remove failed upload'
                : 'Remove failed uploads'
          }
          label={
            removable.length === 1
              ? 'Remove'
              : removable.length === failedItems.length
                ? 'Remove failed'
                : 'Remove stalled'
          }
          onPress={() => onRemoveFailedUploads(removable)}
          testID="BucketsRemoveFailedUploads"
        />
      ) : null}
      {failedItems.length > 0 ? (
        <UploadAction
          accessibilityLabel={
            failedItems.length === 1
              ? 'Retry failed upload'
              : 'Retry all failed uploads'
          }
          accent="negative"
          label={failedItems.length === 1 ? 'Retry' : 'Retry all'}
          onPress={() => failedItems.forEach((item) => onRetryUpload?.(item))}
          testID="BucketsRetryFailedUploads"
        />
      ) : activeItems.length ? (
        <UploadProgress progress={activeProgress} />
      ) : null}
    </XStack>
  );
}

function UploadAction({
  accessibilityLabel,
  accent = 'neutral',
  label,
  onPress,
  testID,
}: {
  accessibilityLabel?: string;
  accent?: 'neutral' | 'positive' | 'negative';
  label: string;
  onPress: () => void;
  testID: string;
}) {
  return (
    <Pressable
      render={Platform.OS === 'web' ? 'button' : undefined}
      aria-label={accessibilityLabel ?? label}
      role="button"
      borderWidth={0}
      backgroundColor="transparent"
      alignItems="center"
      justifyContent="center"
      minHeight={44}
      minWidth={44}
      borderRadius="$l"
      hoverStyle={{ backgroundColor: '$secondaryBackground' }}
      onPress={(event) => {
        event.stopPropagation();
        onPress();
      }}
      paddingHorizontal="$s"
      testID={testID}
    >
      <Text
        color={
          accent === 'positive'
            ? '$positiveActionText'
            : accent === 'negative'
              ? '$negativeActionText'
              : '$secondaryText'
        }
        fontWeight="600"
        size="$label/m"
      >
        {label}
      </Text>
    </Pressable>
  );
}

function uploadStateFor(item: BucketItem): BucketUploadState | null {
  if (item.uploadState) return item.uploadState;
  return item.uploadProgress !== undefined ? 'uploading' : null;
}

function BucketsLoadingRows() {
  return (
    <YStack gap="$xs" accessibilityLabel="Loading files">
      {[0, 1, 2, 3].map((index) => (
        <ListItem key={index} padding="$l" gap="$l">
          <View
            width="$4xl"
            height="$4xl"
            borderRadius="$s"
            backgroundColor="$secondaryBackground"
          />
          <ListItem.MainContent gap="$m">
            <View
              width={index % 2 === 0 ? '55%' : '72%'}
              height="$m"
              borderRadius="$xl"
              backgroundColor="$secondaryBackground"
            />
            <View
              width={index % 2 === 0 ? '72%' : '48%'}
              height="$s"
              borderRadius="$xl"
              backgroundColor="$secondaryBackground"
            />
          </ListItem.MainContent>
        </ListItem>
      ))}
    </YStack>
  );
}

function BucketsEmptyState({ canEdit }: { canEdit: boolean }) {
  return (
    <YStack
      alignItems="center"
      justifyContent="center"
      gap="$s"
      minHeight={260}
      padding="$2xl"
    >
      <ListItem.SystemIcon icon="Folder" />
      <Text color="$secondaryText" size="$label/l" textAlign="center">
        This folder is empty
      </Text>
      {canEdit ? (
        <Text color="$tertiaryText" size="$label/m" textAlign="center">
          Use New to upload files or create a folder.
        </Text>
      ) : null}
    </YStack>
  );
}

function folderContentsLabel(item: BucketItem) {
  return formatBucketContents({
    fileCount: item.fileCount ?? 0,
    folderCount: item.folderCount ?? 0,
  });
}

function metadataLabel(item: BucketItem, authorName: string) {
  if (item.kind === 'folder') {
    return folderContentsLabel(item);
  }

  return [authorName, item.modifiedLabel, item.sizeLabel]
    .filter(Boolean)
    .join(' · ');
}
