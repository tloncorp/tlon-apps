import { NavigationContext } from '@react-navigation/native';
import {
  type BucketsEntry,
  type BucketsFlag,
  isBotUserId,
  supportsVirtualBots,
} from '@tloncorp/api';
import * as db from '@tloncorp/shared/db';
import { ConfirmDialog, Text, useToast } from '@tloncorp/ui';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import {
  ReactElement,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Linking, useWindowDimensions } from 'react-native';

import {
  ChannelHeader,
  ChannelHeaderItemsProvider,
  ChannelNestedSidebar,
  ScreenHeader,
  XStack,
  YStack,
  useCalm,
  useCanWrite,
  useContactIndex,
  useCurrentUserId,
  useHideChannelHeader,
  useIsWindowNarrow,
  useRegisterChannelHeaderItem,
} from '../../ui';
import {
  BucketFileViewer,
  BucketItem,
  BucketSearchResult,
  BucketUploadCandidate,
  BucketsHeaderActions,
  createBucketsHeaderActions,
  BucketsMoveSheet,
  BucketsNewSheet,
  BucketsRenameSheet,
  BucketsPane,
  BucketsSearchScreen,
} from '../../ui/components/BucketsChannel';
import { resolveContactNameProps } from '../../ui/components/contactNameResolver';
import { pushBucketEntry } from './bucketEntryRoute';
import { buildBucketFolderCounts } from './bucketFolderCounts';
import { ShareBucketFileSheet } from './ShareBucketFileSheet';
import { bucketLinkCopiedMessage, copyPendingText } from './bucketLinkCopy';
import { imagePickerAssetsToBucketUploadCandidates } from './bucketMediaPicker';
import { findUploadShadowEntryIds } from './bucketUploadReconciliation';
import { useBucketPreview } from './useBucketPreview';
import { getBucketPreviewFiles } from './bucketPreviewFiles';
import {
  formatBucketTimestamp,
  formatFileSize,
  useLiveBucket,
} from './useLiveBucket';

type SearchOrigin = {
  activeFolderId: number | null;
  selectedItemId: string | null;
};

export function toItem(
  entry: BucketsEntry,
  folderCounts?: ReadonlyMap<number, db.BucketCounts>
): BucketItem {
  if (entry.kind === 'folder') {
    const counts = folderCounts?.get(entry.id);
    return {
      author: entry.updatedBy,
      fileCount: counts?.fileCount ?? 0,
      folderCount: counts?.folderCount ?? 0,
      id: String(entry.id),
      isBot: isBotUserId(entry.updatedBy),
      kind: 'folder',
      modifiedLabel: formatBucketTimestamp(entry.updatedAt),
      name: entry.name,
    };
  }

  return {
    author: entry.updatedBy,
    isBot: isBotUserId(entry.updatedBy),
    id: String(entry.id),
    kind: 'file',
    mimeType: entry.file.mime,
    modifiedLabel: formatBucketTimestamp(entry.updatedAt),
    name: entry.name,
    // Files are always fetched through a short-lived read grant, so there is
    // no URL to show until one is issued.
    previewUri: undefined,
    previewCacheKey: JSON.stringify([
      entry.file.objectKey,
      entry.file.checksum,
    ]),
    size: entry.file.size,
    sizeLabel: formatFileSize(entry.file.size),
    uploadSize: entry.file.status === 'pending' ? entry.file.size : undefined,
    uploadError:
      entry.file.status === 'failed'
        ? 'The object was not finalized'
        : undefined,
    uploadProgress: entry.file.status === 'pending' ? 0 : undefined,
    uploadState:
      entry.file.status === 'pending'
        ? 'uploading'
        : entry.file.status === 'failed'
          ? 'failed'
          : undefined,
  };
}

function sortItems(items: BucketItem[]) {
  return [...items].sort((left, right) => {
    if (left.kind !== right.kind) return left.kind === 'folder' ? -1 : 1;
    return left.name.localeCompare(right.name);
  });
}

function pathLabelFor(
  entry: BucketsEntry,
  entriesById: ReadonlyMap<number, BucketsEntry>,
  rootLabel: string
) {
  const names: string[] = [];
  let parentId = entry.parentId;
  while (parentId !== null) {
    const parent = entriesById.get(parentId);
    if (!parent) break;
    names.unshift(parent.name);
    parentId = parent.parentId;
  }
  return [rootLabel, ...names].join(' / ');
}

export function BucketsLiveChannel({
  channel: providedChannel,
  embedded = false,
  flag,
  folderId = null,
  viewport = 'responsive',
}: {
  channel?: db.Channel;
  embedded?: boolean;
  flag: BucketsFlag;
  /** The folder a pushed `BucketFolder` route stands in; null is the root. */
  folderId?: number | null;
  viewport?: 'mobile' | 'responsive';
}) {
  const { height: windowHeight } = useWindowDimensions();
  const isWindowNarrow = useIsWindowNarrow();
  // A pushed folder is a stack screen at any width. Laid out as the split it
  // would navigate in place beneath a header that names one folder and leads
  // back to the screen it was pushed from.
  const isMobileLayout =
    viewport === 'mobile' || isWindowNarrow || folderId !== null;
  // Absent outside a navigator, which is where the fixtures mount this.
  const navigation = useContext(NavigationContext);
  // The narrow layout pushes a route for each folder and file, as a notebook
  // does, so the stack's back gestures and caret climb one level at a time.
  // The desktop split keeps the open folder in the pane, beside the sidebar
  // that lists the root's folders.
  const pushesRoutes = embedded && isMobileLayout && navigation !== undefined;
  const live = useLiveBucket(flag);
  const [sharing, setSharing] = useState<{
    channel: string;
    id: number;
    owner: string;
    updatedAt: number;
  } | null>(null);
  const showToast = useToast();
  const [activeFolderId, setActiveFolderId] = useState<number | null>(folderId);
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [newSheetOpen, setNewSheetOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchOrigin, setSearchOrigin] = useState<SearchOrigin | null>(null);
  const [query, setQuery] = useState('');
  const preview = useBucketPreview(live.readGrant, `${flag.host}/${flag.name}`);
  const previewItem = preview.item;
  const currentPreviewId = useRef(previewItem?.id);
  useLayoutEffect(() => {
    currentPreviewId.current = previewItem?.id;
    return () => {
      currentPreviewId.current = undefined;
    };
  }, [previewItem?.id]);
  const previewFiles = previewItem
    ? getBucketPreviewFiles(live.entries, Number(previewItem.id)).map((entry) =>
        toItem(entry)
      )
    : [];
  const [operationError, setOperationError] = useState<string | null>(null);
  const [itemPendingDeletion, setItemPendingDeletion] =
    useState<BucketItem | null>(null);
  const [itemPendingRename, setItemPendingRename] = useState<BucketItem | null>(
    null
  );
  const [itemPendingMove, setItemPendingMove] = useState<BucketItem | null>(
    null
  );
  const currentUserId = useCurrentUserId();
  // Search and preview both replace the pane with a screen that draws its own
  // header. Leaving the channel header mounted stacks two of them, with two
  // competing back controls.
  useHideChannelHeader(embedded && (previewItem !== null || searchOpen));
  const [mediaLibraryPermissionStatus, requestMediaLibraryPermission] =
    ImagePicker.useMediaLibraryPermissions();
  const entries = useMemo(() => live.entries, [live.entries]);
  const entriesById = useMemo(
    () => new Map(entries.map((entry) => [entry.id, entry])),
    [entries]
  );
  const folderCounts = useMemo(
    () => buildBucketFolderCounts(entries),
    [entries]
  );
  const suppressedIds = useMemo(
    () => findUploadShadowEntryIds(live.uploads),
    [live.uploads]
  );
  const serverEntries = useMemo(
    () => entries.filter((entry) => !suppressedIds.has(entry.id)),
    [entries, suppressedIds]
  );
  // The Bucket's title is its channel's, which %groups maintains -- so it is
  // read from the channel rather than kept a second time alongside the
  // manifest.
  const rootLabel = providedChannel?.title ?? 'Bucket';
  const activeFolderCandidate =
    activeFolderId === null ? undefined : entriesById.get(activeFolderId);
  const activeFolder =
    activeFolderCandidate?.kind === 'folder'
      ? activeFolderCandidate
      : undefined;
  // Someone else can delete the folder we are standing in. Without this the
  // pane keeps filtering on an id nothing has, so it shows an empty list that
  // goBack cannot leave -- it reads the parent off the folder that is gone.
  // A pushed folder leaves its route instead, along with anything opened on
  // top of it; the ref keeps a second pass from popping the route below.
  // Neither happens before the manifest is known: a link opened cold reads an
  // empty Bucket first, and would leave a folder that is about to arrive.
  const leftDeletedFolder = useRef(false);
  useEffect(() => {
    if (activeFolderId === null || activeFolder) return;
    if (live.loading || !live.manifestKnown) return;
    if (pushesRoutes && folderId !== null) {
      if (leftDeletedFolder.current) return;
      leftDeletedFolder.current = true;
      navigation?.goBack();
      return;
    }
    setActiveFolderId(null);
    setSelectedItemId(null);
  }, [
    activeFolder,
    activeFolderId,
    folderId,
    live.loading,
    live.manifestKnown,
    navigation,
    pushesRoutes,
  ]);
  const rootFolders = serverEntries.filter(
    (entry) => entry.kind === 'folder' && entry.parentId === null
  );
  const visibleServerItems = serverEntries
    .filter((entry) => entry.parentId === activeFolderId)
    .map((entry) => toItem(entry, folderCounts));
  // Looked up by id rather than searched: a find per upload was quadratic,
  // and a thousand-file selection re-ran it on every progress write.
  const localItemsById = useMemo(
    () => new Map(live.localItems.map((item) => [item.id, item])),
    [live.localItems]
  );
  const visibleLocalItems = live.uploads
    .filter((upload) => upload.parentId === activeFolderId)
    .map((upload) => localItemsById.get(upload.id))
    .filter((item): item is BucketItem => item !== undefined);
  const visibleItems = sortItems([...visibleLocalItems, ...visibleServerItems]);
  const sidebarItems = sortItems(
    rootFolders.map((entry) => toItem(entry, folderCounts))
  );
  const allSearchResults = useMemo<BucketSearchResult[]>(
    () =>
      serverEntries.map((entry) => ({
        ...toItem(entry, folderCounts),
        parentFolderId: entry.parentId === null ? null : String(entry.parentId),
        pathLabel: pathLabelFor(entry, entriesById, rootLabel),
      })),
    [entriesById, folderCounts, rootLabel, serverEntries]
  );
  const contactIndex = useContactIndex();
  const { disableNicknames } = useCalm();
  const normalizedQuery = query.trim().toLowerCase();
  // Rows show the author's nickname, so search matches it as well as the id
  // it stands in for.
  const searchResults = normalizedQuery
    ? allSearchResults.filter((item) =>
        [
          item.name,
          item.pathLabel,
          item.author,
          resolveContactNameProps({
            contact: contactIndex?.[item.author],
            contactId: item.author,
            calmDisableNicknames: disableNicknames,
          }).children,
          item.mimeType,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
          .includes(normalizedQuery)
      )
    : [];

  const fallbackChannel = useMemo(
    () =>
      ({
        description: '',
        id: `buckets/${flag.host}/${flag.name}`,
        title: rootLabel,
        type: 'buckets',
      }) as db.Channel,
    [flag.host, flag.name, rootLabel]
  );
  const channel = providedChannel ?? fallbackChannel;
  const shareEnabled = supportsVirtualBots();
  const shared =
    sharing && sharing.channel === channel.id && sharing.owner === currentUserId
      ? live.entries.find(
          (row) =>
            row.id === sharing.id &&
            row.updatedAt === sharing.updatedAt &&
            row.kind === 'file' &&
            row.file.status === 'ready'
        )
      : null;
  const canEdit = useCanWrite(channel, currentUserId);

  const reportOperation = async (operation: Promise<unknown>) => {
    setOperationError(null);
    try {
      await operation;
    } catch (cause) {
      setOperationError(cause instanceof Error ? cause.message : String(cause));
      return;
    }
    // Nothing to re-read. The host publishes the change, the subscription
    // reduces it, and the query refreshes -- so a successful write can no
    // longer be reported as a failure because a follow-up scry failed.
  };

  const pushEntryRoute = useCallback(
    (item: Pick<BucketItem, 'id' | 'kind'>) => {
      navigation?.dispatch(
        pushBucketEntry(channel, { kind: item.kind, id: Number(item.id) })
      );
    },
    [channel, navigation]
  );

  // The split opens folders and files in place. Narrowed with one open, that
  // place moves onto the stack -- a route per level, as though each had been
  // opened from here -- so back climbs out of it instead of leaving the
  // Bucket.
  useEffect(() => {
    if (!pushesRoutes || folderId !== null || searchOpen) return;
    if (activeFolderId === null && previewItem === null) return;
    const chain: number[] = [];
    let folder: BucketsEntry | undefined = activeFolder;
    while (folder) {
      chain.unshift(folder.id);
      folder =
        folder.parentId === null ? undefined : entriesById.get(folder.parentId);
    }
    chain.forEach((id) => pushEntryRoute({ id: String(id), kind: 'folder' }));
    if (previewItem) {
      pushEntryRoute(previewItem);
      preview.close();
    }
    setActiveFolderId(null);
  }, [
    activeFolder,
    activeFolderId,
    entriesById,
    folderId,
    preview,
    previewItem,
    pushEntryRoute,
    pushesRoutes,
    searchOpen,
  ]);

  const openItem = (item: BucketItem) => {
    if (item.kind === 'folder') {
      if (pushesRoutes) {
        pushEntryRoute(item);
        return;
      }
      setActiveFolderId(Number(item.id));
      setSelectedItemId(null);
      return;
    }
    setSelectedItemId(item.id);
    setOperationError(null);
    if (pushesRoutes) {
      pushEntryRoute(item);
      return;
    }
    void preview.load(item);
  };

  const chooseUploads = async () => {
    const result = await DocumentPicker.getDocumentAsync({
      copyToCacheDirectory: true,
      multiple: true,
      type: '*/*',
    });
    if (!result.assets?.length) return;
    // On web the picker hands back the real File. Dropping it would make the
    // upload task fetch(uri).blob() first, buffering the whole file in memory
    // before the PUT can start -- drag-and-drop already streams the File.
    const candidates: BucketUploadCandidate[] = result.assets.map((asset) => ({
      file: typeof File === 'undefined' ? undefined : asset.file,
      mimeType: asset.mimeType ?? undefined,
      name: asset.name,
      size: asset.size ?? -1,
      uri: asset.uri,
    }));
    live.addUploads(candidates, activeFolderId);
  };

  const choosePhotos = async () => {
    try {
      setOperationError(null);
      if (mediaLibraryPermissionStatus?.granted === false) {
        const permissionResult = await requestMediaLibraryPermission();
        if (!permissionResult.granted) {
          setOperationError(
            'Photo library access is required to choose photos.'
          );
          return;
        }
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        allowsEditing: false,
        allowsMultipleSelection: true,
        exif: false,
        mediaTypes: ['images', 'videos'],
        orderedSelection: true,
        quality: 1,
        selectionLimit: 0,
        shouldDownloadFromNetwork: true,
      });
      if (result.canceled || !result.assets.length) return;

      live.addUploads(
        imagePickerAssetsToBucketUploadCandidates(result.assets),
        activeFolderId
      );
    } catch (cause) {
      setOperationError(cause instanceof Error ? cause.message : String(cause));
    }
  };

  const openNewSheet = useCallback(() => {
    setNewSheetOpen(true);
  }, []);

  const openSearch = useCallback(() => {
    setSearchOrigin({ activeFolderId, selectedItemId });
    setSearchOpen(true);
    setQuery('');
  }, [activeFolderId, selectedItemId]);

  const closeSearch = () => {
    if (searchOrigin) {
      setActiveFolderId(searchOrigin.activeFolderId);
      setSelectedItemId(searchOrigin.selectedItemId);
    }
    setSearchOrigin(null);
    setSearchOpen(false);
    setQuery('');
  };

  const openSearchResult = (result: BucketSearchResult) => {
    if (pushesRoutes) {
      // Search stays open beneath the pushed result, so back returns to it --
      // which the in-place flow below has to arrange through searchOrigin.
      pushEntryRoute(result);
      return;
    }
    setSearchOrigin((current) => current ?? { activeFolderId, selectedItemId });
    if (result.kind === 'folder') {
      setActiveFolderId(Number(result.id));
      setSelectedItemId(null);
    } else {
      setActiveFolderId(
        result.parentFolderId === null ? null : Number(result.parentFolderId)
      );
      // The row is labelled Open, so open it. Selecting alone dropped the user
      // back on the list to find the same file a second time.
      openItem(result);
    }
    setSearchOpen(false);
  };

  const goBack = () => {
    if (searchOrigin) {
      setSearchOpen(true);
      return;
    }
    if (activeFolder) {
      setActiveFolderId(activeFolder.parentId);
      setSelectedItemId(null);
    }
  };

  // A folder cannot move into itself or into anything beneath it, and the
  // moving entry's own parent is where it already is.
  const moveDestinations = useMemo(() => {
    if (!itemPendingMove) return [];
    const movingId = Number(itemPendingMove.id);
    const barred = new Set<number>([movingId]);
    let grew = true;
    while (grew) {
      grew = false;
      entries.forEach((entry) => {
        if (entry.parentId !== null && barred.has(entry.parentId)) {
          if (!barred.has(entry.id)) grew = true;
          barred.add(entry.id);
        }
      });
    }
    return entries
      .filter((entry) => entry.kind === 'folder' && !barred.has(entry.id))
      .map((entry) => ({ id: entry.id, name: entry.name }));
  }, [entries, itemPendingMove]);

  const paneProps = {
    canEdit,
    currentFolder: activeFolder?.name,
    // Suppressed where a header above already names the folder and carries
    // its own back button: a pushed folder's, or the ChannelHeader drawn below
    // when this is not embedded. Anywhere else it is the only way up.
    showBreadcrumb: !(pushesRoutes || (isMobileLayout && !embedded)),
    items: visibleItems,
    rootLabel,
    selectedItemId,
    state: live.loading ? ('loading' as const) : ('populated' as const),
    uploadAggregateProgress: live.uploadAggregateProgress,
    uploadItems: live.localItems,
    onCancelUpload: (item: BucketItem) => void live.cancelUpload(item.id),
    onNavigateRoot: () => {
      setActiveFolderId(null);
      setSelectedItemId(null);
    },
    onRenameItem: (item: BucketItem) => setItemPendingRename(item),
    onMoveItem: (item: BucketItem) => setItemPendingMove(item),
    onDeleteItem: (item: BucketItem) => {
      if (item.kind === 'folder') {
        setItemPendingDeletion(item);
        return;
      }
      void reportOperation(live.deleteEntry(Number(item.id), false));
    },
    onDownloadItem: (item: BucketItem) => {
      void live
        .readGrant(Number(item.id))
        .then((grant) => Linking.openURL(grant.readUrl))
        .catch((cause) =>
          setOperationError(
            cause instanceof Error ? cause.message : String(cause)
          )
        );
    },
    onShareItem: shareEnabled
      ? (item: BucketItem) => {
          const file = live.entries.find((row) => row.id === Number(item.id));
          if (file?.kind === 'file' && file.file.status === 'ready')
            setSharing({
              channel: channel.id,
              id: file.id,
              owner: currentUserId,
              updatedAt: file.updatedAt,
            });
        }
      : undefined,
    onCopyItemLink: (item: BucketItem) => {
      setOperationError(null);
      // Started before the grant arrives so the browser still counts the
      // press as the gesture that allows the write.
      const grant = live.readGrant(Number(item.id));
      void copyPendingText(grant.then(({ readUrl }) => readUrl))
        .then(() => grant)
        .then(({ expiresAt }) =>
          showToast({ message: bucketLinkCopiedMessage(expiresAt) })
        )
        .catch((cause) =>
          setOperationError(
            cause instanceof Error ? cause.message : String(cause)
          )
        );
    },
    onFilesDropped: (files: BucketUploadCandidate[]) =>
      live.addUploads(files, activeFolderId),
    onOpenItem: (item: BucketItem) => void openItem(item),
    onRemoveFailedUploads: (items: BucketItem[]) =>
      void live
        .removeFailedUploads(items.map((item) => item.id))
        .then((removed) => {
          if (removed === 0) return;
          showToast({
            message:
              removed === 1
                ? 'Failed upload removed'
                : `${removed.toLocaleString()} failed uploads removed`,
          });
        }),
    onRetryUpload: (item: BucketItem) => void live.retryUpload(item.id),
  };

  const newSheet = (
    <BucketsNewSheet
      open={newSheetOpen}
      onNewFolder={(name) =>
        void reportOperation(live.createFolder(activeFolderId, name))
      }
      onOpenChange={setNewSheetOpen}
      onChoosePhotos={() => void choosePhotos()}
      onUploadFiles={() => void chooseUploads()}
    />
  );

  const errorMessage = operationError ?? live.error;

  return (
    <YStack
      width="100%"
      height={embedded ? '100%' : windowHeight}
      backgroundColor="$background"
    >
      {shareEnabled && (
        <ShareBucketFileSheet
          key={currentUserId + '-' + channel.id}
          sourceChannelId={channel.id}
          entry={shared ? { id: shared.id, name: shared.name } : null}
          onClose={() => setSharing(null)}
        />
      )}
      <MaybeChannelHeaderItemsProvider embedded={embedded}>
        {previewItem ? (
          <BucketFileViewer
            error={preview.error}
            item={toViewerItem(previewItem)}
            loading={preview.loading}
            navigation={{
              items: previewFiles.map((file) =>
                toViewerItem(preview.getCached(file) ?? file)
              ),
              index: previewFiles.findIndex(
                (file) => file.id === previewItem.id
              ),
              onSelect: (index) => {
                const file = previewFiles[index];
                if (file) {
                  setSelectedItemId(file.id);
                  void preview.load(file);
                }
              },
            }}
            onClose={preview.close}
            onDelete={
              canEdit ? () => setItemPendingDeletion(previewItem) : undefined
            }
            onImageLoad={() => preview.markImageLoaded(previewItem)}
            onPreviewError={() => preview.invalidate(previewItem)}
            onOpenExternally={preview.openExternally}
            onRetry={() => void preview.load(previewItem, { refresh: true })}
          />
        ) : searchOpen ? (
          <BucketsSearchScreen
            bucketTitle={rootLabel}
            query={query}
            results={searchResults}
            onChangeQuery={setQuery}
            onClose={closeSearch}
            onOpenResult={openSearchResult}
          />
        ) : isMobileLayout ? (
          <YStack flex={1} width="100%" height="100%">
            <RegisteredLiveHeaderActions
              canEdit={canEdit}
              showSearch={embedded}
              onNew={openNewSheet}
              onSearch={openSearch}
            />
            {!embedded ? (
              <ChannelHeader
                channel={channel}
                description=""
                goBack={goBack}
                goToSearch={openSearch}
                hideIdentity
                preferProvidedTitle
                showSearchButton
                title={activeFolder?.name ?? rootLabel}
              />
            ) : null}
            {errorMessage ? <LiveError message={errorMessage} /> : null}
            <BucketsPane {...paneProps} layout="stack" />
            {newSheet}
          </YStack>
        ) : (
          <XStack flex={1} width="100%" height="100%">
            <ChannelNestedSidebar>
              <ScreenHeader borderBottom title={rootLabel} />
              <BucketsPane
                canEdit={canEdit}
                items={sidebarItems}
                layout="takeover"
                rootLabel={rootLabel}
                selectedItemId={
                  rootFolders.some((folder) => folder.id === activeFolderId)
                    ? String(activeFolderId)
                    : null
                }
                state={live.loading ? 'loading' : 'populated'}
                onOpenItem={(item) => void openItem(item)}
              />
            </ChannelNestedSidebar>
            <YStack flex={1} minWidth={0} backgroundColor="$background">
              <ScreenHeader
                borderBottom
                rightControls={
                  <BucketsHeaderActions
                    canEdit={canEdit}
                    onNew={() => setNewSheetOpen(true)}
                    onSearch={openSearch}
                  />
                }
                showSubtitle
                subtitle="Bucket"
                title={rootLabel}
                useHorizontalTitleLayout
              />
              {errorMessage ? <LiveError message={errorMessage} /> : null}
              <BucketsPane {...paneProps} layout="stack" />
              {newSheet}
            </YStack>
          </XStack>
        )}
      </MaybeChannelHeaderItemsProvider>
      <BucketsRenameSheet
        item={itemPendingRename}
        onOpenChange={(open) => {
          if (!open) setItemPendingRename(null);
        }}
        onRename={(name) => {
          const item = itemPendingRename;
          setItemPendingRename(null);
          if (item) {
            void reportOperation(live.renameEntry(Number(item.id), name));
          }
        }}
      />
      <BucketsMoveSheet
        destinations={moveDestinations}
        item={itemPendingMove}
        rootLabel={rootLabel}
        onOpenChange={(open) => {
          if (!open) setItemPendingMove(null);
        }}
        onMove={(parentId) => {
          const item = itemPendingMove;
          setItemPendingMove(null);
          if (item) {
            void reportOperation(live.moveEntry(Number(item.id), parentId));
          }
        }}
      />
      <ConfirmDialog
        open={itemPendingDeletion !== null}
        onOpenChange={(open) => {
          if (!open) setItemPendingDeletion(null);
        }}
        title={`Delete ${itemPendingDeletion?.name ?? 'folder'}?`}
        description={
          itemPendingDeletion?.kind === 'folder'
            ? 'This folder and everything inside it will be permanently deleted for everyone. This cannot be undone.'
            : 'This file will be permanently deleted for everyone. This cannot be undone.'
        }
        confirmText={
          itemPendingDeletion?.kind === 'folder'
            ? 'Delete folder'
            : 'Delete file'
        }
        cancelText="Cancel"
        destructive
        onConfirm={() => {
          const item = itemPendingDeletion;
          setItemPendingDeletion(null);
          if (item) {
            const deletion = live
              .deleteEntry(Number(item.id), item.kind === 'folder')
              .then(() => {
                if (currentPreviewId.current === item.id) preview.close();
              });
            if (item.kind === 'folder') {
              void reportOperation(deletion);
            } else {
              void deletion.catch((cause) => {
                showToast({
                  message: `Could not delete ${item.name}: ${cause instanceof Error ? cause.message : String(cause)}`,
                });
              });
            }
          }
        }}
      />
    </YStack>
  );
}

export function toViewerItem(item: BucketItem) {
  return {
    id: item.id,
    size: item.size,
    name: item.name,
    mimeType: item.mimeType,
    sizeLabel: item.sizeLabel,
    textContent: item.textContent,
    uri: item.previewUri,
    cached: item.previewCached,
    imageLoaded: item.previewImageLoaded,
  };
}

function LiveError({ message }: { message: string }) {
  return (
    <YStack
      backgroundColor="$negativeBackground"
      paddingHorizontal="$l"
      paddingVertical="$m"
    >
      <Text color="$negativeActionText" size="$label/m">
        {message}
      </Text>
    </YStack>
  );
}

function RegisteredLiveHeaderActions({
  canEdit,
  onNew,
  onSearch,
  showSearch,
}: {
  canEdit: boolean;
  onNew: () => void;
  onSearch: () => void;
  showSearch: boolean;
}) {
  const actions = useMemo(
    () => createBucketsHeaderActions({ canEdit, onNew, onSearch, showSearch }),
    [canEdit, onNew, onSearch, showSearch]
  );
  useRegisterChannelHeaderItem(actions);
  return null;
}

function MaybeChannelHeaderItemsProvider({
  children,
  embedded,
}: {
  children: ReactElement;
  embedded: boolean;
}) {
  return embedded ? (
    children
  ) : (
    <ChannelHeaderItemsProvider>{children}</ChannelHeaderItemsProvider>
  );
}
