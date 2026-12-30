import { describe, expect, test } from 'vitest';

import { parsePostBlob, toPostData } from '../client/content-helpers';
import { convertContent } from '../client/postContent';
import type { ReferenceAttachment } from '../types';

const POST_ID = '170.141.184.506.828.851.385.935.487.131.294.105.600';
const REPLY_ID = '170.141.184.506.828.851.385.935.487.131.294.105.601';

function quoteOf(text: string, replyId?: string): ReferenceAttachment {
  return {
    type: 'reference',
    path: `/1/chan/~ten/msg/${POST_ID}`,
    reference: {
      type: 'reference',
      referenceType: 'channel',
      channelId: '~ten',
      postId: POST_ID,
      replyId,
    },
    quotedPost: { authorId: '~ten', text },
  };
}

const send = (...attachments: ReferenceAttachment[]) =>
  toPostData({ content: ['my reply'], attachments, channelType: 'dm' });

const card = (channelId: string, replyId?: string) => ({
  type: 'reference',
  referenceType: 'channel',
  channelId,
  authorId: '~ten',
  postId: POST_ID,
  replyId,
});
const reply = {
  type: 'paragraph',
  content: [{ type: 'text', text: 'my reply' }],
};

describe('DM quotes', () => {
  test('keep every quoted line in the story, ahead of the reply', () => {
    const { story, blob } = send(quoteOf('one\ntwo'));
    expect(story).toEqual([
      { inline: [{ blockquote: ['one', { break: null }, 'two'] }] },
      { inline: ['my reply'] },
    ]);
    expect(parsePostBlob(blob!)).toEqual([
      {
        type: 'metadata',
        version: 1,
        data: {
          'tlon.quote': { version: 1, authorId: '~ten', postId: POST_ID },
        },
      },
    ]);
  });

  test.each(['~ten', '~zod', '0v4.00000.abcde'])(
    'become a reference in the reader’s own channel: %s',
    (channelId) => {
      const { story, blob } = send(quoteOf('one\ntwo', REPLY_ID));
      expect(convertContent(story, blob, channelId)).toEqual([
        card(channelId, REPLY_ID),
        reply,
      ]);
    }
  );

  test.each([undefined, 'chat/~zod/general'])(
    'stay a blockquote for channel %s',
    (channelId) => {
      const { story, blob } = send(quoteOf('one'));
      expect(convertContent(story, blob, channelId)).toEqual(
        convertContent(story, null)
      );
    }
  );

  test('leave a blockquote the author typed alone', () => {
    const { story, blob } = toPostData({
      content: [{ blockquote: ['typed'] }, 'my reply'],
      attachments: [quoteOf('one')],
      channelType: 'dm',
    });
    expect(convertContent(story, blob, '~ten')).toEqual([
      card('~ten'),
      { type: 'blockquote', content: [{ type: 'text', text: 'typed' }] },
      reply,
    ]);
  });

  test.each([
    { version: 2 },
    { postId: '../../1' },
    { authorId: 'zod/writs' },
    { authorId: '~notaship' },
    { replyId: 'x' },
  ])('keep the text of an unreadable entry in line: %o', (override) => {
    const { story, blob } = send(quoteOf('one'), quoteOf('two'));
    const entries = JSON.parse(blob!);
    Object.assign(entries[0].data['tlon.quote'], override);
    expect(convertContent(story, JSON.stringify(entries), '~ten')).toEqual([
      { type: 'blockquote', content: [{ type: 'text', text: 'one' }] },
      card('~ten'),
      reply,
    ]);
  });
});
