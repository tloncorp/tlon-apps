import type * as db from '@tloncorp/shared/db';
import * as logic from '@tloncorp/shared/logic';
import { Pressable } from '@tloncorp/ui';
import React, {
  ComponentProps,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { TamaguiWebElement, View, isWeb } from 'tamagui';

import { useChatOptions } from '../../contexts/chatOptions/useChatOptions';
import { useNavigation } from '../../contexts/navigation';
import * as utils from '../../utils';
import { Badge } from '../Badge';
import { ChatOptionsSheet } from '../ChatOptionsSheet';
import { ContactName } from '../ContactNameV2';
import { ListItem, type ListItemProps } from '../ListItem';

// Its own component so only notes rows — and only when this is the
// subtitle that wins — subscribe to the shared notes counts query. Read
// from a hook in `ChannelListItem` itself, every chat and DM row would
// rerender whenever any notebook's counts changed.
function NotesChannelSubtitle({ channel }: { channel: db.Channel }) {
  const subtitle = utils.useNotesChannelSubtitle(channel);
  return subtitle ? (
    <ListItem.ChatSubtitle>{subtitle}</ListItem.ChatSubtitle>
  ) : null;
}

// Separate for the same reason: only Buckets rows read the counts query.
function BucketsChannelSubtitle({ channel }: { channel: db.Channel }) {
  const subtitle = utils.useBucketsChannelSubtitle(channel);
  return subtitle ? (
    <ListItem.ChatSubtitle>{subtitle}</ListItem.ChatSubtitle>
  ) : null;
}

type ChannelListItemProps = {
  showGroupTitle?: boolean;
  /** The latest post preview, its time and the unread count. */
  showActivity?: boolean;
  useTypeIcon?: boolean;
  customSubtitle?: string;
  dimmed?: boolean;
  disableFocusedStyle?: boolean;
  onLayout?: ComponentProps<typeof ListItem>['onLayout'];
} & ListItemProps<db.Channel>;

export function ChannelListItem(props: ChannelListItemProps) {
  // A sidebar selection changes the navigation context for every row.
  // Only the old and new selections need to rebuild their previews.
  const isFocused = useNavigation().focusedChannelId === props.model.id;
  return <ChannelRow {...props} isFocused={isFocused} />;
}

const ChannelRow = React.memo(function ChannelRow({
  model,
  isFocused,
  StartIcon,
  useTypeIcon,
  customSubtitle,
  onPress,
  onLongPress,
  EndContent,
  dimmed,
  disableOptions = false,
  disableFocusedStyle = false,
  showGroupTitle = false,
  showActivity = true,
  onLayout,
  hoverStyle,
  ...props
}: ChannelListItemProps & { isFocused: boolean }) {
  const [open, setOpen] = useState(false);
  const { setChat } = useChatOptions(disableOptions);
  const [isHovered, setIsHovered] = useState(false);
  const containerRef = useRef<TamaguiWebElement>(null);
  const unreadCount = model.unread?.count ?? 0;
  const notified = model.unread?.notify ?? false;
  const title = utils.useChannelTitle(model);
  const firstMemberId = model.members?.[0]?.contactId ?? '';
  const memberCount = model.members?.length ?? 0;
  // Rows are two lines, as in Ochre: a preview takes the second line.
  const hasPreview = showActivity && !!model.lastPost && !model.isDmInvite;
  const hasSubtitle =
    !!customSubtitle ||
    (showGroupTitle && !!model.group) ||
    model.type === 'notes' ||
    model.type === 'buckets';
  // Three lines don't fit the two-line row's spacing, as in search results
  // that name the workspace too.
  const isThreeLines = hasPreview && hasSubtitle;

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
    if (isWeb && !disableOptions && containerRef.current) {
      const handleContextMenu = (e: MouseEvent) => {
        e.preventDefault();
        setOpen(true);
        setChat({
          type: 'channel',
          id: model.id,
        });
      };

      const element = containerRef.current;
      element.addEventListener('contextmenu', handleContextMenu);

      return () => {
        element.removeEventListener('contextmenu', handleContextMenu);
      };
    }
  }, [disableOptions, setChat, model.id]);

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

  const subtitleIcon = useMemo(() => {
    if (model.type === 'dm' || model.type === 'groupDm') {
      return memberCount > 2 ? 'ChannelMultiDM' : 'ChannelDM';
    } else {
      return utils.getChannelTypeIcon(model.type);
    }
  }, [model, memberCount]);

  const groupTitle = utils.useGroupTitle(model.group);
  const isDmType = model.type === 'dm' || model.type === 'groupDm';
  const dmMembers = isDmType ? model.members : [];

  return (
    <View ref={containerRef}>
      <Pressable
        borderRadius="$xl"
        onPress={open ? undefined : handlePress}
        onLongPress={isWeb ? undefined : handleLongPress}
        backgroundColor={
          !disableFocusedStyle && isFocused ? '$shadow' : undefined
        }
        {...(isWeb && !disableFocusedStyle && onPress
          ? { pressStyle: { backgroundColor: '$shadow' } }
          : {})}
        hoverStyle={hoverStyle ?? { backgroundColor: '$secondaryBackground' }}
        onMouseEnter={handleHoverIn}
        onMouseLeave={handleHoverOut}
      >
        <ListItem
          onLayout={onLayout}
          {...props}
          testID={
            model.type === 'dm' || model.type === 'groupDm'
              ? `ChannelListItem-${model.id}`
              : `ChannelListItem-${model.title}`
          }
        >
          {StartIcon !== undefined ? (
            StartIcon
          ) : (
            <ListItem.ChannelIcon
              model={model}
              useTypeIcon={useTypeIcon}
              dimmed={dimmed}
            />
          )}
          <ListItem.ChatMainContent
            {...(isThreeLines ? { height: 'auto', gap: '$2xs' } : null)}
          >
            <ListItem.ChatTitle dimmed={dimmed}>
              {isDmType && dmMembers && dmMembers.length > 0 ? (
                <>
                  {dmMembers.map((member, index) => (
                    <React.Fragment key={member.contactId}>
                      <ContactName contactId={member.contactId} mode="auto" />
                      {index < dmMembers.length - 1 && ', '}
                    </React.Fragment>
                  ))}
                </>
              ) : (
                title
              )}
            </ListItem.ChatTitle>
            {customSubtitle ? (
              <ListItem.ChatSubtitle>{customSubtitle}</ListItem.ChatSubtitle>
            ) : showGroupTitle && model.group ? (
              <ListItem.ChatSubtitle>{groupTitle}</ListItem.ChatSubtitle>
            ) : model.type === 'notes' ? (
              <NotesChannelSubtitle channel={model} />
            ) : model.type === 'buckets' ? (
              <BucketsChannelSubtitle channel={model} />
            ) : !hasPreview &&
              (model.type === 'dm' || model.type === 'groupDm') &&
              utils.hasNickname(model.members?.[0]?.contact) ? (
              <ListItem.SubtitleWithIcon icon={subtitleIcon}>
                <ContactName
                  contactId={firstMemberId}
                  mode="contactId"
                  expandLongIds
                />
                {memberCount === 3 && (
                  <>
                    {' and '}
                    <ContactName
                      contactId={model.members?.[1]?.contactId ?? ''}
                      mode="contactId"
                      expandLongIds
                    />
                  </>
                )}
                {memberCount > 3 && ` and ${memberCount - 1} others`}
              </ListItem.SubtitleWithIcon>
            ) : null}
            {hasPreview && model.lastPost && (
              <ListItem.PostPreview
                chat
                post={model.lastPost}
                showAuthor={model.type !== 'dm'}
              />
            )}
          </ListItem.ChatMainContent>

          {EndContent ??
            (showActivity ? (
              <ListItem.ChatEndContent>
                {model.lastPost?.receivedAt ? (
                  <ListItem.ChatTime time={model.lastPost.receivedAt} />
                ) : null}

                {model.isDmInvite ? (
                  <Badge text="Invite" />
                ) : (
                  <ListItem.Count
                    opacity={isHovered ? 0 : 1}
                    notified={notified}
                    count={unreadCount}
                    muted={logic.isMuted(
                      model.volumeSettings?.level,
                      'channel'
                    )}
                    marginTop={isWeb ? 3 : 'unset'}
                  />
                )}
              </ListItem.ChatEndContent>
            ) : null)}
        </ListItem>
        {isWeb && !disableOptions && (isHovered || open) && (
          <View position="absolute" right={10} top="$3xl">
            <ChatOptionsSheet
              open={open}
              onOpenChange={handleOpenChange}
              chat={{ type: 'channel', id: model.id }}
            />
          </View>
        )}
      </Pressable>
    </View>
  );
});
