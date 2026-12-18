import * as db from '@tloncorp/shared/db';

import { ShipProvider } from '../../contexts/ship';
import { AppDataContextProvider } from '../../ui';
import { PostScreenView } from '../../ui';
import { FixtureWrapper } from '../FixtureWrapper';
import * as content from '../contentHelpers';
import {
  createFakePosts,
  group as tlonLocal,
  tlonLocalGettingStarted,
} from '../fakeData';

const replies = createFakePosts(10, 'reply');

const replyData = {
  replyCount: replies.length,
  replyContactIds: replies.slice(0, 3).map((r) => r.authorId),
  replyTime: replies[0].sentAt,
};

export const DetailViewFixture = ({
  post,
  channel = tlonLocalGettingStarted,
  group = tlonLocal,
}: {
  post: db.Post;
  channel?: db.Channel;
  group?: db.Group;
}) => {
  return (
    // The thread reads the current user from the ship, which a logged-out
    // native app does not have, so the fixture signs in as a fixture ship.
    <ShipProvider
      initialShipInfo={{
        authType: 'hosted',
        ship: 'zod',
        shipUrl: 'https://zod.test',
        authCookie: 'fixture',
        needsSplashSequence: false,
      }}
    >
      <FixtureWrapper fillWidth fillHeight>
        <AppDataContextProvider
          contacts={Object.values(content.exampleContacts)}
        >
          <PostScreenView
            parentPost={{
              ...post,
              ...replyData,
              channelId: channel.id,
              channel,
            }}
            channel={channel}
            group={group || null}
            onPressRetry={async () => {}}
            onPressDelete={() => {}}
            negotiationMatch={true}
            goBack={() => {}}
            handleGoToUserProfile={() => {}}
            onGroupAction={() => {}}
            goToDm={() => {}}
          />
        </AppDataContextProvider>
      </FixtureWrapper>
    </ShipProvider>
  );
};
