import type * as db from '@tloncorp/shared/db';
import * as logic from '@tloncorp/shared/logic';
import { Pressable } from '@tloncorp/ui';
import React, { ComponentProps, useMemo } from 'react';
import { View, isWeb } from 'tamagui';

import { useNavigation } from '../../contexts/navigation';
import * as utils from '../../utils';
import { Badge } from '../Badge';
import { ChatOptionsSheet, useChatRowMenu } from '../ChatOptionsSheet';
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
  accessibilityActions,
  onAccessibilityAction,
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

  const {
    open,
    contextMenu,
    containerRef,
    showMenu,
    onEscapeKeyDown,
    handleHoverIn,
    handleHoverOut,
    handleOpenChange,
  } = useChatRowMenu(model.id, 'channel', disableOptions);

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

  const showsFocus = isFocused && !disableFocusedStyle;

  return (
    <View
      ref={containerRef}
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
        backgroundColor={showsFocus ? '$shadow' : undefined}
        {...(isWeb && !disableFocusedStyle && onPress
          ? { pressStyle: { backgroundColor: '$shadow' } }
          : {})}
        hoverStyle={
          showsFocus
            ? { backgroundColor: '$shadow' }
            : (hoverStyle ?? { backgroundColor: '$secondaryBackground' })
        }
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
                    opacity={showMenu ? 0 : 1}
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
      </Pressable>
      {showMenu && (
        <View position="absolute" right={10} top="$3xl">
          <ChatOptionsSheet
            contextMenu={contextMenu}
            onEscapeKeyDown={onEscapeKeyDown}
            triggerLabel={`Actions for ${title}`}
            open={open}
            onOpenChange={handleOpenChange}
            chat={{ type: 'channel', id: model.id }}
          />
        </View>
      )}
    </View>
  );
});
