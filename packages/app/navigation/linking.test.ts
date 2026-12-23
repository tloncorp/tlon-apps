import { getPathFromState, getStateFromPath } from '@react-navigation/core';
import { describe, expect, test } from 'vitest';

import { getDesktopLinkingConfig, getMobileLinkingConfig } from './linking';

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

describe('planet bot settings', () => {
  for (const [variant, config] of [
    ['mobile', getMobileLinkingConfig().config!],
    ['desktop', getDesktopLinkingConfig().config!],
  ] as const) {
    test(`${variant} addresses the roster and an individual bot by identity`, () => {
      expect(
        routesFor('/apps/groups/settings/bots', config).at(-1)
      ).toMatchObject({
        name: 'PlanetBots',
      });
      expect(
        routesFor('/apps/groups/settings/bots/~scout', config).at(-1)
      ).toMatchObject({
        name: 'BotSettings',
        params: { botShip: '~scout' },
      });
    });
  }
});

test('universal search opens on both layouts without serializing the query', () => {
  const check = (config: Parameters<typeof getStateFromPath>[1]) => {
    const path = '/apps/groups/search?initialQuery=private-query';
    const state = getStateFromPath(path, config)!;
    expect(routesFor(path, config).at(-1)).toMatchObject({
      name: 'UniversalSearch',
      params: { initialQuery: 'private-query' },
    });
    expect(getPathFromState(state, config)).not.toContain('private-query');
  };
  check(getMobileLinkingConfig().config);
  check(getDesktopLinkingConfig().config);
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
