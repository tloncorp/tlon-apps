import {
  DrawerContentComponentProps,
  createDrawerNavigator,
} from '@react-navigation/drawer';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { isEqual } from 'lodash';
import { memo, useCallback, useEffect, useState } from 'react';
import type { ViewStyle } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import {
  View,
  XStack,
  getVariableValue,
  useTheme,
  useWindowDimensions,
} from 'tamagui';

import { ChannelMembersScreen } from '../../features/channels/ChannelMembersScreen';
import { ChannelMetaScreen } from '../../features/channels/ChannelMetaScreen';
import { EditProfileScreen } from '../../features/settings/EditProfileScreen';
import ChannelScreen from '../../features/top/ChannelScreen';
import { UniversalSearchScreen } from '../../features/top/UniversalSearchScreen';
import ChannelSearchScreen from '../../features/top/ChannelSearchScreen';
import { ChatDetailsScreen } from '../../features/top/ChatDetailsScreen';
import { ChatVolumeScreen } from '../../features/top/ChatVolumeScreen';
import { HomeEmptyState } from '../../features/top/DesktopEmptyStates';
import { GroupChannelsScreenContent } from '../../features/top/GroupChannelsScreen';
import MediaViewerScreen from '../../features/top/MediaViewerScreen';
import { BucketFileScreen } from '../../features/top/BucketFileScreen';
import { BucketFolderScreen } from '../../features/top/BucketFolderScreen';
import { NotesDetailScreen } from '../../features/top/NotesDetailScreen';
import { NotesFolderScreen } from '../../features/top/NotesFolderScreen';
import { NotesSearchScreen } from '../../features/top/NotesSearchScreen';
import PostScreen from '../../features/top/PostScreen';
import { BotPromptFileScreen } from '../../features/settings/BotPromptFileScreen';
import { BotPromptFilesScreen } from '../../features/settings/BotPromptFilesScreen';
import { UserProfileScreen } from '../../features/top/UserProfileScreen';
import { WorkspaceActivityScreen } from '../../features/top/WorkspaceActivityScreen';
import { ScheduledTaskEditorScreen } from '../../features/automations/ScheduledTaskEditorScreen';
import { ScheduledTaskRunScreen } from '../../features/automations/ScheduledTaskRunScreen';
import { ScheduledTaskRunsScreen } from '../../features/automations/ScheduledTaskRunsScreen';
import { ScheduledTasksScreen } from '../../features/automations/ScheduledTasksScreen';
import { GroupSettingsStack } from '../../navigation/GroupSettingsStack';
import {
  DESKTOP_SIDEBAR_WIDTH,
  DESKTOP_TOPLEVEL_SIDEBAR_WIDTH,
  DESKTOP_WORKSPACE_PANEL_WIDTH,
  useGlobalSearch,
} from '../../ui';
import {
  DesktopSidebarsWidthProvider,
  useReopenedChatList,
} from '../../ui/contexts/desktopSidebars';
import {
  getDesktopGroupInvitePreviewProps,
  getHomeRouteFocus,
} from '../routeHelpers';
import { DesktopChannelStackParamList, HomeDrawerParamList } from '../types';
import { mediaViewerScreenOptions } from '../utils';
import { HomeSidebar } from './HomeSidebar';

// The narrowest window that leaves the chat a comfortable column between the
// chat list and the workspace panel.
const BOTH_SIDEBARS_MIN_WINDOW_WIDTH = 1280;
const SIDEBAR_SLIDE_MS = 200;

type HomeRoute = Parameters<typeof getHomeRouteFocus>[0];

/**
 * The sidebars around a Home screen: the chat list on the left, and the open
 * workspace's channels on the right. A workspace closes the list until it is
 * reopened, which in a window with no room for both puts the panel away.
 */
function useHomeSidebars() {
  const { reopenedFor } = useReopenedChatList();
  const fitsBoth =
    useWindowDimensions().width >= BOTH_SIDEBARS_MIN_WINDOW_WIDTH;

  return useCallback(
    (route: HomeRoute) => {
      const { groupId } = getHomeRouteFocus(route);
      const showsList = !groupId || reopenedFor === groupId;
      const showsPanel = !!groupId && (!showsList || fitsBoth);
      return {
        showsList,
        showsPanel,
        width:
          (showsList ? DESKTOP_SIDEBAR_WIDTH : 0) +
          (showsPanel ? DESKTOP_WORKSPACE_PANEL_WIDTH : 0),
      };
    },
    [fitsBoth, reopenedFor]
  );
}

const HomeDrawer = createDrawerNavigator<HomeDrawerParamList>();

export const HomeNavigator = () => {
  const theme = useTheme();
  const { setLastOpenTab } = useGlobalSearch();
  const backgroundColor = getVariableValue(theme.background);
  const slideMs = useReducedMotion() ? 0 : SIDEBAR_SLIDE_MS;
  const getSidebars = useHomeSidebars();

  useEffect(() => {
    setLastOpenTab('Home');
  }, [setLastOpenTab]);

  return (
    <HomeDrawer.Navigator
      drawerContent={(props) => (
        <DrawerContent
          {...props}
          open={getSidebars(props.state.routes[props.state.index]).showsList}
          slideMs={slideMs}
        />
      )}
      initialRouteName="ChatList"
      layout={({ state, children }) => {
        const route = state.routes[state.index];
        return (
          <XStack flex={1}>
            <View flex={1}>{children}</View>
            <WorkspacePanel
              {...getHomeRouteFocus(route)}
              open={getSidebars(route).showsPanel}
              slideMs={slideMs}
            />
          </XStack>
        );
      }}
      screenOptions={({ route }) => {
        return {
          drawerType: 'permanent',
          headerShown: false,
          drawerStyle: {
            width: getSidebars(route).showsList ? DESKTOP_SIDEBAR_WIDTH : 0,
            backgroundColor,
            // DrawerContent draws it, so a closed list leaves no line behind.
            borderRightWidth: 0,
            ...slideWidth(slideMs),
          },
        };
      }}
      screenLayout={({ route, children }) => (
        <DesktopSidebarsWidthProvider
          value={DESKTOP_TOPLEVEL_SIDEBAR_WIDTH + getSidebars(route).width}
        >
          {children}
        </DesktopSidebarsWidthProvider>
      )}
    >
      <HomeDrawer.Screen name="ChatList" component={MainStack} />
      <HomeDrawer.Screen name="GroupChannels" component={Empty} />
      <HomeDrawer.Screen name="Find" component={ChannelStack} />
      <HomeDrawer.Screen name="Channel" component={ChannelStack} />
      <HomeDrawer.Screen name="DM" component={ChannelStack} />
      <HomeDrawer.Screen name="GroupDM" component={ChannelStack} />
      <HomeDrawer.Screen name="ChatVolume" component={ChatVolumeScreen} />
      <HomeDrawer.Screen name="ChatDetails" component={ChatDetailsScreen} />
    </HomeDrawer.Navigator>
  );
};

type SlidingProps = { open: boolean; slideMs: number };

const DrawerContent = memo(
  ({ state, open, slideMs }: DrawerContentComponentProps & SlidingProps) => {
    const focusedRoute = state.routes[state.index];
    const { groupId, channelId } = getHomeRouteFocus(focusedRoute);
    const isMounted = useMountedUntilClosed(open, slideMs);

    return isMounted ? (
      // Held to the right edge, so the list slides out rather than narrowing.
      <View
        position="absolute"
        top={0}
        bottom={0}
        right={0}
        width={DESKTOP_SIDEBAR_WIDTH}
        borderRightWidth={1}
        borderRightColor="$border"
      >
        <HomeSidebar
          focusedGroupId={groupId}
          focusedChannelId={channelId}
          {...getDesktopGroupInvitePreviewProps(focusedRoute.params)}
        />
      </View>
    ) : null;
  },
  isEqual
);

DrawerContent.displayName = 'HomeSidebarDrawerContent';

/** The open workspace's channels and controls, right of its screens. */
const WorkspacePanel = memo(
  ({
    groupId,
    channelId,
    screen,
    open,
    slideMs,
  }: ReturnType<typeof getHomeRouteFocus> & SlidingProps) => (
    <View
      width={open ? DESKTOP_WORKSPACE_PANEL_WIDTH : 0}
      // Its workspace is gone by the time it closes, so it only slides in.
      style={slideWidth(open ? slideMs : 0)}
    >
      {open && groupId ? (
        <View
          flex={1}
          width={DESKTOP_WORKSPACE_PANEL_WIDTH}
          backgroundColor="$background"
          borderLeftWidth={1}
          borderLeftColor="$border"
        >
          <GroupChannelsScreenContent
            groupId={groupId}
            focusedChannelId={channelId}
            focusedScreen={screen}
          />
        </View>
      ) : null}
    </View>
  )
);

WorkspacePanel.displayName = 'WorkspacePanel';

/**
 * A CSS transition: this tree is laid out by the browser. Clipped rather than
 * hidden, as focusing something inside can scroll a hidden overflow.
 */
function slideWidth(durationMs: number) {
  return {
    overflow: 'clip',
    transitionProperty: 'width',
    transitionDuration: `${durationMs}ms`,
    transitionTimingFunction: 'ease-out',
  } as unknown as ViewStyle;
}

/** Whether a sidebar still has something to draw: until it has slid closed. */
function useMountedUntilClosed(open: boolean, slideMs: number) {
  const [isMounted, setIsMounted] = useState(open);
  useEffect(() => {
    if (open) {
      setIsMounted(true);
      return;
    }
    const timer = setTimeout(() => setIsMounted(false), slideMs);
    return () => clearTimeout(timer);
  }, [open, slideMs]);
  return open || isMounted;
}

const MainStackNavigator = createNativeStackNavigator();

function MainStack() {
  return (
    <MainStackNavigator.Navigator
      screenOptions={{
        headerShown: false,
      }}
      initialRouteName="Home"
    >
      <MainStackNavigator.Screen name="Home" component={Empty} />
    </MainStackNavigator.Navigator>
  );
}

const ChannelStackNavigator =
  createNativeStackNavigator<DesktopChannelStackParamList>();

// The Channel/DM/GroupDM routes carry either the channel params directly or a
// nested navigator payload; flatten to the channel params the inner stack needs.
function channelRouteParams(
  params: HomeDrawerParamList['Channel' | 'DM' | 'GroupDM']
) {
  if (params && 'channelId' in params) {
    return params;
  }
  if (
    params &&
    'params' in params &&
    params.params &&
    'channelId' in params.params
  ) {
    return params.params;
  }
  return undefined;
}

function ChannelStack(
  props: NativeStackScreenProps<
    HomeDrawerParamList,
    'Channel' | 'DM' | 'GroupDM' | 'Find'
  >
) {
  const finding = props.route.name === 'Find';
  const channelParams = finding
    ? undefined
    : channelRouteParams(props.route.params);
  // A linked workspace Activity URL carries its workspace on the channel.
  const workspaceActivityParams =
    channelParams && 'groupId' in channelParams && channelParams.groupId
      ? { groupId: channelParams.groupId }
      : undefined;
  const navKey = () => {
    const channelId = String(channelParams?.channelId ?? 'none');
    const selectedPostId =
      channelParams &&
      'selectedPostId' in channelParams &&
      channelParams.selectedPostId
        ? String(channelParams.selectedPostId)
        : '';
    return selectedPostId ? `${channelId}:${selectedPostId}` : channelId;
  };

  return (
    <ChannelStackNavigator.Navigator
      screenOptions={{
        headerShown: false,
      }}
      initialRouteName={finding ? 'UniversalSearch' : 'ChannelRoot'}
    >
      <ChannelStackNavigator.Group navigationKey={navKey()}>
        <ChannelStackNavigator.Screen
          name="UniversalSearch"
          component={UniversalSearchScreen}
        />
        <ChannelStackNavigator.Screen
          name="ChannelRoot"
          component={ChannelScreen}
          initialParams={channelParams}
        />
        <ChannelStackNavigator.Screen
          name="GroupSettings"
          component={GroupSettingsStack}
        />
        <ChannelStackNavigator.Screen
          name="ChannelSearch"
          component={ChannelSearchScreen}
        />
        <ChannelStackNavigator.Screen
          name="WorkspaceActivity"
          component={WorkspaceActivityScreen}
          initialParams={workspaceActivityParams}
        />
        <ChannelStackNavigator.Screen
          name="Post"
          component={PostScreen}
          initialParams={channelParams}
        />
        <ChannelStackNavigator.Screen
          name="NotesDetail"
          component={NotesDetailScreen}
          initialParams={channelParams}
        />
        <ChannelStackNavigator.Screen
          name="NotesFolder"
          component={NotesFolderScreen}
          initialParams={channelParams}
        />
        <ChannelStackNavigator.Screen
          name="NotesSearch"
          component={NotesSearchScreen}
          initialParams={channelParams}
        />
        <ChannelStackNavigator.Screen
          name="BucketFolder"
          component={BucketFolderScreen}
          initialParams={channelParams}
        />
        <ChannelStackNavigator.Screen
          name="BucketFile"
          component={BucketFileScreen}
          initialParams={channelParams}
        />
        <ChannelStackNavigator.Screen
          name="MediaViewer"
          component={MediaViewerScreen}
          options={mediaViewerScreenOptions}
        />
        <ChannelStackNavigator.Screen
          name="UserProfile"
          component={UserProfileScreen}
        />
        <ChannelStackNavigator.Screen
          name="ScheduledTasks"
          component={ScheduledTasksScreen}
        />
        <ChannelStackNavigator.Screen
          name="ScheduledTaskEditor"
          component={ScheduledTaskEditorScreen}
        />
        <ChannelStackNavigator.Screen
          name="ScheduledTaskRuns"
          component={ScheduledTaskRunsScreen}
        />
        <ChannelStackNavigator.Screen
          name="ScheduledTaskRun"
          component={ScheduledTaskRunScreen}
        />
        <ChannelStackNavigator.Screen
          name="BotPromptFiles"
          component={BotPromptFilesScreen}
        />
        <ChannelStackNavigator.Screen
          name="BotPromptFile"
          component={BotPromptFileScreen}
        />
        <ChannelStackNavigator.Screen
          name="EditProfile"
          component={EditProfileScreen}
        />
        <ChannelStackNavigator.Screen
          name="ChannelMembers"
          component={ChannelMembersScreen}
        />
        <ChannelStackNavigator.Screen
          name="ChannelMeta"
          component={ChannelMetaScreen}
        />
      </ChannelStackNavigator.Group>
    </ChannelStackNavigator.Navigator>
  );
}

function Empty() {
  return <HomeEmptyState />;
}
