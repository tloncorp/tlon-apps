import { AnalyticsEvent, trackEvent } from '@tloncorp/shared';
import { Button } from '@tloncorp/ui';
import { useEffect, useState } from 'react';
import { isWeb } from 'tamagui';

import { showAttachmentError } from '../../utils/showAttachmentError';
import { pickFile } from '../../../utils/filepicker';
import { useAttachmentContext } from '../../contexts/attachment';
import AttachmentSheet from '../AttachmentSheet';
import { ComposerAction } from './ComposerAction';

export default function AttachmentButton({
  setShouldBlur,
}: {
  setShouldBlur: (shouldBlur: boolean) => void;
}) {
  const [showInputSelector, setShowInputSelector] = useState(false);
  const { attachAssets, runAttachmentTask } = useAttachmentContext();

  useEffect(() => {
    if (showInputSelector) {
      setShouldBlur(true);
    }
  }, [showInputSelector, setShouldBlur]);

  const handlePress = () => {
    // On web, skip the sheet and go straight to the system file picker.
    if (isWeb) {
      return runAttachmentTask(async () => {
        const { uploadIntents, errorMessage } = await pickFile(['*/*'], true);
        if (errorMessage) {
          showAttachmentError(errorMessage);
        }
        if (attachAssets(uploadIntents) > 0) {
          trackEvent(AnalyticsEvent.AttachmentAdded);
        }
      });
    }
    setShowInputSelector(true);
  };

  return (
    <>
      <ComposerAction label="Add attachment" onPress={handlePress}>
        <Button preset="secondary" icon="Add" />
      </ComposerAction>
      <AttachmentSheet
        isOpen={showInputSelector}
        onOpenChange={setShowInputSelector}
        mediaType="all"
        allowMultipleSelection
        trackAttachmentAdded
      />
    </>
  );
}
