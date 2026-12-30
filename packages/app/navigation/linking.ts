import {
  findFocusedRoute,
  getPathFromState,
  getStateFromPath,
} from '@react-navigation/core';
import type { LinkingOptions } from '@react-navigation/native';

import { screenNameFromChannelId } from './routeHelpers';
import {
  DesktopBasePathStackParamList,
  MobileBasePathStackParamList,
  RootStackParamList,
} from './types';

export const BASE_PATH = '/apps/groups/';
const searchStringify = { initialQuery: () => '', continuation: () => '' };

// A flag (~ship/name) or nest (kind/~ship/name) is one route param even
// when its slashes are visible. Single segments also match old encoded links.
const flag = '~[a-z-]+/[a-z0-9-]+';
const nest = `[a-z]+/${flag}`;
const groupPath = `group/:groupId(${flag}|[^/]+)`;
const channelId = `:channelId(${nest}|[^/]+)`;
const channelPath = `${groupPath}/channel/${channelId}`;
const chatPath = `:chatType/:chatId(${nest}|${flag}|[^/]+)`;
const dmPath = 'dm/:channelId';
const groupDmPath = 'group-dm/:channelId';
const messagesPrefix = 'messages/';
const postPath = 'post/:authorId/:postId';
const postPaths = {
  Channel: `${channelPath}/${postPath}`,
  DM: `${dmPath}/${postPath}`,
  GroupDM: `${groupDmPath}/${postPath}`,
};

function desktopChat(path: string, prefix = '') {
  return {
    path,
    initialRouteName: 'ChannelRoot',
    screens: {
      ChannelRoot: '',
      // A full pattern puts the conversation IDs on Post itself so a
      // layout change can reconstruct the thread from the focused route.
      Post: { path: `${BASE_PATH}${prefix}${path}/${postPath}`, exact: true },
    },
  } as const;
}

const desktopChannel = desktopChat(channelPath);

// Narrow web can open links from either desktop drawer. Older narrow links
// put selectedPostId in the path instead of the query.
function mobileChat(path: string) {
  return {
    path,
    alias: [`${path}/:selectedPostId`, `${messagesPrefix}${path}`],
  };
}

// Only unescape separators in flag and nest positions. Other IDs can have
// literal slashes, e.g. a run ID must stay a single URL segment.
const encodedIds = new RegExp(
  `/(?:group/${flag.replace('/', '%2[Ff]')}|` +
    `(?:channel|search/(?:file|folder|note))/${nest.replaceAll('/', '%2[Ff]')})(?=/|$)`,
  'g'
);

// React Navigation includes the focused screen's initialParams in the query.
// These control the navigator or the return trip and can't be bookmarked.
const navigationParams = new Set([
  'screen',
  'params',
  'state',
  'pop',
  'initial',
  'merge',
  'path',
  'returnScreen',
  'returnParams',
  'onSave',
]);

function normalizeWebPath(path: string) {
  const [pathname, query] = path.split(/\?(.*)/s);
  const readable = pathname.replace(encodedIds, (id) =>
    id.replace(/%2F/gi, '/')
  );
  if (!query) {
    return readable;
  }

  // Keep the original escaping of any remaining query values.
  const search = query
    .split('&')
    .filter((part) => {
      const [key, value] = part.split('=');
      if (
        navigationParams.has(key) ||
        (value === '' && Object.hasOwn(searchStringify, key))
      ) {
        return false;
      }
      if (key === 'groupId' || key === 'channelId') {
        const id = value?.replace(/%2F/gi, '/');
        const prefixes =
          key === 'groupId' ? ['group'] : ['channel', 'dm', 'group-dm'];
        return !prefixes.some((prefix) =>
          `${readable}/`.includes(`/${prefix}/${id}/`)
        );
      }
      return true;
    })
    .join('&');
  return search ? `${readable}?${search}` : readable;
}

// React Navigation reuses a parsed route's path on reload and history changes.
// Normalize it on the way in as well as when navigating in the app.
const getWebStateFromPath: typeof getStateFromPath = (path, config) =>
  getStateFromPath(normalizeWebPath(path), config);

const getWebPathFromState: typeof getPathFromState = (state, config) =>
  normalizeWebPath(getPathFromState(state, config));

// Narrow web has one Post screen for all three types of conversation. An
// alias only affects parsing, so choose the same path when writing the URL.
const postConfig = { path: BASE_PATH, screens: postPaths };
const getMobilePathFromState: typeof getPathFromState = (state, config) => {
  const route = findFocusedRoute(state);
  if (route?.name !== 'Post') {
    return getWebPathFromState(state, config);
  }

  const params = route.params as RootStackParamList['Post'];
  const name = screenNameFromChannelId(params.channelId);
  return getWebPathFromState({ routes: [{ name, params }] }, postConfig);
};

export const getMobileLinkingConfig = () => ({
  prefixes: [],
  getPathFromState: getMobilePathFromState,
  getStateFromPath: getWebStateFromPath,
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
              ChatList: { path: 'ChatList', alias: [messagesPrefix] },
              Activity: 'activity',
              Settings: 'settings',
            },
          },
          Contacts: 'contacts',
          DM: mobileChat(dmPath),
          GroupDM: mobileChat(groupDmPath),
          Channel: mobileChat(channelPath),
          NotesDetail: {
            path: `${channelPath}/note/:noteId`,
            parse: { noteId: Number },
          },
          NotesFolder: {
            path: `${channelPath}/folder/:folderId`,
            parse: { folderId: Number },
          },
          BucketFolder: {
            path: `${channelPath}/bucket/folder/:folderId`,
            parse: { folderId: Number },
          },
          BucketFile: {
            path: `${channelPath}/bucket/file/:entryId`,
            parse: { entryId: Number },
          },
          UniversalSearch: {
            path: 'search',
            stringify: searchStringify,
          },
          ChannelSearch: `channel/${channelId}/search`,
          NotesSearch: `channel/${channelId}/search-notes`,
          ContextLensRuns: { path: 'lens/runs' },
          ContextLensRun: 'lens/run/:botShip/:lensId',
          ScheduledTaskRuns: 'tasks/:botShip/:taskId/runs',
          ScheduledTaskRun: 'tasks/:botShip/:taskId/runs/:lensId',
          Post: {
            path: postPaths.Channel,
            alias: [
              postPaths.DM,
              postPaths.GroupDM,
              ...Object.values(postPaths).map(
                (path) => `${messagesPrefix}${path}`
              ),
            ],
          },
          ProjectPanel: `${channelPath}/panel`,
          WorkspaceActivity: `${groupPath}/activity`,
          MediaViewer: 'media-viewer/:mediaType',
          ChatDetails: `chat-details/${chatPath}`,
          GroupSettings: {
            screens: {
              GroupMeta: `${groupPath}/meta`,
              GroupMembers: `${groupPath}/members`,
              ManageChannels: `${groupPath}/manage-channels`,
              Privacy: `${groupPath}/privacy`,
              GroupRoles: `${groupPath}/roles`,
              EditChannelMeta: `${channelPath}/edit-meta`,
              EditChannelPrivacy: `${channelPath}/edit-privacy`,
            },
          },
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
  } satisfies LinkingOptions<MobileBasePathStackParamList>['config'],
});

export const getDesktopLinkingConfig = () => ({
  prefixes: [],
  getPathFromState: getWebPathFromState,
  getStateFromPath: getWebStateFromPath,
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
              UserProfile: 'profile/:userId',
              EditProfile: 'profile/:userId/edit',
              ChatDetails: `details/${chatPath}`,
              ChatVolume: `notifications/${chatPath}`,
              Post: postPath,
              MediaViewer: {},
            },
          },
          Activity: 'activity',
          Contacts: 'contacts',
          Messages: {
            path: messagesPrefix,
            screens: {
              ChatList: { path: '', screens: { Messages: '' } },
              DM: desktopChat(dmPath, messagesPrefix),
              GroupDM: desktopChat(groupDmPath, messagesPrefix),
              Channel: desktopChat(channelPath, messagesPrefix),
            },
          },
          Home: {
            path: '',
            screens: {
              ChatList: '',
              Find: {
                path: 'search',
                screens: {
                  UniversalSearch: {
                    path: '',
                    stringify: searchStringify,
                  },
                  ChannelRoot: `channel/${channelId}`,
                  Post: 'thread/:postId',
                  BucketFile: {
                    path: `file/${channelId}/:entryId`,
                    parse: { entryId: Number },
                  },
                  BucketFolder: {
                    path: `folder/${channelId}/:folderId`,
                    parse: { folderId: Number },
                  },
                  NotesDetail: {
                    path: `note/${channelId}/:noteId`,
                    parse: { noteId: Number },
                  },
                },
              },
              GroupChannels: groupPath,
              DM: desktopChat(dmPath),
              GroupDM: desktopChat(groupDmPath),
              ChatDetails: `chat-details/${chatPath}`,
              Channel: {
                ...desktopChannel,
                screens: {
                  ...desktopChannel.screens,
                  UserProfile: {
                    path: 'profile/:userId',
                    exact: true,
                  },
                  EditProfile: {
                    path: 'profile/:userId/edit',
                    exact: true,
                  },
                  ChannelMembers: {
                    path: `${channelPath}/members`,
                    exact: true,
                  },
                  ChannelMeta: {
                    path: `${channelPath}/meta`,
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
                  MediaViewer: {},
                },
              },
            },
          },
          Settings: {
            path: 'settings',
            screens: {
              SettingsEmpty: '',
              SecureVault: 'secure-vault',
            },
          },
        },
      },
    },
  } satisfies LinkingOptions<DesktopBasePathStackParamList>['config'],
});

export function isBasePath(pathname: string) {
  return pathname === BASE_PATH || `${pathname}/` === BASE_PATH;
}
