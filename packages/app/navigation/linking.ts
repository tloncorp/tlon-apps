import type { LinkingOptions } from '@react-navigation/native';

import {
  DesktopBasePathStackParamList,
  MobileBasePathStackParamList,
} from './types';

const BASE_PATH = '/apps/groups/';

type MobileLinkingOptions = LinkingOptions<MobileBasePathStackParamList>;
type DesktopLinkingOptions = LinkingOptions<DesktopBasePathStackParamList>;

export const getMobileLinkingConfig = (): MobileLinkingOptions => ({
  prefixes: [],
  config: {
    screens: {
      Root: {
        path: BASE_PATH,
        // Contacts and the rest are root-stack screens above the tabs. A cold
        // link straight to one would otherwise build a stack with nothing
        // beneath it: back does nothing and there is no tab bar.
        initialRouteName: 'MainTabs',
        screens: {
          MainTabs: {
            screens: {
              BotChat: 'bot',
              ChatList: 'ChatList',
              Activity: 'activity',
              Settings: 'settings',
            },
          },
          Contacts: 'contacts',
          DM: {
            path: 'dm/:channelId/:selectedPostId?',
            parse: parsePathParams('channelId', 'selectedPostId'),
          },
          GroupDM: {
            path: 'group-dm/:channelId/:selectedPostId?',
            parse: parsePathParams('contactId', 'selectedPostId'),
          },
          Channel: {
            path: 'group/:groupId/channel/:channelId/:selectedPostId?',
            parse: parsePathParams('channelId', 'groupId', 'selectedPostId'),
          },
          NotesDetail: {
            path: 'group/:groupId/channel/:channelId/note/:noteId',
            parse: {
              ...parsePathParams('channelId', 'groupId'),
              noteId: Number,
            },
          },
          NotesFolder: {
            path: 'group/:groupId/channel/:channelId/folder/:folderId',
            parse: {
              ...parsePathParams('channelId', 'groupId'),
              folderId: Number,
            },
          },
          BucketFolder: {
            path: 'group/:groupId/channel/:channelId/bucket/folder/:folderId',
            parse: {
              ...parsePathParams('channelId', 'groupId'),
              folderId: Number,
            },
          },
          BucketFile: {
            path: 'group/:groupId/channel/:channelId/bucket/file/:entryId',
            parse: {
              ...parsePathParams('channelId', 'groupId'),
              entryId: Number,
            },
          },
          UniversalSearch: {
            path: 'search',
            stringify: { initialQuery: () => '' },
          },
          ChannelSearch: { path: 'channel/:channelId/search' },
          NotesSearch: {
            path: 'channel/:channelId/search-notes',
            parse: parsePathParams('channelId'),
          },
          ContextLensRuns: { path: 'lens/runs' },
          ContextLensRun: {
            path: 'lens/run/:botShip/:lensId',
            parse: parsePathParams('botShip', 'lensId'),
          },
          ScheduledTaskRuns: {
            path: 'tasks/:botShip/:taskId/runs',
            parse: parsePathParams('botShip', 'taskId'),
          },
          ScheduledTaskRun: {
            path: 'tasks/:botShip/:taskId/runs/:lensId',
            parse: parsePathParams('botShip', 'taskId', 'lensId'),
          },
          Post: postScreenConfig(),
          ProjectPanel: {
            path: 'group/:groupId/channel/:channelId/panel',
            parse: parsePathParams('channelId', 'groupId'),
          },
          WorkspaceActivity: {
            path: 'group/:groupId/activity',
            parse: parsePathParams('groupId'),
          },
          MediaViewer: 'media-viewer/:mediaType',
          ChatDetails: {
            path: 'chat-details/:chatType/:chatId',
            parse: parsePathParams('chatType', 'chatId'),
          },
          GroupSettings: {
            screens: {
              GroupMeta: {
                path: 'group/:groupId/meta',
                parse: parsePathParams('groupId'),
              },
              GroupMembers: {
                path: 'group/:groupId/members',
                parse: parsePathParams('groupId'),
              },
              ManageChannels: {
                path: 'group/:groupId/manage-channels',
                parse: parsePathParams('groupId'),
              },
              Privacy: {
                path: 'group/:groupId/privacy',
                parse: parsePathParams('groupId'),
              },
              GroupRoles: {
                path: 'group/:groupId/roles',
                parse: parsePathParams('groupId'),
              },
              EditChannelMeta: {
                path: 'group/:groupId/channel/:channelId/edit-meta',
                parse: parsePathParams('groupId', 'channelId'),
              },
              EditChannelPrivacy: {
                path: 'group/:groupId/channel/:channelId/edit-privacy',
                parse: parsePathParams('groupId', 'channelId'),
              },
            },
          },
          PlanetBots: 'settings/bots',
          BotSettings: 'settings/bots/:botShip',
          SecureVault: 'settings/secure-vault',
          AppSettings: 'app-settings',
          FeatureFlags: 'feature-flags',
          ManageAccount: 'manage-account',
          BlockedUsers: 'blocked-users',
          WompWomp: 'report-bug',
          AppInfo: 'app-info',
          PushNotificationSettings: 'push-notification-settings',
        },
      },
    },
  },
});

export const getDesktopLinkingConfig = (): DesktopLinkingOptions => ({
  prefixes: [],
  config: {
    screens: {
      Root: {
        path: BASE_PATH,
        initialRouteName: 'Home',
        screens: {
          BotChat: {
            path: 'bot',
            screens: {
              ChannelRoot: '',
              ChannelSearch: 'search',
              UserProfile: {
                path: 'profile/:userId',
                parse: parsePathParams('userId'),
              },
              EditProfile: {
                path: 'profile/:userId/edit',
                parse: parsePathParams('userId'),
              },
              ChatDetails: {
                path: 'details/:chatType/:chatId',
                parse: parsePathParams('chatType', 'chatId'),
              },
              ChatVolume: {
                path: 'notifications/:chatType/:chatId',
                parse: parsePathParams('chatType', 'chatId'),
              },
              Post: {
                path: 'post/:authorId/:postId',
                parse: parsePathParams('authorId', 'postId'),
              },
              MediaViewer: {},
            },
          },
          Activity: 'activity',
          Contacts: 'contacts',
          Home: {
            path: '',
            screens: {
              ChatList: '',
              Find: {
                path: 'search',
                screens: {
                  UniversalSearch: {
                    path: '',
                    stringify: { initialQuery: () => '' },
                  },
                  ChannelRoot: 'channel/:channelId',
                  Post: 'thread/:postId',
                  BucketFile: {
                    path: 'file/:channelId/:entryId',
                    parse: {
                      ...parsePathParams('channelId'),
                      entryId: Number,
                    },
                  },
                  BucketFolder: {
                    path: 'folder/:channelId/:folderId',
                    parse: {
                      ...parsePathParams('channelId'),
                      folderId: Number,
                    },
                  },
                  NotesDetail: {
                    path: 'note/:channelId/:noteId',
                    parse: {
                      ...parsePathParams('channelId'),
                      noteId: Number,
                    },
                  },
                },
              },
              GroupChannels: 'group/:groupId',
              DM: {
                path: 'dm/:channelId',
                parse: parsePathParams('channelId'),
                screens: {
                  ChannelRoot: '',
                },
              },
              GroupDM: {
                path: 'group-dm/:channelId/',
                parse: parsePathParams('channelId'),
                screens: {
                  ChannelRoot: '',
                },
              },
              ChatDetails: {
                path: 'chat-details/:chatType/:chatId',
                parse: parsePathParams('chatType', 'chatId'),
              },
              Channel: {
                initialRouteName: 'ChannelRoot',
                path: 'group/:groupId/channel/:channelId',
                parse: parsePathParams('channelId', 'groupId'),
                screens: {
                  ChannelRoot: {
                    path: '',
                  },
                  UserProfile: {
                    path: 'profile/:userId',
                    parse: parsePathParams('userId'),
                    exact: true,
                  },
                  EditProfile: {
                    path: 'profile/:userId/edit',
                    parse: parsePathParams('userId'),
                    exact: true,
                  },
                  ChannelMembers: {
                    path: 'group/:groupId/channel/:channelId/members',
                    parse: parsePathParams('channelId'),
                    exact: true,
                  },
                  ChannelMeta: {
                    path: 'group/:groupId/channel/:channelId/meta',
                    parse: parsePathParams('channelId'),
                    exact: true,
                  },
                  // Opened over the workspace's main chat, which is the
                  // channel in the path.
                  // Over the workspace's main chat, the channel in the path;
                  // its groupId reaches the screen through initialParams.
                  WorkspaceActivity: 'activity',
                  GroupSettings: {},
                  ChannelSearch: {},
                  NotesDetail: {
                    path: 'note/:noteId',
                    parse: { noteId: Number },
                  },
                  NotesFolder: {
                    path: 'folder/:folderId',
                    parse: { folderId: Number },
                  },
                  BucketFolder: {
                    path: 'bucket/folder/:folderId',
                    parse: { folderId: Number },
                  },
                  BucketFile: {
                    path: 'bucket/file/:entryId',
                    parse: { entryId: Number },
                  },
                  Post: postScreenConfig(),
                  MediaViewer: {},
                },
              },
            },
          },
          Settings: {
            path: 'settings',
            screens: {
              SettingsEmpty: '',
              PlanetBots: 'bots',
              BotSettings: 'bots/:botShip',
              ContextLensRun: {
                path: 'bots/:botShip/runs/:lensId',
                parse: parsePathParams('botShip', 'lensId'),
              },
              SecureVault: 'secure-vault',
            },
          },
        },
      },
    },
  },
});

const postScreenConfig = () => ({
  path: BASE_PATH + '/group/:groupId/channel/:channelId/post/:authorId/:postId',
  parse: parsePathParams('groupId', 'channelId', 'authorId', 'postId'),
  exact: true,
});

function parsePathParams(...keys: string[]) {
  return Object.fromEntries(
    keys.map((k) => {
      return [k, (value: string) => decodeURIComponent(value)];
    })
  );
}

export function isBasePath(pathname: string) {
  return pathname === BASE_PATH || `${pathname}/` === BASE_PATH;
}
