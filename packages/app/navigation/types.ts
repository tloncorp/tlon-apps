import type { A2UI } from '@tloncorp/api/client/a2ui';
import type {
  NavigationProp,
  NavigatorScreenParams,
  RouteProp,
} from '@react-navigation/native';

export type TopLevelTabParamList = {
  // The bot tab renders a channel directly, so it shares the root stack's
  // native header the way the other tabs do. Its params are always supplied
  // through initialParams, so they are not optional.
  BotChat: ChannelRouteParams;
  ChatList:
    | { previewGroupId: string; previewGroupFromInviteNotification?: boolean }
    | undefined;
  // Groups and channels pinned to the tab bar, in the order they were
  // pinned. Each tab reads its pin from settings, so they take no params.
  PinnedTab1: undefined;
  PinnedTab2: undefined;
  PinnedTab3: undefined;
  Activity: undefined;
  Settings: undefined;
};

// Spelled out rather than read off `RootStackParamList['Channel']`: the root
// stack reaches this list through MainTabs, and the round trip would make the
// alias circular.
export type ChannelRouteParams = {
  channelId: string;
  disableTransition?: boolean;
  /** Fades in instead of sliding; cleared once it has. */
  fadeIn?: boolean;
  groupId?: string;
  selectedPostId?: string | null;
  startDraft?: boolean;
};

export type RootStackParamList = {
  BrowserWallet: { requestId: string; botMoon: string };
  MainTabs: NavigatorScreenParams<TopLevelTabParamList> | undefined;
  VerifierStub: undefined;
  Empty: undefined;
  Contacts: undefined;
  DM: {
    channelId: string;
    selectedPostId?: string | null;
    startDraft?: boolean;
  };
  GroupDM: {
    channelId: string;
    selectedPostId?: string | null;
    startDraft?: boolean;
  };
  Channel: ChannelRouteParams;
  GroupChannels: {
    groupId: string;
  };
  ProjectPanel: {
    groupId: string;
    /** The channel the panel was opened from. */
    channelId: string;
  };
  UniversalSearch: {
    groupId?: string;
    channelId?: string;
    initialQuery?: string;
  };
  ChannelSearch: {
    channelId: string;
    groupId: string;
  };
  WorkspaceActivity: {
    groupId: string;
  };
  ContextLensRuns: {
    threadId?: string;
    channelId?: string;
  };
  ContextLensRun: {
    botShip: string;
    lensId: string;
    channelId?: string;
  };
  Post: {
    postId: string;
    channelId: string;
    authorId: string;
    groupId?: string;
    selectedPostId?: string | null;
  };
  NotesDetail: {
    channelId: string;
    focusTitle?: boolean;
    groupId?: string;
    noteId: number;
    startInEdit?: boolean;
  };
  NotesFolder: {
    channelId: string;
    folderId: number;
    folderTitle?: string;
    groupId?: string;
    // Note to select once the folder opens, for jumping straight to a note
    // that lives outside the folder currently on screen.
    noteId?: number;
  };
  NotesSearch: {
    channelId: string;
    groupId?: string;
  };
  // A Bucket's folders and files are pushed, as a notebook's are, so that the
  // stack's own back -- the edge swipe, the caret, Android's back -- climbs
  // one level at a time. Held in the pane instead, the only route behind them
  // was the one the Bucket was opened from, so back left the Bucket rather
  // than the folder.
  BucketFolder: {
    channelId: string;
    folderId: number;
    groupId?: string;
  };
  BucketFile: {
    channelId: string;
    entryId: number;
    groupId?: string;
  };
  MediaViewer: {
    mediaType: 'image' | 'video';
    uri?: string;
    posterUri?: string;
    viewerId?: string;
  };
  GroupSettings: NavigatorScreenParams<GroupSettingsStackParamList>;
  AppSettings: undefined;
  Theme: undefined;
  FeatureFlags: undefined;
  ManageAccount: undefined;
  PlanetBots: undefined;
  BotSettings: { botShip: string } | undefined;
  SecureVault: undefined;
  BotMcpSettings: { providerId?: string } | undefined;
  BotModelSettings: { mode: 'default' | 'fallbacks' };
  BotApiKeySettings: { provider: string };
  BotOpenAISubscription:
    | { provider?: 'openai' | 'anthropic' | 'xai' }
    | undefined;
  BotShipListSettings: {
    list: 'dmAllowlist' | 'defaultAuthorizedShips' | 'groupInviteAllowlist';
  };
  BotChannelRulesSettings: undefined;
  BotChannelRuleSettings: {
    channelKey: string;
    channelLabel: string;
    groupJoined: boolean;
  };
  BotPermissionsSettings: undefined;
  BotIdentitySettings: undefined;
  /** The bot defaults to the user's hosted bot. */
  BotPromptFiles: { botShip?: string; native?: boolean } | undefined;
  BotPromptFile: { name: string; botShip?: string; native?: boolean };
  BotProviderListSettings: { kind: 'subscriptions' | 'apiKeys' };
  BotModels: undefined;
  ScheduledTasks: {
    botShip: string;
    /** Narrows the list to the tasks that post into this group. */
    groupId?: string;
    /** Narrows it further, to the tasks that post into this one channel. */
    channelId?: string;
  };
  ScheduledTaskEditor: {
    botShip: string;
    taskId?: string;
    /** For a new task: the group it was started from, where it should post. */
    groupId?: string;
    /** For a new task: the channel it was started from, where it should post. */
    channelId?: string;
  };
  ScheduledTaskRuns: { botShip: string; taskId: string };
  ScheduledTaskRun: {
    botShip: string;
    taskId: string;
    lensId: string;
    /** A test run just asked for, whose record may not have synced yet. */
    starting?: boolean;
  };
  BlockedUsers: undefined;
  PrivacySettings: undefined;
  AppInfo: undefined;
  PushNotificationSettings: undefined;
  AddContacts: undefined;
  InviteSystemContacts: undefined;
  InviteUsers: {
    groupId?: string;
  };
  UserProfile: {
    userId: string;
    groupId?: string;
    channelId?: string;
  };
  EditProfile: {
    userId: string;
  };
  Attestation: {
    attestationType: 'twitter' | 'phone';
  };
  WompWomp: undefined;
  ChannelMembers: {
    channelId: string;
  };
  ChannelMeta: {
    channelId: string;
  };
  ChannelTemplate: {
    channelId: string;
  };
  ChatDetails: {
    chatType: 'group' | 'channel';
    chatId: string;
    groupId?: string;
  };
  ChatVolume: {
    chatType: 'group' | 'channel';
    chatId: string;
    groupId?: string;
  };
};

export type RootStackRouteProp<T extends keyof RootStackParamList> = RouteProp<
  RootStackParamList,
  T
>;

export type GroupSettingsStackRouteProp<
  T extends keyof GroupSettingsStackParamList,
> = RouteProp<GroupSettingsStackParamList, T>;

export type RootStackNavigationProp = NavigationProp<RootStackParamList>;

export type RootDrawerParamList = {
  BotChat: NavigatorScreenParams<DesktopBotStackParamList>;
  Home: NavigatorScreenParams<HomeDrawerParamList>;
  Messages: NavigatorScreenParams<HomeDrawerParamList>;
} & Pick<RootStackParamList, 'Contacts'> &
  Pick<TopLevelTabParamList, 'Activity' | 'Settings'>;

export type BrowserCredentialHandoffParams = {
  handoffId: string;
  loginApproval?: A2UI.BrowserCredentialHandoffNavigationTarget['loginApproval'];
};

export type MobileBasePathStackParamList = {
  Root: NavigatorScreenParams<RootStackParamList>;
};

export type DesktopBasePathStackParamList = {
  Root: NavigatorScreenParams<RootDrawerParamList>;
  BrowserWallet: { requestId: string; botMoon: string };
};

// hack: adding the true contacts types causes lots of tsc failures that need
// resolving. Added to support navigating deeply within the contacts drawer
export type ActualRootDrawerParamList = {
  BotChat: NavigatorScreenParams<DesktopBotStackParamList>;
  Home: NavigatorScreenParams<HomeDrawerParamList>;
  Messages: NavigatorScreenParams<HomeDrawerParamList>;
  Contacts: NavigatorScreenParams<ProfileDrawerParamList>;
} & Pick<TopLevelTabParamList, 'Activity' | 'Settings'>;

export type CombinedParamList = RootStackParamList & RootDrawerParamList;

export type HomeDrawerParamList = Pick<TopLevelTabParamList, 'ChatList'> &
  Pick<RootStackParamList, 'GroupChannels' | 'InviteUsers'> & {
    Find: NavigatorScreenParams<ChannelStackParamList>;
    MainContent: undefined;
    Channel:
      | NavigatorScreenParams<ChannelStackParamList>
      | RootStackParamList['Channel'];
    DM: NavigatorScreenParams<ChannelStackParamList> | RootStackParamList['DM'];
    GroupDM:
      | NavigatorScreenParams<ChannelStackParamList>
      | RootStackParamList['GroupDM'];
    ChatDetails: RootStackParamList['ChatDetails'];
    ChatVolume: RootStackParamList['ChatVolume'];
  };

export type ProfileDrawerParamList = Pick<RootStackParamList, 'Contacts'> &
  Pick<
    RootStackParamList,
    | 'AddContacts'
    | 'UserProfile'
    | 'ScheduledTasks'
    | 'ScheduledTaskEditor'
    | 'ScheduledTaskRuns'
    | 'ScheduledTaskRun'
    | 'BotPromptFiles'
    | 'BotPromptFile'
    | 'EditProfile'
    | 'Attestation'
  >;

export type ActivityDrawerParamList = Pick<
  RootStackParamList,
  | 'GroupSettings'
  | 'UserProfile'
  | 'ScheduledTasks'
  | 'ScheduledTaskEditor'
  | 'ScheduledTaskRuns'
  | 'ScheduledTaskRun'
  | 'BotPromptFiles'
  | 'BotPromptFile'
  | 'EditProfile'
> & {
  // Drawer-only placeholder shown before an activity item is selected.
  ActivityEmpty: undefined;
};

export type SettingsDrawerParamList = Pick<
  RootStackParamList,
  | 'AppSettings'
  | 'Theme'
  | 'FeatureFlags'
  | 'ManageAccount'
  | 'PlanetBots'
  | 'ContextLensRun'
  | 'BotSettings'
  | 'SecureVault'
  | 'BotMcpSettings'
  | 'BotModelSettings'
  | 'BotApiKeySettings'
  | 'BotOpenAISubscription'
  | 'BotShipListSettings'
  | 'BotChannelRulesSettings'
  | 'BotChannelRuleSettings'
  | 'BotPermissionsSettings'
  | 'BotIdentitySettings'
  | 'BotPromptFiles'
  | 'BotPromptFile'
  | 'BotProviderListSettings'
  | 'BotModels'
  | 'ScheduledTasks'
  | 'ScheduledTaskEditor'
  | 'ScheduledTaskRuns'
  | 'ScheduledTaskRun'
  | 'BlockedUsers'
  | 'AppInfo'
  | 'PushNotificationSettings'
  | 'WompWomp'
  | 'PrivacySettings'
> & {
  // Drawer-only placeholder shown before a settings section is selected.
  SettingsEmpty: undefined;
};

// ChannelScreen is registered under several route names: the root stack's
// Channel/DM/GroupDM, the desktop channel stack's ChannelRoot, and the bot
// tab.
export type ChannelScreenParamList = {
  Channel: RootStackParamList['Channel'];
  DM: RootStackParamList['Channel'];
  GroupDM: RootStackParamList['Channel'];
  ChannelRoot: RootStackParamList['Channel'];
  BotChat: RootStackParamList['Channel'];
  PinnedTab1: RootStackParamList['Channel'];
  PinnedTab2: RootStackParamList['Channel'];
  PinnedTab3: RootStackParamList['Channel'];
};

export type ChannelStackParamList = {
  UniversalSearch: RootStackParamList['UniversalSearch'];
  ChannelRoot: RootStackParamList['Channel'];
  GroupSettings: RootStackParamList['GroupSettings'];
  ChannelSearch: RootStackParamList['ChannelSearch'];
  Post: RootStackParamList['Post'];
  NotesDetail: RootStackParamList['NotesDetail'];
  NotesFolder: RootStackParamList['NotesFolder'];
  NotesSearch: RootStackParamList['NotesSearch'];
  BucketFolder: RootStackParamList['BucketFolder'];
  BucketFile: RootStackParamList['BucketFile'];
  MediaViewer: RootStackParamList['MediaViewer'];
  UserProfile: RootStackParamList['UserProfile'];
  ScheduledTasks: RootStackParamList['ScheduledTasks'];
  ScheduledTaskEditor: RootStackParamList['ScheduledTaskEditor'];
  ScheduledTaskRuns: RootStackParamList['ScheduledTaskRuns'];
  ScheduledTaskRun: RootStackParamList['ScheduledTaskRun'];
  BotPromptFiles: RootStackParamList['BotPromptFiles'];
  BotPromptFile: RootStackParamList['BotPromptFile'];
  EditProfile: RootStackParamList['EditProfile'];
  ChannelMembers: RootStackParamList['ChannelMembers'];
  ChannelMeta: RootStackParamList['ChannelMeta'];
  WorkspaceActivity: RootStackParamList['WorkspaceActivity'];
};

export type DesktopBotStackParamList = {
  ChannelRoot: RootStackParamList['Channel'];
  ChannelSearch: RootStackParamList['ChannelSearch'];
  Post: RootStackParamList['Post'];
  MediaViewer: RootStackParamList['MediaViewer'];
  UserProfile: RootStackParamList['UserProfile'];
  ScheduledTasks: RootStackParamList['ScheduledTasks'];
  ScheduledTaskEditor: RootStackParamList['ScheduledTaskEditor'];
  ScheduledTaskRuns: RootStackParamList['ScheduledTaskRuns'];
  ScheduledTaskRun: RootStackParamList['ScheduledTaskRun'];
  BotPromptFiles: RootStackParamList['BotPromptFiles'];
  BotPromptFile: RootStackParamList['BotPromptFile'];
  EditProfile: RootStackParamList['EditProfile'];
  ChatDetails: RootStackParamList['ChatDetails'];
  ChatVolume: RootStackParamList['ChatVolume'];
};

export type DesktopChannelStackParamList = Pick<
  RootStackParamList,
  | 'GroupSettings'
  | 'UniversalSearch'
  | 'ChannelSearch'
  | 'Post'
  | 'NotesDetail'
  | 'NotesFolder'
  | 'NotesSearch'
  | 'BucketFolder'
  | 'BucketFile'
  | 'MediaViewer'
  | 'UserProfile'
  | 'ScheduledTasks'
  | 'ScheduledTaskEditor'
  | 'ScheduledTaskRuns'
  | 'ScheduledTaskRun'
  | 'BotPromptFiles'
  | 'BotPromptFile'
  | 'EditProfile'
  | 'ChannelMembers'
  | 'ChannelMeta'
  | 'ChannelTemplate'
  | 'InviteUsers'
  | 'WorkspaceActivity'
> & { ChannelRoot: RootStackParamList['Channel'] };

export type GroupSettingsStackParamList = {
  // Use 'ChannelInfo' instead of 'ChannelDetails' to avoid navigation conflicts.
  // HomeDrawer also has a 'ChatDetails' screen, and React Navigation can get
  // confused when navigating to a screen name that exists in multiple navigators.
  // The component rendered is ChannelDetailsScreenView, but the route is named
  // 'ChannelInfo' to disambiguate at the navigation layer.
  ChannelInfo: {
    chatType: 'group' | 'channel';
    chatId: string;
    groupId: string;
    fromChatDetails?: boolean;
  };
  EditChannelMeta: {
    channelId: string;
    groupId: string;
    fromChatDetails?: boolean;
    fromChannelInfo?: boolean;
  };
  EditChannelPrivacy: {
    channelId: string;
    groupId: string;
    fromChatDetails?: boolean;
    createdRoleId?: string;
  };
  GroupMeta: {
    groupId: string;
    fromBlankChannel?: boolean;
    fromChatDetails?: boolean;
  };
  GroupMembers: {
    groupId: string;
    fromChatDetails?: boolean;
  };
  ManageChannels: {
    groupId: string;
    fromChatDetails?: boolean;
    createdRoleId?: string;
    /** Open the sheet for a new channel. */
    createChannel?: boolean;
  };
  Privacy: {
    groupId: string;
    fromChatDetails?: boolean;
  };
  GroupRoles: {
    groupId: string;
    fromChatDetails?: boolean;
  };
  EditRole: {
    groupId: string;
    roleId: string;
    selectedMembers?: string[];
    fromChatDetails?: boolean;
  };
  AddRole: {
    groupId: string;
    selectedMembers?: string[];
    fromChatDetails?: boolean;
    returnScreen?: keyof GroupSettingsStackParamList;
    returnParams?: Record<string, unknown>;
  };
  SelectRoleMembers: {
    groupId: string;
    roleId?: string;
    selectedMembers: string[];
    onSave: (selectedMembers: string[]) => void;
  };
  CreateChannelPermissions: {
    groupId: string;
    channelTitle: string;
    channelType: 'chat' | 'gallery' | 'notes' | 'buckets';
    createdRoleId?: string;
  };
  ChatVolume: {
    chatType: 'group' | 'channel';
    chatId: string;
    groupId?: string;
  };
};
