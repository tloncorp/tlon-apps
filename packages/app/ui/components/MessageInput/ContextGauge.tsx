import { type ContextUsage, parseContextUsage } from '@tloncorp/api';
import {
  isHarnessBotDm,
  useConversationPresence,
} from '@tloncorp/shared/store';
import { formatCount } from '@tloncorp/shared/utils';
import { Text } from '@tloncorp/ui';
import { useState } from 'react';
import { useReducedMotion } from 'react-native-reanimated';
import { Tooltip, getTokenValue, useTheme } from 'tamagui';

import { useContact } from '../../contexts/appDataContext';
import { DEFAULT_MESSAGE_INPUT_HEIGHT } from './MessageInputBase';

export function DmContextGauge({ channelId }: { channelId: string }) {
  const contact = useContact(channelId);
  const presence = useConversationPresence(channelId);
  if (!isHarnessBotDm(contact?.botInfo, 'dm')) return null;

  const entry = presence.find(
    ({ key }) => key.ship === channelId && key.topic === 'other'
  );
  const usage = parseContextUsage(entry?.display.blob ?? null);
  return usage && <ContextGauge {...usage} />;
}

function ContextGauge({ used, budget }: ContextUsage) {
  const theme = useTheme();
  const reduceMotion = useReducedMotion();
  const [open, setOpen] = useState(false);
  const percent = Math.min(100, (used / budget) * 100);
  const color =
    percent >= 90
      ? getTokenValue('$red', 'color')
      : percent >= 75
        ? '#E6AF19'
        : theme.secondaryText.val;
  const label = `Context ${Math.round(percent)}% full`;
  const detail = `~${formatCount(used).text} of ${formatCount(budget).text} tokens used`;

  return (
    <Tooltip
      placement="top-end"
      delay={150}
      offset={6}
      open={open}
      onOpenChange={setOpen}
    >
      <Tooltip.Trigger
        role="img"
        height={DEFAULT_MESSAGE_INPUT_HEIGHT}
        justifyContent="center"
        cursor="help"
        tabIndex={0}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        aria-label={`${label}, ${detail}`}
      >
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden>
          <circle
            cx="8"
            cy="8"
            r="6.5"
            stroke={theme.activeBorder.val}
            strokeWidth="3"
          />
          <circle
            cx="8"
            cy="8"
            r="6.5"
            stroke={color}
            strokeWidth="3"
            transform="rotate(-90 8 8)"
            pathLength={100}
            strokeDasharray="100 100"
            strokeDashoffset={100 - percent}
            style={
              reduceMotion
                ? undefined
                : {
                    transition:
                      'stroke-dashoffset 350ms ease, stroke 200ms ease',
                  }
            }
          />
        </svg>
      </Tooltip.Trigger>
      <Tooltip.Content
        width={250}
        padding="$m"
        gap="$s"
        alignItems="flex-start"
        backgroundColor="$background"
        borderWidth={1}
        borderColor="$border"
        borderRadius="$l"
      >
        <Text size="$label/m" fontWeight="600">
          {label}
        </Text>
        <Text size="$label/s">{detail}</Text>
        <Text size="$label/s" color="$secondaryText" marginTop="$xs">
          Older messages are summarized automatically as context fills.
        </Text>
      </Tooltip.Content>
    </Tooltip>
  );
}
