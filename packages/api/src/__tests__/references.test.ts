import { expect, test } from 'vitest';

import {
  channelToContentReference,
  contentReferenceToCite,
  findBareChannelPaths,
  isReferenceBoundary,
  getBucketFileReferencePath,
  getChannelReferencePath,
  getDroppedCites,
  getNoteReferencePath,
  getUneditableCites,
  isUneditableCitesError,
  noteToContentReference,
  postToContentReference,
  referenceLookupId,
  replaceBareChannelPath,
  toContentReference,
  UneditableCitesError,
  uneditableCitesMessage,
} from '../client/references';
import type * as db from '../types/models';
import { citeToPath, pathToCite } from '../urbit/utils';

test('referenceLookupId returns replyId when present', () => {
  expect(referenceLookupId({ postId: 'parent', replyId: 'reply' })).toBe(
    'reply'
  );
});

test('referenceLookupId falls back to postId when no replyId', () => {
  expect(referenceLookupId({ postId: 'parent' })).toBe('parent');
  expect(referenceLookupId({ postId: 'parent', replyId: undefined })).toBe(
    'parent'
  );
});

const CHANNEL_ID = 'chat/~zod/test';
const PARENT_ID = '170141184506535164684262900635183087616';
const REPLY_ID = '170141184506535176367510061158978551808';

function makePost(overrides: Partial<db.Post>): db.Post {
  return {
    id: PARENT_ID,
    channelId: CHANNEL_ID,
    authorId: '~zod',
    type: 'chat',
    sentAt: 0,
    receivedAt: 0,
    ...overrides,
  } as db.Post;
}

test('postToContentReference emits parent/reply ids and path for a reply', () => {
  const post = makePost({ id: REPLY_ID, parentId: PARENT_ID, type: 'reply' });
  const [path, reference] = postToContentReference(post);

  expect(reference).toMatchObject({
    referenceType: 'channel',
    type: 'reference',
    channelId: CHANNEL_ID,
    postId: PARENT_ID,
    replyId: REPLY_ID,
  });
  expect(path).toBe(`/1/chan/${CHANNEL_ID}/msg/${PARENT_ID}/${REPLY_ID}`);
});

test('postToContentReference emits only postId and path for a top-level post', () => {
  const post = makePost({ id: PARENT_ID, parentId: null });
  const [path, reference] = postToContentReference(post);

  expect(reference).toMatchObject({
    referenceType: 'channel',
    type: 'reference',
    channelId: CHANNEL_ID,
    postId: PARENT_ID,
  });
  expect('replyId' in reference).toBe(false);
  expect(path).toBe(`/1/chan/${CHANNEL_ID}/msg/${PARENT_ID}`);
});

const NOTES_CHANNEL_ID = 'notes/~zod/my-notebook';

test('toContentReference parses a notes chan cite as a note reference', () => {
  const reference = toContentReference({
    chan: { nest: NOTES_CHANNEL_ID, where: '/note/3' },
  });
  expect(reference).toEqual({
    type: 'reference',
    referenceType: 'note',
    channelId: NOTES_CHANNEL_ID,
    noteId: '3',
  });
});

test('toContentReference strips dot-grouping from note ids', () => {
  const reference = toContentReference({
    chan: { nest: NOTES_CHANNEL_ID, where: '/note/1.234' },
  });
  expect(reference).toEqual({
    type: 'reference',
    referenceType: 'note',
    channelId: NOTES_CHANNEL_ID,
    noteId: '1234',
  });
});

test('toContentReference rejects a notes cite with a non-note where path', () => {
  expect(
    toContentReference({
      chan: { nest: NOTES_CHANNEL_ID, where: '/msg/123' },
    })
  ).toBeNull();
});

test.each([
  ['/note/42', '42'],
  ['/note/1.234/', '1234'],
])('toContentReference accepts the whole note path %s', (where, noteId) => {
  expect(
    toContentReference({ chan: { nest: NOTES_CHANNEL_ID, where } })
  ).toEqual({
    type: 'reference',
    referenceType: 'note',
    channelId: NOTES_CHANNEL_ID,
    noteId,
  });
});

test.each(['/note/42junk', '/note/42/foo', '/note/42/0'])(
  'toContentReference rejects a note path with trailing text: %s',
  (where) => {
    expect(
      toContentReference({ chan: { nest: NOTES_CHANNEL_ID, where } })
    ).toBeNull();
  }
);

test('contentReferenceToCite round-trips a note reference', () => {
  const [path, reference] = noteToContentReference(NOTES_CHANNEL_ID, 3);
  expect(path).toBe(`/1/chan/${NOTES_CHANNEL_ID}/note/3`);
  expect(getNoteReferencePath(NOTES_CHANNEL_ID, 3)).toBe(path);
  const cite = contentReferenceToCite(reference);
  expect(cite).toEqual({
    chan: { nest: NOTES_CHANNEL_ID, where: '/note/3' },
  });
  expect(toContentReference(cite)).toEqual(reference);
});

test.each(['/', '', '//'])(
  'toContentReference parses a bare chan cite (where %j) as a channel link',
  (where) => {
    expect(toContentReference({ chan: { nest: CHANNEL_ID, where } })).toEqual({
      type: 'reference',
      referenceType: 'channelLink',
      channelId: CHANNEL_ID,
    });
  }
);

test('toContentReference rejects a chan cite with an empty /msg/ path', () => {
  expect(
    toContentReference({ chan: { nest: CHANNEL_ID, where: '/msg/' } })
  ).toBeNull();
});

test('toContentReference parses a bare notes cite as a channel link', () => {
  expect(
    toContentReference({ chan: { nest: NOTES_CHANNEL_ID, where: '/' } })
  ).toEqual({
    type: 'reference',
    referenceType: 'channelLink',
    channelId: NOTES_CHANNEL_ID,
  });
});

test('citeToPath returns undefined for a cite kind it does not know', () => {
  expect(
    citeToPath({ future: { where: '/x' } } as unknown as Parameters<
      typeof citeToPath
    >[0])
  ).toBeUndefined();
});

test('channelToContentReference round-trips through a cite', () => {
  const [path, reference] = channelToContentReference(CHANNEL_ID);
  expect(path).toBe(`/1/chan/${CHANNEL_ID}`);
  expect(getChannelReferencePath(CHANNEL_ID)).toBe(path);
  const cite = contentReferenceToCite(reference);
  expect(cite).toEqual({ chan: { nest: CHANNEL_ID, where: '/' } });
  expect(toContentReference(cite)).toEqual(reference);
});

test('pathToCite and citeToPath round-trip a bare channel path', () => {
  const path = `/1/chan/${CHANNEL_ID}`;
  const cite = pathToCite(path);
  expect(cite).toEqual({ chan: { nest: CHANNEL_ID, where: '/' } });
  expect(citeToPath(cite!)).toBe(path);
});

const DOTTED_PARENT = '170.141.184.506.535.164.684.262.900.635.183.087.616';
const DOTTED_REPLY = '170.141.184.506.535.176.367.510.061.158.978.551.808';

test.each<[string, Parameters<typeof toContentReference>[0], unknown]>([
  [
    'post /msg/<id>',
    { chan: { nest: CHANNEL_ID, where: `/msg/${PARENT_ID}` } },
    {
      type: 'reference',
      referenceType: 'channel',
      channelId: CHANNEL_ID,
      postId: DOTTED_PARENT,
      replyId: undefined,
    },
  ],
  [
    'reply /msg/<parent>/<reply>',
    { chan: { nest: CHANNEL_ID, where: `/msg/${PARENT_ID}/${REPLY_ID}` } },
    {
      type: 'reference',
      referenceType: 'channel',
      channelId: CHANNEL_ID,
      postId: DOTTED_PARENT,
      replyId: DOTTED_REPLY,
    },
  ],
  [
    'author-prefixed /msg/~ship/<dotted.id>',
    {
      chan: { nest: CHANNEL_ID, where: `/msg/~sogrum-savluc/${DOTTED_PARENT}` },
    },
    {
      type: 'reference',
      referenceType: 'channel',
      channelId: CHANNEL_ID,
      postId: DOTTED_PARENT,
      replyId: undefined,
    },
  ],
  [
    'gallery /curio/<id> on a heap nest',
    { chan: { nest: 'heap/~zod/gallery', where: `/curio/${PARENT_ID}` } },
    {
      type: 'reference',
      referenceType: 'channel',
      channelId: 'heap/~zod/gallery',
      postId: DOTTED_PARENT,
      replyId: undefined,
    },
  ],
  [
    'diary /note/<id> on a diary nest',
    { chan: { nest: 'diary/~zod/blog', where: `/note/${PARENT_ID}` } },
    {
      type: 'reference',
      referenceType: 'channel',
      channelId: 'diary/~zod/blog',
      postId: DOTTED_PARENT,
      replyId: undefined,
    },
  ],
  [
    'note /note/<id> on a notes nest',
    { chan: { nest: NOTES_CHANNEL_ID, where: '/note/42' } },
    {
      type: 'reference',
      referenceType: 'note',
      channelId: NOTES_CHANNEL_ID,
      noteId: '42',
    },
  ],
  [
    'group',
    { group: '~zod/my-group' },
    { type: 'reference', referenceType: 'group', groupId: '~zod/my-group' },
  ],
  [
    'desk/app',
    { desk: { flag: '~zod/landscape', where: '' } },
    {
      type: 'reference',
      referenceType: 'app',
      userId: '~zod',
      appId: 'landscape',
    },
  ],
])('toContentReference parses a %s cite', (_label, cite, expected) => {
  expect(toContentReference(cite)).toStrictEqual(expected);
});

test('findBareChannelPaths skips the last word unless told it is final', () => {
  const text = 'see /1/chan/chat/~zod/general. and /1/chan/chat/~zod/gen';
  expect(findBareChannelPaths(text, { includeLastWord: false })).toEqual([
    {
      index: 4,
      token: '/1/chan/chat/~zod/general.',
      channelId: 'chat/~zod/general',
      leading: '',
      trailing: '.',
    },
  ]);
  expect(
    findBareChannelPaths(text, { includeLastWord: true }).map(
      (path) => path.channelId
    )
  ).toEqual(['chat/~zod/general', 'chat/~zod/gen']);
});

test('findBareChannelPaths ignores a path inside other text', () => {
  expect(
    findBareChannelPaths('https://example.com/1/chan/chat/~zod/general ', {
      includeLastWord: true,
    })
  ).toEqual([]);
});

test('findBareChannelPaths accepts any @tas channel kind', () => {
  expect(
    findBareChannelPaths(
      '/1/chan/chat2/~zod/general /1/chan/my-app/~zod/general /1/chan/2chat/~zod/general',
      { includeLastWord: true }
    ).map((path) => path.channelId)
  ).toEqual(['chat2/~zod/general', 'my-app/~zod/general']);
});

test('replaceBareChannelPath returns null once the word has changed', () => {
  const [path] = findBareChannelPaths('/1/chan/chat/~zod/general. x', {
    includeLastWord: false,
  });
  expect(replaceBareChannelPath('a /1/chan/chat/~zod/general. x', path)).toBe(
    'a . x'
  );
  expect(
    replaceBareChannelPath('a /1/chan/chat/~zod/generals. x', path)
  ).toBeNull();
});

test('findBareChannelPaths accepts a path after opening punctuation', () => {
  const text = 'see (/1/chan/chat/~zod/general) and "/1/chan/chat/~zod/ops" x';
  const paths = findBareChannelPaths(text, { includeLastWord: false });
  expect(paths.map(({ channelId, leading }) => [channelId, leading])).toEqual([
    ['chat/~zod/general', '('],
    ['chat/~zod/ops', '"'],
  ]);
  expect(replaceBareChannelPath(text, paths[0])).toBe(
    'see () and "/1/chan/chat/~zod/ops" x'
  );
});

test('replaceBareChannelPath removes the span it found, not an earlier copy', () => {
  const text = 'a /1/chan/chat/~zod/general b /1/chan/chat/~zod/general c';
  const [, second] = findBareChannelPaths(text, { includeLastWord: false });
  expect(replaceBareChannelPath(text, second)).toBe(
    'a /1/chan/chat/~zod/general b  c'
  );
});

test('isReferenceBoundary accepts word starts and opening punctuation', () => {
  const text = 'x (/1 "/1 \'/1 [/1 a/1 /1';
  const starts = [...text.matchAll(/\/1/g)].map((match) =>
    isReferenceBoundary(text, match.index)
  );
  expect(starts).toEqual([true, true, true, true, false, true]);
});

test('getUneditableCites finds cites that edit flows cannot rebuild', () => {
  const unknown = { future: {} } as unknown as Parameters<typeof citeToPath>[0];
  const bait = { bait: { group: '~zod/g', graph: '~zod/c', where: '/1' } };
  const story = [
    { inline: ['text'] },
    { block: { cite: { chan: { nest: CHANNEL_ID, where: '/' } } } },
    { block: { cite: bait } },
    { block: { cite: unknown } },
  ];
  expect(getUneditableCites(story)).toEqual([bait, unknown]);
  expect(uneditableCitesMessage([bait, unknown])).toBe(
    'Upgrade your app to edit this post'
  );
  expect(uneditableCitesMessage([bait])).toBe(
    "This post has a reference that can't be edited"
  );
  expect(getUneditableCites(null)).toEqual([]);
});

test('getDroppedCites counts the uneditable cites an edit loses', () => {
  const chan = { chan: { nest: 'chat/~zod/general', where: '/msg/abc' } };
  const bait = { bait: { group: '~zod/g', graph: '~zod/c', where: '/1' } };
  const unknown = { future: {} } as unknown as typeof bait;
  const story = [
    { block: { cite: chan } },
    { block: { cite: bait } },
    { block: { cite: unknown } },
  ];
  expect(getUneditableCites(story)).toEqual([chan, bait, unknown]);

  // A cite the editor round-trips verbatim is kept.
  expect(
    getDroppedCites(story, [structuredClone(chan), bait, unknown])
  ).toEqual([]);
  expect(getDroppedCites(story, [chan])).toEqual([bait, unknown]);

  // A duplicate the edit keeps only once still loses one copy.
  const twice = [{ block: { cite: chan } }, { block: { cite: chan } }];
  expect(getDroppedCites(twice, [chan])).toEqual([chan]);
  expect(getDroppedCites(twice, [chan, chan])).toEqual([]);
});

test('isUneditableCitesError recognizes the refusal by name', () => {
  const bait = { bait: { group: '~zod/g', graph: '~zod/c', where: '/1' } };
  const refusal = new UneditableCitesError([bait]);
  expect(refusal.message).toBe(
    "This post has a reference that can't be edited"
  );
  expect(isUneditableCitesError(refusal)).toBe(true);

  // Another copy of the class still carries the name.
  const copy = Object.assign(new Error(refusal.message), {
    name: 'UneditableCitesError',
  });
  expect(isUneditableCitesError(copy)).toBe(true);
  expect(isUneditableCitesError(new Error(refusal.message))).toBe(false);
  expect(isUneditableCitesError('UneditableCitesError')).toBe(false);
});

test('a Bucket file round trips through a regular channel cite with no credential or filename', () => {
  const channelId = 'buckets/~zod/studio-files';
  const path = getBucketFileReferencePath(channelId, 1024);
  const cite = pathToCite(path)!;
  expect(cite).toEqual({
    chan: { nest: channelId, where: '/bucket/file/1024' },
  });
  const ref = toContentReference(cite)!;
  expect(ref).toEqual({
    type: 'reference',
    referenceType: 'bucketFile',
    channelId,
    entryId: 1024,
  });
  expect(citeToPath(contentReferenceToCite(ref))).toBe(path);
  expect(
    toContentReference({
      chan: { nest: channelId, where: '/bucket/file/1.024' },
    })
  ).toEqual(ref);
  expect(getUneditableCites([{ block: { cite } }])).toEqual([]);
  for (const suffix of [
    '0',
    '1.2',
    '01',
    '1/url',
    '9007199254740992',
    '1?key=x',
    '..',
    '-3',
  ]) {
    expect(
      toContentReference({
        chan: { nest: channelId, where: '/bucket/file/' + suffix },
      })
    ).toBeNull();
  }
  expect(() => getBucketFileReferencePath('chat/~zod/log', 1)).toThrow();
  expect(() =>
    getBucketFileReferencePath('buckets/~zod/files/extra', 1)
  ).toThrow();
});
