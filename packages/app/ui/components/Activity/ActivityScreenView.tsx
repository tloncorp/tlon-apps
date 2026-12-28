import { AnalyticsEvent, createDevLogger, trackEvent } from '@tloncorp/shared';
import * as db from '@tloncorp/shared/db';
import * as logic from '@tloncorp/shared/logic';
import * as store from '@tloncorp/shared/store';
import { Button, ConfirmDialog, LoadingSpinner, Text } from '@tloncorp/ui';
import { setBadgeCountAsync } from 'expo-notifications';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  FlatList,
  Image,
  RefreshControl,
  StyleProp,
  ViewStyle,
} from 'react-native';
import { View, XStack, isWeb, useStyle } from 'tamagui';

import { useIsDarkMode } from '../../../hooks/useDarkMode';
import { useTopLevelTabBarContentInset } from '../../../navigation/useTopLevelTabBarContentInset';
import { NavigationProvider } from '../../contexts/navigation';
import { GroupPreviewAction, GroupPreviewSheet } from '../GroupPreviewSheet';
import { PersonalInviteSheet } from '../PersonalInviteSheet';
import { ScreenHeader } from '../ScreenHeader';
import type { ScreenHeaderAction } from '../ScreenHeader';
import { ActivityListItem } from './ActivityListItem';
import { ActivityTabs } from './ActivityTabs';

const logger = createDevLogger('ActivityScreenView', false);

export function ActivityScreenView({
  isFocused,
  goToChannel,
  goToThread,
  goToGroup,
  goToUserProfile,
  onGroupAction,
  bucketFetchers,
  refresh,
  subtitle,
  loadingSubtitle,
  onNavigateToContacts,
  onInviteFriends,
  scrollRef,
}: {
  isFocused: boolean;
  goToChannel: (channel: db.Channel, selectedPostId?: string) => void;
  goToThread: (post: db.Post) => void;
  goToGroup: (group: db.Group) => void;
  goToUserProfile: (userId: string) => void;
  onGroupAction: (action: GroupPreviewAction, group: db.Group) => void;
  bucketFetchers: store.BucketFetchers;
  refresh: () => Promise<void>;
  subtitle?: string;
  loadingSubtitle?: string | null;
  onNavigateToContacts?: () => void;
  onInviteFriends?: () => void;
  scrollRef?: React.RefObject<FlatList | null>;
}) {
  const { data: activitySeenMarker } = store.useActivitySeenMarker();
  const [activeTab, setActiveTab] = useState<db.ActivityBucket>('all');
  const currentFetcher = bucketFetchers[activeTab];

  const { data: allTabsAreEmpty } = store.useActivityIsEmpty();
  // keep track of the newest timestamp. If focused and newest timestamp is
  // greater than the seen marker, advance the seen marker
  const newestTimestamp = useMemo(() => {
    return (
      bucketFetchers.all.activity[0]?.newest.timestamp ?? activitySeenMarker
    );
  }, [activitySeenMarker, bucketFetchers.all.activity]);

  const moveSeenMarker = useCallback(() => {
    setTimeout(() => {
      store.advanceActivitySeenMarker(newestTimestamp);
    }, 1000);
  }, [newestTimestamp]);

  useEffect(() => {
    if (
      isFocused &&
      activitySeenMarker !== null &&
      activitySeenMarker !== undefined &&
      newestTimestamp > activitySeenMarker
    ) {
      moveSeenMarker();
    }
  }, [moveSeenMarker, newestTimestamp, isFocused, activitySeenMarker]);

  const handlePressEvent = useCallback(
    async (event: db.ActivityEvent) => {
      switch (event.type) {
        case 'flag-post':
        case 'post':
          if (event.channel) {
            logger.trackEvent(AnalyticsEvent.ActionSelectActivityEvent, {
              ...logic.getModelAnalytics({ channel: event.channel }),
              type: 'channelPost',
            });
            if (event.postId) {
              goToChannel(event.channel, event.postId);
            } else {
              goToChannel(event.channel);
            }
          } else if (event.channelId) {
            const channel = await db.getChannel({ id: event.channelId });
            if (channel) {
              logger.trackEvent(AnalyticsEvent.ActionSelectActivityEvent, {
                ...logic.getModelAnalytics({ channel }),
                type: 'channelPost',
              });
              goToChannel(channel, event.postId!);
            }
          } else {
            console.warn('No channel found for post', event);
          }
          break;
        case 'flag-reply':
        case 'reply':
          logger.trackEvent(AnalyticsEvent.ActionSelectActivityEvent, {
            type: 'channelThread',
          });
          if (event.parent) {
            goToThread(event.parent);
          } else if (event.parentId) {
            const parentPost = db.assembleParentPostFromActivityEvent(event);
            goToThread(parentPost);
          } else {
            console.warn('No parent found for reply', event);
          }
          break;
        case 'react':
          // navigate to the reacted-to content: the thread for a react on a
          // reply, otherwise the channel focused on the reacted post
          if (event.parent) {
            logger.trackEvent(AnalyticsEvent.ActionSelectActivityEvent, {
              type: 'reaction',
            });
            goToThread(event.parent);
          } else if (event.parentId) {
            logger.trackEvent(AnalyticsEvent.ActionSelectActivityEvent, {
              type: 'reaction',
            });
            goToThread(db.assembleParentPostFromActivityEvent(event));
          } else if (event.channel) {
            logger.trackEvent(AnalyticsEvent.ActionSelectActivityEvent, {
              ...logic.getModelAnalytics({ channel: event.channel }),
              type: 'reaction',
            });
            if (event.postId) {
              goToChannel(event.channel, event.postId);
            } else {
              goToChannel(event.channel);
            }
          } else if (event.channelId) {
            const channel = await db.getChannel({ id: event.channelId });
            if (channel) {
              logger.trackEvent(AnalyticsEvent.ActionSelectActivityEvent, {
                ...logic.getModelAnalytics({ channel }),
                type: 'reaction',
              });
              goToChannel(channel, event.postId ?? undefined);
            } else {
              console.warn('No channel found for react', event);
            }
          } else {
            console.warn('No target found for react', event);
          }
          break;
        case 'group-ask':
          if (event.group) {
            logger.trackEvent(AnalyticsEvent.ActionSelectActivityEvent, {
              ...logic.getModelAnalytics({ group: event.group }),
              type: 'groupInvite',
            });
            goToGroup(event.group);
          } else {
            console.warn('No group found for group-ask', event);
          }
          break;
        case 'contact':
          if (event.contactUserId) {
            logger.trackEvent(AnalyticsEvent.ActionSelectActivityEvent, {
              type: 'profileUpdate',
            });
            goToUserProfile(event.contactUserId);
          }
          break;
        case 'note-create':
        case 'note-edit': {
          // open the notebook channel on the specific note (the note id
          // rides postId; the notes collection consumes selectedPostId)
          const channel =
            event.channel ??
            (event.channelId
              ? await db.getChannel({ id: event.channelId })
              : null);
          if (channel) {
            logger.trackEvent(AnalyticsEvent.ActionSelectActivityEvent, {
              ...logic.getModelAnalytics({ channel }),
              type: 'notebookNote',
            });
            goToChannel(channel, event.postId ?? undefined);
          } else {
            console.warn('No channel found for note event', event);
          }
          break;
        }
        default:
          break;
      }
    },
    [goToChannel, goToThread, goToGroup, goToUserProfile]
  );

  const events = useMemo(
    () => currentFetcher.activity,
    [currentFetcher.activity]
  );

  const handleTabPress = useCallback(
    (tab: db.ActivityBucket) => {
      if (tab !== activeTab) {
        trackEvent(AnalyticsEvent.ActivityFilterSelected, {
          tab,
        });
        setActiveTab(tab);
      }
    },
    [activeTab]
  );

  const currentTabIsEmpty = useMemo(() => {
    return (
      events.length === 0 &&
      (bucketFetchers.all.activity.length ||
        bucketFetchers.mentions.activity.length ||
        bucketFetchers.replies.activity.length)
    );
  }, [
    bucketFetchers.all.activity.length,
    bucketFetchers.mentions.activity.length,
    bucketFetchers.replies.activity.length,
    events.length,
  ]);

  // With most of a page hidden, there may be no list to scroll. Continue
  // from the unfiltered cursor until the visible tab can paginate normally.
  const shortPage = events.length <= 10;
  const { canFillFilteredPage, fetchMoreActivity } = currentFetcher;
  useEffect(() => {
    if (isFocused && shortPage && canFillFilteredPage) {
      fetchMoreActivity();
    }
  }, [isFocused, shortPage, canFillFilteredPage, fetchMoreActivity]);

  const handleEndReached = useCallback(() => {
    if (!shortPage && currentFetcher.canFetchMoreActivity) {
      currentFetcher.fetchMoreActivity();
    }
  }, [currentFetcher, shortPage]);

  const [refreshing, setRefreshing] = React.useState(false);
  const onRefresh = React.useCallback(async () => {
    setRefreshing(true);
    await refresh();
    setRefreshing(false);
  }, [refresh]);

  return (
    <ActivityScreenContent
      activeTab={activeTab}
      onPressTab={handleTabPress}
      onPressEvent={handlePressEvent}
      onEndReached={handleEndReached}
      events={events}
      isFetching={currentFetcher.isFetching}
      allTabsAreEmpty={!!allTabsAreEmpty}
      currentTabIsEmpty={!!currentTabIsEmpty}
      isRefreshing={refreshing}
      onRefreshTriggered={onRefresh}
      seenMarker={activitySeenMarker ?? Date.now()}
      onGroupAction={onGroupAction}
      onPressChannelRef={goToChannel}
      subtitle={subtitle}
      loadingSubtitle={loadingSubtitle}
      onNavigateToContacts={onNavigateToContacts}
      onInviteFriends={onInviteFriends}
      scrollRef={scrollRef}
    />
  );
}

export function ActivityScreenContent({
  activeTab,
  events,
  isFetching,
  allTabsAreEmpty,
  currentTabIsEmpty,
  isRefreshing,
  onPressTab,
  onPressEvent,
  onEndReached,
  onRefreshTriggered,
  onGroupAction,
  onPressChannelRef,
  seenMarker,
  subtitle,
  loadingSubtitle,
  onNavigateToContacts,
  onInviteFriends,
  scrollRef,
}: {
  activeTab: db.ActivityBucket;
  onPressTab: (tab: db.ActivityBucket) => void;
  onPressEvent: (event: db.ActivityEvent) => void;
  onEndReached: () => void;
  events: logic.SourceActivityEvents[];
  isFetching: boolean;
  allTabsAreEmpty: boolean;
  currentTabIsEmpty: boolean;
  isRefreshing: boolean;
  onRefreshTriggered: () => void;
  seenMarker: number;
  onGroupAction: (action: GroupPreviewAction, group: db.Group) => void;
  onPressChannelRef?: (channel: db.Channel) => void;
  subtitle?: string;
  loadingSubtitle?: string | null;
  onNavigateToContacts?: () => void;
  onInviteFriends?: () => void;
  scrollRef?: React.RefObject<FlatList | null>;
}) {
  const bottomContentInset = useTopLevelTabBarContentInset();
  const [selectedGroup, setSelectedGroup] = useState<db.Group | null>(null);
  const [personalInviteOpen, setPersonalInviteOpen] = useState(false);
  const [markAllReadConfirmationOpen, setMarkAllReadConfirmationOpen] =
    useState(false);

  const handleGroupAction = useCallback(
    (action: GroupPreviewAction, group: db.Group) => {
      setSelectedGroup(null);
      setTimeout(() => {
        onGroupAction(action, group);
      }, 100);
    },
    [onGroupAction]
  );

  const markAllRead = useCallback(async () => {
    console.log('Marking all activity as read');
    if (!isWeb) {
      await setBadgeCountAsync(0);
    }
    await store.markAllRead();
    trackEvent(AnalyticsEvent.ActivityMarkedAllRead);
  }, []);

  const requestMarkAllRead = useCallback(() => {
    setMarkAllReadConfirmationOpen(true);
  }, []);

  const activityHeaderActions = useMemo<ScreenHeaderAction[]>(
    () => [
      {
        id: 'activity-options',
        icon: 'Overflow',
        label: 'Activity options',
        items: [
          {
            id: 'mark-all-read',
            label: 'Mark all as read',
            onPress: requestMarkAllRead,
          },
        ],
      },
    ],
    [requestMarkAllRead]
  );

  const handleInviteFriends = useCallback(() => {
    setPersonalInviteOpen(false);
    if (onInviteFriends) {
      setTimeout(() => {
        onInviteFriends();
      }, 200);
    }
  }, [onInviteFriends]);

  const keyExtractor = useCallback((item: logic.SourceActivityEvents) => {
    return `${item.newest.id}/${item.sourceId}/${item.newest.bucketId}/${item.all.length}`;
  }, []);

  const renderItem = useCallback(
    ({ item }: { item: logic.SourceActivityEvents }) => {
      return (
        <ActivityListItem
          sourceActivity={item}
          onPress={onPressEvent}
          seenMarker={seenMarker}
        />
      );
    },
    [onPressEvent, seenMarker]
  );

  const containerStyle = useStyle({
    padding: '$l',
    gap: '$l',
  }) as StyleProp<ViewStyle>;
  const nativeTabInsetStyle = { paddingBottom: bottomContentInset };

  return (
    <NavigationProvider
      onPressGroupRef={setSelectedGroup}
      onPressChannelRef={onPressChannelRef}
    >
      <View flex={1}>
        <ScreenHeader
          title="Activity"
          subtitle={subtitle}
          loadingSubtitle={loadingSubtitle}
          rightActions={activityHeaderActions}
          placement="navigation"
        />
        {allTabsAreEmpty ? (
          <ActivityEmptyState
            onInviteFriends={() => setPersonalInviteOpen(true)}
            onNavigateToContacts={onNavigateToContacts}
          />
        ) : (
          <>
            <ActivityTabs activeTab={activeTab} onTabPress={onPressTab} />
            {currentTabIsEmpty ? (
              <XStack flex={1} justifyContent="center" paddingTop="$6xl">
                <Text fontSize="$l" color="$tertiaryText">
                  No activity
                </Text>
              </XStack>
            ) : (
              <FlatList
                ref={scrollRef}
                data={events}
                renderItem={renderItem}
                keyExtractor={keyExtractor}
                contentContainerStyle={[containerStyle, nativeTabInsetStyle]}
                onEndReached={onEndReached}
                ListFooterComponent={
                  isFetching ? <LoadingSpinner /> : undefined
                }
                refreshControl={
                  <RefreshControl
                    refreshing={isRefreshing}
                    onRefresh={onRefreshTriggered}
                  />
                }
              />
            )}
          </>
        )}
        <GroupPreviewSheet
          open={!!selectedGroup}
          onOpenChange={() => setSelectedGroup(null)}
          group={selectedGroup ?? undefined}
          onActionComplete={handleGroupAction}
        />
        <PersonalInviteSheet
          open={personalInviteOpen}
          onOpenChange={setPersonalInviteOpen}
          onPressInviteFriends={handleInviteFriends}
        />
        <ConfirmDialog
          open={markAllReadConfirmationOpen}
          onOpenChange={setMarkAllReadConfirmationOpen}
          title="Mark all as read"
          description="Are you sure you want to mark all conversations and notifications as read?"
          confirmText="Mark all read"
          onConfirm={markAllRead}
        />
      </View>
    </NavigationProvider>
  );
}

export function ActivityEmptyState({
  onInviteFriends,
  onNavigateToContacts,
}: {
  onInviteFriends: () => void;
  onNavigateToContacts?: () => void;
}) {
  const isDark = useIsDarkMode();

  const blocksImage = isDark
    ? isWeb
      ? `./blocks-dark.png`
      : require(`../../assets/raster/blocks-dark.png`)
    : isWeb
      ? `./blocks.png`
      : require(`../../assets/raster/blocks.png`);

  return (
    <View
      flex={1}
      justifyContent="center"
      alignItems="center"
      padding="$xl"
      gap="$2xl"
    >
      <Image
        style={{ width: 130, height: 130 }}
        resizeMode="contain"
        source={blocksImage}
      />
      <Text
        size="$label/m"
        color="$tertiaryText"
        textAlign="center"
        maxWidth={350}
        paddingBottom={'$m'}
      >
        There is no activity... yet.{'\n'}Invite some of your contacts to
        {'\n'}
        Sato to get started.
      </Text>
      <View gap="$s" width="100%" maxWidth={300}>
        <Button label="Invite Friends" onPress={onInviteFriends} />
        {onNavigateToContacts && (
          <Button label="View Contacts" onPress={onNavigateToContacts} />
        )}
      </View>
    </View>
  );
}
