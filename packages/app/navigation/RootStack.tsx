import { useFocusEffect } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { Platform, StatusBar } from 'react-native';

import { InviteUsersScreen } from '../features/InviteUsersScreen';
import { BrowserCredentialHandoffProvider } from '../features/browser/BrowserCredentialHandoffProvider';
import { BrowserWalletScreen } from '../features/browser/BrowserWalletScreen';
import { ChannelMembersScreen } from '../features/channels/ChannelMembersScreen';
import { ChannelMetaScreen } from '../features/channels/ChannelMetaScreen';
import { ChannelTemplateScreen } from '../features/channels/ChannelTemplateScreen';
import { AddContactsScreen } from '../features/contacts/AddContactsScreen';
import { InviteSystemContactsScreen } from '../features/contacts/InviteSystemContactsScreen';
import { ContextLensRunScreen } from '../features/lens/ContextLensRunScreen';
import { ContextLensRunsScreen } from '../features/lens/ContextLensRunsScreen';
import { AttestationScreen } from '../features/profile/AttestationScreen';
import { ScheduledTaskEditorScreen } from '../features/automations/ScheduledTaskEditorScreen';
import { ScheduledTaskRunScreen } from '../features/automations/ScheduledTaskRunScreen';
import { ScheduledTaskRunsScreen } from '../features/automations/ScheduledTaskRunsScreen';
import { ScheduledTasksScreen } from '../features/automations/ScheduledTasksScreen';
import { AppInfoScreen } from '../features/settings/AppInfoScreen';
import { BlockedUsersScreen } from '../features/settings/BlockedUsersScreen';
import { BotApiKeySettingsScreen } from '../features/settings/BotApiKeySettingsScreen';
import { BotChannelRuleSettingsScreen } from '../features/settings/BotChannelRuleSettingsScreen';
import { BotChannelRulesScreen } from '../features/settings/BotChannelRulesScreen';
import { BotMcpSettingsScreen } from '../features/settings/BotMcpSettingsScreen';
import { BotModelSettingsScreen } from '../features/settings/BotModelSettingsScreen';
import { BotModelsScreen } from '../features/settings/BotSettingsAreaScreens';
import { BotOpenAISubscriptionScreen } from '../features/settings/BotOpenAISubscriptionScreen';
import { BotIdentitySettingsScreen } from '../features/settings/BotIdentitySettingsScreen';
import { BotPermissionsSettingsScreen } from '../features/settings/BotPermissionsSettingsScreen';
import { BotPromptFileScreen } from '../features/settings/BotPromptFileScreen';
import { BotPromptFilesScreen } from '../features/settings/BotPromptFilesScreen';
import { BotProviderListSettingsScreen } from '../features/settings/BotProviderListSettingsScreen';
import { SecureVaultScreen } from '../features/settings/SecureVaultScreen';
import { PlanetBotsScreen } from '../features/settings/PlanetBotsScreen';
import { BotSettingsScreen } from '../features/settings/BotSettingsScreen';
import { BotShipListSettingsScreen } from '../features/settings/BotShipListSettingsScreen';
import { EditProfileScreen } from '../features/settings/EditProfileScreen';
import { FeatureFlagScreen } from '../features/settings/FeatureFlagScreen';
import { ManageAccountScreen } from '../features/settings/ManageAccountScreen';
import { PrivacySettingsScreen } from '../features/settings/PrivacyScreen';
import { PushNotificationSettingsScreen } from '../features/settings/PushNotificationSettingsScreen';
import { ThemeScreen } from '../features/settings/ThemeScreen';
import { UserBugReportScreen } from '../features/settings/UserBugReportScreen';
import ChannelScreen from '../features/top/ChannelScreen';
import { UniversalSearchScreen } from '../features/top/UniversalSearchScreen';
import ChannelSearchScreen from '../features/top/ChannelSearchScreen';
import { ChatDetailsScreen } from '../features/top/ChatDetailsScreen';
import { ChatVolumeScreen } from '../features/top/ChatVolumeScreen';
import ContactsScreen from '../features/top/ContactsScreen';
import { GroupChannelsScreen } from '../features/top/GroupChannelsScreen';
import { ProjectPanelScreen } from '../features/top/ProjectPanelScreen';
import { WorkspaceActivityScreen } from '../features/top/WorkspaceActivityScreen';
import MediaViewerScreen from '../features/top/MediaViewerScreen';
import { BucketFileScreen } from '../features/top/BucketFileScreen';
import { BucketFolderScreen } from '../features/top/BucketFolderScreen';
import { NotesDetailScreen } from '../features/top/NotesDetailScreen';
import { NotesFolderScreen } from '../features/top/NotesFolderScreen';
import { NotesSearchScreen } from '../features/top/NotesSearchScreen';
import PostScreen from '../features/top/PostScreen';
import { UserProfileScreen } from '../features/top/UserProfileScreen';
import { useIsDarkMode } from '../hooks/useDarkMode';
import { useTheme } from '../ui';
import { GroupSettingsStack } from './GroupSettingsStack';
import { TopLevelTabNavigator } from './TopLevelTabNavigator';
import { nativeHeaderPresentationOptions } from './nativeHeaderOptions';
import type { RootStackParamList } from './types';
import { mediaViewerScreenOptions } from './utils';

const Root = createNativeStackNavigator<RootStackParamList>();
// Static options keep the RootStack-owned header mounted before native
// transitions begin. Unmigrated routes retain the content-owned default.
const nativeHeaderScreenOptions = {
  headerShown: Platform.OS !== 'web',
} as const;

export function RootStack() {
  return (
    <BrowserCredentialHandoffProvider>
      <RootStackContent />
    </BrowserCredentialHandoffProvider>
  );
}

// Quick, so a channel picked in the panel reads as replacing the one there.
const CHANNEL_FADE_MS = 200;

function RootStackContent() {
  const isDarkMode = useIsDarkMode();

  // Android draws edge to edge, so the status bar is always transparent; only
  // its content style follows the theme.
  useFocusEffect(() => {
    if (Platform.OS === 'android') {
      StatusBar.setBarStyle(isDarkMode ? 'light-content' : 'dark-content');
    }
  });

  const theme = useTheme();

  return (
    <Root.Navigator
      initialRouteName="MainTabs"
      screenOptions={{
        ...nativeHeaderPresentationOptions,
        headerBackVisible: false,
        headerShown: false,
        contentStyle: { backgroundColor: theme.background?.val },
      }}
    >
      {/* top level tabs */}
      <Root.Screen
        name="MainTabs"
        component={TopLevelTabNavigator}
        options={{
          ...nativeHeaderScreenOptions,
          animation: 'none',
          gestureEnabled: false,
        }}
      />
      <Root.Screen
        name="Contacts"
        component={ContactsScreen}
        options={nativeHeaderScreenOptions}
      />

      {/* individual screens */}
      <Root.Screen
        name="BrowserWallet"
        component={BrowserWalletScreen}
        options={{ presentation: 'modal' }}
      />
      <Root.Screen name="AddContacts" component={AddContactsScreen} />
      <Root.Screen name="GroupSettings" component={GroupSettingsStack} />
      <Root.Screen<'Channel'>
        name="Channel"
        component={ChannelScreen}
        options={({ route }) => {
          const params = route.params;
          const disableTransition =
            params && 'disableTransition' in params && params.disableTransition;
          const fadeIn = params && 'fadeIn' in params && params.fadeIn;

          return disableTransition
            ? { animation: 'none' }
            : fadeIn
              ? { animation: 'fade', animationDuration: CHANNEL_FADE_MS }
              : { animation: 'default' };
        }}
      />
      <Root.Screen name="DM" component={ChannelScreen} />
      <Root.Screen name="GroupDM" component={ChannelScreen} />
      <Root.Screen name="UniversalSearch" component={UniversalSearchScreen} />
      <Root.Screen name="ChannelSearch" component={ChannelSearchScreen} />
      <Root.Screen
        name="WorkspaceActivity"
        component={WorkspaceActivityScreen}
      />
      <Root.Screen
        name="ContextLensRuns"
        component={ContextLensRunsScreen}
        options={nativeHeaderScreenOptions}
      />
      <Root.Screen
        name="ContextLensRun"
        component={ContextLensRunScreen}
        options={nativeHeaderScreenOptions}
      />
      <Root.Screen name="Post" component={PostScreen} />
      <Root.Screen
        name="NotesDetail"
        component={NotesDetailScreen}
        options={nativeHeaderScreenOptions}
      />
      <Root.Screen
        name="NotesFolder"
        component={NotesFolderScreen}
        options={nativeHeaderScreenOptions}
      />
      <Root.Screen name="NotesSearch" component={NotesSearchScreen} />
      <Root.Screen name="BucketFolder" component={BucketFolderScreen} />
      <Root.Screen
        name="BucketFile"
        component={BucketFileScreen}
        // Horizontal swipes page through files; the header still closes the preview.
        options={{ gestureEnabled: false }}
      />
      <Root.Screen
        name="GroupChannels"
        component={GroupChannelsScreen}
        options={nativeHeaderScreenOptions}
      />
      <Root.Screen
        name="ProjectPanel"
        component={ProjectPanelScreen}
        options={nativeHeaderScreenOptions}
      />
      <Root.Screen
        name="MediaViewer"
        component={MediaViewerScreen}
        options={mediaViewerScreenOptions}
      />
      <Root.Screen
        name="ChatDetails"
        component={ChatDetailsScreen}
        options={nativeHeaderScreenOptions}
      />
      <Root.Screen name="ChatVolume" component={ChatVolumeScreen} />
      <Root.Screen
        name="ManageAccount"
        component={ManageAccountScreen}
        options={{ gestureEnabled: false }}
      />
      <Root.Screen
        name="PlanetBots"
        component={PlanetBotsScreen}
        options={nativeHeaderScreenOptions}
      />
      <Root.Screen
        name="BotSettings"
        component={BotSettingsScreen}
        options={nativeHeaderScreenOptions}
      />
      <Root.Screen
        name="SecureVault"
        component={SecureVaultScreen}
        options={nativeHeaderScreenOptions}
      />
      <Root.Screen
        name="BotMcpSettings"
        component={BotMcpSettingsScreen}
        options={nativeHeaderScreenOptions}
      />
      <Root.Screen
        name="BotModelSettings"
        component={BotModelSettingsScreen}
        options={nativeHeaderScreenOptions}
      />
      <Root.Screen
        name="BotApiKeySettings"
        component={BotApiKeySettingsScreen}
        options={nativeHeaderScreenOptions}
      />
      <Root.Screen
        name="BotOpenAISubscription"
        component={BotOpenAISubscriptionScreen}
        options={{ ...nativeHeaderScreenOptions, gestureEnabled: false }}
      />
      <Root.Screen
        name="BotShipListSettings"
        component={BotShipListSettingsScreen}
        options={nativeHeaderScreenOptions}
      />
      <Root.Screen
        name="BotChannelRulesSettings"
        component={BotChannelRulesScreen}
        options={nativeHeaderScreenOptions}
      />
      <Root.Screen
        name="BotChannelRuleSettings"
        component={BotChannelRuleSettingsScreen}
        options={nativeHeaderScreenOptions}
      />
      <Root.Screen
        name="BotPermissionsSettings"
        component={BotPermissionsSettingsScreen}
        options={nativeHeaderScreenOptions}
      />
      <Root.Screen
        name="BotIdentitySettings"
        component={BotIdentitySettingsScreen}
        options={nativeHeaderScreenOptions}
      />
      <Root.Screen
        name="BotPromptFiles"
        component={BotPromptFilesScreen}
        options={nativeHeaderScreenOptions}
      />
      <Root.Screen
        name="BotPromptFile"
        component={BotPromptFileScreen}
        options={nativeHeaderScreenOptions}
      />
      <Root.Screen
        name="BotProviderListSettings"
        component={BotProviderListSettingsScreen}
        options={nativeHeaderScreenOptions}
      />
      <Root.Screen
        name="BotModels"
        component={BotModelsScreen}
        options={nativeHeaderScreenOptions}
      />
      <Root.Screen
        name="BlockedUsers"
        component={BlockedUsersScreen}
        options={nativeHeaderScreenOptions}
      />
      <Root.Screen
        name="Theme"
        component={ThemeScreen}
        options={nativeHeaderScreenOptions}
      />
      <Root.Screen
        name="AppInfo"
        component={AppInfoScreen}
        options={nativeHeaderScreenOptions}
      />
      <Root.Screen
        name="FeatureFlags"
        component={FeatureFlagScreen}
        options={nativeHeaderScreenOptions}
      />
      <Root.Screen
        name="PushNotificationSettings"
        component={PushNotificationSettingsScreen}
        options={nativeHeaderScreenOptions}
      />
      <Root.Screen
        name="UserProfile"
        component={UserProfileScreen}
        options={nativeHeaderScreenOptions}
      />
      <Root.Screen
        name="ScheduledTasks"
        component={ScheduledTasksScreen}
        options={nativeHeaderScreenOptions}
      />
      <Root.Screen
        name="ScheduledTaskEditor"
        component={ScheduledTaskEditorScreen}
        options={nativeHeaderScreenOptions}
      />
      <Root.Screen
        name="ScheduledTaskRuns"
        component={ScheduledTaskRunsScreen}
        options={nativeHeaderScreenOptions}
      />
      <Root.Screen
        name="ScheduledTaskRun"
        component={ScheduledTaskRunScreen}
        options={nativeHeaderScreenOptions}
      />
      <Root.Screen name="Attestation" component={AttestationScreen} />
      <Root.Screen name="EditProfile" component={EditProfileScreen} />
      <Root.Screen
        name="WompWomp"
        component={UserBugReportScreen}
        options={nativeHeaderScreenOptions}
      />
      <Root.Screen
        name="PrivacySettings"
        component={PrivacySettingsScreen}
        options={nativeHeaderScreenOptions}
      />
      <Root.Screen
        name="ChannelMembers"
        component={ChannelMembersScreen}
        options={nativeHeaderScreenOptions}
      />
      <Root.Screen name="ChannelMeta" component={ChannelMetaScreen} />
      <Root.Screen name="ChannelTemplate" component={ChannelTemplateScreen} />
      <Root.Screen
        name="InviteSystemContacts"
        component={InviteSystemContactsScreen}
      />
      <Root.Screen name="InviteUsers" component={InviteUsersScreen} />
    </Root.Navigator>
  );
}
