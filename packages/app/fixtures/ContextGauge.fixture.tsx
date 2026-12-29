import { handlePresenceEvent } from '@tloncorp/shared/store';
import { useIsWindowNarrow } from '@tloncorp/ui';
import { useEffect } from 'react';
import { useFixtureSelect } from 'react-cosmos/client';
import { isWeb } from 'tamagui';

import { AttachmentProvider, View } from '../ui';
import BareChatInput from '../ui/components/BareChatInput';
import { ThinkingState } from '../ui/components/Channel/ThinkingState';
import { DmContextGauge } from '../ui/components/MessageInput/ContextGauge';
import { FixtureWrapper } from './FixtureWrapper';
import { claimBotContact } from './fakeData';

const bot = {
  ...claimBotContact,
  botInfo: JSON.stringify({ v: 1, harness: 'harness', version: '1.0.0' }),
};
const amounts = {
  Normal: 98000,
  Warning: 197000,
  Compacting: 224000,
  Summarized: 30000,
  Unavailable: null,
};

export default function ContextGaugeFixture() {
  const narrow = useIsWindowNarrow();
  const [state] = useFixtureSelect('Context', {
    options: ['Normal', 'Warning', 'Compacting', 'Summarized', 'Unavailable'],
    defaultValue: 'Warning',
  });

  useEffect(() => {
    const used = amounts[state];
    if (used === null) return;
    const contextId = bot.id;
    const key = {
      context: `/dm/${bot.id}`,
      ship: bot.id,
      topic: 'other' as const,
    };
    const blob = JSON.stringify({
      protocol: 'tlon.context-usage.v1',
      used,
      budget: 240704,
    });
    handlePresenceEvent({
      type: 'set',
      state: {
        contextId,
        key,
        timing: { since: Date.now(), timeout: '~d1' },
        display: { text: null, icon: null, blob },
      },
    });
    return () => handlePresenceEvent({ type: 'clear', contextId, key });
  }, [state]);

  return (
    <FixtureWrapper fillWidth contacts={[bot]}>
      <View
        height={280}
        justifyContent="flex-end"
        backgroundColor="$background"
      >
        <ThinkingState
          channelType="dm"
          conversationId={bot.id}
          forcedLabel={state === 'Compacting' ? 'Compacting…' : undefined}
        />
        <AttachmentProvider canUpload uploadAsset={async () => {}}>
          <BareChatInput
            channelType="dm"
            channelId={bot.id}
            shouldBlur={false}
            setShouldBlur={() => {}}
            sendPostFromDraft={async () => {}}
            groupMembers={[]}
            groupRoles={[]}
            getDraft={async () => null}
            storeDraft={async () => {}}
            clearDraft={async () => {}}
            showAttachmentButton
            beforeSend={
              isWeb && !narrow ? <DmContextGauge channelId={bot.id} /> : null
            }
          />
        </AttachmentProvider>
      </View>
    </FixtureWrapper>
  );
}
