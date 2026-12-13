import { Attachment } from '@tloncorp/shared/domain';

import { isLikelyVideoSource } from '../contexts/attachmentRules';
import { showAttachmentError } from './showAttachmentError';
import { getVideoPreviewData } from './videoPreviewData';

async function prepareWebAttachment(
  file: File
): Promise<Attachment.UploadIntent> {
  if (file.type.startsWith('image/')) {
    const asset = await getImageAsset(file);
    return {
      type: 'image',
      asset: { ...asset, mimeType: file.type, fileSize: file.size },
    };
  }
  if (isLikelyVideoSource({ mimeType: file.type, name: file.name })) {
    const video = await getVideoPreviewData({ file });
    return Attachment.UploadIntent.fromFile(file, { video });
  }
  return Attachment.UploadIntent.fromFile(file);
}

export async function prepareWebAttachments(
  files: File[]
): Promise<Attachment.UploadIntent[]> {
  const results = await Promise.allSettled(files.map(prepareWebAttachment));
  const ready: Attachment.UploadIntent[] = [];
  const failed: string[] = [];
  results.forEach((result, index) => {
    if (result.status === 'fulfilled') ready.push(result.value);
    else failed.push(files[index].name);
  });
  if (failed.length)
    showAttachmentError(`Could not read ${failed.join(', ')}.`);
  return ready;
}

function getImageAsset(
  file: File
): Promise<{ uri: string; width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Image could not be decoded'));
    };
    img.onload = function () {
      resolve({ uri: objectUrl, width: img.width, height: img.height });
    };
    img.src = objectUrl;
  });
}
