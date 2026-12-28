import {
  AnalyticsEvent,
  Attachment,
  VoiceMemoAttachment,
  createDevLogger,
  trackEvent,
} from '@tloncorp/shared';
import { Button } from '@tloncorp/ui';
import * as ImagePicker from 'expo-image-picker';
import { ComponentRef, useCallback, useMemo, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { isWeb } from 'tamagui';

import { showAttachmentError } from '../utils/showAttachmentError';
import {
  imagePickerUploadOptions,
  normalizeUploadIntents,
  pickedAssetToUploadIntent,
  pickFile,
} from '../../utils/filepicker';
import {
  getAudioFileDurationSeconds,
  getFileSize,
  getMimeType,
} from '../../utils/files';
import { useAttachmentContext } from '../contexts/attachment';
import { useSheetBottomInset } from '../hooks/useSheetBottomInset';
import { useSheetDismissalAction } from '../hooks/useSheetDismissalAction';
import { ActionGroup, ActionSheet, createActionGroups } from './ActionSheet';
import { AudioRecorder, AudioRecorderSheet } from './AudioRecorder';
import { ListItem } from './ListItem';
import {
  StorageQuotaIndicator,
  useStorageInfoQuery,
} from './StorageQuotaIndicator';
import { useDraftInputContext } from './draftInputs/shared';

const logger = createDevLogger('AttachmentSheet', true);

export default function AttachmentSheet({
  isOpen: showAttachmentSheet,
  onOpenChange: onOpenChange,
  showClearOption,
  onClearAttachments,
  onAttach,
  mediaType,
  allowVideoInMediaPicker,
  allowMultipleSelection = false,
  attachToContext = true,
  trackAttachmentAdded = false,
}: {
  isOpen: boolean;
  showClearOption?: boolean;
  onClearAttachments?: () => void;
  onOpenChange: (open: boolean) => void;
  onAttach?: (assets: Attachment.UploadIntent[]) => void;
  mediaType: 'image' | 'all';
  allowVideoInMediaPicker?: boolean;
  allowMultipleSelection?: boolean;
  attachToContext?: boolean;
  trackAttachmentAdded?: boolean;
}) {
  const [mediaLibraryPermissionStatus, requestMediaLibraryPermission] =
    ImagePicker.useMediaLibraryPermissions();
  const [cameraPermissionStatus, requestCameraPermission] =
    ImagePicker.useCameraPermissions();
  const { dismissThenRun, onDismissed, presentationKey } =
    useSheetDismissalAction({
      open: showAttachmentSheet,
      onOpenChange,
    });

  const { attachAssets, addAttachment, runAttachmentTask, uploadAssets } =
    useAttachmentContext();

  const useVideoInMediaPicker = allowVideoInMediaPicker ?? mediaType === 'all';
  const pickerMediaTypes: ImagePicker.MediaType[] = useMemo(
    () => (useVideoInMediaPicker ? ['images', 'videos'] : ['images']),
    [useVideoInMediaPicker]
  );

  const attachUploadIntents = useCallback(
    (uploadIntents: Attachment.UploadIntent[]) => {
      const didAttach =
        (attachToContext && attachAssets(uploadIntents) > 0) || !!onAttach;
      onAttach?.(uploadIntents);
      if (didAttach && trackAttachmentAdded) {
        trackEvent(AnalyticsEvent.AttachmentAdded);
      }
    },
    [attachAssets, attachToContext, onAttach, trackAttachmentAdded]
  );

  const attachNormalizedUploadIntents = useCallback(
    async (uploadIntents: Attachment.UploadIntent[]) => {
      const { uploadIntents: normalizedUploadIntents, errorMessage } =
        await normalizeUploadIntents(uploadIntents);

      if (errorMessage) {
        showAttachmentError(errorMessage);
      }

      if (normalizedUploadIntents.length > 0) {
        attachUploadIntents(normalizedUploadIntents);
      }
    },
    [attachUploadIntents]
  );

  const dismissThenPick = useCallback(
    (pick: () => Promise<void>) => {
      dismissThenRun(() => {
        void (attachToContext ? runAttachmentTask(pick) : pick());
      });
    },
    [attachToContext, dismissThenRun, runAttachmentTask]
  );

  const takePicture = useCallback(
    (cameraMediaTypes: ImagePicker.MediaType[] = pickerMediaTypes) => {
      dismissThenPick(async () => {
        try {
          if (cameraPermissionStatus?.granted === false) {
            const permissionResult = await requestCameraPermission();
            if (!permissionResult.granted) {
              return;
            }
          }

          const result = await ImagePicker.launchCameraAsync({
            mediaTypes: cameraMediaTypes,
            allowsEditing: false,
            ...imagePickerUploadOptions,
          });

          if (!result.canceled) {
            await attachNormalizedUploadIntents([
              pickedAssetToUploadIntent(result.assets[0]),
            ]);
          }
        } catch (e) {
          logger.trackError('Error taking picture', e);
        }
      });
    },
    [
      dismissThenPick,
      cameraPermissionStatus,
      pickerMediaTypes,
      requestCameraPermission,
      attachNormalizedUploadIntents,
    ]
  );

  const takePhoto = useCallback(() => takePicture(['images']), [takePicture]);
  const takeVideo = useCallback(() => takePicture(['videos']), [takePicture]);

  const draftInputContext = useDraftInputContext();
  const audioRecorder = useAudioRecorderController({
    async onSubmit({ audioFilePath, waveformPreview }) {
      const audioFileUri = filePathToFileUri(audioFilePath);
      const duration = await (async () => {
        try {
          return await getAudioFileDurationSeconds(audioFileUri);
        } catch {
          return undefined;
        }
      })();
      const attachment: VoiceMemoAttachment = {
        type: 'voicememo',
        localUri: audioFileUri,
        size: getFileSize(audioFileUri) ?? -1,
        waveformPreview,
        duration: duration ?? undefined,
        mimeType: getMimeType(audioFileUri) ?? undefined,
      };
      audioRecorder.dismiss();

      // If possible, try sending post immediately.
      if (draftInputContext != null) {
        trackEvent(AnalyticsEvent.AttachmentAdded);
        const ui = Attachment.toUploadIntent(attachment);
        if (ui.needsUpload) {
          uploadAssets([ui], {
            // without this flag, attachment context tries to add the uploaded
            // attachment to the context's attachment list, which ends up
            // showing in the draft box. we want to skip the preview entirely.
            skipAddToAttachmentList: true,
          });
        }
        await draftInputContext.sendPostFromDraft({
          channelId: draftInputContext.channel.id,
          channelType: draftInputContext.channel.type,
          content: [],
          attachments: [attachment],
          ...(draftInputContext.editingPost == null
            ? {
                isEdit: false,
              }
            : {
                isEdit: true,
                editTargetPostId: draftInputContext.editingPost.id,
              }),
          replyToPostId: null,
        });
      } else if (addAttachment(attachment)) {
        // otherwise, add attachment to draft
        trackEvent(AnalyticsEvent.AttachmentAdded);
      }
    },
  });
  const startRecordingVoiceMemo = useCallback(() => {
    dismissThenRun(audioRecorder.present);
  }, [dismissThenRun, audioRecorder]);

  const pickImage = useCallback(() => {
    dismissThenPick(async () => {
      try {
        if (mediaLibraryPermissionStatus?.granted === false) {
          const permissionResult = await requestMediaLibraryPermission();
          if (!permissionResult.granted) {
            return;
          }
        }

        const result = await ImagePicker.launchImageLibraryAsync({
          mediaTypes: pickerMediaTypes,
          allowsEditing: false,
          allowsMultipleSelection: allowMultipleSelection,
          selectionLimit: allowMultipleSelection ? 0 : 1,
          orderedSelection: allowMultipleSelection,
          ...imagePickerUploadOptions,
        });

        if (!result.canceled) {
          await attachNormalizedUploadIntents(
            result.assets.map(pickedAssetToUploadIntent)
          );
        }
      } catch (e) {
        logger.trackError('Error picking image', e);
      }
    });
  }, [
    attachNormalizedUploadIntents,
    dismissThenPick,
    mediaLibraryPermissionStatus,
    allowMultipleSelection,
    pickerMediaTypes,
    requestMediaLibraryPermission,
  ]);

  const startFilePicker = useCallback(() => {
    dismissThenPick(async () => {
      const { uploadIntents, errorMessage } = await pickFile(
        ['*/*'],
        allowMultipleSelection
      );
      if (errorMessage) {
        showAttachmentError(errorMessage);
      }
      await attachNormalizedUploadIntents(uploadIntents);
    });
  }, [allowMultipleSelection, attachNormalizedUploadIntents, dismissThenPick]);

  const actionGroups: ActionGroup[] = useMemo(
    () =>
      createActionGroups(
        [
          'neutral',
          // The sheet is only shown on mobile — on web, AttachmentButton
          // skips straight to the system file picker.
          {
            title: useVideoInMediaPicker ? 'Media Library' : 'Photo Library',
            description: useVideoInMediaPicker
              ? 'Choose a photo or video from your library'
              : 'Choose a photo from your library',
            action: pickImage,
          },
          !isWeb &&
            Platform.OS !== 'android' && {
              title: useVideoInMediaPicker
                ? 'Capture Photo or Video'
                : 'Take a Photo',
              description: useVideoInMediaPicker
                ? 'Use your camera to capture a photo or video'
                : 'Use your camera to take a photo',
              action: takePicture,
            },
          Platform.OS === 'android' && {
            title: 'Capture photo',
            description: 'Use your camera to capture a photo',
            action: takePhoto,
          },
          Platform.OS === 'android' &&
            useVideoInMediaPicker && {
              title: 'Capture video',
              description: 'Use your camera to capture a video',
              action: takeVideo,
            },
          mediaType === 'all' && {
            title: 'Upload a File',
            description: 'Upload files from your device',
            action: startFilePicker,
          },
          mediaType === 'all' &&
            !isWeb && {
              title: 'Voice Memo',
              description: 'Record an audio message',
              action: startRecordingVoiceMemo,
            },
        ],
        showClearOption && [
          'negative',
          {
            title: 'Clear',
            description: 'Remove attached media',
            action: onClearAttachments,
          },
        ]
      ),
    [
      startRecordingVoiceMemo,
      onClearAttachments,
      pickImage,
      startFilePicker,
      showClearOption,
      takePhoto,
      takeVideo,
      takePicture,
      mediaType,
      useVideoInMediaPicker,
    ]
  );

  const title = 'Attach a file';
  const subtitle = 'Choose a file to attach';
  const storageInfoQuery = useStorageInfoQuery();
  const noStorageInfo =
    storageInfoQuery.isSuccess && storageInfoQuery.data == null;

  return (
    <>
      <ActionSheet
        open={showAttachmentSheet}
        onOpenChange={(open: boolean) => onOpenChange(open)}
        onNativeDismissed={onDismissed}
        key={presentationKey}
        modal
      >
        <ActionSheet.Header centered={!noStorageInfo}>
          {noStorageInfo ? (
            // If we definitively do not have storage info, fall back to info box
            <>
              <ListItem.MainContent>
                <ListItem.Title>{title}</ListItem.Title>
                <ListItem.Subtitle>{subtitle}</ListItem.Subtitle>
              </ListItem.MainContent>
              <ListItem.EndContent
                onPress={() => onOpenChange(false)}
                testID="AttachmentSheetCloseButton"
              >
                <Button
                  preset="minimal"
                  onPress={() => onOpenChange(false)}
                  testID="AttachmentSheetCloseButton"
                  label="Cancel"
                />
              </ListItem.EndContent>
            </>
          ) : (
            <ListItem.MainContent height={undefined}>
              <StorageQuotaIndicator storageInfoQuery={storageInfoQuery} />
            </ListItem.MainContent>
          )}
        </ActionSheet.Header>
        <ActionSheet.Content>
          <ActionSheet.SimpleActionGroupList actionGroups={actionGroups} />
        </ActionSheet.Content>
      </ActionSheet>
      {audioRecorder.mount()}
    </>
  );
}

function useAudioRecorderController({
  onSubmit,
}: {
  onSubmit?: (opts: {
    audioFilePath: string;
    waveformPreview?: number[];
  }) => void;
}) {
  const sheetBottomInset = useSheetBottomInset();
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  const audioRecorderRef = useRef<ComponentRef<typeof AudioRecorder> | null>(
    null
  );

  return {
    mount: () => (
      <AudioRecorderSheet
        open={isSheetOpen}
        snapPointsMode="fit"
        audioRecorderProps={{
          startInRecordingMode: true,
          paddingBottom: sheetBottomInset,
          onSubmit,
          onCancel() {
            setIsSheetOpen(false);
          },
          ref: audioRecorderRef,
        }}
      />
    ),
    present: () => setIsSheetOpen(true),
    dismiss: () => setIsSheetOpen(false),
  };
}

function filePathToFileUri(filePath: string) {
  try {
    // if this is already a valid URI, return it as-is
    return new URL(filePath).toString();
  } catch {
    // otherwise, assume it's a file path and convert to file URI
    // if there was some other kind of error, this will likely also fail, but we'll let that error propagate
    return new URL(`file://${filePath}`).toString();
  }
}
