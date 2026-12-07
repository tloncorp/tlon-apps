import { afterEach, describe, expect, it, vi } from 'vitest';

import { WORKSPACE_HELLO_TEXT } from '../workspace-layout.js';
import {
  createGroupHelloScheduler,
  resolveGreetMainChat,
} from './group-hello.js';

const FLAG = '~nec/kitchen';
const GENERAL = 'chat/~nec/general';

describe('group-hello', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('waits for both joined seat and active main chat', () => {
    const base = {
      [FLAG]: {
        meta: { title: 'Kitchen' },
        blob: JSON.stringify({ version: 2, mainChat: GENERAL }),
        seats: { '~zod': { roles: [], joined: 1700000000000 } },
        channels: { [GENERAL]: { meta: { title: 'General' }, readers: [] } },
        'active-channels': [GENERAL],
      },
    };
    expect(
      resolveGreetMainChat({ botShip: '~zod', flag: FLAG, groupsV3: base })
    ).toBe(GENERAL);

    // Main chat not active yet
    expect(
      resolveGreetMainChat({
        botShip: '~zod',
        flag: FLAG,
        groupsV3: { [FLAG]: { ...base[FLAG], 'active-channels': [] } },
      })
    ).toBeNull();

    // Seat not joined yet
    expect(
      resolveGreetMainChat({
        botShip: '~zod',
        flag: FLAG,
        groupsV3: {
          [FLAG]: {
            ...base[FLAG],
            seats: { '~zod': { roles: [], joined: 0 } },
          },
        },
      })
    ).toBeNull();
  });

  it('polls until ready and posts hello once', async () => {
    vi.useFakeTimers();
    let calls = 0;
    const postHello = vi.fn(async () => undefined);
    const scheduler = createGroupHelloScheduler({
      botShip: '~zod',
      intervalMs: 100,
      maxTries: 5,
      scryGroupsV3: vi.fn(async () => {
        calls += 1;
        return {
          [FLAG]: {
            seats: { '~zod': { roles: [], joined: 1700000000000 } },
            channels: {
              [GENERAL]: { meta: { title: 'General' }, readers: [] },
            },
            'active-channels': calls >= 2 ? [GENERAL] : [],
          },
        };
      }),
      postHello,
    });

    scheduler.schedule(FLAG);
    await vi.advanceTimersByTimeAsync(100);
    expect(postHello).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(100);
    expect(postHello).toHaveBeenCalledTimes(1);
    expect(postHello).toHaveBeenCalledWith(GENERAL, WORKSPACE_HELLO_TEXT);
    scheduler.stop();
  });
});
