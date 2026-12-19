import { forwardBucketFile } from '@tloncorp/shared';
import type * as db from '@tloncorp/shared/db';
import { useCallback } from 'react';

import { ForwardToChannelSheet } from '../../ui/components/ForwardToChannelSheet';
import {
  useForwardToChannelSheet,
  useLastForwarded,
} from '../../ui/components/useForwardToChannelSheet';

export function ShareBucketFileSheet({
  sourceChannelId,
  entry,
  onClose,
}: {
  sourceChannelId: string;
  entry: { id: number; name: string } | null;
  onClose: () => void;
}) {
  const shown = useLastForwarded(entry);
  const share = useCallback(
    async (destination: db.Channel) => {
      if (!entry) throw new Error('The file is no longer available');
      await forwardBucketFile({
        sourceChannelId,
        entryId: entry.id,
        channelId: destination.id,
      });
    },
    [sourceChannelId, entry]
  );
  const {
    handleChannelSelected,
    renderFooter,
    onNativeDismissed,
    keepMounted,
    presentationKey,
  } = useForwardToChannelSheet({
    isOpen: !!entry,
    onClose,
    onForwardToChannel: share,
    successMessage: (title) => `Shared file in ${title}`,
    failureMessage: 'Couldn’t share the file',
    submitLabel: (title) => `Share in ${title}`,
    submittingLabel: 'Sharing…',
  });

  return (
    <ForwardToChannelSheet
      key={presentationKey}
      open={!!entry}
      onOpenChange={(isOpen) => {
        if (!isOpen) onClose();
      }}
      onNativeDismissed={onNativeDismissed}
      keepMounted={keepMounted}
      title="Share in chat"
      subtitle={
        shown
          ? `${shown.name} · Only people with access can open it`
          : undefined
      }
      onChannelSelected={handleChannelSelected}
      footerComponent={renderFooter}
    />
  );
}
