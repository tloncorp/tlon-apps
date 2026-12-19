import { LensButton } from '../../ui/components/Channel/ContextLens/LensButton';
import { useIsFocused } from '@react-navigation/native';
import {
  RunAttribution,
  PlanetRunList,
} from '../../ui/components/Channel/ContextLens/RunAttribution';
import { useConversationRunIndex } from '../../ui/components/Channel/ContextLens/useConversationRunIndex';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { lensRunMatchesChannel } from '@tloncorp/shared/logic';
import * as store from '@tloncorp/shared/store';
import { useCallback, useMemo } from 'react';

import type { RootStackParamList } from '../../navigation/types';
import {
  ScreenHeader,
  ScreenScrollView,
  SizableText,
  View,
  XStack,
  YStack,
} from '../../ui';
import {
  TONE_COLORS,
  formatWallDateTime,
  runMeta,
  runPreview,
  statusLabel,
  statusTone,
} from '../../ui/components/Channel/ContextLens/format';
import {
  type ContextLens,
  lensFromRunPayload,
} from '../../ui/components/Channel/ContextLens/types';

type Props = NativeStackScreenProps<RootStackParamList, 'ContextLensRuns'>;

type RunRow = { botShip: string; lens: ContextLens };

// Channel filtering happens in JS against the synced payload, so widen the
// fetch when scoped to a channel; otherwise the default-50 page can crop out
// older channel runs whenever there are more recent runs elsewhere. Runs are
// retained for ~30 days, so this caps well above any realistic per-user load.
const CHANNEL_FILTER_RUN_LIMIT = 500;

export function ContextLensRunsScreen(props: Props) {
  const channelId = props.route.params?.channelId;
  const threadId = props.route.params?.threadId;
  const focused = useIsFocused();
  const local = useConversationRunIndex(channelId, threadId, focused);
  const recentRunsQuery = store.useRecentContextLensRuns(
    channelId ? CHANNEL_FILTER_RUN_LIMIT : undefined
  );

  const rows: RunRow[] = useMemo(
    () =>
      (recentRunsQuery.data ?? []).flatMap((row) => {
        if (channelId && !lensRunMatchesChannel(row, channelId)) {
          return [];
        }
        const lens = lensFromRunPayload(row.payload);
        return lens && (!threadId || lens.threadId === threadId)
          ? [{ botShip: row.botShip, lens }]
          : [];
      }),
    [recentRunsQuery.data, channelId, threadId]
  );

  const openRun = useCallback(
    (row: RunRow) => {
      props.navigation.push('ContextLensRun', {
        botShip: row.botShip,
        lensId: row.lens.lensId,
        channelId,
      });
    },
    [props.navigation, channelId]
  );

  return (
    <YStack flex={1} backgroundColor="$background">
      <ScreenHeader
        title={
          threadId
            ? 'Bot runs in this thread'
            : channelId
              ? 'Bot runs in this chat'
              : 'Bot runs'
        }
        backAction={props.navigation.goBack}
        borderBottom
        placement="navigation"
      />
      <ScreenScrollView showsVerticalScrollIndicator={false}>
        <YStack gap="$xs" padding="$l" paddingBottom="$2xl">
          <PlanetRunList
            rows={local.rows}
            onSelect={({ botShip, lensId }) =>
              props.navigation.push('ContextLensRun', {
                botShip,
                lensId,
                channelId,
              })
            }
          />
          {rows.map((row) => {
            const tone = TONE_COLORS[statusTone(row.lens.status)];
            return (
              <LensButton
                key={`${row.botShip}/${row.lens.lensId}`}
                onPress={() => openRun(row)}
                cursor="pointer"
                gap="$2xs"
                minWidth={0}
                borderWidth={1}
                borderColor="$border"
                borderLeftWidth={2}
                borderLeftColor={tone}
                borderRadius="$s"
                paddingHorizontal="$s"
                paddingVertical="$xs"
                backgroundColor="$background"
              >
                <RunAttribution botShip={row.botShip} compact />
                <XStack
                  alignItems="center"
                  justifyContent="space-between"
                  gap="$s"
                >
                  <XStack alignItems="center" gap="$xs" flex={1} minWidth={0}>
                    <View
                      width={7}
                      height={7}
                      borderRadius={999}
                      backgroundColor={tone}
                    />
                    <SizableText
                      size="$s"
                      color="$primaryText"
                      flex={1}
                      minWidth={0}
                      numberOfLines={1}
                    >
                      {statusLabel(row.lens.status)}
                    </SizableText>
                  </XStack>
                  <SizableText size="$s" color="$tertiaryText" flexShrink={0}>
                    {formatWallDateTime(row.lens.updatedAt)}
                  </SizableText>
                </XStack>
                <SizableText size="$s" color="$secondaryText" numberOfLines={2}>
                  {runPreview(row.lens)}
                </SizableText>
                <SizableText size="$s" color="$tertiaryText">
                  {runMeta(row.lens)}
                </SizableText>
              </LensButton>
            );
          })}
          {!rows.length && !local.rows.length ? (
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
              <SizableText size="$m" color="$secondaryText" textAlign="center">
                {local.error
                  ? 'Could not load bot runs'
                  : recentRunsQuery.isLoading || local.loading
                    ? 'Loading bot runs'
                    : 'No bot runs yet'}
              </SizableText>
              <SizableText size="$s" color="$tertiaryText" textAlign="center">
                Run records sync from your ship and are retained for about 30
                days.
              </SizableText>
            </YStack>
          ) : null}
        </YStack>
      </ScreenScrollView>
    </YStack>
  );
}
