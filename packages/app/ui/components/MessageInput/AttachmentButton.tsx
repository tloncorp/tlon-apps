import { AnalyticsEvent, trackEvent } from '@tloncorp/shared';
import { Button } from '@tloncorp/ui';
import { useEffect, useState } from 'react';
import { isWeb } from 'tamagui';

import { showAttachmentError } from '../../utils/showAttachmentError';
import { pickFile } from '../../../utils/filepicker';
import { useAttachmentContext } from '../../contexts/attachment';
import AttachmentSheet from '../AttachmentSheet';

export default function AttachmentButton({
  setShouldBlur,
}: {
  setShouldBlur: (shouldBlur: boolean) => void;
}) {
  const [showInputSelector, setShowInputSelector] = useState(false);
  const { attachAssets } = useAttachmentContext();

  useEffect(() => {
    if (showInputSelector) {
      setShouldBlur(true);
    }
  }, [showInputSelector, setShouldBlur]);

  const handlePress = async () => {
    // On web, skip the sheet and go straight to the system file picker.
    if (isWeb) {
      const { uploadIntents, errorMessage } = await pickFile(['*/*'], true);
      if (errorMessage) {
        showAttachmentError(errorMessage);
      }
      if (attachAssets(uploadIntents) > 0) {
        trackEvent(AnalyticsEvent.AttachmentAdded);
      }
      return;
    }
    setShowInputSelector(true);
  };

  return (
    <>
      <Button
        render="button"
        accessibilityRole="button"
        aria-label="Add attachment"
        preset="secondary"
        icon="Add"
        onPress={handlePress}
      />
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
