import { da, render } from '@urbit/aura';
import { describe, expect, it } from 'vitest';

import { itemGrant } from './planetBotSources';

const chat = { id: 'chat/~zod/roadmap', title: 'Roadmap', kind: 'chat' };
const notes = { id: 'notes/~zod/docs', title: 'Docs', kind: 'notes' };
const files = { id: 'buckets/~zod/builds', title: 'Builds', kind: 'buckets' };
const directory = [chat, notes, files];

describe('shared context item grants', () => {
  it('converts a Messenger post link to an exact timestamp grant', () => {
    const date = da.fromUnix(1700000000123);
    const link = `/apps/groups/group/~zod%2Fwork/channel/chat%2F~zod%2Froadmap/${date}`;
    const grant = itemGrant(directory, link);
    expect(grant?.id).toBe(`${chat.id}/${render('da', date)}`);
    expect(itemGrant(directory, grant!.id)).toEqual(grant);
  });

  it('preserves the parent and reply in a citation without granting the thread', () => {
    const date = da.fromUnix(1700000000123);
    const reply = da.fromUnix(1700000000234);
    const link = `/1/chan/${chat.id}/msg/${date}/${render('ud', reply)}`;
    const grant = itemGrant(directory, link);
    expect(grant?.id).toBe(
      `${chat.id}/${render('da', date)}/${render('da', reply)}`
    );
    expect(itemGrant(directory, grant!.id)).toEqual(grant);
    expect(itemGrant(directory, `${grant!.id}/1`)).toBeNull();
    expect(
      itemGrant(directory, `/channel/${chat.id}/post/~zod/${date}`)?.id
    ).toBe(`${chat.id}/${render('da', date)}`);
  });

  it('handles one note and one Bucket file without granting the channel', () => {
    expect(itemGrant(directory, '/1/chan/notes/~zod/docs/note/1.234')?.id).toBe(
      `${notes.id}/1.234`
    );
    expect(
      itemGrant(directory, '/channel/buckets/~zod/builds/bucket/file/12?foo=3')
        ?.id
    ).toBe(`${files.id}/12`);
  });

  it.each([
    '/1/chan/notes/~zod/docs',
    '/notes/~zod/unknown/note/2',
    '/channel/buckets/~zod/builds/bucket/folder/12',
    '/1/chan/chat/~zod/roadmap/msg/123/456/789',
    '/1/chan/chat/~zod/roadmap/msg/../../files',
    '%2',
  ])('never broadens an unrecognized link, %s', (link) => {
    expect(itemGrant(directory, link)).toBeNull();
  });
});
