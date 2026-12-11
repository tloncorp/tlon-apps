import { useCallback } from 'react';
import { useDropzone } from 'react-dropzone';
import { View } from 'tamagui';

import { useAttachmentContext } from '../../contexts/attachment';
import { prepareWebAttachments } from '../../utils/prepareWebAttachments';
import { FileDropComponent } from './types';

export const FileDrop: FileDropComponent = ({
  dropEnabled = true,
  onAssetsDropped,
  children,
  ...props
}) => {
  const { runAttachmentTask } = useAttachmentContext();
  const handleDrop = useCallback(
    (files: File[]) =>
      runAttachmentTask(async () => {
        const assets = await prepareWebAttachments(files);
        if (assets.length) await onAssetsDropped(assets);
      }),
    [onAssetsDropped, runAttachmentTask]
  );

  const { getInputProps, getRootProps } = useDropzone({
    onDrop: handleDrop,
    noClick: true,
    noDrag: !dropEnabled,
  });

  return (
    // @ts-expect-error reason: getRootProps() which is web specific return some react-native incompatible props, but it's fine
    <View {...getRootProps()} {...props}>
      {/* need an empty input div just have image drop feature in the web */}
      {/*  @ts-expect-error web-only props */}
      <View
        {...getInputProps()}
        render="input"
        width={0}
        height={0}
        position="absolute"
      />
      {children}
    </View>
  );
};
