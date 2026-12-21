import * as api from '@tloncorp/api';
import React from 'react';
import { ReactTestRenderer, act, create } from 'react-test-renderer';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

import type * as db from '../db';

const mocks = vi.hoisted(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  return {
    trustedBots: { value: [] as string[], isLoading: false },
    trustedBotsRead: { value: true, isLoading: false },
    virtual: null as string | null,
    hasBotPost: false,
    botInfo: null as string | null,
    contactReads: [] as { id: string; enabled?: boolean }[],
  };
});

vi.mock('../db', async (importOriginal) => {
  const actual = (await importOriginal()) as typeof import('../db');
  return {
    ...actual,
    stewardBots: {
      ...actual.stewardBots,
      useStorageItem: () => mocks.trustedBots,
    },
    stewardBotsRead: {
      ...actual.stewardBotsRead,
      useStorageItem: () => mocks.trustedBotsRead,
    },
  };
});

vi.mock('./virtualBots', () => ({
  useIsVirtualBot: (_: string, id: string | null) =>
    !!id && id === mocks.virtual,
}));

vi.mock('./dbHooks', () => ({
  useChannelHasBotPost: () => ({ data: mocks.hasBotPost }),
  useContact: (options: { id: string; enabled?: boolean }) => {
    mocks.contactReads.push(options);
    return {
      data: options.enabled === false ? undefined : { botInfo: mocks.botInfo },
    };
  },
}));

import { STATIC_MANIFESTS } from '../domain';
import {
  useBotSlashCommandManifest,
  useOwnedHarnessBotDm,
} from './useBotSlashCommandManifest';

const USER = '~sampel-palnet';
const MOON = '~dirmec-dolbes-sampel-palnet';
const TRUSTED = '~fallyt-linpex';
const harnessClaim = JSON.stringify({ v: 1, harness: 'harness', version: '1' });

const dm = (contactId: string) =>
  ({ type: 'dm', id: contactId, contactId }) as db.Channel;

let result: string | null | undefined;
const mounted: ReactTestRenderer[] = [];

function Harness({ channel }: { channel: db.Channel }) {
  const bot = useOwnedHarnessBotDm(channel);
  React.useLayoutEffect(() => {
    result = bot;
  });
  return null;
}

function render(channel: db.Channel) {
  act(() => {
    mounted.push(create(React.createElement(Harness, { channel })));
  });
  return result;
}

beforeEach(() => {
  vi.spyOn(api, 'getCurrentUserId').mockReturnValue(USER);
  api.setDeskSupportsStewardBots(true);
  mocks.trustedBots = { value: [TRUSTED], isLoading: false };
  mocks.trustedBotsRead = { value: true, isLoading: false };
  mocks.virtual = null;
  mocks.hasBotPost = false;
  mocks.botInfo = harnessClaim;
  mocks.contactReads = [];
  result = undefined;
});

afterEach(() => {
  act(() => {
    mounted.splice(0).forEach((renderer) => renderer.unmount());
  });
  api.setDeskSupportsStewardBots(null);
  vi.restoreAllMocks();
});

test('a Harness bot the user trusts, or a moon of theirs, is owned', () => {
  expect(render(dm(TRUSTED))).toBe(TRUSTED);
  expect(render(dm(MOON))).toBe(MOON);
});

test('a bot of another harness is not a Harness bot DM', () => {
  mocks.botInfo = JSON.stringify({ v: 1, harness: 'openclaw', version: '1' });
  expect(render(dm(TRUSTED))).toBeNull();
});

test('a bot the user does not own reads no contact and opens nothing', () => {
  expect(render(dm('~finned-palmer'))).toBeNull();
  expect(mocks.contactReads.every((read) => read.enabled === false)).toBe(true);
});

test('a bot whose ownership the desk cannot say opens nothing', () => {
  api.setDeskSupportsStewardBots(false);
  expect(render(dm(TRUSTED))).toBeNull();
  api.setDeskSupportsStewardBots(true);
  mocks.trustedBots = { value: [], isLoading: true };
  expect(render(dm(TRUSTED))).toBeNull();
});

const PUBLISHED = [
  { name: 'digest', description: 'Send the digest', ownerOnly: true },
];

let manifestResult: ReturnType<typeof useBotSlashCommandManifest> | undefined;

// As ChatInput does: the feed's answer for the owned bot goes to the manifest.
function Composer({ channel }: { channel: db.Channel }) {
  const owned = useOwnedHarnessBotDm(channel);
  const manifest = useBotSlashCommandManifest(
    channel,
    null,
    owned ? PUBLISHED : undefined
  );
  React.useLayoutEffect(() => {
    manifestResult = manifest;
  });
  return null;
}

function renderComposer(channel: db.Channel) {
  manifestResult = undefined;
  act(() => {
    mounted.push(create(React.createElement(Composer, { channel })));
  });
  return manifestResult;
}

const commandsOf = (manifest: typeof manifestResult) =>
  manifest?.commands.map((option) => option.command);
const ownerCommands = STATIC_MANIFESTS.harness.commands
  .filter((option) => option.ownerOnly)
  .map((option) => option.command);

test('a trusted bot that has not posted yet offers its published list', () => {
  expect(commandsOf(renderComposer(dm(TRUSTED)))).toEqual(['/digest']);
});

test('a bot the user does not own still needs a post first', () => {
  expect(renderComposer(dm('~finned-palmer'))).toBeNull();
});

test('a trusted set the ship never answered says nothing about ownership', () => {
  mocks.trustedBots = { value: [], isLoading: false };
  mocks.trustedBotsRead = { value: false, isLoading: false };
  mocks.hasBotPost = true;
  expect(renderComposer(dm(TRUSTED))).toBe(STATIC_MANIFESTS.harness);
});

test('a trusted set the ship answered empty makes a bot not the users', () => {
  mocks.trustedBots = { value: [], isLoading: false };
  mocks.hasBotPost = true;
  const tokens = commandsOf(renderComposer(dm(TRUSTED)));
  expect(tokens?.length).toBeGreaterThan(0);
  for (const command of ownerCommands) {
    expect(tokens).not.toContain(command);
  }
});

test('a moon is owned whether or not the trusted set was read', () => {
  mocks.trustedBots = { value: [], isLoading: false };
  mocks.trustedBotsRead = { value: false, isLoading: false };
  expect(commandsOf(renderComposer(dm(MOON)))).toEqual(['/digest']);
});

test('a local moon uses the owner command feed before contact sync', () => {
  mocks.virtual = MOON;
  mocks.botInfo = null;
  expect(render(dm(MOON))).toBe(MOON);
  expect(render(dm(TRUSTED))).toBeNull();
  // The feed's digest command is unknown to the virtual DM.
  expect(renderComposer(dm(MOON))).toBeNull();
});
