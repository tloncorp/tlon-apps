import { botRouteLabel } from './botRoute';
import {
  type ContextLens,
  type ContextLensEvent,
  type ContextLensPersistenceEvent,
  type ContextLensSource,
  type ContextLensStatus,
  FINAL_STATUSES,
} from './types';

export type LensTone = 'positive' | 'negative' | 'warning' | 'neutral';

export const TONE_COLORS: Record<LensTone, string> = {
  positive: '$positiveActionText',
  negative: '$negativeActionText',
  warning: '$tertiaryText',
  neutral: '$secondaryText',
};

export function statusTone(status: ContextLensStatus): LensTone {
  if (status === 'completed') {
    return 'positive';
  }
  if (status === 'error' || status === 'timed_out') {
    return 'negative';
  }
  if (status === 'no_reply' || status === 'aborted') {
    return 'warning';
  }
  return 'neutral';
}

export function statusLabel(status: ContextLensStatus) {
  switch (status) {
    case 'no_reply':
      return 'No reply';
    case 'timed_out':
      return 'Timed out';
    case 'tool_running':
      return 'Tool running';
    default:
      return status
        .split('_')
        .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
        .join(' ');
  }
}

export function formatDuration(ms: number | null | undefined) {
  if (typeof ms !== 'number' || !Number.isFinite(ms)) {
    return 'pending';
  }
  if (ms < 1000) {
    return `${Math.max(0, Math.round(ms))}ms`;
  }
  if (ms < 60_000) {
    return `${(ms / 1000).toFixed(ms < 10_000 ? 1 : 0)}s`;
  }
  const minutes = Math.floor(ms / 60_000);
  const seconds = Math.round((ms % 60_000) / 1000);
  return `${minutes}m ${seconds.toString().padStart(2, '0')}s`;
}

export function formatWallTime(ms?: number | null) {
  if (!ms) {
    return 'unknown';
  }
  return new Date(ms).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function formatWallDateTime(ms?: number | null) {
  if (!ms) {
    return 'unknown';
  }
  return new Date(ms).toLocaleString([], {
    year: '2-digit',
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function pluralize(
  count: number,
  singular: string,
  plural = `${singular}s`
) {
  return `${count} ${count === 1 ? singular : plural}`;
}

export function formatToolName(toolName: string) {
  return toolName.replaceAll('_', ' ');
}

/**
 * A tool call's arguments, indented when they parse as JSON. Runtimes clip
 * the arguments to a fixed length, so a long call arrives as broken JSON and
 * is shown as sent.
 */
export function formatToolArguments(detail: string) {
  try {
    return JSON.stringify(JSON.parse(detail, expandJsonString), null, 2);
  } catch {
    return detail;
  }
}

// A call that forwards to another tool (an MCP call) carries that tool's
// arguments as a JSON string; show it as the object it encodes.
function expandJsonString(_key: string, value: unknown) {
  if (typeof value !== 'string' || !/^\s*[[{]/.test(value)) {
    return value;
  }
  try {
    return JSON.parse(value, expandJsonString);
  } catch {
    return value;
  }
}

export function summarizeContext(lens: ContextLens) {
  const parts = ['current'];
  if (lens.context.threadMessages) {
    parts.push(`${lens.context.threadMessages} thread`);
  }
  if (lens.context.channelMessages) {
    parts.push(`${lens.context.channelMessages} channel`);
  }
  if (lens.context.citedPosts) {
    parts.push(`${lens.context.citedPosts} cites`);
  }
  if (lens.context.attachments) {
    parts.push(`${lens.context.attachments} files`);
  }
  if (lens.context.pendingNudge) {
    parts.push('nudge');
  }
  return parts.join(' / ');
}

export function summarizeWrites(lens: ContextLens) {
  const parts = [
    lens.persistence.postsReply ? 'reply' : null,
    lens.persistence.updatesSettings ? 'settings' : null,
    lens.persistence.writesMedia ? 'media' : null,
    lens.persistence.emitsTelemetry ? 'telemetry' : null,
    lens.persistence.cachesHistory ? 'history' : null,
  ].filter(Boolean);
  return parts.length ? parts.join(' / ') : 'none';
}

export function summarizeToolEvents(
  events: ContextLensEvent[],
  lens: ContextLens
) {
  if (!lens.tools.callCount) {
    return null;
  }

  const counts = new Map<string, number>();
  const toolEvents = events.filter((event) => event.phase === 'tool_start');
  for (const event of toolEvents) {
    const name = event.detail?.toolName?.trim();
    if (!name) {
      continue;
    }
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }

  if (!counts.size) {
    for (const name of lens.tools.called) {
      counts.set(name, 0);
    }
  }

  const names = [...counts.entries()].map(([name, count]) =>
    count ? `${formatToolName(name)} x${count}` : formatToolName(name)
  );

  return {
    summary: names.length
      ? names.join(' / ')
      : pluralize(lens.tools.callCount, 'tool call'),
    total: lens.tools.callCount,
    latest:
      [...toolEvents].reverse().find((event) => event.detail?.toolName)?.detail
        ?.toolName ?? lens.tools.called.at(-1),
  };
}

export function sourceKindLabel(kind: ContextLensSource['kind']) {
  return kind.replaceAll('_', ' ');
}

export function persistenceLabel(event: ContextLensPersistenceEvent) {
  return `${event.action} ${event.kind.replaceAll('_', ' ')} · ${event.location}`;
}

export function runKindLabel(lens: ContextLens) {
  if (lens.runKind === 'cron') return 'Scheduled task';
  const kind =
    lens.runKind ??
    (lens.chatType === 'internal' ? 'internal' : 'conversation');
  return kind.replaceAll('_', ' ');
}

export function runPreview(lens: ContextLens) {
  return (
    lens.triggerDetails?.preview?.trim() ||
    lens.outputs?.find((output) => output.preview)?.preview?.trim() ||
    lens.triggerDetails?.messageId ||
    lens.messageId
  );
}

// Harness run reports leave lifecycle counts and durations out, so a synced
// record can lack fields the gateway always sends.
export function deliverySummary(lens: ContextLens) {
  const { deliveredMessageCount, durationMs } = lens.lifecycle;
  return [
    typeof deliveredMessageCount === 'number'
      ? pluralize(deliveredMessageCount, 'message')
      : null,
    typeof durationMs === 'number' ? formatDuration(durationMs) : null,
  ].filter((part): part is string => Boolean(part));
}

export function runMeta(lens: ContextLens) {
  return [runKindLabel(lens), ...deliverySummary(lens)].join(' · ');
}

export function modelLabel(lens: ContextLens) {
  if (
    lens.botRoute !== undefined &&
    lens.botShip &&
    lens.visibility === 'owner' &&
    lens.lensId.startsWith('virtual-')
  ) {
    return botRouteLabel(lens.botRoute);
  }
  return lens.provider || lens.model
    ? [lens.provider, lens.model].filter(Boolean).join(' / ')
    : null;
}

/** What went into the prompt, by recorded source when the run lists them. */
export function contextCountLabel(lens: ContextLens) {
  const sources = lens.context.sources;
  if (!sources?.length) {
    return summarizeContext(lens);
  }
  const included = sources.filter((source) => source.included).length;
  const excluded = sources.length - included;
  return [
    pluralize(included, 'source'),
    excluded ? `${excluded} excluded` : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

/** The few facts that identify a run at a glance. */
export function runSummaryMetrics(
  lens: ContextLens
): { label: string; value: string }[] {
  const final = FINAL_STATUSES.has(lens.status);
  const { durationMs } = lens.lifecycle;
  return [
    {
      label: 'Model',
      value: modelLabel(lens) ?? (final ? 'not recorded' : 'pending'),
    },
    {
      label: 'Duration',
      value:
        typeof durationMs === 'number'
          ? formatDuration(durationMs)
          : final
            ? 'not recorded'
            : 'running',
    },
    {
      label: 'Tools',
      value: lens.tools.callCount
        ? `${pluralize(lens.tools.callCount, 'call')} · ${lens.tools.called.map(formatToolName).join(', ')}`
        : 'none',
    },
    { label: 'Context', value: contextCountLabel(lens) },
  ];
}

export function isFinalStatus(status: ContextLensStatus) {
  return FINAL_STATUSES.has(status);
}

const RETRYABLE_STATUSES = new Set<ContextLensStatus>([
  'no_reply',
  'timed_out',
  'aborted',
  'error',
]);

/**
 * Whether the owner can ask the bot to re-run this run. Completed runs are
 * excluded (a retry would post a duplicate reply), as are internal runs.
 */
export function canRetryLens(lens: ContextLens) {
  return (
    RETRYABLE_STATUSES.has(lens.status) &&
    lens.chatType !== 'internal' &&
    lens.runKind !== 'internal'
  );
}

/** What a run took in and did: context, tools, writes, model, runtime. */
export function runMetrics(
  lens: ContextLens
): { label: string; value: string }[] {
  return [
    { label: 'Context', value: summarizeContext(lens) },
    { label: 'Run', value: runKindLabel(lens) },
    {
      label: 'Tools',
      value: lens.tools.callCount
        ? `${lens.tools.callCount} / ${lens.tools.called.join(', ')}`
        : 'none',
    },
    { label: 'Writes', value: summarizeWrites(lens) },
    {
      label: 'Model',
      value:
        modelLabel(lens) ??
        (isFinalStatus(lens.status) ? 'not recorded' : 'pending'),
    },
    { label: 'Runtime', value: formatDuration(lens.lifecycle.durationMs) },
  ];
}
