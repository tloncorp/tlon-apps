import type * as db from '@tloncorp/shared/db';
import { da, render } from '@urbit/aura';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { KeyboardStickyView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useThemeName } from 'tamagui';

import {
  NativeMessageList,
  type NativeMessageListHandle,
  type NativeMessageListLayoutReport,
} from '../ui/components/Channel/NativeMessageList';
import {
  buildNativeAvatar,
  buildNativeMessageRows,
  createNativeMessageRowCache,
} from '../ui/components/Channel/NativeMessageList/messageRows';
import { buildConversationRows } from '../ui/components/Channel/conversationRows';
import { getHeldBackPost } from '../ui/components/Channel/postRowPlacement';
import { resolveContactNameProps } from '../ui/components/contactNameResolver';
import { FixtureWrapper } from './FixtureWrapper';
import {
  createCodeContent,
  createFakePost,
  createImageContent,
  createSimpleContent,
  initialContacts,
} from './fakeData';

const BASE_TIME = Date.UTC(2026, 0, 15, 15, 0, 0);
const POST_INTERVAL_MS = 45_000;
const PAGE_SIZE = 40;
const OLDEST_POST = -1200;
const ME = '~zod';

const sentences = [
  'Sounds good.',
  'Can you send the link when you get a chance?',
  'I pushed the change, it should be live after the next deploy.',
  'The meeting moved to Thursday because half the team is travelling this week, so we will pick it up then.',
  'Here is the longer version. We looked at three ways of doing it and the second one is the only one that keeps the old clients working while the new ones roll out, so that is the one we picked.',
];

function seeded(seed: number) {
  let value = Math.abs(seed * 9301 + 49297) % 233280;
  return () => {
    value = (value * 9301 + 49297) % 233280;
    return value / 233280;
  };
}

// An image whose size the post doesn't give, so the list learns it only once
// the image loads.
function unsizedImageContent(seed: string) {
  return JSON.stringify([
    {
      block: {
        image: {
          src: `https://picsum.photos/seed/${seed}/600/900`,
          height: 0,
          width: 0,
        },
      },
    },
  ]);
}

// A camera-sized photo, far larger than it is shown.
function photoContent(seed: string) {
  return JSON.stringify([
    {
      block: {
        image: {
          src: `https://picsum.photos/seed/${seed}/3000/2000`,
          height: 2000,
          width: 3000,
        },
      },
    },
  ]);
}

// Every other post is one of these: the content most likely to load late, to
// change size, or to be slow to draw.
function richContent(postNumber: number) {
  const seed = `rich-${postNumber}`;
  switch (Math.abs(postNumber) % 10) {
    case 1:
      return photoContent(seed);
    case 3:
      return unsizedImageContent(seed);
    case 5:
      return JSON.stringify([
        {
          block: {
            link: {
              url: `https://example.com/${seed}`,
              meta: {
                siteName: 'Example',
                title: 'A page with a picture',
                description: sentences[3],
                previewImageUrl: `https://picsum.photos/seed/${seed}/1200/600`,
              },
            },
          },
        },
      ]);
    case 7:
      return JSON.stringify([
        {
          block: {
            image: {
              src: `https://upload.wikimedia.org/wikipedia/commons/2/2c/Rotating_earth_%28large%29.gif`,
              height: 400,
              width: 400,
            },
          },
        },
      ]);
    case 9:
      return JSON.stringify([
        ...JSON.parse(createSimpleContent(sentences[1])),
        ...JSON.parse(photoContent(seed)),
        ...JSON.parse(createCodeContent('const value = compute(0);')),
      ]);
    default:
      return contentFor(postNumber);
  }
}

function contentFor(postNumber: number, grown = false) {
  const random = seeded(postNumber);
  if (grown) {
    return createSimpleContent(sentences.slice(2).join(' ').repeat(2));
  }
  const roll = random();
  if (roll < 0.55) {
    return createSimpleContent(sentences[Math.floor(random() * 3)]);
  }
  if (roll < 0.85) {
    return createSimpleContent(sentences[3 + Math.floor(random() * 2)]);
  }
  if (roll < 0.93) {
    return createCodeContent(
      Array.from(
        { length: 2 + Math.floor(random() * 6) },
        (_, line) => `const value${line} = compute(${line});`
      ).join('\n')
    );
  }
  return createImageContent(
    `https://picsum.photos/seed/native-${postNumber}/536/350`
  );
}

function authorFor(postNumber: number, mine: boolean) {
  if (mine) {
    return initialContacts.find((c) => c.id === ME) ?? initialContacts[0];
  }
  const run = Math.floor(postNumber / 3);
  const index = Math.floor(seeded(run)() * initialContacts.length);
  return initialContacts[index % initialContacts.length];
}

function makePost(
  postNumber: number,
  { mine = false, grown = false, rich = false } = {}
): db.Post {
  const sentAt = BASE_TIME + postNumber * POST_INTERVAL_MS;
  const author = authorFor(postNumber, mine);
  const content =
    rich && !grown ? richContent(postNumber) : contentFor(postNumber, grown);
  return createFakePost('chat', content, undefined, {
    id: render('ud', da.fromUnix(sentAt)),
    authorId: author.id,
    author,
    sentAt,
    receivedAt: sentAt,
    reactions: [],
    replyCount: 0,
    replyTime: null,
    replyContactIds: [],
  });
}

function range(first: number, last: number, rich = false) {
  const posts: db.Post[] = [];
  for (let n = first; n <= last; n++) {
    posts.push(makePost(n, { rich }));
  }
  return posts;
}

type Preset = {
  first: number;
  last: number;
  /** The newest post, when the list opens before it. */
  newest?: number;
  firstUnread?: number;
  linked?: number;
  /** Photos, GIFs and link previews in every other post. */
  rich?: boolean;
  pageDelayMs: number;
};

function numberOfPost(post: db.Post | undefined) {
  return Math.round(
    ((post?.sentAt ?? BASE_TIME) - BASE_TIME) / POST_INTERVAL_MS
  );
}

function Lab({ preset }: { preset: Preset }) {
  const insets = useSafeAreaInsets();
  const listRef = useRef<NativeMessageListHandle>(null);
  const [posts, setPosts] = useState(() =>
    range(preset.first, preset.last, preset.rich)
  );
  const postsRef = useRef(posts);
  postsRef.current = posts;
  const [grown, setGrown] = useState<Set<string>>(() => new Set());
  const [unsized, setUnsized] = useState<Map<string, string>>(() => new Map());
  const [photos, setPhotos] = useState<Map<string, string>>(() => new Map());
  const [composerHeight, setComposerHeight] = useState(0);
  const [composerExtra, setComposerExtra] = useState(0);
  const [footerHeight, setFooterHeight] = useState(0);
  const [reports, setReports] = useState<NativeMessageListLayoutReport[]>([]);
  const [shifts, setShifts] = useState(0);
  const visibleRef = useRef<{ firstKey: string; lastKey: string } | null>(null);
  const loadingOlder = useRef(false);
  const loadingNewer = useRef(false);
  const newest = useRef(preset.newest ?? preset.last);
  const nextNumber = useRef((preset.newest ?? preset.last) + 1);

  const firstUnreadId =
    preset.firstUnread != null ? makePost(preset.firstUnread).id : null;
  const [wentToNewest, setWentToNewest] = useState(false);
  const anchorKey = wentToNewest
    ? null
    : preset.linked != null
      ? makePost(preset.linked).id
      : firstUnreadId;
  const unreadCount =
    preset.firstUnread != null ? preset.last - preset.firstUnread + 1 : 0;

  const contactsById = useMemo(
    () => new Map(initialContacts.map((c) => [c.id, c])),
    []
  );

  const themeName = useThemeName();
  const avatars = useMemo(
    () =>
      Object.fromEntries(
        initialContacts.map((contact) => [
          contact.id,
          buildNativeAvatar(contact.id, contact, {
            themeName,
            disableAvatars: false,
          }),
        ])
      ),
    [themeName]
  );

  const [rowCache] = useState(createNativeMessageRowCache);
  const resolveName = useCallback(
    (contactId: string, contact?: db.Contact | null) =>
      resolveContactNameProps({
        contact: contact ?? contactsById.get(contactId),
        contactId,
        calmDisableNicknames: false,
      }).children,
    [contactsById]
  );
  const shownPosts = useMemo(
    () =>
      posts.map((post) => {
        const seed = unsized.get(post.id);
        if (seed) return { ...post, content: unsizedImageContent(seed) };
        const photo = photos.get(post.id);
        if (photo) return { ...post, content: photoContent(photo) };
        return grown.has(post.id)
          ? { ...post, content: contentFor(0, true) }
          : post;
      }),
    [posts, grown, unsized, photos]
  );
  const rows = useMemo(() => {
    const heldBack = getHeldBackPost({
      posts: shownPosts,
      hasOlderPosts: numberOfPost(shownPosts[0]) > OLDEST_POST,
      anchorPostId: anchorKey,
      firstUnreadId,
    });
    return buildNativeMessageRows(
      buildConversationRows({
        posts: heldBack ? shownPosts.slice(1) : shownPosts,
        heldBack,
        firstUnreadId,
      }),
      {
        firstUnreadId,
        unreadCount,
        anchorPostId: anchorKey,
        resolveName,
        currentUserId: ME,
        cache: rowCache,
      }
    );
  }, [
    shownPosts,
    firstUnreadId,
    unreadCount,
    anchorKey,
    resolveName,
    rowCache,
  ]);

  const initialAnchor = useMemo(
    () =>
      anchorKey
        ? ({
            key: anchorKey,
            position: preset.linked != null ? 'center' : 'top',
          } as const)
        : null,
    [anchorKey, preset.linked]
  );

  const loadOlder = useCallback(() => {
    const oldest = numberOfPost(postsRef.current[0]);
    if (loadingOlder.current || oldest <= OLDEST_POST) return;
    loadingOlder.current = true;
    setTimeout(() => {
      loadingOlder.current = false;
      setPosts((latest) => [
        ...range(
          Math.max(OLDEST_POST, oldest - PAGE_SIZE),
          oldest - 1,
          preset.rich
        ),
        ...latest,
      ]);
    }, preset.pageDelayMs);
  }, [preset.pageDelayMs, preset.rich]);

  const loadNewer = useCallback(() => {
    const last = numberOfPost(postsRef.current[postsRef.current.length - 1]);
    if (loadingNewer.current || last >= newest.current) return;
    loadingNewer.current = true;
    setTimeout(() => {
      loadingNewer.current = false;
      setPosts((latest) => [
        ...latest,
        ...range(last + 1, Math.min(newest.current, last + PAGE_SIZE)),
      ]);
    }, preset.pageDelayMs);
  }, [preset.pageDelayMs]);

  const append = useCallback((count: number, mine = false) => {
    const added: db.Post[] = [];
    for (let i = 0; i < count; i++) {
      added.push(makePost(nextNumber.current++, { mine }));
    }
    setPosts((current) => [...current, ...added]);
    if (mine) {
      // The send lands in the same commit; scroll after it has been applied.
      requestAnimationFrame(() => listRef.current?.scrollToEnd(true));
    }
  }, []);

  // Grows a row above the one at the top of the screen, as a quote or link
  // preview does when it finishes loading.
  const growAbove = useCallback(() => {
    const current = postsRef.current;
    const index = current.findIndex(
      (post) => post.id === visibleRef.current?.firstKey
    );
    const target = current[Math.max(0, index - 2)];
    if (target) {
      setGrown((set) => new Set(set).add(target.id));
    }
  }, []);

  // Picks a post relative to the first one on screen: negative is above it.
  const postNear = useCallback((delta: number) => {
    const current = postsRef.current;
    const index = current.findIndex(
      (post) => post.id === visibleRef.current?.firstKey
    );
    return current[Math.min(current.length - 1, Math.max(0, index + delta))];
  }, []);

  // Driven from the debugger: globalThis.__nativeLab.
  useEffect(() => {
    const actions: Record<string, (...args: never[]) => void> = {
      append: (count = 1, mine = false) => append(count, mine),
      grow: (delta = -2) => {
        const target = postNear(delta);
        if (target) setGrown((set) => new Set(set).add(target.id));
      },
      unsizedImage: (delta = -2) => {
        const target = postNear(delta);
        if (target) {
          setUnsized((map) =>
            new Map(map).set(target.id, `${target.id}-${Date.now()}`)
          );
        }
      },
      // Turns every other loaded post into a large photo.
      photos: () => {
        const seed = Date.now();
        setPhotos(
          new Map(
            postsRef.current
              .filter((_, index) => index % 2 === 0)
              .map((post, index) => [post.id, `big-${seed}-${index}`])
          )
        );
      },
      remove: (delta = -2) => {
        const target = postNear(delta);
        if (target) {
          setPosts((current) => current.filter((p) => p.id !== target.id));
        }
      },
      prepend: (count = PAGE_SIZE) => {
        const oldest = numberOfPost(postsRef.current[0]);
        setPosts((latest) => [...range(oldest - count, oldest - 1), ...latest]);
      },
      // The newest page without the opening anchor, as the channel screen
      // shows once the reader asks for the newest messages.
      goToNewest: () => {
        setWentToNewest(true);
        setPosts(range(newest.current - PAGE_SIZE + 1, newest.current));
      },
      // The scroll-to-bottom button with newer pages unloaded: the jump
      // starts, then the newest page lands after the preset's delay.
      jump: (delayMs = preset.pageDelayMs) => {
        void listRef.current?.jumpToNewest();
        setTimeout(() => actions.goToNewest(), delayMs);
      },
      footer: (height: number) => setFooterHeight(height),
      composer: (extra: number) => setComposerExtra(extra),
      end: (animated = true) => listRef.current?.scrollToEnd(animated),
      toKey: (delta: number, position: 'top' | 'center' = 'top') => {
        const target = postNear(delta);
        if (target)
          void listRef.current?.scrollToKey(target.id, position, true);
      },
      // [[ms, action, ...args], ...], each run that long after the call.
      script: (steps: [number, string, ...unknown[]][]) => {
        for (const [ms, name, ...args] of steps) {
          setTimeout(
            () => (actions[name] as (...a: unknown[]) => void)(...args),
            ms
          );
        }
      },
    };
    (globalThis as { __nativeLab?: unknown }).__nativeLab = actions;
  }, [append, postNear, preset.pageDelayMs]);

  const onLayoutReport = useCallback(
    (report: NativeMessageListLayoutReport) => {
      if (report.shift != null && Math.abs(report.shift) > 0.5) {
        setShifts((n) => n + 1);
      }
      setReports((current) => [report, ...current].slice(0, 5));
    },
    []
  );

  if (Platform.OS === 'web') {
    return <Text style={styles.unavailable}>iOS and Android only.</Text>;
  }

  const topInset = insets.top + 96;

  return (
    <View style={styles.screen}>
      <NativeMessageList
        ref={listRef}
        rows={rows}
        avatars={avatars}
        initialAnchor={initialAnchor}
        followsEnd={numberOfPost(posts[posts.length - 1]) >= newest.current}
        topInset={topInset}
        bottomInset={composerHeight + composerExtra}
        footer={
          footerHeight > 0 ? (
            <View
              style={{ height: footerHeight, backgroundColor: '#E8E3DA' }}
            />
          ) : undefined
        }
        onStartReached={loadOlder}
        onEndReached={loadNewer}
        onVisibleRowsChange={(visible) => {
          visibleRef.current = visible;
        }}
        onLayoutReport={onLayoutReport}
      />
      <View style={[styles.panel, { paddingTop: insets.top }]}>
        <ScrollView horizontal contentContainerStyle={styles.buttons}>
          <LabButton label="Message" onPress={() => append(1)} />
          <LabButton label="Send" onPress={() => append(1, true)} />
          <LabButton label="Burst 20" onPress={() => append(20)} />
          <LabButton label="Grow above" onPress={growAbove} />
          <LabButton
            label="End"
            onPress={() => listRef.current?.scrollToEnd(true)}
          />
        </ScrollView>
        <Text style={styles.report} numberOfLines={3} testID="LayoutReport">
          {`rows ${rows.length} · shifts ${shifts}\n`}
          {reports
            .slice(0, 2)
            .map((r) => `${r.reason} shift=${r.shift?.toFixed(1) ?? '-'}`)
            .join('\n')}
        </Text>
      </View>
      <KeyboardStickyView
        style={styles.composerHost}
        offset={{ opened: insets.bottom }}
      >
        <View
          style={[styles.composer, { paddingBottom: insets.bottom }]}
          onLayout={(event) =>
            setComposerHeight(event.nativeEvent.layout.height - insets.bottom)
          }
        >
          <TextInput
            style={styles.input}
            placeholder="Message"
            testID="FixtureComposer"
          />
        </View>
      </KeyboardStickyView>
    </View>
  );
}

function LabButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable style={styles.button} onPress={onPress} testID={`Lab-${label}`}>
      <Text style={styles.buttonText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  unavailable: { padding: 24 },
  panel: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    backgroundColor: 'rgba(255,255,255,0.92)',
    paddingBottom: 6,
  },
  buttons: { gap: 6, paddingHorizontal: 8, paddingVertical: 6 },
  button: {
    backgroundColor: '#1A1818',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  buttonText: { color: 'white', fontSize: 13 },
  report: { fontSize: 11, fontFamily: 'Menlo', paddingHorizontal: 10 },
  composerHost: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  composer: {
    backgroundColor: 'rgba(245,245,245,0.97)',
    paddingHorizontal: 12,
    paddingTop: 8,
  },
  input: {
    backgroundColor: 'white',
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 8,
    marginBottom: 8,
    fontSize: 17,
  },
});

function NativeListFixture({ preset }: { preset: Preset }) {
  return (
    <FixtureWrapper fillWidth fillHeight>
      <Lab preset={preset} />
    </FixtureWrapper>
  );
}

function fixture(preset: Preset) {
  return <NativeListFixture preset={preset} />;
}

export default {
  openAtEnd: fixture({ first: -39, last: 0, pageDelayMs: 300 }),
  openOnUnread: fixture({
    first: -59,
    last: 0,
    firstUnread: -14,
    pageDelayMs: 300,
  }),
  openOnLinkedPost: fixture({
    first: -80,
    last: -20,
    newest: 0,
    linked: -50,
    pageDelayMs: 300,
  }),
  // Older history with newer pages still to load, slow enough that the end
  // of it is reached before the next page lands there.
  slowNewerPages: fixture({
    first: -80,
    last: -41,
    newest: 0,
    linked: -60,
    pageDelayMs: 2000,
  }),
  longHistory: fixture({ first: -79, last: 0, pageDelayMs: 300 }),
  shortChat: fixture({ first: -2, last: 0, pageDelayMs: 300 }),
  slowOlderPages: fixture({ first: -9, last: 0, pageDelayMs: 1200 }),
  richHistory: fixture({ first: -79, last: 0, rich: true, pageDelayMs: 300 }),
};
