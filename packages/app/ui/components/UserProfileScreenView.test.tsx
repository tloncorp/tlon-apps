import React, { forwardRef } from 'react';
import { act, create } from 'react-test-renderer';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  ListItem,
  Passthrough,
  setupReactTestEnvironment,
} from '../../test/sheetTestUtils';
import { AppDataContextProvider } from '../contexts/appDataContext';
import { UserProfileScreenView } from './UserProfileScreenView';

vi.mock('@react-navigation/native', () => ({ useNavigation: () => ({}) }));
vi.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ bottom: 0 }),
}));
vi.mock('tamagui', () => ({
  ScrollView: 'ScrollView',
  View: 'View',
  XStack: 'XStack',
  YStack: 'YStack',
  styled: (component: string) => component,
  getTokenValue: () => 16,
  isWeb: true,
  useTheme: () => ({ secondaryBackground: { val: '#fff' } }),
}));
vi.mock('@tloncorp/ui', () => ({
  Icon: 'Icon',
  Pressable: 'Pressable',
  Text: 'Text',
  RawText: Object.assign(Passthrough, { styleable: forwardRef }),
  triggerHaptic: vi.fn(),
  useCopy: () => ({}),
  useToast: () => vi.fn(),
}));
vi.mock('@tloncorp/api', () => import('@tloncorp/api/client/apiUtils'));
vi.mock('@tloncorp/shared/db', () => ({
  stewardBots: { useValue: () => [owner, hosted, scout] },
}));
vi.mock('@tloncorp/shared/store', () => ({ useSharedGroups: () => ({}) }));
vi.mock('../utils', () => ({}));
vi.mock('./Avatar', () => ({ ContactAvatar: 'ContactAvatar' }));
vi.mock('./BotSystemPrompts', () => ({ useHasBotPromptFiles: () => false }));
vi.mock('./GroupAvatar', () => ({}));
vi.mock('./ListItem', () => ({ ListItem }));
vi.mock('./Profile/ConnectedAccountsWidget', () => ({}));
vi.mock('./WidgetPane', () => ({
  WidgetPane: Object.assign(Passthrough, { Title: 'Title' }),
}));

const owner = '~sampel-palnet';
const hosted = '~pinser-botter-sampel-palnet';
const scout = '~dirmec-dolbes-sampel-palnet';
const quill = '~wicdet-datsyp-sampel-palnet';
const contacts = [
  {
    id: owner,
    nickname: 'Owner',
    botInfo: JSON.stringify({ v: 1, harness: 'harness', version: '0.1.0' }),
    botLiveness: JSON.stringify({ v: 1, state: 'offline' }),
  },
  {
    id: hosted,
    nickname: 'Sato',
    botInfo: JSON.stringify({ v: 1, harness: 'openclaw', version: '0.44.0' }),
  },
  { id: scout, nickname: 'Scout' },
  { id: quill, nickname: 'Quill' },
];

setupReactTestEnvironment();
let tree: ReturnType<typeof create>;
afterEach(() => {
  act(() => tree.unmount());
});

function profile(
  userId: string,
  currentUserId = owner,
  virtualBotIds = [scout, quill]
) {
  const open = vi.fn();
  const settings = vi.fn();
  act(() => {
    tree = create(
      <AppDataContextProvider currentUserId={currentUserId} contacts={contacts}>
        <UserProfileScreenView
          userId={userId}
          connectionStatus={null}
          virtualBotIds={virtualBotIds}
          onPressUserProfile={open}
          onPressGroup={vi.fn()}
          onPressVirtualBotSettings={
            virtualBotIds.includes(userId) ? settings : undefined
          }
        />
      </AppDataContextProvider>
    );
  });
  const byId = (testID: string) => tree.root.findByProps({ testID });
  const headerTags = byId('ProfileName').findAllByProps({
    testID: 'ProfileBotTag',
  });
  const rows = tree.root.findAll((node) =>
    node.props.testID?.startsWith('ProfileBotRow-')
  );
  return { open, settings, byId, headerTags, rows };
}

describe('bots on a profile', () => {
  it('ignores stale owner claims and links each distinct bot by its own identity', () => {
    const { open, byId, headerTags, rows } = profile(owner);
    expect(headerTags).toHaveLength(0);
    expect(
      tree.root.findAllByProps({ testID: 'ProfileBotStatus' })
    ).toHaveLength(0);
    const avatar = byId('ProfileAvatar').findByProps({ contactId: owner });
    expect(avatar.props.contactOverride.botLiveness).toBeNull();
    expect(rows).toHaveLength(3);
    for (const id of [hosted, scout, quill]) {
      const row = byId(`ProfileBotRow-${id}`);
      expect(row.findAllByProps({ testID: 'ProfileBotTag' })).toHaveLength(1);
      row.props.onPress();
      expect(open).toHaveBeenLastCalledWith(id);
    }
    const page = JSON.stringify(tree.toJSON());
    expect(page).toContain('Scout');
    expect(page).toContain('Quill');
    expect(page).toContain('Sato 0.44.0');
    expect(page).not.toContain('Sato 0.1.0');
  });

  it('uses the active roster before a new contact syncs and after a moon retires', () => {
    const added = '~dozzod-dozzod-sampel-palnet';
    const { rows, byId, open } = profile(owner, owner, [scout, added]);
    expect(rows.map((row) => row.props.testID)).not.toContain(
      `ProfileBotRow-${quill}`
    );
    const newRow = byId(`ProfileBotRow-${added}`);
    expect(newRow.findAllByProps({ children: added })).not.toHaveLength(0);
    newRow.props.onPress();
    expect(open).toHaveBeenCalledWith(added);
  });

  it('keeps the local rosters off another person’s profile', () => {
    const { rows } = profile(owner, '~zod');
    expect(rows.map((row) => row.props.testID)).toEqual([
      `ProfileBotRow-${hosted}`,
    ]);
  });

  it('links a virtual bot back to its owner and opens its settings', () => {
    const { rows, headerTags, byId, open, settings } = profile(quill);
    expect(rows).toHaveLength(0);
    expect(headerTags).toHaveLength(1);
    byId('ProfileOwnerCard').props.onPress();
    expect(open).toHaveBeenCalledWith(owner);
    byId('VirtualBotSettingsButton').props.onPress();
    expect(settings).toHaveBeenCalledOnce();
  });

  it.each([hosted, owner])(
    'keeps a standalone bot’s badge and activity for %s',
    (userId) => {
      const { headerTags, byId } = profile(userId, owner, []);
      expect(headerTags).toHaveLength(1);
      expect(byId('ProfileBotStatus')).toBeDefined();
    }
  );
});
