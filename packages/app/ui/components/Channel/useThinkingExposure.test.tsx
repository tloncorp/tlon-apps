import { NavigationContext } from '@react-navigation/native';
import React from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

import { PresenceViewport } from './presenceViewport';
import { useThinkingExposure } from './useThinkingExposure';

const mocks = vi.hoisted(() => ({
  report: vi.fn(),
  native: false,
  appState: 'active',
}));
vi.mock('@tloncorp/shared', () => ({ observePresence: mocks.report }));
vi.mock('@react-navigation/native', async () => ({
  NavigationContext: (await import('react')).createContext(undefined),
}));
vi.mock('react-native', () => ({
  Platform: {
    get OS() {
      return mocks.native ? 'ios' : 'web';
    },
  },
  AppState: {
    get currentState() {
      return mocks.appState;
    },
    addEventListener: () => ({ remove() {} }),
  },
  Dimensions: { addEventListener: () => ({ remove() {} }) },
  Keyboard: { addListener: () => ({ remove() {} }) },
}));

const episode = {
  bot: '~zod',
  episode: '0v1.r0001',
  sequence: 2,
  generation: 1,
};
const navigation = { isFocused: () => true, addListener: () => () => {} };
let win: EventTarget;
let doc: EventTarget & { visibilityState: string; hasFocus: () => boolean };
let intersect: (visible: boolean) => void;
let renderer: ReactTestRenderer | undefined;
let rowY = 0;
let scrolled: (() => void) | undefined;
const viewport = {
  subscribe(cb: () => void) {
    scrolled = cb;
    return () => {
      scrolled = undefined;
    };
  },
  measure(done: (top: number, bottom: number) => void) {
    done(40, 400);
  },
};

function Row({
  label,
  nativeRun = true,
  membershipSequence,
  sequence = 2,
}: {
  label: string;
  nativeRun?: boolean;
  membershipSequence?: number;
  sequence?: number;
}) {
  const computing = nativeRun
    ? {
        ships: [
          {
            ship: episode.bot,
            label,
            toolCalls: [],
            activeToolCalls: [],
            episode: { ...episode, sequence, membershipSequence },
          },
        ],
        label,
        toolCalls: [],
        activeToolCalls: [],
      }
    : null;
  const { ref } = useThinkingExposure({
    conversationId: 'chat',
    surface: 'conversation',
    visible: true,
    label,
    computing,
    forced: false,
  });
  return <div ref={ref as React.Ref<HTMLDivElement>} />;
}
const tree = (
  label: string,
  nativeRun = true,
  membershipSequence?: number,
  sequence?: number
) => (
  <NavigationContext.Provider value={navigation as never}>
    <PresenceViewport.Provider value={viewport}>
      <Row
        label={label}
        nativeRun={nativeRun}
        membershipSequence={membershipSequence}
        sequence={sequence}
      />
    </PresenceViewport.Provider>
  </NavigationContext.Provider>
);
function mount(label: string, nativeRun = true) {
  act(() => {
    renderer = create(tree(label, nativeRun), {
      createNodeMock: () => ({
        measureInWindow(
          done: (x: number, y: number, w: number, h: number) => void
        ) {
          done(0, rowY, 200, 50);
        },
      }),
    });
  });
}
const events = () =>
  mocks.report.mock.calls.map(([, e]) => [e.step, e.text, e.reason]);

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  win = new EventTarget();
  doc = Object.assign(new EventTarget(), {
    visibilityState: 'visible',
    hasFocus: () => true,
  });
  vi.stubGlobal('document', doc);
  vi.stubGlobal('window', win);
  vi.stubGlobal('requestAnimationFrame', (cb: () => void) => setTimeout(cb, 0));
  vi.stubGlobal(
    'cancelAnimationFrame',
    (timer: ReturnType<typeof setTimeout>) => clearTimeout(timer)
  );
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(cb: (entries: unknown[]) => void) {
        intersect = (visible) =>
          cb([
            {
              isIntersecting: visible,
              intersectionRect: { width: 200, height: visible ? 50 : 0 },
            },
          ]);
      }
      observe() {}
      disconnect() {}
    }
  );
  mocks.report.mockClear();
  mocks.native = false;
});
afterEach(() => {
  act(() => renderer?.unmount());
  renderer = undefined;
  vi.unstubAllGlobals();
});

test('records the exact label sequence only while the browser footer is exposed', () => {
  mount('not on screen');
  expect(events()).toEqual([]);
  act(() => intersect(true));
  act(() => renderer!.update(tree('Checking the PDF…')));
  act(() => renderer!.update(tree('Checking the PDF…')));
  act(() => intersect(false));
  act(() => renderer!.update(tree('off-screen text')));
  act(() => intersect(true));
  act(() => {
    doc.visibilityState = 'hidden';
    doc.dispatchEvent(new Event('visibilitychange'));
  });
  act(() => renderer!.update(tree('hidden-tab text')));
  act(() => {
    doc.visibilityState = 'visible';
    doc.dispatchEvent(new Event('visibilitychange'));
  });
  act(() => renderer!.update(tree('Thinking...', false)));
  expect(events()).toEqual([
    ['shown', 'not on screen', 'computing'],
    ['shown', 'Checking the PDF…', 'computing'],
    ['hidden', undefined, 'viewport'],
    ['shown', 'off-screen text', 'computing'],
    ['hidden', undefined, 'background'],
    ['shown', 'hidden-tab text', 'computing'],
    ['shown', 'Thinking...', 'reply-hold'],
  ]);
});

test('records an unchanged visible label when another run joins, but ordinary renewals stay silent', () => {
  mount('Reading');
  act(() => renderer!.update(tree('Reading', true, 1, 2)));
  act(() => intersect(true));
  act(() => renderer!.update(tree('Reading', true, 1, 3)));
  act(() => renderer!.update(tree('Reading', true, 4, 4)));
  act(() => renderer!.update(tree('Reading', true, 4, 5)));
  expect(events()).toEqual([
    ['shown', 'Reading', 'computing'],
    ['shown', 'Reading', 'membership-change'],
  ]);
  expect(mocks.report.mock.calls.map(([ep]) => ep.sequence)).toEqual([2, 4]);
});

test('does not record an onboarding-only row', () => {
  mount('Joining…', false);
  expect(events()).toEqual([]);
});

test('measures native scroll clipping and covered composer space', async () => {
  mocks.native = true;
  rowY = 402;
  mount('Reading');
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 10));
  });
  expect(events()).toEqual([]);
  rowY = 350;
  await act(async () => {
    scrolled!();
    await new Promise((resolve) => setTimeout(resolve, 10));
  });
  rowY = -100;
  await act(async () => {
    scrolled!();
    await new Promise((resolve) => setTimeout(resolve, 10));
  });
  expect(events()).toEqual([
    ['shown', 'Reading', 'computing'],
    ['hidden', undefined, 'viewport'],
  ]);
});
