import { createDevLogger } from '@tloncorp/shared';
import * as domain from '@tloncorp/shared/domain';
import { makePrettyDurationFromSeconds } from '@tloncorp/shared/logic';
import { filenameFromPath } from '@tloncorp/shared/utils';
import { Icon, Image, Pressable, Text, ZStack } from '@tloncorp/ui';
import { ImageLoadEventData } from 'expo-image';
import { PropsWithChildren, useCallback, useMemo, useState } from 'react';
import { ScrollView, Spinner, View, XStack, YStack } from 'tamagui';

import { useAttachmentContext } from '../../contexts/attachment';
import { ContentReferenceLoader } from '../ContentReference';
import { ComposerAction } from './ComposerAction';

const logger = createDevLogger('AttachmentPreviewList', false);

export const AttachmentPreviewList = () => {
  const { attachments } = useAttachmentContext();
  return attachments.length ? (
    <ScrollView
      contentContainerStyle={{
        padding: '$m',
        paddingBottom: 0,
        gap: '$2xs',
        justifyContent: 'flex-start',
        minWidth: '100%',
      }}
      overScrollMode="always"
      horizontal={true}
    >
      {attachments.map((attachment, i) => {
        const hasError =
          (attachment.type === 'image' || attachment.type === 'video') &&
          attachment.uploadState?.status === 'error';
        return (
          <AttachmentPreview
            key={i}
            attachment={attachment}
            uploading={false}
            error={hasError}
          />
        );
      })}
    </ScrollView>
  ) : null;
};

export function AttachmentPreview({
  attachment,
  uploading,
  error,
}: {
  attachment: domain.Attachment;
  uploading?: boolean;
  error?: boolean;
}) {
  const knownAspect = getAttachmentAspect(attachment);
  const [measuredAspect, setMeasuredAspect] = useState<number | null>(null);
  const [loadedMediaUri, setLoadedMediaUri] = useState<string | null>(null);
  const aspect = knownAspect ?? measuredAspect ?? 1;

  const handleLoad = useCallback(
    (uri: string, e: ImageLoadEventData) => {
      if (knownAspect == null) {
        const nextAspect = e.source.width / e.source.height;
        if (Number.isFinite(nextAspect) && nextAspect > 0) {
          setMeasuredAspect(nextAspect);
        }
      }
      setLoadedMediaUri(uri);
    },
    [knownAspect]
  );

  if (error) {
    return (
      <View
        height={128}
        borderRadius="$m"
        overflow="hidden"
        aspectRatio={aspect}
        backgroundColor="$secondaryBackground"
        justifyContent="center"
      >
        <Text
          color="$negativeActionText"
          fontSize="$s"
          textAlign="center"
          paddingVertical="$s"
          paddingHorizontal="$m"
          fontWeight="$xl"
        >
          Attachment failed to load.
        </Text>
        <RemoveAttachmentButton attachment={attachment} />
      </View>
    );
  }

  switch (attachment.type) {
    case 'link': {
      return <LinkPreview attachment={attachment} />;
    }

    case 'image': {
      const imageUri = attachment.file.uri;
      return (
        <AttachmentPreviewContainer
          aspect={aspect}
          attachment={attachment}
          showSpinner={uploading || loadedMediaUri !== imageUri}
        >
          <Image
            key={imageUri}
            backgroundColor={'$secondaryBackground'}
            position="absolute"
            top={0}
            left={0}
            width="100%"
            height="100%"
            onLoad={(event) => handleLoad(imageUri, event)}
            onError={() => setLoadedMediaUri(imageUri)}
            source={{ uri: imageUri }}
          />
        </AttachmentPreviewContainer>
      );
    }

    case 'video': {
      const posterUri = domain.videoPosterUri(attachment);
      const durationLabel = makePrettyDurationFromSeconds(attachment.duration);
      if (!posterUri) {
        return (
          <AttachmentPreviewContainer
            aspect={aspect}
            attachment={attachment}
            showSpinner={uploading}
          >
            <View
              backgroundColor="$secondaryBackground"
              position="absolute"
              top={0}
              left={0}
              width="100%"
              height="100%"
              justifyContent="center"
              alignItems="center"
            >
              <Icon type="Play" color="$tertiaryText" size="$xl" />
            </View>
            <VideoPreviewOverlay durationLabel={durationLabel} />
          </AttachmentPreviewContainer>
        );
      }
      return (
        <AttachmentPreviewContainer
          aspect={aspect}
          attachment={attachment}
          showSpinner={uploading || loadedMediaUri !== posterUri}
        >
          <Image
            key={posterUri}
            backgroundColor="transparent"
            position="absolute"
            top={0}
            left={0}
            width="100%"
            height="100%"
            onLoad={(event) => handleLoad(posterUri, event)}
            onError={() => setLoadedMediaUri(posterUri)}
            source={{ uri: posterUri }}
            contentFit="cover"
          />
          <VideoPreviewOverlay durationLabel={durationLabel} />
        </AttachmentPreviewContainer>
      );
    }

    case 'reference': {
      return (
        <AttachmentPreviewContainer
          aspect={aspect}
          attachment={attachment}
          showSpinner={uploading}
        >
          <ContentReferenceLoader
            testID="AttachmentReference"
            position="absolute"
            contentSize="$s"
            top={0}
            left={0}
            width={'100%'}
            height={'100%'}
            reference={attachment.reference}
            actionIcon={null}
            backgroundColor="$background"
          />
        </AttachmentPreviewContainer>
      );
    }

    case 'file': {
      return (
        <AttachmentPreviewContainer
          aspect={aspect}
          attachment={attachment}
          showSpinner={uploading}
        >
          <Text
            style={{ padding: 12, flex: 1 }}
            backgroundColor="$secondaryBackground"
          >
            {attachment.name ??
              (attachment.localFile instanceof File
                ? attachment.localFile.name
                : filenameFromPath(attachment.localFile, {
                    decodeURI: true,
                  })) ??
              'Attachment'}
          </Text>
        </AttachmentPreviewContainer>
      );
    }

    case 'voicememo': {
      return (
        <AttachmentPreviewContainer
          aspect={aspect}
          attachment={attachment}
          showSpinner={uploading}
        >
          <View backgroundColor="$secondaryBackground" flex={1}>
            <Text style={{ padding: 12 }}>Voice Memo</Text>
            {attachment.transcription && (
              <Text
                flex={1}
                style={{ padding: 12, flex: 1 }}
                numberOfLines={3}
                color="$secondaryText"
              >
                &quot;{attachment.transcription}&quot;
              </Text>
            )}
          </View>
        </AttachmentPreviewContainer>
      );
    }

    default: {
      // this will raise type error if missing a case
      const _exhaustiveCheck: never = attachment;
      logger.trackError('Unhandled attachment type', {
        attachment,
      });
      throw new Error(
        'Unhandled attachment type: ' + JSON.stringify(_exhaustiveCheck)
      );
    }
  }
}

function getAttachmentAspect(attachment: domain.Attachment): number | null {
  const dimensions =
    attachment.type === 'image'
      ? attachment.file
      : attachment.type === 'video'
        ? attachment
        : null;
  if (
    dimensions?.width == null ||
    dimensions.height == null ||
    dimensions.width <= 0 ||
    dimensions.height <= 0
  ) {
    return null;
  }
  return dimensions.width / dimensions.height;
}

function AttachmentPreviewContainer({
  aspect,
  attachment,
  children,
  showSpinner,
}: PropsWithChildren<{
  aspect: number;
  attachment: domain.Attachment;
  showSpinner?: boolean;
}>) {
  return (
    <View height={128} borderRadius="$m" overflow="hidden" aspectRatio={aspect}>
      {children}
      <RemoveAttachmentButton attachment={attachment} />

      {showSpinner && (
        <View
          position="absolute"
          top={0}
          justifyContent="center"
          width="100%"
          height="100%"
          alignItems="center"
          backgroundColor="$secondaryBackground"
        >
          <Spinner size="small" color="$primaryText" />
        </View>
      )}
    </View>
  );
}

function VideoPreviewOverlay({ durationLabel }: { durationLabel?: string }) {
  return (
    <XStack
      position="absolute"
      left={8}
      right={8}
      bottom={8}
      alignItems="center"
      justifyContent="space-between"
      pointerEvents="none"
    >
      <Icon type="Play" color="$white" size="$s" />
      {durationLabel ? (
        <Text color="$white" fontSize="$s" fontWeight="$xl">
          {durationLabel}
        </Text>
      ) : (
        <View />
      )}
    </XStack>
  );
}

const RemoveAttachmentButton = ({
  attachment,
}: {
  attachment: domain.Attachment;
}) => {
  const { removeAttachment } = useAttachmentContext();
  const handlePress = useCallback(() => {
    removeAttachment(attachment);
  }, [removeAttachment, attachment]);
  return (
    <View position="absolute" top="$s" right="$s">
      <ComposerAction label="Remove attachment" onPress={handlePress}>
        <Pressable
          width="$xl"
          height="$xl"
          borderColor="$border"
          backgroundColor={'$background'}
          alignItems="center"
          justifyContent="center"
          borderRadius="$xs"
        >
          <Icon size="$s" type="Close" />
        </Pressable>
      </ComposerAction>
    </View>
  );
};

const LinkPreview = ({ attachment }: { attachment: domain.LinkAttachment }) => {
  const { url, title, previewImageUrl } = attachment;

  const domain = useMemo(() => {
    const parsed = new URL(url);
    return parsed.hostname;
  }, [url]);

  return (
    <View
      height={200}
      width={240}
      borderRadius="$m"
      overflow="hidden"
      backgroundColor="$secondaryBackground"
    >
      {/* Container for properly positioning elements */}
      <ZStack flex={1}>
        <View flex={1}>
          {previewImageUrl ? (
            <Image
              backgroundColor={'$secondaryBackground'}
              source={{ uri: previewImageUrl }}
              height={200}
              width={240}
              contentFit="cover"
            />
          ) : null}
        </View>
        <YStack flex={1} justifyContent="flex-end">
          <YStack
            padding="$xl"
            backgroundColor="$secondaryBackground"
            opacity={0.9}
            gap="$m"
          >
            <Text size="$label/m" numberOfLines={1}>
              {title}
            </Text>
            <XStack alignItems="center" gap="$s">
              <Icon type="Link" color="$secondaryText" customSize={[14, 14]} />
              <Text size="$label/m" color="$secondaryText">
                {domain}
              </Text>
            </XStack>
          </YStack>
        </YStack>

        <RemoveAttachmentButton attachment={attachment} />
      </ZStack>
    </View>
  );
};
