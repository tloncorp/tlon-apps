import type { DrawerScreenProps } from '@react-navigation/drawer';
import {
  type NativeStackScreenProps,
  createNativeStackNavigator,
} from '@react-navigation/native-stack';
import { getCurrentUserIsHosted } from '@tloncorp/api';
import { createDevLogger } from '@tloncorp/shared';
import * as db from '@tloncorp/shared/db';
import * as store from '@tloncorp/shared/store';
import { type ComponentProps, useEffect } from 'react';

import { ScheduledTaskEditorScreen } from '../../features/automations/ScheduledTaskEditorScreen';
import { ScheduledTaskRunScreen } from '../../features/automations/ScheduledTaskRunScreen';
import { ScheduledTaskRunsScreen } from '../../features/automations/ScheduledTaskRunsScreen';
import { ScheduledTasksScreen } from '../../features/automations/ScheduledTasksScreen';
import { BotPromptFileScreen } from '../../features/settings/BotPromptFileScreen';
import { BotPromptFilesScreen } from '../../features/settings/BotPromptFilesScreen';
import { EditProfileScreen } from '../../features/settings/EditProfileScreen';
import ChannelScreen from '../../features/top/ChannelScreen';
import ChannelSearchScreen from '../../features/top/ChannelSearchScreen';
import { ChatDetailsScreen } from '../../features/top/ChatDetailsScreen';
import { ChatVolumeScreen } from '../../features/top/ChatVolumeScreen';
import MediaViewerScreen from '../../features/top/MediaViewerScreen';
import PostScreen from '../../features/top/PostScreen';
import { UserProfileScreen } from '../../features/top/UserProfileScreen';
import { ensureBotDmChannel, useBotDmTab } from '../../hooks/useBotDmTab';
import { useCurrentUserId } from '../../hooks/useCurrentUser';
import { shipHasHostedBot } from '../../utils/botSettings';
import {
  DesktopBotStackParamList,
  RootDrawerParamList,
  RootStackParamList,
} from '../types';
import { mediaViewerScreenOptions } from '../utils';

const logger = createDevLogger('BotNavigator', false);

const BotStackNavigator =
  createNativeStackNavigator<DesktopBotStackParamList>();

const BOT_DM_CONTENT_MAX_WIDTH = 896;

function BotChannelScreen(
  props: NativeStackScreenProps<DesktopBotStackParamList, 'ChannelRoot'>
) {
  return (
    <ChannelScreen
      {...(props as unknown as ComponentProps<typeof ChannelScreen>)}
      contentMaxWidth={BOT_DM_CONTENT_MAX_WIDTH}
    />
  );
}

function botChannelParams(
  params: RootDrawerParamList['BotChat'],
  channelId: string
): RootStackParamList['Channel'] {
  if (
    params &&
    'params' in params &&
    params.params &&
    'selectedPostId' in params.params &&
    params.params.selectedPostId
  ) {
    return {
      channelId,
      selectedPostId: params.params.selectedPostId,
    };
  }
  return { channelId };
}

export function BotNavigator({
  route,
  navigation,
}: DrawerScreenProps<RootDrawerParamList, 'BotChat'>) {
  const currentUserId = useCurrentUserId();
  const botDm = useBotDmTab();
  const isHostedUser = getCurrentUserIsHosted();
  const session = store.useCurrentSession();
  const channelId = botDm.enabled ? botDm.channelId : undefined;
  const sessionReady = session?.phase === 'ready';

  useEffect(() => {
    if (channelId) {
      void ensureBotDmChannel(channelId);
    }
  }, [channelId]);

  useEffect(() => {
    if (!isHostedUser) {
      navigation.reset({ index: 0, routes: [{ name: 'Home' }] });
      return;
    }
    if (channelId || botDm.isLoading || !sessionReady) {
      return;
    }
    // Low-priority sync writes stewardBots before marking the session ready,
    // while query invalidation resolves asynchronously; read behind the write
    // lock so a bot-enabled cold load is never bounced before its refetch.
    let cancelled = false;
    void db.stewardBots
      .getValue(true)
      .then((bots) => {
        if (!cancelled && !shipHasHostedBot(bots, currentUserId)) {
          navigation.reset({ index: 0, routes: [{ name: 'Home' }] });
        }
      })
      .catch((error) => {
        logger.trackError(
          'Failed to check steward bots for BotChat redirect',
          error
        );
      });
    return () => {
      cancelled = true;
    };
  }, [
    botDm.isLoading,
    channelId,
    currentUserId,
    isHostedUser,
    navigation,
    sessionReady,
  ]);

  if (!channelId) {
    return null;
  }

  const channelParams = botChannelParams(route.params, channelId);

  return (
    <BotStackNavigator.Navigator
      screenOptions={{ headerShown: false }}
      initialRouteName="ChannelRoot"
    >
      <BotStackNavigator.Group navigationKey={channelId}>
        <BotStackNavigator.Screen
          name="ChannelRoot"
          component={BotChannelScreen}
          initialParams={channelParams}
        />
        <BotStackNavigator.Screen
          name="ChannelSearch"
          component={ChannelSearchScreen}
        />
        <BotStackNavigator.Screen
          name="Post"
          component={PostScreen}
          initialParams={channelParams}
        />
        <BotStackNavigator.Screen
          name="MediaViewer"
          component={MediaViewerScreen}
          options={mediaViewerScreenOptions}
        />
        <BotStackNavigator.Screen
          name="UserProfile"
          component={UserProfileScreen}
        />
        <BotStackNavigator.Screen
          name="EditProfile"
          component={EditProfileScreen}
        />
        <BotStackNavigator.Screen
          name="ScheduledTasks"
          component={ScheduledTasksScreen}
        />
        <BotStackNavigator.Screen
          name="ScheduledTaskEditor"
          component={ScheduledTaskEditorScreen}
        />
        <BotStackNavigator.Screen
          name="ScheduledTaskRuns"
          component={ScheduledTaskRunsScreen}
        />
        <BotStackNavigator.Screen
          name="ScheduledTaskRun"
          component={ScheduledTaskRunScreen}
        />
        <BotStackNavigator.Screen
          name="BotPromptFiles"
          component={BotPromptFilesScreen}
        />
        <BotStackNavigator.Screen
          name="BotPromptFile"
          component={BotPromptFileScreen}
        />
        <BotStackNavigator.Screen
          name="ChatDetails"
          component={ChatDetailsScreen}
        />
        <BotStackNavigator.Screen
          name="ChatVolume"
          component={ChatVolumeScreen}
        />
      </BotStackNavigator.Group>
    </BotStackNavigator.Navigator>
  );
}
