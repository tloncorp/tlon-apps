import * as db from '@tloncorp/shared/db';
import { PropsWithChildren } from 'react';
import { ScrollView } from 'react-native';

import { View } from '../ui';
import {
  ChannelLinkReference,
  GroupReference,
  PostReference,
} from '../ui/components/ContentReference';
import { FixtureWrapper } from './FixtureWrapper';
import {
  createFakePost,
  group,
  tlonLocalBulletinBoard,
  tlonLocalIntros,
} from './fakeData';

const fakePost = createFakePost();

const chatRef: db.Post = {
  ...fakePost,
  channelId: 'chat/~solfer-magfed/another',
  groupId: '~solfer-magfed/boko',
  type: 'chat',
  content: '[{"inline":["okokok",{"break":null}]}]',
};

const galleryRef: db.Post = {
  ...fakePost,
  channelId: 'heap/~solfer-magfed/gg-',
  groupId: '~solfer-magfed/boko',
  type: 'block',
  content:
    '[{"inline":[]},{"block":{"image":{"width":1170,"alt":"heap image","src":"https://dans-gifts.s3.amazonaws.com/dans-gifts/solfer-magfed/2023.12.15..22.37.52..1fbe.76c8.b439.5810-IMG_5907.png","height":2532}}}]',
} as const;

const notebookRef: db.Post = {
  ...fakePost,
  channelId: 'diary/~solfer-magfed/bofto',
  groupId: '~solfer-magfed/boko',
  type: 'note',
  title: 'A Quote About Something',
  image:
    'https://dans-gifts.s3.amazonaws.com/dans-gifts/solfer-magfed/2023.12.7..16.54.32..7999.9999.9999.9999-IMG_FBD440716632-1.jpeg',
  content:
    '[{"block":{"header":{"content":["Whats8-"],"tag":"h1"}}},{"inline":["Ok, goodbye.",{"break":null}]}]',
};

function Wrapper({ children }: PropsWithChildren) {
  return (
    <FixtureWrapper fillWidth>
      <ScrollView>
        <View flex={1} paddingVertical={100} paddingHorizontal="$l" gap="$l">
          {children}
        </View>
      </ScrollView>
    </FixtureWrapper>
  );
}

function RefList(props: {
  isLoading: boolean;
  isError: boolean;
  errorMessage: string;
  hasData: boolean;
  onPress: () => void;
}) {
  return (
    <Wrapper>
      {[
        { post: chatRef, channelTitle: 'General' },
        { post: galleryRef, channelTitle: 'Photos' },
        { post: notebookRef },
      ].map(({ post, channelTitle }) => (
        <PostReference
          key={post.channelId}
          channelId={post.channelId}
          channelTitle={channelTitle}
          post={props.hasData ? post : null}
          {...props}
        />
      ))}
      <PostReference
        channelId={notebookRef.channelId}
        channelTitle="Weekly reading group notes and recommendations"
        post={props.hasData ? notebookRef : null}
        contentSize="$s"
        width={192}
        {...props}
      />
      <GroupReference data={props.hasData ? group : null} {...props} />
      {[tlonLocalIntros, tlonLocalBulletinBoard].map((channel) => (
        <ChannelLinkReference
          key={channel.id}
          channelId={channel.id}
          channel={props.hasData ? channel : null}
          parentGroup={props.hasData ? group : null}
          {...props}
        />
      ))}
      <ChannelLinkReference
        channelId={tlonLocalIntros.id}
        channel={props.hasData ? tlonLocalIntros : null}
        parentGroup={props.hasData ? group : null}
        contentSize="$s"
        {...props}
      />
    </Wrapper>
  );
}

export default (
  <RefList
    isLoading={false}
    isError={false}
    errorMessage={''}
    hasData={true}
    onPress={() => {}}
  />
);
