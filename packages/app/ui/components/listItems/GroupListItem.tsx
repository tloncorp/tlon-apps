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
import { ContactName } from '../ContactNameV2';
import { OverflowTriggerButton } from '../OverflowMenuButton';
import { ListItem, ListItemProps } from '../ListItem';
import { getGroupStatus, getPostTypeIcon } from './listItemUtils';
import type { GroupRecencyOverride } from './chatListRecency';

function NotesActivitySubtitle({
  override,
}: {
  override: GroupRecencyOverride;
}) {
  useWarmNotesNotebookSnapshot({
    notebookFlag: notesNotebookFlagFromChannelId(override.channelId),
  });

  return (
    <ListItem.SubtitleWithIcon icon="ChannelNotebooks">
      {override.label}
    </ListItem.SubtitleWithIcon>
  );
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
  const unreadCount = model.unread?.count ?? 0;
  const notified = model.unread?.notify ?? false;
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

  const triggerButton = useMemo(
    () => (
      <OverflowTriggerButton
        paddingRight="$s"
        marginHorizontal="$-m"
        onPress={(e) => {
          e.stopPropagation();
        }}
      />
    ),
    []
  );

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

  const isSingleChannel = model.channels?.length === 1;
  const preview = useWorkspacePreview(model);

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
          <ListItem.MainContent>
            <ListItem.Title>{title}</ListItem.Title>
            {recencyOverride && !preview ? (
              <NotesActivitySubtitle override={recencyOverride} />
            ) : customSubtitle ? (
              <ListItem.Subtitle>{customSubtitle}</ListItem.Subtitle>
            ) : isSingleChannel ? (
              <ListItem.SubtitleWithIcon icon="ChannelMultiDM">
                Workspace
              </ListItem.SubtitleWithIcon>
            ) : preview ? (
              <ListItem.SubtitleWithIcon icon={getPostTypeIcon('chat')}>
                {preview.mainChat.title || 'Main chat'}
              </ListItem.SubtitleWithIcon>
            ) : model.lastPost ? (
              <ListItem.SubtitleWithIcon
                icon={getPostTypeIcon(model.lastPost.type)}
              >
                {(model.channels?.length ?? 0) > 1
                  ? model.channels?.[0]?.title
                  : 'Workspace'}
              </ListItem.SubtitleWithIcon>
            ) : isPending && model.hostUserId ? (
              <>
                <ListItem.SubtitleWithIcon icon="Mail">
                  Workspace invitation
                </ListItem.SubtitleWithIcon>
                <ListItem.Subtitle>
                  Hosted by{' '}
                  <ContactName contactId={model.hostUserId} numberOfLines={1} />
                </ListItem.Subtitle>
              </>
            ) : null}
            {preview?.line ? (
              <ListItem.Subtitle>{preview.line}</ListItem.Subtitle>
            ) : preview?.post ? (
              <ListItem.PostPreview post={preview.post} />
            ) : recencyOverride ? null : model.lastPost ? (
              <ListItem.PostPreview post={model.lastPost} />
            ) : !isPending ? (
              model.isPersonalGroup ? (
                <ListItem.Subtitle>Your personal workspace</ListItem.Subtitle>
              ) : (
                <ListItem.Subtitle>No posts yet</ListItem.Subtitle>
              )
            ) : null}
          </ListItem.MainContent>

          {props.EndContent ?? (
            <ListItem.EndContent>
              {statusLabel ? (
                <Badge
                  text={statusLabel}
                  type={isErrored ? 'warning' : 'positive'}
                />
              ) : (
                <>
                  <ListItem.Time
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
            </ListItem.EndContent>
          )}
        </ListItem>
        {isWeb && !isPending && !disableOptions && (isHovered || open) && (
          <View position="absolute" right={10} top="$3xl">
            <ChatOptionsSheet
              open={open}
              onOpenChange={handleOpenChange}
              chat={{ type: 'group', id: model.id }}
              trigger={triggerButton}
            />
          </View>
        )}
      </Pressable>
    </View>
  );
};
