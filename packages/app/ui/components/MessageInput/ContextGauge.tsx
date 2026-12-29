import { type ContextUsage, parseContextUsage } from '@tloncorp/api';
import {
  isHarnessBotDm,
  useConversationPresence,
} from '@tloncorp/shared/store';
import { formatCount } from '@tloncorp/shared/utils';
import { Icon, Text, View } from '@tloncorp/ui';
import { useState } from 'react';
import { useReducedMotion } from 'react-native-reanimated';
import { Tooltip, XStack, getTokenValue, styled, useTheme } from 'tamagui';

import { useContact } from '../../contexts/appDataContext';
import { DEFAULT_MESSAGE_INPUT_HEIGHT } from './MessageInputBase';

const TooltipLabel = styled(Text, {
  size: '$label/m',
  color: '$secondaryText',
  trimmed: false,
});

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
        ? getTokenValue('$yellow', 'color')
        : theme.secondaryText.val;
  const percentage = `${Math.round(percent)}%`;
  const detail = `${formatCount(used).text} of ${formatCount(budget).text} tokens`;
  const remaining = formatCount(Math.max(0, budget - used)).text;

  return (
    <Tooltip
      placement="top-end"
      delay={150}
      offset={{ mainAxis: 12, crossAxis: 48 }}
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
        aria-label={`Context ${percentage} full, about ${detail} used, ${remaining} left`}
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
        width={320}
        padding="$xl"
        gap="$l"
        alignItems="stretch"
        backgroundColor="$secondaryBackground"
        borderWidth={1}
        borderColor="$secondaryBorder"
        borderRadius="$xl"
        shadowColor="$black"
        shadowOpacity={0.2}
        shadowRadius={16}
        shadowOffset={{ width: 0, height: 8 }}
      >
        <Tooltip.Arrow
          size={12}
          backgroundColor="$secondaryBackground"
          borderColor="$secondaryBorder"
          borderWidth={1}
        />
        <XStack justifyContent="space-between">
          <TooltipLabel $gtSm={{ fontWeight: '600' }}>Context</TooltipLabel>
          <TooltipLabel>{remaining} left</TooltipLabel>
        </XStack>
        <XStack alignItems="baseline" gap="$m">
          <Text size="$title/l" trimmed={false} $gtSm={{ fontWeight: '700' }}>
            {percentage}
          </Text>
          <TooltipLabel>{detail}</TooltipLabel>
        </XStack>
        <View height="$s" backgroundColor="$activeBorder" borderRadius="$s">
          <View
            height="100%"
            width={`${percent}%`}
            borderRadius="$s"
            backgroundColor={color}
          />
        </View>
        <XStack
          gap="$m"
          borderTopWidth={1}
          borderColor="$secondaryBorder"
          paddingTop="$l"
        >
          <Icon type="Filter" size="$m" color="$secondaryText" />
          <TooltipLabel flex={1}>
            When this fills up, older messages are summarized automatically.
            Nothing is lost.
          </TooltipLabel>
        </XStack>
      </Tooltip.Content>
    </Tooltip>
  );
}
