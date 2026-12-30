// tamagui-ignore
import { useNavigation as useReactNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { getChannelType } from '@tloncorp/api/urbit';
import * as db from '@tloncorp/shared/db';
import { ContentReference } from '@tloncorp/shared/domain';
import { noteSnippetContent } from '@tloncorp/shared/logic';
import {
  useChannelPreview,
  useGroupPreview,
  useNoteReference,
  usePostReference,
} from '@tloncorp/shared/store';
import { IconType } from '@tloncorp/ui';
import { Text } from '@tloncorp/ui';
import React from 'react';
import {
  ComponentProps,
  useCallback,
  useContext,
  useMemo,
  useState,
} from 'react';
import { Platform, View as RNView } from 'react-native';
import { View, XStack, getTokenValue, styled, useTheme } from 'tamagui';

import type { RootStackParamList } from '../../../navigation/types';
import { useNavigation } from '../../contexts/navigation';
import {
  getChannelTypeIcon,
  useChannelTitle,
  useGroupTitle,
} from '../../utils';
import { ContactAvatar } from '../Avatar';
import { useContactName } from '../ContactNameV2';
import { BottomFade } from '../ExpandableContent';
import { GalleryContentRenderer } from '../GalleryPost/GalleryContentRenderer';
import { GroupAvatar } from '../GroupAvatar';
import { ListItem } from '../ListItem';
import {
  ContentReferenceContext,
  IsInsideReferenceContext,
} from '../PostContent/BlockRenderer';
import {
  PostContentRenderer,
  createContentRenderer,
} from '../PostContent/ContentRenderer';
import { useBoundHandler } from '../listItems/listItemUtils';
import {
  Reference,
  ReferenceContext,
  ReferenceProps,
  ReferenceSkeleton,
  useReferenceContext,
} from './Reference';
import { ContentReferenceLoaderComponent } from './types';

export { IsInsideReferenceContext };
export const useIsInsideReference = () => useContext(IsInsideReferenceContext);

// Any reference

export const ContentReferenceLoader: ContentReferenceLoaderComponent = ({
  reference,
  ...props
}) => {
  if (reference.referenceType === 'channel') {
    return (
      <PostReferenceLoader
        channelId={reference.channelId}
        postId={reference.postId}
        replyId={reference.replyId}
        {...props}
      />
    );
  } else if (reference.referenceType === 'channelLink') {
    return (
      <ChannelLinkReferenceLoader channelId={reference.channelId} {...props} />
    );
  } else if (reference.referenceType === 'group') {
    return <GroupReferenceLoader groupId={reference.groupId} {...props} />;
  } else if (reference.referenceType === 'note') {
    return (
      <NotesNoteReferenceLoader
        channelId={reference.channelId}
        noteId={reference.noteId}
        {...props}
      />
    );
  } else if (reference.referenceType === 'app') {
    return (
      <ReferenceSkeleton
        message="App references are not yet supported"
        messageType="error"
        {...props}
      />
    );
  }

  return (
    <ReferenceSkeleton
      message="Unsupported reference type"
      messageType="error"
      {...props}
    />
  );
};

// Post reference

export function PostReferenceLoader({
  channelId,
  postId,
  replyId,
  openOnPress = true,
  ...props
}: ReferenceProps & {
  channelId: string;
  postId: string;
  replyId?: string;
}) {
  const postQuery = usePostReference({
    channelId,
    postId,
    replyId,
  });
  const { data: channel } = useChannelPreview({ id: channelId });
  const { data: group } = useGroupPreview(channel?.groupId ?? '');
  const { onPressRef, onPressGroupRef } = useNavigation();
  const handlePress = useCallback(async () => {
    if (channel && postQuery.data && group && group.currentUserIsMember) {
      onPressRef?.(channel, postQuery.data);
    } else if (group) {
      onPressGroupRef?.(group);
    }
  }, [channel, onPressRef, postQuery.data, group, onPressGroupRef]);

  return (
    <>
      <PostReference
        channelId={channelId}
        channelTitle={channel?.title}
        post={postQuery.data}
        isLoading={postQuery.isLoading}
        isError={postQuery.isError}
        errorMessage={postQuery.error?.message}
        hasData={!!postQuery.data}
        onPress={openOnPress ? handlePress : undefined}
        {...props}
      />
    </>
  );
}

export const PostReference = ({
  post,
  channelId,
  channelTitle,
  ...props
}: ReferenceProps & {
  channelId: string;
  channelTitle?: string | null;
  post?: db.Post | null;
}) => {
  const channelType = getChannelType(channelId);
  return (
    <Reference {...props} hasData={!!post}>
      <ContentReferenceHeader
        type={channelType}
        label={post ? channelTitle?.trim() : undefined}
      />
      <IsInsideReferenceContext.Provider value={true}>
        {post?.type === 'block' ? (
          <BlockReferenceContent post={post} />
        ) : post?.type === 'note' ? (
          <NoteReferenceContent post={post} />
        ) : post ? (
          <ChatReferenceContent post={post} />
        ) : null}
      </IsInsideReferenceContext.Provider>
    </Reference>
  );
};

function BlockReferenceContent({ post }: { post: db.Post }) {
  const { contentSize } = useReferenceContext();
  return (
    <Reference.Body
      padding={0}
      aspectRatio={contentSize !== '$l' ? 1 : 'unset'}
    >
      <GalleryContentRenderer embedded post={post} size={contentSize} />
    </Reference.Body>
  );
}

function NoteReferenceContent({ post }: { post: db.Post }) {
  const { contentSize } = useReferenceContext();
  return (
    <Reference.Body>
      <NoteBookReferenceContent>
        {post.title && (
          <NoteReferenceTitleText>{post.title}</NoteReferenceTitleText>
        )}
        <PostReferenceAuthor contactId={post.authorId} />
        {contentSize !== '$s' && (
          <Text size="$body" numberOfLines={6}>
            {post.textContent}
          </Text>
        )}
      </NoteBookReferenceContent>
    </Reference.Body>
  );
}

const NoteBookReferenceContent = styled(View, {
  context: ReferenceContext,
  padding: '$l',
  gap: '$m',
  variants: {
    contentSize: {
      $s: {
        padding: 0,
        gap: 0,
      },
    },
  },
} as const);

const NoteReferenceTitleText = styled(Text, {
  name: 'NoteReferenceTitleText',
  context: ReferenceContext,
  size: '$label/3xl',
  color: '$primaryText',
  variants: {
    contentSize: {
      $s: {
        padding: '$l',
        paddingBottom: '$2xs',
        size: '$label/xl',
      },
    },
  },
});

function ChatReferenceContent({ post }: { post: db.Post }) {
  const { contentSize } = useReferenceContext();
  return (
    <Reference.Body>
      <PostReferenceAuthor
        padding="$l"
        paddingBottom="$2xs"
        contactId={post.authorId}
      />
      {contentSize === '$s' ? (
        <Text padding="$l" size="$label/s">
          {post.textContent}
        </Text>
      ) : (
        <PostContentRenderer post={post} />
      )}
    </Reference.Body>
  );
}

const PostReferenceAuthor = ({
  contactId,
  ...props
}: ComponentProps<typeof XStack> & { contactId: string }) => {
  const contactName = useContactName(contactId);
  return (
    <PostReferenceAuthorFrame {...props}>
      <ContactAvatar contactId={contactId} size="$xl" />
      <PostReferenceAuthorName>{contactName}</PostReferenceAuthorName>
    </PostReferenceAuthorFrame>
  );
};

const PostReferenceAuthorFrame = styled(XStack, {
  context: ReferenceContext,
  name: 'PostReferenceAuthorFrame',
  gap: '$m',
  alignItems: 'center',
  variants: {
    contentSize: {
      $s: {
        padding: '$l',
        paddingBottom: '$2xs',
      },
    },
  } as const,
});

const PostReferenceAuthorName = styled(Text, {
  context: ReferenceContext,
  name: 'PostReferenceAuthorName',
  color: '$tertiaryText',
  size: '$label/m',
  variants: {
    contentSize: {
      $s: {
        size: '$label/s',
      },
    },
  } as const,
});

// Group reference

export function GroupReferenceLoaderComponent({
  groupId,
  openOnPress = true,
  ...props
}: {
  groupId: string;
} & ReferenceProps) {
  const { onPressGroupRef } = useNavigation();
  const { data: group, isLoading, isError, error } = useGroupPreview(groupId);
  const onPress = useBoundHandler(group, onPressGroupRef);

  return (
    <GroupReference
      isLoading={isLoading}
      errorMessage={error?.message}
      isError={isError}
      {...props}
      data={group}
      hasData={!!group}
      onPress={openOnPress ? onPress : undefined}
    />
  );
}

const GroupReferenceLoader = React.memo(
  GroupReferenceLoaderComponent
) as typeof GroupReferenceLoaderComponent;

export function GroupReference({
  data,
  ...props
}: { data?: db.Group | null } & ReferenceProps) {
  const title = useGroupTitle(data);
  return (
    <Reference {...props}>
      <ContentReferenceHeader type="group" />
      {data && (
        <Reference.Body padding={0}>
          {props.contentSize === '$s' ? (
            data.iconImage ? (
              <GroupAvatar
                model={data}
                width={'100%'}
                height={'100%'}
                aspectRatio={'unset'}
                borderRadius={0}
              />
            ) : (
              <View
                width="100%"
                height="100%"
                alignItems="center"
                justifyContent="center"
              >
                <Text
                  size={'$label/xl'}
                  color="$secondaryText"
                  textAlign="center"
                  paddingHorizontal="$m"
                >
                  {title}
                </Text>
              </View>
            )
          ) : (
            <ListItem backgroundColor={'transparent'} gap="$m">
              <ListItem.GroupIcon model={data} />
              <ListItem.MainContent>
                <ListItem.Title>{title}</ListItem.Title>
                <ListItem.Subtitle>{data.description}</ListItem.Subtitle>
              </ListItem.MainContent>
            </ListItem>
          )}
        </Reference.Body>
      )}
    </Reference>
  );
}

// Channel link reference (a whole channel, no post)

function ChannelLinkReferenceLoaderComponent({
  channelId,
  openOnPress = true,
  ...props
}: ReferenceProps & { channelId: string }) {
  const { data: channel, isLoading } = useChannelPreview({ id: channelId });
  const { data: group } = useGroupPreview(channel?.groupId ?? '');
  const { onPressChannelRef, onPressGroupRef } = useNavigation();
  // Preview-fetched channels leave currentUserIsMember unset even when readable
  const canOpenChannel =
    !!channel &&
    !!group?.currentUserIsMember &&
    channel.currentUserIsMember !== false;
  const pressTarget = canOpenChannel ? onPressChannelRef : onPressGroupRef;
  const handlePress = useCallback(() => {
    if (canOpenChannel && channel) {
      onPressChannelRef?.(channel);
    } else if (group) {
      onPressGroupRef?.(group);
    }
  }, [canOpenChannel, channel, group, onPressChannelRef, onPressGroupRef]);

  return (
    <ChannelLinkReference
      {...props}
      channelId={channelId}
      channel={channel}
      parentGroup={group}
      isLoading={isLoading}
      onPress={openOnPress && group && pressTarget ? handlePress : undefined}
    />
  );
}

export const ChannelLinkReferenceLoader = React.memo(
  ChannelLinkReferenceLoaderComponent
) as typeof ChannelLinkReferenceLoaderComponent;

export function ChannelLinkReference({
  channelId,
  channel,
  parentGroup,
  isLoading,
  ...props
}: ReferenceProps & {
  channelId: string;
  channel?: db.Channel | null;
  // `group` collides with tamagui's group style prop
  parentGroup?: db.Group | null;
}) {
  const channelTitle = useChannelTitle(channel ?? null);
  const groupTitle = useGroupTitle(parentGroup);
  const icon = getChannelTypeIcon(getChannelType(channelId));
  const title = channelTitle || channelId.split('/')[2] || channelId;
  const { testID, ...skeletonProps } = props;

  return (
    // The missing-channel state is rendered below so it can show the slug.
    <Reference
      testID="ChannelLinkReference"
      {...props}
      isLoading={isLoading}
      hasData
    >
      <ContentReferenceHeader type="channel" icon={icon} />
      {channel ? (
        <Reference.Body padding={0}>
          {props.contentSize === '$s' ? (
            <View
              width="100%"
              height="100%"
              alignItems="center"
              justifyContent="center"
            >
              <Text
                size={'$label/xl'}
                color="$secondaryText"
                textAlign="center"
                paddingHorizontal="$m"
              >
                {title}
              </Text>
            </View>
          ) : (
            <ListItem backgroundColor={'transparent'} gap="$m">
              <ListItem.ChannelIcon model={channel} />
              <ListItem.MainContent>
                <ListItem.Title>{title}</ListItem.Title>
                {groupTitle ? (
                  <ListItem.Subtitle testID="ChannelLinkReferenceGroupTitle">
                    {groupTitle}
                  </ListItem.Subtitle>
                ) : null}
              </ListItem.MainContent>
            </ListItem>
          )}
        </Reference.Body>
      ) : !isLoading ? (
        <ReferenceSkeleton
          message={title}
          messageType="error"
          {...skeletonProps}
        />
      ) : null}
    </Reference>
  );
}

// Note reference (%notes shared notebooks)

export function NotesNoteReferenceLoader({
  channelId,
  noteId,
  openOnPress = true,
  ...props
}: ReferenceProps & {
  channelId: string;
  noteId: string;
}) {
  const noteQuery = useNoteReference({ channelId, noteId });
  // public-notebook previews hydrate for non-members, but NotesDetail only
  // reads locally synced channels — don't offer a tap into a blank screen
  const { data: channel } = useChannelPreview({ id: channelId });
  const navigation =
    useReactNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const preview = noteQuery.data;
  const handlePress = useCallback(() => {
    navigation.navigate('NotesDetail', {
      channelId,
      noteId: Number(noteId),
    });
  }, [navigation, channelId, noteId]);

  return (
    <Reference
      {...props}
      hasData={!!preview}
      isLoading={noteQuery.isLoading}
      isError={noteQuery.isError}
      errorMessage={noteQuery.error?.message}
      onPress={openOnPress && preview && channel ? handlePress : undefined}
    >
      <ContentReferenceHeader type="notes" />
      {preview && (
        <IsInsideReferenceContext.Provider value={true}>
          <NotesSaidReferenceContent
            title={preview.title}
            author={preview.author}
            snippet={preview.snippet}
          />
        </IsInsideReferenceContext.Provider>
      )}
    </Reference>
  );
}

function NotesSaidReferenceContent({
  title,
  author,
  snippet,
}: {
  title: string;
  author: string;
  snippet: string;
}) {
  const { contentSize } = useReferenceContext();
  return (
    <Reference.Body>
      <NoteBookReferenceContent>
        {title ? (
          <NoteReferenceTitleText>{title}</NoteReferenceTitleText>
        ) : null}
        <PostReferenceAuthor contactId={author} />
        {contentSize !== '$s' && (
          <NoteSnippet markdown={snippet} title={title} />
        )}
      </NoteBookReferenceContent>
    </Reference.Body>
  );
}

const NoteSnippetRenderer = createContentRenderer({});
const SNIPPET_MAX_HEIGHT = 200;
const SNIPPET_FADE_HEIGHT = 48;

// The snippet is the first 400 bytes of the note's markdown, so it can end
// mid-syntax; the parser treats that as text. The height cap stands in for
// the line clamp a plain-text snippet had.
function NoteSnippet({ markdown, title }: { markdown: string; title: string }) {
  const content = useMemo(
    () => noteSnippetContent(markdown, title),
    [markdown, title]
  );
  const [height, setHeight] = useState(0);
  const { secondaryBackground } = useTheme();
  return (
    <View
      // Each block brings its own $l of padding. Out to the card's edges, the
      // text lines up with the title. `$-l` stays 12 on web, where `$l` is 10.
      marginHorizontal={-getTokenValue('$l', 'space')}
      maxHeight={SNIPPET_MAX_HEIGHT}
      // As in ExpandableContent: on native, `hidden` would bound the content
      // being measured.
      overflow={Platform.OS === 'web' ? 'hidden' : 'scroll'}
    >
      <RNView onLayout={(event) => setHeight(event.nativeEvent.layout.height)}>
        <NoteSnippetRenderer content={content} />
      </RNView>
      {height > SNIPPET_MAX_HEIGHT ? (
        <BottomFade
          color={secondaryBackground.val}
          height={SNIPPET_FADE_HEIGHT}
        />
      ) : null}
    </View>
  );
}

const typeMeta: Record<string, { label: string; icon: IconType }> = {
  gallery: {
    label: 'Gallery Post',
    icon: 'ChannelGalleries',
  },
  notebook: {
    label: 'Notebook Post',
    icon: 'ChannelNotebooks',
  },
  chat: {
    label: 'Chat Post',
    icon: 'ChannelTalk',
  },
  group: {
    label: 'Workspace',
    icon: 'Discover',
  },
  channel: {
    label: 'Channel',
    icon: 'ChannelTalk',
  },
  notes: {
    label: 'Note',
    icon: 'ChannelNotebooks',
  },
};

function ContentReferenceHeader({
  type,
  label,
  icon,
}: {
  type: keyof typeof typeMeta;
  label?: string;
  icon?: IconType;
}) {
  const meta = type in typeMeta ? typeMeta[type] : typeMeta['chat'];
  return (
    <Reference.Header>
      <Reference.Title flexShrink={1}>
        <Reference.TitleIcon type={icon ?? meta.icon} />
        <Reference.TitleText numberOfLines={1} flexShrink={1}>
          {label || meta.label}
        </Reference.TitleText>
      </Reference.Title>
      <Reference.ActionIcon />
    </Reference.Header>
  );
}

/**
 * Provides a component to render a content reference to support recursive
 * reference rendering without having circular dependencies.
 */
export function ContentReferenceLoaderProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <ContentReferenceContext.Provider value={ContentReferenceLoader}>
      {children}
    </ContentReferenceContext.Provider>
  );
}
