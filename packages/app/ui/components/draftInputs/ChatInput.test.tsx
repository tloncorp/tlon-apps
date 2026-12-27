import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import { act, create } from 'react-test-renderer';
import type { ReactTestRenderer } from 'react-test-renderer';
import { afterEach, expect, it, vi } from 'vitest';

import { setupReactTestEnvironment } from '../../../test/sheetTestUtils';
import { ShipSwitcherContext } from '../../../contexts/shipSwitcher';

import { ChatInput } from './ChatInput';

const mocks = vi.hoisted(() => ({
  composers: [] as Record<string, unknown>[],
  model: null as unknown,
}));

// Everything from the composer's own feed hook down is real but the bot's
// published model, the sheet it opens and the names remembered from it.
vi.mock('../../../features/botModels/useBotModel', () => ({
  useBotModel: () => mocks.model,
  modelLabel: (choice: { model: string }) => choice.model,
}));
vi.mock('../../../features/botModels/BotModelSheet', () => ({
  BotModelSheet: () => null,
}));
vi.mock('../../../features/botModels/rememberedModelNames', () => ({
  rememberModelNames: () => {},
  useRememberedModelName: () => undefined,
}));
vi.mock('../../../features/settings/bot/useBotSettingsData', () => ({
  useBotSettingsIds: () => ({ hostingUserId: '', ship: 'zod' }),
  providerConfigQuery: () => ({ queryKey: ['unused'] }),
}));
vi.mock('@tloncorp/ui', () => ({
  useIsWindowNarrow: () => true,
  useToast: () => vi.fn(),
}));
vi.mock('@tloncorp/shared/store', () => ({
  useShowChatInputWayfinding: () => false,
  useShowBotMentionWayfinding: () => false,
  useBotSlashCommandManifest: () => null,
}));
vi.mock('../../../features/botCommands/useBotCommandLists', () => ({
  useBotCommandList: () => null,
}));
vi.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children?: React.ReactNode }) => (
    <>{children}</>
  ),
}));
vi.mock('tamagui', () => ({ isWeb: false }));
vi.mock('../MessageInput/ContextGauge', () => ({ DmContextGauge: () => null }));
vi.mock('../BareChatInput', () => ({
  default: (props: Record<string, unknown>) => {
    mocks.composers.push(props);
    return null;
  },
}));

setupReactTestEnvironment();

let renderer: ReactTestRenderer | null = null;

afterEach(() => {
  act(() => renderer?.unmount());
  renderer = null;
  mocks.composers.length = 0;
  mocks.model = null;
});

function mount(switcher?: React.ContextType<typeof ShipSwitcherContext>) {
  const channel = { id: '~bus', type: 'dm', contactId: '~bus', groupId: null };
  act(() => {
    renderer = create(
      <QueryClientProvider client={new QueryClient()}>
        <ShipSwitcherContext.Provider value={switcher}>
          <ChatInput
            draftInputContext={
              {
                channel,
                group: null,
                draftInputRef: { current: null },
                shouldBlur: false,
                setShouldBlur: vi.fn(),
              } as never
            }
          />
        </ShipSwitcherContext.Provider>
      </QueryClientProvider>
    );
  });
  return mocks.composers.at(-1)!;
}

it('identifies the sender only for multiple saved ships', () => {
  const props = mount({ ship: '~bud', multiple: true, open: vi.fn() });
  expect(props.placeholder).toBe('Message as ~bud');
  expect(props.beforeSend).toBeTruthy();
});

it('leaves the single-ship composer alone', () => {
  const props = mount({ ship: '~bud', multiple: false, open: vi.fn() });
  expect(props.placeholder).toBeUndefined();
  expect(props.beforeSend).toBeNull();
});

it('gives the composer the model trigger in the owner’s DM with their bot', () => {
  const choice = { provider: 'openrouter', model: 'vendor/model-a' };
  mocks.model = {
    bot: '~bus',
    address: 'dm/~zod',
    pinned: null,
    current: choice,
    default: choice,
    change: vi.fn(),
  };
  expect(mount().modelTrigger).toEqual({
    label: 'vendor/model-a',
    onPress: expect.any(Function),
  });
});

it('gives it none where the bot has no published model', () => {
  expect(mount().modelTrigger).toBeUndefined();
});
