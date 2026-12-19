import { LensButton } from './LensButton';
import type { ConversationBotRun } from '@tloncorp/api';
import { useState } from 'react';
import { SizableText, XStack, YStack } from 'tamagui';

import { useCalm, useContactIndex } from '../../../contexts/appDataContext';
import { ContactAvatar } from '../../Avatar';
import { ContactName } from '../../ContactNameV2';
import { botDisplayNames } from '../useConversationComputingState';
import { botRouteLabel } from './botRoute';
import { formatWallDateTime } from './format';
import { isRunning } from './useConversationRunIndex';

export type RunTarget = Pick<ConversationBotRun, 'botShip' | 'lensId'>;

export function RunAttribution({
  botShip,
  compact = false,
  label,
  provider,
}: {
  botShip: string;
  compact?: boolean;
  label?: string;
  provider?: string | null;
}) {
  return (
    <XStack
      alignItems="center"
      gap="$s"
      minWidth={0}
      flexShrink={1}
      testID={`RunAuthor:${botShip}`}
    >
      <ContactAvatar contactId={botShip} size={compact ? '$2xl' : '$3xl'} />
      <YStack minWidth={0} flexShrink={1} gap="$2xs">
        <SizableText
          fontWeight="500"
          color="$primaryText"
          numberOfLines={compact && label ? 2 : 1}
          size={compact ? '$s' : '$m'}
        >
          {label ?? <ContactName contactId={botShip} />}
          {provider ? (
            <SizableText size="$s" color="$secondaryText" fontWeight="400">
              {` · ${provider}`}
            </SizableText>
          ) : null}
        </SizableText>
        {!compact ? (
          <SizableText numberOfLines={1} size="$s" color="$tertiaryText">
            {botShip}
          </SizableText>
        ) : null}
      </YStack>
    </XStack>
  );
}

export function PlanetRunList({
  rows,
  target,
  onSelect,
  compact = false,
}: {
  rows: ConversationBotRun[];
  target?: RunTarget | null;
  onSelect: (row: ConversationBotRun) => void;
  compact?: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const contacts = useContactIndex();
  const calm = useCalm();
  if (!rows.length) return null;
  const authors = botDisplayNames(
    rows.map((r) => r.botShip),
    contacts,
    calm.disableNicknames
  );
  // An @all can finish out of order. Keep the pinned run beside the
  // active rows even when it would fall outside the recent three.
  const labeled = rows.map((row, index) => ({
    row,
    author: authors[index],
    selected: target?.botShip === row.botShip && target.lensId === row.lensId,
  }));
  const visible =
    compact && !expanded
      ? labeled.filter(
          ({ row, selected }, index) => index < 3 || selected || isRunning(row)
        )
      : labeled;
  return (
    <YStack gap="$xs" testID="PlanetRunList">
      {visible.map(({ row, author, selected }) => {
        const active = isRunning(row);
        const failed = row.status === 'failed';
        const provider = botRouteLabel(row.botRoute, true);
        // Two bots can share a nickname. Give the full moon ID room to
        // wrap and keep the status readable beside it.
        const showShip = author === row.botShip;
        const state = active
          ? row.status === 'queued'
            ? 'Queued'
            : 'Running'
          : failed
            ? 'Failed'
            : row.status === 'cancelled'
              ? 'Cancelled'
              : formatWallDateTime(row.createdAt);
        return (
          <LensButton
            key={`${row.botShip}/${row.lensId}`}
            onPress={() => onSelect(row)}
            testID={`PlanetRun:${row.botShip}/${row.lensId}`}
            accessibilityLabel={[
              author,
              botRouteLabel(row.botRoute),
              state,
              row.scheduled ? 'Scheduled task' : null,
              row.threadId ? 'Thread' : null,
              row.preview,
            ]
              .filter(Boolean)
              .join(', ')}
            selected={selected}
            cursor="pointer"
            minWidth={0}
            gap="$xs"
            borderWidth={1}
            borderRadius="$m"
            borderColor={selected ? '$activeBorder' : '$border'}
            backgroundColor={selected ? '$secondaryBackground' : '$background'}
            padding="$s"
            pressStyle={{ opacity: 0.65 }}
          >
            <XStack
              alignItems="center"
              justifyContent="space-between"
              gap="$s"
              minWidth={0}
            >
              <RunAttribution
                botShip={row.botShip}
                compact
                label={author}
                provider={showShip ? null : provider}
              />
              <SizableText
                numberOfLines={1}
                flexShrink={0}
                size="$s"
                color={
                  active
                    ? '$positiveActionText'
                    : failed
                      ? '$negativeActionText'
                      : '$tertiaryText'
                }
              >
                {state}
              </SizableText>
            </XStack>
            <SizableText
              numberOfLines={compact ? 1 : 2}
              size="$s"
              color="$secondaryText"
            >
              {showShip && provider ? `${provider} · ` : ''}
              {row.scheduled ? 'Scheduled task · ' : ''}
              {row.threadId ? 'Thread · ' : ''}
              {row.preview || 'View run'}
            </SizableText>
          </LensButton>
        );
      })}
      {compact &&
      rows.length > 3 &&
      (expanded || visible.length < rows.length) ? (
        <LensButton
          aria-expanded={expanded}
          onPress={() => setExpanded((value) => !value)}
          paddingVertical="$s"
          alignItems="center"
          cursor="pointer"
        >
          <SizableText size="$s" color="$positiveActionText">
            {expanded ? 'Show fewer' : `All ${rows.length} recent runs`}
          </SizableText>
        </LensButton>
      ) : null}
    </YStack>
  );
}
