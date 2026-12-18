import * as api from '@tloncorp/api';
import React from 'react';
import { ReactTestRenderer, act, create } from 'react-test-renderer';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

import type * as db from '../db';

const mocks = vi.hoisted(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  return {
    trustedBots: { value: [] as string[], isLoading: false },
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
  };
});

vi.mock('./dbHooks', () => ({
  useChannelHasBotPost: () => ({ data: false }),
  useContact: (options: { id: string; enabled?: boolean }) => {
    mocks.contactReads.push(options);
    return {
      data: options.enabled === false ? undefined : { botInfo: mocks.botInfo },
    };
  },
}));

import { useOwnedHarnessBotDm } from './useBotSlashCommandManifest';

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
