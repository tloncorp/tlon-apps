import { da, scot } from '@urbit/aura';
import { describe, expect, it } from 'vitest';

import {
  getOwnContextLensStamp,
  parseLensMessageId,
  lensOutputScope,
  matchesLensOutput,
} from './lensPost';

// mirrors the gateway's formatSentAt (src/urbit/send.ts)
function gatewayMessageId(ship: string, sentAt: number) {
  return `${ship}/${scot('ud', da.fromUnix(sentAt))}`;
}

describe('parseLensMessageId', () => {
  it('round-trips the gateway send-time encoding exactly', () => {
    const sentAt = 1718200000123;
    expect(
      parseLensMessageId(gatewayMessageId('~malmur-halmex', sentAt))
    ).toEqual({ authorId: '~malmur-halmex', sentAt });
  });

  it('rejects ids without a sigged ship prefix', () => {
    expect(parseLensMessageId('malmur-halmex/170.141')).toBeNull();
    expect(parseLensMessageId('170.141.184.508')).toBeNull();
    expect(parseLensMessageId('/170.141')).toBeNull();
  });

  it('rejects malformed tails', () => {
    expect(parseLensMessageId('~malmur-halmex/')).toBeNull();
    expect(parseLensMessageId('~malmur-halmex/not-a-number')).toBeNull();
    expect(parseLensMessageId('~malmur-halmex/0')).toBeNull();
  });
});

describe('getOwnContextLensStamp', () => {
  const blob = JSON.stringify([
    {
      type: 'tlon-context-lens',
      version: 1,
      lensId: 'lens-123',
      botShip: '~zod',
    },
  ]);

  it('returns lens metadata for a post authored by an owned hosted bot', () => {
    expect(
      getOwnContextLensStamp(
        { authorId: '~zod', blob } as Parameters<
          typeof getOwnContextLensStamp
        >[0],
        ['~zod']
      )
    ).toEqual({ lensId: 'lens-123', botShip: '~zod' });
  });

  it('rejects lens metadata from a bot the user does not own', () => {
    expect(
      getOwnContextLensStamp(
        { authorId: '~zod', blob } as Parameters<
          typeof getOwnContextLensStamp
        >[0],
        ['~nec']
      )
    ).toBeNull();
  });

  it("rejects lens metadata stamped onto another author's post", () => {
    expect(
      getOwnContextLensStamp(
        { authorId: '~nec', blob } as Parameters<
          typeof getOwnContextLensStamp
        >[0],
        ['~zod']
      )
    ).toBeNull();
  });
});

describe('scoped output links', () => {
  const sentAt = 1718200000123;
  const messageId = gatewayMessageId('~bud', sentAt);
  it('checks bot and audience before displaying or navigating to a local post', () => {
    const scope = lensOutputScope({
      kind: 'channel',
      messageId,
      conversationId: 'chat/~nec/room',
      sentAt,
    });
    expect(scope).toEqual({
      channelId: 'chat/~nec/room',
      authorId: '~bud',
      sentAt,
    });
    expect(
      matchesLensOutput(
        { channelId: 'chat/~nec/room', authorId: '~bud' },
        scope
      )
    ).toBe(true);
    expect(
      matchesLensOutput(
        { channelId: 'chat/~nec/room', authorId: '~nec' },
        scope
      )
    ).toBe(false);
    expect(
      matchesLensOutput({ channelId: '~bud', authorId: '~bud' }, scope)
    ).toBe(false);
    expect(matchesLensOutput(undefined, scope)).toBe(false);
  });
  it('uses the bot as DM counterparty for old and native Lens payloads', () => {
    for (const conversationId of ['~nec', '~bud']) {
      expect(
        lensOutputScope({ kind: 'dm', messageId, conversationId, sentAt })
      ).toEqual({ channelId: '~bud', authorId: '~bud', sentAt });
    }
  });
  it('will not resolve a forged prefix or an unqualified channel', () => {
    expect(
      lensOutputScope({
        kind: 'channel',
        messageId,
        conversationId: '~bud',
        sentAt,
      })
    ).toBeNull();
    expect(parseLensMessageId('~nec/' + messageId)).toBeNull();
  });
});
