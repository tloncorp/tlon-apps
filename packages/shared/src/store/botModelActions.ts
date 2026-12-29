import * as api from '@tloncorp/api';

import { trackEvent } from '../analytics';
import { createDevLogger } from '../debug';
import { AnalyticsEvent } from '../domain';

const logger = createDevLogger('botModelActions', false);

/** Whether two pins name the same model; null is the bot's default. */
export const sameModelChoice = (
  a: api.StewardModelChoice | null,
  b: api.StewardModelChoice | null
) => a?.provider === b?.provider && a?.model === b?.model;

/**
 * Pins one of a bot's conversations to a model, or with `choice` null
 * returns it to the bot's default, and resolves with the bot's answer. Null
 * when nothing would change: `previousPin` is the conversation's pin as the
 * caller shows it, null when it follows the default. Pinning the default's
 * own model is a change. The bot's mirror is the only copy of the state, so
 * nothing is written here.
 */
export async function setBotConversationModel({
  bot,
  address,
  choice,
  previousPin,
}: {
  bot: string;
  address: string;
  choice: api.StewardModelChoice | null;
  previousPin: api.StewardModelChoice | null;
}): Promise<api.StewardModelEditResult | null> {
  if (sameModelChoice(choice, previousPin)) {
    return null;
  }
  const properties = choice
    ? { action: 'set', provider: choice.provider }
    : { action: 'clear' };
  const startedAt = Date.now();
  trackEvent(AnalyticsEvent.TlonbotChatModelChangeRequested, properties);
  const failed = (errorType: string) =>
    trackEvent(AnalyticsEvent.TlonbotChatModelChangeFailed, {
      ...properties,
      durationMs: Date.now() - startedAt,
      errorType,
    });

  try {
    const result = await api.editStewardModel({ bot, address, choice });
    if (result.type === 'ok') {
      trackEvent(AnalyticsEvent.TlonbotChatModelChangeSucceeded, {
        ...properties,
        durationMs: Date.now() - startedAt,
      });
    } else {
      failed(result.errorType);
    }
    return result;
  } catch (error) {
    // editStewardModel throws nothing else.
    const failure = error as api.StewardModelEditError;
    if (failure.reason !== 'aborted') {
      failed(failure.reason);
      if (!failure.reported) {
        logger.trackError('Bot model change failed', {
          reason: failure.reason,
          error: failure.cause instanceof Error ? failure.cause : undefined,
        });
      }
    }
    throw error;
  }
}
