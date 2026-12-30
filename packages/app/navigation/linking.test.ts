import {
  findFocusedRoute,
  getPathFromState,
  getStateFromPath,
} from '@react-navigation/core';
import { describe, expect, test } from 'vitest';

import { getDesktopLinkingConfig, getMobileLinkingConfig } from './linking';
import { getDesktopChannelRoute } from './routeHelpers';

type Route = {
  name: string;
  params?: object;
  state?: { routes: Route[] };
};

// The innermost route a path resolves to, the screen it opens.
function routesFor(
  path: string,
  config: Parameters<typeof getStateFromPath>[1] = getMobileLinkingConfig()
    .config!
): Route[] {
  const state = getStateFromPath(path, config);
  const routes: Route[] = [];
  let route = state?.routes.at(-1) as Route | undefined;
  while (route) {
    routes.push(route);
    route = route.state?.routes.at(-1);
  }
  return routes;
}

function screenFor(path: string): Route | undefined {
  return routesFor(path).at(-1);
}

describe('mobile linking', () => {
  test('decodes an escaped path segment exactly once', () => {
    const linking = getMobileLinkingConfig();
    const path = '/apps/groups/tasks/~bot/job%2F50%25/runs/lens%252F1';
    const state = linking.getStateFromPath(path, linking.config)!;
    expect(findFocusedRoute(state)?.params).toMatchObject({
      taskId: 'job/50%',
      lensId: 'lens%2F1',
    });
    expect(linking.getPathFromState(state, linking.config)).toBe(path);
  });

  test.each(['dm/~ten', 'group-dm/0v3.abc'])(
    'opens a Messages thread under %s without inventing a workspace',
    (chat) => {
      const linking = getMobileLinkingConfig();
      const path = `${chat}/post/~zod/123.456`;
      const state = linking.getStateFromPath(
        `/apps/groups/messages/${path}`,
        linking.config
      )!;
      expect(findFocusedRoute(state)?.name).toBe('Post');
      expect(linking.getPathFromState(state, linking.config)).toBe(
        `/apps/groups/${path}`
      );
    }
  );

  test('omits the in-app return route when creating a role', () => {
    const linking = getMobileLinkingConfig();
    const params = {
      groupId: '~zod/kitchen',
      returnScreen: 'EditChannelPrivacy',
      returnParams: { groupId: '~zod/kitchen', channelId: 'chat/~zod/main' },
    };
    const settings = {
      name: 'GroupSettings',
      state: { routes: [{ name: 'AddRole', params }] },
    };
    const state = { routes: [{ name: 'Root', state: { routes: [settings] } }] };
    expect(linking.getPathFromState(state, linking.config)).toBe(
      '/apps/groups/AddRole?groupId=~zod%2Fkitchen'
    );
  });

  test('opens a task run history and one run from their paths', () => {
    expect(screenFor('/apps/groups/tasks/~bot/job-1/runs')).toMatchObject({
      name: 'ScheduledTaskRuns',
      params: { botShip: '~bot', taskId: 'job-1' },
    });
    expect(
      screenFor('/apps/groups/tasks/~bot/job-1/runs/lens-1')
    ).toMatchObject({
      name: 'ScheduledTaskRun',
      params: { botShip: '~bot', taskId: 'job-1', lensId: 'lens-1' },
    });
  });
});

describe('desktop linking', () => {
  test('keeps nested navigation instructions and repeated IDs out of channel URLs', () => {
    const linking = getDesktopLinkingConfig();
    const { screen, params } = getDesktopChannelRoute(
      'Home',
      'chat/~zod/main',
      '~zod/kitchen',
      '123.456'
    ).params;
    // ChannelStack passes the drawer params to ChannelRoot as initialParams.
    const channel = {
      name: screen,
      params,
      state: { routes: [{ name: params.screen, params }] },
    };
    const home = { name: 'Home', state: { routes: [channel] } };
    const state = { routes: [{ name: 'Root', state: { routes: [home] } }] };
    expect(linking.getPathFromState(state, linking.config)).toBe(
      '/apps/groups/group/~zod/kitchen/channel/chat/~zod/main?selectedPostId=123.456'
    );
  });

  test('opens the full-width bot DM from /bot', () => {
    const routes = routesFor(
      '/apps/groups/bot',
      getDesktopLinkingConfig().config!
    );
    expect(routes.map((route) => route.name)).toEqual([
      'Root',
      'BotChat',
      'ChannelRoot',
    ]);
    expect(
      getPathFromState(
        {
          routes: [
            {
              name: 'Root',
              state: {
                routes: [
                  {
                    name: 'BotChat',
                    state: {
                      routes: [{ name: 'ChannelRoot' }],
                    },
                  },
                ],
              },
            },
          ],
        },
        getDesktopLinkingConfig().config!
      )
    ).toBe('/apps/groups/bot');
  });

  test('opens workspace Activity over the main chat it names', () => {
    const routes = routesFor(
      '/apps/groups/group/~zod%2Fkitchen/channel/chat%2F~zod%2Fmain/activity',
      getDesktopLinkingConfig().config!
    );
    expect(routes.map((route) => route.name)).toEqual([
      'Root',
      'Home',
      'Channel',
      'WorkspaceActivity',
    ]);
    expect(routes[2]).toMatchObject({
      params: { groupId: '~zod/kitchen', channelId: 'chat/~zod/main' },
    });
  });
});

test.each([
  ['narrow', getMobileLinkingConfig()],
  ['wide', getDesktopLinkingConfig()],
] as const)(
  '%s web reads old and new channel bookmarks and writes the same readable URL',
  (_, linking) => {
    const config: Parameters<typeof getStateFromPath>[1] = linking.config;
    const path =
      '/apps/groups/group/~zod/kitchen/channel/chat/~zod/main?selectedPostId=123.456';
    const oldPath =
      '/apps/groups/group/~zod%2Fkitchen/channel/chat%2F~zod%2Fmain' +
      '?channelId=chat%2F~zod%2Fmain&groupId=~zod%2Fkitchen&screen=ChannelRoot&pop=true&params=%5Bobject%20Object%5D&selectedPostId=123.456';
    for (const url of [oldPath, path]) {
      const state = linking.getStateFromPath(url, config)!;
      expect(findFocusedRoute(state)).toMatchObject({
        path,
        params: { selectedPostId: '123.456' },
      });
      expect(linking.getPathFromState(state, config)).toBe(path);
    }
  }
);

test('universal search omits the query and filters from mobile and desktop URLs', () => {
  const check = (config: Parameters<typeof getStateFromPath>[1]) => {
    const path =
      '/apps/groups/search?initialQuery=private-query&continuation=private-filter';
    const state = getStateFromPath(path, config)!;
    expect(routesFor(path, config).at(-1)).toMatchObject({
      name: 'UniversalSearch',
      params: { initialQuery: 'private-query' },
    });
    expect(getPathFromState(state, config)).not.toContain('private-');
  };
  check(getMobileLinkingConfig().config);
  check(getDesktopLinkingConfig().config);
});

test('keeps group and channel scope when they are only in the query', () => {
  const linking = getDesktopLinkingConfig();
  const path =
    '/apps/groups/search?channelId=chat%2F~zod%2Fmain&groupId=~zod%2Fkitchen';
  const state = linking.getStateFromPath(
    path + '&initialQuery=private-query&continuation=private-filter',
    linking.config
  )!;
  expect(findFocusedRoute(state)?.params).toMatchObject({
    channelId: 'chat/~zod/main',
    groupId: '~zod/kitchen',
  });
  expect(linking.getPathFromState(state, linking.config)).toBe(path);
});

test('desktop search result links parse numeric file, folder and note IDs', () => {
  const config = getDesktopLinkingConfig().config!;
  expect(
    routesFor('/apps/groups/search/file/buckets%2F~zod%2Ffiles/42', config).at(
      -1
    )
  ).toMatchObject({
    name: 'BucketFile',
    params: { channelId: 'buckets/~zod/files', entryId: 42 },
  });
  expect(
    routesFor('/apps/groups/search/folder/buckets%2F~zod%2Ffiles/7', config).at(
      -1
    )
  ).toMatchObject({
    name: 'BucketFolder',
    params: { channelId: 'buckets/~zod/files', folderId: 7 },
  });
  expect(
    routesFor('/apps/groups/search/note/notes%2F~zod%2Fbook/99', config).at(-1)
  ).toMatchObject({
    name: 'NotesDetail',
    params: { channelId: 'notes/~zod/book', noteId: 99 },
  });
});
