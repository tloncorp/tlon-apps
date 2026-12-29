import {
  UniversalSearchQuickMatches,
  UniversalSearchRow,
  UniversalSearchTabs,
} from '../features/top/UniversalSearchScreen';
import { FixtureWrapper } from './FixtureWrapper';
import {
  groupWithLongTitle,
  groupWithNoColorOrImage,
  groupWithColorAndNoImage,
} from './fakeData';

const common = {
  author: 'Bill',
  location: 'Sato › Product',
  channelId: 'chat/~bus/product',
  score: 2,
  time: 1700000000000,
};
const Everywhere = (
  <FixtureWrapper fillWidth>
    <UniversalSearchTabs kind="all" onSelect={() => {}} />
    <UniversalSearchQuickMatches
      chats={[
        groupWithLongTitle,
        groupWithNoColorOrImage,
        groupWithColorAndNoImage,
      ].map((group) => ({
        type: 'group',
        id: group.id,
        group,
        isPending: false,
        pin: null,
        volumeSettings: null,
        timestamp: 0,
        unreadCount: 0,
      }))}
      onOpen={() => {}}
    />
    <UniversalSearchRow
      hit={{
        ...common,
        kind: 'message',
        id: '1',
        key: 'mention',
        author: '~ten',
        title: '',
        snippet: 'Bright violet @Solar Finch',
      }}
      input='"bright violet @Solar Finch"'
      onOpen={() => {}}
    />
    <UniversalSearchRow
      hit={{
        ...common,
        kind: 'message',
        id: '2',
        key: 'reply',
        parentId: '1',
        title: '',
        author: 'Maya García',
        location: 'Sato › Product research and onboarding',
        snippet:
          'Onboarding is ready for another pass. Can we review the welcome message and the first invitation together?',
      }}
      input="onboarding"
      onOpen={() => {}}
    />
    <UniversalSearchRow
      hit={{
        ...common,
        channelId: 'buckets/~bus/files',
        kind: 'file',
        id: 2,
        key: 'file',
        title: 'Onboarding.pdf',
        snippet: 'Specs › 2026',
      }}
      input="onboarding"
      onOpen={() => {}}
    />
  </FixtureWrapper>
);

const InChannel = (
  <FixtureWrapper fillWidth>
    <UniversalSearchTabs
      groupId="~bus/product"
      kind="messages"
      onSelect={() => {}}
      onWiden={() => {}}
    />
    <UniversalSearchRow
      hit={{
        ...common,
        kind: 'message',
        id: '3',
        key: 'message',
        title: '',
        snippet: 'Any updates on onboarding?',
      }}
      input="onboarding"
      onOpen={() => {}}
    />
  </FixtureWrapper>
);

export default { Everywhere, InChannel };
