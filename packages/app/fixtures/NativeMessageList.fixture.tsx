import type * as db from '@tloncorp/shared/db';
import { da, render } from '@urbit/aura';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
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
  type NativeMessageListScrollBenchmark,
  buildNativeAvatar,
  buildNativeMessageRows,
  createNativeMessageRowCache,
  isNativeMessageListAvailable,
} from '../ui/components/Channel/NativeMessageList';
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
  { mine = false, grown = false } = {}
): db.Post {
  const sentAt = BASE_TIME + postNumber * POST_INTERVAL_MS;
  const author = authorFor(postNumber, mine);
  return createFakePost('chat', contentFor(postNumber, grown), undefined, {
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

function range(first: number, last: number) {
  const posts: db.Post[] = [];
  for (let n = first; n <= last; n++) {
    posts.push(makePost(n));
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
  pageDelayMs: number;
};

type BenchResult = {
  name: string;
  run: number;
  buildRowsMs: number;
  stringifyMs: number;
  mountToPlacedMs: number | null;
  openNativeMs: number;
  pageUpdateMs: number[];
  scrollUp?: NativeMessageListScrollBenchmark;
  scrollDown?: NativeMessageListScrollBenchmark;
  burstNativeMs: number | null;
  shifts: number;
};

type BenchOptions = {
  name: string;
  run: number;
  scroll: boolean;
  onResult: (result: BenchResult) => void;
};

function numberOfPost(post: db.Post | undefined) {
  return Math.round(
    ((post?.sentAt ?? BASE_TIME) - BASE_TIME) / POST_INTERVAL_MS
  );
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

let probeResult: unknown = null;

// The list's frame probe (MessageListProbe), started from the debugger.
function nativeProbe() {
  return (
    globalThis as {
      expo?: {
        modules?: {
          TlonMessageList?: {
            startProbe(): Promise<void>;
            stopProbe(): Promise<string>;
          };
        };
      };
    }
  ).expo?.modules?.TlonMessageList;
}

function Lab({ preset, bench }: { preset: Preset; bench?: BenchOptions }) {
  const insets = useSafeAreaInsets();
  const mountedAt = useRef(performance.now());
  const buildRowsMs = useRef(0);
  const benchReports = useRef<NativeMessageListLayoutReport[]>([]);
  const placedAt = useRef<number | null>(null);
  const benchStarted = useRef(false);
  const runBenchRef = useRef<(() => Promise<void>) | null>(null);
  const listRef = useRef<NativeMessageListHandle>(null);
  const [posts, setPosts] = useState(() => range(preset.first, preset.last));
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
    const start = performance.now();
    const built = buildNativeMessageRows(shownPosts, {
      firstUnreadId,
      unreadCount,
      anchorPostId: anchorKey,
      hasOlderPosts: numberOfPost(shownPosts[0]) > OLDEST_POST,
      resolveName,
      currentUserId: ME,
      cache: rowCache,
    });
    buildRowsMs.current = performance.now() - start;
    return built;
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
        ...range(Math.max(OLDEST_POST, oldest - PAGE_SIZE), oldest - 1),
        ...latest,
      ]);
    }, preset.pageDelayMs);
  }, [preset.pageDelayMs]);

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
      // Watches the list for `ms` while the steps run; read with `result`.
      probe: (ms: number, steps: [number, string, ...unknown[]][] = []) => {
        const probe = nativeProbe();
        probeResult = null;
        void probe?.startProbe();
        actions.script(steps as never);
        setTimeout(() => {
          void probe?.stopProbe().then((json: string) => {
            probeResult = JSON.parse(json);
          });
        }, ms);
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
    (globalThis as { __nativeLab?: unknown }).__nativeLab = {
      ...actions,
      result: () => probeResult,
    };
  }, [append, postNear, preset.pageDelayMs]);

  const onLayoutReport = useCallback(
    (report: NativeMessageListLayoutReport) => {
      // Read from the debugger: globalThis.__nativeListReports
      const g = globalThis as { __nativeListReports?: unknown[] };
      (g.__nativeListReports ??= []).push({ t: Date.now(), ...report });
      benchReports.current.push(report);
      if (report.placed && placedAt.current == null) {
        placedAt.current = performance.now();
        setTimeout(() => runBenchRef.current?.(), 0);
      }
      if (report.shift != null && Math.abs(report.shift) > 0.5) {
        setShifts((n) => n + 1);
      }
      setReports((current) => [report, ...current].slice(0, 5));
    },
    []
  );

  // Runs once the list has been placed: an older-history scroll, a scroll
  // back down, then a burst of new messages, and reports the timings.
  const runBench = useCallback(async () => {
    if (!bench || benchStarted.current) return;
    benchStarted.current = true;
    await wait(800);
    const openReports = [...benchReports.current];
    const openEnd = openReports.findIndex((r) => r.placed);
    const openNativeMs = openReports
      .slice(0, openEnd + 1)
      .reduce((sum, r) => sum + r.ms, 0);
    const stringifyStart = performance.now();
    JSON.stringify(rows);
    const stringifyMs = performance.now() - stringifyStart;

    let scrollUp: NativeMessageListScrollBenchmark | undefined;
    let scrollDown: NativeMessageListScrollBenchmark | undefined;
    const beforeScroll = benchReports.current.length;
    if (bench.scroll && listRef.current) {
      scrollUp = await listRef.current.runScrollBenchmark(-3000, 6000);
      scrollDown = await listRef.current.runScrollBenchmark(6000, 3000);
      await listRef.current.scrollToEnd(false);
      await wait(400);
    }
    const pageUpdateMs = benchReports.current
      .slice(beforeScroll)
      .filter((r) => r.reason === 'rows')
      .map((r) => Math.round(r.ms * 10) / 10);

    const beforeBurst = benchReports.current.length;
    append(20);
    await wait(600);
    const burst = benchReports.current
      .slice(beforeBurst)
      .find((r) => r.reason === 'rows');

    bench.onResult({
      name: bench.name,
      run: bench.run,
      buildRowsMs: Math.round(buildRowsMs.current * 10) / 10,
      stringifyMs: Math.round(stringifyMs * 10) / 10,
      mountToPlacedMs:
        placedAt.current == null
          ? null
          : Math.round(placedAt.current - mountedAt.current),
      openNativeMs: Math.round(openNativeMs * 10) / 10,
      pageUpdateMs,
      scrollUp,
      scrollDown,
      burstNativeMs: burst ? Math.round(burst.ms * 10) / 10 : null,
      shifts: benchReports.current.filter(
        (r) => r.shift != null && Math.abs(r.shift) > 0.5
      ).length,
    });
  }, [append, bench, rows]);

  runBenchRef.current = runBench;

  if (!isNativeMessageListAvailable) {
    return <Text style={styles.unavailable}>iOS only for now.</Text>;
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
            .map(
              (r) =>
                `${r.reason} shift=${r.shift?.toFixed(1) ?? '-'} ${r.ms.toFixed(1)}ms`
            )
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
  benchDone: { paddingTop: 80, paddingBottom: 40 },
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

const BENCH_RUNS: { name: string; preset: Preset; scroll: boolean }[] = [
  ...Array.from({ length: 4 }, () => ({
    name: 'atEnd',
    preset: { first: -39, last: 0, pageDelayMs: 150 },
    scroll: true,
  })),
  ...Array.from({ length: 3 }, () => ({
    name: 'unread',
    preset: { first: -59, last: 0, firstUnread: -14, pageDelayMs: 150 },
    scroll: false,
  })),
  ...Array.from({ length: 3 }, () => ({
    name: 'linked',
    preset: { first: -80, last: -20, linked: -50, pageDelayMs: 150 },
    scroll: false,
  })),
];

// Pulled off the phone with `xcrun devicectl device copy from`.
function saveBenchResults(results: BenchResult[]) {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { File, Paths } = require('expo-file-system');
    const file = new File(Paths.document, 'native-list-bench.json');
    if (!file.exists) {
      file.create();
    }
    file.write(JSON.stringify(results, null, 2));
  } catch (e) {
    console.error('Could not save benchmark results', e);
  }
}

/**
 * Opens each case in turn on a fresh list, runs it, and keeps the results.
 * The first run is the first list drawn after launch.
 */
function BenchmarkRunner() {
  const [index, setIndex] = useState(0);
  const [results, setResults] = useState<BenchResult[]>([]);
  const onResult = useCallback((result: BenchResult) => {
    setResults((current) => {
      const next = [...current, result];
      saveBenchResults(next);
      return next;
    });
    setTimeout(() => setIndex((i) => i + 1), 1000);
  }, []);

  const current = BENCH_RUNS[index];
  if (!current) {
    return (
      <ScrollView contentContainerStyle={styles.benchDone}>
        <Text style={styles.report} testID="BenchDone">
          {`Done: ${results.length} runs\n`}
          {results
            .map(
              (r) =>
                `${r.name}#${r.run} open ${r.openNativeMs}ms placed ${r.mountToPlacedMs}ms` +
                (r.scrollUp
                  ? ` up late ${r.scrollUp.lateFrames}/${r.scrollUp.frames}`
                  : '')
            )
            .join('\n')}
        </Text>
      </ScrollView>
    );
  }
  return (
    <Lab
      key={index}
      preset={current.preset}
      bench={{
        name: current.name,
        run: index,
        scroll: current.scroll,
        onResult,
      }}
    />
  );
}

function BenchmarkFixture() {
  return (
    <FixtureWrapper fillWidth fillHeight>
      <BenchmarkRunner />
    </FixtureWrapper>
  );
}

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
  benchmark: <BenchmarkFixture />,
};
