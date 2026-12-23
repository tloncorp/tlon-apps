import { isPlanetRun } from '@tloncorp/api';
import * as db from '@tloncorp/shared/db';
import * as store from '@tloncorp/shared/store';
import { useEffect, useMemo, useState } from 'react';
import { SizableText, YStack } from 'tamagui';

import { ActionSheet } from '../../ActionSheet';
import { ContactAvatar } from '../../Avatar';
import { ContactName } from '../../ContactNameV2';
import { ListItem } from '../../ListItem';
import { RunSummary } from './RunSummary';
import { useChannelBotShips } from '../../../contexts/channel';
import { getOwnContextLensStamp } from './lensPost';
import { lensFromRunPayload } from './types';

export function ContextLensRunSheet({
  post,
  open,
  onOpenChange,
  onExpand,
}: {
  post: db.Post;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onExpand?: (params: { botShip: string; lensId: string }) => void;
}) {
  const owned = useChannelBotShips();
  const stamp = useMemo(
    () => getOwnContextLensStamp(post, owned ?? []),
    [post, owned]
  );
  const botShip = stamp?.botShip ?? null;
  const lensId = stamp?.lensId ?? null;

  const [resolving, setResolving] = useState(false);
  useEffect(() => {
    if (!open || !botShip || !lensId || isPlanetRun(lensId)) {
      return;
    }
    let cancelled = false;
    setResolving(true);
    store
      .ensureContextLensRun({ botShip, lensId })
      .catch(() => null)
      .finally(() => {
        if (!cancelled) {
          setResolving(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [open, botShip, lensId]);

  const runQuery = store.useContextLensRun({
    enabled: open,
    botShip: botShip ?? '',
    lensId: lensId ?? '',
  });
  const lens = useMemo(
    () =>
      !runQuery.isError && runQuery.data
        ? lensFromRunPayload(runQuery.data.payload)
        : null,
    [runQuery.data, runQuery.isError]
  );
  const loading =
    runQuery.isLoading ||
    (resolving && !(lensId && isPlanetRun(lensId)) && !lens);

  return (
    <ActionSheet open={open} onOpenChange={onOpenChange} modal>
      <ActionSheet.Header leadingIcon={!!botShip}>
        {botShip ? <ContactAvatar contactId={botShip} /> : null}
        <ActionSheet.ActionContent>
          <ListItem.Title>Bot run</ListItem.Title>
          {botShip ? (
            <ListItem.Subtitle>
              <ContactName contactId={botShip} />
            </ListItem.Subtitle>
          ) : null}
        </ActionSheet.ActionContent>
      </ActionSheet.Header>
      <ActionSheet.Content>
        <ActionSheet.ContentBlock paddingTop={0} paddingBottom={0}>
          {lens ? (
            <RunSummary
              lens={lens}
              onRetry={
                botShip && lensId
                  ? () => store.retryLensRun({ botShip, lensId })
                  : undefined
              }
            />
          ) : (
            <YStack
              gap="$s"
              padding="$l"
              minHeight={120}
              alignItems="center"
              justifyContent="center"
            >
              <SizableText size="$l" color="$secondaryText">
                {loading ? 'Loading bot run…' : 'Bot run unavailable'}
              </SizableText>
              {!loading ? (
                <SizableText size="$s" color="$tertiaryText" textAlign="center">
                  This run may have expired from the bot ship’s retention
                  window.
                </SizableText>
              ) : null}
            </YStack>
          )}
        </ActionSheet.ContentBlock>
        {lens && botShip && lensId && onExpand ? (
          <ActionSheet.ActionGroup accent="neutral">
            <ActionSheet.Action
              action={{
                title: 'Expand',
                description: 'View the full run inspector',
                endIcon: 'ChevronRight',
                action: () => {
                  onOpenChange(false);
                  onExpand({ botShip, lensId });
                },
              }}
            />
          </ActionSheet.ActionGroup>
        ) : null}
      </ActionSheet.Content>
    </ActionSheet>
  );
}
