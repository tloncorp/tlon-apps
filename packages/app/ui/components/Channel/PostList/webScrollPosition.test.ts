import { describe, expect, test } from 'vitest';

import { WebScrollPosition } from './webScrollPosition';

const VIEW = 500;

/** A scroller of stacked rows that clamps and rounds as a browser does. */
function createPage({ anchorsScrolling = true, ignoresFrameResize = false }) {
  let top = 0;
  let view = VIEW;
  let rows: { id: string; height: number }[] = [];
  const elements = new Map<string, Element>();
  const contentHeight = () => rows.reduce((sum, row) => sum + row.height, 0);
  const limit = () => Math.max(0, contentHeight() - view);
  const offsetOf = (id: string) => {
    let offset = 0;
    for (const row of rows) {
      if (row.id === id) return offset;
      offset += row.height;
    }
    return 0;
  };
  const heightOf = (id: string) => rows.find((row) => row.id === id)?.height;
  const elementOf = (id: string): Element => {
    if (!elements.has(id)) {
      elements.set(id, {
        get isConnected() {
          return rows.some((row) => row.id === id);
        },
        get previousElementSibling() {
          const above = rows[rows.findIndex((row) => row.id === id) - 1];
          return above ? elementOf(above.id) : null;
        },
        getBoundingClientRect: () => ({
          top: offsetOf(id) - top,
          bottom: offsetOf(id) - top + (heightOf(id) ?? 0),
        }),
      } as unknown as Element);
    }
    return elements.get(id)!;
  };
  const scroller = {
    style: { overflowAnchor: '' },
    get scrollTop() {
      return top;
    },
    set scrollTop(value: number) {
      top = Math.min(limit(), Math.max(0, Math.round(value)));
    },
    get scrollHeight() {
      return Math.max(view, contentHeight());
    },
    get clientHeight() {
      return view;
    },
    getBoundingClientRect: () => ({ top: 0 }),
    scrollTo({ top: to, behavior }: { top: number; behavior: string }) {
      scrolls.push(behavior);
      if (behavior === 'instant') scroller.scrollTop = to;
    },
  };
  const scrolls: string[] = [];
  const position = new WebScrollPosition(
    scroller as unknown as HTMLElement,
    () => rows.map((row) => elementOf(row.id)),
    { anchorsScrolling, ignoresFrameResize }
  );
  const settle = () => {
    scroller.scrollTop = top;
    position.onResize();
  };
  return {
    position,
    scroller,
    scrolls,
    elementOf,
    fromEnd: () => limit() - top,
    topOf: (id: string) => offsetOf(id) - top,
    setRows(next: [string, number][]) {
      rows = next.map(([id, height]) => ({ id, height }));
      settle();
    },
    setView(next: number) {
      view = next;
      settle();
    },
    /** The rows change and the reader scrolls before the browser lays out. */
    setRowsMidScroll(next: [string, number][], scrolledBy: number) {
      rows = next.map(([id, height]) => ({ id, height }));
      scroller.scrollTop = top + scrolledBy;
      position.onScroll();
      settle();
    },
    /** The reader, or an animation, scrolls. */
    scrollTo(next: number) {
      scroller.scrollTop = next;
      position.onScroll();
    },
  };
}

const chat = (
  from: number,
  to: number,
  heights: Record<number, number> = {}
): [string, number][] =>
  Array.from({ length: to - from + 1 }, (_, index) => [
    `m${from + index}`,
    heights[from + index] ?? 100,
  ]);

describe('WebScrollPosition', () => {
  test('stays at the newest message however much arrives or grows', () => {
    const page = createPage({});
    page.setRows(chat(10, 30));
    page.position.followEdge();
    page.setRows(chat(10, 36));
    expect(page.fromEnd()).toBe(0);
    page.setRows(chat(10, 36, { 36: 900 }));
    expect(page.fromEnd()).toBe(0);
    page.setRows(chat(0, 36));
    expect(page.fromEnd()).toBe(0);
    page.setView(300);
    expect(page.fromEnd()).toBe(0);
  });

  test('lets the reader leave the newest message by a few pixels', () => {
    const page = createPage({});
    page.setRows(chat(10, 30));
    page.position.followEdge();
    page.scrollTo(page.scroller.scrollTop - 6);
    page.setRows(chat(10, 31));
    expect(page.fromEnd()).toBe(106);
    expect(page.position.isFollowing).toBe(false);
  });

  test('follows again once the reader is back at the newest message', () => {
    const page = createPage({});
    page.setRows(chat(10, 30));
    page.position.followEdge();
    page.scrollTo(200);
    page.scrollTo(1600);
    page.setRows(chat(10, 31));
    expect(page.fromEnd()).toBe(0);
  });

  test('waits above newer pages that are still loading', () => {
    const page = createPage({});
    page.setRows(chat(10, 30));
    page.position.followEdge();
    page.position.followsEdge = false;
    page.setRows(chat(10, 50));
    expect(page.fromEnd()).toBe(2000);
  });

  test('holds the message the list opened on as rows change around it', () => {
    const page = createPage({});
    page.setRows(chat(10, 30));
    page.scroller.scrollTop = 700;
    page.position.holdRow(page.elementOf('m20'));
    const top = page.topOf('m20');
    page.setRows(chat(0, 30, { 12: 300 }));
    expect(page.topOf('m20')).toBe(top);
  });

  test('does not drift while holding a row between whole pixels', () => {
    const page = createPage({});
    page.setRows(chat(10, 30));
    page.scroller.scrollTop = 700;
    page.position.holdRow(page.elementOf('m20'));
    const top = page.topOf('m20');
    for (let from = 9; from >= 0; from -= 1) {
      page.setRows([...chat(from, 9, {}), ...chat(10, 30)].map(shorten));
    }
    expect(Math.abs(page.topOf('m20') - top)).toBeLessThanOrEqual(0.5);

    function shorten([id, height]: [string, number]): [string, number] {
      return Number(id.slice(1)) < 10 ? [id, height + 0.4] : [id, height];
    }
  });

  test('keeps the reader in place where the browser does not', () => {
    const page = createPage({ anchorsScrolling: false });
    page.setRows(chat(10, 30));
    page.scrollTo(730);
    const top = page.topOf('m18');
    page.setRows(chat(0, 31, { 12: 260 }));
    expect(page.topOf('m18')).toBe(top);
  });

  test('keeps the reader in place when the first row in view goes away', () => {
    const page = createPage({ anchorsScrolling: false });
    page.setRows(chat(10, 30));
    page.scrollTo(730);
    const top = page.topOf('m19');
    page.setRows(chat(10, 30).filter(([id]) => id !== 'm18'));
    expect(page.topOf('m19')).toBe(top);
  });

  test('leaves the reader to a browser that anchors, except at the top', () => {
    const page = createPage({});
    page.setRows(chat(10, 30));
    page.scrollTo(730);
    expect(page.scroller.style.overflowAnchor).toBe('');
    page.setRows(chat(0, 30));
    expect(page.scroller.scrollTop).toBe(730);

    page.scrollTo(0);
    page.setRows(chat(-5, 30));
    expect(page.topOf('m0')).toBe(0);
  });

  test('keeps messages still as an older page takes the date off the first', () => {
    const page = createPage({ anchorsScrolling: false });
    page.setRows(chat(10, 30, { 10: 143 }));
    page.scrollTo(0);
    const top = page.topOf('m11');
    page.setRows(chat(0, 30));
    expect(page.topOf('m11')).toBe(top);
    page.setRows(chat(-10, 30));
    expect(page.topOf('m11')).toBe(top);
  });

  test('turns browser anchoring off while it holds the place itself', () => {
    const page = createPage({});
    page.setRows(chat(10, 30));
    page.position.followEdge();
    expect(page.scroller.style.overflowAnchor).toBe('none');
  });

  test('carries a smooth scroll on to where the end has moved', () => {
    const page = createPage({});
    page.setRows(chat(10, 30));
    page.scrollTo(200);
    page.position.followEdge({ animated: true });
    page.scrollTo(600);
    page.setRows(chat(10, 31));
    expect(page.scrolls).toEqual(['smooth', 'smooth']);
    page.scrollTo(1700);
    page.setRows(chat(10, 32));
    expect(page.scrolls.at(-1)).toBe('instant');
    expect(page.fromEnd()).toBe(0);
  });

  test('lets the reader stop a smooth scroll', () => {
    const page = createPage({});
    page.setRows(chat(10, 30));
    page.scrollTo(200);
    page.position.followEdge({ animated: true });
    page.scrollTo(600);
    page.scrollTo(560);
    page.setRows(chat(10, 31));
    expect(page.position.isFollowing).toBe(false);
    expect(page.scroller.scrollTop).toBe(560);
  });

  test('follows the start of a list whose newest item is first', () => {
    const page = createPage({});
    page.position.edge = 'start';
    page.setRows(chat(10, 30));
    page.position.followEdge();
    page.setRows(chat(5, 30));
    expect(page.scroller.scrollTop).toBe(0);
  });

  test('leaves the list alone when only its frame resizes, where asked', () => {
    const page = createPage({ ignoresFrameResize: true });
    page.setRows(chat(10, 30));
    page.position.followEdge();
    page.setView(400);
    expect(page.fromEnd()).toBe(100);
    page.setRows(chat(10, 31));
    expect(page.fromEnd()).toBe(0);
  });

  test('keeps up with a fling that an older page lands in', () => {
    const page = createPage({ anchorsScrolling: false });
    page.setRows(chat(10, 30));
    page.position.followEdge();
    page.scrollTo(400);
    const before = page.topOf('m15');
    page.setRowsMidScroll(chat(0, 30), -40);
    expect(page.topOf('m15')).toBe(before + 40);
    page.scrollTo(page.scroller.scrollTop - 40);
    page.setRows(chat(0, 30, { 2: 300 }));
    expect(page.topOf('m15')).toBe(before + 80);
  });
});
