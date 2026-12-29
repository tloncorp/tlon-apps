import * as db from '@tloncorp/shared/db';
import * as logic from '@tloncorp/shared/logic';
import * as store from '@tloncorp/shared/store';
import { Icon, Image, Pressable, Text } from '@tloncorp/ui';
import React, { ReactNode, useCallback, useMemo } from 'react';
import { View, XStack, YStack } from 'tamagui';

import { formatFileSize } from '../../../features/buckets/useLiveBucket';
import {
  useOpenBucketEntry,
  useOpenWorkspaceActivityRow,
} from '../../../hooks/useOpenWorkspaceActivityRow';
import { useRootNavigation } from '../../../navigation/utils';
import { getChannelTypeIcon } from '../../utils/channelUtils';
import { ContactAvatar } from '../Avatar';
import { ContactName } from '../ContactNameV2';
import { usePostContent } from '../PostContent/contentUtils';
import { SentTimeText } from '../SentTimeText';
import { ChannelDivider } from './ChannelDivider';
import type { ActivityListRow } from './PostList/shared';

type Row = logic.WorkspaceActivityRow;

const GALLERY_TILES = 4;
const GALLERY_TILE_SIZE = 72;
const SHOWN_FILES = 3;
// Keeps a note's snippet near 70 characters a line on desktop. The rest of the
// row width is the channel tile's indent (36) and the row's padding (2 × 12).
const ROW_MAX_WIDTH = 480 + 36 + 24;

/**
 * One activity row as a conversation list item, under the day or unread
 * divider that opens it. Redrawn only when what it shows changes.
 */
export const WorkspaceActivityListItem = React.memo(
  function WorkspaceActivityListItem({
    row,
    channel,
    divider,
    opensDay,
    unreadCount,
  }: {
    row: Row;
    channel: db.Channel;
    divider: 'day' | 'unread' | null;
    opensDay: boolean;
    unreadCount: number;
    /** Compared instead of the row, which is rebuilt on every change. */
    signature: string;
  }) {
    return (
      <>
        {divider ? (
          <ChannelDivider
            post={{ receivedAt: row.lastAt }}
            unreadCount={divider === 'unread' ? unreadCount : 0}
            isFirstPostOfDay={opensDay}
          />
        ) : null}
        <YStack maxWidth={ROW_MAX_WIDTH}>
          <WorkspaceActivityRow row={row} channel={channel} />
        </YStack>
      </>
    );
  },
  (prev, next) =>
    prev.signature === next.signature &&
    prev.divider === next.divider &&
    prev.opensDay === next.opensDay &&
    prev.unreadCount === next.unreadCount &&
    prev.channel === next.channel
);

/** A conversation's activity row, as both conversation lists draw it. */
export function ActivityRowItem({
  item,
  showDividers,
  unreadCount,
}: {
  item: ActivityListRow;
  showDividers: boolean;
  unreadCount?: number | null;
}) {
  return (
    <WorkspaceActivityListItem
      row={item.row}
      channel={item.channel}
      signature={item.signature}
      divider={
        !showDividers
          ? null
          : item.opensUnread
            ? 'unread'
            : item.opensDay
              ? 'day'
              : null
      }
      opensDay={item.opensDay}
      unreadCount={unreadCount ?? 0}
    />
  );
}

/**
 * Activity from a workspace's other channels, shown in its main chat as quiet
 * rows in the message column: who did what and where, then what they added,
 * each timed like a message.
 */
export function WorkspaceActivityRowGroup({
  rows,
  channelsById,
}: {
  rows: Row[];
  channelsById: Map<string, db.Channel>;
}) {
  return (
    <YStack maxWidth={ROW_MAX_WIDTH}>
      {rows.map((row) => {
        const channel = channelsById.get(row.channelId);
        return channel ? (
          <WorkspaceActivityRow key={row.key} row={row} channel={channel} />
        ) : null;
      })}
    </YStack>
  );
}

const WorkspaceActivityRow = React.memo(function WorkspaceActivityRow({
  row,
  channel,
}: {
  row: Row;
  channel: db.Channel;
}) {
  switch (row.kind) {
    case 'posts':
      return <GalleryRow row={row} channel={channel} />;
    case 'notes':
      return channel.type === 'notes' ? (
        <NotesNoteRow row={row} channel={channel} />
      ) : (
        <NotebookPostRow row={row} channel={channel} />
      );
    case 'files':
      return <FilesRow row={row} channel={channel} />;
    default:
      return <ChatRow row={row} channel={channel} />;
  }
});

function RowFrame({
  row,
  channel,
  summary,
  onPress,
  children,
}: {
  row: Row;
  channel: db.Channel;
  summary: ReactNode;
  /** In place of opening the row where it starts. */
  onPress?: () => void;
  children?: ReactNode;
}) {
  const openRow = useOpenWorkspaceActivityRow();
  const handlePress = useCallback(() => {
    openRow(row, channel);
  }, [channel, openRow, row]);

  // The whole row opens its source; tiles, notes and files inside it keep
  // their own targets. Spaced like a message from someone new, as each row
  // starts with its own tile: the summary sits higher in its line than a
  // message's author does, so the row takes a little more room above.
  return (
    <Pressable
      onPress={onPress ?? handlePress}
      accessibilityRole="button"
      testID="WorkspaceActivityLine"
      paddingHorizontal="$l"
      paddingTop={20}
      paddingBottom="$xl"
    >
      <XStack alignItems="center" gap="$l" height={24}>
        <View
          width={24}
          height={24}
          borderRadius={6}
          backgroundColor="$secondaryBackground"
          alignItems="center"
          justifyContent="center"
        >
          <Icon
            type={getChannelTypeIcon(channel.type)}
            customSize={[14, 14]}
            color="$secondaryText"
          />
        </View>
        <Text
          size="$label/l"
          color="$secondaryText"
          numberOfLines={1}
          flexShrink={1}
        >
          {summary}
        </Text>
        <SentTimeText sentAt={row.lastAt} flexShrink={0} />
      </XStack>
      {children ? (
        <View paddingLeft={36} paddingTop="$m">
          {children}
        </View>
      ) : null}
    </Pressable>
  );
}

function Strong({ children }: { children: ReactNode }) {
  return <Text color="$primaryText">{children}</Text>;
}

/** "Ana", "Ana and Chris", or "Ana and 2 others", the newest first. */
function Authors({ authorIds }: { authorIds: string[] }) {
  const others = authorIds.length - 1;
  return (
    <>
      <Strong>
        <ContactName contactId={authorIds[0]} />
      </Strong>
      {others === 1 ? (
        <>
          {' and '}
          <Strong>
            <ContactName contactId={authorIds[1]} />
          </Strong>
        </>
      ) : others > 1 ? (
        ` and ${others} others`
      ) : null}
    </>
  );
}

function plural(count: number, one: string, many: string) {
  return count === 1 ? `1 ${one}` : `${count} ${many}`;
}

// ---------- chat: messages, thread replies, a mention ----------

function ChatRow({ row, channel }: { row: Row; channel: db.Channel }) {
  const count = row.posts.length;
  const summary = row.isMention ? (
    <>
      <Authors authorIds={row.authorIds} />
      {' mentioned you in '}
      <Strong>{channel.title}</Strong>
    </>
  ) : (
    <>
      <Strong>
        {row.kind === 'replies'
          ? plural(count, 'reply', 'replies')
          : plural(count, 'message', 'messages')}
      </Strong>
      {row.kind === 'replies' ? ' in a thread in ' : ' in '}
      <Strong>{channel.title}</Strong>
    </>
  );
  const shown = logic.workspaceActivityShownMessages(row);
  return (
    <RowFrame row={row} channel={channel} summary={summary}>
      {shown.length ? (
        <YStack gap="$xs">
          {shown.map((post) => (
            <XStack key={post.id} alignItems="center" gap="$m">
              <ContactAvatar
                contactId={post.authorId}
                size="custom"
                width={16}
                height={16}
                borderRadius={4}
              />
              <Text
                size="$label/m"
                color="$secondaryText"
                numberOfLines={1}
                flex={1}
              >
                <Strong>
                  <ContactName contactId={post.authorId} />
                </Strong>{' '}
                {post.textContent}
              </Text>
            </XStack>
          ))}
        </YStack>
      ) : null}
    </RowFrame>
  );
}

// ---------- gallery ----------

function GalleryRow({ row, channel }: { row: Row; channel: db.Channel }) {
  const { navigateToPost, navigateToChannel } = useRootNavigation();
  const ids = useMemo(() => row.posts.map((post) => post.id), [row.posts]);
  // All of the row's posts, so the summary can say whether they're photos.
  const { data: posts } = store.usePostsByIds(ids);
  const present = useMemo(
    () => ids.flatMap((id) => posts?.find((post) => post.id === id) ?? []),
    [ids, posts]
  );
  const ordered = present.slice(0, GALLERY_TILES);
  const more = present.length - GALLERY_TILES;
  const count = posts ? present.length : row.posts.length;
  const noun =
    present.length && present.every(hasImage)
      ? plural(count, 'photo', 'photos')
      : plural(count, 'post', 'posts');
  const summary = (
    <>
      <Authors authorIds={row.authorIds} />
      {` added ${noun} to `}
      <Strong>{channel.title}</Strong>
    </>
  );
  const firstHiddenId = present[GALLERY_TILES]?.id;
  const handleMore = useCallback(() => {
    navigateToChannel(channel, firstHiddenId);
  }, [channel, firstHiddenId, navigateToChannel]);

  return (
    <RowFrame row={row} channel={channel} summary={summary}>
      {ordered.length ? (
        <XStack gap="$s">
          {ordered.map((post, index) => (
            <GalleryTile
              key={post.id}
              post={post}
              more={index === ordered.length - 1 && more > 0 ? more : 0}
              onPress={
                index === ordered.length - 1 && more > 0
                  ? handleMore
                  : () => navigateToPost(post)
              }
            />
          ))}
        </XStack>
      ) : !posts ? (
        // Holds the tiles' place, so the chat doesn't move when they load.
        <XStack gap="$s">
          {ids.slice(0, GALLERY_TILES).map((id) => (
            <View
              key={id}
              width={GALLERY_TILE_SIZE}
              height={GALLERY_TILE_SIZE}
              borderRadius="$l"
              backgroundColor="$secondaryBackground"
            />
          ))}
        </XStack>
      ) : null}
    </RowFrame>
  );
}

function hasImage(post: db.Post) {
  return !!post.hasImage || !!post.image;
}

function GalleryTile({
  post,
  more,
  onPress,
}: {
  post: db.Post;
  more: number;
  onPress: () => void;
}) {
  const content = usePostContent(post);
  const image = content.find((block) => block.type === 'image');
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      testID="WorkspaceActivityGalleryTile"
      width={GALLERY_TILE_SIZE}
      height={GALLERY_TILE_SIZE}
      borderRadius="$l"
      overflow="hidden"
      backgroundColor="$secondaryBackground"
    >
      {image && image.type === 'image' ? (
        <Image
          source={{ uri: image.src }}
          width={GALLERY_TILE_SIZE}
          height={GALLERY_TILE_SIZE}
          contentFit="cover"
          fallback={null}
        />
      ) : (
        <Text
          size="$label/s"
          fontSize={10}
          lineHeight={13}
          color="$secondaryText"
          padding="$s"
          numberOfLines={5}
        >
          {post.textContent || post.title || ''}
        </Text>
      )}
      {more > 0 ? (
        <View
          position="absolute"
          top={0}
          left={0}
          right={0}
          bottom={0}
          backgroundColor="rgba(26,24,24,0.45)"
          alignItems="center"
          justifyContent="center"
        >
          <Text size="$label/m" color="$white">
            {`+${more}`}
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
}

// ---------- notes ----------

function NoteCard({
  title,
  body,
  onPress,
}: {
  title: string | null;
  body: string | null;
  onPress: () => void;
}) {
  // Drawn as a page: the note's opening, as it reads in the note itself.
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      testID="WorkspaceActivityNote"
      backgroundColor="$background"
      borderColor="$border"
      borderWidth={1}
      borderRadius="$l"
      padding="$xl"
    >
      <YStack gap="$xl">
        <Text size="$label/3xl" numberOfLines={2}>
          {title || 'Untitled note'}
        </Text>
        {body ? (
          <Text size="$body" numberOfLines={3}>
            {body}
          </Text>
        ) : null}
      </YStack>
    </Pressable>
  );
}

function noteSummary(row: Row, channel: db.Channel) {
  return (
    <>
      <Authors authorIds={row.authorIds} />
      {row.posts[0].edited ? ' updated a note in ' : ' posted a note in '}
      <Strong>{channel.title}</Strong>
    </>
  );
}

/** A note in a legacy notebook, which is a post. */
function NotebookPostRow({ row, channel }: { row: Row; channel: db.Channel }) {
  const { navigateToPost } = useRootNavigation();
  const ids = useMemo(() => [row.posts[0].id], [row.posts]);
  const { data: posts } = store.usePostsByIds(ids);
  const post = posts?.[0];
  // The row has the note's text, so the card needn't wait for the post.
  const shown = posts ? post : row.posts[0];
  const handlePress = useCallback(() => {
    if (post) {
      navigateToPost(post);
    }
  }, [navigateToPost, post]);
  return (
    <RowFrame row={row} channel={channel} summary={noteSummary(row, channel)}>
      {shown ? (
        <NoteCard
          title={shown.title ?? null}
          body={shown.textContent ?? null}
          onPress={handlePress}
        />
      ) : null}
    </RowFrame>
  );
}

/**
 * A note in a Notes channel. Its notebook is only fetched when opened, so the
 * body comes from the note's preview, as a reference to it in a chat shows.
 */
function NotesNoteRow({ row, channel }: { row: Row; channel: db.Channel }) {
  const openRow = useOpenWorkspaceActivityRow();
  const note = row.posts[0];
  const { data: preview } = store.useNoteReference({
    channelId: channel.id,
    noteId: note.id,
  });
  const handlePress = useCallback(() => {
    openRow(row, channel);
  }, [channel, openRow, row]);
  return (
    <RowFrame row={row} channel={channel} summary={noteSummary(row, channel)}>
      <NoteCard
        title={preview?.title ?? note.title ?? null}
        body={preview?.snippet ?? null}
        onPress={handlePress}
      />
    </RowFrame>
  );
}

// ---------- Bucket files ----------

type BucketEntry = NonNullable<
  Awaited<ReturnType<typeof db.getBucket>>
>['entries'][number];

function FilesRow({ row, channel }: { row: Row; channel: db.Channel }) {
  const { openFolder, openFile } = useOpenBucketEntry();
  const { data: bucket } = store.useBucket({ channelId: channel.id });
  // What the manifest holds now: a deleted file drops out, and a moved one
  // shows where it is.
  const files = useMemo(() => {
    const byId = new Map(
      (bucket?.entries ?? []).map((entry) => [String(entry.entryId), entry])
    );
    return row.posts.flatMap((item) => {
      const entry = byId.get(item.id);
      return entry && entry.kind === 'file' ? [entry] : [];
    });
  }, [bucket?.entries, row.posts]);
  const folderId = files[0]?.parentId ?? null;
  const folder = bucket?.entries.find(
    (entry) => entry.kind === 'folder' && entry.entryId === folderId
  );

  const handleOpenFolder = useCallback(
    () => openFolder(channel, folderId),
    [channel, folderId, openFolder]
  );
  const handleOpenFile = useCallback(
    (entry: BucketEntry) => openFile(channel, entry.entryId),
    [channel, openFile]
  );

  if (bucket && !files.length) {
    return null;
  }
  const count = bucket ? files.length : row.posts.length;
  const summary = (
    <>
      <Authors authorIds={row.authorIds} />
      {` added ${plural(count, 'file', 'files')} to `}
      <Strong>{channel.title}</Strong>
    </>
  );
  const more = files.length - SHOWN_FILES;
  return (
    <RowFrame
      row={row}
      channel={channel}
      summary={summary}
      // The folder the bar shows, which a move can change since the upload.
      onPress={files.length ? handleOpenFolder : undefined}
    >
      {files.length ? (
        <YStack
          backgroundColor="$secondaryBackground"
          borderRadius="$l"
          paddingHorizontal="$l"
        >
          <Pressable
            onPress={handleOpenFolder}
            accessibilityRole="button"
            testID="WorkspaceActivityFolder"
          >
            <XStack alignItems="center" gap="$s" height={32}>
              <Icon
                type="Folder"
                customSize={[14, 14]}
                color="$secondaryText"
              />
              <Text
                size="$label/m"
                color="$secondaryText"
                numberOfLines={1}
                flexShrink={1}
              >
                {folder ? `${channel.title} › ${folder.name}` : channel.title}
              </Text>
              <Icon
                type="ChevronRight"
                customSize={[12, 12]}
                color="$tertiaryText"
              />
            </XStack>
          </Pressable>
          {files.slice(0, SHOWN_FILES).map((entry) => (
            <FileRow
              key={entry.entryId}
              entry={entry}
              onPress={handleOpenFile}
            />
          ))}
          {more > 0 ? (
            <Pressable
              onPress={handleOpenFolder}
              accessibilityRole="button"
              borderTopWidth={1}
              borderColor="$border"
              paddingVertical="$m"
            >
              <Text size="$label/m" color="$secondaryText">
                {`and ${more} more`}
              </Text>
            </Pressable>
          ) : null}
        </YStack>
      ) : null}
    </RowFrame>
  );
}

function FileRow({
  entry,
  onPress,
}: {
  entry: BucketEntry;
  onPress: (entry: BucketEntry) => void;
}) {
  const handlePress = useCallback(() => onPress(entry), [entry, onPress]);
  const kind = fileKind(entry);
  return (
    <Pressable
      onPress={handlePress}
      accessibilityRole="button"
      testID="WorkspaceActivityFile"
      borderTopWidth={1}
      borderColor="$border"
    >
      <XStack alignItems="center" gap="$m" paddingVertical="$m">
        <View
          width={32}
          height={32}
          borderRadius={6}
          borderWidth={1}
          borderColor="$border"
          backgroundColor="$background"
          alignItems="center"
          justifyContent="center"
        >
          <Text size="$label/s" fontSize={9} color="$secondaryText">
            {kind}
          </Text>
        </View>
        <YStack flex={1} gap="$xs">
          <Text size="$label/m" numberOfLines={1}>
            {entry.name}
          </Text>
          <Text size="$label/s" color="$tertiaryText">
            {entry.size == null
              ? kind
              : `${kind} · ${formatFileSize(entry.size)}`}
          </Text>
        </YStack>
      </XStack>
    </Pressable>
  );
}

/** A short label for a file's type: its extension, else its mime subtype. */
function fileKind(entry: BucketEntry) {
  const extension = /\.([a-z0-9]{1,5})$/i.exec(entry.name)?.[1];
  const subtype = entry.mime?.split('/')[1];
  return (extension ?? subtype ?? 'file').toUpperCase();
}
