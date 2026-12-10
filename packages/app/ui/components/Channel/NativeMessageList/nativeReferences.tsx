import * as db from '@tloncorp/shared/db';
import { noteSnippetContent } from '@tloncorp/shared/logic';
import {
  useChannelPreview,
  useGroupPreview,
  useNoteReference,
  usePostReference,
} from '@tloncorp/shared/store';
import type { ContentReference } from '@tloncorp/shared/domain';
import {
  type ReactElement,
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useTheme } from 'tamagui';

import { useCalm } from '../../../contexts/appDataContext';
import {
  getContrastingColor,
  getGroupTitle,
  useChannelTitle,
  useGroupTitle,
} from '../../../utils';

import {
  LOADING_REFERENCE,
  type NativeGroupIcon,
  type NativeReferenceData,
  type NativeReferenceLookup,
} from './messageRows';

/**
 * Loads the references native rows draw, with the hooks ContentReference
 * loads them with. Pass `lookupReference` to buildNativeMessageRows and render
 * `resolvers` anywhere beside the list; each draws nothing.
 *
 * The builder asks for references as it meets them, so a reference first
 * draws as loading, and its row is rebuilt once it resolves.
 */
export function useNativeReferences(): {
  lookupReference: NativeReferenceLookup;
  resolvers: ReactElement[];
} {
  const [wanted, setWanted] = useState(
    () => new Map<string, ContentReference>()
  );
  const [results, setResults] = useState(
    () => new Map<string, NativeReferenceData>()
  );
  // Asked for during a build and mounted once it is over, since a build runs
  // while the list renders.
  const requested = useRef(new Map<string, ContentReference>());
  const mountRequested = useCallback(() => {
    const added = requested.current;
    requested.current = new Map();
    setWanted((previous) => new Map([...previous, ...added]));
  }, []);

  const lookupReference = useCallback<NativeReferenceLookup>(
    (reference) => {
      const key = referenceKey(reference);
      const result = results.get(key);
      if (!result && !wanted.has(key) && !requested.current.has(key)) {
        if (requested.current.size === 0) {
          queueMicrotask(mountRequested);
        }
        requested.current.set(key, reference);
      }
      return result ?? LOADING_REFERENCE;
    },
    [results, wanted, mountRequested]
  );

  const report = useCallback((key: string, data: NativeReferenceData) => {
    setResults((previous) =>
      previous.get(key) === data ? previous : new Map(previous).set(key, data)
    );
  }, []);

  const resolvers = useMemo(
    () =>
      [...wanted].map(([key, reference]) => (
        <ReferenceResolver
          key={key}
          refKey={key}
          reference={reference}
          onResult={report}
        />
      )),
    [wanted, report]
  );

  return { lookupReference, resolvers };
}

function referenceKey(reference: ContentReference) {
  switch (reference.referenceType) {
    case 'channel':
      return `post:${reference.channelId}:${reference.postId}:${reference.replyId ?? ''}`;
    case 'channelLink':
      return `channel:${reference.channelId}`;
    case 'group':
      return `group:${reference.groupId}`;
    case 'note':
      return `note:${reference.channelId}:${reference.noteId}`;
    case 'app':
      return `app:${reference.userId}:${reference.appId}`;
  }
}

type ResolverProps = {
  refKey: string;
  reference: ContentReference;
  onResult: (key: string, data: NativeReferenceData) => void;
};

type Of<T extends ContentReference['referenceType']> = Extract<
  ContentReference,
  { referenceType: T }
>;

const ReferenceResolver = memo(function ReferenceResolver({
  reference,
  ...props
}: ResolverProps) {
  switch (reference.referenceType) {
    case 'channel':
      return <PostResolver {...props} reference={reference} />;
    case 'group':
      return <GroupResolver {...props} reference={reference} />;
    case 'channelLink':
      return <ChannelResolver {...props} reference={reference} />;
    case 'note':
      return <NoteResolver {...props} reference={reference} />;
    default:
      return null;
  }
});

// PostReferenceLoader's query.
function PostResolver({
  refKey,
  reference,
  onResult,
}: ResolverProps & { reference: Of<'channel'> }) {
  const { data, isLoading, isError } = usePostReference({
    channelId: reference.channelId,
    postId: reference.postId,
    replyId: reference.replyId,
  });
  const post = data ?? null;
  const result = useMemo<NativeReferenceData>(
    () => ({ status: 'post', post, isLoading, isError }),
    [post, isLoading, isError]
  );
  useReport(refKey, result, onResult);
  return null;
}

// GroupReferenceLoader and GroupReference.
function GroupResolver({
  refKey,
  reference,
  onResult,
}: ResolverProps & { reference: Of<'group'> }) {
  const { data, isLoading, isError } = useGroupPreview(reference.groupId);
  const group = data ?? null;
  const title = useGroupTitle(group);
  const icon = useGroupIcon(group);
  const result = useMemo<NativeReferenceData>(
    () => ({
      status: 'group',
      item:
        group && icon
          ? { icon, title: title ?? '', subtitle: group.description ?? '' }
          : null,
      isLoading,
      isError,
    }),
    [group, icon, title, isLoading, isError]
  );
  useReport(refKey, result, onResult);
  return null;
}

// ChannelLinkReferenceLoader and ChannelLinkReference.
function ChannelResolver({
  refKey,
  reference,
  onResult,
}: ResolverProps & { reference: Of<'channelLink'> }) {
  const { channelId } = reference;
  const { data, isLoading } = useChannelPreview({ id: channelId });
  const channel = data ?? null;
  const { data: group } = useGroupPreview(channel?.groupId ?? '');
  const channelTitle = useChannelTitle(channel);
  const groupTitle = useGroupTitle(group);
  const title = channelTitle || channelId.split('/')[2] || channelId;
  const icon = useChannelIcon(channel, title);
  const result = useMemo<NativeReferenceData>(
    () => ({
      status: 'channel',
      item:
        channel && icon ? { icon, title, subtitle: groupTitle || null } : null,
      title,
      isLoading,
    }),
    [channel, icon, title, groupTitle, isLoading]
  );
  useReport(refKey, result, onResult);
  return null;
}

// NotesNoteReferenceLoader and NotesSaidReferenceContent.
function NoteResolver({
  refKey,
  reference,
  onResult,
}: ResolverProps & { reference: Of<'note'> }) {
  const { data, isLoading, isError } = useNoteReference({
    channelId: reference.channelId,
    noteId: reference.noteId,
  });
  const result = useMemo<NativeReferenceData>(
    () => ({
      status: 'note',
      note: data
        ? {
            title: data.title,
            author: data.author,
            snippet: noteSnippetContent(data.snippet, data.title),
          }
        : null,
      isLoading,
      isError,
    }),
    [data, isLoading, isError]
  );
  useReport(refKey, result, onResult);
  return null;
}

// GroupAvatar at its default size, in a ListItem: the icon image, or the
// members' faces, or the title's first letter.
function useGroupIcon(group: db.Group | null): NativeGroupIcon | null {
  const { disableNicknames } = useCalm();
  const theme = useTheme();
  const secondaryBackground = theme.secondaryBackground.val;
  return useMemo(() => {
    if (!group) {
      return null;
    }
    const contactIds = group.members?.map((m) => m.contactId) ?? [];
    return {
      image: usableImage(group.iconImage),
      fallback:
        contactIds.length > 0
          ? { kind: 'faces', contactIds: contactIds.slice(0, 4) }
          : textIcon(
              getGroupTitle(group, disableNicknames),
              group.iconImageColor ?? secondaryBackground
            ),
    };
  }, [group, disableNicknames, secondaryBackground]);
}

// ChannelAvatar: the channel's or its group's image, or its first letter.
function useChannelIcon(
  channel: db.Channel | null,
  title: string
): NativeGroupIcon | null {
  const theme = useTheme();
  const secondaryBackground = theme.secondaryBackground.val;
  return useMemo(
    () =>
      channel
        ? {
            image: usableImage(channel.iconImage ?? channel.group?.iconImage),
            fallback: textIcon(
              title,
              channel.iconImageColor ??
                channel.group?.iconImageColor ??
                secondaryBackground
            ),
          }
        : null,
    [channel, title, secondaryBackground]
  );
}

// ImageAvatar leaves out SVGs.
function usableImage(url: string | null | undefined) {
  return url && !url.endsWith('.svg') ? url : null;
}

// TextAvatar.
function textIcon(text: string | null, background: string) {
  return {
    kind: 'text' as const,
    text: text?.[0]?.toUpperCase() ?? '',
    background,
    color: getContrastingColor(background),
  };
}

function useReport(
  key: string,
  data: NativeReferenceData,
  onResult: ResolverProps['onResult']
) {
  useEffect(() => {
    onResult(key, data);
  }, [key, data, onResult]);
}
