import { useMemo } from 'react';
import { SizableText, YStack } from 'tamagui';

import { InspectorSection } from './primitives';
import {
  thinkingSessions,
  thinkingTime,
  thinkingTruncationNotice,
} from './thinkingHistory';
import type { ContextLensThinkingEntry } from './types';

export function ThinkingStream({
  stream,
  truncated,
}: {
  stream?: ContextLensThinkingEntry[];
  truncated?: boolean;
}) {
  const sessions = useMemo(() => thinkingSessions(stream), [stream]);
  if (!sessions.length && !truncated) return null;
  return (
    <InspectorSection title="Thinking shown in chat">
      {truncated && (
        <SizableText size="$s" color="$secondaryText">
          {thinkingTruncationNotice}
        </SizableText>
      )}
      {sessions.map(({ client, entries }) => (
        <YStack key={client} gap="$s" minWidth={0}>
          <SizableText size="$s" color="$secondaryText" selectable>
            {`Browser session · ${client}`}
          </SizableText>
          {entries.map((entry) => (
            <YStack
              key={entry.seq}
              gap="$2xs"
              minWidth={0}
              paddingLeft="$s"
              borderLeftWidth={2}
              borderColor="$border"
            >
              <SizableText size="$s" color="$tertiaryText">
                {thinkingTime(entry.at)}
                {entry.surface === 'thread' ? ' · Thread' : ''}
              </SizableText>
              <SizableText
                size="$s"
                color="$primaryText"
                selectable
                $platform-web={{ whiteSpace: 'pre-wrap' }}
              >
                {entry.text}
              </SizableText>
            </YStack>
          ))}
        </YStack>
      ))}
    </InspectorSection>
  );
}
