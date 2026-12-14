import { UniversalSearchRow } from '../features/top/UniversalSearchScreen';
import { FixtureWrapper } from './FixtureWrapper';

const common = {
  author: 'Bill',
  location: 'Sato › Product',
  channelId: 'chat/~bus/product',
  score: 2,
  time: 1700000000000,
};
export default (
  <FixtureWrapper fillWidth>
    <UniversalSearchRow
      hit={{
        ...common,
        kind: 'message',
        id: '2',
        key: 'reply',
        parentId: '1',
        title: '',
        snippet: 'We changed the onboarding flow yesterday.',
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
