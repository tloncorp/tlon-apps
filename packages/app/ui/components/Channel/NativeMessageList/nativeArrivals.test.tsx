import type * as db from '@tloncorp/shared/db';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

vi.mock('react-native-ease', () => ({ EaseView: 'animated-row' }));

import type { NativeMessageListArrival } from './NativeMessageList.types';
import { useNativeArrivals } from './nativeArrivals';

const post = (id: string, content: unknown = [{ inline: ['Hi'] }]) =>
  ({ id, content, authorId: '~zod', sentAt: id }) as unknown as db.Post;

let arrivals: NativeMessageListArrival[] = [];
function List({ posts, enabled }: { posts: db.Post[]; enabled: boolean }) {
  arrivals = useNativeArrivals(posts, enabled);
  return null;
}

let renderer: ReactTestRenderer | undefined;
beforeAll(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
});
afterAll(() => {
  vi.unstubAllGlobals();
});
afterEach(() => {
  act(() => renderer?.unmount());
  renderer = undefined;
});

function show(posts: db.Post[], enabled = true) {
  act(() => {
    if (renderer) renderer.update(<List posts={posts} enabled={enabled} />);
    else renderer = create(<List posts={posts} enabled={enabled} />);
  });
}

describe('useNativeArrivals', () => {
  it('fades in posts appended at the end, with PostList timing', () => {
    const a = post('a');
    show([a]);
    expect(arrivals).toEqual([]);
    const b = post('b');
    const c = post('c', [{ inline: ['One'] }, { inline: ['Two'] }]);
    show([a, b, c]);
    expect(arrivals).toEqual([
      { key: 'b', delay: 0, duration: 400 },
      { key: 'c', delay: 100, duration: 550 },
    ]);
  });

  it('leaves history, replaced windows and disabled updates in place', () => {
    const [a, b, c] = [post('a'), post('b'), post('c')];
    show([b]);
    show([a, b]);
    expect(arrivals).toEqual([]);
    show([c]);
    expect(arrivals).toEqual([]);
    show([c, post('d')], false);
    expect(arrivals).toEqual([]);
  });
});
