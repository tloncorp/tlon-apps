import { SizableText, View, XStack, YStack } from 'tamagui';

import {
  type LensTone,
  contextCountLabel,
  deliverySummary,
  formatDuration,
  formatWallTime,
  modelLabel,
  formatToolName,
  pluralize,
  statusLabel,
  statusTone,
  summarizeToolEvents,
} from './format';
import { ToneDot } from './primitives';
import { type ContextLensEvent, FINAL_STATUSES } from './types';

export type TimelineRow = {
  key: string;
  title: string;
  detail: string;
  meta: string;
  tone: LensTone;
  active?: boolean;
};

export function buildRunTimeline(
  events: ContextLensEvent[],
  latest: ContextLensEvent,
  now: number
) {
  const lens = latest.lens;
  const rows: TimelineRow[] = [
    {
      key: 'context',
      title: 'Assembled context',
      detail: contextCountLabel(lens),
      meta: '',
      tone: 'neutral',
    },
  ];

  if (lens.lifecycle.queuedMs || lens.lifecycle.queuedBlockCount) {
    rows.push({
      key: 'queue',
      title: lens.lifecycle.queuedBlockCount ? 'Waited for session' : 'Queued',
      detail: [
        lens.lifecycle.queuedMs
          ? `${formatDuration(lens.lifecycle.queuedMs)} wait`
          : null,
        lens.lifecycle.queuedBlockCount
          ? pluralize(lens.lifecycle.queuedBlockCount, 'blocked run')
          : null,
      ]
        .filter(Boolean)
        .join(' · '),
      meta: '',
      tone: 'warning',
    });
  }

  // A synced record carries no event trail, so a recorded model counts as
  // selected even without its model_selected event.
  const model = modelLabel(lens);
  const modelSelected =
    events.some((event) => event.phase === 'model_selected') || model !== null;
  rows.push({
    key: 'model',
    title: modelSelected ? 'Selected model' : 'Waiting for model',
    detail: model ?? 'waiting for provider',
    meta: '',
    tone: modelSelected ? 'neutral' : 'warning',
    active: !modelSelected && !FINAL_STATUSES.has(lens.status),
  });

  const tools = summarizeToolEvents(events, lens);
  if (tools) {
    rows.push({
      key: 'tools',
      title:
        lens.status === 'tool_running' && tools.latest
          ? `Using ${formatToolName(tools.latest)}`
          : 'Used tools',
      detail: `${tools.summary} · ${pluralize(tools.total, 'call')}`,
      meta: '',
      tone: lens.status === 'tool_running' ? 'neutral' : 'positive',
      active: lens.status === 'tool_running',
    });
  }

  if (FINAL_STATUSES.has(lens.status) || lens.status === 'delivering') {
    rows.push({
      key: 'delivery',
      title:
        lens.status === 'completed'
          ? 'Delivered reply'
          : lens.status === 'no_reply'
            ? 'No reply emitted'
            : lens.status === 'timed_out'
              ? 'Timed out'
              : lens.status === 'aborted'
                ? 'Run aborted'
                : lens.status === 'error'
                  ? 'Run failed'
                  : 'Delivering reply',
      detail:
        (lens.status === 'error' || lens.status === 'aborted') && lens.error
          ? lens.error
          : deliverySummary(lens).join(' · '),
      meta: lens.updatedAt ? formatWallTime(lens.updatedAt) : '',
      tone: statusTone(lens.status),
      active: lens.status === 'delivering',
    });
  } else {
    rows.push({
      key: 'live',
      title: statusLabel(lens.status),
      detail: `running for ${formatDuration(now - lens.createdAt)}`,
      meta: '',
      tone: statusTone(lens.status),
      active: true,
    });
  }

  return rows;
}

export function RunTimeline({ rows }: { rows: TimelineRow[] }) {
  if (!rows.length) {
    return null;
  }
  return (
    <YStack>
      {rows.map((row, index) => (
        <TimelineItem
          key={row.key}
          row={row}
          isLast={index === rows.length - 1}
        />
      ))}
    </YStack>
  );
}

function TimelineItem({ row, isLast }: { row: TimelineRow; isLast: boolean }) {
  return (
    <XStack gap="$s" alignItems="stretch">
      <YStack alignItems="center" width={10}>
        <View marginTop={6}>
          <ToneDot tone={row.tone} size={row.active ? 9 : 7} />
        </View>
        {!isLast ? (
          <View flex={1} width={1} marginTop="$2xs" backgroundColor="$border" />
        ) : null}
      </YStack>
      <YStack
        flex={1}
        minWidth={0}
        gap="$2xs"
        paddingBottom={isLast ? 0 : '$m'}
      >
        <XStack alignItems="baseline" justifyContent="space-between" gap="$s">
          <SizableText
            size="$s"
            color="$primaryText"
            fontWeight={row.active ? '500' : undefined}
            flex={1}
          >
            {row.title}
          </SizableText>
          {row.meta ? (
            <SizableText size="$s" color="$tertiaryText" flexShrink={0}>
              {row.meta}
            </SizableText>
          ) : null}
        </XStack>
        {row.detail ? (
          <SizableText
            size="$s"
            color="$secondaryText"
            numberOfLines={2}
            ellipsizeMode="middle"
          >
            {row.detail}
          </SizableText>
        ) : null}
      </YStack>
    </XStack>
  );
}
