import type { ComponentProps } from 'react';
import { useState } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import { View, YStack } from 'tamagui';

import { BotModelSheetView } from '../features/botModels/BotModelSheet';
import {
  type BotModelCatalog,
  type BotModelProvider,
  LINES,
  partialListingLine,
} from '../features/botModels/botModelSheetSections';
import { modelChoiceKey } from '../features/settings/bot/modelPicker';
import { AttachmentProvider } from '../ui';
import BareChatInput from '../ui/components/BareChatInput';
import { ComposerModelTrigger } from '../ui/components/MessageInput/ComposerModelTrigger';
import { ChannelFixtureWrapper } from './Channel.fixture';
import { FixtureWrapper } from './FixtureWrapper';

const DEFAULT_LABEL = 'Prime Large';
const PINNED = { provider: 'openrouter', model: 'vendor/fast-model' };

const openRouter = {
  id: 'openrouter',
  label: 'OpenRouter',
  models: [
    {
      id: 'vendor/fast-model',
      name: 'Fast Model',
      pricing: { prompt: '0.0000002', completion: '0.0000008' },
    },
    {
      id: 'vendor/large-model',
      name: 'Large Model',
      pricing: { prompt: '0.000003', completion: '0.000015' },
    },
    { id: 'vendor/open-model', name: 'Open Model' },
  ],
  loading: false,
  failure: null,
};

const anthropic = {
  id: 'anthropic',
  label: 'Anthropic',
  models: [
    { id: 'prime-large', name: 'Prime Large' },
    { id: 'prime-small', name: 'Prime Small' },
  ],
  loading: false,
  failure: null,
};

const offer = (
  providers: BotModelProvider[],
  zdr = false,
  failure: { message: string; onRetry: () => void } | null = null
): BotModelCatalog => ({ kind: 'offer', zdr, providers, failure });

const list = offer([openRouter, anthropic]);

type SheetProps = Partial<ComponentProps<typeof BotModelSheetView>> & {
  catalog: BotModelCatalog;
};

function Sheet({ pinned = null, ...props }: SheetProps) {
  const [open, setOpen] = useState(true);
  return (
    <FixtureWrapper fillWidth fillHeight>
      <ComposerModelTrigger
        label={pinned ? (props.pinnedLabel ?? 'Fast Model') : DEFAULT_LABEL}
        onPress={() => setOpen(true)}
      />
      {open ? (
        <BotModelSheetView
          pinned={pinned}
          defaultLabel={DEFAULT_LABEL}
          defaultProvider="anthropic"
          hosted
          custom={false}
          recommendedRank={new Map()}
          zdrPrices={new Map()}
          changing={null}
          status={null}
          onSelect={() => {}}
          onOpenBotSettings={() => {}}
          onClose={() => setOpen(false)}
          {...props}
        />
      ) : null}
    </FixtureWrapper>
  );
}

// The sheet where ChatInput mounts it: beside the input, inside the
// composer's safe area view at the foot of the screen. Press the caption to
// open it.
function InComposer() {
  const [open, setOpen] = useState(false);
  const [shouldBlur, setShouldBlur] = useState(false);
  return (
    <ChannelFixtureWrapper>
      <AttachmentProvider canUpload uploadAsset={async () => {}}>
        <YStack flex={1} backgroundColor="$background">
          <View flex={1} />
          <SafeAreaView edges={['right', 'left', 'bottom']}>
            <BareChatInput
              shouldBlur={shouldBlur}
              setShouldBlur={setShouldBlur}
              sendPostFromDraft={async () => {}}
              channelId="~nec"
              groupMembers={[]}
              groupRoles={[]}
              storeDraft={async () => {}}
              clearDraft={async () => {}}
              getDraft={async () => null}
              channelType="dm"
              showInlineAttachments
              showAttachmentButton
              modelTrigger={{
                label: DEFAULT_LABEL,
                onPress: () => setOpen(true),
              }}
            />
            {open ? (
              <BotModelSheetView
                catalog={list}
                pinned={null}
                defaultLabel={DEFAULT_LABEL}
                defaultProvider="anthropic"
                hosted
                custom={false}
                recommendedRank={new Map()}
                zdrPrices={new Map()}
                changing={null}
                status={null}
                onSelect={() => {}}
                onOpenBotSettings={() => {}}
                onClose={() => setOpen(false)}
              />
            ) : null}
          </SafeAreaView>
        </YStack>
      </AttachmentProvider>
    </ChannelFixtureWrapper>
  );
}

export default {
  'A list': <Sheet catalog={list} />,
  'A list, opened from the composer': <InComposer />,
  'A list, pinned': <Sheet catalog={list} pinned={PINNED} />,
  'A list, pinned to a model no listing has': (
    <Sheet
      catalog={list}
      pinned={{ provider: 'xai', model: 'grok-typed' }}
      pinnedLabel="grok-typed"
    />
  ),
  'A list, with cached Hosting ranking': (
    <Sheet
      catalog={list}
      recommendedRank={new Map([['vendor/large-model', 0]])}
    />
  ),
  Loading: <Sheet catalog={{ kind: 'loading' }} />,
  'Failed, with the bot’s text': (
    <Sheet
      catalog={{
        kind: 'failed',
        message: 'The bot could not list its models.',
        onRetry: () => {},
      }}
    />
  ),
  'Failed, no text': (
    <Sheet
      catalog={{ kind: 'failed', message: LINES.failed, onRetry: () => {} }}
    />
  ),
  Unavailable: (
    <Sheet
      catalog={{
        kind: 'failed',
        message: LINES.unavailable,
        onRetry: () => {},
      }}
    />
  ),
  'A list, its refresh failed': (
    <Sheet
      catalog={offer([openRouter, anthropic], false, {
        message: LINES.failed,
        onRetry: () => {},
      })}
    />
  ),
  'A provider loading beside a list': (
    <Sheet
      catalog={offer([openRouter, { ...anthropic, models: [], loading: true }])}
    />
  ),
  'A failed provider beside a working one': (
    <Sheet
      catalog={offer([
        openRouter,
        {
          ...anthropic,
          models: [],
          failure: { message: 'No key for anthropic.', onRetry: () => {} },
        },
      ])}
    />
  ),
  'A cut listing': (
    <Sheet
      catalog={offer([
        { ...openRouter, note: partialListingLine('openrouter') },
      ])}
    />
  ),
  'Zero data retention, a list': (
    <Sheet
      catalog={offer([openRouter], true)}
      zdrPrices={new Map([['vendor/fast-model', 0.35]])}
    />
  ),
  'Zero data retention, pinned with an Anthropic default': (
    <Sheet catalog={offer([openRouter], true)} pinned={PINNED} />
  ),
  'Nothing to list, hosted': <Sheet catalog={offer([])} />,
  'Nothing to list, self-run': <Sheet catalog={offer([])} hosted={false} />,
  'Nothing to list under zero data retention, hosted': (
    <Sheet catalog={offer([], true)} />
  ),
  'Nothing to list under zero data retention, self-run': (
    <Sheet catalog={offer([], true)} hosted={false} />
  ),
  'Custom endpoint': <Sheet catalog={offer([])} custom />,
  'Custom endpoint, with a list': <Sheet catalog={list} custom />,
  'Failure line': (
    <Sheet
      catalog={list}
      pinned={PINNED}
      status="Your bot isn't running right now."
    />
  ),
  Changing: (
    <Sheet
      catalog={list}
      pinned={PINNED}
      changing={modelChoiceKey({
        provider: 'anthropic',
        model: 'prime-small',
      })}
    />
  ),
};
