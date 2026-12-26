import * as db from '@tloncorp/shared/db';
import {
  getNoteBodyPreview,
  getNoteReferencePath,
  noteTimestampMs,
} from '@tloncorp/shared/logic';
import { Icon, Pressable, useIsWindowNarrow } from '@tloncorp/ui';
import type { IconType } from '@tloncorp/ui';
import { useCallback, useState } from 'react';
import type { ReactNode } from 'react';
import { Platform, Switch } from 'react-native';
import { View, XStack } from 'tamagui';

import {
  desktopMenuPosition,
  showDesktopMenu,
} from '../../../platform/desktopMenu';
import { useCopyLink } from '../../hooks/useCopyChannelLink';
import { useSheetDismissalAction } from '../../hooks/useSheetDismissalAction';
import type { Action, ActionGroup } from '../ActionSheet';
import { ActionSheet, createActionGroups } from '../ActionSheet';
import { ListItem } from '../ListItem';
import { OverflowTriggerButton } from '../OverflowMenuButton';
import { UnreadDot } from '../UnreadDot';
import { NotesActionMenu } from './NotesActions';

export function FolderTreeRow({
  canEdit,
  folder,
  isDeleting,
  label,
  noteCount,
  unread = false,
  onDelete,
  onCreateFolder,
  onCreateNote,
  onMove,
  onPress,
  onRename,
}: {
  canEdit: boolean;
  folder: db.NotesFolder;
  isDeleting: boolean;
  label: string;
  noteCount: number;
  unread?: boolean;
  onDelete: (folder: db.NotesFolder) => void;
  onCreateFolder: (folder: db.NotesFolder) => void;
  onCreateNote: (folder: db.NotesFolder) => void;
  onMove: (folder: db.NotesFolder) => void;
  onPress: () => void;
  onRename: (folder: db.NotesFolder) => void;
}) {
  const subtitle = noteCount > 0 ? formatNoteCount(noteCount) : 'Folder';
  const actionGroups = createActionGroups(
    [
      'neutral',
      {
        title: 'New note',
        startIcon: 'ChannelNote',
        action: () => onCreateNote(folder),
        testID: 'NotesCreateNoteInFolderAction',
      },
      {
        title: 'New folder',
        startIcon: 'Folder',
        action: () => onCreateFolder(folder),
        testID: 'NotesCreateFolderInFolderAction',
      },
    ],
    [
      'neutral',
      {
        title: 'Rename folder',
        startIcon: 'EditList',
        action: () => onRename(folder),
        testID: 'NotesRenameFolderAction',
      },
      {
        title: 'Move folder',
        startIcon: 'Folder',
        action: () => onMove(folder),
        testID: 'NotesMoveFolderAction',
      },
    ],
    [
      'negative',
      {
        title: 'Delete folder',
        startIcon: 'Trash',
        action: () => onDelete(folder),
        disabled: isDeleting,
        testID: 'NotesDeleteFolderAction',
      },
    ]
  );
  const { actionsMenu, rowActionProps } = useRowActions({
    actionGroups,
    enabled: canEdit,
    header: {
      icon: 'Folder',
      title: label,
      subtitle,
    },
  });

  return (
    <TreeRowFrame
      {...rowActionProps}
      onPress={onPress}
      testID={`NotesFolderRow-${label}`}
    >
      <ListItem.SystemIcon icon="Folder" />
      <ListItem.MainContent>
        <ListItem.Title
          size="$body"
          color="$primaryText"
          fontWeight="400"
          letterSpacing={0}
        >
          {label}
        </ListItem.Title>
        <ListItem.Subtitle>{subtitle}</ListItem.Subtitle>
      </ListItem.MainContent>
      <ListItem.EndContent>
        <XStack alignItems="center" gap="$xs">
          {unread ? <UnreadDot testID={`NotesFolderUnread-${label}`} /> : null}
          {actionsMenu}
          <Icon type="ChevronRight" color="$tertiaryText" size="$m" />
        </XStack>
      </ListItem.EndContent>
    </TreeRowFrame>
  );
}

export function NoteRow({
  canEdit,
  hasPublishedUpdate,
  isPublished,
  note,
  publishDisabled,
  publishedUrl,
  selected = false,
  unread = false,
  onDelete,
  onMove,
  onPress,
  onPublish,
  onRename,
  onUnpublish,
  onViewPublished,
}: {
  canEdit: boolean;
  hasPublishedUpdate: boolean;
  isPublished: boolean;
  note: db.NotesNote;
  publishDisabled: boolean;
  publishedUrl?: string | null;
  selected?: boolean;
  unread?: boolean;
  onDelete: () => void;
  onMove: () => void;
  onPress: () => void;
  onPublish: () => void;
  onRename: () => void;
  onUnpublish: () => void;
  onViewPublished?: () => void;
}) {
  const updatedAt = noteTimestampMs(note.updatedAt ?? note.createdAt);
  const bodyPreview = getNoteBodyPreview(note.bodyMd);

  const actionGroups = createActionGroups(
    canEdit && [
      'neutral',
      {
        title: 'Rename note',
        startIcon: 'EditList',
        action: onRename,
        testID: `NotesRenameNoteAction-${note.noteId}`,
      },
      {
        title: 'Move to folder',
        startIcon: 'Folder',
        action: onMove,
        testID: `NotesMoveNoteAction-${note.noteId}`,
      },
    ],
    canEdit && [
      'negative',
      {
        title: 'Delete note',
        startIcon: 'Trash',
        action: onDelete,
        testID: `NotesDeleteNoteAction-${note.noteId}`,
      },
    ]
  );
  const referencePath = getNoteReferencePath(
    `notes/${note.notebookFlag}`,
    note.noteId
  );
  const copyReference = useCopyLink(referencePath);
  const copyPublishedLink = useCopyLink(publishedUrl ?? '');
  const publishToggle: Action = {
    title: 'Publish to web',
    startIcon: 'EyeOpen',
    action: isPublished ? onUnpublish : onPublish,
    disabled: publishDisabled,
    testID: `NotesPublishToggleAction-${note.noteId}`,
    // The row handles the press. Letting the switch handle taps too can
    // double-fire and conflicts with Android's sheet pan gesture.
    endIcon: (
      <View pointerEvents="none">
        <Switch value={isPublished} disabled={publishDisabled} />
      </View>
    ),
  };
  // Sheets keep these rows open so the publish switch and links update in place.
  const bottomGroups = createActionGroups(
    [
      'neutral',
      {
        title: 'Copy Sato reference',
        startIcon: 'Copy',
        testID: `NotesCopyReferenceAction-${note.noteId}`,
        action: copyReference,
        render: ({ action }) => (
          <ActionSheet.CopyAction
            action={action}
            copyText={referencePath}
            testID={action.testID}
          />
        ),
      },
    ],
    (canEdit || (isPublished && !!publishedUrl)) && [
      'neutral',
      canEdit && {
        ...publishToggle,
        selected: isPublished,
        render: () => (
          <ActionSheet.Action
            action={publishToggle}
            testID={publishToggle.testID}
          />
        ),
      },
      canEdit &&
        isPublished &&
        hasPublishedUpdate && {
          title: 'Update published note',
          startIcon: 'Refresh',
          action: onPublish,
          disabled: publishDisabled,
          testID: `NotesPublishNoteAction-${note.noteId}`,
        },
      isPublished && publishedUrl
        ? {
            title: 'Copy link',
            startIcon: 'Link',
            testID: `NotesCopyPublishedNoteAction-${note.noteId}`,
            action: copyPublishedLink,
            render: ({ action }) => (
              <ActionSheet.CopyAction
                action={action}
                copyText={publishedUrl}
                testID={action.testID}
              />
            ),
          }
        : null,
      isPublished &&
        !!publishedUrl &&
        onViewPublished && {
          title: 'View published note',
          startIcon: 'ExternalLink',
          action: onViewPublished,
          testID: `NotesViewPublishedNoteAction-${note.noteId}`,
        },
    ]
  );
  const { actionsMenu, rowActionProps } = useRowActions({
    actionGroups,
    enabled: true,
    header: {
      icon: 'ChannelNote',
      title: note.title || 'Untitled',
      subtitle: bodyPreview || 'Note',
    },
    bottomGroups,
  });

  return (
    <TreeRowFrame
      selected={selected}
      {...rowActionProps}
      onPress={onPress}
      testID={`NotesNoteRow-${note.noteId}`}
    >
      <ListItem.SystemIcon icon="ChannelNote" />
      <ListItem.MainContent>
        <ListItem.Title
          size="$body"
          color="$primaryText"
          fontWeight="400"
          letterSpacing={0}
        >
          {note.title || 'Untitled'}
        </ListItem.Title>
        {bodyPreview ? (
          <ListItem.Subtitle>{bodyPreview}</ListItem.Subtitle>
        ) : null}
      </ListItem.MainContent>
      {updatedAt || actionsMenu || unread ? (
        <ListItem.EndContent>
          <XStack alignItems="center" gap="$xs">
            {unread ? (
              <UnreadDot testID={`NotesNoteUnread-${note.noteId}`} />
            ) : null}
            {updatedAt ? (
              <ListItem.Time time={updatedAt} letterSpacing={0} />
            ) : null}
            {actionsMenu}
          </XStack>
        </ListItem.EndContent>
      ) : null}
    </TreeRowFrame>
  );
}

function useRowActions({
  actionGroups,
  enabled,
  header,
  bottomGroups,
}: {
  actionGroups: ActionGroup[];
  enabled: boolean;
  header: {
    icon: IconType;
    subtitle?: string;
    title: string;
  };
  bottomGroups?: ActionGroup[];
}) {
  const [open, setOpen] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const {
    dismissThenRun,
    onDismissed,
    cancel: cancelPendingAction,
    shouldRender,
    presentationKey,
  } = useSheetDismissalAction({
    open,
    onOpenChange: setOpen,
    waitForDismissal: Platform.OS !== 'web',
  });
  const openActions = (event?: MouseEvent) => {
    cancelPendingAction();
    const position = event && desktopMenuPosition(event);
    if (position) {
      void showDesktopMenu(position, [
        ...actionGroups,
        ...(bottomGroups ?? []),
      ]).then((shown) => {
        if (!shown) setOpen(true);
      });
    } else {
      setOpen(true);
    }
  };
  const isWindowNarrow = useIsWindowNarrow();
  const handleOpenChange = useCallback(
    (nextOpen: boolean) => {
      if (nextOpen) {
        cancelPendingAction();
      }
      setOpen(nextOpen);
    },
    [cancelPendingAction]
  );
  const handleAction = useCallback(
    (action?: () => void) => {
      dismissThenRun(() => action?.());
    },
    [dismissThenRun]
  );
  const hoverProps =
    Platform.OS === 'web'
      ? {
          onMouseEnter: () => setIsHovered(true),
          onMouseLeave: () => setIsHovered(false),
        }
      : {};
  const actionsTrigger =
    enabled && Platform.OS === 'web' && (open || isHovered) ? (
      <OverflowTriggerButton
        paddingHorizontal="$xs"
        paddingVertical="$xs"
        marginRight="$-xs"
        role="button"
        testID="NotesRowOverflowTrigger"
        onPress={(event) => {
          event.stopPropagation();
          // In popover mode (wide web) the menu's Popover.Trigger wrapper
          // toggles the open state itself; toggling here too would cancel
          // it out. In sheet mode the trigger renders bare, so it's on us.
          if (isWindowNarrow) {
            setOpen((currentOpen) => !currentOpen);
          }
        }}
      />
    ) : null;

  return {
    actionsMenu:
      enabled && (shouldRender || actionsTrigger) ? (
        <NotesActionMenu
          key={presentationKey}
          groups={actionGroups}
          header={header}
          open={open}
          onAction={handleAction}
          onOpenChange={handleOpenChange}
          onNativeDismissed={onDismissed}
          bottomContent={
            bottomGroups && (
              <ActionSheet.SimpleActionGroupList actionGroups={bottomGroups} />
            )
          }
          trigger={actionsTrigger}
        />
      ) : null,
    rowActionProps: {
      ...hoverProps,
      onOpenMenu: enabled ? openActions : undefined,
    },
  };
}

function TreeRowFrame({
  children,
  onPress,
  onOpenMenu,
  onMouseEnter,
  onMouseLeave,
  selected = false,
  testID,
}: {
  children: ReactNode;
  onPress: () => void;
  onOpenMenu?: (event?: MouseEvent) => void;
  onMouseEnter?: () => void;
  onMouseLeave?: () => void;
  selected?: boolean;
  testID?: string;
}) {
  return (
    <Pressable
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      onLongPress={onOpenMenu ? () => onOpenMenu() : undefined}
      onContextMenu={
        onOpenMenu &&
        ((event) => {
          event.preventDefault();
          event.stopPropagation();
          onOpenMenu(event.nativeEvent);
        })
      }
      onPress={onPress}
      testID={testID}
    >
      <ListItem
        alignItems="stretch"
        position="relative"
        borderRadius="$xl"
        backgroundColor={selected ? '$shadow' : 'transparent'}
        paddingLeft="$l"
        paddingRight="$l"
        paddingVertical="$l"
        gap="$l"
      >
        {children}
      </ListItem>
    </Pressable>
  );
}

function formatNoteCount(noteCount: number) {
  return `${noteCount} ${noteCount === 1 ? 'note' : 'notes'}`;
}
