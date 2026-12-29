import * as api from '@tloncorp/api';
import { toPostContent } from '@tloncorp/api';
import {
  UneditableCitesError,
  getDroppedCites,
} from '@tloncorp/api/client/references';
import * as urbit from '@tloncorp/api/urbit';

import { trackEvent } from '../../analytics';
import * as db from '../../db';
import type * as domain from '../../domain';
import {
  AnalyticsEvent,
  Attachment,
  PostDataDraft,
  botLivenessOf,
  isBotContact,
} from '../../domain';
import * as logic from '../../logic';
import * as Transcription from '../../transcription';
import { sessionActionQueue } from '../SessionActionQueue';
import { startOptimisticThinking } from '../presence';
import {
  clearUploadState,
  finalizeAttachments,
  finalizeAttachmentsLocal,
  uploadAsset,
} from '../storage';
import * as sync from '../sync';
import {
  clearChannelPostsQueries,
  deleteFromChannelPosts,
  rollbackDeletedChannelPost,
} from '../useChannelPosts';
import { appendPostClientMetadata } from './clientMetadata';
import { logger } from './logger';

export async function finalizePostDraft(
  draft: domain.PostDataDraftPost
): Promise<domain.PostDataFinalizedParent>;
export async function finalizePostDraft(
  draft: domain.PostDataDraftEdit
): Promise<domain.PostDataFinalizedEdit>;
export async function finalizePostDraft(
  draft: domain.PostDataDraft
): Promise<domain.PostDataFinalized> {
  // Before finalizing other attachments, set up transcription if needed. This
  // ensures we show dialogs ASAP after user taps send.
  let canTranscribe = false;
  const needsTranscription = draft.attachments.some(
    (att) =>
      att.type === 'voicememo' &&
      att.localUri != null &&
      att.transcription == null
  );
  if (needsTranscription) {
    const setupResult = await Transcription.setupTranscriptionIfNeeded();
    canTranscribe = setupResult.canTranscribe;
  }

  const attachments = await finalizeAttachments(draft.attachments);

  // Remove non-header images from notebook posts - these are "inlined":
  // https://github.com/tloncorp/tlon-apps/blob/71c9cabc54dfad10c83d46e10f209a3d632d36b2/packages/app/ui/components/BigInput.tsx#L151-L160
  if (draft.channelType === 'notebook') {
    for (let i = attachments.length - 1; i >= 0; i--) {
      const att = attachments[i];
      const isNonheaderImage =
        att.type === 'image' && att.file.uri !== draft.image;
      if (isNonheaderImage) {
        attachments.splice(i, 1);
      }
    }
  }

  if (canTranscribe) {
    for (const att of attachments) {
      if (
        att.type === 'voicememo' &&
        att.localUri != null &&
        att.transcription == null
      ) {
        try {
          const transcriptionText =
            await Transcription.transcribeAudioFileWithGlobalCache(
              att.localUri
            );
          att.transcription = transcriptionText ?? undefined;
        } catch (err) {
          console.warn(
            'Failed to transcribe audio file, proceeding without transcription',
            err
          );
        }
      }
    }
  }

  const { story, metadata, blob } = logic.toPostData({
    ...draft,
    attachments,
  });

  const finalizedBase = {
    channelId: draft.channelId,
    content: story,
    metadata,
    blob,
    replyToPostId: draft.replyToPostId,
  };

  if (draft.isEdit) {
    return {
      ...finalizedBase,
      isEdit: true,
      editTargetPostId: draft.editTargetPostId,
    } satisfies domain.PostDataFinalizedEdit;
  } else {
    return finalizedBase satisfies domain.PostDataFinalizedParent;
  }
}

export function finalizePostDraftUsingLocalAttachments(
  draft: domain.PostDataDraftPost
): domain.PostDataFinalizedParent;
export function finalizePostDraftUsingLocalAttachments(
  draft: domain.PostDataDraftEdit
): domain.PostDataFinalizedEdit;
export function finalizePostDraftUsingLocalAttachments(
  draft: domain.PostDataDraft
): domain.PostDataFinalized {
  const { story, metadata, blob } = logic.toPostData({
    ...draft,
    attachments: finalizeAttachmentsLocal(draft.attachments),
  });
  const finalizedBase = {
    channelId: draft.channelId,
    content: story,
    metadata,
    blob,
    replyToPostId: draft.replyToPostId,
  };
  if (draft.isEdit) {
    return {
      ...finalizedBase,
      isEdit: true,
      editTargetPostId: draft.editTargetPostId,
    } satisfies domain.PostDataFinalizedEdit;
  } else {
    return finalizedBase satisfies domain.PostDataFinalizedParent;
  }
}

function originalPostFields(post: db.Post) {
  return {
    authorId: post.authorId,
    sentAt: post.sentAt,
    blob: post.blob ?? undefined, // The blob isn't editable.
    parentId: post.parentId ?? undefined,
    // An edit resubmits the whole essay, so the post's authorship shape has
    // to be carried back in: without this a bot-authored post is rewritten
    // to a bare ship author and loses its "Bot" tag. Display values come
    // from contact sync, so only the shape is preserved.
    ...(post.isBot ? { botProfile: { nickname: null, avatar: null } } : {}),
  };
}

export function isGalleryPostTooLarge(
  draft: domain.PostDataDraft,
  post?: db.Post
) {
  if (draft.channelType !== 'gallery' || draft.replyToPostId != null) {
    return false;
  }

  // A shared file can accompany pasted images in the text. Its upload URL
  // isn't known yet, and the local URI won't be part of the request.
  const pendingImage = draft.attachments.some(
    (a) => a.type === 'image' && a.file.uri === draft.image
  );
  const { story, metadata, blob } = logic.toPostData({
    ...draft,
    attachments: draft.attachments.filter(
      (a) => a.type === 'reference' || a.type === 'link'
    ),
    image: pendingImage ? undefined : draft.image,
  });
  if (draft.isEdit && post) {
    return api.isChannelPostTooLarge({
      ...originalPostFields(post),
      channelId: draft.channelId,
      postId: draft.editTargetPostId,
      content: story,
      metadata,
    });
  }
  return api.isChannelPostTooLarge({
    channelId: draft.channelId,
    authorId: api.getCurrentUserId(),
    sentAt: post?.sentAt ?? Date.now(),
    content: story,
    metadata,
    blob: appendPostClientMetadata(blob),
  });
}

export function isFailedGalleryPostTooLarge(post: db.Post) {
  if (post.deliveryStatus === 'failed' && PostDataDraft.isValid(post.draft)) {
    return isGalleryPostTooLarge(post.draft, post);
  }
  if (
    post.editStatus === 'failed' &&
    typeof post.lastEditContent === 'string'
  ) {
    const metadata =
      post.lastEditTitle || post.lastEditImage
        ? { title: post.lastEditTitle, image: post.lastEditImage }
        : undefined;
    return api.isChannelPostTooLarge({
      ...originalPostFields(post),
      channelId: post.channelId,
      postId: post.id,
      content: JSON.parse(post.lastEditContent),
      metadata,
    });
  }
  return false;
}

export type PostSendOptions = {
  /** Called after the optimistic post has been added to the session queue. */
  onEnqueued?: () => void;
  /**
   * Reject after recording a definitive failed send. Interactive controls use
   * this to restore themselves; ordinary composers retain legacy resolve-on-
   * failure behavior and expose retry through the failed message row.
   */
  rejectOnDefinitiveFailure?: boolean;
};

export async function finalizeAndSendPost(
  draft: domain.PostDataDraft,
  options?: PostSendOptions
): Promise<void> {
  if (draft.isEdit) {
    await editPostUsingDraft(draft);
  } else {
    // Serialize the entire draft for retry logic
    const serializedDraft = PostDataDraft.serialize(draft);

    await _sendPost({
      channelId: draft.channelId,
      buildOptimisticPostData: () =>
        finalizePostDraftUsingLocalAttachments(draft),
      buildFinalizedPostData: () => finalizePostDraft(draft),
      draft: serializedDraft,
      onEnqueued: options?.onEnqueued,
      rejectOnDefinitiveFailure: options?.rejectOnDefinitiveFailure,
    });
  }
}

/** Prefer using finalizeAndSendPost where possible for optimistic updates. */
async function sendFinalizedPost(postData: domain.PostDataFinalizedParent) {
  return await _sendPost({
    channelId: postData.channelId,
    buildOptimisticPostData: () => postData,
    buildFinalizedPostData: async () => postData,
  });
}

async function _sendPost({
  buildFinalizedPostData,
  buildOptimisticPostData,
  channelId,
  draft,
  existingPost,
  onEnqueued,
  rejectOnDefinitiveFailure,
}: {
  buildFinalizedPostData: () => Promise<domain.PostDataFinalizedParent>;
  buildOptimisticPostData?: () => domain.PostDataFinalizedParent;
  channelId: string;
  /** Serialized draft stored for retry logic */
  draft?: domain.PostDataDraft;
  /** Existing post to retry (updates in place instead of creating new) */
  existingPost?: db.Post;
  /** Called after the optimistic post has been added to the session queue. */
  onEnqueued?: () => void;
  rejectOnDefinitiveFailure?: boolean;
}) {
  const authorId = api.getCurrentUserId();

  const destination = await db.getPostActionChannel(channelId);
  if (!destination) {
    logger.trackError('Failed to forward post, unable to find channel');
    if (rejectOnDefinitiveFailure) {
      throw new Error(`Unable to send post: channel ${channelId} is missing`);
    }
    return;
  }

  const { group, contact, ...channel } = destination;
  let cachePost: db.Post;

  if (existingPost) {
    // Retry mode: update existing post in place
    logger.crumb('retrying existing post', existingPost.id);
    cachePost = existingPost;

    // Update status to enqueued immediately
    await db.updatePost({ id: cachePost.id, deliveryStatus: 'enqueued' });

    // Invalidate channel posts cache AFTER the DB update so the UI picks up
    // the new status (otherwise stale cached data overrides the fresh data)
    clearChannelPostsQueries();
  } else {
    // New post mode: create and insert
    logger.crumb('sending post', `channel type: ${channel.type}`);
    if (channel.isPendingChannel) {
      logger.trackEvent(
        AnalyticsEvent.ActionStartedDM,
        logic.getModelAnalytics({ channel })
      );
      // if first message of a pending group dm, we need to first create
      // it on the backend
      if (channel.type === 'groupDm') {
        logger.crumb('is pending multi DM, need to create first');
        const pending = await db.getChannel({
          id: channel.id,
          includeMembers: true,
        });
        await api.createGroupDm({
          id: channel.id,
          members:
            pending?.members
              ?.map((m) => m.contactId)
              .filter((m) => m !== authorId) ?? [],
        });
      }

      // either way, we have to mark it as non-pending
      await db.updateChannel({ id: channel.id, isPendingChannel: false });
    }
    // optimistic update
    // TODO: make author available more efficiently
    logger.crumb('get author');
    const author = await db.getContact({ id: authorId });
    logger.crumb('build pending post');
    if (!buildOptimisticPostData) {
      throw new Error('buildOptimisticPostData is required for new posts');
    }
    const optimisticPostData = buildOptimisticPostData();
    cachePost = db.buildPost({
      authorId,
      author,
      channel,
      sequenceNum: 0, // placeholder, this will be overwritten by the server
      content: optimisticPostData.content,
      metadata: optimisticPostData.metadata,
      deliveryStatus: 'enqueued',
      blob: appendPostClientMetadata(optimisticPostData.blob),
      draft,
      parentId: optimisticPostData.replyToPostId ?? undefined,
    });

    logger.trackEvent(
      optimisticPostData.replyToPostId != null
        ? AnalyticsEvent.ActionSendReply
        : AnalyticsEvent.ActionSendPost,
      {
        ...logic.getModelAnalytics({ post: cachePost, channel, group }),
        isBotDm: logic.isBotDmChannel({ post: cachePost, channel }),
      }
    );

    logger.crumb('insert channel posts');
    await sync.handleAddPost(cachePost);
  }

  logger.crumb('done optimistic update');
  let backendDeliveryCompleted = false;
  const cancelThinking =
    channel.type === 'dm' &&
    sessionActionQueue.connected &&
    isBotContact({ id: channel.id, botInfo: contact?.botInfo }) &&
    botLivenessOf(contact) !== 'offline'
      ? startOptimisticThinking(channel.id)
      : undefined;
  try {
    logger.crumb('enqueuing sending post to backend');
    const debug = {
      postId: cachePost.id,
      channelId: channel.id,
      parentId: cachePost.parentId ?? null,
    };
    const trackSendDebug = (phase: string, extra?: Record<string, unknown>) =>
      logger.trackEvent('Post Send Debug', { ...debug, phase, ...extra });

    // Ensure uploads are started. Uploads are likely already started in UI,
    // but may as well make sure they're started here to avoid blocking in
    // SessionActionQueue.
    const finalizedPostDataPromise = buildFinalizedPostData();

    const sendPromise = sessionActionQueue.add(
      async () => {
        logger.crumb('finalizing post');
        trackSendDebug('queue_action_started');
        const finalized = await finalizedPostDataPromise;
        const finalizedPostData = {
          ...finalized,
          blob: appendPostClientMetadata(finalized.blob),
        };

        logger.crumb('updating post in db with finalized data');
        await db.updatePost({
          id: cachePost.id,
          ...db.buildPostUpdate({
            id: cachePost.id,
            content: finalizedPostData.content,
            metadata: finalizedPostData.metadata,
            blob: finalizedPostData.blob,
            deliveryStatus: 'pending',
            parentId: finalizedPostData.replyToPostId,
          }),
        });

        // Send to the appropriate API endpoint based on whether this is a reply
        if (finalizedPostData.replyToPostId != null) {
          // Reply - look up parent author from DB
          const parentPost = await db.getPost({
            postId: finalizedPostData.replyToPostId,
          });
          if (parentPost == null) {
            throw new Error(
              `Parent post ${finalizedPostData.replyToPostId} not found for thread send`
            );
          }
          logger.crumb('sending reply to API');
          trackSendDebug('api_send_started', { operation: 'sendReply' });
          return api.sendReply({
            channelId: channel.id,
            parentId: finalizedPostData.replyToPostId,
            parentAuthor: parentPost.authorId,
            authorId,
            content: finalizedPostData.content,
            blob: finalizedPostData.blob,
            sentAt: cachePost.sentAt,
          });
        } else {
          // Non-reply
          logger.crumb('sending post to API');
          trackSendDebug('api_send_started', { operation: 'sendPost' });
          return api.sendPost({
            channelId: channel.id,
            authorId,
            content: finalizedPostData.content,
            blob: finalizedPostData.blob,
            metadata: finalizedPostData.metadata,
            sentAt: cachePost.sentAt,
          });
        }
      },
      {
        ...debug,
        operation: cachePost.parentId == null ? 'sendPost' : 'sendReply',
        channelId: channel.id,
      }
    );
    onEnqueued?.();
    await sendPromise;
    backendDeliveryCompleted = true;
    logger.crumb('sent post to backend, syncing channel message delivery');
    sync.syncChannelMessageDelivery({ channelId: channel.id });

    // Clear pending draft on success - it's no longer needed
    if (draft) {
      // Revoke any blob URLs to prevent memory leaks (web only)
      PostDataDraft.revokeBlobUrls(draft);
      await db.updatePost({
        id: cachePost.id,
        draft: null,
      });
    }

    logger.crumb('done sending post');
    trackEvent(AnalyticsEvent.ContentSendCompleted, {
      type: channel.type,
      isReply: draft?.replyToPostId != null,
      attachmentTypes:
        draft?.attachments.map((attachment) => attachment.type) ?? [],
    });

    if (draft) {
      if (
        draft.attachments.some((attachment) => attachment.type === 'voicememo')
      ) {
        trackEvent(AnalyticsEvent.VoiceMemoSent);
      }
    }
  } catch (e) {
    if (backendDeliveryCompleted) {
      // Delivery is authoritative once the API call resolves. A later local
      // cleanup failure must not make a one-shot control retryable and send a
      // duplicate message.
      logger.error('Post sent but local cleanup failed', {
        message: e.message,
        type: e.constructor?.name,
        stack: e.stack,
        fullError: e,
      });
      return;
    }

    cancelThinking?.();
    logger.trackEvent(
      cachePost.parentId == null
        ? AnalyticsEvent.ErrorSendPost
        : AnalyticsEvent.ErrorSendReply,
      {
        error: e,
        errorType: e.constructor?.name,
        errorDetails: JSON.stringify(e, Object.getOwnPropertyNames(e)),
      }
    );
    if (cachePost.parentId == null) {
      logger.crumb('failed to send post');
    } else {
      logger.crumb('failed to send reply');
    }
    logger.error('Failed to send post', {
      message: e.message,
      type: e.constructor?.name,
      stack: e.stack,
      fullError: e,
    });

    // Check if error is connection-related like "Aborted" or "Channel was reaped"
    // In these cases, the server might have received the message even though
    // the client didn't get the confirmation
    const errorMsg = e.message?.toLowerCase() || '';
    const isConnectionRelated =
      e.name === 'PokeAckTimeoutError' ||
      errorMsg === 'aborted' ||
      errorMsg.includes('channel was reaped') ||
      errorMsg.includes('fetch timed out');

    if (isConnectionRelated) {
      logger.crumb('connection issue detected, marking for verification');
      await db.updatePost({
        id: cachePost.id,
        deliveryStatus: 'needs_verification',
      });
    } else {
      await db.updatePost({ id: cachePost.id, deliveryStatus: 'failed' });
      if (rejectOnDefinitiveFailure) {
        throw e;
      }
    }
  }
}

export async function retrySendPost({
  channel,
  post,
  isWeb = false,
}: {
  channel: db.Channel;
  post: db.Post;
  isWeb?: boolean;
}) {
  logger.log('retrySendPost', { post });
  logger.trackEvent(
    AnalyticsEvent.ActionSendPostRetry,
    logic.getModelAnalytics({ post, channel })
  );
  if (post.deliveryStatus !== 'failed' && post.deliveryStatus !== 'enqueued') {
    console.error('Tried to retry send on non-failed post', post);
    return;
  }

  // Require draft for retry - posts without it cannot be retried.
  if (!post.draft) {
    logger.trackError('retrySendPost: missing draft, cannot retry', {
      postId: post.id,
      channelId: post.channelId,
      hasParentId: !!post.parentId,
    });
    throw new Error('Cannot retry post without draft');
  }

  // Validate the draft structure before using it
  if (!PostDataDraft.isValid(post.draft)) {
    logger.trackError('retrySendPost: invalid draft structure', {
      postId: post.id,
      channelId: post.channelId,
      draft: post.draft,
    });
    throw new Error('Cannot retry post with invalid draft');
  }

  logger.log('retrySendPost: found pending draft, using draft-based retry');
  const draft = post.draft;

  // Clear stale upload states from the global store and re-trigger uploads.
  // Without this, waitForUploads will see the old error state and reject immediately.
  for (const att of draft.attachments) {
    const uploadIntent = Attachment.toUploadIntent(att);
    if (uploadIntent.needsUpload) {
      const key = Attachment.UploadIntent.extractKey(uploadIntent);
      clearUploadState(key);
      // Re-trigger the upload (don't await - let it run in parallel)
      uploadAsset(uploadIntent, isWeb);
    }
  }

  // Retry only applies to posts (not edits), edit retries are handled
  // separately in ChannelScreen.handleRetrySend via store.editPost
  if (draft.isEdit === true) {
    throw new Error('Cannot retry an edit post via retrySendPost');
  }

  // Retry the send using the same code path as the initial send
  await _sendPost({
    channelId: draft.channelId,
    buildFinalizedPostData: () => finalizePostDraft(draft),
    draft,
    existingPost: post,
  });
}

export async function forwardPost({
  postId,
  channelId,
}: {
  postId: string;
  channelId: string;
}) {
  logger.log('forwardPost', { postId, channelId });
  logger.trackEvent(AnalyticsEvent.ActionForwardPost);

  const post = await db.getPost({ postId });
  if (!post) {
    logger.trackError('Failed to forward post, unable to find original');
    return;
  }

  const channel = await db.getChannel({ id: channelId });
  if (!channel) {
    logger.trackError('Failed to forward post, unable to find channel');
    return;
  }

  const urbitReference = urbit.pathToCite(logic.getPostReferencePath(post));
  if (!urbitReference) {
    logger.trackError('Failed to forward post, unable to get reference path');
    return;
  }

  return sendFinalizedPost({
    channelId,
    content: [{ block: { cite: urbitReference } }],
    replyToPostId: null,
    metadata:
      channel.type === 'notebook'
        ? {
            title:
              post.title && post.title !== '' ? post.title : 'Forwarded post',
          }
        : undefined,
  });
}

// Missing targets throw rather than return, so the forward sheet reports a
// failure instead of a "Forwarded" toast for a post that was never sent.
async function forwardReference({
  path,
  channelId,
  notebookTitle,
}: {
  path: string;
  channelId: string;
  notebookTitle: string;
}) {
  const channel = await db.getChannel({ id: channelId });
  if (!channel) {
    throw new Error('Unable to find destination channel');
  }

  const urbitReference = urbit.pathToCite(path);
  if (!urbitReference) {
    throw new Error(`Unable to get a reference for ${path}`);
  }

  return sendFinalizedPost({
    channelId: channel.id,
    content: [{ block: { cite: urbitReference } }],
    replyToPostId: null,
    metadata:
      channel.type === 'notebook' ? { title: notebookTitle } : undefined,
  });
}

export async function forwardGroup({
  groupId,
  channelId,
}: {
  groupId: string;
  channelId: string;
}) {
  try {
    logger.log('forwardGroup', { groupId, channelId });
    logger.trackEvent(AnalyticsEvent.ActionForwardGroup);

    const [group] = await db.getGroupPreviews([groupId]);
    if (!group) {
      throw new Error('Unable to find group to forward');
    }

    return await forwardReference({
      path: logic.getGroupReferencePath(groupId),
      channelId,
      notebookTitle: group.title
        ? `${group.title} workspace`
        : 'Forwarded workspace',
    });
  } catch (error) {
    logger.trackError('Failed to forward group', error);
    throw error;
  }
}

export async function forwardChannel({
  sourceChannelId,
  channelId,
}: {
  sourceChannelId: string;
  channelId: string;
}) {
  try {
    logger.log('forwardChannel', { sourceChannelId, channelId });
    logger.trackEvent(AnalyticsEvent.ActionForwardChannel);

    const sourceChannel = await db.getChannel({ id: sourceChannelId });
    if (!sourceChannel) {
      throw new Error('Unable to find channel to forward');
    }

    return await forwardReference({
      path: logic.getChannelReferencePath(sourceChannelId),
      channelId,
      notebookTitle: sourceChannel.title
        ? `${sourceChannel.title} channel`
        : 'Forwarded channel',
    });
  } catch (error) {
    logger.trackError('Failed to forward channel', error);
    throw error;
  }
}

/** @deprecated use `editPostUsingDraft` instead to be less blocking */
export async function editPost({
  post,
  content,
  metadata,
}: {
  post: db.Post;
  content: urbit.Story;
  parentId?: string;
  metadata?: db.PostMetadata;
}) {
  const postData: domain.PostDataFinalizedEdit = {
    replyToPostId: null,
    channelId: post.channelId,
    isEdit: true,
    editTargetPostId: post.id,
    content,
    metadata,
  };
  await _editPost({
    postBeforeEdit: post,
    buildOptimisticPostData: () => postData,
    buildFinalizedPostData: async () => postData,
  });
}

export async function editPostUsingDraft(draft: domain.PostDataDraftEdit) {
  const postBeforeEdit = await db.getPost({
    postId: draft.editTargetPostId,
  });
  if (postBeforeEdit == null) {
    throw new Error('Editing post not found');
  }

  await _editPost({
    postBeforeEdit,
    buildOptimisticPostData: () =>
      finalizePostDraftUsingLocalAttachments(draft),
    buildFinalizedPostData: () => finalizePostDraft(draft),
  });
}

async function _editPost({
  postBeforeEdit,
  buildFinalizedPostData,
  buildOptimisticPostData,
}: {
  postBeforeEdit: db.Post;
  buildFinalizedPostData: () => Promise<domain.PostDataFinalizedEdit>;
  buildOptimisticPostData: () => domain.PostDataFinalizedEdit;
}) {
  logger.trackEvent(
    AnalyticsEvent.ActionStartedDM,
    logic.getModelAnalytics({ post: postBeforeEdit })
  );

  const optimisticPostData = buildOptimisticPostData();

  // Refuse an edit that would drop a cite this build can't carry through the
  // editors, rather than send the post without it.
  const editedCites = optimisticPostData.content.flatMap((verse) =>
    'block' in verse && 'cite' in verse.block ? [verse.block.cite] : []
  );
  const droppedCites = getDroppedCites(
    logic.extractContentTypesFromPost(postBeforeEdit).story,
    editedCites
  );
  if (droppedCites.length > 0) {
    throw new UneditableCitesError(droppedCites);
  }

  // optimistic update
  const [contentForDb, flags] = toPostContent(optimisticPostData.content);
  logger.log('editPost optimistic update', { optimisticPostData });
  await db.updatePost({
    id: optimisticPostData.editTargetPostId,
    content: JSON.stringify(contentForDb),
    editStatus: 'enqueued',
    lastEditContent: JSON.stringify(contentForDb),
    lastEditTitle: optimisticPostData.metadata?.title,
    lastEditImage: optimisticPostData.metadata?.image,
    ...flags,
  });
  logger.log('editPost optimistic update done');

  try {
    await sessionActionQueue.add(
      async () => {
        const finalized = await buildFinalizedPostData();

        await db.updatePost({
          id: finalized.editTargetPostId,
          editStatus: 'pending',
        });
        return api.editPost({
          ...originalPostFields(postBeforeEdit),
          channelId: finalized.channelId,
          postId: finalized.editTargetPostId,
          content: finalized.content,
          metadata: finalized.metadata,
        });
      },
      { operation: 'editPost', channelId: postBeforeEdit.channelId }
    );
    logger.log('editPost api call done');
    await db.updatePost({
      id: postBeforeEdit.id,
      editStatus: 'sent',
      lastEditContent: null,
      lastEditTitle: null,
      lastEditImage: null,
    });
    logger.log('editPost update done');
    trackEvent(AnalyticsEvent.PostEditCompleted);
  } catch (e) {
    console.error('Failed to edit post', e);
    logger.log('editPost failed', e);

    // rollback optimistic update
    await db.updatePost({
      id: postBeforeEdit.id,
      content: postBeforeEdit.content,
      editStatus: 'failed',
    });
    logger.log('editPost rollback done');
  }
}

export async function hidePost({ post }: { post: db.Post }) {
  logger.trackEvent(
    AnalyticsEvent.ActionHidePost,
    logic.getModelAnalytics({ post })
  );
  // optimistic update
  await db.updatePost({ id: post.id, hidden: true });

  try {
    await sessionActionQueue.add(() => api.hidePost(post), {
      operation: 'hidePost',
      channelId: post.channelId,
    });
  } catch (e) {
    logger.trackError('Failed to hide post', e);

    // rollback optimistic update
    await db.updatePost({ id: post.id, hidden: false });
  }
}

export async function showPost({ post }: { post: db.Post }) {
  // optimistic update
  await db.updatePost({ id: post.id, hidden: false });

  try {
    await sessionActionQueue.add(() => api.showPost(post), {
      operation: 'showPost',
      channelId: post.channelId,
    });
  } catch (e) {
    console.error('Failed to show post', e);

    // rollback optimistic update
    await db.updatePost({ id: post.id, hidden: true });
  }
}

// A never-sent optimistic row (`sequenceNum === 0` with `deliveryStatus: 'failed'`)
// has no server counterpart, so clearing it is strictly a local operation.
// `needs_verification` is NOT in this shape — those rows may have reached the
// server and must go through the normal delete / verify paths.
function isUnsentOptimisticRow(post: db.Post): boolean {
  return post.sequenceNum === 0 && post.deliveryStatus === 'failed';
}

async function clearUnsentPost(post: db.Post) {
  deleteFromChannelPosts(post);
  await db.deletePost(post.id);
  if (post.parentId) {
    // Optimistic reply creation bumps the parent's replyCount / replyTime /
    // replyContactIds via `addReplyToPost`. Undo that bump, but do not
    // clobber server-sourced reply summary state if the local thread cache
    // is only partial. Replies are not channel-head posts, so leave
    // `channels.lastPostId` / `lastPostAt` alone.
    await db.undoOptimisticReplyBump({ parentId: post.parentId });
    return;
  }
  // Top-level post: repoint the channel head to the newest remaining
  // previewable post (or null it consistently if none remain) so the
  // chat list and channel preview stay in sync without waiting for a
  // later sync repair.
  await db.recomputeChannelLastPost({ channelId: post.channelId });
}

export async function deletePost({ post }: { post: db.Post }) {
  logger.crumb('deleting post');
  logger.trackEvent(
    AnalyticsEvent.ActionDeletePost,
    logic.getModelAnalytics({ post })
  );

  // The caller-provided `post` snapshot can be stale: `retrySendPost()`
  // synchronously flips the same row to `deliveryStatus: 'enqueued'`, and
  // sync can reconcile the row into a delivered server-backed shape.
  // Re-read the row from SQLite before classifying so we never hard-delete
  // a row that has since moved past the "never sent" state.
  const existingPost = await db.getPost({ postId: post.id });

  // If the row is already gone — e.g. this is a duplicate Delete fired
  // against a stale UI snapshot — there is nothing to do. In particular,
  // do NOT run `clearUnsentPost()` against the stale snapshot: it would
  // attempt another `undoOptimisticReplyBump()` pass and corrupt parent
  // reply metadata we already cleaned up.
  if (!existingPost) {
    logger.crumb('deletePost: row already gone, no-op');
    return;
  }

  // The normal chat / thread action-menu Delete lands here for every row,
  // including a failed optimistic row that never reached the server. For
  // that exact shape, skip the server round trip and hard-delete locally —
  // otherwise we'd leave a ghost with `isDeleted: true` + `sequenceNum: 0`
  // pinned at the bottom of chat-style scrollers, and for replies we'd also
  // leave the parent's reply summary stale.
  if (isUnsentOptimisticRow(existingPost)) {
    await clearUnsentPost(existingPost);
    return;
  }

  const existingParent = existingPost.parentId
    ? await db.getPost({ postId: existingPost.parentId })
    : null;

  // A deleted post can't stay pinned/arranged. The channel host drops it
  // from the order when it processes the delete (emitting an %order
  // update); mirror that locally so the pinned banner disappears right
  // away. No set-order poke here — authors can delete their own posts
  // without holding the admin role that reordering requires.
  const channel = await db.getChannel({ id: post.channelId });
  const orderWithPost = channel?.order?.includes(post.id)
    ? channel.order
    : null;

  // optimistic update
  deleteFromChannelPosts(post);
  await db.markPostAsDeleted(post.id);
  await db.updatePost({ id: post.id, deleteStatus: 'enqueued' });
  if (!post.parentId) {
    await db.recomputeChannelLastPost({ channelId: post.channelId });
  }
  if (orderWithPost) {
    await db.updateChannel({
      id: post.channelId,
      order: orderWithPost.filter((id) => id !== post.id),
    });
  }

  try {
    await db.updatePost({ id: post.id, deleteStatus: 'pending' });
    await sessionActionQueue.add(
      () =>
        post.parentId
          ? api.deleteReply({
              channelId: post.channelId,
              postId: post.id,
              authorId: post.authorId,
              parentId: post.parentId!,
              parentAuthorId:
                post.parent?.authorId || existingParent?.authorId || '',
            })
          : api.deletePost(post.channelId, post.id, post.authorId),
      { operation: 'deletePost', channelId: post.channelId }
    );
    await db.updatePost({ id: post.id, deleteStatus: 'sent' });
  } catch (e) {
    // A rejected poke may only mean its acknowledgement was lost. Before
    // restoring a pinned post from a stale snapshot, ask the ship whether
    // the delete landed. Group-channel post scries omit tombstones, so a 404
    // is also confirmation that the post is gone.
    if (orderWithPost) {
      try {
        const serverPost = await api.getPostWithReplies({
          channelId: post.channelId,
          postId: post.id,
          authorId: post.authorId,
        });
        if (serverPost.isDeleted) {
          await db.updatePost({ id: post.id, deleteStatus: 'sent' });
          return;
        }
      } catch (verifyError) {
        if (
          verifyError instanceof api.BadResponseError &&
          verifyError.status === 404
        ) {
          await db.updatePost({ id: post.id, deleteStatus: 'sent' });
          return;
        }
      }
    }

    console.error('Failed to delete post', e);

    // rollback optimistic update
    rollbackDeletedChannelPost(post);
    await db.updatePost({
      ...existingPost,
      id: post.id,
      deleteStatus: 'failed',
    });
    if (!post.parentId) {
      await db.recomputeChannelLastPost({ channelId: post.channelId });
    }
    if (orderWithPost) {
      await db.updateChannel({ id: post.channelId, order: orderWithPost });
    }
  }
}

export async function deleteFailedPost({ post }: { post: db.Post }) {
  // Retry-sheet Delete. Failed send (`sequenceNum === 0, deliveryStatus: 'failed'`)
  // goes through the same local cleanup as the action-menu path.
  // `needs_verification`, failed edit, and failed delete all operate on
  // server-backed rows and keep the existing `markPostAsDeleted` behavior.
  //
  // Re-read before classifying — the retry-sheet caller may hold a stale
  // snapshot (e.g. after `retrySendPost()` flipped the row back to
  // `enqueued`). Only authoritative DB state should drive the hard-delete
  // decision. If the row is already gone, do nothing — a duplicate delete
  // fired from stale UI state must not re-run `undoOptimisticReplyBump`.
  const existingPost = await db.getPost({ postId: post.id });
  if (!existingPost) {
    logger.crumb('deleteFailedPost: row already gone, no-op');
    return;
  }
  if (isUnsentOptimisticRow(existingPost)) {
    await clearUnsentPost(existingPost);
    return;
  }

  await db.markPostAsDeleted(post.id);
  if (!post.parentId) {
    await db.recomputeChannelLastPost({ channelId: post.channelId });
  }
}

export async function reportPost({
  userId,
  post,
}: {
  userId: string;
  post: db.Post;
}) {
  if (!post.groupId) {
    logger.trackError('Cannot report post without groupId', {
      postId: post.id,
      channelId: post.channelId,
      authorId: post.authorId,
      sentAt: post.sentAt,
    });
    return;
  }

  // optimistic update
  await db.updatePost({ id: post.id, hidden: true });
  const groupId = post.groupId;
  try {
    await sessionActionQueue.add(
      () => api.reportPost(userId, groupId, post.channelId, post),
      { operation: 'reportPost', channelId: post.channelId }
    );
    await hidePost({ post });
    trackEvent(AnalyticsEvent.PostReported);
  } catch (e) {
    logger.trackError('Failed to report post', e);

    // rollback optimistic update
    await db.updatePost({ id: post.id, hidden: false });
  }
}

export async function addPostReaction(
  post: db.Post,
  emoji: string,
  currentUserId: string
) {
  // Reject shortcodes - they should be converted to native emojis before reaching this function
  if (/^:[a-zA-Z0-9_+-]+:?$/.test(emoji)) {
    logger.trackError(
      'Shortcode provided to addPostReaction - this should not happen',
      {
        postId: post.id,
        channelId: post.channelId,
        emoji,
        context: 'store_layer_shortcode_rejected',
        stack: new Error().stack,
      }
    );
    return; // Don't add shortcode reactions
  }

  // Basic validation - ensure it's not empty or too long
  if (!emoji || emoji.length === 0 || emoji.length > 20) {
    logger.trackError('Invalid emoji provided to addPostReaction', {
      postId: post.id,
      channelId: post.channelId,
      emoji,
      context: 'store_layer_invalid_emoji',
    });
    return;
  }

  // Local personalization only — keep it off the critical path so a full or
  // unavailable key/value store can't stop the user from reacting.
  db.recordEmojiUsage(emoji, Date.now()).catch((e) => {
    logger.trackError('Failed to record emoji usage', {
      emoji,
      error: e.toString(),
    });
  });

  const channel = await db.getPostActionChannel(post.channelId);

  logger.trackEvent(
    AnalyticsEvent.ActionReact,
    logic.getModelAnalytics({ post, channel, group: channel?.group })
  );

  // optimistic update
  await db.deletePostReaction({ postId: post.id, contactId: currentUserId });
  await db.insertPostReactions({
    reactions: [{ postId: post.id, value: emoji, contactId: currentUserId }],
  });

  const parentPost = post.parentId
    ? await db.getPost({ postId: post.parentId })
    : undefined;

  try {
    await sessionActionQueue.add(
      () =>
        api.addReaction({
          channelId: post.channelId,
          postId: post.id,
          emoji,
          our: currentUserId,
          postAuthor: post.authorId,
          parentId: post.parentId || undefined,
          parentAuthorId: parentPost?.authorId || undefined,
        }),
      { operation: 'addReaction', channelId: post.channelId }
    );
  } catch (e) {
    console.error('Failed to add post reaction', e);
    logger.trackEvent(AnalyticsEvent.ErrorReact, {
      error: e,
    });
    // rollback optimistic update
    await db.deletePostReaction({ postId: post.id, contactId: currentUserId });
  }
}

export async function removePostReaction(post: db.Post, currentUserId: string) {
  logger.trackEvent(
    AnalyticsEvent.ActionUnreact,
    logic.getModelAnalytics({ post })
  );
  const existingReaction = await db.getPostReaction({
    postId: post.id,
    contactId: currentUserId,
  });

  // optimistic update
  await db.deletePostReaction({ postId: post.id, contactId: currentUserId });

  const parentPost = post.parentId
    ? await db.getPost({ postId: post.parentId })
    : undefined;

  try {
    await sessionActionQueue.add(
      () =>
        api.removeReaction({
          channelId: post.channelId,
          postId: post.id,
          our: currentUserId,
          postAuthor: post.authorId,
          parentId: post.parentId || undefined,
          parentAuthorId: parentPost?.authorId || undefined,
        }),
      { operation: 'removeReaction', channelId: post.channelId }
    );
  } catch (e) {
    logger.trackEvent(AnalyticsEvent.ErrorUnreact, {
      error: e,
    });
    console.error('Failed to remove post reaction', e);

    // rollback optimistic update
    if (existingReaction) {
      await db.insertPostReactions({
        reactions: [
          {
            postId: post.id,
            contactId: currentUserId,
            value: existingReaction.value,
          },
        ],
      });
    }
  }
}
