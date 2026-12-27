import { useIsWindowNarrow } from '@tloncorp/ui';
import { useMemo } from 'react';
import { Alert } from 'react-native';
import { View, isWeb } from 'tamagui';

import { useShipSwitcher } from '../../contexts/shipSwitcher';
import { useContactName } from './ContactNameV2';
import { ScreenHeader } from './ScreenHeader';
import {
  SettingsList,
  useSettingsListHeaderColor,
  type SettingsRowModel,
  type SettingsSectionModel,
} from './SettingsList';

interface Props {
  currentUserId: string;
  hasHostedAuth: boolean;
  onProfilePressed?: () => void;
  onProfileLongPressed?: () => void;
  /** Opens the personal invite link; absent until there is one. */
  onInvitePressed?: () => void;
  onContactsPressed?: () => void;
  onAppInfoPressed?: () => void;
  onNotificationSettingsPressed: () => void;
  onBlockedUsersPressed: () => void;
  onPrivacyPressed: () => void;
  onManageAccountPressed: () => void;
  /** Opens Hosting's settings for its bot; absent for a bot Hosting doesn't run. */
  onBotSettingsPressed?: () => void;
  /**
   * Opens the bot's scheduled tasks. Supplied where the bot's own card is
   * not shown (web, a lapsed hosting session), since the tasks come from the
   * ship and need neither.
   */
  onScheduledTasksPressed?: () => void;
  scheduledTaskCount?: number;
  /**
   * Opens the bot's prompt files. Like the scheduled tasks, they come from
   * the ship rather than hosting, so they stay in reach where the bot's own
   * card is not shown.
   */
  onPromptFilesPressed?: () => void;
  onThemePressed?: () => void;
  onLogoutPressed?: () => void;
  onSendBugReportPressed?: () => void;
  onExperimentalFeaturesPressed?: () => void;
  onWebAppPressed?: () => void;
  onBackPressed?: () => void;
  focusedRouteName?: string;
  /**
   * The bot's own sections, placed after the user's own. Supplied by the
   * feature layer, which owns the bot queries and draft; absent for users
   * without a bot, and on web, where `onBotSettingsPressed` opens the hosted
   * page instead.
   */
  botSections?: SettingsSectionModel[];
  /** The apply bar for `botSections`, pinned below the scrolling content. */
  bottomBar?: React.ReactNode;
  botEnabled?: boolean;
  themeLabel?: string;
  notificationsLabel?: string;
  /** Hosted storage in use; absent for storage Tlon doesn't host. */
  storageLabel?: string;
  storageProgress?: number;
  /** The bot's tokens this month; absent where hosting can't report them. */
  tokenUsageLabel?: string;
}

const scheduledTaskRouteNames = new Set([
  'ScheduledTasks',
  'ScheduledTaskEditor',
  'ScheduledTaskRuns',
  'ScheduledTaskRun',
]);

const botSettingsRouteNames = new Set([
  'BotSettings',
  'BotMcpSettings',
  'BotModelSettings',
  'BotApiKeySettings',
  'BotShipListSettings',
  'BotChannelRulesSettings',
  'BotChannelRuleSettings',
  'BotPermissionsSettings',
  'BotIdentitySettings',
  'BotProviderListSettings',
  'BotModels',
]);

const promptFileRouteNames = new Set(['BotPromptFiles', 'BotPromptFile']);

export function SettingsScreenView(props: Props) {
  const isWindowNarrow = useIsWindowNarrow();
  const headerColor = useSettingsListHeaderColor();
  const profileName = useContactName({
    contactId: props.currentUserId,
    expandLongIds: true,
  });
  const sections = useSettingsSections(props, profileName);

  return (
    <>
      <ScreenHeader
        title="Settings"
        backgroundColor={headerColor}
        backAction={props.onBackPressed}
        borderBottom={isWindowNarrow}
        placement="navigation"
      />
      <View flex={1}>
        <SettingsList sections={sections} />
      </View>
      {props.bottomBar}
    </>
  );
}

/**
 * Settings in untitled groups: you on your own, then your bot with its
 * options, then every other option in one list, with logging out on its own at
 * the end.
 */
function useSettingsSections(
  props: Props,
  profileName: string | undefined
): SettingsSectionModel[] {
  const {
    focusedRouteName,
    onLogoutPressed,
    botSections,
    botEnabled,
    onBotSettingsPressed,
    onScheduledTasksPressed,
    scheduledTaskCount,
    onPromptFilesPressed,
  } = props;

  const switcher = useShipSwitcher();
  return useMemo(() => {
    const handleLogoutPressed = () => {
      Alert.alert(
        switcher?.ship ? `Log out of ${switcher.ship}?` : 'Log out from Sato',
        switcher
          ? 'This removes this ship’s login, local history and drafts from this device. Other ships stay signed in.'
          : 'Are you sure you want to log out?',
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Log out now',
            style: 'destructive',
            onPress: onLogoutPressed,
          },
        ]
      );
    };

    const profileRows: SettingsRowModel[] = [];
    if (props.onProfilePressed) {
      profileRows.push({
        key: 'profile',
        // Your name leads, the way the account row does in platform settings.
        title: profileName || 'Your profile',
        subtitle: profileName ? 'Your profile' : undefined,
        leading: { kind: 'contact', contactId: props.currentUserId },
        prominent: true,
        onPress: props.onProfilePressed,
        contextActions: props.onProfileLongPressed
          ? [
              {
                key: 'status',
                title: 'Set status',
                systemImage: 'bubble.left',
                onPress: props.onProfileLongPressed,
              },
            ]
          : undefined,
        isFocused: focusedRouteName === 'UserProfile',
        testID: 'SettingsProfileRow',
      });
    }
    if (switcher) {
      profileRows.push({
        key: 'switch-ship',
        title: 'Switch or add a ship',
        subtitle: switcher.ship,
        leading: { kind: 'icon', icon: 'Contacts' },
        onPress: switcher.open,
        testID: 'SettingsShips',
      });
    }
    if (props.onInvitePressed) {
      profileRows.push({
        key: 'invite',
        title: 'Invite people',
        leading: { kind: 'icon', icon: 'AddPerson' },
        onPress: props.onInvitePressed,
        testID: 'SettingsInviteRow',
      });
    }
    const accountRows: SettingsRowModel[] = [];
    if (props.onContactsPressed) {
      accountRows.push({
        key: 'contacts',
        title: 'Contacts',
        leading: { kind: 'icon', icon: 'Contacts' },
        onPress: props.onContactsPressed,
        isFocused: focusedRouteName === 'Contacts',
      });
    }
    if (props.hasHostedAuth) {
      accountRows.push({
        key: 'manage-account',
        title: 'Manage Sato account',
        leading: { kind: 'icon', icon: 'Sato' },
        onPress: props.onManageAccountPressed,
        isFocused: focusedRouteName === 'ManageAccount',
      });
    }

    // Web and a lapsed hosting session can't host the bot's settings inline,
    // so they keep the single row that opens them elsewhere.
    const botLinkRows: SettingsRowModel[] =
      botEnabled && onBotSettingsPressed && !botSections
        ? [
            {
              key: 'bot-settings',
              title: 'Bot Settings',
              leading: { kind: 'icon', icon: 'Face' },
              onPress: onBotSettingsPressed,
              isFocused:
                focusedRouteName !== undefined &&
                botSettingsRouteNames.has(focusedRouteName),
            },
          ]
        : [];
    if (onScheduledTasksPressed && !botSections) {
      botLinkRows.push({
        key: 'scheduled-tasks',
        title: 'Scheduled tasks',
        leading: { kind: 'icon', icon: 'Clock' },
        value:
          scheduledTaskCount === undefined
            ? undefined
            : String(scheduledTaskCount),
        onPress: onScheduledTasksPressed,
        testID: 'SettingsScheduledTasksRow',
        isFocused:
          focusedRouteName !== undefined &&
          scheduledTaskRouteNames.has(focusedRouteName),
      });
    }
    if (botEnabled && onPromptFilesPressed && !botSections) {
      botLinkRows.push({
        key: 'prompt-files',
        title: 'Prompt files',
        leading: { kind: 'icon', icon: 'ChannelNote' },
        onPress: onPromptFilesPressed,
        testID: 'SettingsPromptFilesRow',
        isFocused:
          focusedRouteName !== undefined &&
          promptFileRouteNames.has(focusedRouteName),
      });
    }

    const usageRows: SettingsRowModel[] = [];
    if (props.storageLabel) {
      usageRows.push({
        key: 'storage',
        title: 'Sato Storage',
        value: props.storageLabel,
        progress: props.storageProgress,
        testID: 'SettingsStorageRow',
      });
    }
    if (props.tokenUsageLabel) {
      usageRows.push({
        key: 'token-usage',
        title: 'Bot tokens this month',
        value: props.tokenUsageLabel,
        leading: { kind: 'icon', icon: 'SmushStar' },
        testID: 'SettingsTokenUsageRow',
      });
    }

    const preferenceRows: SettingsRowModel[] = [
      {
        key: 'notifications',
        title: 'Notifications',
        value: props.notificationsLabel,
        leading: { kind: 'icon', icon: 'Notifications' },
        onPress: props.onNotificationSettingsPressed,
        isFocused: focusedRouteName === 'PushNotificationSettings',
      },
      {
        key: 'appearance',
        title: 'Appearance',
        value: props.themeLabel,
        leading: { kind: 'icon', icon: 'ChannelGalleries' },
        onPress: props.onThemePressed,
        isFocused: focusedRouteName === 'Theme',
      },
      {
        key: 'privacy',
        title: 'Privacy',
        leading: { kind: 'icon', icon: 'Lock' },
        onPress: props.onPrivacyPressed,
        isFocused: focusedRouteName === 'PrivacySettings',
      },
      {
        key: 'blocked-users',
        title: 'Blocked users',
        leading: { kind: 'icon', icon: 'Placeholder' },
        onPress: props.onBlockedUsersPressed,
        isFocused: focusedRouteName === 'BlockedUsers',
      },
    ];

    const aboutRows: SettingsRowModel[] = [
      {
        key: 'app-info',
        title: 'App info',
        leading: { kind: 'icon', icon: 'Info' },
        onPress: props.onAppInfoPressed,
        isFocused: focusedRouteName === 'AppInfo',
      },
      {
        key: 'bug-report',
        title: 'Report a bug',
        leading: { kind: 'icon', icon: 'Send' },
        onPress: props.onSendBugReportPressed,
        isFocused: focusedRouteName === 'WompWomp',
      },
      {
        key: 'experimental',
        title: 'Experimental features',
        leading: { kind: 'icon', icon: 'Bang' },
        onPress: props.onExperimentalFeaturesPressed,
        isFocused: focusedRouteName === 'FeatureFlags',
      },
    ];
    if (props.onWebAppPressed) {
      aboutRows.push({
        key: 'web-app',
        title: 'Sato on the Web',
        leading: { kind: 'icon', icon: 'Link' },
        accessory: 'external',
        onPress: props.onWebAppPressed,
      });
    }

    const sections: SettingsSectionModel[] = [
      { key: 'profile', rows: profileRows },
      ...(botSections ?? []),
      { key: 'bot-link', rows: botLinkRows },
      {
        key: 'usage',
        title: 'Usage',
        // The count can't be split by credential, so it isn't usage against
        // anything Tlon provides.
        footer: props.tokenUsageLabel
          ? 'Bot tokens count every model provider your bot uses, including your own API keys and subscriptions.'
          : undefined,
        rows: usageRows,
      },
      {
        key: 'options',
        rows: [...accountRows, ...preferenceRows, ...aboutRows],
      },
    ];
    if (!isWeb) {
      sections.push({
        key: 'logout',
        rows: [
          {
            key: 'logout',
            title: 'Log out',
            destructive: true,
            onPress: handleLogoutPressed,
          },
        ],
      });
    }

    return sections.filter((section) => section.rows.length > 0);
  }, [
    switcher,
    botEnabled,
    botSections,
    focusedRouteName,
    onBotSettingsPressed,
    onLogoutPressed,
    onPromptFilesPressed,
    onScheduledTasksPressed,
    scheduledTaskCount,
    profileName,
    props.currentUserId,
    props.hasHostedAuth,
    props.notificationsLabel,
    props.onAppInfoPressed,
    props.onBlockedUsersPressed,
    props.onContactsPressed,
    props.onExperimentalFeaturesPressed,
    props.onInvitePressed,
    props.onManageAccountPressed,
    props.onNotificationSettingsPressed,
    props.onPrivacyPressed,
    props.onProfileLongPressed,
    props.onProfilePressed,
    props.onSendBugReportPressed,
    props.onThemePressed,
    props.onWebAppPressed,
    props.storageLabel,
    props.storageProgress,
    props.themeLabel,
    props.tokenUsageLabel,
  ]);
}
