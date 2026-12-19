import { LensButton } from './LensButton';
import { isPlanetRun } from '@tloncorp/api';
import { lensRunMatchesChannel } from '@tloncorp/shared/logic';
import * as store from '@tloncorp/shared/store';
import { Icon } from '@tloncorp/ui';
import { useEffect, useMemo, useState } from 'react';
import {
  ScrollView,
  SizableText,
  View,
  XStack,
  YStack,
  getTokens,
} from 'tamagui';

import { useLensMessageNavigation } from '../../../../features/lens/useLensMessageNavigation';
import { CopyRawPayloadButton } from './CopyRawPayloadButton';
import {
  PlanetRunList,
  RunAttribution,
  type RunTarget,
} from './RunAttribution';
import {
  type ConversationRunIndex,
  isRunning,
  laggingRunSource,
} from './useConversationRunIndex';
import { RecentRunList } from './RecentRunList';
import { RunInspector } from './RunInspector';
import { RunSummary } from './RunSummary';
import { RunTimeline, buildRunTimeline } from './RunTimeline';
import { TONE_COLORS } from './format';
import { fetchContextLensRun } from './gatewayClient';
import { InspectorSection } from './primitives';
import {
  type ContextLens,
  type ContextLensEvent,
  type ContextLensSelectedMessage,
  FINAL_STATUSES,
  type LensStreamState,
  lensFromRunPayload,
  uniqueRunAuthors,
  runIdentity,
} from './types';
import {
  liveEventMatchesChannel,
  useContextLensGatewayConfig,
  useContextLensRuns,
} from './useContextLensStore';

// Channel filtering happens in JS against synced payloads, so widen the fetch
// when scoped to a channel; the default-50 page can otherwise crop out older
// channel runs when there are more recent runs elsewhere. Mirrors the narrow
// ContextLensRuns screen.
const CHANNEL_FILTER_RUN_LIMIT = 500;

// When a run appears in both the live gateway stream and the synced ship
// table, keep the more authoritative record: a finalized run beats an
// in-flight one (SSE can miss the terminal event), otherwise the newest.
function prefersEvent(candidate: ContextLensEvent, existing: ContextLensEvent) {
  const candidateFinal = FINAL_STATUSES.has(candidate.lens.status);
  const existingFinal = FINAL_STATUSES.has(existing.lens.status);
  if (candidateFinal !== existingFinal) {
    return candidateFinal;
  }
  return candidate.at >= existing.at;
}

// Keep `fallback` unless the (optional) live `candidate` is more authoritative
// (final beats in-flight, newer beats older). Prevents a stale in-flight live
// gateway event from overriding a finalized synced record.
function preferred(
  candidate: ContextLensEvent | undefined,
  fallback: ContextLensEvent
): ContextLensEvent {
  return candidate && prefersEvent(candidate, fallback) ? candidate : fallback;
}

type LookupStatus = 'idle' | 'loading' | 'missing' | 'error';

function EmptySelectedRun({ lookupStatus }: { lookupStatus: LookupStatus }) {
  const copy =
    lookupStatus === 'loading'
      ? 'Looking for Lens metadata'
      : lookupStatus === 'error'
        ? 'Lens lookup failed'
        : 'No Lens metadata for this message';
  return (
    <YStack
      alignItems="center"
      justifyContent="center"
      minHeight={180}
      gap="$m"
      borderWidth={1}
      borderColor="$border"
      borderRadius="$m"
      backgroundColor="$secondaryBackground"
      padding="$m"
    >
      <Icon type="Info" color="$positiveActionText" />
      <SizableText size="$m" color="$secondaryText" textAlign="center">
        {copy}
      </SizableText>
      <SizableText size="$s" color="$tertiaryText" textAlign="center">
        Run records sync from your ship and are retained for about 30 days. This
        message&rsquo;s run is no longer available.
      </SizableText>
    </YStack>
  );
}

function InspectingBanner({
  label,
  value,
  onClear,
}: {
  label: string;
  value: string;
  onClear?: () => void;
}) {
  return (
    <XStack
      alignItems="center"
      justifyContent="space-between"
      gap="$s"
      minWidth={0}
      borderWidth={1}
      borderColor="$border"
      borderRadius="$s"
      paddingHorizontal="$s"
      paddingVertical="$xs"
      backgroundColor="$secondaryBackground"
    >
      <YStack flex={1} minWidth={0} gap="$2xs">
        <SizableText size="$s" color="$tertiaryText">
          {label}
        </SizableText>
        <SizableText
          size="$s"
          color="$secondaryText"
          flex={1}
          minWidth={0}
          numberOfLines={1}
          ellipsizeMode="middle"
        >
          {value}
        </SizableText>
      </YStack>
      <LensButton
        onPress={onClear}
        cursor="pointer"
        flexShrink={0}
        paddingHorizontal="$xs"
        paddingVertical="$2xs"
      >
        <SizableText size="$s" color="$positiveActionText">
          Latest
        </SizableText>
      </LensButton>
    </XStack>
  );
}

export function ContextLensPanel({
  local,
  events,
  streamStatus,
  selectedMessage,
  onClearSelectedMessage,
  channelId,
  threadId,
  topInset = 0,
}: {
  local: ConversationRunIndex;
  events: ContextLensEvent[];
  streamStatus: LensStreamState['status'];
  selectedMessage?: ContextLensSelectedMessage | null;
  onClearSelectedMessage?: () => void;
  channelId?: string;
  threadId?: string;
  topInset?: number;
}) {
  const gatewayConfig = useContextLensGatewayConfig();
  const [pinned, setPinned] = useState<RunTarget | null>(null);
  const [selectedRun, setSelectedRun] = useState<ContextLensEvent | null>(null);
  const [runHistoryOpen, setRunHistoryOpen] = useState(false);
  const [visibleRunCount, setVisibleRunCount] = useState(8);
  const [lookupResult, setLookupResult] = useState<{
    key: string;
    lens: ContextLens;
  } | null>(null);
  const [lookupStatus, setLookupStatus] = useState<LookupStatus>('idle');
  const allLiveRuns = useContextLensRuns(events);
  // synced %context-lens records back the list when the gateway stream is absent
  // (mobile, remote) and keep history across gateway restarts. widen the fetch
  // when scoped so channel filtering (JS, against payloads) has enough to work
  // with.
  const recentRunsQuery = store.useRecentContextLensRuns(
    channelId ? CHANNEL_FILTER_RUN_LIMIT : undefined
  );
  const botShipByLensId = useMemo(
    () => uniqueRunAuthors(recentRunsQuery.data ?? []),
    [recentRunsQuery.data]
  );
  // Gateway events can arrive before a synced author. Never attribute a
  // colliding id to the last row we happened to receive.
  const liveRuns = useMemo(
    () =>
      allLiveRuns.flatMap((event) => {
        const botShip =
          event.botShip ??
          event.lens.botShip ??
          botShipByLensId.get(event.lens.lensId);
        if (botShip === '' || (threadId && event.lens.threadId !== threadId))
          return [];
        if (
          channelId &&
          !liveEventMatchesChannel(event, channelId, botShipByLensId)
        )
          return [];
        return [{ ...event, botShip }];
      }),
    [allLiveRuns, channelId, threadId, botShipByLensId]
  );
  const runs = useMemo(() => {
    const synced: ContextLensEvent[] = (recentRunsQuery.data ?? []).flatMap(
      (row) => {
        if (channelId && !lensRunMatchesChannel(row, channelId)) {
          return [];
        }
        const lens = lensFromRunPayload(row.payload);
        return lens &&
          !isPlanetRun(lens.lensId) &&
          (!threadId || lens.threadId === threadId)
          ? [
              {
                seq: 0,
                at: lens.updatedAt,
                phase: 'sync',
                lens,
                botShip: row.botShip,
              },
            ]
          : [];
      }
    );
    // merge both sources by bot and run id, keeping the more authoritative record
    const byLensId = new Map<string, ContextLensEvent>();
    const consider = (event: ContextLensEvent) => {
      const existing = byLensId.get(runIdentity(event));
      if (!existing || prefersEvent(event, existing)) {
        byLensId.set(runIdentity(event), event);
      }
    };
    liveRuns.forEach(consider);
    synced.forEach(consider);
    return [...byLensId.values()].sort((left, right) => right.at - left.at);
  }, [liveRuns, recentRunsQuery.data, channelId, threadId]);
  const selectedMessageKey = selectedMessage
    ? `${selectedMessage.lensId ?? ''}/${selectedMessage.authorId ?? ''}/${selectedMessage.id}`
    : null;

  useEffect(() => {
    if (selectedMessageKey) {
      setPinned(null);
      setSelectedRun(null);
    }
  }, [selectedMessageKey]);

  const selectedEvent = selectedMessage
    ? liveRuns.find(
        (event) =>
          event.lens.lensId === selectedMessage.lensId &&
          !!event.botShip &&
          event.botShip === selectedMessage.botShip
      )
    : undefined;
  const selectedLookupEvent =
    selectedMessage && lookupResult?.key === selectedMessageKey
      ? ({
          seq: 0,
          at: lookupResult.lens.updatedAt,
          phase: 'lookup',
          botShip: selectedMessage.botShip ?? undefined,
          lens: lookupResult.lens,
        } satisfies ContextLensEvent)
      : undefined;
  // Read the selected run from the merged history (live + synced, final
  // preferred) so the inspector tracks a finalized synced row instead of
  // staying pinned to the stale snapshot captured at selection time. Fall back
  // to the frozen selection if it has aged out of the list.
  const selectedRunEvent = selectedRun
    ? (runs.find((event) => runIdentity(event) === runIdentity(selectedRun)) ??
      selectedRun)
    : undefined;
  // prefer the more authoritative of the live event and the synced lookup so a
  // stale in-flight live snapshot can't mask a finalized synced row
  const selectedDetail =
    selectedEvent && selectedLookupEvent
      ? preferred(selectedEvent, selectedLookupEvent)
      : (selectedEvent ?? selectedLookupEvent);
  const panelMode =
    selectedRun || pinned ? 'run' : selectedMessage ? 'selected' : 'live';
  const messageTarget =
    selectedMessage?.lensId &&
    isPlanetRun(selectedMessage.lensId) &&
    selectedMessage.botShip
      ? { botShip: selectedMessage.botShip, lensId: selectedMessage.lensId }
      : null;
  const latestLocal = local.rows[0];
  const followLocal =
    latestLocal &&
    (isRunning(latestLocal) || !runs[0] || latestLocal.createdAt >= runs[0].at);
  const target =
    messageTarget ??
    (selectedMessage
      ? null
      : (pinned ?? (!selectedRun && followLocal ? latestLocal : null)));
  const detail = store.useContextLensRun({
    botShip: target?.botShip ?? '',
    lensId: target?.lensId ?? '',
    enabled: !!target,
  });
  const snapshot =
    target &&
    detail.data &&
    !detail.isError &&
    detail.data.botShip === target.botShip &&
    detail.data.lensId === target.lensId
      ? lensFromRunPayload(detail.data.payload)
      : null;
  // The selected detail and the list are independent owner reads. Refresh
  // the lagging side once on a phase change. Never show a stale active
  // card, or claim a successful outcome before its receipt arrives.
  const row =
    target &&
    local.rows.find(
      (item) => item.botShip === target.botShip && item.lensId === target.lensId
    );
  const mismatch =
    row && snapshot ? laggingRunSource(row, snapshot.status) : null;
  const refetchList = local.refetch;
  const refetchDetail = detail.refetch;
  const targetId = target?.lensId;
  const targetShip = target?.botShip;
  useEffect(() => {
    if (!targetId || !targetShip) return;
    if (mismatch === 'list') void refetchList();
    if (mismatch === 'detail') void refetchDetail();
  }, [mismatch, targetId, targetShip, refetchList, refetchDetail]);
  const projected: ContextLensEvent | undefined =
    snapshot &&
    !mismatch &&
    target &&
    (!channelId || snapshot.triggerDetails?.conversationId === channelId) &&
    (!threadId ||
      snapshot.threadId === threadId ||
      selectedMessage?.id === threadId)
      ? {
          seq: 0,
          at: snapshot.updatedAt,
          phase: 'local',
          lens: snapshot,
          botShip: target.botShip,
        }
      : undefined;
  const latest = target
    ? projected
    : panelMode === 'run'
      ? selectedRunEvent
      : panelMode === 'selected'
        ? selectedDetail
        : runs[0];
  const openMessage = useLensMessageNavigation(
    latest?.botShip ?? latest?.lens.botShip ?? ''
  );
  const eventTrail =
    latest && !target
      ? events.filter(
          (event) =>
            event.lens.lensId === latest.lens.lensId &&
            (event.botShip ??
              event.lens.botShip ??
              botShipByLensId.get(event.lens.lensId)) === latest.botShip
        )
      : [];
  const hasActiveRun = latest ? !FINAL_STATUSES.has(latest.lens.status) : false;
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!hasActiveRun) {
      return;
    }
    setNow(Date.now());
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, [hasActiveRun]);
  const runTimeline = latest
    ? buildRunTimeline(eventTrail.length ? eventTrail : [latest], latest, now)
    : [];
  const activeCount =
    local.rows.filter(isRunning).length +
    runs.filter((event) => !FINAL_STATUSES.has(event.lens.status)).length;
  const followLatest = panelMode === 'live';

  const followLatestRun = () => {
    setPinned(null);
    setSelectedRun(null);
    onClearSelectedMessage?.();
  };

  const selectRun = (event: ContextLensEvent) => {
    setPinned(null);
    setSelectedRun(event);
    setRunHistoryOpen(false);
    onClearSelectedMessage?.();
  };

  useEffect(() => {
    // Skip the db-first lookup only when there's no selection, or the live
    // event is already final (authoritative). A non-final live event must not
    // suppress the lookup, or a missed terminal SSE event would pin the panel
    // to a stale in-flight snapshot instead of the finalized synced row.
    if (
      !selectedMessage ||
      (selectedMessage.lensId && isPlanetRun(selectedMessage.lensId)) ||
      (selectedEvent && FINAL_STATUSES.has(selectedEvent.lens.status))
    ) {
      setLookupResult(null);
      setLookupStatus('idle');
      return;
    }

    setLookupResult(null);
    const { lensId, botShip } = selectedMessage;
    if (!lensId) {
      setLookupStatus('missing');
      return;
    }

    setLookupStatus('loading');
    const controller = new AbortController();
    const resolve = async (): Promise<ContextLens | null> => {
      // synced %context-lens record first (works on every platform), then the
      // gateway's full run record as a live-gateway enhancement
      if (botShip) {
        const run = await store
          .ensureContextLensRun({ botShip, lensId })
          .catch(() => null);
        if (controller.signal.aborted) {
          return null;
        }
        const lens = run ? lensFromRunPayload(run.payload) : null;
        if (lens) {
          return lens;
        }
      }
      if (
        gatewayConfig &&
        !isPlanetRun(lensId) &&
        botShipByLensId.get(lensId) === botShip
      ) {
        return fetchContextLensRun(gatewayConfig, lensId, controller.signal);
      }
      return null;
    };

    resolve()
      .then((lens) => {
        if (controller.signal.aborted) {
          return;
        }
        if (lens) {
          setLookupResult({ key: selectedMessageKey ?? '', lens });
          setLookupStatus('idle');
          return;
        }
        setLookupStatus('missing');
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setLookupStatus('error');
        }
      });

    return () => {
      controller.abort();
    };
  }, [
    gatewayConfig,
    selectedEvent,
    selectedMessage,
    selectedMessageKey,
    botShipByLensId,
  ]);

  return (
    <YStack
      testID="ContextLensPanel"
      width={360}
      height="100%"
      borderLeftWidth={1}
      borderColor="$border"
      backgroundColor="$background"
      padding="$l"
      paddingTop={getTokens().space.l.val + topInset}
      gap="$l"
    >
      <XStack alignItems="center" justifyContent="space-between">
        <YStack gap="$2xs">
          <SizableText size="$m" color="$primaryText" fontWeight="500">
            Context Lens
          </SizableText>
          <SizableText size="$s" color="$tertiaryText">
            {panelMode === 'selected'
              ? 'Selected response'
              : panelMode === 'run'
                ? 'Selected run'
                : activeCount
                  ? `${activeCount} live ${activeCount === 1 ? 'run' : 'runs'}`
                  : local.loading
                    ? 'Loading bot runs…'
                    : 'Run inspector'}
          </SizableText>
        </YStack>
        <XStack alignItems="center" gap="$xs" flexShrink={0}>
          {streamStatus !== 'disabled' ? (
            <XStack
              alignItems="center"
              gap="$xs"
              borderWidth={1}
              borderColor="$border"
              borderRadius="$s"
              paddingHorizontal="$s"
              paddingVertical="$2xs"
              backgroundColor="$secondaryBackground"
            >
              <View
                width={6}
                height={6}
                borderRadius={999}
                backgroundColor={
                  streamStatus === 'connected'
                    ? TONE_COLORS.positive
                    : TONE_COLORS.warning
                }
              />
              <SizableText size="$s" color="$secondaryText">
                {streamStatus}
              </SizableText>
            </XStack>
          ) : null}
          <CopyRawPayloadButton payload={latest} />
        </XStack>
      </XStack>

      {target || latest?.botShip ? (
        <XStack
          alignItems="center"
          justifyContent="space-between"
          gap="$s"
          minWidth={0}
        >
          <RunAttribution botShip={target?.botShip ?? latest?.botShip ?? ''} />
          {!followLatest ? (
            <LensButton onPress={followLatestRun} cursor="pointer" padding="$s">
              <SizableText size="$s" color="$positiveActionText">
                Latest
              </SizableText>
            </LensButton>
          ) : null}
        </XStack>
      ) : panelMode !== 'live' ? (
        <InspectingBanner
          label="Inspecting"
          value={selectedMessage?.id ?? selectedRun?.lens.lensId ?? ''}
          onClear={followLatestRun}
        />
      ) : null}

      <ScrollView showsVerticalScrollIndicator={false}>
        <YStack gap="$l" paddingBottom="$2xl">
          <PlanetRunList
            rows={local.rows}
            target={target}
            compact
            onSelect={({ botShip, lensId }) => {
              setSelectedRun(null);
              setPinned({ botShip, lensId });
              onClearSelectedMessage?.();
            }}
          />
          <RecentRunList
            runs={runs}
            activeLensId={latest ? runIdentity(latest) : null}
            followLatest={followLatest}
            expanded={runHistoryOpen}
            visibleCount={visibleRunCount}
            onSelectRun={selectRun}
            onFollowLatest={followLatestRun}
            onToggleExpanded={() => setRunHistoryOpen((open) => !open)}
            onShowMore={() =>
              setVisibleRunCount((count) => Math.min(count + 8, runs.length))
            }
          />

          {target && !latest ? (
            <SizableText size="$s" color="$secondaryText">
              {mismatch
                ? 'Updating run…'
                : detail.isLoading
                  ? 'Loading bot run…'
                  : 'This bot run is unavailable.'}
            </SizableText>
          ) : panelMode === 'selected' && !latest ? (
            <EmptySelectedRun lookupStatus={lookupStatus} />
          ) : latest ? (
            <RunSummary
              lens={latest.lens}
              onRetry={(() => {
                const lensId = latest.lens.lensId;
                const botShip = latest.botShip ?? latest.lens.botShip;
                return botShip
                  ? () => store.retryLensRun({ botShip, lensId })
                  : undefined;
              })()}
            />
          ) : (
            <YStack
              alignItems="center"
              justifyContent="center"
              minHeight={180}
              gap="$m"
              borderWidth={1}
              borderColor="$border"
              borderRadius="$m"
              backgroundColor="$secondaryBackground"
            >
              <Icon type="Command" color="$positiveActionText" />
              <SizableText size="$m" color="$secondaryText" textAlign="center">
                {local.error
                  ? 'Could not load bot runs'
                  : local.loading
                    ? 'Loading bot runs…'
                    : 'Waiting for the next bot run'}
              </SizableText>
            </YStack>
          )}

          {runTimeline.length ? (
            <InspectorSection title="Timeline">
              <RunTimeline rows={runTimeline} />
            </InspectorSection>
          ) : null}

          {latest ? (
            <RunInspector
              lens={latest.lens}
              onPressMessage={
                latest.botShip || latest.lens.botShip ? openMessage : undefined
              }
            />
          ) : null}
        </YStack>
      </ScrollView>
    </YStack>
  );
}
