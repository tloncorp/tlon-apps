import { beforeEach, expect, test, vi } from 'vitest';

import BootHelpers from './bootHelpers';

const state = vi.hoisted(() => ({
  started: false,
  team: false,
  inviter: false,
  group: null as null | 'preview' | 'invited' | 'joined',
}));
vi.mock('@tloncorp/api', () => ({}));
vi.mock('@tloncorp/shared', () => ({ createDevLogger: () => ({}) }));
vi.mock('@tloncorp/shared/store', () => ({
  getSession: () => ({ startTime: state.started ? 1 : undefined }),
}));
vi.mock('@tloncorp/shared/db', () => ({
  getChannel: async ({ id }: { id: string }) =>
    (id === '~ten' ? state.inviter : state.team)
      ? { id, isDmInvite: true }
      : null,
  getGroup: async ({ id }: { id: string }) =>
    state.group
      ? {
          id,
          haveInvite: state.group === 'invited',
          currentUserIsMember: state.group === 'joined',
        }
      : null,
  getPersonalGroup: async () => null,
  getBotHomeGroup: async () => null,
}));
vi.mock('../utils/posthog', () => ({}));

const inviter = { id: 'link', inviterUserId: '~ten', shouldAutoJoin: true };
const check = BootHelpers.getInvitedGroupAndDm;
beforeEach(() => {
  state.started = false;
  state.team = false;
  state.inviter = false;
  state.group = null;
});

test('without a link, waits for the welcome DM or the initial DM snapshot', async () => {
  expect((await check(null)).ready).toBe(false);
  state.team = true;
  expect((await check(null)).ready).toBe(true);
  state.team = false;
  state.started = true;
  expect((await check(null)).ready).toBe(true);
});

test('the inviter DM can be accepted even if the welcome DM never arrives', async () => {
  state.started = true;
  const link = { ...inviter, inviteType: 'user' as const };
  expect((await check(link)).ready).toBe(false);
  state.inviter = true;
  state.started = false;
  expect((await check(link)).ready).toBe(false);
  state.started = true;
  expect(await check(link)).toMatchObject({
    ready: true,
    invitedDm: { id: '~ten' },
    tlonTeamDM: null,
  });
});

test('a workspace invite still requires both the group and its inviter', async () => {
  state.started = true;
  const link = {
    ...inviter,
    inviteType: 'group' as const,
    invitedGroupId: '~ten/club',
  };
  state.inviter = true;
  expect((await check(link)).ready).toBe(false);
  state.group = 'preview';
  expect((await check(link)).ready).toBe(false);
  state.group = 'invited';
  state.inviter = false;
  expect((await check(link)).ready).toBe(false);
  state.inviter = true;
  expect((await check(link)).ready).toBe(true);
  state.group = 'joined';
  expect((await check(link)).ready).toBe(true);
});
