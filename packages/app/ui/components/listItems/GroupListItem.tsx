// sort-imports-ignore
import * as db from '@tloncorp/shared/db';
import * as logic from '@tloncorp/shared/logic';
import {
  notesNotebookFlagFromChannelId,
  useWarmNotesNotebookSnapshot,
} from '@tloncorp/shared/store';
import { Pressable } from '@tloncorp/ui';
import { View, isWeb } from 'tamagui';

import { useMemo } from 'react';
import {
  getWorkspaceUnread,
  useWorkspacePreview,
} from '../../../hooks/useWorkspacePreview';
import { useContact } from '../../contexts/appDataContext';
import { useNavigation } from '../../contexts/navigation';
import { useGroupTitle } from '../../utils';
import { Badge } from '../Badge';
import { ChatOptionsSheet, useChatRowMenu } from '../ChatOptionsSheet';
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
  accessibilityActions,
  onAccessibilityAction,
  customSubtitle,
  recencyOverride,
  disableOptions = false,
  hoverStyle,
  ...props
}: {
  customSubtitle?: string;
  recencyOverride?: GroupRecencyOverride | null;
} & ListItemProps<db.Group>) => {
  const isFocused = useNavigation().focusedGroupId === model.id;
  const { isPending, label: statusLabel, isErrored } = getGroupStatus(model);
  const hostContact = useContact(model.hostUserId);
  const title = useGroupTitle(model, hostContact);

  const {
    open,
    contextMenu,
    containerRef,
    showMenu,
    onEscapeKeyDown,
    handleHoverIn,
    handleHoverOut,
    handleOpenChange,
  } = useChatRowMenu(model.id, 'group', isPending || disableOptions);

  const handlePress = logic.useMutableCallback(() => {
    onPress?.(model);
  });

  const handleLongPress = logic.useMutableCallback(() => {
    onLongPress?.(model);
  });

  const preview = useWorkspacePreview(model);
  const unread = getWorkspaceUnread(model, preview);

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
    <View
      ref={containerRef}
      data-group-id={model.id}
      testID={`GroupListItem-${model.title || 'Untitled workspace'}-${model.pin ? 'pinned' : 'unpinned'}`}
      onMouseEnter={handleHoverIn}
      onMouseLeave={handleHoverOut}
    >
      <Pressable
        accessible={!!(onPress || onLongPress || accessibilityActions)}
        accessibilityRole={onPress ? 'button' : undefined}
        accessibilityActions={accessibilityActions}
        onAccessibilityAction={onAccessibilityAction}
        borderRadius="$xl"
        onPress={open || !onPress ? undefined : handlePress}
        onLongPress={isWeb || !onLongPress ? undefined : handleLongPress}
        backgroundColor={isFocused ? '$shadow' : undefined}
        hoverStyle={
          isFocused
            ? { backgroundColor: '$shadow' }
            : (hoverStyle ?? { backgroundColor: '$secondaryBackground' })
        }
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
                    opacity={showMenu ? 0 : 1}
                    notified={unread.notify}
                    count={unread.count}
                    muted={logic.isMuted(model.volumeSettings?.level, 'group')}
                    marginTop={isWeb ? 3 : 'unset'}
                    testID="UnreadCount"
                  />
                </>
              )}
            </ListItem.ChatEndContent>
          )}
        </ListItem>
      </Pressable>
      {showMenu && (
        <View position="absolute" right={10} top="$3xl">
          <ChatOptionsSheet
            contextMenu={contextMenu}
            onEscapeKeyDown={onEscapeKeyDown}
            triggerLabel={`Actions for ${title}`}
            open={open}
            onOpenChange={handleOpenChange}
            chat={{ type: 'group', id: model.id }}
          />
        </View>
      )}
    </View>
  );
};
