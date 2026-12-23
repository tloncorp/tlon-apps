import {
  appendToPostBlob,
  getChannelPosts,
  type PostBlobDataEntryA2UISelection,
  type PostBlobDataEntryAgentProvision,
} from '@tloncorp/api';
import { getBotUserIdForUser, isDmChannelId } from '@tloncorp/api/client';
import * as db from '@tloncorp/shared/db';
import { A2UI, type PostContent, getRandomId } from '@tloncorp/shared/logic';
import {
  ensureAgentGroupNotebook,
  renameAgentGroupFromOnboarding,
  resolveGroupChannelBotShipId,
  useGroup,
} from '@tloncorp/shared/store';
import * as store from '@tloncorp/shared/store';
import { useToast } from '@tloncorp/ui';
import { useCallback, useMemo } from 'react';

import { canUseBrowserHandoff } from '../../../features/browser/browserHandoffTrust';
import { useA2UINavigation } from '../../../hooks/useA2UINavigation';
import { useCurrentUserId } from '../../../hooks/useCurrentUser';
import { AGENT_SHIP_OVERRIDE } from '../../../lib/envVars';
import { submitCreditIncreaseRequest } from '../../../utils/creditIncreaseRequest';
import type { A2UIActionCompletion } from '../../contexts/componentsKits';
import { isA2UISendMessageActionConsumed } from '../PostContent/a2uiActionConsumption';
import { isPendingProvisionSuperseded } from './a2uiActionCompletion';
import { isA2UIBlockRenderable } from '../PostContent/a2uiRenderability';
import { useDraftInputContext } from '../draftInputs/shared';
import { resolveAgentActionGroupId } from './agentActionGroup';
import { followsByChannelOrder } from './postOrdering';
import {
  findConsumedProvisionSelection,
  isCurrentOwnerInterview,
  loadReferencedInterviewPosts,
  resolveAgentProvisionId,
  resolveAgentProvisionTimezone,
} from './agentProvision';

function receiptFollowsPost(
  receipt:
    | { postId: string; receivedAt: number; sequenceNum: number | null }
    | undefined,
  post: db.Post
) {
  if (!receipt || receipt.postId === post.id) return false;
  return followsByChannelOrder(receipt, post);
}

function provisionMatchesPlan(
  provision: PostBlobDataEntryAgentProvision | undefined,
  plan: A2UI.ProvisionAgentEvent['context'] & { timezone: string },
  notebookNest: string,
  notebookTitle: string
) {
  return Boolean(
    provision &&
    provision.groupId === plan.groupId &&
    provision.purposeId === plan.purposeId &&
    provision.purpose === plan.purpose &&
    provision.approach === plan.approach &&
    provision.timezone === plan.timezone &&
    provision.scheduleHour === plan.scheduleHour &&
    provision.scheduleMinute === plan.scheduleMinute &&
    provision.taskPrompt === plan.taskPrompt &&
    provision.scheduleExpression === plan.scheduleExpression &&
    provision.scheduleDescription === plan.scheduleDescription &&
    provision.notebookNest === notebookNest &&
    provision.notebookTitle === notebookTitle &&
    provision.interviewStartMessageId === plan.interviewStartMessageId &&
    provision.interviewMessageId === plan.interviewMessageId &&
    provision.topics.length === plan.topics.length &&
    provision.topics.every((topic, index) => topic === plan.topics[index])
  );
}

export function useMessageAgent({
  channelId,
  groupId,
}: Pick<db.Post, 'channelId' | 'groupId'>) {
  const draftInputContext = useDraftInputContext();
  const currentUserId = useCurrentUserId();
  const { data: group } = useGroup({ id: groupId ?? '' });
  const groupAgents = db.agentGroupAgents.useValue();
  // A newly delivered post can arrive one render before its denormalized
  // `groupId`. The surrounding channel is authoritative for that relationship.
  const resolvedPostGroupId =
    groupId ??
    (draftInputContext?.channel.id === channelId
      ? draftInputContext.channel.groupId
      : undefined);
  const currentGroup = group ?? draftInputContext?.group;
  const structuralAgent = useMemo(
    () =>
      resolveGroupChannelBotShipId({
        channel:
          draftInputContext?.channel.id === channelId
            ? draftInputContext.channel
            : undefined,
        groupMembers: currentGroup?.members,
        currentUserId,
      }),
    [
      currentGroup?.members,
      currentUserId,
      draftInputContext?.channel,
      channelId,
    ]
  );
  const knownAgent =
    structuralAgent ??
    (resolvedPostGroupId ? groupAgents[resolvedPostGroupId] : undefined);
  const currentUserHostsPostGroup = Boolean(
    resolvedPostGroupId &&
    currentGroup?.currentUserIsHost &&
    currentGroup.id === resolvedPostGroupId &&
    currentGroup.hostUserId === currentUserId
  );
  return {
    draftInputContext,
    currentUserId,
    group,
    resolvedPostGroupId,
    currentUserHostsPostGroup,
    knownAgent,
    structuralAgent,
    groupAgents,
  };
}

/**
 * What a chat message's bot cards need from their post: whether they may act
 * here, what each action does, and what the viewer already answered. Shared
 * by StaticChatMessage and the native message list, which draws the same
 * cards.
 */
export function useA2UIPostContext({
  post,
  postContent,
  a2uiActionCompletion,
}: {
  post: db.Post;
  postContent: PostContent;
  a2uiActionCompletion?: A2UIActionCompletion;
}) {
  const {
    draftInputContext,
    currentUserId,
    group,
    resolvedPostGroupId,
    currentUserHostsPostGroup,
    knownAgent,
  } = useMessageAgent(post);
  const { botId: ownBotId } = store.useOwnBot(currentUserId);
  const navigateToA2UITarget = useA2UINavigation();
  const showToast = useToast();
  const creditRequests = db.creditIncreaseRequested.useStorageItem();
  // Onboarding runs in the bot DM, which belongs to no group. With no
  // surrounding group to bind an agent action to, authorship is the binding:
  // only this user's own bot can drive their onboarding.
  const postIsFromAgentOverride = Boolean(
    AGENT_SHIP_OVERRIDE && post.authorId === AGENT_SHIP_OVERRIDE
  );
  const postIsFromOwnBot =
    (ownBotId !== null && post.authorId === ownBotId) ||
    postIsFromAgentOverride;
  const postIsFromHostedGroupAgent = Boolean(
    resolvedPostGroupId &&
    currentUserHostsPostGroup &&
    knownAgent === post.authorId
  );
  const canUseAgentProviderControls =
    postIsFromOwnBot || postIsFromHostedGroupAgent;
  // MCP connections are Hosting's integration for the user, whichever bot asks,
  // so a bot run elsewhere can't show or manage them.
  const canUseHostedBotControls =
    post.authorId === getBotUserIdForUser(currentUserId) ||
    postIsFromAgentOverride ||
    postIsFromHostedGroupAgent;
  const allowBrowserHandoff = canUseBrowserHandoff({
    authorId: post.authorId,
    channelId: post.channelId,
    currentUserId,
    canUseAgentProviderControls,
    agentShipOverride: AGENT_SHIP_OVERRIDE,
  });
  const resolveActionGroup = useCallback(
    (expectedGroupId: string) => {
      if (!draftInputContext || draftInputContext.canStartDraft === false) {
        throw new Error('This channel is not ready to send messages');
      }
      const groupId = resolveAgentActionGroupId({
        postGroupId: post.groupId,
        currentGroupId: (group ?? draftInputContext.group)?.id,
        requestedGroupId: expectedGroupId,
        postIsFromOwnBot,
      });
      if (!groupId) {
        throw new Error('The onboarding workspace is not available');
      }
      return { groupId, draftInput: draftInputContext };
    },
    [draftInputContext, group, post.groupId, postIsFromOwnBot]
  );

  const sendAgentProvision = useCallback(
    async (
      plan: A2UI.ProvisionAgentEvent['context'] & { timezone: string },
      selection?: PostBlobDataEntryA2UISelection,
      payloadIdentity = ''
    ) => {
      const { groupId, draftInput } = resolveActionGroup(plan.groupId);
      // In a DM no surrounding group vouched for this one, so confirm the
      // caller hosts it — the same bar configureAgentProviders applies.
      const targetGroup = await db.getGroup({ id: groupId });
      if (!targetGroup?.currentUserIsHost) {
        throw new Error('The onboarding workspace is not available');
      }
      // The local channel table can lag behind a freshly furnished group.
      // Re-read and adopt the ship's notebook before creating one, while the
      // shared helper also protects against ambiguous or concurrent creation.
      const notebook = await ensureAgentGroupNotebook(groupId);
      const notebookTitle = notebook.title ?? 'Updates';
      const interviewStartMessageId = plan.interviewStartMessageId;
      const resolvedTimezone = plan.timezone;

      if (selection?.componentId === 'auto-provision') {
        const localChannelPosts = await db.getChanPosts({
          channelId: post.channelId,
        });
        const channelPosts = await loadReferencedInterviewPosts({
          interviewStartMessageId: plan.interviewStartMessageId,
          interviewMessageId: plan.interviewMessageId,
          channelPosts: localChannelPosts,
          loadAround: async (postId) =>
            (
              await getChannelPosts({
                channelId: post.channelId,
                cursor: postId,
                mode: 'around',
                count: 3,
                skipGapFill: true,
              })
            ).posts,
        });
        if (
          !isCurrentOwnerInterview({
            interviewStartMessageId: plan.interviewStartMessageId,
            interviewMessageId: plan.interviewMessageId,
            planPost: post,
            channelPosts,
            ownerId: currentUserId,
          })
        ) {
          throw new Error('This plan was replaced by a newer answer');
        }
      }

      const locks = await db.agentGroupOnboardingLocks.getValue();
      const existingLock = locks[groupId];
      // Reuse an id only for an exact retry of the same unacknowledged plan.
      // A different plan is a distinct coordinator request.
      const provisionId =
        existingLock?.provisionAcknowledgedAt == null &&
        provisionMatchesPlan(
          existingLock?.provision,
          { ...plan, groupId, timezone: resolvedTimezone },
          notebook.id,
          notebookTitle
        )
          ? existingLock?.provision?.provisionId
          : undefined;
      const fallbackProvisionId = `${getRandomId()}-${Date.now().toString(36)}`;
      const request = {
        type: 'tlon-agent-provision',
        version: 1,
        provisionId:
          provisionId ??
          resolveAgentProvisionId(
            selection?.sourcePostId ?? post.id,
            selection?.componentId,
            fallbackProvisionId,
            payloadIdentity
          ),
        groupId,
        ...(interviewStartMessageId ? { interviewStartMessageId } : {}),
        ...(plan.interviewMessageId
          ? { interviewMessageId: plan.interviewMessageId }
          : {}),
        purposeId: plan.purposeId,
        purpose: plan.purpose,
        ...(plan.approach ? { approach: plan.approach } : {}),
        topics: plan.topics,
        timezone: resolvedTimezone,
        scheduleHour: plan.scheduleHour,
        scheduleMinute: plan.scheduleMinute,
        ...(plan.taskPrompt ? { taskPrompt: plan.taskPrompt } : {}),
        ...(plan.scheduleExpression
          ? { scheduleExpression: plan.scheduleExpression }
          : {}),
        ...(plan.scheduleDescription
          ? { scheduleDescription: plan.scheduleDescription }
          : {}),
        notebookNest: notebook.id,
        notebookTitle,
      } satisfies PostBlobDataEntryAgentProvision;
      const blob = selection
        ? appendToPostBlob(appendToPostBlob(undefined, request), selection)
        : appendToPostBlob(undefined, request);

      await db.agentGroupOnboardingLocks.setValue((current) => ({
        ...current,
        [groupId]: {
          ...current[groupId],
          createdAt: current[groupId]?.createdAt ?? Date.now(),
          provisionAcknowledgedAt: undefined,
          provision: request,
        },
      }));
      // Surface definitive failures on the source plan card. The typed
      // transport remains hidden so synthetic plan fields never look like a
      // message the owner composed.
      await draftInput.sendPostFromDraft(
        {
          channelId: draftInput.channel.id,
          content: [plan.topics.join(', ')],
          attachments: [],
          blob,
          channelType: draftInput.channel.type,
          replyToPostId: null,
          isEdit: false,
        },
        { rejectOnDefinitiveFailure: true }
      );
      await renameAgentGroupFromOnboarding({
        groupId,
        purposeId: plan.purposeId,
        topics: plan.topics,
      });
    },
    [currentUserId, post, resolveActionGroup]
  );

  const configureAgentProviders = useCallback(
    async (groupId: string, provisionId: string, providerIds: string[]) => {
      if (!draftInputContext || draftInputContext.canStartDraft === false) {
        throw new Error('This channel is not ready to send messages');
      }
      const currentGroupId =
        post.groupId ??
        draftInputContext.group?.id ??
        draftInputContext.channel.groupId;
      if (currentGroupId && currentGroupId !== groupId) {
        throw new Error('The agent workspace is not available');
      }
      const targetGroup = await db.getGroup({ id: groupId });
      if (!targetGroup?.currentUserIsHost) {
        throw new Error('The agent workspace is not available');
      }
      const uniqueProviderIds = [...new Set(providerIds)];
      const blob = appendToPostBlob(undefined, {
        type: 'tlon-agent-provider-config',
        version: 1,
        provisionId,
        groupId,
        providerIds: uniqueProviderIds,
      });
      const content = uniqueProviderIds.length
        ? `Use ${uniqueProviderIds.join(', ')} for this workspace’s future entries.`
        : 'Do not use connected services for this workspace’s future entries.';
      await draftInputContext.sendPostFromDraft({
        channelId: draftInputContext.channel.id,
        content: [content],
        attachments: [],
        blob,
        channelType: draftInputContext.channel.type,
        replyToPostId: null,
        isEdit: false,
      });
    },
    [draftInputContext, post.groupId]
  );

  const sendA2UIMessage = useCallback(
    async (text: string, selection?: PostBlobDataEntryA2UISelection) => {
      if (!draftInputContext || draftInputContext.canStartDraft === false) {
        return;
      }
      const trimmed = text.trim();
      if (!trimmed) return;
      await draftInputContext.sendPostFromDraft({
        channelId: draftInputContext.channel.id,
        content: [trimmed],
        attachments: [],
        blob: selection ? appendToPostBlob(undefined, selection) : undefined,
        channelType: draftInputContext.channel.type,
        replyToPostId: null,
        isEdit: false,
      });
    },
    [draftInputContext]
  );

  const handleA2UIAction = useCallback(
    async (action: A2UI.Action, selection?: PostBlobDataEntryA2UISelection) => {
      if (action.event.name === A2UI.action.requestCreditIncrease) {
        try {
          await submitCreditIncreaseRequest({
            ownerShip: currentUserId,
            botShip: post.authorId,
            sourcePostId: post.id,
            requestId: action.event.context.requestId,
          });
        } catch (error) {
          showToast({
            message: "Couldn't send the request. Please try again.",
          });
          throw error;
        }
        return;
      }
      if (action.event.name === A2UI.action.navigate) {
        await navigateToA2UITarget(action.event.context.target, {
          allowBotMcpSettings: canUseHostedBotControls,
          allowBrowserCredentialHandoff: allowBrowserHandoff,
          allowBrowserSession: allowBrowserHandoff,
          browserWalletBot: allowBrowserHandoff ? post.authorId : undefined,
        });
        return;
      }

      if (action.event.name === A2UI.action.provisionAgent) {
        const timezone = resolveAgentProvisionTimezone(
          action.event.context.timezoneOverride,
          action.event.context.interviewTimezone ??
            Intl.DateTimeFormat().resolvedOptions().timeZone
        );
        await sendAgentProvision(
          { ...action.event.context, timezone },
          selection,
          JSON.stringify(action.event.context)
        );
        return;
      }

      if (action.event.name === A2UI.action.configureAgentProviders) {
        await configureAgentProviders(
          action.event.context.groupId,
          action.event.context.provisionId,
          action.event.context.providerIds
        );
        return;
      }

      if (action.event.name !== A2UI.action.sendMessage) {
        return;
      }

      const text = action.event.context.text.trim();
      await sendA2UIMessage(text, selection);
    },
    [
      canUseHostedBotControls,
      allowBrowserHandoff,
      configureAgentProviders,
      navigateToA2UITarget,
      sendAgentProvision,
      sendA2UIMessage,
      currentUserId,
      post,
      showToast,
    ]
  );

  const isA2UIActionAvailable = useCallback(
    (action: A2UI.Action) => {
      if (action.event.name === A2UI.action.requestCreditIncrease) {
        return !creditRequests.isLoading;
      }
      if (action.event.name === A2UI.action.navigate) {
        const target = action.event.context.target;
        if (target.type !== 'screen') return true;
        if (
          target.screen === 'browserSecureEntry' ||
          target.screen === 'browserSession' ||
          target.screen === 'browserWallet'
        ) {
          return allowBrowserHandoff;
        }
        return canUseHostedBotControls;
      }

      if (action.event.name === A2UI.action.sendMessage) {
        return Boolean(
          draftInputContext &&
          draftInputContext.canStartDraft !== false &&
          action.event.context.text.trim()
        );
      }

      if (action.event.name === A2UI.action.provisionAgent) {
        const currentGroup = group ?? draftInputContext?.group;
        // Furnishing creates the notebook before the bot can post this
        // action. Do not leave the action visually disabled while the group's
        // denormalized channel relation catches up; submission validates the
        // canonical channel table above.
        return Boolean(
          !isPendingProvisionSuperseded(a2uiActionCompletion) &&
          draftInputContext &&
          draftInputContext.canStartDraft !== false &&
          resolveAgentActionGroupId({
            postGroupId: post.groupId,
            currentGroupId: currentGroup?.id,
            requestedGroupId: action.event.context.groupId,
            postIsFromOwnBot,
          })
        );
      }

      if (action.event.name === A2UI.action.configureAgentProviders) {
        const currentGroupId =
          post.groupId ??
          draftInputContext?.group?.id ??
          draftInputContext?.channel.groupId;
        return Boolean(
          canUseAgentProviderControls &&
          draftInputContext &&
          draftInputContext.canStartDraft !== false &&
          (!currentGroupId || action.event.context.groupId === currentGroupId)
        );
      }

      return false;
    },
    [
      a2uiActionCompletion,
      canUseAgentProviderControls,
      canUseHostedBotControls,
      allowBrowserHandoff,
      draftInputContext,
      group,
      post.groupId,
      postIsFromOwnBot,
      creditRequests.isLoading,
    ]
  );

  // `useGroup()` can briefly clear its query result while a live post is
  // inserted. The surrounding channel already owns the same group, so keep
  // authorization stable through that refresh instead of flashing the text
  // fallback before replacing it with A2UI.
  const canRenderA2UI =
    isDmChannelId(post.channelId) ||
    Boolean(
      resolvedPostGroupId &&
      currentUserHostsPostGroup &&
      knownAgent === post.authorId
    );

  const hasA2UIContent = useMemo(
    () => postContent.some((block) => block.type === 'a2ui'),
    [postContent]
  );
  const hasRenderableA2UIContent = useMemo(
    () =>
      postContent.some(
        (block) =>
          block.type === 'a2ui' &&
          isA2UIBlockRenderable(block, canUseHostedBotControls)
      ),
    [canUseHostedBotControls, postContent]
  );
  // One live query per channel (deduped across messages); the posts-table
  // dependency re-runs it when the viewer's reply lands, including the
  // optimistic insert, so an answered control stays locked across remounts.
  const a2uiSelections = store.useA2UISelections({
    channelId: post.channelId,
    authorId: currentUserId,
    enabled: canRenderA2UI && hasA2UIContent,
  });
  const agentProtocolReceipts = store.useAgentA2UIProtocolReceipts({
    channelId: post.channelId,
    authorId: currentUserId,
    enabled: canRenderA2UI && hasA2UIContent,
  });
  const provisionReceipts = agentProtocolReceipts.data?.provisions;
  const providerConfigReceipts = agentProtocolReceipts.data?.providerConfigs;
  // Selection-aware provision replies are consumed by their exact source
  // post/surface/component via useA2UISelections below. Only legacy replies
  // without a selection use the positional fallback.
  const durableProvision = [...(provisionReceipts ?? [])]
    .reverse()
    .find(
      (receipt) => !receipt.selection && receiptFollowsPost(receipt, post)
    )?.entry;
  const provisionedAgentTopics = durableProvision?.topics;
  const getConfiguredAgentProviderIds = useCallback(
    (action: A2UI.ConfigureAgentProvidersAction) => {
      const context = action.event.context;
      return [...(providerConfigReceipts ?? [])]
        .reverse()
        .find(
          (receipt) =>
            receiptFollowsPost(receipt, post) &&
            receipt.entry.groupId === context.groupId &&
            receipt.entry.provisionId === context.provisionId
        )?.entry.providerIds;
    },
    [post, providerConfigReceipts]
  );
  const isA2UIActionConsumed = useCallback(
    (action: A2UI.Button['action']) => {
      if (action.event.name === A2UI.action.requestCreditIncrease) {
        return Object.values(creditRequests.value).includes(
          action.event.context.requestId
        );
      }
      if (action.event.name === A2UI.action.sendMessage) {
        return isA2UISendMessageActionConsumed(
          action,
          a2uiActionCompletion?.sentMessageText
        );
      }
      if (action.event.name === A2UI.action.provisionAgent) {
        return Boolean(provisionedAgentTopics);
      }
      return false;
    },
    [
      a2uiActionCompletion?.sentMessageText,
      provisionedAgentTopics,
      creditRequests.value,
    ]
  );
  const getConsumedA2UISelection = useCallback(
    (surfaceId: string, componentId: string) =>
      findConsumedProvisionSelection({
        sourcePostId: post.id,
        surfaceId,
        componentId,
        selections: a2uiSelections.data,
        successfulProvisionSelections: provisionReceipts?.flatMap((receipt) =>
          receipt.selection ? [receipt.selection] : []
        ),
      }),
    [a2uiSelections.data, post.id, provisionReceipts]
  );

  const contentContext = useMemo(
    () => ({
      onA2UIAction: canRenderA2UI ? handleA2UIAction : undefined,
      isA2UIActionAvailable: canRenderA2UI ? isA2UIActionAvailable : undefined,
      canSendA2UIResponse: Boolean(
        canRenderA2UI &&
        draftInputContext &&
        draftInputContext.canStartDraft !== false
      ),
      areA2UISelectionsPending:
        a2uiSelections.isPending || agentProtocolReceipts.isPending,
      a2uiSourcePostId: post.id,
      canUseAgentProviderControls: canUseHostedBotControls,
      getConsumedA2UISelection: canRenderA2UI
        ? getConsumedA2UISelection
        : undefined,
      isA2UIActionConsumed: canRenderA2UI ? isA2UIActionConsumed : undefined,
      getConfiguredAgentProviderIds,
      provisionedAgentTopics,
      consumedA2UIMessageText: a2uiActionCompletion?.sentMessageText,
    }),
    [
      a2uiActionCompletion?.sentMessageText,
      a2uiSelections.isPending,
      agentProtocolReceipts.isPending,
      canRenderA2UI,
      canUseHostedBotControls,
      draftInputContext,
      getConfiguredAgentProviderIds,
      getConsumedA2UISelection,
      handleA2UIAction,
      isA2UIActionAvailable,
      isA2UIActionConsumed,
      post.id,
      provisionedAgentTopics,
    ]
  );

  return {
    allowBrowserHandoff,
    canUseHostedBotControls,
    canRenderA2UI,
    hasRenderableA2UIContent,
    contentContext,
  };
}

/**
 * The blocks a chat message shows: a browser card's blob content; its story
 * without cards when they can't render here; or, when a trusted card can,
 * its blob content in place of a story that only stood in for the card.
 */
export function selectA2UIPostContent(
  blocks: PostContent,
  {
    blobContent,
    hasBrowserCard,
    canRenderA2UI,
    hasRenderableA2UIContent,
    hasRenderableStoryFallback,
  }: {
    blobContent: PostContent;
    hasBrowserCard: boolean;
    canRenderA2UI: boolean;
    hasRenderableA2UIContent: boolean;
    hasRenderableStoryFallback: boolean;
  }
): PostContent {
  if (hasBrowserCard) return blobContent;
  if (!canRenderA2UI || !hasRenderableA2UIContent) {
    return blocks.filter((block) => block.type !== 'a2ui');
  }
  // `storyMode: fallback` declares the post story as the complete textual
  // substitute for this surface. Preserve every blob-derived attachment,
  // but omit that duplicate story when the trusted A2UI can render.
  return hasRenderableStoryFallback ? blobContent : blocks;
}
