import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type * as db from '@tloncorp/shared/db';
import * as logic from '@tloncorp/shared/logic';
import * as store from '@tloncorp/shared/store';
import { SectionListHeader, Text } from '@tloncorp/ui';
import { useCallback, useMemo, useRef, useState } from 'react';
import {
  SectionList,
  SectionListData,
  SectionListRenderItemInfo,
} from 'react-native';

import { useCurrentUserId } from '../../hooks/useCurrentUser';
import { useOpenWorkspaceActivityRow } from '../../hooks/useOpenWorkspaceActivityRow';
import type { RootStackParamList } from '../../navigation/types';
import { useRootNavigation } from '../../navigation/utils';
import { ScreenHeader, Tabs, View, YStack, useIsWindowNarrow } from '../../ui';
import { WorkspaceActivityListItem } from '../../ui/components/Activity/WorkspaceActivityListItem';

type Props = NativeStackScreenProps<RootStackParamList, 'WorkspaceActivity'>;
type Tab = 'all' | 'mentions';

/**
 * What happened across a workspace's channels: as far back as the ship keeps
 * it on a desk that runs %stretches, otherwise over the last week.
 */
export function WorkspaceActivityScreen({ route, navigation }: Props) {
  const { groupId } = route.params;
  const { data: group } = store.useGroup({ id: groupId });
  const rows = store.useWorkspaceActivity(groupId);
  const unreads = store.useWorkspaceUnreads(groupId);
  const currentUserId = useCurrentUserId();
  const isWindowNarrow = useIsWindowNarrow();
  const [tab, setTab] = useState<Tab>('all');
  const fromShip = store.useDeskSupportsStretches();
  const loadOlder = useLoadOlder(groupId, rows, fromShip);

  const channelsById = useMemo(
    () => new Map((group?.channels ?? []).map((c) => [c.id, c])),
    [group?.channels]
  );
  const shown = useMemo(
    () =>
      rows.filter((row) =>
        tab === 'mentions'
          ? row.isMention
          : // Your own messages alone are not news to you.
            row.authorIds.some((id) => id !== currentUserId)
      ),
    [currentUserId, rows, tab]
  );

  const { navigateToChannel } = useRootNavigation();
  const openActivityRow = useOpenWorkspaceActivityRow();
  // A channel row opens its channel the way the channel list does; a thread
  // row opens the thread, which the channel would not show.
  const openRow = useCallback(
    (row: logic.WorkspaceActivityRow, channel: db.Channel) =>
      row.parentId ? openActivityRow(row, channel) : navigateToChannel(channel),
    [navigateToChannel, openActivityRow]
  );
  const sections = useMemo(() => groupRowsByDay(shown), [shown]);
  const renderItem = useCallback(
    ({
      item,
    }: SectionListRenderItemInfo<logic.WorkspaceActivityRow, DaySection>) => (
      <WorkspaceActivityListItem
        row={item}
        channel={channelsById.get(item.channelId)}
        isUnread={
          !!unreads && logic.isWorkspaceActivityRowUnread(item, unreads)
        }
        onPress={openRow}
      />
    ),
    [channelsById, openRow, unreads]
  );

  return (
    <YStack flex={1} backgroundColor="$background">
      <ScreenHeader
        title="Activity"
        useHorizontalTitleLayout={!isWindowNarrow}
        backAction={navigation.goBack}
      />
      <Tabs>
        <ActivityTab name="all" title="All" active={tab} onPress={setTab} />
        <ActivityTab
          name="mentions"
          title="Mentions"
          active={tab}
          onPress={setTab}
        />
      </Tabs>
      <SectionList
        sections={sections}
        keyExtractor={(row) => row.key}
        renderItem={renderItem}
        renderSectionHeader={renderDayHeader}
        stickySectionHeadersEnabled={false}
        contentContainerStyle={{ padding: 4 }}
        onEndReached={loadOlder}
        onEndReachedThreshold={0.5}
        ListEmptyComponent={
          <View padding="$2xl" alignItems="center">
            <Text size="$label/m" color="$tertiaryText">
              {tab === 'mentions'
                ? fromShip
                  ? 'No mentions yet'
                  : 'No mentions in the last week'
                : fromShip
                  ? 'No activity yet'
                  : 'No activity in the last week'}
            </Text>
          </View>
        }
      />
    </YStack>
  );
}

type DaySection = { day: string; data: logic.WorkspaceActivityRow[] };

/** Rows come newest first, so each day's rows are already together. */
function groupRowsByDay(rows: logic.WorkspaceActivityRow[]): DaySection[] {
  const sections: DaySection[] = [];
  for (const row of rows) {
    const day = logic.makePrettyDayAndTime(new Date(row.lastAt)).day;
    const last = sections[sections.length - 1];
    if (last?.day === day) {
      last.data.push(row);
    } else {
      sections.push({ day, data: [row] });
    }
  }
  return sections;
}

function renderDayHeader({
  section,
}: {
  section: SectionListData<logic.WorkspaceActivityRow, DaySection>;
}) {
  return (
    <SectionListHeader paddingTop="$l">
      <SectionListHeader.Text>{section.day}</SectionListHeader.Text>
    </SectionListHeader>
  );
}

/**
 * Loads the next page of older activity from the ship as the list nears its
 * end, until a page comes back short.
 */
function useLoadOlder(
  groupId: string,
  rows: logic.WorkspaceActivityRow[],
  fromShip: boolean
) {
  const [exhausted, setExhausted] = useState(false);
  const loading = useRef(false);
  return useCallback(() => {
    if (!fromShip || exhausted || loading.current || !rows.length) {
      return;
    }
    const before = Math.min(...rows.map((row) => row.closesAt));
    loading.current = true;
    store
      .syncOlderWorkspaceActivity(groupId, before)
      .then((count) => {
        if (count < store.STRETCHES_PAGE_SIZE) {
          setExhausted(true);
        }
      })
      .catch(() => {
        // The next scroll to the end tries again.
      })
      .finally(() => {
        loading.current = false;
      });
  }, [exhausted, fromShip, groupId, rows]);
}

function ActivityTab({
  name,
  title,
  active,
  onPress,
}: {
  name: Tab;
  title: string;
  active: Tab;
  onPress: (tab: Tab) => void;
}) {
  return (
    <Tabs.Tab activeTab={active} onTabPress={() => onPress(name)} name={name}>
      <Tabs.Title cursor="pointer" active={active === name}>
        {title}
      </Tabs.Title>
    </Tabs.Tab>
  );
}
