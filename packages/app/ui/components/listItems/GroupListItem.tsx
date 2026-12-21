// sort-imports-ignore
import * as db from '@tloncorp/shared/db';
import * as logic from '@tloncorp/shared/logic';
import {
  notesNotebookFlagFromChannelId,
  useWarmNotesNotebookSnapshot,
} from '@tloncorp/shared/store';
import { Pressable } from '@tloncorp/ui';
import { TamaguiWebElement, View, isWeb } from 'tamagui';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useWorkspacePreview } from '../../../hooks/useWorkspacePreview';
import { useContact } from '../../contexts/appDataContext';
import { useChatOptions } from '../../contexts/chatOptions/useChatOptions';
import { useGroupTitle } from '../../utils';
import { Badge } from '../Badge';
import { ChatOptionsSheet } from '../ChatOptionsSheet';
import { ListItem, ListItemProps } from '../ListItem';
import { getGroupStatus } from './listItemUtils';
import type { GroupRecencyOverride } from './chatListRecency';

function NotesActivitySubtitle({
  override,
}: {
  override: GroupRecencyOverride;
}) {
  useWarmNotesNotebookSnapshot({
    notebookFlag: notesNotebookFlagFromChannelId(override.channelId),
  });

  return <ListItem.ChatSubtitle>{override.label}</ListItem.ChatSubtitle>;
}

export const GroupListItem = ({
  model,
  onPress,
  onLongPress,
  customSubtitle,
  recencyOverride,
  disableOptions = false,
  hoverStyle,
  ...props
}: {
  customSubtitle?: string;
  recencyOverride?: GroupRecencyOverride | null;
} & ListItemProps<db.Group>) => {
  const [open, setOpen] = useState(false);
  const { setChat } = useChatOptions(disableOptions);
  const [isHovered, setIsHovered] = useState(false);
  const containerRef = useRef<TamaguiWebElement>(null);

  const { isPending, label: statusLabel, isErrored } = getGroupStatus(model);
  const hostContact = useContact(model.hostUserId);
  const title = useGroupTitle(model, hostContact);

  const handleHoverIn = useCallback(() => {
    if (isWeb) {
      setIsHovered(true);
    }
  }, []);

  const handleHoverOut = useCallback(() => {
    if (isWeb) {
      setIsHovered(false);
    }
  }, []);

  useEffect(() => {
    if (isWeb && !isPending && !disableOptions && containerRef.current) {
      const handleContextMenu = (e: MouseEvent) => {
        e.preventDefault();
        setOpen(true);
        setChat({
          type: 'group',
          id: model.id,
        });
      };

      const element = containerRef.current;
      element.addEventListener('contextmenu', handleContextMenu);

      return () => {
        element.removeEventListener('contextmenu', handleContextMenu);
      };
    }
  }, [disableOptions, isPending, model.id, setChat]);

  const handleOpenChange = (isOpen: boolean) => {
    setOpen(isOpen);
    if (!isOpen) {
      setChat(null);
      setIsHovered(false);
    }
  };

  const handlePress = logic.useMutableCallback(() => {
    onPress?.(model);
  });

  const handleLongPress = logic.useMutableCallback(() => {
    onLongPress?.(model);
  });

  const preview = useWorkspacePreview(model);
  // A workspace with a main chat counts what it shows there.
  const unreadCount = preview
    ? preview.unreadCount
    : (model.unread?.count ?? 0);
  const notified = preview ? preview.notify : (model.unread?.notify ?? false);

  const wayfindingProgress = db.wayfindingProgress.useValue();
  const shouldHighlight = useMemo(() => {
    if (!model.isPersonalGroup) {
      return false;
    }

    const hasCoachMarks =
      !wayfindingProgress?.tappedAddCollection ||
      !wayfindingProgress?.tappedAddNote ||
      !wayfindingProgress?.tappedChatInput;

    return !wayfindingProgress?.viewedPersonalGroup && hasCoachMarks;
  }, [
    model.isPersonalGroup,
    wayfindingProgress?.tappedAddCollection,
    wayfindingProgress?.tappedAddNote,
    wayfindingProgress?.tappedChatInput,
    wayfindingProgress?.viewedPersonalGroup,
  ]);

  return (
    <View ref={containerRef}>
      <Pressable
        data-group-id={model.id}
        borderRadius="$xl"
        onPress={open ? undefined : handlePress}
        onLongPress={isWeb ? undefined : handleLongPress}
        hoverStyle={hoverStyle ?? { backgroundColor: '$secondaryBackground' }}
        onMouseEnter={handleHoverIn}
        onMouseLeave={handleHoverOut}
        testID={`GroupListItem-${model.title || 'Untitled workspace'}-${model.pin ? 'pinned' : 'unpinned'}`}
      >
        <ListItem
          {...props}
          alignItems={isPending ? 'center' : 'stretch'}
          backgroundColor={shouldHighlight ? '$positiveBackground' : 'unset'}
        >
          <ListItem.GroupIcon
            model={model}
            memberCount={model.memberCount ?? undefined}
          />
          <ListItem.ChatMainContent>
            <ListItem.ChatTitle>{title}</ListItem.ChatTitle>
            {recencyOverride && !preview?.line && !preview?.post ? (
              <NotesActivitySubtitle override={recencyOverride} />
            ) : customSubtitle ? (
              <ListItem.ChatSubtitle>{customSubtitle}</ListItem.ChatSubtitle>
            ) : isPending && model.hostUserId ? (
              <ListItem.ChatSubtitle>
                Workspace invitation
              </ListItem.ChatSubtitle>
            ) : preview?.line ? (
              <ListItem.ChatSubtitle>{preview.line}</ListItem.ChatSubtitle>
            ) : preview?.post ? (
              <ListItem.PostPreview post={preview.post} chat />
            ) : !preview && model.lastPost ? (
              // Only a workspace with no main chat previews its other
              // channels.
              <ListItem.PostPreview post={model.lastPost} chat />
            ) : isPending ? null : model.isPersonalGroup ? (
              <ListItem.ChatSubtitle>
                Your personal workspace
              </ListItem.ChatSubtitle>
            ) : (
              <ListItem.ChatSubtitle>No posts yet</ListItem.ChatSubtitle>
            )}
          </ListItem.ChatMainContent>

          {props.EndContent ?? (
            <ListItem.ChatEndContent>
              {statusLabel ? (
                <Badge
                  text={statusLabel}
                  type={isErrored ? 'warning' : 'positive'}
                />
              ) : (
                <>
                  <ListItem.ChatTime
                    time={recencyOverride?.timestamp ?? model.lastPostAt}
                  />
                  <ListItem.Count
                    opacity={isHovered ? 0 : 1}
                    notified={notified}
                    count={unreadCount}
                    muted={logic.isMuted(model.volumeSettings?.level, 'group')}
                    marginTop={isWeb ? 3 : 'unset'}
                    testID="UnreadCount"
                  />
                </>
              )}
            </ListItem.ChatEndContent>
          )}
        </ListItem>
        {isWeb && !isPending && !disableOptions && (isHovered || open) && (
          <View position="absolute" right={10} top="$3xl">
            <ChatOptionsSheet
              open={open}
              onOpenChange={handleOpenChange}
              chat={{ type: 'group', id: model.id }}
            />
          </View>
        )}
      </Pressable>
    </View>
  );
};
