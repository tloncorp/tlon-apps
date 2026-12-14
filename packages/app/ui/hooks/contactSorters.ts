import { preSig } from '@tloncorp/api/lib/urbit';
import { createDevLogger, logSyncDuration } from '@tloncorp/shared';
import * as db from '@tloncorp/shared/db';
import { getFirstAlphabeticalChar } from '@tloncorp/ui';
import { valid } from '@urbit/aura';
import anyAscii from 'any-ascii';
import { useMemo } from 'react';

const logger = createDevLogger('urbitSorter', false);

export type AlphaContactsSegment = {
  label: string;
  data: db.Contact[];
};

export type AlphaSegmentedContacts = AlphaContactsSegment[];

export function useAlphabeticallySegmentedContacts(
  contacts: db.Contact[]
): AlphaSegmentedContacts {
  return useMemo(() => {
    return logSyncDuration('useAlphabeticallySegmentedContacts', logger, () => {
      const segmented: Record<string, db.Contact[]> = {};
      for (const contact of contacts) {
        const sortableName = contact.nickname
          ? anyAscii(contact.nickname.replace(/[~-]/g, ''))
          : contact.id.replace(/[~-]/g, '');
        const label = getFirstAlphabeticalChar(sortableName);
        if (!segmented[label]) segmented[label] = [];
        segmented[label].push(contact);
      }

      const { Other: other, ...letters } = segmented;
      const sections = Object.entries(letters)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([label, data]) => ({ label, data: sortContacts(data) }));

      if (other) {
        sections.push({ label: '_', data: other });
      }
      return sections;
    });
  }, [contacts]);
}

export function useContactSearch(contacts: db.Contact[], query: string) {
  return useMemo(() => {
    const trimmed = query.trim();
    if (!trimmed) return contacts;
    const filtered = filterContactsOnQuery(contacts, trimmed);
    const exactMatch = preSig(trimmed.toLocaleLowerCase());
    if (valid('p', exactMatch) && !filtered.some((c) => c.id === exactMatch)) {
      filtered.push(db.getFallbackContact(exactMatch));
    }
    return filtered;
  }, [contacts, query]);
}

export function sortContacts(contacts: readonly db.Contact[]) {
  return logSyncDuration('sortContacts', logger, () => {
    // Compute each key once and keep the cached contact array in its original order.
    // Human nicknames precede @p nicknames, then contacts without a nickname.
    return contacts
      .map((contact) => {
        const { nickname, id } = contact;
        const rank = !nickname
          ? 2
          : valid('p', anyAscii(nickname.trim()))
            ? 1
            : 0;
        return { contact, rank, name: (nickname ?? id).replace(/[~-]/g, '') };
      })
      .sort((a, b) => a.rank - b.rank || a.name.localeCompare(b.name))
      .map(({ contact }) => contact);
  });
}

function filterContactsOnQuery(contacts: db.Contact[], query: string) {
  const processedQuery = query.toLowerCase().replace(/[~-]/g, '');
  return logSyncDuration('filterContactsOnQuery', logger, () => {
    return contacts.filter((contact) => {
      const nickname = contact.nickname?.toLowerCase() ?? '';
      return (
        nickname.startsWith(processedQuery) ||
        contact.id.replace(/[~-]/g, '').startsWith(processedQuery)
      );
    });
  });
}
