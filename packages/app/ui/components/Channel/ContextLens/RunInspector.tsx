import { getCanonicalPostId } from '@tloncorp/api/client';
import * as store from '@tloncorp/shared/store';
import { Icon, Pressable } from '@tloncorp/ui';
import { useMemo, useState } from 'react';
import { SizableText, View, XStack, YStack } from 'tamagui';

import {
  formatToolArguments,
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
  MutedLine,
  PreviewText,
  ToneDot,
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

  const recordedSources = contextSourceItems(lens);
  const hiddenSourceCount = sources.length - recordedSources.length;

  return (
    <YStack gap="$l">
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
      </InspectorSection>

      <InspectorSection
        title="Context"
        summary={
          sources.length
            ? [
                `${includedSources.length} included`,
                excludedSources.length
                  ? `${excludedSources.length} excluded`
                  : null,
              ]
                .filter(Boolean)
                .join(' · ')
            : summarizeContext(lens)
        }
      >
        {sources.length ? (
          <YStack gap="$xs">
            {recordedSources.map((item) => (
              <LensListItem
                key={item.key}
                title={item.title}
                meta={item.meta}
                detail={item.detail}
                tone={item.tone}
              />
            ))}
            {hiddenSourceCount > 0 ? (
              <MutedLine value={`${hiddenSourceCount} more not shown`} />
            ) : null}
          </YStack>
        ) : null}
      </InspectorSection>

      <InspectorSection
        title="Tools"
        summary={
          toolRuns.length ? pluralize(toolRuns.length, 'call') : 'None called'
        }
      >
        {toolRuns.length ? (
          <YStack gap="$xs">
            {toolRuns.map((run) => (
              <ToolRunItem key={run.id} run={run} />
            ))}
          </YStack>
        ) : null}
      </InspectorSection>

      {omitOutput ? null : (
        <InspectorSection
          title="Output"
          summary={
            outputs.length
              ? pluralize(outputs.length, 'message')
              : 'No reply recorded'
          }
        >
          {outputs.length ? (
            <YStack gap="$s">
              {outputs.map((output, index) => (
                <OutputItem
                  key={`${output.messageId}-${index}`}
                  output={output}
                  onPressMessage={onPressMessage}
                />
              ))}
            </YStack>
          ) : null}
        </InspectorSection>
      )}

      <InspectorSection
        title="Persistence"
        summary={persistence.length ? undefined : summarizeWrites(lens)}
      >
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
        ) : null}
      </InspectorSection>
    </YStack>
  );
}

function ToolRunItem({ run }: { run: ContextLensToolRun }) {
  const [expanded, setExpanded] = useState(false);
  const expandable = Boolean(run.argumentDetail);
  const { title, status, detail, tone } = toolRunFact(run);

  const content = (
    <XStack gap="$s" minWidth={0} paddingVertical="$2xs">
      <View paddingTop={6}>
        <ToneDot tone={tone} size={6} />
      </View>
      <YStack flex={1} gap="$2xs" minWidth={0}>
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
        {detail ? (
          <SizableText size="$s" color="$secondaryText">
            {detail}
          </SizableText>
        ) : null}
        {expanded && run.argumentDetail ? (
          <PreviewText value={formatToolArguments(run.argumentDetail)} />
        ) : null}
      </YStack>
    </XStack>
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
    <YStack gap="$2xs" minWidth={0} paddingVertical="$2xs">
      <XStack
        alignItems="center"
        justifyContent="space-between"
        gap="$s"
        minWidth={0}
      >
        <SizableText size="$s" color="$tertiaryText" flex={1} minWidth={0}>
          {output.kind === 'dm' ? 'DM reply' : 'Channel reply'}
        </SizableText>
        <SizableText size="$s" color="$tertiaryText" flexShrink={0}>
          {formatWallTime(output.sentAt)}
        </SizableText>
      </XStack>
      <SizableText
        size="$s"
        color="$primaryText"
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
