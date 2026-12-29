import * as db from '@tloncorp/shared/db';
import { ConfirmDialog, Pressable, Text } from '@tloncorp/ui';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Linking, useWindowDimensions } from 'react-native';

import { useBucketPreview } from '../features/buckets/useBucketPreview';
import { toViewerItem } from '../features/buckets/BucketsLiveChannel';
import { imagePickerAssetsToBucketUploadCandidates } from '../features/buckets/bucketMediaPicker';
import {
  ChannelHeader,
  ChannelHeaderItemsProvider,
  ChannelNestedSidebar,
  ScreenHeader,
  XStack,
  YStack,
  useIsWindowNarrow,
  useRegisterChannelHeaderItem,
} from '../ui';
import {
  BucketFileViewer,
  BucketFileViewerItem,
  BucketItem,
  BucketSearchResult,
  BucketUploadCandidate,
  BucketsHeaderActions,
  BucketsNewSheet,
  BucketsPane,
  BucketsPaneState,
  BucketsSearchScreen,
} from '../ui/components/BucketsChannel';
import { FixtureWrapper } from './FixtureWrapper';

const rootFolders: BucketItem[] = [
  folder('launch', 'Launch', 6),
  folder('brand', 'Brand', 12),
  folder('research', 'Research', 8),
  folder('archive', 'Archive', 24),
];

const searchRevealFolder = folder('field-notes', 'Field notes', 48);
const searchRevealFiles = Array.from({ length: 48 }, (_, index) =>
  file(
    `field-record-${index}`,
    index === 24 ? 'meadow-survey.pdf' : `site-record-${index + 1}.pdf`,
    index === 24 ? '~marzod' : '~zod',
    index === 24 ? 'Yesterday' : 'Last week',
    index === 24 ? '4.2 MB' : '1.8 MB',
    'application/pdf'
  )
);

// A self-contained page, as an export or a generated report would be. Where
// the preview runs scripts the count reads "3"; "three" means they were
// held: on web until Enable is pressed, and always in the desktop app.
const launchRecapHtml = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>Launch recap</title>
    <style>
      body { color: #1a1a1a; font: 16px/1.5 system-ui, sans-serif; margin: 0 auto; max-width: 36rem; padding: 2rem 1.5rem; }
      h1 { font-size: 1.5rem; margin-bottom: 0.25rem; }
      .meta { color: #666; margin-top: 0; }
      table { border-collapse: collapse; width: 100%; }
      td, th { border-bottom: 1px solid #ddd; padding: 0.5rem 0; text-align: left; }
      td:last-child, th:last-child { width: 40%; }
      .bar { background: #e6f0ff; border-radius: 4px; height: 0.75rem; }
      .bar span { background: #2563eb; border-radius: 4px; display: block; height: 100%; }
    </style>
  </head>
  <body>
    <h1>Launch recap</h1>
    <p class="meta">Exported by Scout &middot; <span id="count">three</span> channels</p>
    <table>
      <tr><th>Channel</th><th>Members</th><th></th></tr>
      <tr><td>Announcements</td><td>128</td><td><div class="bar"><span style="width: 100%"></span></div></td></tr>
      <tr><td>Beta testers</td><td>64</td><td><div class="bar"><span style="width: 50%"></span></div></td></tr>
      <tr><td>Design</td><td>24</td><td><div class="bar"><span style="width: 19%"></span></div></td></tr>
    </table>
    <p>Full notes are in the <a href="https://tlon.io" target="_blank" rel="noreferrer">launch brief</a>.</p>
    <script>
      document.getElementById('count').textContent = document.querySelectorAll('tr').length - 1;
    </script>
  </body>
</html>`;

const initialFiles: Record<string, BucketItem[]> = {
  root: [],
  launch: [
    file(
      'launch-brief',
      'launch-brief.pdf',
      '~zod',
      '12 min ago',
      '2.4 MB',
      'application/pdf',
      false,
      'https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf'
    ),
    file(
      'launch-recap',
      'launch-recap.html',
      'Scout',
      'Today',
      '2 KB',
      'text/html',
      true,
      'data:text/html,',
      launchRecapHtml
    ),
    file(
      'homepage-final',
      'homepage-final.fig',
      '~marzod',
      'Today',
      '18.1 MB',
      'application/x-figma'
    ),
    file(
      'demo-cut',
      'demo-cut.mp4',
      'Scout',
      'Today',
      '84.6 MB',
      'video/mp4',
      true,
      'https://d23dyxeqlo5psv.cloudfront.net/big_buck_bunny.mp4'
    ),
    {
      ...file(
        'assets-pack',
        'assets-pack.zip',
        '~zod',
        'Uploading',
        '146 MB',
        'application/zip'
      ),
      uploadProgress: 42,
      uploadState: 'uploading',
    },
  ],
  brand: [
    file(
      'brand-system',
      'brand-system.pdf',
      '~marzod',
      'Yesterday',
      '6.8 MB',
      'application/pdf'
    ),
    file(
      'wordmark',
      'wordmark.svg',
      '~zod',
      'Monday',
      '38 KB',
      'image/svg+xml',
      false,
      'https://d2w9rnfcy7mm78.cloudfront.net/25296321/original_81eb3ac8a95ce36dc8d64b1038234ec8.jpg'
    ),
  ],
  research: [
    file(
      'member-notes',
      'member-interviews.md',
      'Scout',
      'Yesterday',
      '24 KB',
      'text/markdown',
      true,
      'data:text/plain,',
      '# Field interviews\n\nScout collected these notes during the first research pass.\n\n- Members want one shared place for project files.\n- Bots should use the same permissions as people.\n- Large uploads need visible progress and retry.'
    ),
  ],
  archive: [],
};

const sampleUploadQueue: BucketItem[] = [
  {
    ...file(
      'upload-field-photo',
      'field-photo.jpg',
      '~zod',
      'Uploading',
      '4.8 MB',
      'image/jpeg'
    ),
    uploadProgress: 62,
    uploadSize: 4.8 * 1024 * 1024,
    uploadState: 'uploading',
  },
  {
    ...file(
      'upload-interviews',
      'interview-recordings.zip',
      '~zod',
      'Waiting',
      '184 MB',
      'application/zip'
    ),
    uploadProgress: 0,
    uploadSize: 184 * 1024 * 1024,
    uploadState: 'queued',
  },
  {
    ...file(
      'upload-research-notes',
      'research-notes.pdf',
      '~zod',
      'Failed',
      '8.1 MB',
      'application/pdf'
    ),
    uploadError: 'Connection lost',
    uploadSize: 8.1 * 1024 * 1024,
    uploadState: 'failed',
  },
  {
    ...file(
      'upload-map',
      'field-map.jpg',
      '~zod',
      'Interrupted',
      '3 MB',
      'image/jpeg'
    ),
    uploadState: 'interrupted',
  },
  {
    ...file(
      'upload-brochure',
      'brochure.pdf',
      '~zod',
      'Canceling',
      '8 MB',
      'application/pdf'
    ),
    uploadState: 'canceling',
  },
  {
    ...file(
      'upload-audio',
      'interview.mp3',
      '~zod',
      'Cleanup pending',
      '5 MB',
      'audio/mpeg'
    ),
    uploadState: 'cleanup-pending',
  },
  {
    ...file(
      'upload-summary',
      'summary.pdf',
      '~zod',
      'Finishing',
      '1 MB',
      'application/pdf'
    ),
    uploadState: 'confirming',
  },
];

const fakeChannel = {
  id: 'buckets/~zod/project-files',
  type: 'buckets',
  title: 'Project Files',
  description: '',
} as db.Channel;

type FixtureState = BucketsPaneState | 'read-only';
type SearchOrigin = {
  activeFolderId: string | null;
  selectedItemId: string | null;
};

function folder(id: string, name: string, fileCount: number): BucketItem {
  return {
    id,
    kind: 'folder',
    name,
    author: '',
    modifiedLabel: '',
    fileCount,
  };
}

function file(
  id: string,
  name: string,
  author: string,
  modifiedLabel: string,
  sizeLabel: string,
  mimeType: string,
  isBot = false,
  previewUri?: string,
  textContent?: string
): BucketItem {
  return {
    id,
    kind: 'file',
    name,
    author,
    isBot,
    mimeType,
    modifiedLabel,
    previewUri,
    sizeLabel,
    textContent,
  };
}

function BucketsFixture({
  initialFolderId,
  includeSearchRevealFolder = false,
  initialSearchQuery = '',
  newSheetInitiallyOpen = false,
  searchInitiallyOpen = false,
  showUploadQueueInitially = false,
  state = 'populated',
  viewport,
}: {
  initialFolderId?: string | null;
  includeSearchRevealFolder?: boolean;
  initialSearchQuery?: string;
  newSheetInitiallyOpen?: boolean;
  searchInitiallyOpen?: boolean;
  showUploadQueueInitially?: boolean;
  state?: FixtureState;
  viewport: 'mobile' | 'desktop' | 'responsive';
}) {
  const { height: windowHeight } = useWindowDimensions();
  const folders = useMemo(
    () =>
      includeSearchRevealFolder
        ? [...rootFolders, searchRevealFolder]
        : rootFolders,
    [includeSearchRevealFolder]
  );
  const isWindowNarrow = useIsWindowNarrow();
  const isMobileLayout =
    viewport === 'mobile' || (viewport === 'responsive' && isWindowNarrow);
  const [activeFolderId, setActiveFolderId] = useState<string | null>(
    initialFolderId === undefined
      ? isMobileLayout
        ? null
        : 'launch'
      : initialFolderId
  );
  const [selectedItemId, setSelectedItemId] = useState<string | null>(
    activeFolderId === 'launch' ? 'launch-brief' : null
  );
  const [newSheetOpen, setNewSheetOpen] = useState(newSheetInitiallyOpen);
  const [searchOpen, setSearchOpen] = useState(searchInitiallyOpen);
  const [searchOrigin, setSearchOrigin] = useState<SearchOrigin | null>(null);
  const [query, setQuery] = useState(initialSearchQuery);
  const [previewItem, setPreviewItem] = useState<BucketItem | null>(null);
  const [localFiles, setLocalFiles] = useState(() => {
    const baseFiles = includeSearchRevealFolder
      ? { ...initialFiles, 'field-notes': searchRevealFiles }
      : initialFiles;
    if (!showUploadQueueInitially) return baseFiles;

    return {
      ...baseFiles,
      launch: [...sampleUploadQueue, ...(baseFiles.launch ?? [])],
    };
  });
  const canEdit = state !== 'read-only';
  const paneState: BucketsPaneState =
    state === 'read-only' ? 'populated' : state;
  const activeFolder = folders.find((item) => item.id === activeFolderId);
  const currentKey = activeFolderId ?? 'root';
  const rootItems = [...folders, ...(localFiles.root ?? [])];
  const visibleItems = activeFolderId
    ? (localFiles[currentKey] ?? [])
    : rootItems;
  const allSearchResults = useMemo<BucketSearchResult[]>(() => {
    const results: BucketSearchResult[] = folders.map((item) => ({
      ...item,
      parentFolderId: null,
      pathLabel: 'Project Files',
    }));

    Object.entries(localFiles).forEach(([folderId, items]) => {
      const parentFolder = folders.find((item) => item.id === folderId);
      const pathLabel = parentFolder
        ? `Project Files / ${parentFolder.name}`
        : 'Project Files';

      items.forEach((item) => {
        results.push({
          ...item,
          parentFolderId: parentFolder?.id ?? null,
          pathLabel,
        });
      });
    });

    return results;
  }, [folders, localFiles]);
  const normalizedQuery = query.trim().toLowerCase();
  const searchResults = normalizedQuery
    ? allSearchResults.filter((item) =>
        [item.name, item.pathLabel, item.author, item.mimeType]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
          .includes(normalizedQuery)
      )
    : [];

  useEffect(() => {
    if (!isMobileLayout && activeFolderId === null) {
      setActiveFolderId('launch');
    }
  }, [activeFolderId, isMobileLayout]);

  const openItem = (item: BucketItem) => {
    if (item.kind === 'folder') {
      setActiveFolderId(item.id);
      setSelectedItemId(null);
      setQuery('');
      return;
    }
    setSelectedItemId(item.id);
    if (item.previewUri) {
      setPreviewItem(item);
    }
  };

  const addFolder = (name: string) => {
    const item = folder(`new-folder-${Date.now()}`, name, 0);
    setLocalFiles((current) => ({
      ...current,
      [currentKey]: [item, ...(current[currentKey] ?? [])],
    }));
  };

  const addUploads = (candidates: BucketUploadCandidate[]) => {
    const now = Date.now();
    const items = candidates.map((candidate, index): BucketItem => {
      const uploadState =
        candidates.length > 2 && index === candidates.length - 1
          ? 'failed'
          : index % 2 === 1
            ? 'queued'
            : 'uploading';
      return {
        ...file(
          `upload-${now}-${index}`,
          candidate.name,
          '~zod',
          uploadState === 'failed' ? 'Failed' : 'Uploading',
          formatFileSize(candidate.size),
          candidate.mimeType ?? 'application/octet-stream'
        ),
        uploadError: uploadState === 'failed' ? 'Connection lost' : undefined,
        uploadProgress: uploadState === 'failed' ? undefined : index * 22 + 18,
        uploadSize: candidate.size,
        uploadState,
      };
    });

    setLocalFiles((current) => ({
      ...current,
      [currentKey]: [...items, ...(current[currentKey] ?? [])],
    }));
  };

  const chooseUploads = async () => {
    const result = await DocumentPicker.getDocumentAsync({
      copyToCacheDirectory: true,
      multiple: true,
      type: '*/*',
    });
    if (!result.assets?.length) return;

    addUploads(
      result.assets.map((asset) => ({
        mimeType: asset.mimeType ?? undefined,
        name: asset.name,
        size: asset.size ?? -1,
        uri: asset.uri,
      }))
    );
  };

  const choosePhotos = async () => {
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

    addUploads(imagePickerAssetsToBucketUploadCandidates(result.assets));
  };

  const cancelUpload = (item: BucketItem) => {
    setLocalFiles((current) => ({
      ...current,
      [currentKey]: (current[currentKey] ?? []).filter(
        (candidate) => candidate.id !== item.id
      ),
    }));
  };

  const retryUpload = (item: BucketItem) => {
    setLocalFiles((current) => ({
      ...current,
      [currentKey]: (current[currentKey] ?? []).map((candidate) =>
        candidate.id === item.id
          ? {
              ...candidate,
              modifiedLabel: 'Uploading',
              uploadError: undefined,
              uploadProgress: 8,
              uploadState: 'uploading',
            }
          : candidate
      ),
    }));
  };

  const openSearch = () => {
    setSearchOrigin({ activeFolderId, selectedItemId });
    setSearchOpen(true);
    setQuery('');
  };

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
    setSearchOrigin((current) => current ?? { activeFolderId, selectedItemId });
    if (result.kind === 'folder') {
      setActiveFolderId(result.id);
      setSelectedItemId(null);
    } else {
      setActiveFolderId(result.parentFolderId);
      setSelectedItemId(result.id);
    }
    setSearchOpen(false);
  };

  const paneProps = {
    canEdit,
    currentFolder: isMobileLayout ? undefined : activeFolder?.name,
    items: paneState === 'empty' ? [] : visibleItems,
    selectedItemId,
    state: paneState,
    onCancelUpload: cancelUpload,
    onFilesDropped: addUploads,
    onOpenItem: openItem,
    onRetryUpload: retryUpload,
    onDeleteItem: (item: BucketItem) =>
      setLocalFiles((current) => ({
        ...current,
        [currentKey]: (current[currentKey] ?? []).filter(
          (candidate) => candidate.id !== item.id
        ),
      })),
    onDownloadItem: (item: BucketItem) => setSelectedItemId(item.id),
    onCopyItemLink: (item: BucketItem) => setSelectedItemId(item.id),
    onMoveItem: (item: BucketItem) => setSelectedItemId(item.id),
    onRenameItem: (item: BucketItem) => setSelectedItemId(item.id),
  };

  return (
    <FixtureWrapper fillWidth fillHeight backgroundColor="$secondaryBackground">
      <YStack width="100%" height={windowHeight}>
        <ChannelHeaderItemsProvider>
          {previewItem?.previewUri ? (
            <BucketFileViewer
              item={{
                name: previewItem.name,
                mimeType: previewItem.mimeType,
                sizeLabel: previewItem.sizeLabel,
                textContent: previewItem.textContent,
                uri: previewItem.previewUri,
              }}
              onClose={() => setPreviewItem(null)}
              onOpenExternally={() => Linking.openURL(previewItem.previewUri!)}
            />
          ) : searchOpen ? (
            <BucketsSearchScreen
              query={query}
              results={searchResults}
              onChangeQuery={setQuery}
              onClose={closeSearch}
              onOpenResult={openSearchResult}
            />
          ) : isMobileLayout ? (
            <YStack
              flex={1}
              width="100%"
              height="100%"
              backgroundColor="$background"
            >
              <RegisteredHeaderActions
                canEdit={canEdit}
                onNew={() => setNewSheetOpen(true)}
                onSearch={openSearch}
              />
              <ChannelHeader
                channel={fakeChannel}
                description=""
                goToSearch={openSearch}
                goBack={() => {
                  if (searchOrigin) {
                    setSearchOpen(true);
                    return;
                  }
                  if (activeFolderId) {
                    setActiveFolderId(null);
                    setSelectedItemId(null);
                  }
                }}
                hideIdentity
                preferProvidedTitle
                showSearchButton
                title={activeFolder?.name ?? 'Project Files'}
              />
              <BucketsPane {...paneProps} layout="stack" />
              <BucketsNewSheet
                open={newSheetOpen}
                onChoosePhotos={() => void choosePhotos()}
                onNewFolder={addFolder}
                onOpenChange={setNewSheetOpen}
                onUploadFiles={() => void chooseUploads()}
              />
            </YStack>
          ) : (
            <XStack flex={1} width="100%" height="100%">
              <ChannelNestedSidebar>
                <ScreenHeader
                  backAction={
                    searchOrigin ? () => setSearchOpen(true) : undefined
                  }
                  borderBottom
                  title="Project Files"
                />
                <BucketsPane
                  canEdit={canEdit}
                  items={folders}
                  layout="takeover"
                  selectedItemId={activeFolderId}
                  state="populated"
                  onOpenItem={openItem}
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
                  title="Project Files"
                  useHorizontalTitleLayout
                />
                <BucketsPane {...paneProps} layout="stack" />
                <BucketsNewSheet
                  open={newSheetOpen}
                  onChoosePhotos={() => void choosePhotos()}
                  onNewFolder={addFolder}
                  onOpenChange={setNewSheetOpen}
                  onUploadFiles={() => void chooseUploads()}
                />
              </YStack>
            </XStack>
          )}
        </ChannelHeaderItemsProvider>
      </YStack>
    </FixtureWrapper>
  );
}

function formatFileSize(size: number) {
  if (size < 0) return 'Unknown size';
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${Math.round(size / 1024)} KB`;
  if (size < 1024 * 1024 * 1024) {
    return `${(size / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${(size / (1024 * 1024 * 1024)).toFixed(1)} GB`;
}

function RegisteredHeaderActions({
  canEdit,
  onNew,
  onSearch,
}: {
  canEdit: boolean;
  onNew: () => void;
  onSearch: () => void;
}) {
  const actions = useMemo(
    () => (
      <BucketsHeaderActions
        canEdit={canEdit}
        onNew={onNew}
        onSearch={onSearch}
        showSearch={false}
      />
    ),
    [canEdit, onNew, onSearch]
  );
  useRegisterChannelHeaderItem(actions);
  return null;
}

const previewFiles: BucketFileViewerItem[] = [
  {
    id: 'photo',
    name: 'Garden.jpg',
    mimeType: 'image/jpeg',
    sizeLabel: '1.2 MB',
    uri: 'https://d2w9rnfcy7mm78.cloudfront.net/25296321/original_81eb3ac8a95ce36dc8d64b1038234ec8.jpg',
  },
  {
    id: 'audio',
    name: 'Recording.mp3',
    mimeType: 'audio/mpeg',
    sizeLabel: '39 KB',
    uri: 'https://interactive-examples.mdn.mozilla.net/media/cc0-audio/t-rex-roar.mp3',
  },
  {
    id: 'archive',
    name: 'Project-assets.zip',
    mimeType: 'application/zip',
    sizeLabel: '12.4 MB',
    uri: 'data:application/zip;base64,AA==',
  },
  {
    id: 'notes',
    name: 'Notes.txt',
    mimeType: 'text/plain',
    sizeLabel: '42 B',
    textContent: 'Files can be browsed without leaving the preview.',
    uri: 'data:text/plain,Files',
  },
];

function DeletePreviewFixture() {
  const [confirming, setConfirming] = useState(false);
  const [closed, setClosed] = useState(false);
  const { height } = useWindowDimensions();
  const item = previewFiles[0];
  return (
    <FixtureWrapper fillWidth fillHeight>
      <YStack width="100%" height={height}>
        {closed ? (
          <YStack flex={1} alignItems="center" justifyContent="center" gap="$l">
            <Text>File preview closed</Text>
            <Pressable onPress={() => setClosed(false)} padding="$l">
              <Text color="$positiveActionText">Reset sample preview</Text>
            </Pressable>
          </YStack>
        ) : (
          <BucketFileViewer
            item={item}
            onClose={() => setClosed(true)}
            onDelete={() => setConfirming(true)}
            onOpenExternally={() => Linking.openURL(item.uri!)}
          />
        )}
        <ConfirmDialog
          open={confirming}
          onOpenChange={setConfirming}
          title={`Delete ${item.name}?`}
          description="This file will be permanently deleted for everyone. This cannot be undone."
          confirmText="Delete file"
          cancelText="Cancel"
          destructive
          onConfirm={() => {
            setConfirming(false);
            setClosed(true);
          }}
        />
      </YStack>
    </FixtureWrapper>
  );
}

function PreviewFilesFixture({
  initialIndex = 0,
  readDelay = 0,
}: {
  initialIndex?: number;
  readDelay?: number;
}) {
  const [index, setIndex] = useState(initialIndex);
  const [readyIndex, setReadyIndex] = useState(initialIndex);
  useEffect(() => {
    if (!readDelay) return;
    const timer = setTimeout(() => setReadyIndex(index), readDelay);
    return () => clearTimeout(timer);
  }, [index, readDelay]);
  const loading = readDelay > 0 && readyIndex !== index;
  const { height } = useWindowDimensions();
  return (
    <FixtureWrapper fillWidth fillHeight>
      <YStack width="100%" height={height}>
        <BucketFileViewer
          item={{
            ...previewFiles[index],
            uri: loading ? undefined : previewFiles[index].uri,
          }}
          loading={loading}
          navigation={{ items: previewFiles, index, onSelect: setIndex }}
          onClose={() => setIndex(0)}
          onOpenExternally={() => Linking.openURL(previewFiles[index].uri!)}
        />
      </YStack>
    </FixtureWrapper>
  );
}

const cacheFixtureFiles = [
  ...previewFiles,
  {
    id: 'pdf',
    name: 'Preview.pdf',
    mimeType: 'application/pdf',
    uri: 'https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf',
  },
  {
    id: 'video',
    name: 'Demo.mp4',
    mimeType: 'video/mp4',
    uri: 'https://d23dyxeqlo5psv.cloudfront.net/big_buck_bunny.mp4',
  },
];

const cachedPreviewFiles: BucketItem[] = cacheFixtureFiles.map(
  (item, index) => ({
    ...item,
    id: String(index),
    kind: 'file',
    author: '~zod',
    modifiedLabel: 'Just now',
  })
);

function CachedPreviewFilesFixture() {
  const preview = useBucketPreview(async (id) => {
    await new Promise((resolve) => setTimeout(resolve, 600));
    return {
      readUrl: cacheFixtureFiles[id].uri!,
      expiresAt: new Date(Date.now() + 300_000).toISOString(),
    };
  }, 'fixture/cached-previews');
  const requested = useRef(false);
  const { load } = preview;
  useEffect(() => {
    if (requested.current) return;
    requested.current = true;
    void load(cachedPreviewFiles[0]);
  }, [load]);
  const { height } = useWindowDimensions();
  const item = preview.item ?? cachedPreviewFiles[0];
  return (
    <FixtureWrapper fillWidth fillHeight>
      <YStack width="100%" height={height}>
        <BucketFileViewer
          item={toViewerItem(item)}
          loading={!preview.item || preview.loading}
          error={preview.error}
          navigation={{
            items: cachedPreviewFiles.map((file) =>
              toViewerItem(preview.getCached(file) ?? file)
            ),
            index: Number(item.id),
            onSelect: (index) => {
              void preview.load(cachedPreviewFiles[index]);
            },
          }}
          onClose={preview.close}
          onImageLoad={() => preview.markImageLoaded(item)}
          onPreviewError={() => preview.invalidate(item)}
          onRetry={() => {
            void preview.load(item, { refresh: true });
          }}
          onOpenExternally={preview.openExternally}
        />
      </YStack>
    </FixtureWrapper>
  );
}

export default {
  'Delete from preview': <DeletePreviewFixture />,
  'File previews': <PreviewFilesFixture />,
  'Cached file previews': <CachedPreviewFilesFixture />,
  'Header transitions': <PreviewFilesFixture readDelay={600} />,
  'Audio preview': <PreviewFilesFixture initialIndex={1} />,
  'Unsupported preview': <PreviewFilesFixture initialIndex={2} />,
  Mobile: <BucketsFixture viewport="mobile" />,
  'Mobile folder': (
    <BucketsFixture viewport="mobile" initialFolderId="launch" />
  ),
  Desktop: <BucketsFixture viewport="responsive" />,
  Search: <BucketsFixture viewport="responsive" searchInitiallyOpen />,
  'Search reveal': (
    <BucketsFixture
      viewport="responsive"
      searchInitiallyOpen
      includeSearchRevealFolder
      initialSearchQuery="meadow"
    />
  ),
  'New action': <BucketsFixture viewport="mobile" newSheetInitiallyOpen />,
  'Upload queue': (
    <BucketsFixture
      viewport="mobile"
      initialFolderId="launch"
      showUploadQueueInitially
    />
  ),
  Empty: <BucketsFixture viewport="mobile" state="empty" />,
  Loading: <BucketsFixture viewport="mobile" state="loading" />,
  'Read only': <BucketsFixture viewport="responsive" state="read-only" />,
};
