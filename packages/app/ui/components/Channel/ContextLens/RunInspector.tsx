import { getCanonicalPostId } from '@tloncorp/api/client';
import * as store from '@tloncorp/shared/store';
import { Icon, Pressable } from '@tloncorp/ui';
import { useMemo, useState } from 'react';
import { SizableText, XStack, YStack } from 'tamagui';

import { ThinkingStream } from './ThinkingStream';
import {
  TONE_COLORS,
  formatWallTime,
  pluralize,
  summarizeContext,
  summarizeWrites,
} from './format';
import { parseLensMessageId } from './lensPost';
import {
  DetailRow,
  InspectorSection,
  LensListItem,
  Metric,
  MutedLine,
  PreviewText,
} from './primitives';
import {
  type LensMessageTarget,
  contextSourceItems,
  persistenceItems,
  toolRunFact,
  triggerFacts,
} from './runFacts';
import type {
  ContextLens,
  ContextLensOutput,
  ContextLensToolRun,
} from './types';

export function RunInspector({
  lens,
  onPressMessage,
  omitOutput = false,
}: {
  lens: ContextLens;
  onPressMessage?: (target: LensMessageTarget) => void;
  /** For a screen that shows the run's output itself. */
  omitOutput?: boolean;
}) {
  const sources = lens.context.sources ?? [];
  const includedSources = sources.filter((source) => source.included);
  const excludedSources = sources.filter((source) => !source.included);
  const toolRuns = lens.tools.runs ?? [];
  const outputs = lens.outputs ?? [];
  const persistence = persistenceItems(lens);

  return (
    <YStack gap="$s">
      <InspectorSection title="Trigger">
        {triggerFacts(lens).map((fact) => {
          const target = fact.target;
          return (
            <DetailRow
              key={fact.label}
              label={fact.label}
              value={fact.value}
              onPress={
                onPressMessage && target
                  ? () => onPressMessage(target)
                  : undefined
              }
            />
          );
        })}
        {lens.triggerDetails?.preview ? (
          <PreviewText value={lens.triggerDetails.preview} />
        ) : null}
      </InspectorSection>

      <ThinkingStream
        stream={lens.thinkingStream}
        truncated={lens.thinkingStreamTruncated}
      />

      <InspectorSection title="Context">
        <Metric
          label="Included"
          value={pluralize(includedSources.length, 'source')}
        />
        <Metric
          label="Excluded"
          value={pluralize(excludedSources.length, 'source')}
        />
        {sources.length ? (
          <YStack gap="$xs" marginTop="$xs">
            {contextSourceItems(lens).map((item) => (
              <LensListItem
                key={item.key}
                title={item.title}
                meta={item.meta}
                detail={item.detail}
                tone={item.tone}
              />
            ))}
          </YStack>
        ) : (
          <MutedLine value={summarizeContext(lens)} />
        )}
      </InspectorSection>

      <InspectorSection title="Tools">
        {toolRuns.length ? (
          <YStack gap="$xs">
            {toolRuns.map((run) => (
              <ToolRunItem key={run.id} run={run} />
            ))}
          </YStack>
        ) : (
          <MutedLine value="No tools called" />
        )}
      </InspectorSection>

      {omitOutput ? null : (
        <InspectorSection title="Output">
          {outputs.length ? (
            <YStack gap="$xs">
              {outputs.map((output, index) => (
                <OutputItem
                  key={`${output.messageId}-${index}`}
                  output={output}
                  onPressMessage={onPressMessage}
                />
              ))}
            </YStack>
          ) : (
            <MutedLine value="No bot reply recorded yet" />
          )}
        </InspectorSection>
      )}

      <InspectorSection title="Persistence">
        {persistence.length ? (
          <YStack gap="$xs">
            {persistence.map((item) => (
              <LensListItem
                key={item.key}
                title={item.title}
                meta={item.meta}
                detail={item.detail}
                tone={item.tone}
              />
            ))}
          </YStack>
        ) : (
          <MutedLine value={summarizeWrites(lens)} />
        )}
      </InspectorSection>
    </YStack>
  );
}

function ToolRunItem({ run }: { run: ContextLensToolRun }) {
  const [expanded, setExpanded] = useState(false);
  const expandable = Boolean(run.argumentDetail);
  const { title, status, detail, tone } = toolRunFact(run);

  const content = (
    <YStack
      gap="$2xs"
      minWidth={0}
      borderLeftWidth={2}
      borderColor={TONE_COLORS[tone]}
      paddingLeft="$s"
      paddingVertical="$2xs"
    >
      <XStack
        alignItems="center"
        justifyContent="space-between"
        gap="$s"
        minWidth={0}
      >
        <SizableText
          size="$s"
          color="$primaryText"
          flex={1}
          minWidth={0}
          numberOfLines={1}
          ellipsizeMode="middle"
        >
          {title}
        </SizableText>
        <XStack alignItems="center" gap="$2xs" flexShrink={0}>
          <SizableText size="$s" color="$tertiaryText">
            {status}
          </SizableText>
          {expandable ? (
            <Icon
              type={expanded ? 'ChevronDown' : 'ChevronRight'}
              color="$tertiaryText"
              customSize={[16, 16]}
            />
          ) : null}
        </XStack>
      </XStack>
      <SizableText size="$s" color="$secondaryText">
        {detail}
      </SizableText>
      {expanded && run.argumentDetail ? (
        <PreviewText value={run.argumentDetail} />
      ) : null}
    </YStack>
  );

  if (!expandable) {
    return content;
  }

  return (
    <Pressable
      onPress={() => setExpanded((value) => !value)}
      pressStyle={{ opacity: 0.6 }}
    >
      {content}
    </Pressable>
  );
}

function OutputItem({
  output,
  onPressMessage,
}: {
  output: ContextLensOutput;
  onPressMessage?: (target: LensMessageTarget) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const canonicalId = useMemo(() => {
    try {
      return getCanonicalPostId(output.messageId);
    } catch {
      return null;
    }
  }, [output.messageId]);
  // Always run the id resolution so "Go to message" works from collapsed rows.
  // The gateway id encodes the bot's send time, but channel posts are keyed
  // by host receipt time, so the direct lookup misses for channel outputs;
  // fall back to resolving by (channel, author, send time).
  const postQuery = store.usePostWithRelations(
    canonicalId ? { id: canonicalId } : null
  );
  const directMiss = !postQuery.isLoading && !postQuery.data;
  const parsedId = useMemo(
    () => parseLensMessageId(output.messageId),
    [output.messageId]
  );
  const sentAtQuery = store.usePostBySentAt(
    directMiss && parsedId && output.conversationId
      ? {
          channelId: output.conversationId,
          authorId: parsedId.authorId,
          sentAt: parsedId.sentAt,
        }
      : null
  );
  const resolvedPost = postQuery.data ?? sentAtQuery.data ?? null;
  const fullText = expanded ? (resolvedPost?.textContent ?? null) : null;

  return (
    <YStack
      gap="$2xs"
      minWidth={0}
      borderLeftWidth={2}
      borderColor={TONE_COLORS.neutral}
      paddingLeft="$s"
      paddingVertical="$2xs"
    >
      <XStack
        alignItems="center"
        justifyContent="space-between"
        gap="$s"
        minWidth={0}
      >
        <SizableText
          size="$s"
          color="$primaryText"
          flex={1}
          minWidth={0}
          numberOfLines={1}
          ellipsizeMode="middle"
        >
          {output.messageId}
        </SizableText>
        <SizableText size="$s" color="$tertiaryText" flexShrink={0}>
          {`${output.kind} · ${formatWallTime(output.sentAt)}`}
        </SizableText>
      </XStack>
      <SizableText
        size="$s"
        color="$secondaryText"
        numberOfLines={expanded ? undefined : 3}
      >
        {fullText ?? output.preview ?? output.conversationId}
      </SizableText>
      {expanded &&
      !fullText &&
      (postQuery.isLoading || sentAtQuery.isLoading) ? (
        <MutedLine value="Loading full output…" />
      ) : null}
      <XStack gap="$l" marginTop="$2xs">
        <SizableText
          size="$s"
          color="$positiveActionText"
          onPress={() => setExpanded((value) => !value)}
          pressStyle={{ opacity: 0.6 }}
        >
          {expanded ? 'Show less' : 'Show more'}
        </SizableText>
        {onPressMessage ? (
          <SizableText
            size="$s"
            color={resolvedPost ? '$positiveActionText' : '$tertiaryText'}
            onPress={
              resolvedPost
                ? () =>
                    onPressMessage({
                      postId: resolvedPost.id,
                      channelId: output.conversationId,
                      parentId: resolvedPost.parentId ?? undefined,
                    })
                : undefined
            }
            pressStyle={resolvedPost ? { opacity: 0.6 } : undefined}
          >
            Go to message
          </SizableText>
        ) : null}
      </XStack>
    </YStack>
  );
}
