import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type * as db from '@tloncorp/shared/db';
import * as logic from '@tloncorp/shared/logic';
import * as store from '@tloncorp/shared/store';
import { SectionListHeader, Text } from '@tloncorp/ui';
import { useCallback, useMemo, useState } from 'react';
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

/** What happened across a workspace's channels over the last week. */
export function WorkspaceActivityScreen({ route, navigation }: Props) {
  const { groupId } = route.params;
  const { data: group } = store.useGroup({ id: groupId });
  const rows = store.useWorkspaceActivity(groupId);
  const unreads = store.useWorkspaceUnreads(groupId);
  const currentUserId = useCurrentUserId();
  const isWindowNarrow = useIsWindowNarrow();
  const [tab, setTab] = useState<Tab>('all');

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
      <Tabs aria-label="Workspace activity filters">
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
        contentContainerStyle={listContentStyle}
        ListEmptyComponent={
          <View padding="$2xl" alignItems="center">
            <Text size="$label/m" color="$tertiaryText">
              {tab === 'mentions'
                ? 'No mentions in the last week'
                : 'No activity in the last week'}
            </Text>
          </View>
        }
      />
    </YStack>
  );
}

// The main Activity feed's list spacing.
const listContentStyle = { padding: 12, gap: 12 };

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
    <SectionListHeader paddingTop="$l" paddingBottom={0}>
      <SectionListHeader.Text>{section.day}</SectionListHeader.Text>
    </SectionListHeader>
  );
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
