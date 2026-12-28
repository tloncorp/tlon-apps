import {
  NavigationProp,
  StackActions,
  useIsFocused,
  useNavigation,
} from '@react-navigation/native';
import {
  AnalyticsEvent,
  createNotebookFolder,
  createNotebookNote,
  deleteNotebookFolder,
  deleteNotebookNote,
  moveNotebookFolder,
  moveNotebookNote,
  noteIsPublished,
  publishNotebookNote,
  publishedNotePath,
  publishedNoteUrl,
  renameNotebookFolder,
  trackEvent,
  unpublishNotebookNote,
  useLiveThreadUnreadsByChannel,
  useMutableCallback,
  useNotesSearchSupported,
  usePublishedNotesForNotebook,
} from '@tloncorp/shared';
import * as db from '@tloncorp/shared/db';
import { collectDescendantFolderIds } from '@tloncorp/shared/logic/notesTree';
import {
  DESKTOP_SIDEBAR_WIDTH,
  useIsWindowNarrow,
  useToast,
} from '@tloncorp/ui';
import * as Clipboard from 'expo-clipboard';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  type LayoutChangeEvent,
  Linking,
  Platform,
  View as NativeView,
} from 'react-native';
import { XStack, YStack } from 'tamagui';

import { useShip } from '../../../contexts/ship';
import type { RootStackParamList } from '../../../navigation/types';
import { useSheetDismissalAction } from '../../hooks/useSheetDismissalAction';
import { ActionSheet } from '../ActionSheet';
import {
  useRegisterChannelHeaderItem,
  useRegisterChannelHeaderLoadingSubtitle,
} from '../Channel/ChannelHeader';
import { ChannelNestedSidebar } from '../ChannelNestedSidebar';
import { ScreenHeader } from '../ScreenHeader';
import { useFloatingHeaderHeight } from '../conversationScrollChrome';
import { NotesActionGroupList } from './NotesActions';
import {
  NotebookGateMessage,
  notebookGateBlocksAccess,
  useNotebookData,
} from './NotesData';
import { useEntityDialog } from './NotesDialogPrimitives';
import {
  AddFolderDialog,
  MoveFolderSheet,
  RenameFolderDialog,
} from './NotesDialogs';
import {
  NotesBanner,
  confirmNotesDestructiveAction,
  errorMessage,
} from './NotesFeedback';
import {
  createNotesHeaderActions,
  createNotesNewFolderAction,
  createNotesNewNoteAction,
} from './NotesHeaderActions';
import { MoveNoteSheet } from './NotesMoveSheets';
import {
  NotesNoteDetail,
  type NotesNoteDraftSnapshot,
  getNotesNoteDraftSnapshot,
  getNotesNoteDraftSnapshotExpiry,
  usePendingNotesNoteSaveChanges,
} from './NotesNoteDetail';
import { NotesSearchModal } from './NotesSearchModal';
import type { NotesSearchResultNote } from './NotesSearchResults';
import { NotesEmptyDetailPane, NotesTreePane } from './NotesTreePane';
import { canSelectNotesImportSources } from './notesImport';
import {
  type PublishedNoteBaselines,
  notePublishContentKey,
  reconcilePublishedNoteUpdates,
  sameNoteIds,
} from './notesPublishMenu';
import { trackNotesActionError } from './notesTelemetry';
import {
  type FolderRow,
  buildFolderContentsRows,
  buildFolderDestinationRows,
  buildFolderNoteCounts,
  buildFolderRows,
  buildFolderUnreadCounts,
  getFolderLabel,
  getNextNoteIdAfterDelete,
  getNextNoteIdAfterFolderDelete,
  getNotesSidebarParentFolderId,
  makeNotesFolderPathLabeler,
} from './notesTree';
import { useNotesImportController } from './useNotesImportController';

const MOVE_OPERATION_TIMEOUT_MS = 12000;
const MOVE_OPERATION_TIMEOUT_MESSAGE =
  'Move is taking longer than expected. It may still finish syncing, so check before moving it again.';

function withMoveOperationTimeout(operation: Promise<void>): Promise<void> {
  return new Promise((resolve, reject) => {
    let settled = false;
    const timeout = setTimeout(() => {
      if (settled) return;
      settled = true;
      reject(new Error(MOVE_OPERATION_TIMEOUT_MESSAGE));
    }, MOVE_OPERATION_TIMEOUT_MS);

    operation.then(
      () => {
        if (settled) return;
        settled = true;
        clearTimeout(timeout);
        resolve();
      },
      (error) => {
        if (settled) return;
        settled = true;
        clearTimeout(timeout);
        reject(error);
      }
    );
  });
}

type PublishingAction = 'publish' | 'unpublish' | null;

export function NotesNativeChannel({
  channelId,
  channelTitle,
  folderId,
  groupId,
  initialNoteId,
  notebookFlag,
}: {
  channelId: string;
  channelTitle?: string;
  folderId?: number | null;
  groupId?: string | null;
  // Note to select on mount, so opening a note whose folder isn't the one on
  // screen lands with the tree showing that folder and the note selected in
  // it. Also carries notification/activity targets (via selectedPostId): if
  // the note hasn't synced yet, the open effect below retries until it lands.
  initialNoteId?: number | null;
  notebookFlag: string | null | undefined;
}) {
  const navigation = useNavigation<NavigationProp<RootStackParamList>>();
  const isFocused = useIsFocused();
  const { shipUrl } = useShip();
  // Browser web never sets shipUrl in the ship context (only the native and
  // desktop login flows do). The web app is served by the ship itself, so
  // published paths resolve against the current origin.
  const publishedUrlBase =
    shipUrl ||
    (Platform.OS === 'web' && typeof window !== 'undefined'
      ? window.location.origin
      : null);
  const isWindowNarrow = useIsWindowNarrow();
  const showToast = useToast();
  const useDesktopSplit = Platform.OS === 'web' && !isWindowNarrow;
  // Measure the channel pane after the app sidebar has taken its share.
  // Keep the editor mounted across resizes so a draft and caret survive.
  const [compact, setCompact] = useState(false);
  const [browsing, setBrowsing] = useState(false);
  const measurePane = useCallback((event: LayoutChangeEvent) => {
    const width = event.nativeEvent.layout.width;
    if (!width) return;
    const collapse = width < DESKTOP_SIDEBAR_WIDTH + 360;
    setCompact(collapse);
    if (!collapse) setBrowsing(false);
  }, []);
  const [desktopFolderId, setDesktopFolderId] = useState<number | null>(
    folderId ?? null
  );
  const [selectedNoteId, setSelectedNoteId] = useState<number | null>(
    initialNoteId ?? null
  );
  const [newFolderName, setNewFolderName] = useState('');
  const [newFolderParentId, setNewFolderParentId] = useState<number | null>(
    null
  );
  const [addFolderOpen, setAddFolderOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isCreatingNote, setIsCreatingNote] = useState(false);
  const [isCreatingFolder, setIsCreatingFolder] = useState(false);
  const [newActionSheetOpen, setNewActionSheetOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [pendingDesktopNoteId, setPendingDesktopNoteId] = useState<
    number | null
  >(null);
  const [publishingAction, setPublishingAction] =
    useState<PublishingAction>(null);
  const [renameFolderName, setRenameFolderName] = useState('');
  const [isDeletingFolder, setIsDeletingFolder] = useState(false);
  const {
    entity: movingNote,
    isPending: isMovingNote,
    open: openMoveNoteDialog,
    close: closeMoveNoteDialog,
    handleOpenChange: handleMoveNoteOpenChange,
    run: runMoveNote,
  } = useEntityDialog<db.NotesNote>();
  const {
    entity: renamingFolder,
    isPending: isRenamingFolder,
    open: openRenameFolderDialog,
    close: closeRenameFolderDialog,
    handleOpenChange: handleRenameFolderOpenChange,
    run: runRenameFolder,
  } = useEntityDialog<db.NotesFolder>();
  const {
    entity: movingFolder,
    isPending: isMovingFolder,
    open: openMoveFolderDialog,
    close: closeMoveFolderDialog,
    handleOpenChange: handleMoveFolderOpenChange,
    run: runMoveFolder,
  } = useEntityDialog<db.NotesFolder>();
  const [focusTitleNoteId, setFocusTitleNoteId] = useState<number | null>(null);
  const [startEditNoteId, setStartEditNoteId] = useState<number | null>(null);
  const activeNoteDraftRef = useRef<NotesNoteDraftSnapshot | null>(null);
  // Keyed on the active draft's *content*, not just its note id: the editor
  // republishes a snapshot on every keystroke, and continuous typing keeps
  // resetting the autosave debounce, so a note-id-only trigger would leave
  // the publish reconciliation stale for as long as the user keeps typing.
  const [activeDraftPublishKey, setActiveDraftPublishKey] = useState<
    string | null
  >(null);
  const publishedNoteContentBaselinesRef = useRef<PublishedNoteBaselines>(
    new Map()
  );
  const publishedNoteContentNotebookRef = useRef(notebookFlag);
  const [notesWithPublishedUpdates, setNotesWithPublishedUpdates] = useState(
    new Set<number>()
  );
  const [retainedDraftExpiryTick, setRetainedDraftExpiryTick] = useState(0);

  const searchSupported = useNotesSearchSupported();
  const { folders, notes, canEdit, rootFolderId, gate } = useNotebookData(
    notebookFlag,
    { syncEnabled: isFocused }
  );
  const { data: publishedNotes, refetch: refetchPublishedNotes } =
    usePublishedNotesForNotebook({
      notebookFlag,
      enabled: Boolean(notebookFlag),
    });
  const pendingNotesNoteSaveEpoch = usePendingNotesNoteSaveChanges();

  useEffect(() => {
    setDesktopFolderId(folderId ?? null);
  }, [folderId]);

  // Derived, never stored: the selected folder is the folder of the note
  // selected in the split pane — the only selection the tree makes visible.
  // Storing it separately let side effects (folder opens, moves) leave stale
  // invisible state behind that silently redirected imports.
  const selectedFolderId = useMemo(
    () =>
      selectedNoteId !== null
        ? (notes.find((note) => note.noteId === selectedNoteId)?.folderId ??
          null)
        : null,
    [notes, selectedNoteId]
  );

  const canImportFiles = canEdit && canSelectNotesImportSources('files');
  const canImportFolder = canEdit && canSelectNotesImportSources('folder');

  const parentFolderRows = useMemo(
    () => buildFolderRows(folders, rootFolderId, { includeRoot: true }),
    [folders, rootFolderId]
  );

  const folderNoteCounts = useMemo(
    () => buildFolderNoteCounts(folders, notes),
    [folders, notes]
  );
  // Per-note unreads ride thread unreads keyed by the raw note id; roll them
  // up the folder tree so every ancestor of an unread note shows a dot.
  const { data: noteUnreads } = useLiveThreadUnreadsByChannel(channelId);
  const unreadNoteIds = useMemo(() => {
    const ids = new Set<number>();
    noteUnreads?.forEach((unread) => {
      if ((unread.count ?? 0) > 0) {
        ids.add(Number(unread.threadId));
      }
    });
    return ids;
  }, [noteUnreads]);
  const folderUnreadCounts = useMemo(
    () => buildFolderUnreadCounts(folders, notes, unreadNoteIds),
    [folders, notes, unreadNoteIds]
  );
  const activeFolderId = useDesktopSplit
    ? (desktopFolderId ?? rootFolderId)
    : (folderId ?? rootFolderId);
  const displayedFolderId =
    activeFolderId != null &&
    activeFolderId !== rootFolderId &&
    folders.some((folder) => folder.folderId === activeFolderId)
      ? activeFolderId
      : null;
  useEffect(() => {
    if (displayedFolderId !== null) {
      trackEvent(AnalyticsEvent.NotesFolderOpened);
    }
  }, [displayedFolderId]);
  const treeRows = useMemo(
    () =>
      buildFolderContentsRows({
        folderId: activeFolderId,
        folderNoteCounts,
        folders,
        notes,
        rootFolderId,
      }),
    [activeFolderId, folderNoteCounts, folders, notes, rootFolderId]
  );
  const isNotePublished = useMemo(
    () => (noteId: number) => noteIsPublished(publishedNotes, noteId),
    [publishedNotes]
  );
  const getPublishedNoteUrl = useMemo(
    () => (note: db.NotesNote) => {
      if (!notebookFlag) {
        return null;
      }

      return publishedNoteUrl(
        publishedNotePath(notebookFlag, note.noteId),
        publishedUrlBase
      );
    },
    [notebookFlag, publishedUrlBase]
  );
  const getPublishedNoteShareUrl = useMemo(
    () => (publishedPath: string) => {
      return publishedNoteUrl(publishedPath, publishedUrlBase);
    },
    [publishedUrlBase]
  );
  const handleNoteDraftChange = useMutableCallback(
    (draft: NotesNoteDraftSnapshot | null) => {
      activeNoteDraftRef.current = draft;
      const nextKey = draft
        ? `${draft.noteId}:${notePublishContentKey({
            title: draft.title,
            body: draft.body,
          })}`
        : null;
      setActiveDraftPublishKey((current) =>
        current === nextKey ? current : nextKey
      );
    }
  );
  const getNotePublishContent = useMutableCallback((note: db.NotesNote) => {
    const activeDraft = activeNoteDraftRef.current;
    const draft =
      activeDraft &&
      activeDraft.notebookFlag === notebookFlag &&
      activeDraft.noteId === note.noteId
        ? activeDraft
        : notebookFlag
          ? getNotesNoteDraftSnapshot(notebookFlag, note.noteId)
          : null;
    if (draft) {
      return {
        title: draft.title,
        body: draft.body,
      };
    }

    return {
      title: note.title,
      body: note.bodyMd,
    };
  });
  useEffect(() => {
    if (!publishedNotes) return;

    if (publishedNoteContentNotebookRef.current !== notebookFlag) {
      publishedNoteContentNotebookRef.current = notebookFlag;
      publishedNoteContentBaselinesRef.current.clear();
    }

    const publishedNoteIds = new Set(
      publishedNotes.map((record) => record.noteId)
    );
    // Only published notes can need an update, and this runs on every
    // keystroke of an open draft — so don't key content for the rest of the
    // notebook just to have the reconciler discard it. Reading the content
    // first also prunes any snapshot that has expired since the last run.
    const publishableNotes = notes
      .filter((note) => publishedNoteIds.has(note.noteId))
      .map((note) => ({
        noteId: note.noteId,
        publishContent: getNotePublishContent(note),
      }));
    const next = reconcilePublishedNoteUpdates({
      baselines: publishedNoteContentBaselinesRef.current,
      notes: publishableNotes,
      publishedNoteIds,
    });
    setNotesWithPublishedUpdates((current) =>
      sameNoteIds(current, next) ? current : next
    );

    // A retained snapshot expiring silently changes what a publish would
    // send, and nothing announces it — so wake up at the earliest deadline
    // and reconcile again. The active note is excluded because its content
    // comes from the draft ref, which no deadline applies to.
    if (!notebookFlag) return;
    const activeDraft = activeNoteDraftRef.current;
    const activeDraftNoteId =
      activeDraft?.notebookFlag === notebookFlag ? activeDraft.noteId : null;
    let earliestExpiry: number | null = null;
    for (const note of publishableNotes) {
      if (note.noteId === activeDraftNoteId) continue;
      const expiry = getNotesNoteDraftSnapshotExpiry(notebookFlag, note.noteId);
      if (
        expiry !== null &&
        (earliestExpiry === null || expiry < earliestExpiry)
      ) {
        earliestExpiry = expiry;
      }
    }
    if (earliestExpiry === null) return;

    const timer = setTimeout(
      () => setRetainedDraftExpiryTick((tick) => tick + 1),
      Math.max(earliestExpiry - Date.now(), 0) + 1
    );
    return () => clearTimeout(timer);
    // `getNotePublishContent` reads draft state through refs, so the draft
    // content key, the save epoch, and the expiry tick are what re-run this
    // when the content a publish would send changes.
  }, [
    activeDraftPublishKey,
    getNotePublishContent,
    notebookFlag,
    notes,
    pendingNotesNoteSaveEpoch,
    publishedNotes,
    retainedDraftExpiryTick,
  ]);
  const hasPublishedUpdate = useMemo(
    () => (noteId: number) => notesWithPublishedUpdates.has(noteId),
    [notesWithPublishedUpdates]
  );
  const recordPublishedNoteContent = useMutableCallback(
    (note: db.NotesNote, content: { title: string; body: string }) => {
      const publishedContentKey = notePublishContentKey(content);
      publishedNoteContentBaselinesRef.current.set(
        note.noteId,
        publishedContentKey
      );
      // The note can advance while the publish request is in flight, so what
      // just went public is not necessarily what a publish would send now.
      // Settling this here rather than clearing the note outright matters
      // because nothing else is guaranteed to re-run: a save conflict
      // suspends autosave, and an idle editor changes no dependency.
      //
      // Resolve the current row rather than trusting the one captured when
      // the action started — an autosave can land mid-flight, and once the
      // editor closes there is no draft left to fall back on.
      const currentNote =
        notes.find((row) => row.noteId === note.noteId) ?? note;
      const needsUpdate =
        publishedContentKey !==
        notePublishContentKey(getNotePublishContent(currentNote));
      setNotesWithPublishedUpdates((current) => {
        if (current.has(note.noteId) === needsUpdate) return current;
        const next = new Set(current);
        if (needsUpdate) {
          next.add(note.noteId);
        } else {
          next.delete(note.noteId);
        }
        return next;
      });
    }
  );
  const selectNoteInPane = useMutableCallback((noteId: number | null) => {
    setBrowsing(false);
    setSelectedNoteId(noteId);
  });

  const didAutoSelectInitialNoteRef = useRef(false);
  useEffect(() => {
    if (
      !useDesktopSplit ||
      gate ||
      selectedNoteId !== null ||
      didAutoSelectInitialNoteRef.current
    ) {
      return;
    }
    // a notification/activity target that hasn't synced yet takes
    // precedence — auto-selecting the first note here would mark an
    // unrelated note read before the target appears
    if (
      initialNoteId != null &&
      consumedInitialNoteRef.current !== initialNoteId
    ) {
      return;
    }
    didAutoSelectInitialNoteRef.current = true;
    const firstNote = treeRows.find((row) => row.type === 'note')?.note;
    if (!firstNote) return;
    selectNoteInPane(firstNote.noteId);
  }, [
    selectNoteInPane,
    selectedNoteId,
    treeRows,
    useDesktopSplit,
    initialNoteId,
    gate,
  ]);

  useEffect(() => {
    // While the notebook is still gated, `notes` isn't authoritative yet —
    // clearing here would drop a selection seeded from the route before its
    // note had a chance to load.
    if (gate) return;
    if (
      selectedNoteId !== null &&
      !notes.some((note) => note.noteId === selectedNoteId)
    ) {
      setSelectedNoteId(null);
    }
  }, [gate, notes, selectedNoteId]);

  const openNoteId = useMutableCallback(
    (
      noteId: number,
      options?: { focusTitle?: boolean; startInEdit?: boolean }
    ) => {
      if (options?.focusTitle) {
        setFocusTitleNoteId(noteId);
      }
      if (options?.startInEdit) {
        setStartEditNoteId(noteId);
      }

      if (useDesktopSplit) {
        // A note that isn't in `notes` yet (just created, or a search hit on
        // a thin client) would be deselected straight away by the effect
        // that drops missing selections, so hold it until it syncs.
        if (notes.some((note) => note.noteId === noteId)) {
          setPendingDesktopNoteId(null);
          selectNoteInPane(noteId);
        } else {
          setPendingDesktopNoteId(noteId);
        }
        return;
      }

      setPendingDesktopNoteId(null);

      navigation.navigate('NotesDetail', {
        channelId,
        groupId: groupId ?? undefined,
        noteId,
        focusTitle: options?.focusTitle,
        startInEdit: options?.startInEdit,
      });
    }
  );

  const openNote = useMutableCallback(
    (
      note: db.NotesNote,
      options?: { focusTitle?: boolean; startInEdit?: boolean }
    ) => openNoteId(note.noteId, options)
  );

  useEffect(() => {
    if (pendingDesktopNoteId == null) return;
    if (!notes.some((note) => note.noteId === pendingDesktopNoteId)) return;

    openNoteId(pendingDesktopNoteId);
  }, [notes, openNoteId, pendingDesktopNoteId]);

  // a notification or activity press targets a specific note; open it once
  // its record has synced (the notes dep keeps this retrying until the note
  // appears, then the ref consumes the target). The state initializer above
  // covers already-synced notes on desktop; this also handles late sync and
  // narrow-mode navigation.
  const consumedInitialNoteRef = useRef<number | null>(null);
  useEffect(() => {
    if (initialNoteId == null) return;
    if (consumedInitialNoteRef.current === initialNoteId) return;
    const note = notes.find((n) => n.noteId === initialNoteId);
    if (!note) return;
    consumedInitialNoteRef.current = initialNoteId;
    openNote(note);
  }, [initialNoteId, notes, openNote]);

  const handleTitleAutoFocused = useMutableCallback(() => {
    setFocusTitleNoteId(null);
  });

  // The split view keeps search in an overlay so the tree and the open note
  // stay in place; a stacked layout has room for a screen of its own.
  const openSearch = useMutableCallback(() => {
    if (useDesktopSplit) {
      trackEvent(AnalyticsEvent.NotesSearchOpened);
      setSearchOpen(true);
      return;
    }

    // The search screen reports the open itself, so this path doesn't.
    navigation.navigate('NotesSearch', {
      channelId,
      groupId: groupId ?? undefined,
    });
  });

  // A search hit comes off the wire rather than out of the local tree, so it's
  // opened by id — the note may not be in `notes` yet on a thin client.
  //
  // The tree shows one folder's contents, so a hit from a different folder
  // also moves the desktop sidebar there. The detail pane stays mounted and
  // changes only because the user explicitly selected this search result.
  const handleSelectSearchResult = useMutableCallback(
    (note: NotesSearchResultNote) => {
      trackEvent(AnalyticsEvent.NotesSearchResultSelected);

      const noteFolderId = note.folderId ?? rootFolderId;
      if (!useDesktopSplit) {
        openNoteId(note.noteId);
        return;
      }

      if (noteFolderId != null && noteFolderId !== activeFolderId) {
        setDesktopFolderId(noteFolderId === rootFolderId ? null : noteFolderId);
      }

      openNoteId(note.noteId);
    }
  );

  const getSearchResultFolderPath = useMemo(
    () => makeNotesFolderPathLabeler({ folders, rootFolderId }),
    [folders, rootFolderId]
  );

  useEffect(() => {
    if (!useDesktopSplit || !isFocused || !searchSupported) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      // ⌘⇧F matches the standalone notes PWA's search shortcut. ⌘K is already
      // taken by the app-wide quick jump.
      if (
        (event.metaKey || event.ctrlKey) &&
        event.shiftKey &&
        event.key.toLowerCase() === 'f'
      ) {
        event.preventDefault();
        // Routed through openSearch so a shortcut open is reported like a
        // header-button one.
        if (searchOpen) {
          setSearchOpen(false);
        } else {
          openSearch();
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown, true);
    return () => document.removeEventListener('keydown', handleKeyDown, true);
  }, [isFocused, openSearch, searchOpen, searchSupported, useDesktopSplit]);

  const openFolder = useMutableCallback((folder: db.NotesFolder) => {
    if (useDesktopSplit) {
      setDesktopFolderId(folder.folderId);
      return;
    }

    navigation.dispatch(
      StackActions.push('NotesFolder', {
        channelId,
        folderId: folder.folderId,
        folderTitle: getFolderLabel(folder),
        groupId: groupId ?? undefined,
      })
    );
  });

  const activeSidebarFolder = folders.find(
    (folder) => folder.folderId === activeFolderId
  );
  const sidebarIsNested =
    activeFolderId != null && activeFolderId !== rootFolderId;
  const handleSidebarBack = useMutableCallback(() => {
    setDesktopFolderId(
      getNotesSidebarParentFolderId({
        folderId: activeFolderId,
        folders,
        rootFolderId,
      })
    );
  });

  const runAction = useMutableCallback(
    async (fallback: string, action: () => Promise<void>) => {
      setError(null);
      try {
        await action();
      } catch (e) {
        const message = errorMessage(e, fallback);
        trackNotesActionError(fallback, e, message);
        setError(message);
      }
    }
  );

  const getCreateTargetFolderId = useMutableCallback(
    (folderId?: number | null) =>
      folderId ?? activeFolderId ?? selectedFolderId ?? rootFolderId
  );

  const handleCreateNote = useMutableCallback(async (folderId?: number) => {
    if (!notebookFlag || !rootFolderId || !canEdit || isCreatingNote) return;
    const targetFolderId = getCreateTargetFolderId(folderId);
    if (!targetFolderId) return;
    setIsCreatingNote(true);
    await runAction('Failed to create note', async () => {
      const note = await createNotebookNote({
        notebookFlag,
        folderId: targetFolderId,
        title: '',
      });
      if (note) {
        trackEvent(AnalyticsEvent.NoteCreated);
        openNote(note, { focusTitle: true, startInEdit: true });
      }
    });
    setIsCreatingNote(false);
  });

  const openAddFolderDialog = useMutableCallback((parentFolderId?: number) => {
    setNewFolderName('');
    setNewFolderParentId(getCreateTargetFolderId(parentFolderId) ?? null);
    setAddFolderOpen(true);
  });

  const handleCreateFolder = useMutableCallback(async () => {
    if (!notebookFlag || !rootFolderId || !newFolderName.trim() || !canEdit) {
      return;
    }
    const parentFolderId = newFolderParentId ?? rootFolderId;
    setIsCreatingFolder(true);
    await runAction('Failed to create folder', async () => {
      const folder = await createNotebookFolder({
        notebookFlag,
        parentFolderId,
        name: newFolderName.trim(),
      });
      if (folder) {
        trackEvent(AnalyticsEvent.NotesFolderCreated);
      }
      setNewFolderName('');
      setNewFolderParentId(null);
      setAddFolderOpen(false);
    });
    setIsCreatingFolder(false);
  });

  const handleAddFolderOpenChange = useMutableCallback((open: boolean) => {
    setAddFolderOpen(open);
    if (!open) {
      setNewFolderParentId(null);
      return;
    }

    if (open) {
      setNewFolderName('');
      setNewFolderParentId(
        (currentParentId) => getCreateTargetFolderId(currentParentId) ?? null
      );
    }
  });

  const canDropImportNotes = canImportFolder && !notebookGateBlocksAccess(gate);
  const {
    dropImportProps,
    importFiles,
    importFolder,
    importNotice,
    isDragImportActive,
    isImportingNotes,
  } = useNotesImportController({
    activeFolderId,
    canDropImportNotes,
    canEdit,
    folders,
    notebookFlag,
    notes,
    rootFolderId,
    // Selection (the split pane's viewed note) is only visible in the split
    // layout; stacked navigation shows no selection to target.
    selectedFolderId: useDesktopSplit ? selectedFolderId : null,
    setError,
  });

  const handleMoveNoteToFolder = useMutableCallback(
    async (folderId: number) => {
      if (!notebookFlag || !movingNote || !canEdit || isMovingNote) return;

      const note = movingNote;
      const destinationLabel = getMoveDestinationLabel(
        parentFolderRows,
        folderId
      );
      closeMoveNoteDialog();

      if (folderId === note.folderId) {
        return;
      }

      await runAction('Failed to move note', () =>
        runMoveNote(() =>
          withMoveOperationTimeout(
            (async () => {
              await moveNotebookNote({
                notebookFlag,
                noteId: note.noteId,
                folderId,
              });
              setError(null);
              showToast({
                message: `Moved note to ${destinationLabel}`,
                duration: 1500,
              });
            })()
          )
        )
      );
    }
  );

  const handleNoteDeleted = useMutableCallback((deletedNoteId: number) => {
    if (selectedNoteId !== deletedNoteId) return;

    const nextNoteId = getNextNoteIdAfterDelete(treeRows, deletedNoteId);
    selectNoteInPane(nextNoteId);
  });

  const handleDeleteNote = useMutableCallback((note: db.NotesNote) => {
    if (!notebookFlag || !canEdit) return;

    const title = note.title || 'Untitled';
    confirmNotesDestructiveAction({
      webMessage: `Delete "${title}"?\n\nThis note will be removed from the notebook.`,
      nativeTitle: 'Delete note',
      nativeMessage: `Delete "${title}"? This note will be removed from the notebook.`,
      action: () => {
        void runAction('Failed to delete note', async () => {
          await deleteNotebookNote({
            notebookFlag,
            noteId: note.noteId,
          });
          handleNoteDeleted(note.noteId);
        });
      },
    });
  });

  const handleRenameNote = useMutableCallback((note: db.NotesNote) => {
    if (!canEdit) return;
    openNote(note, { focusTitle: true });
  });

  const openPublishedUrl = useMutableCallback(async (url: string) => {
    if (Platform.OS === 'web') {
      window.open(url, '_blank', 'noopener,noreferrer');
      return;
    }

    await Linking.openURL(url);
  });

  const handleViewPublishedNote = useMutableCallback((note: db.NotesNote) => {
    const publishedUrl = getPublishedNoteUrl(note);
    if (!publishedUrl) return;
    void openPublishedUrl(publishedUrl).catch((e) => {
      const message = errorMessage(e, 'Failed to open published note');
      trackNotesActionError('view published note', e, message);
      setError(message);
    });
  });

  const handlePublishNote = useMutableCallback(async (note: db.NotesNote) => {
    if (!notebookFlag || !canEdit || publishingAction) return;

    setPublishingAction('publish');
    try {
      let publishedUrl: string | null = null;
      let published = false;
      await runAction('Failed to publish note', async () => {
        const content = getNotePublishContent(note);
        const publishedPath = await publishNotebookNote({
          notebookFlag,
          noteId: note.noteId,
          title: content.title,
          body: content.body,
        });
        // Record only once the published list includes this note. Doing it
        // first leaves the baseline exposed to a reconciliation that still
        // sees the note as unpublished and prunes it, which would strand a
        // first publication with an unknown baseline. The ref write lands
        // before the effect runs for the refetched list.
        await refetchPublishedNotes();
        recordPublishedNoteContent(note, content);
        publishedUrl = getPublishedNoteShareUrl(publishedPath);
        published = true;
      });

      if (publishedUrl) {
        try {
          await Clipboard.setStringAsync(publishedUrl);
          showToast({
            message: 'Published note. Link copied to clipboard.',
            duration: 2000,
          });
        } catch (e) {
          const message = errorMessage(
            e,
            'Published note, but failed to copy link'
          );
          trackNotesActionError('copy published note link', e, message);
          setError(message);
        }
      } else if (published) {
        // No share URL could be built; the publish itself still succeeded,
        // so don't leave the user without feedback.
        showToast({ message: 'Published note.', duration: 2000 });
      }
    } finally {
      setPublishingAction(null);
    }
  });

  const handleUnpublishNote = useMutableCallback(async (note: db.NotesNote) => {
    if (!notebookFlag || !canEdit || publishingAction) return;

    setPublishingAction('unpublish');
    try {
      let unpublished = false;
      await runAction('Failed to unpublish note', async () => {
        await unpublishNotebookNote({
          notebookFlag,
          noteId: note.noteId,
        });
        await refetchPublishedNotes();
        unpublished = true;
      });
      if (unpublished) {
        showToast({ message: 'Unpublished note.', duration: 2000 });
      }
    } finally {
      setPublishingAction(null);
    }
  });

  const handleOpenRenameFolder = useMutableCallback(
    (folder: db.NotesFolder) => {
      openRenameFolderDialog(folder);
      setRenameFolderName(getFolderLabel(folder));
    }
  );

  const updateSelectionAfterFolderDelete = useMutableCallback(
    (deletedFolderIds: Set<number>) => {
      if (selectedNoteId === null) {
        return;
      }

      const selectedNote = notes.find((note) => note.noteId === selectedNoteId);
      if (!selectedNote || !deletedFolderIds.has(selectedNote.folderId)) {
        return;
      }

      const nextNoteId = getNextNoteIdAfterFolderDelete({
        rows: treeRows,
        deletedFolderIds,
        selectedNoteId,
      });
      selectNoteInPane(nextNoteId);
    }
  );

  const handleDeleteFolder = useMutableCallback((folder: db.NotesFolder) => {
    if (
      !notebookFlag ||
      !canEdit ||
      isDeletingFolder ||
      folder.folderId === rootFolderId
    ) {
      return;
    }

    const folderIds = collectDescendantFolderIds(folders, folder.folderId);
    const nestedFolderCount = Math.max(0, folderIds.size - 1);
    const noteCount = notes.filter((note) =>
      folderIds.has(note.folderId)
    ).length;
    const contents = [
      noteCount > 0 ? formatCount(noteCount, 'note') : null,
      nestedFolderCount > 0 ? formatCount(nestedFolderCount, 'folder') : null,
    ].filter(Boolean);
    const hasContents = contents.length > 0;
    const label = getFolderLabel(folder);
    const message = hasContents
      ? `Delete "${label}"?\n\nThis will permanently delete ${contents.join(
          ' and '
        )} inside this folder.`
      : `Delete "${label}"?\n\nThis folder will be permanently deleted.`;

    confirmNotesDestructiveAction({
      webMessage: message,
      nativeTitle: hasContents
        ? 'Delete folder and contents?'
        : 'Delete folder?',
      nativeMessage: message.replace(/\n\n/g, ' '),
      action: () => {
        setIsDeletingFolder(true);
        void runAction('Failed to delete folder', async () => {
          await deleteNotebookFolder({
            notebookFlag,
            folder,
          });
          updateSelectionAfterFolderDelete(folderIds);
        }).finally(() => setIsDeletingFolder(false));
      },
    });
  });

  const handleRenameFolder = useMutableCallback(async () => {
    if (!notebookFlag || !renamingFolder || !canEdit || isRenamingFolder) {
      return;
    }

    const nextName = renameFolderName.trim();
    if (!nextName) return;

    if (nextName === renamingFolder.name) {
      closeRenameFolderDialog();
      return;
    }

    await runAction('Failed to rename folder', () =>
      runRenameFolder(async () => {
        await renameNotebookFolder({
          notebookFlag,
          folder: renamingFolder,
          name: nextName,
        });
      })
    );
  });

  const handleMoveFolderToParent = useMutableCallback(
    async (parentFolderId: number) => {
      if (!notebookFlag || !movingFolder || !canEdit || isMovingFolder) {
        return;
      }

      const folder = movingFolder;
      const destinationLabel = getMoveDestinationLabel(
        parentFolderRows,
        parentFolderId
      );
      closeMoveFolderDialog();

      if (parentFolderId === folder.parentFolderId) {
        return;
      }

      await runAction('Failed to move folder', () =>
        runMoveFolder(() =>
          withMoveOperationTimeout(
            (async () => {
              await moveNotebookFolder({
                notebookFlag,
                folder,
                parentFolderId,
              });
              setError(null);
              showToast({
                message: `Moved folder to ${destinationLabel}`,
                duration: 1500,
              });
            })()
          )
        )
      );
    }
  );

  // The folder dialog and the import pickers cannot present while the "New"
  // sheet is still dismissing, so its actions run once that completes.
  const {
    dismissThenRun: dismissNewSheetThenRun,
    onDismissed: onNewSheetDismissed,
    presentationKey: newSheetKey,
  } = useSheetDismissalAction({
    open: newActionSheetOpen,
    onOpenChange: setNewActionSheetOpen,
  });

  const createActions = [
    createNotesNewNoteAction({
      action: () => void handleCreateNote(),
      disabled: isCreatingNote,
      testID: 'NotesNewNoteAction',
    }),
    createNotesNewFolderAction({
      action: () => openAddFolderDialog(),
      disabled: isCreatingFolder,
      testID: 'NotesNewFolderAction',
    }),
  ];

  const importActions = [
    ...(canImportFiles
      ? [
          {
            title: 'Import files',
            startIcon: 'ChannelNote' as const,
            action: importFiles,
            disabled: isImportingNotes,
            testID: 'NotesImportFilesAction',
          },
        ]
      : []),
    ...(canImportFolder
      ? [
          {
            title: 'Import folder',
            startIcon: 'Folder' as const,
            action: importFolder,
            disabled: isImportingNotes,
            testID: 'NotesImportFolderAction',
          },
        ]
      : []),
  ];

  const newActionGroups = [
    {
      accent: 'neutral' as const,
      actions: createActions,
    },
    ...(importActions.length > 0
      ? [
          {
            accent: 'neutral' as const,
            actions: importActions,
          },
        ]
      : []),
  ];

  const headerActionOptions = useMemo(
    () => ({
      canEdit,
      onNew: () => setNewActionSheetOpen(true),
      onSearch: searchSupported ? openSearch : undefined,
    }),
    [canEdit, openSearch, searchSupported]
  );
  const headerActions = useMemo(
    () =>
      !notebookFlag || notebookGateBlocksAccess(gate)
        ? null
        : createNotesHeaderActions(headerActionOptions),
    [gate, notebookFlag, headerActionOptions]
  );

  useRegisterChannelHeaderItem(useDesktopSplit ? null : headerActions);
  useRegisterChannelHeaderLoadingSubtitle(
    Platform.OS !== 'web' && isFocused && gate === 'loading'
      ? 'Loading notebook…'
      : null
  );

  const notesTreePane = (
    <NotesTreePane
      canEdit={canEdit}
      folderUnreadCounts={folderUnreadCounts}
      getPublishedNoteUrl={getPublishedNoteUrl}
      hasPublishedUpdate={hasPublishedUpdate}
      isDeletingFolder={isDeletingFolder}
      isNotePublished={isNotePublished}
      layout={useDesktopSplit ? 'takeover' : 'stack'}
      publishDisabled={publishingAction !== null}
      selectedNoteId={useDesktopSplit ? selectedNoteId : null}
      treeRows={treeRows}
      unreadNoteIds={unreadNoteIds}
      onDeleteFolder={handleDeleteFolder}
      onDeleteNote={handleDeleteNote}
      onMoveFolder={openMoveFolderDialog}
      onMoveNote={openMoveNoteDialog}
      onOpenNote={openNote}
      onPublishNote={handlePublishNote}
      onCreateFolderInFolder={(folder) => openAddFolderDialog(folder.folderId)}
      onCreateNoteInFolder={(folder) => void handleCreateNote(folder.folderId)}
      onRenameFolder={handleOpenRenameFolder}
      onRenameNote={handleRenameNote}
      onOpenFolder={openFolder}
      onUnpublishNote={handleUnpublishNote}
      onViewPublishedNote={handleViewPublishedNote}
    />
  );

  // NotesTreePane only mounts the scroll view that installs the transparent
  // header once it has rows; its empty state leaves the header opaque, and
  // padding the banner then would open a second header-height gap. The desktop
  // split is web-only, so the tree pane is the only path that matters here.
  const floatingHeaderHeight = useFloatingHeaderHeight(treeRows.length > 0);

  if (gate) {
    return (
      <NotebookGateMessage
        gate={gate}
        loadingTitle="Loading notebook"
        unavailableTitle="Notebook unavailable"
      />
    );
  }

  const banners =
    error || importNotice ? (
      // These sit outside the tree pane's scroll view, so nothing insets
      // them below a transparent header; the group clears it once.
      <YStack paddingTop={floatingHeaderHeight}>
        {error ? <NotesBanner message={error} tone="negative" /> : null}
        {importNotice ? <NotesBanner message={importNotice} /> : null}
      </YStack>
    ) : null;

  const treeOnly = compact && (browsing || selectedNoteId === null);
  const noteDetailPane = (
    <YStack
      flex={1}
      minWidth={0}
      backgroundColor="$background"
      display={treeOnly ? 'none' : 'flex'}
    >
      {compact && (
        <XStack paddingHorizontal="$l">
          <ScreenHeader.TextButton
            onPress={() => setBrowsing(true)}
            testID="NotesShowTree"
          >
            All notes
          </ScreenHeader.TextButton>
        </XStack>
      )}
      {!treeOnly && banners}
      {selectedNoteId === null ? (
        <NotesEmptyDetailPane
          canEdit={canEdit}
          isCreating={isCreatingNote}
          onCreateNote={() => void handleCreateNote()}
        />
      ) : (
        <NotesNoteDetail
          autoFocusTitle={focusTitleNoteId === selectedNoteId}
          headerActionsPlacement={treeOnly ? 'none' : 'channel-header'}
          noteId={selectedNoteId}
          notebookFlag={notebookFlag}
          onDraftChange={handleNoteDraftChange}
          onTitleAutoFocused={handleTitleAutoFocused}
          startInEdit={startEditNoteId === selectedNoteId}
          // This embedded pane shares the shell's notebook; syncing here too
          // would add a duplicate %notes subscription that keeps running
          // after this screen loses focus.
          syncEnabled={false}
        />
      )}
    </YStack>
  );

  return (
    <YStack
      flex={1}
      backgroundColor="$background"
      position="relative"
      {...dropImportProps}
    >
      {useDesktopSplit ? (
        <NativeView
          style={{ flex: 1, minHeight: 0, flexDirection: 'row' }}
          onLayout={measurePane}
        >
          {(!compact || treeOnly) && (
            <ChannelNestedSidebar
              width={compact ? '100%' : DESKTOP_SIDEBAR_WIDTH}
            >
              <ScreenHeader
                borderBottom
                testID="NotesSidebarHeader"
                title={
                  sidebarIsNested
                    ? getFolderLabel(activeSidebarFolder)
                    : (channelTitle ?? 'Notebook')
                }
                backAction={sidebarIsNested ? handleSidebarBack : undefined}
                rightActions={headerActions ?? undefined}
              />
              {treeOnly && banners}
              {notesTreePane}
            </ChannelNestedSidebar>
          )}
          {noteDetailPane}
        </NativeView>
      ) : (
        <>
          {banners}
          {notesTreePane}
        </>
      )}
      {isDragImportActive ? (
        <YStack
          pointerEvents="none"
          position="absolute"
          top={0}
          right={0}
          bottom={0}
          left={0}
          borderColor="$positiveText"
          borderWidth={2}
          backgroundColor="$backgroundHover"
          opacity={0.7}
        />
      ) : null}
      <ActionSheet
        key={newSheetKey}
        open={newActionSheetOpen}
        onOpenChange={setNewActionSheetOpen}
        onNativeDismissed={onNewSheetDismissed}
        modal
        unmountOnClose
      >
        <ActionSheet.SimpleHeader
          title="New"
          subtitle="Create or import notes or folders"
        />
        <ActionSheet.Content>
          <NotesActionGroupList
            groups={newActionGroups}
            onAction={(action) => dismissNewSheetThenRun(() => action?.())}
          />
        </ActionSheet.Content>
      </ActionSheet>
      <AddFolderDialog
        isCreating={isCreatingFolder}
        name={newFolderName}
        onCreate={handleCreateFolder}
        onNameChange={setNewFolderName}
        onOpenChange={handleAddFolderOpenChange}
        open={addFolderOpen}
        targetFolderLabel={getMoveDestinationLabel(
          parentFolderRows,
          newFolderParentId ?? activeFolderId ?? rootFolderId
        )}
      />
      <MoveNoteSheet
        folderRows={parentFolderRows}
        isMoving={isMovingNote}
        note={movingNote}
        onMove={handleMoveNoteToFolder}
        onOpenChange={handleMoveNoteOpenChange}
        open={movingNote !== null}
      />
      <RenameFolderDialog
        folder={renamingFolder}
        isRenaming={isRenamingFolder}
        name={renameFolderName}
        onNameChange={setRenameFolderName}
        onOpenChange={handleRenameFolderOpenChange}
        onRename={handleRenameFolder}
        open={renamingFolder !== null}
      />
      <MoveFolderSheet
        folder={movingFolder}
        folderRows={parentFolderRows}
        folders={folders}
        isMoving={isMovingFolder}
        onMove={handleMoveFolderToParent}
        onOpenChange={handleMoveFolderOpenChange}
        open={movingFolder !== null}
      />
      {useDesktopSplit ? (
        <NotesSearchModal
          getFolderPath={getSearchResultFolderPath}
          notebookFlag={notebookFlag}
          onOpenChange={setSearchOpen}
          onSelectNote={handleSelectSearchResult}
          open={searchOpen}
        />
      ) : null}
    </YStack>
  );
}

function formatCount(count: number, label: string) {
  return `${count} ${label}${count === 1 ? '' : 's'}`;
}

function getMoveDestinationLabel(
  folderRows: FolderRow[],
  folderId: number | null | undefined
) {
  if (folderId === null || folderId === undefined) {
    return 'folder';
  }

  return (
    buildFolderDestinationRows({ folderRows }).find(
      (destination) => destination.folder.folderId === folderId
    )?.displayPath ?? 'folder'
  );
}
