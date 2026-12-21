import {
  DrawerContentComponentProps,
  createDrawerNavigator,
} from '@react-navigation/drawer';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { NavigationState } from '@react-navigation/routers';
import { isEqual } from 'lodash';
import { memo, useEffect } from 'react';
import { getVariableValue, useTheme } from 'tamagui';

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
import { DESKTOP_SIDEBAR_WIDTH, useGlobalSearch } from '../../ui';
import { getDesktopGroupInvitePreviewProps } from '../routeHelpers';
import { DesktopChannelStackParamList, HomeDrawerParamList } from '../types';
import { mediaViewerScreenOptions } from '../utils';
import { HomeSidebar } from './HomeSidebar';

const HomeDrawer = createDrawerNavigator<HomeDrawerParamList>();

export const HomeNavigator = () => {
  const theme = useTheme();
  const { setLastOpenTab } = useGlobalSearch();
  const backgroundColor = getVariableValue(theme.background);
  const borderColor = getVariableValue(theme.border);

  useEffect(() => {
    setLastOpenTab('Home');
  }, [setLastOpenTab]);

  return (
    <HomeDrawer.Navigator
      drawerContent={(props) => <DrawerContent {...props} />}
      initialRouteName="ChatList"
      screenOptions={() => {
        return {
          drawerType: 'permanent',
          headerShown: false,
          drawerStyle: {
            width: DESKTOP_SIDEBAR_WIDTH,
            backgroundColor,
            borderRightColor: borderColor,
          },
        };
      }}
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

const DrawerContent = memo((props: DrawerContentComponentProps) => {
  const state = props.state as NavigationState<HomeDrawerParamList>;
  const focusedRoute = state.routes[props.state.index];
  const focusedRouteParams = focusedRoute.params;
  const groupInvitePreviewProps =
    getDesktopGroupInvitePreviewProps(focusedRouteParams);
  // @ts-expect-error - nested params is not in the type
  const nestedFocusedRouteParams = focusedRouteParams?.params;
  if (
    focusedRouteParams &&
    'groupId' in focusedRouteParams &&
    focusedRouteParams.groupId
  ) {
    if ('channelId' in focusedRouteParams) {
      return (
        <GroupChannelsScreenContent
          groupId={focusedRouteParams.groupId}
          focusedChannelId={focusedRouteParams.channelId}
        />
      );
    }
    return <GroupChannelsScreenContent groupId={focusedRouteParams.groupId} />;
  } else if (
    focusedRouteParams &&
    nestedFocusedRouteParams &&
    'groupId' in nestedFocusedRouteParams
  ) {
    if ('channelId' in nestedFocusedRouteParams) {
      return (
        <GroupChannelsScreenContent
          groupId={nestedFocusedRouteParams.groupId}
          focusedChannelId={nestedFocusedRouteParams.channelId}
        />
      );
    }
    return (
      <GroupChannelsScreenContent groupId={nestedFocusedRouteParams.groupId} />
    );
  } else if (
    focusedRouteParams &&
    focusedRoute.name === 'ChatDetails' &&
    'chatId' in focusedRouteParams &&
    'chatType' in focusedRouteParams
  ) {
    if (focusedRouteParams.chatType === 'channel') {
      // If groupId is provided, show the group's channel list in the sidebar
      if ('groupId' in focusedRouteParams && focusedRouteParams.groupId) {
        return (
          <GroupChannelsScreenContent
            groupId={focusedRouteParams.groupId as string}
            focusedChannelId={focusedRouteParams.chatId as string}
          />
        );
      }
      return (
        <HomeSidebar focusedChannelId={focusedRouteParams.chatId as string} />
      );
    } else if (focusedRouteParams.chatType === 'group') {
      return <GroupChannelsScreenContent groupId={focusedRouteParams.chatId} />;
    }
  } else if (focusedRoute.params && 'channelId' in focusedRoute.params) {
    return <HomeSidebar focusedChannelId={focusedRoute.params.channelId} />;
  } else if (groupInvitePreviewProps) {
    return <HomeSidebar {...groupInvitePreviewProps} />;
  } else {
    return <HomeSidebar />;
  }
}, isEqual);

DrawerContent.displayName = 'HomeSidebarDrawerContent';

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
