import * as api from '@tloncorp/api';
import type * as db from '@tloncorp/shared/db';
import * as store from '@tloncorp/shared/store';
import { useCallback, useEffect, useState } from 'react';

import { useCurrentUserId } from '../../hooks/useCurrentUser';
import { createStewardMirror } from '../automations/stewardMirror';
import {
  BASIC_PROVIDER_ID,
  BASIC_PROVIDER_LABEL,
  getBasicModelLabelFor,
  getModelName,
  getReportedIncludedModelId,
} from '../settings/bot/constants';
import { getModelDisplayName } from '../settings/bot/helpers';

export const botModelsQueryKey = ['botModels'] as const;

const botModels = createStewardMirror<api.StewardModels>({
  name: 'bot models',
  queryKey: botModelsQueryKey,
  subscribe: (onUpdate, onRejected, onQuit) =>
    api.subscribeToStewardModels(
      (update, id) =>
        onUpdate(
          update.type === 'set'
            ? { type: 'set', ship: update.ship, entry: update.models }
            : update,
          id
        ),
      onRejected,
      onQuit
    ),
  read: () => api.getStewardModels(),
  isSupported: () => api.getDeskSupportsBotModelsState(),
});

/**
 * A pin the bot has accepted but its mirror may not show yet. `pin` is null
 * for a conversation returned to the default.
 */
interface PendingPin {
  bot: string;
  address: string;
  pin: api.StewardModelChoice | null;
}

/** How long an accepted pin is shown before only the mirror is trusted. */
const PENDING_PIN_MS = 10_000;

/**
 * Whether a pending pin still stands against the bot's entry: not once the
 * entry is gone, nor once it shows the same pin. An entry showing another
 * pin may be an earlier change arriving late, so it does not end it.
 */
function pendingPinStands(
  pending: PendingPin,
  entry: api.StewardModels | null
) {
  return (
    entry !== null &&
    !store.sameModelChoice(entry.pinned[pending.address] ?? null, pending.pin)
  );
}

export interface BotModel {
  bot: string;
  /** The owner's DM as the bot writes it. */
  address: string;
  /** The conversation's own model, null when it follows the default. */
  pinned: api.StewardModelChoice | null;
  /** The model the conversation uses. */
  current: api.StewardModelChoice;
  default: api.StewardModelChoice;
  /**
   * Asks the bot to pin the conversation to `choice`, or with null to return
   * it to the default. Null when that would change nothing.
   */
  change: (
    choice: api.StewardModelChoice | null
  ) => Promise<api.StewardModelEditResult | null>;
}

/**
 * The model of the owner's DM with a Harness bot they own, as the bot's
 * mirror on the user's ship has it, with any change the bot has just
 * accepted on top. Null elsewhere, until the mirror has been read, and when
 * the bot has published no entry. Nothing is sent until sync start has set
 * the capability flag to true.
 */
export function useBotModel(
  channel: db.Channel | null | undefined
): BotModel | null {
  const supported = store.useDeskSupportsBotModels() === true;
  const bot = store.useOwnedHarnessBotDm(channel);
  const currentUserId = useCurrentUserId();
  const enabled = supported && bot !== null;
  const entries = botModels.useEntries(enabled);
  const [pending, setPending] = useState<PendingPin | null>(null);

  const botKey = bot ? api.preSig(bot) : null;
  const address = `dm/${api.preSig(currentUserId)}`;
  const entry = botKey && entries ? (entries[botKey] ?? null) : null;
  const ownPending =
    pending && pending.bot === botKey && pending.address === address
      ? pending
      : null;
  const stands =
    ownPending !== null &&
    // Until the first read lands there is nothing to judge it against.
    (entries === undefined || pendingPinStands(ownPending, entry));

  // Once the mirror shows the pin, or the entry is gone, the pin is done
  // with: a later pin from the mirror is the bot's own word.
  if (ownPending && !stands) {
    setPending(null);
  }
  useEffect(() => {
    if (!ownPending) return undefined;
    const timer = setTimeout(() => setPending(null), PENDING_PIN_MS);
    return () => clearTimeout(timer);
  }, [ownPending]);

  const mirrorPin = entry?.pinned[address] ?? null;
  // The bot lists the owner's DM whenever it is pinned to a model the mirror
  // can carry, even in a partial entry, so an absent one follows the default.
  const pinned = stands && ownPending ? ownPending.pin : mirrorPin;

  const change = useCallback(
    async (choice: api.StewardModelChoice | null) => {
      if (!botKey) return null;
      const result = await store.setBotConversationModel({
        bot: botKey,
        address,
        choice,
        previousPin: pinned,
      });
      if (result?.type === 'ok') {
        setPending({ bot: botKey, address, pin: choice });
      }
      return result;
    },
    [address, botKey, pinned]
  );

  if (!enabled || !botKey || !entry) return null;
  return {
    bot: botKey,
    address,
    pinned,
    current: pinned ?? entry.default,
    default: entry.default,
    change,
  };
}

/** The title the sheet's row gives `choice`, if `models` lists it. */
export function listedModelTitle(
  choice: api.StewardModelChoice,
  models?: Record<string, api.TlawnProviderModel[]>
): string | undefined {
  const listed = models?.[choice.provider]?.find(
    (model) => model.id === choice.model
  );
  return listed ? getModelDisplayName(listed) : undefined;
}

/**
 * A model's name for people. Ids are kept as sent for comparing and sending;
 * this is only what is shown. A listed name comes first, then one remembered
 * from an earlier listing.
 */
export function modelLabel(
  choice: api.StewardModelChoice,
  catalog?: {
    models?: Record<string, api.TlawnProviderModel[]>;
    providerConfig?: api.TlawnProviderConfigInfo;
    rememberedName?: string;
  }
): string {
  if (choice.provider === BASIC_PROVIDER_ID) {
    // Never the bundled model: Hosting's report of the one it runs, then the
    // one the bot names, which can be only "default".
    const modelId =
      getReportedIncludedModelId(catalog?.providerConfig) ??
      (choice.model !== 'default' ? choice.model : '');
    return modelId ? getBasicModelLabelFor(modelId) : BASIC_PROVIDER_LABEL;
  }
  return (
    listedModelTitle(choice, catalog?.models) ??
    catalog?.rememberedName ??
    getModelName(choice.model)
  );
}
