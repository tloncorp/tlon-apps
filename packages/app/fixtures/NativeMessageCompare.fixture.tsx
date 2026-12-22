import { queryClient } from '@tloncorp/shared';
import type * as db from '@tloncorp/shared/db';
import {
  appendFileUploadToPostBlob,
  appendToPostBlob,
} from '@tloncorp/shared/logic';
import { da, render } from '@urbit/aura';
import type { PropsWithChildren } from 'react';
import { useCallback, useMemo, useRef, useState } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getTokens, useThemeName } from 'tamagui';

import { ChannelDivider, ChatMessage, ScrollView, Theme, View } from '../ui';
import {
  NativeMessageList,
  type NativeMessageListHandle,
} from '../ui/components/Channel/NativeMessageList';
import {
  buildNativeAvatar,
  buildNativeMessageRows,
  createNativeMessageRowCache,
  nativeRowContactIds,
} from '../ui/components/Channel/NativeMessageList/messageRows';
import { useNativeCards } from '../ui/components/Channel/NativeMessageList/nativeCards';
import { useNativeFeedback } from '../ui/components/Channel/NativeMessageList/nativeFeedback';
import { useNativeReferences } from '../ui/components/Channel/NativeMessageList/nativeReferences';
import { useNativeRowMenu } from '../ui/components/Channel/NativeMessageList/nativeRowMenu';
import {
  type NativeRowPress,
  useNativeRowPresses,
} from '../ui/components/Channel/NativeMessageList/nativeRowPresses';
import { useNativeBrowserCards } from '../ui/components/Channel/NativeMessageList/nativeBrowserCards';
import { useNativeVoiceMemos } from '../ui/components/Channel/NativeMessageList/nativeVoiceMemos';
import { PostBlockSeparator } from '../ui/components/Channel/Scroller';
import { buildConversationRows } from '../ui/components/Channel/conversationRows';
import { getPostRowPlacement } from '../ui/components/Channel/postRowPlacement';
import { resolveContactNameProps } from '../ui/components/contactNameResolver';
import { NowPlayingProvider } from '../ui/contexts/nowPlaying';
import type { TlawnOAuthProvider } from '@tloncorp/api';
import { ChannelAction } from '@tloncorp/shared';
import { ShipProvider } from '../contexts/ship';
import { mcpProviderQueryKeys } from '../lib/mcpProviders';
import { ChannelProvider } from '../ui/contexts/channel';
import {
  A2UIDraftProvider,
  basicComponentsPost,
  choicePost,
  compactChoicePost,
  confirmationPost,
  hintedDmPost,
  hintedGroupPost,
  hintedPendingPost,
  pendingApprovalsPost,
  servicesBundledCatalog,
  servicesBundledPost,
  servicesCatalog,
  servicesPost,
  servicesStatus,
  singleChoicePost,
  smallChoicePost,
  weatherPost,
  workspaceProposalPost,
} from './A2UI.fixture';
import { ContentReferenceLoaderProvider } from '../ui/components/ContentReference/ContentReference';
import { FixtureWrapper } from './FixtureWrapper';
import { block, inline } from './contentHelpers';
import {
  createFakePost,
  group,
  groupWithNoColorOrImage,
  tlonLocalIntros,
} from './fakeData';
import {
  landscapePng,
  smallPng,
  tallPng,
  unknownPng,
} from './nativeCompareImages';

/**
 * The same messages drawn by the React rows the app uses today and by the
 * native message list, at the same place on screen, for screenshot overlays.
 */

const BASE_TIME = Date.UTC(2026, 0, 15, 15, 0, 0);

const contacts: db.Contact[] = [
  { id: '~palfun-foslup', color: '#48BC2B' },
  { id: '~sampel-palnet', nickname: 'brian', color: '#2B6EBC' },
  { id: '~zod', nickname: 'Dan', color: '#BC2B8E' },
];

type Spec = {
  author: number;
  minute: number;
  story: unknown[];
  extra?: Partial<db.Post>;
};

const text = (...inlines: unknown[]) => ({ inline: inlines });

const specs: Spec[] = [
  {
    author: 0,
    minute: 0,
    story: [text('Sounds good, see you then.')],
  },
  {
    author: 0,
    minute: 1,
    story: [
      text(
        'Some ',
        inline.bold('bold'),
        ', ',
        inline.italics('italic'),
        ', ',
        inline.strikethrough('struck'),
        ' and ',
        inline.inlineCode('inline code'),
        ' in one line.'
      ),
    ],
  },
  {
    author: 1,
    minute: 2,
    story: [
      text(
        'Here is the longer version. We looked at three ways of doing it and the second one is the only one that keeps the old clients working while the new ones roll out.'
      ),
    ],
  },
  {
    author: 1,
    minute: 3,
    story: [
      text(
        'Link: ',
        inline.link('https://tlon.io', 'tlon.io'),
        ' and a mention of ',
        inline.ship('~palfun-foslup'),
        '.'
      ),
    ],
  },
  {
    author: 2,
    minute: 4,
    story: [block.code('const value = compute(0);\nreturn value * 2;', 'ts')],
  },
  {
    author: 2,
    minute: 5,
    story: [text('Two paragraphs.'), text('The second one, after a gap.')],
  },
  {
    author: 0,
    minute: 1500,
    story: [text('Next day, first message.')],
  },
  {
    author: 0,
    minute: 1501,
    story: [text('Deleted below.')],
  },
  {
    author: 0,
    minute: 1502,
    story: [text('gone')],
    extra: { isDeleted: true },
  },
  {
    author: 1,
    minute: 1503,
    story: [text('After a deleted message.')],
  },
];

// Headers, quotes, lists, rules and big emoji.
const textBlockSpecs: Spec[] = [
  {
    author: 0,
    minute: 2200,
    story: [
      block.header('h1', 'Header one'),
      block.header('h2', 'Header two'),
      block.header('h3', 'Header three'),
      text('A paragraph after the headers.'),
    ],
  },
  {
    author: 1,
    minute: 2201,
    story: [
      text(
        inline.blockquote(
          'A quoted line that runs long enough to wrap onto a second line.'
        )
      ),
      text('And the reply under it.'),
    ],
  },
  {
    author: 2,
    minute: 2202,
    story: [
      block.list(
        'ordered',
        [],
        [{ item: ['First'] }, { item: ['Second, with ', inline.bold('bold')] }]
      ),
      block.list(
        'unordered',
        [],
        [
          { item: ['A bullet'] },
          {
            list: {
              type: 'unordered',
              items: [{ item: ['A nested bullet'] }],
              contents: ['Another bullet'],
            },
          },
        ]
      ),
      block.list(
        'tasklist',
        [],
        [
          { item: [{ task: { checked: true, content: ['Done'] } }] },
          { item: [{ task: { checked: false, content: ['Not yet'] } }] },
        ]
      ),
    ],
  },
  {
    author: 2,
    minute: 2203,
    story: [text('Above a rule.'), block.rule(), text('Below a rule.')],
  },
  { author: 0, minute: 2204, story: [text('🎉')] },
];

// Big emoji, then images: wider than the column, taller than the window's cap,
// narrower than the column, and one sent without its size.
const imageSpecs: Spec[] = [
  { author: 0, minute: 2400, story: [text('🎉')] },
  {
    author: 1,
    minute: 2401,
    story: [
      block.image({ src: landscapePng, width: 600, height: 400, alt: '' }),
      text('An image wider than the column.'),
    ],
  },
  {
    author: 2,
    minute: 2402,
    story: [block.image({ src: smallPng, width: 120, height: 80, alt: '' })],
  },
  {
    author: 2,
    minute: 2403,
    story: [block.image({ src: unknownPng, width: 0, height: 0, alt: '' })],
  },
  {
    author: 0,
    minute: 2404,
    story: [block.image({ src: tallPng, width: 300, height: 1200, alt: '' })],
  },
];

// Images that fail to load, which draw Image's fallback in their place: with
// their size given, without it, over the height cap, and narrower than the
// fallback.
const brokenPng = 'data:image/png;base64,AAAA';
// A bot's browser cards: the link it shares for a session, which chats show
// as that browser's card, a session card and a secure sign-in card.
const browserViewerUrl =
  'https://browser-session.tlon.network/s/fixture.signature';
const browserSpecs: Spec[] = [
  {
    author: 2,
    minute: 6000,
    story: [
      {
        block: {
          link: {
            url: browserViewerUrl,
            meta: { siteName: 'Browser session', title: 'Open browser' },
          },
        },
      },
    ],
  },
  {
    author: 2,
    minute: 6001,
    story: [],
    extra: {
      blob: appendToPostBlob('', {
        type: 'browser-session',
        version: 1,
        viewerUrl: browserViewerUrl,
      }),
    },
  },
  {
    author: 2,
    minute: 6002,
    story: [],
    extra: {
      blob: appendToPostBlob('', {
        type: 'browser-secure-entry',
        version: 1,
        viewerUrl: browserViewerUrl,
        presentation: { purpose: 'login', site: 'wikipedia.org' },
      }),
    },
  },
];

const brokenImageSpecs: Spec[] = [
  {
    author: 1,
    minute: 5600,
    story: [
      block.image({ src: brokenPng, width: 600, height: 400, alt: '' }),
      text('A broken image with its size.'),
    ],
  },
  {
    author: 2,
    minute: 5601,
    story: [
      block.image({ src: `${brokenPng}#a`, width: 0, height: 0, alt: '' }),
    ],
  },
  {
    author: 0,
    minute: 5602,
    story: [
      block.image({ src: `${brokenPng}#b`, width: 300, height: 1200, alt: '' }),
    ],
  },
  {
    author: 2,
    minute: 5603,
    story: [
      block.image({ src: `${brokenPng}#c`, width: 120, height: 80, alt: '' }),
    ],
  },
];

// Link previews and an attached file.
const attachmentSpecs: Spec[] = [
  {
    author: 1,
    minute: 2600,
    story: [
      {
        block: {
          link: {
            url: 'https://tlon.io/blog/native-lists',
            meta: {
              title: 'Native lists, drawn natively',
              description:
                'How the conversation list keeps your place while history loads above it.',
              siteName: 'Tlon',
              previewImageUrl: landscapePng,
            },
          },
        },
      },
    ],
  },
  {
    author: 2,
    minute: 2601,
    story: [
      {
        block: {
          link: {
            url: 'https://example.com/a/page',
            meta: { title: 'A page with no picture' },
          },
        },
      },
    ],
  },
  {
    author: 0,
    minute: 2602,
    story: [text('The notes from the call.')],
    extra: {
      blob: appendFileUploadToPostBlob('', {
        fileUri: 'https://example.com/notes.pdf',
        name: 'Call notes, December.pdf',
        mimeType: 'application/pdf',
        size: 248_000,
      }),
    },
  },
];

// Voice memos and videos.
const mediaSpecs: Spec[] = [
  {
    author: 0,
    minute: 2800,
    story: [],
    extra: {
      blob: appendToPostBlob('', {
        type: 'voicememo',
        version: 1,
        fileUri: 'https://example.com/memo.m4a',
        size: 123456,
        duration: 75,
        waveformPreview: [
          0.2, 0.5, 0.9, 0.4, 0.7, 1, 0.3, 0.6, 0.8, 0.2, 0.5, 0.9, 0.4, 0.3,
          0.6, 0.7, 0.2, 0.8, 0.5, 0.4,
        ],
        transcription:
          'Picking up where we left off: the list now keeps its place when history loads.',
      }),
    },
  },
  {
    author: 1,
    minute: 2801,
    story: [],
    extra: {
      blob: appendToPostBlob('', {
        type: 'voicememo',
        version: 1,
        fileUri: 'https://example.com/memo2.m4a',
        size: 1234,
        duration: 8,
      }),
    },
  },
  {
    author: 2,
    minute: 2802,
    story: [],
    extra: {
      blob: appendToPostBlob('', {
        type: 'video',
        version: 1,
        fileUri: 'https://example.com/clip.mp4',
        name: 'clip.mp4',
        size: 1_000_000,
        width: 600,
        height: 400,
        duration: 83,
        posterUri: landscapePng,
      }),
    },
  },
  {
    author: 0,
    minute: 2803,
    story: [
      block.image({
        src: 'https://example.com/recording.mov',
        width: 0,
        height: 0,
        alt: 'recording.mov',
      }),
    ],
  },
];

// The post the quotes below refer to, and a channel it lives in.
const QUOTED_CHANNEL = 'chat/~sampel-palnet/general';
const quotedPost = makePost({
  author: 1,
  minute: 2950,
  story: [
    text('The original message, ', inline.bold('quoted'), ' below.'),
    text('With a second paragraph.'),
  ],
});
const MISSING_POST_ID = '170.141.184.507.000.000.000.000';
const quotedImagePost = makePost({
  author: 0,
  minute: 2960,
  story: [
    block.image({ src: tallPng, width: 300, height: 1200, alt: '' }),
    text('A tall picture.'),
  ],
});

const cite = (postId: string) => ({
  block: { cite: { chan: { nest: QUOTED_CHANNEL, where: `/msg/${postId}` } } },
});

// Quoted posts.
const referenceSpecs: Spec[] = [
  {
    author: 0,
    minute: 3000,
    story: [cite(quotedPost.id), text('Look at this.')],
  },
  { author: 2, minute: 3001, story: [cite(MISSING_POST_ID)] },
  { author: 1, minute: 3002, story: [cite(quotedImagePost.id)] },
];

// Workspaces and channels the Cosmos database is seeded with.
const groupCite = (groupId: string) => ({
  block: { cite: { group: groupId } },
});
const channelCite = (nest: string) => ({
  block: { cite: { chan: { nest, where: '/' } } },
});

const groupSpecs: Spec[] = [
  { author: 0, minute: 3200, story: [groupCite(group.id)] },
  { author: 1, minute: 3201, story: [groupCite(groupWithNoColorOrImage.id)] },
  { author: 2, minute: 3202, story: [channelCite(tlonLocalIntros.id)] },
];

// A notebook post and a note, quoted, and an app reference.
const NOTEBOOK_CHANNEL = 'diary/~sampel-palnet/journal';
const notebookPost = createFakePost(
  'note',
  JSON.stringify([
    text(
      'A notebook post long enough to wrap. It goes on for a while, so the quote has to cut it off after six lines of body text, which is what develop does with notebook posts it quotes. Here is one more sentence to be sure, and then another, so the last line ends in an ellipsis.'
    ),
  ]),
  undefined,
  {
    id: render('ud', da.fromUnix(BASE_TIME - 86_400_000)),
    authorId: contacts[1].id,
    author: contacts[1],
    channelId: NOTEBOOK_CHANNEL,
    title: 'A notebook post',
  }
);
const NOTES_CHANNEL = 'notes/~sampel-palnet/handbook';
const NOTE_ID = '12';
const LONG_NOTE_ID = '13';
const CODE_NOTE_ID = '14';

const notebookSpecs: Spec[] = [
  {
    author: 0,
    minute: 3400,
    story: [
      {
        block: {
          cite: {
            chan: { nest: NOTEBOOK_CHANNEL, where: `/note/${notebookPost.id}` },
          },
        },
      },
    ],
  },
  {
    author: 1,
    minute: 3401,
    story: [
      {
        block: {
          cite: { chan: { nest: NOTES_CHANNEL, where: `/note/${NOTE_ID}` } },
        },
      },
    ],
  },
  {
    author: 2,
    minute: 3402,
    story: [
      { block: { cite: { desk: { flag: '~zod/diary', where: '~zod' } } } },
    ],
  },
];

// Notes cut off by the card's height: in a paragraph, and in a code block.
const longNoteSpecs: Spec[] = [LONG_NOTE_ID, CODE_NOTE_ID].map(
  (noteId, index) => ({
    author: index,
    minute: 3600 + index,
    story: [
      {
        block: {
          cite: { chan: { nest: NOTES_CHANNEL, where: `/note/${noteId}` } },
        },
      },
    ],
  })
);

// Quoted gallery posts: an image post shows only its images; a text post
// shows its blocks.
const GALLERY_CHANNEL = 'heap/~sampel-palnet/pics';
const galleryPost = (minutesAgo: number, story: unknown[]) =>
  createFakePost('block', JSON.stringify(story), undefined, {
    id: render('ud', da.fromUnix(BASE_TIME - minutesAgo * 60_000)),
    authorId: contacts[2].id,
    author: contacts[2],
    channelId: GALLERY_CHANNEL,
  });
const galleryImagePost = galleryPost(30, [
  block.image({ src: landscapePng, width: 600, height: 400, alt: '' }),
  text('A caption, left out of the quote.'),
]);
const galleryTextPost = galleryPost(20, [
  text('A gallery post that is only text.'),
]);
const galleryCite = (postId: string) => ({
  block: {
    cite: { chan: { nest: GALLERY_CHANNEL, where: `/curio/${postId}` } },
  },
});

const gallerySpecs: Spec[] = [
  { author: 0, minute: 3600, story: [galleryCite(galleryImagePost.id)] },
  { author: 1, minute: 3601, story: [galleryCite(galleryTextPost.id)] },
];

// Tables arrive as Markdown in a paragraph.
const markdownTable = (...lines: string[]) =>
  text(...lines.flatMap((line, i) => (i ? [{ break: null }, line] : [line])));

const tableSpecs: Spec[] = [
  {
    author: 0,
    minute: 3800,
    story: [
      markdownTable(
        '| Item | Owner | Due |',
        '| :--- | :---: | ---: |',
        '| Ship it | Dan | Friday |',
        '| **Review** | Brian | Monday |'
      ),
    ],
  },
  {
    author: 1,
    minute: 3801,
    story: [
      markdownTable(
        '| Area | What changed | Why it matters | Status |',
        '| --- | --- | --- | --- |',
        '| Lists | The conversation list is drawn natively from now on | Scrolling keeps its place | Done |',
        '| Rows | Every message row is drawn in one pass | Fewer views per row | In review |'
      ),
    ],
  },
];

const reaction = (contactId: string, value: string) => ({
  contactId,
  postId: '',
  value,
});

// Reactions, replies, edits, delivery and moderation: the rows under a message.
const auxiliarySpecs: Spec[] = [
  {
    author: 0,
    minute: 2000,
    story: [text('Reactions, one of them mine.')],
    extra: {
      reactions: [
        reaction('~sampel-palnet', '❤️'),
        reaction('~zod', '❤️'),
        reaction('~sampel-palnet', '👍'),
      ],
    },
  },
  {
    author: 1,
    minute: 2001,
    story: [text('A message with replies.')],
    extra: {
      replyCount: 3,
      replyContactIds: ['~palfun-foslup', '~zod'],
      replyTime: BASE_TIME + 2003 * 60_000,
    },
  },
  {
    author: 1,
    minute: 2002,
    story: [text('Edited, without an author line.')],
    extra: { isEdited: true },
  },
  {
    author: 2,
    minute: 2003,
    story: [text('Edited, with an author line.')],
    extra: { isEdited: true },
  },
  {
    author: 2,
    minute: 2004,
    story: [text('Sent, waiting for the ship.')],
    extra: { deliveryStatus: 'pending' },
  },
  {
    author: 0,
    minute: 2005,
    story: [text('Hidden')],
    extra: { hidden: true },
  },
];

function makePost(spec: Spec): db.Post {
  const sentAt = BASE_TIME + spec.minute * 60_000;
  const author = contacts[spec.author];
  return createFakePost('chat', JSON.stringify(spec.story), undefined, {
    id: render('ud', da.fromUnix(sentAt)),
    authorId: author.id,
    author,
    sentAt,
    receivedAt: sentAt,
    reactions: [],
    replyCount: 0,
    replyTime: null,
    replyContactIds: [],
    ...spec.extra,
  });
}

// Below each screen's messages, so neither list is shorter than the screen
// (the native one would then sit against the bottom, as a short chat does).
const filler = (minute: number): Spec[] =>
  Array.from({ length: 6 }, (_, i) => ({
    author: i % 3,
    minute: minute + i,
    story: [text('Filler below the compared messages.')],
  }));

/** Each screen's messages fit on one phone screen, for a single capture. */
const screens: {
  posts: db.Post[];
  firstUnreadId?: string;
  unreadCount?: number;
  /** The service catalog and grants never arrive. */
  servicesLoading?: true;
  /** The services offered, in place of the usual catalog. */
  catalog?: TlawnOAuthProvider[];
  /** The message drawn highlighted, as one jumped to is. */
  highlightId?: string;
}[] = [
  {
    posts: [...specs.slice(0, 6), ...filler(10)].map(makePost),
    firstUnreadId: makePost(specs[3]).id,
    unreadCount: 7,
  },
  { posts: [...specs.slice(5), ...filler(1600)].map(makePost) },
  { posts: [...auxiliarySpecs, ...filler(2100)].map(makePost) },
  { posts: [...textBlockSpecs, ...filler(2300)].map(makePost) },
  { posts: [...imageSpecs, ...filler(2500)].map(makePost) },
  { posts: [...attachmentSpecs, ...filler(2700)].map(makePost) },
  { posts: [...mediaSpecs, ...filler(2900)].map(makePost) },
  { posts: [...referenceSpecs, ...filler(3100)].map(makePost) },
  { posts: [...groupSpecs, ...filler(3300)].map(makePost) },
  { posts: [...notebookSpecs, ...filler(3500)].map(makePost) },
  { posts: [...gallerySpecs, ...filler(3700)].map(makePost) },
  { posts: [...tableSpecs, ...filler(3900)].map(makePost) },
  // Bot cards, from the A2UI fixture (a DM, where cards may always act).
  { posts: [confirmationPost, ...filler(4100).map(makePost)] },
  { posts: [weatherPost, ...filler(4200).map(makePost)] },
  { posts: [basicComponentsPost, ...filler(4300).map(makePost)] },
  { posts: [pendingApprovalsPost, ...filler(4400).map(makePost)] },
  { posts: [hintedDmPost, ...filler(4500).map(makePost)] },
  { posts: [hintedGroupPost, ...filler(4600).map(makePost)] },
  { posts: [hintedPendingPost, ...filler(4700).map(makePost)] },
  { posts: [workspaceProposalPost, ...filler(4800).map(makePost)] },
  { posts: [choicePost, ...filler(4900).map(makePost)] },
  { posts: [singleChoicePost, ...filler(5000).map(makePost)] },
  { posts: [compactChoicePost, ...filler(5100).map(makePost)] },
  { posts: [smallChoicePost, ...filler(5200).map(makePost)] },
  { posts: [servicesPost, ...filler(5300).map(makePost)] },
  {
    posts: [servicesPost, ...filler(5400).map(makePost)],
    servicesLoading: true,
  },
  {
    posts: [servicesBundledPost, ...filler(5500).map(makePost)],
    catalog: servicesBundledCatalog,
  },
  { posts: [...brokenImageSpecs, ...filler(5700)].map(makePost) },
  // A message jumped to, drawn highlighted for its first three seconds.
  {
    posts: [...specs.slice(0, 6), ...filler(5900)].map(makePost),
    highlightId: makePost(specs[2]).id,
  },
  { posts: [...browserSpecs, ...filler(6100)].map(makePost) },
  { posts: [...longNoteSpecs, ...filler(6300)].map(makePost) },
];

// What the references resolve to, for both renderers: develop's read React
// Query's cache, and the native ones run the same hooks. Seeded as a screen
// mounts, since unobserved queries are dropped after a few minutes.
// Leaves both service queries fetching for good: the menu's loading state.
function holdServicesLoading() {
  for (const queryKey of [
    mcpProviderQueryKeys.providers,
    mcpProviderQueryKeys.status('~zod'),
  ]) {
    queryClient.removeQueries({ queryKey, exact: true });
    void queryClient.prefetchQuery({
      queryKey,
      queryFn: () => new Promise<never>(() => {}),
    });
  }
}

function seedReferences(catalog = servicesCatalog) {
  // Dated ahead, so neither renderer goes to the network for them.
  const fresh = { updatedAt: Date.now() + 365 * 86_400_000 };
  queryClient.setQueryData(mcpProviderQueryKeys.providers, catalog, fresh);
  queryClient.setQueryData(
    mcpProviderQueryKeys.status('~zod'),
    servicesStatus,
    fresh
  );
  queryClient.setQueryData(
    ['post', quotedPost.id, 'reference'],
    quotedPost,
    fresh
  );
  queryClient.setQueryData(['post', MISSING_POST_ID, 'reference'], null, fresh);
  queryClient.setQueryData(
    ['post', quotedImagePost.id, 'reference'],
    quotedImagePost,
    fresh
  );
  for (const post of [galleryImagePost, galleryTextPost]) {
    queryClient.setQueryData(['post', post.id, 'reference'], post, fresh);
  }
  // useGroupPreview fetches a preview while the local group loads, and offline
  // that fails and shows an error under the group; key as it keys them (its
  // dependency set hashes as {}).
  for (const seeded of [group, groupWithNoColorOrImage]) {
    queryClient.setQueryData([['groupPreview', seeded.id], {}], seeded, fresh);
  }
  queryClient.setQueryData(
    ['post', notebookPost.id, 'reference'],
    notebookPost,
    fresh
  );
  const paragraph =
    'Everything a new teammate needs in their **first week**, from accounts to the people to meet. ';
  for (const [id, title, snippet] of [
    [NOTE_ID, 'Onboarding checklist', `# Onboarding checklist\n\n${paragraph}`],
    [LONG_NOTE_ID, 'A long note', paragraph.repeat(4)],
    [
      CODE_NOTE_ID,
      'A note with code',
      `> ${paragraph}\n\n\`\`\`\nsources -> [1 raw log] -> [2 derived memory] -> [3 broker]\nsecond line\nthird line\nfourth line\n\`\`\``,
    ],
  ]) {
    queryClient.setQueryData(
      ['noteReference', NOTES_CHANNEL, id],
      {
        host: '~sampel-palnet',
        flagName: 'handbook',
        id: Number(id),
        title,
        snippet,
        author: contacts[2].id,
        updatedAt: BASE_TIME,
        notebookTitle: 'Handbook',
      },
      fresh
    );
  }
}

// The bot cards' authors too, so both renderers name them alike.
const fixtureContacts = [
  ...contacts,
  ...[
    confirmationPost,
    weatherPost,
    basicComponentsPost,
    pendingApprovalsPost,
    hintedDmPost,
    hintedGroupPost,
    hintedPendingPost,
    workspaceProposalPost,
    choicePost,
    singleChoicePost,
    compactChoicePost,
    smallChoicePost,
    servicesPost,
    servicesBundledPost,
  ]
    .flatMap((post) => post.author ?? [])
    .filter((author, i, all) => all.findIndex((a) => a.id === author.id) === i),
];

// Chat messages read the current user, so the fixture signs in as a fixture
// ship, as the A2UI fixtures do.
function CompareWrapper({
  children,
  dark = false,
  servicesLoading = false,
  catalog,
}: PropsWithChildren<{
  dark?: boolean;
  servicesLoading?: boolean;
  catalog?: TlawnOAuthProvider[];
}>) {
  useState(() => {
    seedReferences(catalog);
    if (servicesLoading) holdServicesLoading();
  });
  return (
    <ShipProvider
      initialShipInfo={{
        authType: 'hosted',
        ship: 'zod',
        shipUrl: 'https://zod.test',
        authCookie: 'fixture',
        needsSplashSequence: false,
      }}
    >
      <FixtureWrapper fillWidth fillHeight contacts={fixtureContacts}>
        <Theme name={dark ? 'dark' : 'light'}>
          <View flex={1} backgroundColor="$background">
            <ChannelProvider value={{ channel: tlonLocalIntros }}>
              <A2UIDraftProvider>
                <NowPlayingProvider>{children}</NowPlayingProvider>
              </A2UIDraftProvider>
            </ChannelProvider>
          </View>
        </Theme>
      </FixtureWrapper>
    </ShipProvider>
  );
}

function recordPress(...values: (string | undefined)[]) {
  const global = globalThis as { __nativePresses?: string[] };
  (global.__nativePresses ??= []).push(values.join(' '));
}

function useTopInset() {
  return useSafeAreaInsets().top + 8;
}

function ReactRows({ screen }: { screen: number }) {
  const top = useTopInset();
  const { posts, firstUnreadId, unreadCount, highlightId } = screens[screen];
  const rows = buildConversationRows({ posts, heldBack: null, firstUnreadId });
  return (
    <ScrollView
      flex={1}
      contentContainerStyle={{
        paddingTop: top,
        paddingHorizontal: getTokens().space.m.val,
      }}
    >
      {rows.map((row) => {
        if (row.kind !== 'post') return null;
        const { post, opensDay } = row;
        const placement = getPostRowPlacement(row, { firstUnreadId });
        // As Scroller's ScrollerItem lays a row out.
        const divider = row.opensUnread ? (
          <ChannelDivider
            post={post}
            unreadCount={unreadCount ?? 0}
            isFirstPostOfDay={opensDay}
          />
        ) : opensDay ? (
          <ChannelDivider unreadCount={0} post={post} />
        ) : null;
        return (
          <View key={post.id} width="100%">
            {placement.isFirstPostOfBlock && <PostBlockSeparator />}
            {divider}
            {divider && <PostBlockSeparator />}
            <ContentReferenceLoaderProvider>
              <ChatMessage
                post={post}
                showAuthor={placement.showAuthor}
                showReplies
                isHighlighted={post.id === highlightId}
              />
            </ContentReferenceLoaderProvider>
          </View>
        );
      })}
    </ScrollView>
  );
}

function NativeRows({ screen }: { screen: number }) {
  const top = useTopInset();
  const { posts, firstUnreadId, unreadCount, highlightId } = screens[screen];
  const highlightKeys = useMemo(
    () => (highlightId ? [highlightId] : []),
    [highlightId]
  );
  // The fixture's people, and the authors the A2UI posts carry.
  const contactsById = useMemo(
    () =>
      new Map(
        [...contacts, ...posts.flatMap((post) => post.author ?? [])].map(
          (c) => [c.id, c]
        )
      ),
    [posts]
  );
  const resolveName = useCallback(
    (contactId: string, contact?: db.Contact | null) =>
      resolveContactNameProps({
        contact: contact ?? contactsById.get(contactId),
        contactId,
        calmDisableNicknames: false,
      }).children,
    [contactsById]
  );
  const { lookupReference, resolvers, pressReference } = useNativeReferences();
  const { lookupCards, controllers, pressCard } = useNativeCards(posts);
  const {
    lookupFeedback,
    controllers: feedbackControllers,
    pressFeedback,
  } = useNativeFeedback(posts, '~zod');
  const [revealed, setRevealed] = useState<ReadonlySet<string>>(new Set());
  const isRevealed = useCallback(
    (postId: string) => revealed.has(postId),
    [revealed]
  );
  const listRef = useRef<NativeMessageListHandle>(null);
  const {
    requestMenu,
    selectMenu,
    controller: menuController,
  } = useNativeRowMenu({
    posts,
    listRef,
    postActionIds: ChannelAction.channelActionIdsFor({
      channel: tlonLocalIntros,
      canWrite: true,
    }),
    canReact: true,
    onLongPressPost: (post) => recordPress('hold', post.id),
    onReply: (post) => recordPress('reply', post.id),
    onEdit: (post) => recordPress('edit', post.id),
    onViewReactions: (post) => recordPress('viewReactions', post.id),
    onShowEmojiPicker: (post) => recordPress('emojiPicker', post.id),
  });
  const { playback, pressVoiceMemo, scrubVoiceMemo } = useNativeVoiceMemos();
  const handlePress = useNativeRowPresses({
    posts,
    currentUserId: '~zod',
    canReact: true,
    onPressImage: (post, uri) => recordPress('image', post.id, uri),
    onPressVideo: (post, src) => recordPress('video', post.id, src),
    onPressReplies: (post) => recordPress('replies', post.id),
    onPressRetry: async (post) => recordPress('retry', post.id),
    onReveal: (postId) =>
      setRevealed((previous) => new Set(previous).add(postId)),
    pressReference: (key) => {
      recordPress('ref', key);
      pressReference(key);
    },
    pressFeedback,
    pressVoiceMemo,
  });
  // Every press is recorded for checks from the debugger; links are only
  // recorded, so a check does not open Safari.
  const pressControl = useCallback(
    (press: NativeRowPress) => {
      recordPress(press.control, press.postId, press.id);
      if (press.control === 'open' && press.id.startsWith('url\u001f')) return;
      handlePress(press);
    },
    [handlePress]
  );
  const [cache] = useState(createNativeMessageRowCache);
  const rows = useMemo(
    () =>
      buildNativeMessageRows(
        buildConversationRows({ posts, heldBack: null, firstUnreadId }),
        {
          firstUnreadId,
          unreadCount,
          resolveName,
          currentUserId: '~zod',
          lookupReference,
          lookupCards,
          lookupFeedback,
          isRevealed,
          cache,
        }
      ),
    [
      posts,
      firstUnreadId,
      unreadCount,
      resolveName,
      lookupReference,
      lookupCards,
      lookupFeedback,
      isRevealed,
      cache,
    ]
  );
  const themeName = useThemeName();
  const avatars = useMemo(
    () =>
      Object.fromEntries(
        [...nativeRowContactIds(rows)].map((id) => [
          id,
          buildNativeAvatar(id, contactsById.get(id), {
            themeName,
            disableAvatars: false,
          }),
        ])
      ),
    [rows, contactsById, themeName]
  );
  // Shown once every card has reported, so the comparison opens on the
  // cards rather than on the rows they grow.
  const cardsReady = posts.every((post) => !post.blob || lookupCards(post));
  const hostedBlocks = useNativeBrowserCards(rows, posts);
  return (
    <>
      {resolvers}
      {controllers}
      {feedbackControllers}
      {menuController}
      {cardsReady ? (
        <NativeMessageList
          rows={rows}
          avatars={avatars}
          topInset={top}
          bottomInset={0}
          initialAnchor={{ key: posts[0].id, position: 'top' }}
          highlightKeys={highlightKeys}
          hostedBlocks={hostedBlocks}
          onPressCard={pressCard}
          ref={listRef}
          onPressControl={pressControl}
          voiceMemo={playback}
          onScrubVoiceMemo={(scrub) => {
            recordPress('scrub', scrub.phase, scrub.fraction.toFixed(2));
            scrubVoiceMemo(scrub);
          }}
          onLongPressRow={requestMenu}
          onMenuSelect={(postId, selection) => {
            recordPress('menu', postId, selection.kind, selection.value);
            selectMenu(postId, selection);
          }}
        />
      ) : null}
    </>
  );
}

function ReactFixture({ screen, dark }: { screen: number; dark?: boolean }) {
  return (
    <CompareWrapper
      dark={dark}
      servicesLoading={screens[screen].servicesLoading}
      catalog={screens[screen].catalog}
    >
      <ReactRows screen={screen} />
    </CompareWrapper>
  );
}

function NativeFixture({ screen, dark }: { screen: number; dark?: boolean }) {
  return (
    <CompareWrapper
      dark={dark}
      servicesLoading={screens[screen].servicesLoading}
      catalog={screens[screen].catalog}
    >
      <NativeRows screen={screen} />
    </CompareWrapper>
  );
}

export default Object.fromEntries(
  screens.flatMap((_, screen) =>
    [false, true].flatMap((dark) => {
      const suffix = `${screen + 1}${dark ? 'Dark' : ''}`;
      return [
        [
          `react${suffix}`,
          <ReactFixture key="r" screen={screen} dark={dark} />,
        ],
        [
          `native${suffix}`,
          <NativeFixture key="n" screen={screen} dark={dark} />,
        ],
      ];
    })
  )
);
