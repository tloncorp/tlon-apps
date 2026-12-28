import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import * as db from '../db';
import { matchesPhrase, mentionedContacts } from './channelSearchText';
import { useKeyFromQueryDeps } from './useKeyFromQueryDeps';

export function useAttachAuthorToPosts(posts: db.Post[], phrase?: string) {
  const deps = useKeyFromQueryDeps(db.getContactsBatch);
  const contactIds = useMemo(() => {
    const ids = new Set<string>();
    for (const post of posts) {
      ids.add(post.authorId);
      if (phrase) mentionedContacts(post).forEach((id) => ids.add(id));
    }
    return [...ids].sort();
  }, [posts, phrase]);
  const contacts = useQuery({
    queryKey: ['channelSearchContacts', deps, contactIds],
    queryFn: () => db.getContactsBatch({ contactIds }),
    enabled: contactIds.length > 0,
  });

  // Cache contacts, never the previous query's rows. Even equally sized
  // result sets can be completely different when switching cached queries.
  const results = useMemo<db.Post[]>(() => {
    const byId = new Map(
      contacts.data?.map((contact) => [contact.id, contact])
    );
    const matches = phrase
      ? posts.filter((post) => matchesPhrase(post, phrase, byId))
      : posts;
    return matches.map((post) => ({
      ...post,
      author: byId.get(post.authorId) ?? null,
    }));
  }, [contacts.data, posts, phrase]);
  return {
    posts: results,
    loading: contacts.isLoading,
    errored: contacts.isError,
    retry: contacts.refetch,
  };
}
