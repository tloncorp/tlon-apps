import * as api from '@tloncorp/api';

import * as db from '../../db';
import { QueryCtx, batchEffects, withTransactionCtx } from '../../db/query';
import * as LocalCache from '../cachedData';
import { getClientGeneration } from '../session';
import { SyncCtx, runWithSyncRetry, syncQueue } from '../syncQueue';
import { logger } from './logger';

export const syncContacts = async (
  ctx?: SyncCtx,
  queryCtx?: QueryCtx,
  yieldWriter?: boolean,
  getForegroundContactId?: () => string | undefined,
  freshLogin = false
) => {
  const generation = getClientGeneration();
  const openingContactId = getForegroundContactId?.();
  // Changes, init and the open DM can occupy all three workers. On a fresh
  // login fetch this same directory alongside them so the header can use it.
  // Other starts keep their normal queue priority and retry policy.
  const contacts =
    freshLogin && openingContactId
      ? await runWithSyncRetry(() => {
          if (generation !== getClientGeneration()) return Promise.resolve([]);
          return api.getContacts();
        }, ctx?.retry)
      : await syncQueue.add('contacts', ctx, () => api.getContacts());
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
    if (generation !== getClientGeneration()) return;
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
