import { useIsFocused } from '@react-navigation/native';
import { AnalyticsEvent, createDevLogger } from '@tloncorp/shared';
import * as db from '@tloncorp/shared/db';
import * as store from '@tloncorp/shared/store';
import { HEADER_HEIGHT, Text } from '@tloncorp/ui';
import {
  memo,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import type { TamaguiWebElement } from 'tamagui';

import { TLON_EMPLOYEE_GROUP } from '../../constants';
import { ChatList } from '../../features/chat-list/ChatList';
import { ChatListFilterTabs } from '../../features/chat-list/ChatListFilterTabs';
import { WorkspaceRail } from '../../features/chat-list/WorkspaceRail';
import { CreateChatSheet } from '../../features/top/CreateChatSheet';
import {
  getGroupInviteSheetState,
  isGroupInviteReady,
} from '../../features/top/groupInvitePreview';
import { useChatSettingsNavigation } from '../../hooks/useChatSettingsNavigation';
import { useChatListFilters } from '../../hooks/useChatListFilters';
import { useFilteredChats } from '../../hooks/useFilteredChats';
import { useGroupActions } from '../../hooks/useGroupActions';
import { useInviteParam } from '../../hooks/useInviteParam';
import { useMarkInvitesRead } from '../../hooks/useMarkInvitesRead';
import { useRenderCount } from '../../hooks/useRenderCount';
import { useResolvedChats } from '../../hooks/useResolvedChats';
import { useShowWebSplashModal } from '../../hooks/useShowWebSplashModal';
import { useSyncStatus } from '../../hooks/useSyncStatus';
import {
  ChatOptionsProvider,
  DESKTOP_SIDEBAR_WIDTH,
  DESKTOP_WORKSPACE_RAIL_WIDTH,
  GroupPreviewAction,
  GroupPreviewSheet,
  InviteUsersSheet,
  MobileAppPromoBanner,
  NavigationProvider,
  ScreenHeader,
  View,
  XStack,
} from '../../ui';
import { SplashModal } from '../../ui/components/Wayfinding/SplashModal';
import { identifyTlonEmployee } from '../../utils/posthog';
import { useOpenUniversalSearch, useRootNavigation } from '../utils';
import {
  getSidebarSlide,
  slideStyle,
  slideWidth,
  usePresentUntilClosed,
} from './sidebarSlide';
import { DesktopTitleBarContext } from './titleBar';

const logger = createDevLogger('HomeSidebar', false);

interface Props {
  previewGroupId?: string;
  previewGroupFromInviteNotification?: boolean;
  focusedChannelId?: string;
  focusedGroupId?: string;
  /** The whole list, rather than the rail of workspace icons. */
  showsList: boolean;
  /** Shows the list over the given workspace, or over none. */
  onReopenList: (groupId: string | null) => void;
  slideMs: number;
}

export const HomeSidebar = memo(
  ({
    previewGroupId,
    previewGroupFromInviteNotification,
    focusedChannelId,
    focusedGroupId,
    showsList,
    onReopenList,
    slideMs,
  }: Props) => {
    const [inviteSheetGroup, setInviteSheetGroup] = useState<string | null>();

    const [selectedGroupId, setSelectedGroupId] = useState<string | null>(
      previewGroupId ?? null
    );
    const [inviteNotificationGroupId, setInviteNotificationGroupId] = useState<
      string | null
    >(previewGroupFromInviteNotification ? (previewGroupId ?? null) : null);
    const [waitElapsedForGroupId, setWaitElapsedForGroupId] = useState<
      string | null
    >(null);
    const { data: selectedGroup } = store.useGroup({
      id: selectedGroupId ?? '',
    });
    const openSearch = useOpenUniversalSearch();
    const showSplash = useShowWebSplashModal();

    const { data: chats } = store.useCurrentChats();
    const { performGroupAction } = useGroupActions();

    const connStatus = store.useConnectionStatus();
    const session = store.useCurrentSession();

    const initSyncSettled =
      session?.phase === 'low' || session?.phase === 'ready';
    const syncReadyForInvite = connStatus === 'Connected' && initSyncSettled;
    const awaitingInviteGroupId =
      syncReadyForInvite &&
      selectedGroupId != null &&
      selectedGroupId === inviteNotificationGroupId &&
      !isGroupInviteReady(selectedGroup)
        ? selectedGroupId
        : null;

    useEffect(() => {
      if (awaitingInviteGroupId == null) {
        return;
      }
      const groupId = awaitingInviteGroupId;
      const timeout = setTimeout(
        () => setWaitElapsedForGroupId(groupId),
        15_000
      );
      return () => clearTimeout(timeout);
    }, [awaitingInviteGroupId]);

    const {
      sheetOpen: groupPreviewSheetOpen,
      sheetGroup: groupPreviewSheetGroup,
      shouldCloseUnresolved: groupInviteUnresolved,
    } = getGroupInviteSheetState({
      selectedGroupId,
      selectedGroup,
      inviteNotificationGroupId,
      waitElapsedForGroupId,
    });

    useEffect(() => {
      if (groupInviteUnresolved) {
        logger.trackEvent(AnalyticsEvent.ErrorPushNotifNavigate, {
          context: 'group invite preview never resolved',
        });
        setSelectedGroupId(null);
        setInviteNotificationGroupId(null);
        setWaitElapsedForGroupId(null);
      }
    }, [groupInviteUnresolved]);

    const noChats = useMemo(
      () =>
        chats?.pinned.length === 0 &&
        chats?.unpinned.length === 0 &&
        chats?.pending.length === 0,
      [chats]
    );

    /* Log an error if this screen takes more than 30 seconds to resolve to "Connected" */
    const connectionTimeout = useRef<ReturnType<typeof setTimeout> | null>(
      null
    );
    const connectionAttempts = useRef(0);

    useEffect(() => {
      const checkConnection = () => {
        if (connStatus === 'Connected') {
          if (connectionTimeout.current) {
            clearTimeout(connectionTimeout.current);
          }
          connectionAttempts.current = 0;
        } else {
          connectionAttempts.current += 1;
          if (connectionAttempts.current >= 10) {
            logger.error('Connection not established within 10 seconds');
            if (connectionTimeout.current) {
              clearTimeout(connectionTimeout.current);
            }
          } else {
            connectionTimeout.current = setTimeout(checkConnection, 1000);
          }
        }
      };

      checkConnection();

      return () => {
        if (connectionTimeout.current) {
          clearTimeout(connectionTimeout.current);
        }
      };
    }, [connStatus]);

    const resolvedChats = useResolvedChats(chats);
    const { navigateToGroup, navigateToChannel } = useRootNavigation();

    const [isHovered, setIsHovered] = useState(false);
    const titleBar = useContext(DesktopTitleBarContext);
    // Hovering the rail's button slides the list out over the workspace;
    // pressing it makes room for the list instead.
    const isPeeking = isHovered && !showsList;
    const isListOut = showsList || isPeeking;
    const createChatButton = useRef<TamaguiWebElement>(null);
    const onPressChat = useCallback(
      async (item: db.Chat) => {
        if (!item.isPending) {
          onReopenList(null);
          setIsHovered(false);
        }
        if (item.type === 'group') {
          if (item.isPending) {
            setSelectedGroupId(item.id);
            setInviteNotificationGroupId(null);
            setWaitElapsedForGroupId(null);
          } else {
            navigateToGroup(item.group.id);
          }
        } else {
          navigateToChannel(item.channel);
        }
      },
      [navigateToGroup, navigateToChannel, onReopenList]
    );

    useEffect(() => {
      if (previewGroupId) {
        setSelectedGroupId(previewGroupId);
        setInviteNotificationGroupId(
          previewGroupFromInviteNotification ? previewGroupId : null
        );
      }
    }, [previewGroupId, previewGroupFromInviteNotification]);

    const handleGroupPreviewSheetOpenChange = useCallback((open: boolean) => {
      if (!open) {
        setSelectedGroupId(null);
        setInviteNotificationGroupId(null);
        setWaitElapsedForGroupId(null);
      }
    }, []);

    const handleInviteSheetOpenChange = useCallback((open: boolean) => {
      if (!open) {
        setInviteSheetGroup(null);
      }
    }, []);

    const { subtitle: syncSubtitle, loadingSubtitle: syncLoadingSubtitle } =
      useSyncStatus();
    const loadingSubtitle = useMemo(() => {
      if (syncLoadingSubtitle) {
        return syncLoadingSubtitle;
      }
      return chats ? null : 'Loading...';
    }, [syncLoadingSubtitle, chats]);

    const isTlonEmployee = useMemo(() => {
      const allChats = [...resolvedChats.pinned, ...resolvedChats.unpinned];
      return !!allChats.find(
        (chat) => chat.type === 'group' && chat.group.id === TLON_EMPLOYEE_GROUP
      );
    }, [resolvedChats.pinned, resolvedChats.unpinned]);

    useEffect(() => {
      if (isTlonEmployee && TLON_EMPLOYEE_GROUP !== '') {
        identifyTlonEmployee();
      }
    }, [isTlonEmployee]);

    const handleGroupAction = useCallback(
      (action: GroupPreviewAction, group: db.Group) => {
        performGroupAction(action, group);
        setSelectedGroupId(null);
        setInviteNotificationGroupId(null);
        setWaitElapsedForGroupId(null);
      },
      [performGroupAction]
    );

    const handleSearch = useCallback(() => {
      logger.trackEvent(AnalyticsEvent.HomeSearchOpened, { tab: 'home' });
      openSearch({});
    }, [openSearch]);

    const handlePressInvite = useCallback((groupId: string) => {
      setInviteSheetGroup(groupId);
    }, []);

    const filterTabs = useChatListFilters({
      chats: resolvedChats,
      loaded: !!chats,
    });
    const displayData = useFilteredChats({
      ...resolvedChats,
      searchQuery: '',
      activeTab: 'home',
      listFilter: filterTabs.activeFilter,
    });

    const isFocused = useIsFocused();
    useMarkInvitesRead({ displayData, isVisible: isFocused && isListOut });

    const setWorkspaceSidebar = titleBar?.setWorkspaceSidebar;
    useEffect(() => {
      if (!setWorkspaceSidebar || !isFocused || !focusedGroupId) return;
      setWorkspaceSidebar({
        expanded: showsList,
        toggle: () => onReopenList(showsList ? null : focusedGroupId),
      });
      return () => setWorkspaceSidebar(null);
    }, [
      focusedGroupId,
      isFocused,
      onReopenList,
      setWorkspaceSidebar,
      showsList,
    ]);

    // The rail has no filter tabs to show why a workspace is missing.
    const railData = useFilteredChats({
      ...resolvedChats,
      searchQuery: '',
      activeTab: 'home',
    });

    const slide = getSidebarSlide(slideMs, !showsList);
    const isListMounted = usePresentUntilClosed(isListOut, slide);
    const isRailMounted = usePresentUntilClosed(!isListOut, slide);

    useInviteParam();

    useRenderCount('HomeSidebar');

    return (
      <ChatOptionsProvider
        listChats={resolvedChats}
        {...useChatSettingsNavigation()}
        onPressInvite={handlePressInvite}
      >
        <NavigationProvider
          focusedChannelId={focusedChannelId}
          focusedGroupId={focusedGroupId}
        >
          <View
            userSelect="none"
            position="absolute"
            top={0}
            bottom={0}
            left={0}
            width={
              isListOut ? DESKTOP_SIDEBAR_WIDTH : DESKTOP_WORKSPACE_RAIL_WIDTH
            }
            backgroundColor="$background"
            {...(isPeeking && {
              shadowColor: '$black',
              shadowOpacity: 0.05,
              shadowRadius: 10,
              shadowOffset: { width: 2, height: 0 },
            })}
            style={slideWidth(slide)}
            onMouseLeave={() => setIsHovered(false)}
          >
            {/* The list and the rail are one strip that slides under the
                sidebar's edge: as one leaves, the other follows it in. */}
            <XStack
              position="absolute"
              top={0}
              bottom={0}
              // Keeps the list header's own zIndex below the button.
              zIndex={0}
              left={isListOut ? 0 : -DESKTOP_SIDEBAR_WIDTH}
              style={slideStyle('left', slide)}
            >
              <View width={DESKTOP_SIDEBAR_WIDTH}>
                {isListMounted ? (
                  <>
                    <ScreenHeader
                      title="Workspaces"
                      subtitle={syncSubtitle}
                      loadingSubtitle={loadingSubtitle}
                      showSubtitle={true}
                      testID="HomeSidebarHeader"
                      rightControls={
                        !titleBar && (
                          <>
                            <ScreenHeader.IconButton
                              testID="HomeSearchTrigger"
                              aria-label="Search chats"
                              type="Search"
                              onPress={handleSearch}
                            />
                            <CreateChatSheet
                              trigger={
                                <ScreenHeader.IconButton
                                  ref={createChatButton}
                                  type="Add"
                                  aria-label="Start a conversation"
                                />
                              }
                            />
                          </>
                        )
                      }
                    />
                    <View flex={1}>
                      {chats && noChats ? (
                        <View
                          padding="$xl"
                          margin="$xl"
                          borderRadius="$m"
                          backgroundColor="$positiveBackground"
                          justifyContent="center"
                        >
                          <Text fontSize="$l">Welcome to Sato</Text>
                          <Text fontSize="$s" marginTop="$m">
                            This is Sato, an app for messaging friends and
                            constructing communities.
                          </Text>
                          <Text fontSize="$s" marginTop="$m">
                            To get started, click the &quot;
                            <Text fontWeight="$xl" fontSize="$l">
                              +
                            </Text>
                            &quot; button above to create a new chat.
                          </Text>
                        </View>
                      ) : (
                        <>
                          <ChatListFilterTabs {...filterTabs} />
                          <ChatList
                            data={displayData}
                            allPinnedChats={resolvedChats.pinned}
                            onPressItem={onPressChat}
                            disableScrollAnchoring
                            scrollerTestID="HomeSidebarChatScroller"
                          />
                        </>
                      )}
                    </View>
                    <MobileAppPromoBanner
                      onDismiss={() =>
                        (
                          titleBar?.createChatButton ?? createChatButton
                        ).current?.focus()
                      }
                    />
                  </>
                ) : null}
              </View>
              <View width={DESKTOP_WORKSPACE_RAIL_WIDTH}>
                {isRailMounted ? (
                  <WorkspaceRail
                    hasHeader={!titleBar}
                    sections={railData}
                    onPressItem={onPressChat}
                  />
                ) : null}
              </View>
            </XStack>
            {/* Over the strip, so that it stays put under the pointer. The
                desktop title bar has its own sidebar button. */}
            {focusedGroupId && !titleBar ? (
              <View
                position="absolute"
                top={0}
                left={0}
                width={DESKTOP_WORKSPACE_RAIL_WIDTH}
                height={HEADER_HEIGHT}
                zIndex={1}
                alignItems="center"
                justifyContent="center"
                pointerEvents="box-none"
              >
                <View onMouseEnter={() => setIsHovered(true)}>
                  <ScreenHeader.IconButton
                    type="LeftSidebar"
                    aria-label={
                      showsList ? 'Hide workspaces' : 'Show workspaces'
                    }
                    onPress={() => {
                      onReopenList(showsList ? null : focusedGroupId);
                      setIsHovered(false);
                    }}
                    testID="WorkspaceListToggle"
                  />
                </View>
              </View>
            ) : null}
            <View
              position="absolute"
              top={0}
              bottom={0}
              right={0}
              width={1}
              zIndex={1}
              backgroundColor="$border"
              pointerEvents="none"
            />
            <GroupPreviewSheet
              open={groupPreviewSheetOpen}
              onOpenChange={handleGroupPreviewSheetOpenChange}
              group={groupPreviewSheetGroup}
              onActionComplete={handleGroupAction}
            />
            <InviteUsersSheet
              open={inviteSheetGroup !== null}
              onOpenChange={handleInviteSheetOpenChange}
              onInviteComplete={() => setInviteSheetGroup(null)}
              groupId={inviteSheetGroup ?? undefined}
            />
            {showSplash && <SplashModal open setOpen={() => {}} />}
          </View>
        </NavigationProvider>
      </ChatOptionsProvider>
    );
  }
);

HomeSidebar.displayName = 'HomeSidebar';
