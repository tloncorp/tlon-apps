import { usePostReference } from '@tloncorp/shared/store';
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

import {
  LOADING_REFERENCE,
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

const ERROR_REFERENCE: NativeReferenceData = { status: 'error' };
const MISSING_REFERENCE: NativeReferenceData = { status: 'missing' };

type ResolverProps = {
  refKey: string;
  reference: ContentReference;
  onResult: (key: string, data: NativeReferenceData) => void;
};

const ReferenceResolver = memo(function ReferenceResolver(
  props: ResolverProps
) {
  switch (props.reference.referenceType) {
    case 'channel':
      return <PostResolver {...props} reference={props.reference} />;
    default:
      return null;
  }
});

function PostResolver({
  refKey,
  reference,
  onResult,
}: ResolverProps & {
  reference: Extract<ContentReference, { referenceType: 'channel' }>;
}) {
  const {
    data: post,
    isLoading,
    isError,
  } = usePostReference({
    channelId: reference.channelId,
    postId: reference.postId,
    replyId: reference.replyId,
  });
  const data = useMemo<NativeReferenceData>(
    () =>
      isLoading
        ? LOADING_REFERENCE
        : isError
          ? ERROR_REFERENCE
          : post
            ? { status: 'post', post }
            : MISSING_REFERENCE,
    [isLoading, isError, post]
  );
  useReport(refKey, data, onResult);
  return null;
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
