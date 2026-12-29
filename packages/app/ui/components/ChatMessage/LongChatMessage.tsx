import {
  type PostContent,
  plaintextPreviewOf,
} from '@tloncorp/api/client/postContent';
import { Pressable, Text } from '@tloncorp/ui';
import { type PropsWithChildren, useCallback, useMemo, useState } from 'react';

// Android can mount a window of messages before it has measured any of them.
// Use the stored JSON length to account for nested lists and styled text
// without walking or re-serializing the whole story on every row render.
const MAX_STORY_LENGTH = 8192;
const MAX_BLOCKS = 32;
const MAX_CODE_BLOCKS = 4;
const MAX_CODE_LENGTH = 2048;
const PREVIEW_LENGTH = 800;

export function shouldPreviewMessage(content: PostContent, story: unknown) {
  if (content.length > MAX_BLOCKS) return true;

  const largeStory =
    typeof story === 'string' && story.length > MAX_STORY_LENGTH;
  let codeBlocks = 0;
  let codeLength = 0;
  for (const block of content) {
    if (block.type === 'code') {
      codeBlocks++;
      codeLength += block.content.length;
      if (codeBlocks > MAX_CODE_BLOCKS || codeLength > MAX_CODE_LENGTH) {
        return true;
      }
    }
    // A bot card and its attachments may have replaced a long fallback story.
    if (
      largeStory &&
      (block.type === 'paragraph' ||
        block.type === 'blockquote' ||
        block.type === 'header' ||
        block.type === 'list' ||
        block.type === 'table' ||
        block.type === 'code')
    ) {
      return true;
    }
  }
  return false;
}

export function LongChatMessage({
  content,
  children,
}: PropsWithChildren<{ content: PostContent }>) {
  const [expanded, setExpanded] = useState(false);
  const toggle = useCallback(() => setExpanded((value) => !value), []);
  const preview = useMemo(() => {
    let text = '';
    for (const block of content.slice(0, 4)) {
      const part =
        block.type === 'code' ? block.content : plaintextPreviewOf([block]);
      if (!part) continue;
      if (text) text += '\n';
      text += part.slice(0, PREVIEW_LENGTH - text.length);
      if (text.length >= PREVIEW_LENGTH) break;
    }
    // Avoid splitting a surrogate pair at the end of the excerpt.
    return text.replace(/[\uD800-\uDBFF]$/, '');
  }, [content]);

  return (
    <>
      {expanded ? (
        children
      ) : (
        <Text size="$body" paddingTop="$l" paddingRight="$l" numberOfLines={12}>
          {preview ? `${preview}…` : 'Long message'}
        </Text>
      )}
      <Pressable
        role="button"
        aria-expanded={expanded}
        onPress={toggle}
        minHeight={44}
        justifyContent="center"
      >
        <Text size="$label/m" color="$positiveActionText">
          {expanded ? 'Show less' : 'Show more'}
        </Text>
      </Pressable>
    </>
  );
}
