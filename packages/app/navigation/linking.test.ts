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
