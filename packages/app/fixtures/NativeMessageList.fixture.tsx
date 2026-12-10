import type * as db from '@tloncorp/shared/db';
import { da, render } from '@urbit/aura';
import { useCallback, useMemo, useRef, useState } from 'react';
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

import {
  NativeMessageList,
  type NativeMessageListHandle,
  type NativeMessageListLayoutReport,
  buildNativeMessageRows,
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
  firstUnread?: number;
  linked?: number;
  pageDelayMs: number;
};

function Lab({ preset }: { preset: Preset }) {
  const insets = useSafeAreaInsets();
  const listRef = useRef<NativeMessageListHandle>(null);
  const [posts, setPosts] = useState(() => range(preset.first, preset.last));
  const postsRef = useRef(posts);
  postsRef.current = posts;
  const [grown, setGrown] = useState<Set<string>>(() => new Set());
  const [composerHeight, setComposerHeight] = useState(0);
  const [reports, setReports] = useState<NativeMessageListLayoutReport[]>([]);
  const [shifts, setShifts] = useState(0);
  const visibleRef = useRef<{ firstKey: string; lastKey: string } | null>(null);
  const loadingOlder = useRef(false);
  const nextNumber = useRef(preset.last + 1);

  const firstUnreadId =
    preset.firstUnread != null ? makePost(preset.firstUnread).id : null;
  const anchorKey =
    preset.linked != null ? makePost(preset.linked).id : firstUnreadId;
  const unreadCount =
    preset.firstUnread != null ? preset.last - preset.firstUnread + 1 : 0;

  const contactsById = useMemo(
    () => new Map(initialContacts.map((c) => [c.id, c])),
    []
  );

  const rows = useMemo(
    () =>
      buildNativeMessageRows(
        posts.map((post) =>
          grown.has(post.id) ? { ...post, content: contentFor(0, true) } : post
        ),
        {
          firstUnreadId,
          unreadCount,
          anchorPostId: anchorKey,
          resolveName: (contactId, contact) =>
            resolveContactNameProps({
              contact: contact ?? contactsById.get(contactId),
              contactId,
              calmDisableNicknames: false,
            }).children,
        }
      ),
    [posts, grown, firstUnreadId, unreadCount, anchorKey, contactsById]
  );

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
    const oldest = Math.round(
      ((postsRef.current[0]?.sentAt ?? BASE_TIME) - BASE_TIME) /
        POST_INTERVAL_MS
    );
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

  const onLayoutReport = useCallback(
    (report: NativeMessageListLayoutReport) => {
      // Read from the debugger: globalThis.__nativeListReports
      const g = globalThis as { __nativeListReports?: unknown[] };
      (g.__nativeListReports ??= []).push({ t: Date.now(), ...report });
      if (report.shift != null && Math.abs(report.shift) > 0.5) {
        setShifts((n) => n + 1);
      }
      setReports((current) => [report, ...current].slice(0, 5));
    },
    []
  );

  if (!isNativeMessageListAvailable) {
    return <Text style={styles.unavailable}>iOS only for now.</Text>;
  }

  const topInset = insets.top + 96;

  return (
    <View style={styles.screen}>
      <NativeMessageList
        ref={listRef}
        rows={rows}
        initialAnchor={initialAnchor}
        topInset={topInset}
        bottomInset={composerHeight}
        onStartReached={loadOlder}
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
          {`rows ${posts.length} · shifts ${shifts}\n`}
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
    linked: -50,
    pageDelayMs: 300,
  }),
  shortChat: fixture({ first: -2, last: 0, pageDelayMs: 300 }),
  slowOlderPages: fixture({ first: -9, last: 0, pageDelayMs: 1200 }),
};
