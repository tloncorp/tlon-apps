import * as api from '@tloncorp/api';

import * as db from '../../db';
import { QueryCtx, batchEffects, withTransactionCtx } from '../../db/query';
import * as LocalCache from '../cachedData';
import { getClientGeneration } from '../session';
import { SyncCtx, syncQueue } from '../syncQueue';
import { logger } from './logger';

export const syncContacts = async (
  ctx?: SyncCtx,
  queryCtx?: QueryCtx,
  yieldWriter?: boolean,
  getForegroundContactId?: () => string | undefined
) => {
  const generation = getClientGeneration();
  const openingContactId = getForegroundContactId?.();
  const contacts = await syncQueue.add('contacts', ctx, () =>
    api.getContacts()
  );
  logger.log('got contacts from api', contacts.length, 'contacts');

  let remainingContacts = contacts;
  // The tab may mount during the fetch, or release its page request once
  // the message transaction commits. Its profile is still on screen.
  const foregroundContactId = getForegroundContactId?.() ?? openingContactId;
  const foreground =
    foregroundContactId &&
    contacts.find((contact) => contact.id === foregroundContactId);
  if (foreground && yieldWriter && !queryCtx?.rootTransaction) {
    // The bot tab reads its name and avatar from the contact index. Publish
    // this one profile as soon as the existing directory fetch returns.
    try {
      const inserted = await batchEffects('initial foreground contact', (ctx) =>
        withTransactionCtx(ctx, async (tx) => {
          if (
            generation !== getClientGeneration() ||
            (await db.getContact({ id: foreground.id }, tx))
          )
            return false;
          await db.insertContacts([foreground], tx);
          return true;
        })
      );
      if (inserted)
        remainingContacts = contacts.filter(
          (contact) => contact.id !== foreground.id
        );
    } catch (error) {
      logger.trackError('Failed to publish initial DM contact', error);
    }
  }

  const writer = async () => {
    try {
      await db.insertContacts(remainingContacts, queryCtx);
      LocalCache.cacheContacts(contacts);
    } catch (e) {
      logger.error('error inserting contacts', e);
    }
  };

  if (yieldWriter) {
    return writer;
  } else {
    await writer();
    return () => Promise.resolve();
  }
};
