import { useQueryClient } from '@tanstack/react-query';
import type * as api from '@tloncorp/api';
import type * as db from '@tloncorp/shared/db';
import { type ReactNode, useCallback, useMemo, useRef, useState } from 'react';

import type { ComposerModelTriggerConfig } from '../../ui/components/MessageInput/ComposerModelTrigger';
import {
  providerConfigQuery,
  useBotSettingsIds,
} from '../settings/bot/useBotSettingsData';
import { BotModelSheet } from './BotModelSheet';
import { useRememberedModelName } from './rememberedModelNames';
import { modelLabel, useBotModel } from './useBotModel';
import { useModelChange } from './useModelChange';

/**
 * The composer's model trigger for the owner's DM with their Harness bot,
 * and the sheet it opens. No trigger until the bot has published its
 * models. The sheet's open state belongs to one conversation, so it closes
 * when the composer moves to another.
 */
export function useBotModelTrigger(channel: db.Channel): {
  trigger: ComposerModelTriggerConfig | undefined;
  sheet: ReactNode;
} {
  const model = useBotModel(channel);
  const [openFor, setOpenFor] = useState<string | null>(null);
  // Read when a change's outcome arrives, which can be before a dismissal
  // or a move to another conversation has been drawn.
  const openNow = useRef<string | null>(null);
  const channelNow = useRef(channel.id);
  channelNow.current = channel.id;
  const setSheetOpen = useCallback((next: string | null) => {
    openNow.current = next;
    setOpenFor(next);
  }, []);
  // Hosting's provider config if a screen has already read it, so Basic is
  // named by the model Hosting runs for this ship. Read from the cache only
  // for a chat that shows the trigger, never fetched or observed: an
  // observer in every chat would keep Settings' copy from being collected.
  const queryClient = useQueryClient();
  const { hostingUserId, ship } = useBotSettingsIds();
  const providerConfig =
    model && hostingUserId && ship
      ? queryClient.getQueryData<api.TlawnProviderConfigInfo>(
          providerConfigQuery(hostingUserId, ship).queryKey
        )
      : undefined;
  const isSheetOpen = useCallback(
    () => openNow.current === channelNow.current,
    []
  );
  const hideSheet = useCallback(() => setSheetOpen(null), [setSheetOpen]);
  const change = useModelChange(model?.change, isSheetOpen, hideSheet);
  const { clearStatus } = change;
  const openSheet = useCallback(() => {
    clearStatus();
    setSheetOpen(channelNow.current);
  }, [clearStatus, setSheetOpen]);
  const closeSheet = useCallback(() => {
    setSheetOpen(null);
    clearStatus();
  }, [clearStatus, setSheetOpen]);

  // The name the sheet's row gave the model, remembered on the device. The
  // sheet records it once its list names it, and a pick records it too.
  const rememberedName = useRememberedModelName(model?.current);
  const label = model
    ? modelLabel(model.current, { providerConfig, rememberedName })
    : undefined;
  // It crosses the composer's memo boundary on every render.
  const trigger = useMemo(
    () => (label === undefined ? undefined : { label, onPress: openSheet }),
    [label, openSheet]
  );

  return {
    trigger,
    sheet:
      model && openFor === channel.id ? (
        <BotModelSheet
          model={model}
          change={change}
          providerConfig={providerConfig}
          onClose={closeSheet}
        />
      ) : null,
  };
}
