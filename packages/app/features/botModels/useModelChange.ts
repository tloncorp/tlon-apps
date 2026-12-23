import { useQueryClient } from '@tanstack/react-query';
import * as api from '@tloncorp/api';
import { useToast } from '@tloncorp/ui';
import { useCallback, useEffect, useRef, useState } from 'react';

import { failureLine } from './botModelSheetSections';
import {
  type RememberedName,
  rememberModelNames,
} from './rememberedModelNames';
import type { BotModel } from './useBotModel';

/**
 * A change to the conversation's model, kept beside the composer's trigger
 * so it outlives the sheet: the sheet can be dismissed while the change is
 * out, and reopened to find it still out. One at a time. Its outcome is a line in the sheet
 * when the sheet is open, and a toast when it is not. `isSheetOpen` is asked
 * when the outcome arrives, so it must already know of a dismissal that has
 * not been drawn yet. An outcome that arrives after the chat has closed is
 * still a toast, from the app's provider, unless the account has changed.
 */
export function useModelChange(
  change: BotModel['change'] | undefined,
  isSheetOpen: () => boolean,
  closeSheet: () => void
) {
  const showToast = useToast();
  const queryClient = useQueryClient();
  const [changing, setChanging] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const busy = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const onSelect = useCallback(
    async (
      choice: api.StewardModelChoice | null,
      rowKey: string,
      /** The picked row's name, taken when it was pressed. */
      name?: RememberedName
    ) => {
      if (!change || busy.current) return;
      busy.current = true;
      const session = api.getClientGeneration();
      setChanging(rowKey);
      setStatus(null);
      let line: string | null = null;
      let warning = '';
      try {
        const result = await change(choice);
        if (result?.type === 'error') {
          line = failureLine(result);
        } else {
          warning = result?.message ?? '';
          if (result?.type === 'ok') rememberModelNames(queryClient, [name]);
        }
      } catch (error) {
        // The store action has reported it.
        line = failureLine(error as api.StewardModelEditError);
      }
      busy.current = false;
      // A chat that closed with its sheet open leaves the sheet's refs open.
      const open = mounted.current && isSheetOpen();
      if (mounted.current) {
        setChanging(null);
        if (line === null) closeSheet();
      }
      // After a logout or another account's login, it is not theirs to see.
      if (api.getClientGeneration() !== session) return;
      if (line === null) {
        if (warning) showToast({ message: warning });
      } else if (open) {
        setStatus(line);
      } else {
        showToast({ message: line });
      }
    },
    [change, closeSheet, isSheetOpen, queryClient, showToast]
  );

  /** Forgets the last failure, for a sheet that is closing. */
  const clearStatus = useCallback(() => setStatus(null), []);

  return { changing, status, onSelect, clearStatus };
}

export type ModelChange = ReturnType<typeof useModelChange>;
