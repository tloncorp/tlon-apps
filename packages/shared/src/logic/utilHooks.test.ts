import React from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { expect, test, vi } from 'vitest';

import { useOptimizedQueryResults } from './utilHooks';

test('refetches reuse the rendered rows across repeated copies, edits and prepends', () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  type Row = { id: string; text: string };
  let tree: ReactTestRenderer | undefined;
  function Probe({ rows }: { rows: Row[] }) {
    return React.createElement('output', {
      value: useOptimizedQueryResults(rows),
    });
  }
  function render(rows: Row[]) {
    act(() => {
      const element = React.createElement(Probe, { rows });
      if (tree) tree.update(element);
      else tree = create(element);
    });
    return tree!.root.findByType('output').props.value as Row[];
  }
  try {
    const initial = render([{ id: '1', text: 'first' }]);
    expect(render([{ ...initial[0] }])).toBe(initial);
    expect(render([{ ...initial[0] }])).toBe(initial);
    const next = render([{ id: '2', text: 'second' }, { ...initial[0] }]);
    expect(next[1]).toBe(initial[0]);
    const edited = render([{ ...next[0], text: 'edited' }, { ...next[1] }]);
    expect(edited[0].text).toBe('edited');
    expect(edited[1]).toBe(initial[0]);
    expect(render([])).toEqual([]);
  } finally {
    act(() => tree?.unmount());
    vi.unstubAllGlobals();
  }
});
