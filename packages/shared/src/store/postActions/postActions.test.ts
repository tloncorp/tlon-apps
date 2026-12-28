import * as api from '@tloncorp/api';
import { poke, scry } from '@tloncorp/api';
import { Attachment, ImageAttachment } from '@tloncorp/api/types/attachment';
import { PostDataDraft } from '@tloncorp/api/types/post';
import type { Story as urbitStory } from '@tloncorp/api/urbit';
import * as $ from 'drizzle-orm';
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

import * as db from '../../db';
import { batchEffects } from '../../db/query';
import { useDebugStore } from '../../debug';
import { AnalyticsEvent } from '../../domain';
import { JSONToInlines, toPostData } from '../../logic';
import { getClient, setupDatabaseTestSuite } from '../../test/helpers';
import {
  clearPresenceState,
  isOptimisticallyThinking,
  startOptimisticThinking,
} from '../presence';
import { updateSession } from '../session';
import { setUploadState } from '../storage';
import * as storage from '../storage';
import * as sync from '../sync';
import { mergePendingPosts } from '../useMergePendingPosts';
import { setPostClientMetadata } from './clientMetadata';
import {
  deleteFailedPost,
  deletePost,
  editPost,
  editPostUsingDraft,
  finalizeAndSendPost,
  forwardChannel,
  forwardGroup,
  forwardPost,
  isFailedGalleryPostTooLarge,
  isGalleryPostTooLarge,
  retrySendPost,
} from './postActions';
import { verifyPostDelivery } from './verifyPostDelivery';

const TEST_CHANNEL = '~zod';
const LOCAL_URI = 'LOCAL_URI';
const REMOTE_URI = 'REMOTE_URI';
const CLIENT_METADATA = {
  version: 1,
  rendererRevision: 1,
} as const;
const CLIENT_BLOB = JSON.stringify([
  { type: 'metadata', version: 1, data: { 'tlon.client': CLIENT_METADATA } },
]);

afterEach(() => setPostClientMetadata(undefined));

function buildTestDraft(
  overrides: Partial<Omit<PostDataDraft, 'isEdit'>> = {}
): PostDataDraft {
  return {
    channelId: TEST_CHANNEL,
    content: ['test message'],
    attachments: [],
    channelType: 'chat',
    replyToPostId: null,
    isEdit: false as const,
    ...overrides,
  };
}

setupDatabaseTestSuite();

describe('gallery post size', () => {
  const channelId = 'heap/~zod/gallery';
  const image = (size: number) => ({
    type: 'image',
    attrs: { src: 'data:image/png;base64,' + 'A'.repeat(size) },
  });
  const gallery = (content: PostDataDraft['content']) =>
    buildTestDraft({ channelId, channelType: 'gallery', content });

  beforeEach(() => {
    const client = new api.Urbit('http://example.test');
    client.nodeId = api.getCurrentUserId();
    api.setClientResolver(() => client);
    return () => api.setClientResolver(null);
  });

  test('includes the enclosing request on send and retry without consuming an event ID', () => {
    const draft = gallery(JSONToInlines(image(524_128)));
    const { story } = toPostData({ ...draft, attachments: [] });
    expect(JSON.stringify(story).length).toBeLessThan(512 * 1024);
    expect(isGalleryPostTooLarge(draft)).toBe(true);
    const post = db.buildPost({
      authorId: api.getCurrentUserId(),
      channel: db.buildChannel({ id: channelId, type: 'gallery' }),
      sequenceNum: 1,
      content: story,
    });
    expect(
      isFailedGalleryPostTooLarge({ ...post, deliveryStatus: 'failed', draft })
    ).toBe(true);
    expect(
      isFailedGalleryPostTooLarge({
        ...post,
        editStatus: 'failed',
        lastEditContent: JSON.stringify(story),
      })
    ).toBe(true);
    expect(api.client.channelOpened).toBe(false);
  });

  test('ignores image attachments that will be uploaded separately', () => {
    const uri = image(540_000).attrs.src;
    const draft = buildTestDraft({
      channelId,
      channelType: 'gallery',
      image: uri,
      attachments: [{ type: 'image', file: { uri, width: 1, height: 1 } }],
    });
    expect(isGalleryPostTooLarge(draft)).toBe(false);
  });

  test('counts pasted images alongside a pending file on send and retry', () => {
    const draft = gallery(JSONToInlines(image(540_000)));
    draft.attachments.push({
      type: 'file',
      localFile: 'file:///shared.pdf',
      size: 32,
    });
    expect(isGalleryPostTooLarge(draft)).toBe(true);
    const post = db.buildPost({
      authorId: api.getCurrentUserId(),
      channel: db.buildChannel({ id: channelId, type: 'gallery' }),
      sequenceNum: 1,
      content: toPostData({ ...draft, attachments: [] }).story,
      deliveryStatus: 'failed',
      draft,
    });
    expect(isFailedGalleryPostTooLarge(post)).toBe(true);
  });

  test('counts nested and multiple images but allows a smaller paste', () => {
    const large = image(540_000);
    const quote = JSONToInlines({ type: 'blockquote', content: [large] });
    const list = JSONToInlines({
      type: 'bulletList',
      content: [{ type: 'listItem', content: [large] }],
    });
    const small = JSONToInlines(image(270_000));
    expect(isGalleryPostTooLarge(gallery(quote))).toBe(true);
    expect(isGalleryPostTooLarge(gallery(list))).toBe(true);
    expect(isGalleryPostTooLarge(gallery([...small, ...small]))).toBe(true);
    expect(isGalleryPostTooLarge(gallery(small))).toBe(false);
    expect(isGalleryPostTooLarge(buildTestDraft({ content: quote }))).toBe(
      false
    );
  });
});

describe('sendPost', () => {
  beforeEach(async () => {
    // insert channel so we avoid a "missing channel" error
    await db.insertChannels([
      db.buildChannel({ id: TEST_CHANNEL, type: 'chat' }),
    ]);
  });

  afterEach(() => {
    clearPresenceState();
    vi.useRealTimers();
    vi.mocked(scry).mockClear();
    vi.mocked(poke).mockClear();
    useDebugStore.setState({ errorLogger: null });
    updateSession(null);
  });

  test('first send in a group DM creates it with the invited peers', async () => {
    const participants = ['~bus', '~ten'];
    const dm = db.buildPendingMultiDmChannel(
      participants,
      api.getCurrentUserId()
    );
    await db.insertChannels([dm]);
    const create = vi.spyOn(api, 'createGroupDm').mockResolvedValueOnce(1);
    vi.useFakeTimers();
    updateSession({ startTime: Date.now(), channelStatus: 'active' });
    try {
      const send = finalizeAndSendPost(
        buildTestDraft({ channelId: dm.id, channelType: 'groupDm' })
      );
      await vi.runOnlyPendingTimersAsync();
      await send;
      expect(create).toHaveBeenCalledWith({
        id: dm.id,
        members: expect.arrayContaining(participants),
      });
      expect(create.mock.calls[0][0].members).toHaveLength(2);
    } finally {
      create.mockRestore();
    }
  });

  test('queue post when session is inactive', async () => {
    setPostClientMetadata(CLIENT_METADATA);
    vi.useFakeTimers();

    // explicitly clear session so we'll enqueue the post
    updateSession(null);

    const sendPostPromise = finalizeAndSendPost(buildTestDraft());
    await vi.runOnlyPendingTimersAsync();
    // post starts as enqueued (since we don't have an active session)
    expect(await fetchLatestPostFromDb()).toMatchObject({
      deliveryStatus: 'enqueued',
      blob: CLIENT_BLOB,
    });

    updateSession({
      startTime: Date.now(),
      channelStatus: 'reconnecting',
    });
    await vi.runOnlyPendingTimersAsync();
    // still waiting for active session
    expect(await fetchLatestPostFromDb()).toMatchObject({
      deliveryStatus: 'enqueued',
    });

    updateSession({ channelStatus: 'active' });
    await vi.runOnlyPendingTimersAsync();
    // post is sent and we're awaiting echo
    expect(await fetchLatestPostFromDb()).toMatchObject({
      deliveryStatus: 'pending',
    });
    await sendPostPromise;
    expect(await fetchLatestPostFromDb()).toMatchObject({
      deliveryStatus: 'pending',
      blob: CLIENT_BLOB,
    });
    expect(JSON.stringify(vi.mocked(poke).mock.calls[0][0].json)).toContain(
      JSON.stringify(CLIENT_BLOB)
    );

    // directly after the message succeeds sending, sendPosts fetches the
    // channel posts to verify post was received - check for that scry
    expect(scry).toHaveBeenLastCalledWith(
      expect.objectContaining({
        app: 'chat',
        path: `/v4/dm/${TEST_CHANNEL}/writs/newest/20/light`,
      })
    );
  });

  test('session dies during send poke', async () => {
    vi.useFakeTimers();

    // explicitly clear session so we'll enqueue the post
    updateSession(null);

    const sendPostPromise = finalizeAndSendPost(buildTestDraft());
    await vi.runOnlyPendingTimersAsync();
    expect(await fetchLatestPostFromDb()).toMatchObject({
      deliveryStatus: 'enqueued',
    });

    let failPoke: (reason?: unknown) => void = () => {};
    const mockedPoke = vi.mocked(poke).mockImplementation(async (payload) => {
      if (payload.app !== 'chat' || payload.mark !== 'chat-dm-action-2') {
        // probably safe to just return here, but raising an error for now in caution
        throw new Error('Unrecognized poke');
      }
      // hang until manually rejecting via `failPoke()`
      await new Promise((_, reject) => {
        failPoke = reject;
      });
      throw new Error(
        "Shouldn't reach here - poke should hang or raise exception"
      );
    });

    // activate session
    updateSession({ startTime: Date.now(), channelStatus: 'active' });
    await vi.runOnlyPendingTimersAsync();

    // still pending because the poke is hanging
    expect(await fetchLatestPostFromDb()).toMatchObject({
      deliveryStatus: 'pending',
    });

    // simulate session dying
    updateSession({ channelStatus: 'errored' });
    failPoke(new Error('Manually failed poke'));
    await vi.runOnlyPendingTimersAsync();

    expect(mockedPoke).toHaveBeenCalledTimes(1);
    expect(mockedPoke).toHaveBeenLastCalledWith(
      expect.objectContaining({ mark: 'chat-dm-action-2' })
    );
    mockedPoke.mockClear();
    expect(await fetchLatestPostFromDb()).toMatchObject({
      deliveryStatus: 'failed',
    });

    // Even on failure, we return `undefined`
    await expect(sendPostPromise).resolves.toBeUndefined();
    // db still says failed after promise resolves
    expect(await fetchLatestPostFromDb()).toMatchObject({
      deliveryStatus: 'failed',
    });
    expect(mockedPoke).toHaveBeenCalledTimes(0);
  });

  test('interactive sends reject after recording a definitive failure', async () => {
    vi.useFakeTimers();
    updateSession({ startTime: Date.now(), channelStatus: 'active' });
    const sendError = new Error('definitive send failure');
    vi.mocked(poke).mockRejectedValueOnce(sendError);

    const sendPostPromise = finalizeAndSendPost(buildTestDraft(), {
      rejectOnDefinitiveFailure: true,
    });
    const rejection = expect(sendPostPromise).rejects.toBe(sendError);
    await vi.runOnlyPendingTimersAsync();
    await rejection;

    expect(await fetchLatestPostFromDb()).toMatchObject({
      deliveryStatus: 'failed',
    });
  });

  test('interactive sends reject when the channel is missing', async () => {
    await expect(
      finalizeAndSendPost(buildTestDraft({ channelId: 'missing-channel' }), {
        rejectOnDefinitiveFailure: true,
      })
    ).rejects.toThrow('channel missing-channel is missing');
  });

  test.each([
    ['~pinser-botter-sampel', null, null, true],
    [
      '~nec',
      JSON.stringify({ v: 1, harness: 'harness', version: '1' }),
      null,
      true,
    ],
    ['~bus', null, null, false],
    [
      '~pinser-botter-sampel',
      null,
      JSON.stringify({ v: 1, state: 'offline' }),
      false,
    ],
  ] as const)(
    'optimistic thinking during a DM send to %s (bot info %s, liveness %s) rolls back on failure',
    async (id, botInfo, botLiveness, expected) => {
      await db.insertContacts([{ id, botInfo, botLiveness }]);
      await db.insertChannels([
        db.buildChannel({ id, contactId: id, type: 'dm' }),
      ]);
      updateSession({ startTime: Date.now(), channelStatus: 'active' });
      vi.mocked(poke).mockRejectedValueOnce(new Error('send failed'));
      let thinkingAtSend: boolean | undefined;
      await finalizeAndSendPost(
        buildTestDraft({ channelId: id, channelType: 'dm' }),
        {
          onEnqueued: () => {
            thinkingAtSend = isOptimisticallyThinking(id);
          },
        }
      );
      expect(thinkingAtSend).toBe(expected);
      expect(isOptimisticallyThinking(id)).toBe(false);
    }
  );

  test('a fast bot reply ends thinking once, even if replayed after another send', async () => {
    const id = '~pinser-botter-sampel';
    const channel = db.buildChannel({ id, contactId: id, type: 'dm' });
    await db.insertChannels([channel]);
    updateSession({ startTime: Date.now(), channelStatus: 'active' });
    const send = () => {
      vi.mocked(poke).mockResolvedValueOnce(0);
      return finalizeAndSendPost(
        buildTestDraft({ channelId: id, channelType: 'dm' })
      );
    };
    await send();
    expect(isOptimisticallyThinking(id)).toBe(true);
    const post = db.buildPost({
      authorId: id,
      author: null,
      channel,
      sequenceNum: 2,
      content: [{ inline: ['Done'] }],
      deliveryStatus: 'sent',
    });
    // A bot clock ahead of ours makes the replay look fresh by timestamp alone.
    post.sentAt += 10_000;
    const deliver = () =>
      batchEffects('test:botReply', (ctx) =>
        sync.handleChatUpdate({ type: 'addPost', post }, ctx)
      );
    await deliver();
    expect(isOptimisticallyThinking(id)).toBe(false);
    await send();
    await deliver();
    expect(isOptimisticallyThinking(id)).toBe(true);
  });

  test.each(['delayed', 'in flight'])(
    'keeps the next indicator when the previous bot reply is %s',
    async (timing) => {
      const id = '~pinser-botter-sampel';
      const channel = db.buildChannel({ id, contactId: id, type: 'dm' });
      await db.insertChannels([channel]);
      const post = db.buildPost({
        authorId: id,
        channel,
        sequenceNum: 2,
        content: [{ inline: ['Done'] }],
        deliveryStatus: 'sent',
      });
      startOptimisticThinking(id);
      post.sentAt = Date.now() - (timing === 'delayed' ? 10_000 : 0);
      await batchEffects('test:previousBotReply', async (ctx) => {
        const pending = sync.handleChatUpdate({ type: 'addPost', post }, ctx);
        if (timing === 'in flight') {
          startOptimisticThinking(id);
        }
        await pending;
      });
      expect(isOptimisticallyThinking(id)).toBe(true);
    }
  );

  test('tracks whether a sent post is going to a bot DM', async () => {
    const botDmId = '~pinser-botter-sampel';
    const capture = vi.fn();

    useDebugStore.getState().initializeErrorLogger({ capture });
    vi.useFakeTimers();
    vi.mocked(poke).mockResolvedValue(0);

    await db.insertChannels([
      db.buildChannel({
        id: botDmId,
        contactId: botDmId,
        type: 'dm',
      }),
    ]);

    updateSession({ startTime: Date.now(), channelStatus: 'active' });

    const sendPostPromise = finalizeAndSendPost({
      channelId: botDmId,
      content: ['hello bot'],
      attachments: [],
      channelType: 'dm',
      replyToPostId: null,
      isEdit: false,
    });

    await vi.runOnlyPendingTimersAsync();
    await sendPostPromise;

    const sendPostEvent = capture.mock.calls.find(
      ([eventId]) => eventId === AnalyticsEvent.ActionSendPost
    );

    expect(sendPostEvent).toBeDefined();
    expect(sendPostEvent?.[1]).toEqual(
      expect.objectContaining({
        channelId: expect.any(String),
        channelType: 'dm',
        groupId: null,
        isBotDm: true,
      })
    );
    expect(sendPostEvent?.[1]?.channelId).not.toBe(botDmId);
  });
});

describe('finalizeAndSendPost', () => {
  beforeEach(async () => {
    // insert channel so we avoid a "missing channel" error
    await db.insertChannels([
      db.buildChannel({ id: TEST_CHANNEL, type: 'chat' }),
    ]);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.mocked(scry).mockClear();
    vi.mocked(poke).mockClear();
    useDebugStore.setState({ errorLogger: null });
    updateSession(null);
  });

  /**
   * Starts uploading image attachment and sending a post containing that
   * attachment, yielding control directly after calling `finalizeAndSendPost`.
   */
  function beginSendPostWithAttachments() {
    vi.useFakeTimers();
    vi.mocked(poke).mockResolvedValue(0);
    updateSession({ startTime: Date.now(), channelStatus: 'active' });
    const message = friendlyUniqueString();
    const fakeAsset = buildFakeImageAttachment(LOCAL_URI);

    // simulate upload start
    const uploadKey = unsafe_extractUploadKey(fakeAsset);
    setUploadState(uploadKey, {
      status: 'uploading',
      localUri: fakeAsset.file.uri,
    });

    const sendPostPromise = finalizeAndSendPost({
      channelId: TEST_CHANNEL,
      content: [message],
      attachments: [fakeAsset],
      channelType: 'chat',
      replyToPostId: null,
    });
    return {
      sendPostPromise,
      message,
      fakeAsset,
      uploadKey,
    };
  }

  test('happy path', async () => {
    const { sendPostPromise, message, uploadKey } =
      beginSendPostWithAttachments();
    await vi.runOnlyPendingTimersAsync();

    let latestPost = await fetchLatestPostFromDb();
    expect(latestPost).toMatchObject({
      channelId: TEST_CHANNEL,
      content: expect.stringContaining(message),
      deliveryStatus: 'enqueued',
    });
    // optimistic post has local URI
    expect(latestPost!.content).toEqual(expect.stringContaining(LOCAL_URI));

    // simulate upload success
    setUploadState(uploadKey, {
      status: 'success',
      remoteUri: REMOTE_URI,
    });

    await vi.runOnlyPendingTimersAsync();
    await expect(sendPostPromise).resolves.toBeUndefined();

    latestPost = await fetchLatestPostFromDb();
    expect(latestPost).toMatchObject({
      channelId: TEST_CHANNEL,
      content: expect.stringContaining(message),
      deliveryStatus: 'pending',
    });
    // after upload, post has remote URI
    expect(latestPost!.content).toEqual(expect.stringContaining(REMOTE_URI));
  });

  test('image upload fails', async () => {
    const { sendPostPromise, message, uploadKey } =
      beginSendPostWithAttachments();
    await vi.runOnlyPendingTimersAsync();

    // simulate upload failure
    setUploadState(uploadKey, {
      status: 'error',
      errorMessage: 'Simulated upload failure',
    });
    await vi.runOnlyPendingTimersAsync();

    // NB: finalizeAndSendPost will resolve even if the send fails!
    // This is matching legacy behavior of `sendPost`.
    await expect(sendPostPromise).resolves.toBeUndefined();

    // `Post#deliveryStatus` reflects failure
    expect(await fetchLatestPostFromDb()).toMatchObject({
      channelId: TEST_CHANNEL,
      content: expect.stringContaining(message),
      deliveryStatus: 'failed',
    });
  });

  test('can reject a definitive send failure for one-shot controls', async () => {
    vi.useFakeTimers();
    updateSession({ startTime: Date.now(), channelStatus: 'active' });
    vi.mocked(poke).mockRejectedValueOnce(new Error('definitive send failure'));

    const sendPostPromise = finalizeAndSendPost(buildTestDraft(), {
      rejectOnDefinitiveFailure: true,
    });
    const rejection = expect(sendPostPromise).rejects.toThrow(
      'definitive send failure'
    );
    await vi.runOnlyPendingTimersAsync();

    await rejection;
    expect(await fetchLatestPostFromDb()).toMatchObject({
      deliveryStatus: 'failed',
    });
  });

  test('does not reject after backend delivery when local cleanup fails', async () => {
    vi.useFakeTimers();
    updateSession({ startTime: Date.now(), channelStatus: 'active' });
    vi.mocked(poke).mockResolvedValueOnce(0);
    const cleanup = vi
      .spyOn(PostDataDraft, 'revokeBlobUrls')
      .mockImplementationOnce(() => {
        throw new Error('local cleanup failed');
      });

    const sendPostPromise = finalizeAndSendPost(buildTestDraft(), {
      rejectOnDefinitiveFailure: true,
    });
    await vi.runOnlyPendingTimersAsync();

    await expect(sendPostPromise).resolves.toBeUndefined();
    expect(await fetchLatestPostFromDb()).toMatchObject({
      deliveryStatus: 'pending',
    });
    cleanup.mockRestore();
  });

  test('tracks completion when a failed send succeeds on retry', async () => {
    setPostClientMetadata(CLIENT_METADATA);
    const capture = vi.fn();
    useDebugStore.getState().initializeErrorLogger({ capture });
    vi.useFakeTimers();
    updateSession({ startTime: Date.now(), channelStatus: 'active' });
    vi.mocked(poke).mockRejectedValueOnce(new Error('send failed'));

    const initialSend = finalizeAndSendPost(buildTestDraft());
    await vi.runOnlyPendingTimersAsync();
    await initialSend;

    const failedPost = await fetchLatestPostFromDb();
    expect(failedPost).toMatchObject({ deliveryStatus: 'failed' });
    expect(failedPost?.draft).toBeTruthy();

    vi.mocked(poke).mockResolvedValue(0);
    const channel = await db.getChannel({ id: TEST_CHANNEL });
    const retry = retrySendPost({
      channel: channel!,
      post: failedPost!,
    });
    await vi.runOnlyPendingTimersAsync();
    await retry;

    expect((await fetchLatestPostFromDb())?.blob).toBe(CLIENT_BLOB);
    expect(
      JSON.stringify(vi.mocked(poke).mock.calls.at(-1)![0].json)
    ).toContain(JSON.stringify(CLIENT_BLOB));

    expect(
      capture.mock.calls.filter(
        ([event]) => event === AnalyticsEvent.ContentSendCompleted
      )
    ).toHaveLength(1);
  });

  test('retry uses web transport for a local attachment', async () => {
    const attachment: ImageAttachment = {
      type: 'image',
      file: { uri: LOCAL_URI, width: 10, height: 10 },
    };
    const intent = Attachment.toUploadIntent(attachment);
    if (!intent.needsUpload) throw new Error('expected local image');
    const key = Attachment.UploadIntent.extractKey(intent);
    const success = { status: 'success', remoteUri: REMOTE_URI } as const;
    setUploadState(key, success);
    vi.useFakeTimers();
    updateSession({ startTime: Date.now(), channelStatus: 'active' });
    vi.mocked(poke).mockRejectedValueOnce(new Error('send failed'));
    const send = finalizeAndSendPost(
      buildTestDraft({ attachments: [attachment] })
    );
    await vi.runOnlyPendingTimersAsync();
    await send;
    const failed = await fetchLatestPostFromDb();
    expect(failed?.deliveryStatus).toBe('failed');
    const channel = await db.getChannel({ id: TEST_CHANNEL });
    const upload = vi
      .spyOn(storage, 'uploadAsset')
      .mockImplementation(async () => {
        setUploadState(key, success);
      });
    try {
      const retry = retrySendPost({
        post: failed!,
        channel: channel!,
        isWeb: true,
      });
      await vi.runOnlyPendingTimersAsync();
      await retry;
      expect(upload).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'image' }),
        true
      );
      expect((await fetchLatestPostFromDb())?.deliveryStatus).toBe('pending');
    } finally {
      upload.mockRestore();
    }
  });

  test('tracks completion when a post is forwarded', async () => {
    setPostClientMetadata(CLIENT_METADATA);
    const capture = vi.fn();
    useDebugStore.getState().initializeErrorLogger({ capture });
    vi.useFakeTimers();
    updateSession({ startTime: Date.now(), channelStatus: 'active' });

    const initialSend = finalizeAndSendPost(buildTestDraft());
    await vi.runOnlyPendingTimersAsync();
    await initialSend;

    const originalPost = await fetchLatestPostFromDb();
    capture.mockClear();

    const forward = forwardPost({
      postId: originalPost!.id,
      channelId: TEST_CHANNEL,
    });
    await vi.runOnlyPendingTimersAsync();
    await forward;

    expect((await fetchLatestPostFromDb())?.blob).toBe(CLIENT_BLOB);
    expect(
      JSON.stringify(vi.mocked(poke).mock.calls.at(-1)![0].json)
    ).toContain(JSON.stringify(CLIENT_BLOB));

    expect(
      capture.mock.calls.filter(
        ([event]) => event === AnalyticsEvent.ContentSendCompleted
      )
    ).toEqual([
      [
        AnalyticsEvent.ContentSendCompleted,
        { type: 'chat', isReply: false, attachmentTypes: [] },
      ],
    ]);
  });

  test('tracks completion when delivery is verified after a connection error', async () => {
    const capture = vi.fn();
    useDebugStore.getState().initializeErrorLogger({ capture });
    vi.useFakeTimers();
    updateSession({ startTime: Date.now(), channelStatus: 'active' });
    vi.mocked(poke).mockRejectedValueOnce(new Error('aborted'));

    const initialSend = finalizeAndSendPost(buildTestDraft());
    await vi.runOnlyPendingTimersAsync();
    await initialSend;

    const post = await fetchLatestPostFromDb();
    expect(post).toMatchObject({
      deliveryStatus: 'needs_verification',
      draft: expect.anything(),
    });
    vi.spyOn(api, 'getChannelPosts').mockResolvedValue({
      posts: [{ ...post!, id: 'verified-server-post' }],
      numStubs: 0,
      numDeletes: 0,
      newestSequenceNum: null,
    });

    await expect(verifyPostDelivery(post!)).resolves.toBe(true);

    expect(
      capture.mock.calls.filter(
        ([event]) => event === AnalyticsEvent.ContentSendCompleted
      )
    ).toHaveLength(1);
    expect(await fetchLatestPostFromDb()).toMatchObject({
      deliveryStatus: 'sent',
      draft: null,
    });
  });

  test('session connection lost during upload', async () => {
    const { sendPostPromise, message, uploadKey } =
      beginSendPostWithAttachments();
    await vi.runOnlyPendingTimersAsync();

    // lose session
    updateSession(null);

    // but upload completes
    setUploadState(uploadKey, {
      status: 'success',
      remoteUri: REMOTE_URI,
    });
    await vi.runOnlyPendingTimersAsync();

    // maybe unexpectedly, send succeeds!
    await expect(sendPostPromise).resolves.toBeUndefined();
    expect(await fetchLatestPostFromDb()).toMatchObject({
      channelId: TEST_CHANNEL,
      content: expect.stringContaining(message),
      deliveryStatus: 'pending',
    });
  });

  test('send image attachment shortly before session reconnects', async () => {
    const { sendPostPromise, uploadKey } = beginSendPostWithAttachments();

    // immediately lose session so we enqueue the post
    updateSession({ channelStatus: 'reconnecting' });
    await vi.runOnlyPendingTimersAsync();

    // ensure we enqueued the send
    expect(await fetchLatestPostFromDb()).toMatchObject({
      deliveryStatus: 'enqueued',
    });

    // upload completes while session is still dead
    setUploadState(uploadKey, {
      status: 'success',
      remoteUri: REMOTE_URI,
    });
    await vi.runOnlyPendingTimersAsync();

    // still waiting for session to reconnect
    expect(await fetchLatestPostFromDb()).toMatchObject({
      deliveryStatus: 'enqueued',
    });

    // when session reconnects, post gets sent
    updateSession({ channelStatus: 'reconnected' });
    await vi.runOnlyPendingTimersAsync();
    expect(await fetchLatestPostFromDb()).toMatchObject({
      deliveryStatus: 'pending',
    });
    expect(sendPostPromise).resolves.toBeUndefined();
  });

  test('queuing multiple messages', async () => {
    vi.useFakeTimers();
    vi.mocked(poke).mockResolvedValue(0);
    const postData = new Array(2).fill(undefined).map((_, index) => ({
      message: friendlyUniqueString(),
      attachment: buildFakeImageAttachment([LOCAL_URI, index].join('#')),
      sendPromise: null as null | Promise<void>,
      id: null as null | string,
      latestFromDb: null as null | db.Post,
    }));

    updateSession({ startTime: Date.now(), channelStatus: 'active' });

    // simulate upload start for both posts
    postData.forEach((post) => {
      setUploadState(unsafe_extractUploadKey(post.attachment), {
        status: 'uploading',
        localUri: post.attachment.file.uri,
      });
    });

    // send both posts, waiting in between to ensure they have different `sentAt`s
    for (const pd of postData) {
      vi.advanceTimersByTime(1000);
      pd.sendPromise = finalizeAndSendPost({
        channelId: TEST_CHANNEL,
        content: [pd.message],
        attachments: [pd.attachment],
        channelType: 'chat',
        replyToPostId: null,
      });

      // HACK: we want to await _some_ of the async calls in the send post
      // method (like fetching the post's channel from DB) so that we can get
      // to the "build optimistic post" part, but we don't want to await the
      // entire thing, as we are manually coordinating the server response (so
      // `await sendPromise` would hang).
      //
      // Using a `runOnlyPendingTimersAsync` gives us the ticks we need. If
      // this fails, all the posts being sent here will be sent at the same
      // time, giving them the same post ID, and code below will fail expects.
      await vi.runOnlyPendingTimersAsync();
    }
    await vi.runOnlyPendingTimersAsync();

    // find IDs of the posts we just sent
    const latestPostsFromDb = (await fetchLatestPostsFromDb(postData.length))!;
    postData.forEach((pd) => {
      pd.id =
        latestPostsFromDb.find(
          (p) => typeof p.content === 'string' && p.content.includes(pd.message)
        )?.id ?? null;
      expect(pd.id).toBeTruthy();
    });

    // call this to update each `postData[].latestFromDb`
    async function pullLatestDbPosts() {
      for (const pd of postData) {
        const post = await fetchPost(pd.id!);
        if (post == null) {
          throw new Error('Missing post in DB');
        }
        pd.latestFromDb = post;
      }
    }

    await pullLatestDbPosts();

    expect(postData[0].latestFromDb).toMatchObject({
      deliveryStatus: 'enqueued',
    });
    expect(postData[1].latestFromDb).toMatchObject({
      deliveryStatus: 'enqueued',
    });

    // post0 is enqueued first, so it has an earlier sentAt than post1
    expect(postData[0].latestFromDb!.sentAt).toBeLessThan(
      postData[1].latestFromDb!.sentAt
    );

    // complete upload for post1 first
    setUploadState(unsafe_extractUploadKey(postData[1].attachment), {
      status: 'success',
      remoteUri: REMOTE_URI,
    });
    await vi.runOnlyPendingTimersAsync();
    await pullLatestDbPosts();

    // even with upload completed, post1 is still enqueued (because it's
    // waiting for post0 to complete)
    expect(postData[1].latestFromDb).toMatchObject({
      deliveryStatus: 'enqueued',
    });

    // complete upload for post0
    setUploadState(unsafe_extractUploadKey(postData[0].attachment), {
      status: 'success',
      remoteUri: REMOTE_URI,
    });
    await vi.runOnlyPendingTimersAsync();
    await pullLatestDbPosts();

    for (const pd of postData) {
      expect(pd.latestFromDb).toMatchObject({
        deliveryStatus: 'pending',
      });
      expect(pd.sendPromise).resolves.toBeUndefined();
    }

    expect(postData[0].latestFromDb!.sentAt).toBeLessThan(
      postData[1].latestFromDb!.sentAt
    );
  });

  // this is similar to the above test, but I was trying to model a bug that
  // was happening in the real app
  test('queuing multiple messages without attachments', async () => {
    vi.useFakeTimers();
    vi.mocked(poke).mockResolvedValue(0);
    const postData = new Array(3).fill(undefined).map((_, index) => ({
      message: friendlyUniqueString(),
      attachment: index === 0 ? buildFakeImageAttachment(LOCAL_URI) : null,
      sendPromise: null as null | Promise<void>,
      id: null as null | string,
      latestFromDb: null as null | db.Post,
    }));

    updateSession({ startTime: Date.now(), channelStatus: 'active' });

    setUploadState(unsafe_extractUploadKey(postData[0].attachment!), {
      status: 'uploading',
      localUri: postData[0].attachment!.file.uri,
    });

    for (const pd of postData) {
      vi.advanceTimersByTime(1000);
      pd.sendPromise = finalizeAndSendPost({
        channelId: TEST_CHANNEL,
        content: [pd.message],
        attachments: pd.attachment ? [pd.attachment] : [],
        channelType: 'chat',
        replyToPostId: null,
      });

      // HACK: we want to await _some_ of the async calls in the send post
      // method (like fetching the post's channel from DB) so that we can get
      // to the "build optimistic post" part, but we don't want to await the
      // entire thing, as we are manually coordinating the server response (so
      // `await sendPromise` would hang).
      //
      // Using a `runOnlyPendingTimersAsync` gives us the ticks we need. If
      // this fails, all the posts being sent here will be sent at the same
      // time, giving them the same post ID, and code below will fail expects.
      await vi.runOnlyPendingTimersAsync();
    }
    await vi.runOnlyPendingTimersAsync();

    // find IDs of the posts we just sent
    const latestPostsFromDb = (await fetchLatestPostsFromDb(postData.length))!;
    postData.forEach((pd) => {
      pd.id =
        latestPostsFromDb.find(
          (p) => typeof p.content === 'string' && p.content.includes(pd.message)
        )?.id ?? null;
      expect(pd.id).toBeTruthy();
    });

    for (const pd of postData) {
      const post = await fetchPost(pd.id!);
      if (post == null) {
        throw new Error('Missing post in DB');
      }
      pd.latestFromDb = post;
    }

    // check that sentAt is correctly ordered
    expect(postData[0].latestFromDb!.sentAt).toBeLessThan(
      postData[1].latestFromDb!.sentAt
    );
    expect(postData[1].latestFromDb!.sentAt).toBeLessThan(
      postData[2].latestFromDb!.sentAt
    );

    setUploadState(unsafe_extractUploadKey(postData[0].attachment!), {
      status: 'success',
      remoteUri: REMOTE_URI,
    });
    await vi.runOnlyPendingTimersAsync();

    // check that pokes happen in order of sending
    expect(
      vi.mocked(poke).mock.calls.map((params) => JSON.stringify(params[0].json))
    ).toMatchObject(postData.map((pd) => expect.stringContaining(pd.message)));

    await Promise.all(postData.map((pd) => pd.sendPromise!));
  });

  test('sendReply', async () => {
    setPostClientMetadata(CLIENT_METADATA);
    await db.insertChannels([
      db.buildChannel({ id: 'zod/group/channel', type: 'chat' }),
    ]);
    const testChannel = (await db.getChannel({ id: 'zod/group/channel' }))!;

    vi.useFakeTimers();
    vi.mocked(poke).mockResolvedValue(0);
    updateSession({ startTime: Date.now(), channelStatus: 'active' });

    // create parent post
    const parentAuthorId = '~zod';
    const channel = await db.getChannel({ id: testChannel.id });
    const parentPost = db.buildPost({
      authorId: parentAuthorId,
      author: null,
      channel: channel!,
      sequenceNum: 1,
      content: [{ inline: ['Parent post'] }],
      deliveryStatus: 'sent',
    });
    await db.insertChannelPosts({ posts: [parentPost] });

    expect(poke).not.toHaveBeenCalled();

    // send reply
    const replyContent = friendlyUniqueString();
    const draft: PostDataDraft = {
      replyToPostId: parentPost.id,
      channelId: channel!.id,
      content: [replyContent],
      attachments: [],
      channelType: 'chat',
      isEdit: false,
    };
    const sendReplyPromise = finalizeAndSendPost(draft);

    await vi.runOnlyPendingTimersAsync();
    await sendReplyPromise;

    // reply was written to database
    const latestPost = await fetchLatestPostFromDb();
    expect(latestPost).toMatchObject({
      channelId: testChannel.id,
      parentId: parentPost.id,
      deliveryStatus: 'pending',
    });

    // reply action was sent
    expect(poke).toHaveBeenCalledWith(
      expect.objectContaining({
        app: 'channels',
        mark: 'channel-action-2',
        json: expect.objectContaining({
          channel: expect.objectContaining({
            action: {
              post: {
                reply: {
                  id: parentPost.id,
                  action: {
                    add: {
                      content: toPostData({ ...draft, attachments: [] }).story,
                      author: api.getCurrentUserId(),
                      sent: expect.any(Number),
                      blob: CLIENT_BLOB,
                    },
                  },
                },
              },
            },
          }),
        }),
      })
    );
  });
});

async function fetchLatestPostsFromDb(limit: number) {
  return await getClient()!
    .select()
    .from(db.schema.posts)
    .orderBy($.desc(db.schema.posts.sentAt))
    .limit(limit)
    .execute();
}

async function fetchLatestPostFromDb() {
  return (await fetchLatestPostsFromDb(1))?.at(0);
}

async function fetchPost(id: string) {
  return getClient()!.query.posts.findFirst({
    where: (posts, { eq }) => eq(posts.id, id),
  });
}

const friendlyUniqueString = (() => {
  let counter = 0;
  return () => {
    return `(${counter++}) The time is now ${new Date().toString()}`;
  };
})();

function buildFakeImageAttachment(uri: string): ImageAttachment {
  return {
    type: 'image',
    file: { width: 1, height: 1, uri },
  };
}

function unsafe_extractUploadKey(att: Attachment): Attachment.UploadIntent.Key {
  const uploadIntent = Attachment.toUploadIntent(att);
  if (!uploadIntent.needsUpload) {
    throw new Error("Attachment doesn't need upload");
  }
  return Attachment.UploadIntent.extractKey(uploadIntent);
}

// TLON-5606: lifecycle of a failed optimistic row when the user clears it.
describe('clearing a failed optimistic post', () => {
  beforeEach(async () => {
    await db.insertChannels([
      db.buildChannel({ id: TEST_CHANNEL, type: 'chat' }),
    ]);
    // `deletePost` dispatches an API call through `sessionActionQueue`, which
    // hangs indefinitely without an active session.
    vi.mocked(poke).mockResolvedValue(0);
    updateSession({ startTime: Date.now(), channelStatus: 'active' });
  });

  afterEach(() => {
    vi.mocked(poke).mockClear();
    updateSession(null);
  });

  async function seedFailedOptimisticPost(
    overrides: Partial<db.Post> = {}
  ): Promise<db.Post> {
    const channel = (await db.getChannel({ id: TEST_CHANNEL }))!;
    const post = db.buildPost({
      authorId: '~zod',
      author: null,
      channel,
      sequenceNum: 0,
      content: [{ inline: [friendlyUniqueString()] }],
      deliveryStatus: 'failed',
    });
    const merged = { ...post, ...overrides } as db.Post;
    await db.insertChannelPosts({ posts: [merged] });
    return merged;
  }

  test('mainline repro: action-menu deletePost() on a failed optimistic row hard-deletes the row and clears the pending layer', async () => {
    const post = await seedFailedOptimisticPost();

    // confirm preconditions: the row is in both the DB and the pending layer
    expect(await fetchPost(post.id)).toMatchObject({
      isDeleted: null,
      deliveryStatus: 'failed',
      sequenceNum: 0,
    });
    expect((await db.getPendingPosts(TEST_CHANNEL)).map((p) => p.id)).toContain(
      post.id
    );

    // The normal chat / thread action menu routes here. For a failed
    // optimistic row, `deletePost()` now short-circuits through the
    // `clearUnsentPost` branch instead of calling the server.
    await deletePost({ post });

    // Row is removed from the DB entirely — no ghost tombstone left over,
    // and no server round trip was attempted.
    expect(await fetchPost(post.id)).toBeUndefined();

    // Pending merge layer is clean.
    const pending = await db.getPendingPosts(TEST_CHANNEL);
    expect(pending.map((p) => p.id)).not.toContain(post.id);
    const merged = mergePendingPosts({
      newPosts: [],
      pendingPosts: pending,
      existingPosts: [],
      deletedPosts: {},
      hasNewest: true,
    });
    expect(merged.map((p) => p.id)).not.toContain(post.id);
  });

  test('action-menu deletePost() on a confirmed post still marks deleted locally and does NOT hard-delete', async () => {
    // Regression guard: we must not accidentally hard-delete confirmed
    // server-backed rows through the new short-circuit.
    const channel = (await db.getChannel({ id: TEST_CHANNEL }))!;
    const post = db.buildPost({
      authorId: '~zod',
      author: null,
      channel,
      sequenceNum: 5,
      content: [{ inline: ['confirmed post'] }],
      deliveryStatus: 'sent',
    });
    await db.insertChannelPosts({ posts: [post] });

    await deletePost({ post });

    const rowAfter = await fetchPost(post.id);
    expect(rowAfter).toBeTruthy();
    expect(rowAfter!.isDeleted).toBe(true);
    expect(rowAfter!.sequenceNum).toBe(5);
  });

  test('action-menu deletePost() on a failed optimistic reply removes the reply AND recomputes parent reply metadata', async () => {
    const channel = (await db.getChannel({ id: TEST_CHANNEL }))!;
    const parent = db.buildPost({
      authorId: '~zod',
      author: null,
      channel,
      sequenceNum: 1,
      content: [{ inline: ['parent'] }],
      deliveryStatus: 'sent',
    });
    await db.insertChannelPosts({ posts: [parent] });

    const failedReply = {
      ...db.buildPost({
        authorId: '~zod',
        author: null,
        channel,
        sequenceNum: 0,
        content: [{ inline: ['failed reply'] }],
        deliveryStatus: 'failed',
        parentId: parent.id,
      }),
      type: 'reply' as const,
    };
    await sync.handleAddPost(failedReply);

    expect((await fetchPost(parent.id))!.replyCount).toBe(1);

    // Thread-level action menu also routes to deletePost(). For a failed
    // reply, the failed-optimistic short-circuit runs instead of the normal
    // mark-deleted + server call path.
    await deletePost({ post: failedReply });

    expect(await fetchPost(failedReply.id)).toBeUndefined();
    const threadPosts = await db.getThreadPosts({
      parentId: parent.id,
      channelId: parent.channelId,
    });
    expect(threadPosts.map((p) => p.id)).not.toContain(failedReply.id);

    const parentAfter = await fetchPost(parent.id);
    expect(parentAfter!.replyCount).toBe(0);
    expect(parentAfter!.replyTime).toBeNull();
    expect(parentAfter!.replyContactIds).toEqual([]);
  });

  test('deleteFailedPost on a failed-send row removes it from the DB', async () => {
    const post = await seedFailedOptimisticPost();
    await deleteFailedPost({ post });

    expect(await fetchPost(post.id)).toBeUndefined();
    expect(
      (await db.getPendingPosts(TEST_CHANNEL)).map((p) => p.id)
    ).not.toContain(post.id);
  });

  test('deleteFailedPost on a failed-send reply removes the reply AND restores parent reply metadata', async () => {
    const channel = (await db.getChannel({ id: TEST_CHANNEL }))!;
    const parent = db.buildPost({
      authorId: '~zod',
      author: null,
      channel,
      sequenceNum: 1,
      content: [{ inline: ['parent'] }],
      deliveryStatus: 'sent',
    });
    await db.insertChannelPosts({ posts: [parent] });

    const failedReply = {
      ...db.buildPost({
        authorId: '~zod',
        author: null,
        channel,
        sequenceNum: 0,
        content: [{ inline: ['failed reply'] }],
        deliveryStatus: 'failed',
        parentId: parent.id,
      }),
      type: 'reply' as const,
    };

    // Go through the real optimistic reply path so the parent's reply
    // summary is mutated exactly the way a send would mutate it.
    await sync.handleAddPost(failedReply);

    const parentBefore = await fetchPost(parent.id);
    expect(parentBefore!.replyCount).toBe(1);
    expect(parentBefore!.replyTime).toBe(failedReply.sentAt);
    expect(parentBefore!.replyContactIds).toEqual(['~zod']);

    await deleteFailedPost({ post: failedReply });

    expect(await fetchPost(failedReply.id)).toBeUndefined();
    const threadPosts = await db.getThreadPosts({
      parentId: parent.id,
      channelId: parent.channelId,
    });
    expect(threadPosts.map((p) => p.id)).not.toContain(failedReply.id);

    // Parent reply summary restored (no stale count/time/contacts).
    const parentAfter = await fetchPost(parent.id);
    expect(parentAfter!.replyCount).toBe(0);
    expect(parentAfter!.replyTime).toBeNull();
    expect(parentAfter!.replyContactIds).toEqual([]);
  });

  test('deleteFailedPost on a failed reply leaves sibling reply metadata intact on the parent', async () => {
    const channel = (await db.getChannel({ id: TEST_CHANNEL }))!;
    const parent = db.buildPost({
      authorId: '~zod',
      author: null,
      channel,
      sequenceNum: 1,
      content: [{ inline: ['parent'] }],
      deliveryStatus: 'sent',
    });
    await db.insertChannelPosts({ posts: [parent] });

    const survivingReply = {
      ...db.buildPost({
        authorId: '~bus',
        author: null,
        channel,
        sequenceNum: 2,
        content: [{ inline: ['kept reply'] }],
        deliveryStatus: 'sent',
        parentId: parent.id,
      }),
      type: 'reply' as const,
    };
    await sync.handleAddPost(survivingReply);

    // small delay so failed reply has a larger sentAt than the surviving one
    const failedReply = {
      ...db.buildPost({
        authorId: '~zod',
        author: null,
        channel,
        sequenceNum: 0,
        content: [{ inline: ['failed reply'] }],
        deliveryStatus: 'failed',
        parentId: parent.id,
      }),
      type: 'reply' as const,
      sentAt: survivingReply.sentAt + 1000,
    };
    await sync.handleAddPost(failedReply);

    await deleteFailedPost({ post: failedReply });

    const parentAfter = await fetchPost(parent.id);
    expect(parentAfter!.replyCount).toBe(1);
    expect(parentAfter!.replyTime).toBe(survivingReply.sentAt);
    expect(parentAfter!.replyContactIds).toEqual(['~bus']);
  });

  test('newPosts path: an optimistic failed row that is deleted on-screen is excluded from mergePendingPosts even when filterDeleted is false', async () => {
    // Simulate what `useChannelPosts` sees: the optimistic failed row is
    // cached in `newPosts` and also lives in the DB-backed `pendingPosts`.
    const post = await seedFailedOptimisticPost();

    // Pre-delete: row is in both inputs and shows in the merged output.
    let pending = await db.getPendingPosts(TEST_CHANNEL);
    let merged = mergePendingPosts({
      newPosts: [post],
      pendingPosts: pending,
      existingPosts: [],
      deletedPosts: {},
      hasNewest: true,
      filterDeleted: false,
    });
    expect(merged.map((p) => p.id)).toContain(post.id);

    // Long-press Delete via the confirmed repro path.
    await deletePost({ post });

    // The DB-backed pending layer is cleaned up by the `getPendingPosts`
    // narrowing. The session-local overlay is populated by
    // `deleteFromChannelPosts(post)` — we simulate the same overlay state a
    // live `useChannelPosts` hook would hold onto.
    pending = await db.getPendingPosts(TEST_CHANNEL);
    merged = mergePendingPosts({
      newPosts: [post],
      pendingPosts: pending,
      existingPosts: [],
      deletedPosts: { [post.id]: true },
      hasNewest: true,
      filterDeleted: false,
    });
    expect(merged.map((p) => p.id)).not.toContain(post.id);
  });

  test('deleteFailedPost on a needs_verification row does NOT hard-delete (row may live on server)', async () => {
    const post = await seedFailedOptimisticPost({
      deliveryStatus: 'needs_verification',
    });
    await deleteFailedPost({ post });

    const rowAfter = await fetchPost(post.id);
    expect(rowAfter).toBeTruthy();
    expect(rowAfter!.isDeleted).toBe(true);
    expect(rowAfter!.deliveryStatus).toBe('needs_verification');
    expect(rowAfter!.sequenceNum).toBe(0);

    // Under the narrowed `getPendingPosts` contract, deleted rows that may
    // still be server-backed (`needs_verification`, `sent`) are retained
    // as a DB-backed tombstone source so the remount path can still
    // surface them before the sequenced `addPost` arrives. Only truly
    // local-only deleted failed sends are excluded.
    expect((await db.getPendingPosts(TEST_CHANNEL)).map((p) => p.id)).toContain(
      post.id
    );
  });

  test('deleteFailedPost on a failed-edit (confirmed row) does NOT hard-delete', async () => {
    const channel = (await db.getChannel({ id: TEST_CHANNEL }))!;
    const post = db.buildPost({
      authorId: '~zod',
      author: null,
      channel,
      sequenceNum: 5,
      content: [{ inline: ['original confirmed post'] }],
      deliveryStatus: 'sent',
    });
    await db.insertChannelPosts({ posts: [post] });
    await db.updatePost({ id: post.id, editStatus: 'failed' });

    await deleteFailedPost({ post: { ...post, editStatus: 'failed' } });

    const rowAfter = await fetchPost(post.id);
    expect(rowAfter).toBeTruthy();
    expect(rowAfter!.isDeleted).toBe(true);
    expect(rowAfter!.sequenceNum).toBe(5);
  });

  test('deleteFailedPost on a failed-delete (confirmed row) does NOT hard-delete', async () => {
    const channel = (await db.getChannel({ id: TEST_CHANNEL }))!;
    const post = db.buildPost({
      authorId: '~zod',
      author: null,
      channel,
      sequenceNum: 7,
      content: [{ inline: ['original confirmed post'] }],
      deliveryStatus: 'sent',
    });
    await db.insertChannelPosts({ posts: [post] });
    await db.updatePost({ id: post.id, deleteStatus: 'failed' });

    await deleteFailedPost({ post: { ...post, deleteStatus: 'failed' } });

    const rowAfter = await fetchPost(post.id);
    expect(rowAfter).toBeTruthy();
    expect(rowAfter!.isDeleted).toBe(true);
    expect(rowAfter!.sequenceNum).toBe(7);
  });

  test('clearing a failed top-level post repoints channel preview to the previous previewable post', async () => {
    const channel = (await db.getChannel({ id: TEST_CHANNEL }))!;
    const previous = db.buildPost({
      authorId: '~zod',
      author: null,
      channel,
      sequenceNum: 5,
      content: [{ inline: ['previous previewable post'] }],
      deliveryStatus: 'sent',
    });
    await db.insertChannelPosts({ posts: [previous] });

    // Seed the channel head to the previous post before the failed send.
    await db.updateChannel({
      id: TEST_CHANNEL,
      lastPostId: previous.id,
      lastPostAt: previous.receivedAt,
    });

    const failed = await seedFailedOptimisticPost();

    await deletePost({ post: failed });

    const chan = await db.getChannel({ id: TEST_CHANNEL });
    expect(chan!.lastPostId).toBe(previous.id);
    expect(chan!.lastPostAt).toBe(previous.receivedAt);
  });

  test('clearing a failed top-level post nulls channel preview when no previewable post remains', async () => {
    const failed = await seedFailedOptimisticPost();
    await db.updateChannel({
      id: TEST_CHANNEL,
      lastPostId: failed.id,
      lastPostAt: failed.receivedAt,
    });

    await deletePost({ post: failed });

    const chan = await db.getChannel({ id: TEST_CHANNEL });
    expect(chan!.lastPostId).toBeNull();
    expect(chan!.lastPostAt).toBeNull();
  });

  test('clearing a failed reply does NOT touch the channel preview fields', async () => {
    const channel = (await db.getChannel({ id: TEST_CHANNEL }))!;
    const parent = db.buildPost({
      authorId: '~zod',
      author: null,
      channel,
      sequenceNum: 3,
      content: [{ inline: ['parent'] }],
      deliveryStatus: 'sent',
    });
    await db.insertChannelPosts({ posts: [parent] });
    await db.updateChannel({
      id: TEST_CHANNEL,
      lastPostId: parent.id,
      lastPostAt: parent.receivedAt,
    });

    const failedReply = {
      ...db.buildPost({
        authorId: '~zod',
        author: null,
        channel,
        sequenceNum: 0,
        content: [{ inline: ['failed reply'] }],
        deliveryStatus: 'failed',
        parentId: parent.id,
      }),
      type: 'reply' as const,
    };
    await sync.handleAddPost(failedReply);

    await deletePost({ post: failedReply });

    const chan = await db.getChannel({ id: TEST_CHANNEL });
    // Reply path must not repoint or null the channel head.
    expect(chan!.lastPostId).toBe(parent.id);
    expect(chan!.lastPostAt).toBe(parent.receivedAt);
  });

  test('clearing a failed reply against a partial thread cache preserves server-known reply summary', async () => {
    // Simulates the scenario where the parent carries server-sourced
    // `replyMeta` (e.g., 8 replies) but only a subset is locally cached —
    // here just the one failed optimistic reply we are about to clear. The
    // `addReplyToPost` path bumped replyCount to 9 when the optimistic
    // reply landed; clearing it must bring it back to 8 without collapsing
    // `replyCount` to 0 and without regressing server-known `replyTime` /
    // `replyContactIds`.
    const channel = (await db.getChannel({ id: TEST_CHANNEL }))!;
    const parent = db.buildPost({
      authorId: '~zod',
      author: null,
      channel,
      sequenceNum: 3,
      content: [{ inline: ['parent'] }],
      deliveryStatus: 'sent',
    });
    await db.insertChannelPosts({ posts: [parent] });

    // Seed server-sourced reply summary. The server's newest reply time is
    // in the future (server has replies newer than anything we're about to
    // send locally) so the optimistic add must not regress it.
    const serverReplyTime = Date.now() + 60_000;
    const serverContacts = ['~remote-1', '~remote-2'];
    await db.updatePost({
      id: parent.id,
      replyCount: 8,
      replyTime: serverReplyTime,
      replyContactIds: serverContacts,
    });

    const failedReply = {
      ...db.buildPost({
        authorId: '~zod',
        author: null,
        channel,
        sequenceNum: 0,
        content: [{ inline: ['failed reply'] }],
        deliveryStatus: 'failed',
        parentId: parent.id,
      }),
      type: 'reply' as const,
    };
    await sync.handleAddPost(failedReply);
    // handleAddPost → addReplyToPost bumped replyCount by 1 (no replyMeta
    // was supplied for the optimistic insert). It did NOT regress the
    // server-known replyTime because the local reply's sentAt is older.
    const parentBefore = await fetchPost(parent.id);
    expect(parentBefore!.replyCount).toBe(9);
    expect(parentBefore!.replyTime).toBe(serverReplyTime);
    expect(parentBefore!.replyContactIds).toEqual([...serverContacts, '~zod']);

    await deletePost({ post: failedReply });

    const parentAfter = await fetchPost(parent.id);
    // Partial-cache regime: only the +1 optimistic bump is undone. Server-
    // known summary fields stay intact.
    expect(parentAfter!.replyCount).toBe(8);
    expect(parentAfter!.replyTime).toBe(serverReplyTime);
    // The ~zod append stays (partial regime leaves replyContactIds alone).
    // That is acceptable and will reconcile on next thread sync — the
    // critical invariant here is `replyCount` not collapsing.
    expect(parentAfter!.replyContactIds).toEqual([...serverContacts, '~zod']);
  });

  test('clearing a failed top-level post in a grouped channel repairs both channel and parent group preview', async () => {
    const GROUP_ID = '~zod/group-preview-repair';
    const GROUPED_CHANNEL_ID = 'chat/~zod/group-preview-channel';
    await db.insertGroups({
      groups: [
        {
          id: GROUP_ID,
          currentUserIsMember: true,
          currentUserIsHost: false,
          hostUserId: '~zod',
          lastPostId: 'seeded-stale',
          lastPostAt: 2000,
        } as unknown as Parameters<typeof db.insertGroups>[0]['groups'][number],
      ],
    });
    await db.insertChannels([
      db.buildChannel({
        id: GROUPED_CHANNEL_ID,
        type: 'chat',
        groupId: GROUP_ID,
      }),
    ]);
    const groupedChannel = (await db.getChannel({ id: GROUPED_CHANNEL_ID }))!;

    const previous = db.buildPost({
      authorId: '~zod',
      author: null,
      channel: groupedChannel,
      sequenceNum: 5,
      content: [{ inline: ['previous previewable post'] }],
      deliveryStatus: 'sent',
    });
    await db.insertChannelPosts({ posts: [previous] });
    await db.updateChannel({
      id: GROUPED_CHANNEL_ID,
      lastPostId: previous.id,
      lastPostAt: previous.receivedAt,
    });

    // Seed the failed optimistic top-level post on the same grouped channel.
    const failed = db.buildPost({
      authorId: '~zod',
      author: null,
      channel: groupedChannel,
      sequenceNum: 0,
      content: [{ inline: [friendlyUniqueString()] }],
      deliveryStatus: 'failed',
    });
    await db.insertChannelPosts({ posts: [failed] });

    await deletePost({ post: failed });

    const chan = await db.getChannel({ id: GROUPED_CHANNEL_ID });
    expect(chan!.lastPostId).toBe(previous.id);
    expect(chan!.lastPostAt).toBe(previous.receivedAt);

    const group = await db.getGroup({ id: GROUP_ID });
    // Parent group preview must follow the channel head back down.
    expect(group!.lastPostId).toBe(previous.id);
    expect(group!.lastPostAt).toBe(previous.receivedAt);
  });

  test('clearing a failed reply in a grouped channel does NOT disturb parent group last-post metadata', async () => {
    const GROUP_ID = '~zod/group-reply-isolate';
    const GROUPED_CHANNEL_ID = 'chat/~zod/group-reply-channel';
    await db.insertGroups({
      groups: [
        {
          id: GROUP_ID,
          currentUserIsMember: true,
          currentUserIsHost: false,
          hostUserId: '~zod',
        } as unknown as Parameters<typeof db.insertGroups>[0]['groups'][number],
      ],
    });
    await db.insertChannels([
      db.buildChannel({
        id: GROUPED_CHANNEL_ID,
        type: 'chat',
        groupId: GROUP_ID,
      }),
    ]);
    const groupedChannel = (await db.getChannel({ id: GROUPED_CHANNEL_ID }))!;

    const parent = db.buildPost({
      authorId: '~zod',
      author: null,
      channel: groupedChannel,
      sequenceNum: 4,
      content: [{ inline: ['parent'] }],
      deliveryStatus: 'sent',
    });
    await db.insertChannelPosts({ posts: [parent] });
    await db.updateChannel({
      id: GROUPED_CHANNEL_ID,
      lastPostId: parent.id,
      lastPostAt: parent.receivedAt,
    });
    // Seed a deliberate, distinct group preview so we can catch accidental
    // writes.
    await db.insertGroups({
      groups: [
        {
          id: GROUP_ID,
          currentUserIsMember: true,
          currentUserIsHost: false,
          hostUserId: '~zod',
          lastPostId: parent.id,
          lastPostAt: parent.receivedAt,
        } as unknown as Parameters<typeof db.insertGroups>[0]['groups'][number],
      ],
    });

    const failedReply = {
      ...db.buildPost({
        authorId: '~zod',
        author: null,
        channel: groupedChannel,
        sequenceNum: 0,
        content: [{ inline: ['failed reply'] }],
        deliveryStatus: 'failed',
        parentId: parent.id,
      }),
      type: 'reply' as const,
    };
    await sync.handleAddPost(failedReply);

    const groupBefore = await db.getGroup({ id: GROUP_ID });
    await deletePost({ post: failedReply });
    const groupAfter = await db.getGroup({ id: GROUP_ID });

    // Reply path must not mutate the group preview.
    expect(groupAfter!.lastPostId).toBe(groupBefore!.lastPostId);
    expect(groupAfter!.lastPostAt).toBe(groupBefore!.lastPostAt);
  });

  test('deletePost() re-reads the DB row before picking the hard-delete path; stale failed snapshot does NOT hard-delete a row that has since moved to enqueued', async () => {
    // Simulate a race: the UI holds a failed snapshot (e.g. the retry sheet
    // captured the post state at the moment it opened), but by the time
    // Delete fires the row has already been advanced back to 'enqueued' by
    // `retrySendPost()` or similar. The hard-delete branch must NOT fire.
    const post = await seedFailedOptimisticPost();
    const staleSnapshot: db.Post = {
      ...post,
      deliveryStatus: 'failed',
      sequenceNum: 0,
    };
    // Advance the authoritative DB row past the "never sent" shape.
    await db.updatePost({ id: post.id, deliveryStatus: 'enqueued' });

    await deletePost({ post: staleSnapshot });

    // Row must NOT have been hard-deleted — it still exists, and it went
    // through the normal `markPostAsDeleted` optimistic update path.
    const rowAfter = await fetchPost(post.id);
    expect(rowAfter).toBeTruthy();
    expect(rowAfter!.isDeleted).toBe(true);
  });

  test('deleteFailedPost() re-reads the DB row; stale failed snapshot does NOT hard-delete a delivered row', async () => {
    // The retry-sheet caller's `post` snapshot still says failed, but the
    // authoritative row has been reconciled into a delivered server-backed
    // state (`sequenceNum > 0`, `deliveryStatus: 'sent'`). We must not
    // hard-delete such a row.
    const post = await seedFailedOptimisticPost();
    const staleSnapshot: db.Post = {
      ...post,
      deliveryStatus: 'failed',
      sequenceNum: 0,
    };
    await db.updatePost({
      id: post.id,
      deliveryStatus: 'sent',
      sequenceNum: 42,
    });

    await deleteFailedPost({ post: staleSnapshot });

    const rowAfter = await fetchPost(post.id);
    expect(rowAfter).toBeTruthy();
    expect(rowAfter!.isDeleted).toBe(true);
    expect(rowAfter!.sequenceNum).toBe(42);
  });

  test('deletePost() is a no-op when the row is already gone; does not re-run clearUnsentPost on stale snapshot', async () => {
    // Simulates a duplicate Delete fired from stale UI state after the
    // failed reply row has already been removed (e.g. the user tapped
    // Delete twice, or a retry-sheet action raced a long-press). The first
    // cleanup already called `undoOptimisticReplyBump` on the parent; the
    // second call must not decrement parent metadata a second time.
    const channel = (await db.getChannel({ id: TEST_CHANNEL }))!;
    const parent = db.buildPost({
      authorId: '~zod',
      author: null,
      channel,
      sequenceNum: 3,
      content: [{ inline: ['parent'] }],
      deliveryStatus: 'sent',
    });
    await db.insertChannelPosts({ posts: [parent] });
    // Seed a parent reply summary as it would look after the first cleanup
    // has already run (one reply removed, one sibling remaining).
    await db.updatePost({
      id: parent.id,
      replyCount: 5,
      replyTime: 9999,
      replyContactIds: ['~alfa', '~bravo'],
    });

    const staleReplySnapshot: db.Post = {
      ...db.buildPost({
        authorId: '~zod',
        author: null,
        channel,
        sequenceNum: 0,
        content: [{ inline: ['ghost reply'] }],
        deliveryStatus: 'failed',
        parentId: parent.id,
      }),
      type: 'reply' as const,
    };
    // Row is NOT in the DB — this is the stale-duplicate-delete scenario.

    await deletePost({ post: staleReplySnapshot });

    // Parent reply summary must be untouched.
    const parentAfter = await fetchPost(parent.id);
    expect(parentAfter!.replyCount).toBe(5);
    expect(parentAfter!.replyTime).toBe(9999);
    expect(parentAfter!.replyContactIds).toEqual(['~alfa', '~bravo']);
  });

  test('deleteFailedPost() is a no-op when the row is already gone', async () => {
    const channel = (await db.getChannel({ id: TEST_CHANNEL }))!;
    const parent = db.buildPost({
      authorId: '~zod',
      author: null,
      channel,
      sequenceNum: 3,
      content: [{ inline: ['parent'] }],
      deliveryStatus: 'sent',
    });
    await db.insertChannelPosts({ posts: [parent] });
    await db.updatePost({
      id: parent.id,
      replyCount: 5,
      replyTime: 9999,
      replyContactIds: ['~alfa', '~bravo'],
    });

    const staleReplySnapshot: db.Post = {
      ...db.buildPost({
        authorId: '~zod',
        author: null,
        channel,
        sequenceNum: 0,
        content: [{ inline: ['ghost reply'] }],
        deliveryStatus: 'failed',
        parentId: parent.id,
      }),
      type: 'reply' as const,
    };

    await deleteFailedPost({ post: staleReplySnapshot });

    const parentAfter = await fetchPost(parent.id);
    expect(parentAfter!.replyCount).toBe(5);
    expect(parentAfter!.replyTime).toBe(9999);
    expect(parentAfter!.replyContactIds).toEqual(['~alfa', '~bravo']);
  });
});

// TLON-6133: deleting a post that is pinned/arranged also removes it from
// the channel order.
describe('deleting a pinned post', () => {
  const GROUP_CHANNEL = 'chat/~zod/general';
  const GROUP_ID = '~zod/test-group';

  beforeEach(async () => {
    await getClient()!
      .insert(db.schema.groups)
      .values({
        id: GROUP_ID,
        currentUserIsMember: true,
        currentUserIsHost: false,
        hostUserId: '~zod',
      })
      .onConflictDoNothing();
    await db.insertChannels([
      db.buildChannel({
        id: GROUP_CHANNEL,
        type: 'chat',
        groupId: GROUP_ID,
      }),
    ]);
    vi.mocked(poke).mockResolvedValue(0);
    updateSession({ startTime: Date.now(), channelStatus: 'active' });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.mocked(poke).mockReset();
    updateSession(null);
  });

  async function seedPinnedPost(order?: string[]): Promise<db.Post> {
    const channel = (await db.getChannel({ id: GROUP_CHANNEL }))!;
    const post = db.buildPost({
      authorId: '~zod',
      author: null,
      channel,
      sequenceNum: 1,
      content: [{ inline: ['pinned post'] }],
      deliveryStatus: 'sent',
    });
    await db.insertChannelPosts({ posts: [post] });
    await db.updateChannel({
      id: GROUP_CHANNEL,
      order: order ?? [post.id],
    });
    return post;
  }

  test('deletePost removes the post from the channel order', async () => {
    const post = await seedPinnedPost();

    await deletePost({ post });

    expect((await fetchPost(post.id))!.isDeleted).toBe(true);
    const channelAfter = await db.getChannel({ id: GROUP_CHANNEL });
    expect(channelAfter!.order).toEqual([]);

    // Only the delete poke goes out — the channel host drops the post from
    // the order itself, and a non-admin author couldn't reorder anyway.
    const orderPokes = vi
      .mocked(poke)
      .mock.calls.filter(([payload]) => payload.json?.channel?.action?.order);
    expect(orderPokes).toEqual([]);
  });

  test('deletePost leaves other arranged posts in the order', async () => {
    const post = await seedPinnedPost();
    await db.updateChannel({
      id: GROUP_CHANNEL,
      order: ['~2024.1.1..0.0.0', post.id, '~2024.2.2..0.0.0'],
    });

    await deletePost({ post });

    const channelAfter = await db.getChannel({ id: GROUP_CHANNEL });
    expect(channelAfter!.order).toEqual([
      '~2024.1.1..0.0.0',
      '~2024.2.2..0.0.0',
    ]);
  });

  test('failed deletePost restores the post when it is still on the server', async () => {
    const post = await seedPinnedPost();
    vi.mocked(poke).mockRejectedValue(new Error('delete failed'));
    vi.spyOn(api, 'getPostWithReplies').mockResolvedValue(post);

    await deletePost({ post });

    expect((await fetchPost(post.id))!.deleteStatus).toBe('failed');
    const channelAfter = await db.getChannel({ id: GROUP_CHANNEL });
    expect(channelAfter!.order).toEqual([post.id]);
  });

  test('lost acknowledgement keeps a server-confirmed deletion', async () => {
    const post = await seedPinnedPost();
    vi.mocked(poke).mockRejectedValue(new Error('ack lost'));
    vi.spyOn(api, 'getPostWithReplies').mockResolvedValue({
      ...post,
      isDeleted: true,
    });

    await deletePost({ post });

    expect((await fetchPost(post.id))!.deleteStatus).toBe('sent');
    const channelAfter = await db.getChannel({ id: GROUP_CHANNEL });
    expect(channelAfter!.order).toEqual([]);
  });

  test('404 verification keeps the deletion because channel scries omit tombstones', async () => {
    const post = await seedPinnedPost();
    vi.mocked(poke).mockRejectedValue(new Error('ack lost'));
    vi.spyOn(api, 'getPostWithReplies').mockRejectedValue(
      new api.BadResponseError(404, '')
    );

    await deletePost({ post });

    expect((await fetchPost(post.id))!.deleteStatus).toBe('sent');
    const channelAfter = await db.getChannel({ id: GROUP_CHANNEL });
    expect(channelAfter!.order).toEqual([]);
  });

  test('unreachable verification rolls back until the next sync', async () => {
    const post = await seedPinnedPost();
    vi.mocked(poke).mockRejectedValue(new Error('delete failed'));
    vi.spyOn(api, 'getPostWithReplies').mockRejectedValue(
      new Error('ship unreachable')
    );

    await deletePost({ post });

    expect((await fetchPost(post.id))!.deleteStatus).toBe('failed');
    const channelAfter = await db.getChannel({ id: GROUP_CHANNEL });
    expect(channelAfter!.order).toEqual([post.id]);
  });
});

// TLON-6252: deleting the newest post must move the chat-list preview back to
// the previous post, for the channel and for its group.
describe('deleting the newest post', () => {
  const GROUP_CHANNEL = 'chat/~zod/preview';
  const GROUP_ID = '~zod/preview-group';

  beforeEach(async () => {
    await getClient()!
      .insert(db.schema.groups)
      .values({
        id: GROUP_ID,
        currentUserIsMember: true,
        currentUserIsHost: false,
        hostUserId: '~zod',
      })
      .onConflictDoNothing();
    await db.insertChannels([
      db.buildChannel({
        id: GROUP_CHANNEL,
        type: 'chat',
        groupId: GROUP_ID,
      }),
    ]);
    vi.mocked(poke).mockResolvedValue(0);
    updateSession({ startTime: Date.now(), channelStatus: 'active' });
  });

  afterEach(() => {
    vi.mocked(poke).mockReset();
    updateSession(null);
  });

  async function seedPosts() {
    const channel = (await db.getChannel({ id: GROUP_CHANNEL }))!;
    const [previous, head] = ['previous', 'head'].map((text, i) =>
      db.buildPost({
        authorId: '~zod',
        author: null,
        channel,
        sequenceNum: i + 1,
        content: [{ inline: [text] }],
        deliveryStatus: 'sent',
      })
    );
    await db.insertChannelPosts({ posts: [previous] });
    await db.insertChannelPosts({ posts: [head] });
    return { previous, head };
  }

  async function expectPreview(post: db.Post) {
    const channel = await db.getChannel({ id: GROUP_CHANNEL });
    expect(channel!.lastPostId).toBe(post.id);
    expect(channel!.lastPostAt).toBe(post.receivedAt);
    const group = await db.getGroup({ id: GROUP_ID });
    expect(group!.lastPostId).toBe(post.id);
    expect(group!.lastPostAt).toBe(post.receivedAt);
  }

  test('deletePost falls back to the previous post', async () => {
    const { previous, head } = await seedPosts();

    await deletePost({ post: head });

    await expectPreview(previous);
  });

  test('a failed deletePost restores the deleted post as the preview', async () => {
    const { head } = await seedPosts();
    vi.mocked(poke).mockRejectedValue(new Error('delete failed'));

    await deletePost({ post: head });

    expect((await fetchPost(head.id))!.deleteStatus).toBe('failed');
    await expectPreview(head);
  });

  test('deleting a reply leaves the preview alone', async () => {
    const { head } = await seedPosts();
    const reply = {
      ...db.buildPost({
        authorId: '~zod',
        author: null,
        channel: (await db.getChannel({ id: GROUP_CHANNEL }))!,
        sequenceNum: null,
        content: [{ inline: ['reply'] }],
        deliveryStatus: 'sent',
        parentId: head.id,
      }),
      type: 'reply' as const,
    };
    await sync.handleAddPost(reply);

    await deletePost({ post: reply });

    await expectPreview(head);
  });
});

// The %edit arm stores the submitted essay wholesale, so an edit that drops the
// author object rewrites a bot-authored post to a bare ship and strips its
// "Bot" tag.
describe('editing preserves authorship shape', () => {
  const BOT_CHANNEL = 'chat/~zod/bots';
  const BOT_SHIP = '~ridlur-figbud';

  beforeEach(async () => {
    await db.insertChannels([
      db.buildChannel({ id: BOT_CHANNEL, type: 'chat' }),
    ]);
    vi.mocked(poke).mockResolvedValue(0);
    updateSession({ startTime: Date.now(), channelStatus: 'active' });
  });

  afterEach(() => {
    vi.mocked(poke).mockReset();
    updateSession(null);
  });

  async function seedPost(
    isBot: boolean,
    { parentId }: { parentId?: string } = {}
  ): Promise<db.Post> {
    const channel = (await db.getChannel({ id: BOT_CHANNEL }))!;
    const post = db.buildPost({
      authorId: BOT_SHIP,
      author: null,
      channel,
      sequenceNum: 1,
      content: [{ inline: ['original'] }],
      deliveryStatus: 'sent',
      ...(parentId ? { parentId } : {}),
    });
    await db.insertChannelPosts({ posts: [{ ...post, isBot, parentId }] });
    const stored = (await fetchPost(post.id))!;
    expect(stored.isBot).toBe(isBot);
    return stored;
  }

  // Top-level edits and reply edits ride different arms of the same action —
  // `post.edit.essay` vs `post.reply.action.edit['reply-essay']` — so the
  // author is read from whichever one this edit produced.
  type EditPoke = {
    channel?: {
      action?: {
        post?: {
          edit?: { essay: { author: unknown } };
          reply?: {
            action?: { edit?: { 'reply-essay': { author: unknown } } };
          };
        };
      };
    };
  };

  function editedEssayAuthor() {
    const authors = vi
      .mocked(poke)
      .mock.calls.map(([payload]) => {
        const post = (payload.json as EditPoke).channel?.action?.post;
        return (
          post?.edit?.essay.author ??
          post?.reply?.action?.edit?.['reply-essay'].author
        );
      })
      .filter((author) => author !== undefined);
    expect(authors).toHaveLength(1);
    return authors[0];
  }

  test('a bot-authored post keeps its author object through an edit', async () => {
    const post = await seedPost(true);

    await editPost({ post, content: [{ inline: ['edited'] }] });

    expect(editedEssayAuthor()).toEqual({
      ship: BOT_SHIP,
      nickname: null,
      avatar: null,
    });
  });

  test('a human-authored post keeps its bare ship author through an edit', async () => {
    const post = { ...(await seedPost(false)), blob: CLIENT_BLOB };
    await db.updatePost({ id: post.id, blob: post.blob });
    setPostClientMetadata({ ...CLIENT_METADATA, rendererRevision: 2 });

    await editPost({ post, content: [{ inline: ['edited'] }] });

    expect(editedEssayAuthor()).toBe(BOT_SHIP);
    expect((await fetchPost(post.id))?.blob).toBe(CLIENT_BLOB);
    expect(JSON.stringify(vi.mocked(poke).mock.calls[0][0].json)).toContain(
      JSON.stringify(CLIENT_BLOB)
    );
  });

  // The call-site assertion below proves every edit path shares one call; it
  // does not prove the condition on that call is parent-independent. Mutating
  // the spread to `postBeforeEdit.parentId == null` keeps every other test in
  // this file green while stripping the tag from every bot reply.
  test('a bot-authored reply keeps its author object through an edit', async () => {
    const channel = (await db.getChannel({ id: BOT_CHANNEL }))!;
    const parent = await seedPost(false);
    const reply = {
      ...db.buildPost({
        authorId: BOT_SHIP,
        author: null,
        channel,
        sequenceNum: 2,
        content: [{ inline: ['original reply'] }],
        deliveryStatus: 'sent',
        parentId: parent.id,
      }),
      type: 'reply' as const,
    };
    await db.insertChannelPosts({ posts: [{ ...reply, isBot: true }] });
    const stored = (await fetchPost(reply.id))!;
    expect(stored.isBot).toBe(true);
    expect(stored.parentId).toBe(parent.id);

    await editPost({ post: stored, content: [{ inline: ['edited'] }] });

    expect(editedEssayAuthor()).toEqual({
      ship: BOT_SHIP,
      nickname: null,
      avatar: null,
    });
  });

  // The two tests above drive the deprecated `editPost` wrapper. They
  // generalize to replies, drafts and retries only because every edit funnels
  // through `_editPost`'s single `api.editPost` call — so that is what gets
  // asserted, rather than rebuilding a valid draft and thread per path. A
  // second call site would be a path the authorship fix does not cover.
  test('every edit path shares one api.editPost call site', () => {
    const source = fs.readFileSync(
      path.resolve(__dirname, './postActions.ts'),
      'utf8'
    );
    const callSites = source.match(/\bapi\.editPost\(/g) ?? [];
    expect(callSites).toHaveLength(1);
  });
});

describe('forwarding a reference', () => {
  const SOURCE_CHANNEL = 'chat/~zod/source';
  const NOTEBOOK_CHANNEL = 'diary/~zod/bulletin';

  beforeEach(async () => {
    await db.insertChannels([
      db.buildChannel({ id: TEST_CHANNEL, type: 'chat' }),
      db.buildChannel({
        id: SOURCE_CHANNEL,
        type: 'chat',
        title: 'Source',
      }),
      db.buildChannel({ id: NOTEBOOK_CHANNEL, type: 'notebook' }),
    ]);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.mocked(poke).mockReset();
    updateSession(null);
  });

  test('forwardChannel rejects when the destination channel is missing', async () => {
    await expect(
      forwardChannel({
        sourceChannelId: SOURCE_CHANNEL,
        channelId: 'chat/~zod/missing',
      })
    ).rejects.toThrow();
  });

  test('forwardChannel rejects when the source channel is missing', async () => {
    await expect(
      forwardChannel({
        sourceChannelId: 'chat/~zod/missing',
        channelId: TEST_CHANNEL,
      })
    ).rejects.toThrow();
  });

  test('forwardGroup rejects when the group is missing', async () => {
    await expect(
      forwardGroup({ groupId: '~zod/missing', channelId: TEST_CHANNEL })
    ).rejects.toThrow();
  });

  test('forwardGroup rejects when the destination channel is missing', async () => {
    await db.insertGroups({
      groups: [
        {
          id: '~zod/group',
          title: 'Group',
          currentUserIsMember: true,
          currentUserIsHost: false,
          hostUserId: '~zod',
        } as db.Group,
      ],
    });
    await expect(
      forwardGroup({ groupId: '~zod/group', channelId: 'chat/~zod/missing' })
    ).rejects.toThrow();
  });

  test('forwardChannel posts a channel cite titled for a notebook', async () => {
    vi.useFakeTimers();
    updateSession({ startTime: Date.now(), channelStatus: 'active' });
    vi.mocked(poke).mockResolvedValue(0);

    const forward = forwardChannel({
      sourceChannelId: SOURCE_CHANNEL,
      channelId: NOTEBOOK_CHANNEL,
    });
    await vi.runOnlyPendingTimersAsync();
    await forward;

    const posts = await getClient()!.query.posts.findMany({
      where: (posts, { eq }) => eq(posts.channelId, NOTEBOOK_CHANNEL),
    });
    expect(posts).toHaveLength(1);
    expect(posts[0].title).toBe('Source channel');
    expect(JSON.parse(posts[0].content as string)).toEqual([
      {
        type: 'reference',
        referenceType: 'channelLink',
        channelId: SOURCE_CHANNEL,
      },
    ]);
  });
});

describe('editing a post with a cite this build cannot edit', () => {
  const EDIT_CHANNEL = 'chat/~zod/edits';
  const unknownCite = { block: { cite: { future: { where: '/x' } } } };

  beforeEach(async () => {
    await db.insertChannels([
      db.buildChannel({ id: EDIT_CHANNEL, type: 'chat' }),
    ]);
    vi.mocked(poke).mockResolvedValue(0);
    updateSession({ startTime: Date.now(), channelStatus: 'active' });
  });

  afterEach(() => {
    vi.mocked(poke).mockReset();
    updateSession(null);
  });

  async function seedPost(
    content = [unknownCite, { inline: ['original'] }] as urbitStory
  ) {
    const channel = (await db.getChannel({ id: EDIT_CHANNEL }))!;
    const post = db.buildPost({
      authorId: '~zod',
      author: null,
      channel,
      sequenceNum: 1,
      content,
      deliveryStatus: 'sent',
    });
    await db.insertChannelPosts({ posts: [post] });
    return (await fetchPost(post.id))!;
  }

  test('an edit that would drop the cite is refused and nothing is sent', async () => {
    const post = await seedPost();

    await expect(
      editPostUsingDraft({
        channelId: EDIT_CHANNEL,
        content: ['edited'],
        attachments: [],
        channelType: 'chat',
        replyToPostId: null,
        isEdit: true,
        editTargetPostId: post.id,
      })
    ).rejects.toThrow('Upgrade your app to edit this post');

    expect(vi.mocked(poke)).not.toHaveBeenCalled();
    expect((await fetchPost(post.id))!.content).toBe(post.content);
  });

  test('an edit that keeps the cite goes through', async () => {
    const post = await seedPost();

    await editPost({
      post,
      content: [unknownCite, { inline: ['edited'] }] as urbitStory,
    });

    expect(vi.mocked(poke)).toHaveBeenCalled();
  });

  test('an edit that keeps only one of two copies of the cite is refused', async () => {
    const post = await seedPost([
      unknownCite,
      unknownCite,
      { inline: ['original'] },
    ] as urbitStory);

    await expect(
      editPost({
        post,
        content: [unknownCite, { inline: ['edited'] }] as urbitStory,
      })
    ).rejects.toThrow('Upgrade your app to edit this post');

    expect(vi.mocked(poke)).not.toHaveBeenCalled();
    expect((await fetchPost(post.id))!.content).toBe(post.content);
  });

  test('an edit that keeps both copies of the cite goes through', async () => {
    const post = await seedPost([
      unknownCite,
      unknownCite,
      { inline: ['original'] },
    ] as urbitStory);

    await editPost({
      post,
      content: [unknownCite, unknownCite, { inline: ['edited'] }] as urbitStory,
    });

    expect(vi.mocked(poke)).toHaveBeenCalled();
  });
});
