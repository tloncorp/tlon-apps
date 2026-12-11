import * as api from '@tloncorp/api';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { appendToPostBlob } from '../logic';
import {
  agentGroupOnboardingTesting,
  buildAgentGroupTitle,
  getOwnAgentShipId,
} from './agentGroupOnboarding';
import { upsertDmChannel } from './channelActions';
import { finalizeAndSendPost } from './postActions';

vi.mock('./postActions', () => ({
  finalizeAndSendPost: vi.fn(async () => undefined),
}));
vi.mock('./channelActions', () => ({
  createChannel: vi.fn(),
  deleteChannel: vi.fn(),
  unpinItem: vi.fn(),
  upsertDmChannel: vi.fn(
    async ({ participants }: { participants: string[] }) => ({
      id: participants[0],
      type: 'dm',
    })
  ),
}));

describe('ensureIntroRequest', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(api, 'getCurrentUserId').mockReturnValue('~zod');
    vi.spyOn(api, 'getChannelPosts').mockResolvedValue({
      posts: [],
    } as unknown as Awaited<ReturnType<typeof api.getChannelPosts>>);
  });

  it('makes the bot DM row locally before the first-run intro is sent there', async () => {
    await agentGroupOnboardingTesting.ensureIntroRequest(
      '~zod/home',
      { channelId: '~bot', channelType: 'dm' },
      true,
      false
    );
    expect(upsertDmChannel).toHaveBeenCalledWith({ participants: ['~bot'] });
    expect(vi.mocked(upsertDmChannel).mock.invocationCallOrder[0]).toBeLessThan(
      vi.mocked(finalizeAndSendPost).mock.invocationCallOrder[0]
    );
    expect(finalizeAndSendPost).toHaveBeenCalledWith(
      expect.objectContaining({
        channelId: '~bot',
        channelType: 'dm',
        content: [''],
      }),
      { rejectOnDefinitiveFailure: true }
    );
  });

  it('leaves a workspace chat alone; its row arrived with the group', async () => {
    await agentGroupOnboardingTesting.ensureIntroRequest(
      '~zod/home',
      { channelId: 'chat/~zod/general', channelType: 'chat' },
      false,
      false
    );
    expect(upsertDmChannel).not.toHaveBeenCalled();
    expect(finalizeAndSendPost).toHaveBeenCalledTimes(1);
  });
});

describe('buildAgentGroupTitle', () => {
  it('names each purpose from its selected topic', () => {
    expect(
      buildAgentGroupTitle({
        purposeId: 'agent-daily-digest',
        topics: ['Peptides'],
      })
    ).toBe('Peptides Updates');
    expect(
      buildAgentGroupTitle({
        purposeId: 'agent-learning',
        topics: ['Music theory'],
      })
    ).toBe('Learning Music theory');
    expect(
      buildAgentGroupTitle({
        purposeId: 'agent-research',
        topics: ['Open hardware'],
      })
    ).toBe('Open hardware Research');
  });

  it('summarizes multiple topics without creating an unbounded title', () => {
    expect(
      buildAgentGroupTitle({
        purposeId: 'agent-research',
        topics: ['Peptides', 'Mycology'],
      })
    ).toBe('Peptides + 1 more Research');
    expect(
      buildAgentGroupTitle({
        purposeId: 'agent-research',
        topics: ['Peptides', 'Mycology', 'Longevity'],
      })
    ).toBe('Peptides + 2 more Research');
    expect(
      buildAgentGroupTitle({
        purposeId: 'agent-daily-digest',
        topics: ['A'.repeat(200)],
      }).length
    ).toBeLessThanOrEqual(48);
    expect(
      buildAgentGroupTitle({
        purposeId: 'agent-daily-digest',
        topics: [
          'Chicago weather and school closures',
          'CTA delays and service changes',
        ],
      })
    ).toBe('Chicago weather + 1 more Updates');
    expect(
      buildAgentGroupTitle({
        purposeId: 'agent-research',
        topics: ['Private equity ownership of Pennsylvania nursing homes'],
      })
    ).toBe('Private equity Research');
    expect(
      buildAgentGroupTitle({
        purposeId: 'agent-daily-digest',
        topics: ['Community garden unfinished items'],
      })
    ).toBe('Community garden Updates');
  });

  it('uses the concrete topic even when the purpose is generic', () => {
    expect(
      buildAgentGroupTitle({
        purposeId: 'agent-daily-digest',
        topics: ['nervous rescue dog'],
      })
    ).toBe('nervous rescue dog Updates');
  });
});

describe('agent intro request', () => {
  it('keeps device scheduling context without enrolling a campaign', () => {
    const resolved = Intl.DateTimeFormat().resolvedOptions();
    expect(
      agentGroupOnboardingTesting.buildIntroRequest('~zod/group', true, false)
    ).toEqual({
      type: 'tlon-agent-intro-request',
      version: 1,
      groupId: '~zod/group',
      isFirstGroup: true,
      clientTimezone: resolved.timeZone?.trim() || 'UTC',
      clientLocale: resolved.locale?.trim() || 'en-US',
      timezone: resolved.timeZone?.trim() || 'UTC',
    });
  });
});

describe('onboarding group title replacement', () => {
  const lock = {
    createdAt: 1,
    canRenameGroup: true,
    initialGroupTitle: 'My agent group',
    generatedGroupTitle: 'Peptides Digest',
  };

  it('allows placeholders and the last onboarding-generated title', () => {
    expect(
      agentGroupOnboardingTesting.isAgentGroupTitleRenameEligible(
        lock,
        'My agent group'
      )
    ).toBe(true);
    expect(
      agentGroupOnboardingTesting.isAgentGroupTitleRenameEligible(
        lock,
        'Peptides Digest'
      )
    ).toBe(true);
  });

  it('preserves genuine user edits', () => {
    expect(
      agentGroupOnboardingTesting.isAgentGroupTitleRenameEligible(
        lock,
        'Dan’s group'
      )
    ).toBe(false);
  });
});

describe('agent group furnishing retry', () => {
  it('recognizes a completed pending group from its durable intro request', () => {
    const intro = {
      authorId: '~zod',
      blob: appendToPostBlob(undefined, {
        type: 'tlon-agent-intro-request',
        version: 1,
        groupId: '~zod/completed',
      }),
    } as never;

    expect(
      agentGroupOnboardingTesting.historyHasAgentIntroRequest(
        [intro],
        '~zod',
        '~zod/completed'
      )
    ).toBe(true);
    expect(
      agentGroupOnboardingTesting.historyHasAgentIntroRequest(
        [intro],
        '~zod',
        '~zod/still-pending'
      )
    ).toBe(false);
  });

  it('deletes only this client’s proven-new notebook when it loses the race', () => {
    const first = { id: 'notes/~zod/zeta', title: 'Updates' } as never;
    const second = { id: 'notes/~zod/alpha', title: 'Updates' } as never;

    expect(
      agentGroupOnboardingTesting.chooseCreatedNotebookResolution(
        [first, second],
        'notes/~zod/zeta'
      )
    ).toEqual({ created: first, keeper: second });
  });

  it('never chooses an existing or unproven notebook for deletion', () => {
    expect(() =>
      agentGroupOnboardingTesting.chooseCreatedNotebookResolution(
        [
          { id: 'notes/~zod/alpha', title: 'Updates' } as never,
          { id: 'notes/~zod/project', title: 'Project' } as never,
        ],
        'notes/~zod/alpha'
      )
    ).toThrow('multiple notebooks');
    expect(() =>
      agentGroupOnboardingTesting.chooseCreatedNotebookResolution(
        [
          { id: 'notes/~zod/alpha', title: 'Updates' } as never,
          { id: 'notes/~zod/project', title: 'Project' } as never,
        ],
        'notes/~zod/missing'
      )
    ).toThrow('multiple notebooks');
  });

  it('waits for a pending create to return its authoritative chat', async () => {
    const groupWithoutChat = { id: '~zod/group', channels: [] } as never;
    const groupWithChat = {
      id: '~zod/group',
      channels: [{ id: 'chat/~zod/general', type: 'chat' }],
    } as never;
    const loadGroup = vi
      .fn()
      .mockResolvedValueOnce(groupWithoutChat)
      .mockRejectedValueOnce(new Error('not ready'))
      .mockResolvedValueOnce(groupWithChat);

    await expect(
      agentGroupOnboardingTesting.waitForPendingGroupWithChat(loadGroup, {
        attempts: 3,
        delayMs: 0,
      })
    ).resolves.toBe(groupWithChat);
    expect(loadGroup).toHaveBeenCalledTimes(3);
  });

  it('does not accept an incomplete pending group', async () => {
    const loadGroup = vi.fn().mockResolvedValue({
      id: '~zod/group',
      channels: [],
    });

    await expect(
      agentGroupOnboardingTesting.waitForPendingGroupWithChat(loadGroup, {
        attempts: 2,
        delayMs: 0,
      })
    ).rejects.toThrow('still creating its chat');
    expect(loadGroup).toHaveBeenCalledTimes(2);
  });

  it('keeps furnishing single-flight until completion settles', async () => {
    let finish!: () => void;
    const complete = new Promise<void>((resolve) => {
      finish = resolve;
    });
    const started = {
      group: {},
      chatChannel: {},
      agentShipId: '~bot',
      complete,
    } as never;
    const start = vi.fn(async () => started);
    const key = `test:${Math.random()}`;

    const first =
      await agentGroupOnboardingTesting.startAgentGroupFurnishingFlight(
        key,
        start
      );
    const second =
      await agentGroupOnboardingTesting.startAgentGroupFurnishingFlight(
        key,
        start
      );
    expect(start).toHaveBeenCalledTimes(1);
    expect(second.complete).toBe(first.complete);

    finish();
    await first.complete;
    await agentGroupOnboardingTesting.startAgentGroupFurnishingFlight(
      key,
      start
    );
    expect(start).toHaveBeenCalledTimes(2);
  });

  it('separates explicit group creations while keeping remount retries stable', () => {
    const keyFor = agentGroupOnboardingTesting.agentGroupFurnishingFlightKey;
    expect(keyFor({}, '~zod')).toBe('new:~zod');
    expect(keyFor({ requestId: 'first' }, '~zod')).toBe('first');
    expect(keyFor({ requestId: 'second' }, '~zod')).toBe('second');
    expect(keyFor({ groupId: '~zod/group' }, '~zod')).toBe('~zod/group');
  });

  it('continues to the required join when the cordon entry already exists', async () => {
    const add = vi.fn().mockRejectedValue(new Error('already allowed'));
    const join = vi.fn().mockResolvedValue(undefined);

    await expect(
      agentGroupOnboardingTesting.addCordonThenJoin(
        'hosted-ship',
        '~zod/home',
        'moon-zod',
        { add, join }
      )
    ).resolves.toBeUndefined();
    expect(join).toHaveBeenCalledWith('hosted-ship', '~zod/home', 'moon-zod');
  });

  it('retries the idempotent furnishing core once', async () => {
    const operation = vi
      .fn<[], Promise<string>>()
      .mockRejectedValueOnce(new Error('transient failure'))
      .mockResolvedValueOnce('furnished');

    await expect(
      agentGroupOnboardingTesting.retryAgentGroupFurnishCore(operation, {
        groupId: 'group-id',
        delayMs: 0,
      })
    ).resolves.toBe('furnished');
    expect(operation).toHaveBeenCalledTimes(2);
  });

  it('does not keep retrying after the second failure', async () => {
    const finalError = new Error('still unavailable');
    const operation = vi
      .fn<[], Promise<void>>()
      .mockRejectedValueOnce(new Error('transient failure'))
      .mockRejectedValueOnce(finalError);

    await expect(
      agentGroupOnboardingTesting.retryAgentGroupFurnishCore(operation, {
        groupId: 'group-id',
        delayMs: 0,
      })
    ).rejects.toBe(finalError);
    expect(operation).toHaveBeenCalledTimes(2);
  });

  it('retries agent standing until it succeeds', async () => {
    const operation = vi
      .fn<[], Promise<void>>()
      .mockRejectedValueOnce(new Error('join pending'))
      .mockRejectedValueOnce(new Error('admin pending'))
      .mockResolvedValueOnce(undefined);
    await expect(
      agentGroupOnboardingTesting.retryAgentStanding(operation, 'group-id', {
        startingDelay: 0,
      })
    ).resolves.toBeUndefined();
    expect(operation).toHaveBeenCalledTimes(3);
  });

  it('stops repairing agent standing after the bounded attempts', async () => {
    const finalError = new Error('still unavailable');
    const operation = vi.fn().mockRejectedValue(finalError);
    await expect(
      agentGroupOnboardingTesting.retryAgentStanding(operation, 'group-id', {
        startingDelay: 0,
        maxAttempts: 3,
      })
    ).rejects.toBe(finalError);
    expect(operation).toHaveBeenCalledTimes(3);
  });

  it('reveals after membership and an accepted admin grant without waiting for read-back', async () => {
    let finishVerification!: (group: unknown) => void;
    const verification = new Promise((resolve) => {
      finishVerification = resolve;
    });
    const joinedGroup = {
      id: '~zod/group',
      members: [{ contactId: '~bot', status: 'joined', roles: [] }],
    } as never;
    const adminGroup = {
      id: '~zod/group',
      members: [{ contactId: '~bot', status: 'joined', roles: ['admin'] }],
    } as never;
    const getGroup = vi
      .fn()
      .mockResolvedValueOnce(joinedGroup)
      .mockReturnValueOnce(verification);
    const addMembersToRole = vi.fn().mockResolvedValue(undefined);
    const onReadyToReveal = vi.fn();

    const reconciliation = agentGroupOnboardingTesting.reconcileAgentStanding({
      groupId: '~zod/group',
      agentShipId: '~bot',
      hostedShipId: 'zod',
      onReadyToReveal,
      deps: { getGroup, addMembersToRole },
    });

    await vi.waitFor(() => expect(onReadyToReveal).toHaveBeenCalledOnce());
    expect(addMembersToRole).toHaveBeenCalledWith({
      groupId: '~zod/group',
      roleId: 'admin',
      ships: ['~bot'],
    });

    let verificationFinished = false;
    void reconciliation.then(() => {
      verificationFinished = true;
    });
    await Promise.resolve();
    expect(verificationFinished).toBe(false);

    finishVerification(adminGroup);
    await expect(reconciliation).resolves.toBeUndefined();
  });

  it('does not reveal before the bot joins and the admin grant is accepted', async () => {
    const absentGroup = {
      id: '~zod/group',
      members: [],
    } as never;
    const joinedGroup = {
      id: '~zod/group',
      members: [{ contactId: '~bot', status: 'joined', roles: [] }],
    } as never;
    const adminGroup = {
      id: '~zod/group',
      members: [{ contactId: '~bot', status: 'joined', roles: ['admin'] }],
    } as never;
    const getGroup = vi
      .fn()
      .mockResolvedValueOnce(absentGroup)
      .mockResolvedValueOnce(joinedGroup)
      .mockResolvedValueOnce(adminGroup);
    const addCordonThenJoin = vi.fn().mockResolvedValue(undefined);
    const addMembersToRole = vi.fn().mockResolvedValue(undefined);
    const onReadyToReveal = vi.fn();

    await expect(
      agentGroupOnboardingTesting.reconcileAgentStanding({
        groupId: '~zod/group',
        agentShipId: '~bot',
        hostedShipId: 'zod',
        onReadyToReveal,
        deps: { getGroup, addCordonThenJoin, addMembersToRole },
      })
    ).resolves.toBeUndefined();

    expect(addCordonThenJoin.mock.invocationCallOrder[0]).toBeLessThan(
      addMembersToRole.mock.invocationCallOrder[0]!
    );
    expect(addMembersToRole.mock.invocationCallOrder[0]).toBeLessThan(
      onReadyToReveal.mock.invocationCallOrder[0]!
    );
    expect(onReadyToReveal).toHaveBeenCalledOnce();
  });
});

describe('isProvisionedAgentGroupTitle', () => {
  const owner = { id: '~zod', nicknames: ['Dan'] };

  it('recognises the titles Hosting and older flows generate', () => {
    for (const title of [
      null,
      '',
      'My agent workspace',
      'My agent group',
      "~zod's Group",
      "Dan's Group",
      'Dan’s Group',
      'Home Group',
    ]) {
      expect(
        agentGroupOnboardingTesting.isProvisionedAgentGroupTitle(title, owner)
      ).toBe(true);
    }
  });

  it('reads the persisted signup nickname before the contact has synced', () => {
    expect(
      agentGroupOnboardingTesting.isProvisionedAgentGroupTitle(
        "Alice's Group",
        {
          id: '~zod',
          nicknames: [undefined, 'Alice'],
        }
      )
    ).toBe(true);
    expect(
      agentGroupOnboardingTesting.isProvisionedAgentGroupTitle(
        "Alice's Group",
        {
          id: '~zod',
          nicknames: [null, ''],
        }
      )
    ).toBe(false);
  });

  it('treats any other title as the user’s own', () => {
    for (const title of [
      'Peptides Digest',
      "~bus's Group",
      "Alice's Group",
      'Dan’s workspace',
    ]) {
      expect(
        agentGroupOnboardingTesting.isProvisionedAgentGroupTitle(title, owner)
      ).toBe(false);
    }
  });
});

describe('initial onboarding campaign metadata', () => {
  it('includes timezone before a task has been provisioned', () => {
    const request = agentGroupOnboardingTesting.buildIntroRequest(
      '~zod/home',
      true,
      true
    );
    expect(request).toMatchObject({
      type: 'tlon-agent-intro-request',
      version: 1,
      groupId: '~zod/home',
      isFirstGroup: true,
      campaignVersion: 1,
    });
    expect(request.timezone).toBe(
      Intl.DateTimeFormat().resolvedOptions().timeZone
    );
    expect(request.timezone).toBeTruthy();
  });
  it('does not enroll returning accounts or later group creations', () => {
    expect(
      agentGroupOnboardingTesting.buildIntroRequest('~zod/home', true, false)
        .campaignVersion
    ).toBeUndefined();
    expect(
      agentGroupOnboardingTesting.buildIntroRequest('~zod/later', false, true)
        .campaignVersion
    ).toBeUndefined();
  });
});

describe('furnishing lock marker', () => {
  const { furnishingLockMarker } = agentGroupOnboardingTesting;
  const base = {
    initialGroupTitle: 'Untitled workspace',
    canRenameGroup: true,
    now: 100_000,
  };

  it('keeps rename provenance recorded before', () => {
    const marker = furnishingLockMarker(
      { createdAt: 1, canRenameGroup: false, initialGroupTitle: 'Bikes' },
      base
    );
    expect(marker.canRenameGroup).toBe(false);
    expect(marker.initialGroupTitle).toBe('Bikes');
  });
});

describe('getOwnAgentShipId', () => {
  it('names the bot it is told to use', async () => {
    expect(await getOwnAgentShipId('pinser-botter-zod')).toBe(
      '~pinser-botter-zod'
    );
  });

  it('names the bot the ship trusts without asking Hosting', async () => {
    const db = await import('../db');
    vi.spyOn(api, 'getCurrentUserId').mockReturnValue('~sampel-palnet');
    vi.spyOn(db.stewardBots, 'getValue').mockResolvedValue([
      '~other-bot-sampel-palnet',
      '~pinser-botter-sampel-palnet',
    ]);
    vi.spyOn(db.hostingBotEnabled, 'getValue').mockResolvedValue(false);
    vi.spyOn(db.hostedUserNodeId, 'getValue').mockResolvedValue('');
    const getTlawnMoon = vi.spyOn(api, 'getTlawnMoon');
    expect(await getOwnAgentShipId()).toBe('~pinser-botter-sampel-palnet');
    expect(getTlawnMoon).not.toHaveBeenCalled();
  });

  it('joins only the Hosting bot through Hosting', async () => {
    const db = await import('../db');
    vi.spyOn(api, 'getCurrentUserId').mockReturnValue('~sampel-palnet');
    vi.spyOn(db.hostingBotEnabled, 'getValue').mockResolvedValue(true);
    vi.spyOn(db.hostedUserNodeId, 'getValue').mockResolvedValue('~zod');
    const trusted = vi.spyOn(db.stewardBots, 'getValue');

    trusted.mockResolvedValue(['~nec']);
    expect(await agentGroupOnboardingTesting.resolveAgent()).toEqual({
      agentShipId: '~nec',
      hostedShipId: null,
    });

    trusted.mockResolvedValue([api.getBotUserIdForUser('~sampel-palnet')]);
    expect(await agentGroupOnboardingTesting.resolveAgent()).toEqual({
      agentShipId: api.getBotUserIdForUser('~sampel-palnet'),
      hostedShipId: '~zod',
    });
  });

  it('leaves the bot out when the owner has none', async () => {
    const db = await import('../db');
    vi.spyOn(db.stewardBots, 'getValue').mockResolvedValue([]);
    vi.spyOn(db.hostingBotEnabled, 'getValue').mockResolvedValue(false);
    vi.spyOn(db.hostedUserNodeId, 'getValue').mockResolvedValue('~zod');
    expect(await getOwnAgentShipId()).toBeNull();
  });

  it('leaves the bot out when finding it takes too long', async () => {
    const db = await import('../db');
    vi.spyOn(db.stewardBots, 'getValue').mockResolvedValue([]);
    vi.spyOn(db.hostingBotEnabled, 'getValue').mockResolvedValue(true);
    vi.spyOn(db.hostedUserNodeId, 'getValue').mockResolvedValue('~zod');
    vi.spyOn(api, 'getTlawnMoon').mockReturnValue(new Promise(() => {}));
    expect(await getOwnAgentShipId(undefined, 10)).toBeNull();
  });
});
