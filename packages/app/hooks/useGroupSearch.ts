import { useMutation } from '@tanstack/react-query';
import {
  createDevLogger,
  getMetadataFromInviteToken,
  parseGroupJoinCode,
} from '@tloncorp/shared';
import * as db from '@tloncorp/shared/db';
import * as store from '@tloncorp/shared/store';
import { useCallback, useMemo, useState } from 'react';

import { GroupPreviewAction } from '../ui';
import { useGroupActions } from './useGroupActions';

const logger = createDevLogger('useGroupSearch', false);

// an invite link resolves the way an opened deep link does: read the group
// from the provider's metadata and bite the lure, so private and secret
// groups arrive with an invite the preview can accept
async function resolveInviteToken(token: string): Promise<string> {
  const invite = await getMetadataFromInviteToken(token);
  if (!invite?.invitedGroupId) {
    logger.trackEvent('join code invite has no group', { inviteId: token });
    throw new Error('Invite does not name a workspace');
  }
  await store.redeemInviteIfNeeded(invite);
  return invite.invitedGroupId;
}

export default function useGroupSearch(groupCode: string) {
  const [isSearching, setIsSearching] = useState(false);
  const joinCode = useMemo(() => parseGroupJoinCode(groupCode), [groupCode]);
  const isCodeValid = joinCode !== null;

  const {
    mutate: resolveInvite,
    reset: resetInvite,
    data: invitedGroupId,
    isPending: isResolvingInvite,
    isError: isInviteError,
  } = useMutation({ mutationFn: resolveInviteToken });

  const groupId =
    joinCode?.type === 'group' ? joinCode.groupId : (invitedGroupId ?? '');

  const {
    data: group,
    isLoading: isLoadingPreview,
    isError: isPreviewError,
  } = store.useGroupPreview(isSearching ? groupId : '');

  const { performGroupAction } = useGroupActions();

  const resetSearch = useCallback(() => {
    setIsSearching(false);
    resetInvite();
  }, [resetInvite]);

  const handleGroupAction = useCallback(
    (action: GroupPreviewAction, updatedGroup: db.Group) => {
      performGroupAction(action, updatedGroup);
      resetSearch();
    },
    [performGroupAction, resetSearch]
  );

  const startSearch = useCallback(() => {
    if (!joinCode) {
      return;
    }
    setIsSearching(true);
    if (joinCode.type === 'invite') {
      resolveInvite(joinCode.token);
    }
  }, [joinCode, resolveInvite]);

  return {
    isCodeValid,
    state: {
      isSearching,
      isLoading: isResolvingInvite || isLoadingPreview,
      isError: isInviteError || isPreviewError,
      group: group ?? null,
    },
    actions: {
      startSearch,
      resetSearch,
      handleGroupAction,
    },
  };
}
