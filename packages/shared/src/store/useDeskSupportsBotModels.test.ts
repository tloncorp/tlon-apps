import * as api from '@tloncorp/api';
import React from 'react';
import { ReactTestRenderer, act, create } from 'react-test-renderer';
import { afterEach, expect, test, vi } from 'vitest';

vi.hoisted(() => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
});

import { useDeskSupportsBotModels } from './dbHooks';

const RESULT_NODE = 'Result';
const mounted: ReactTestRenderer[] = [];

function Harness() {
  return React.createElement(RESULT_NODE, {
    supported: useDeskSupportsBotModels(),
  });
}

function render() {
  let renderer!: ReactTestRenderer;
  act(() => {
    renderer = create(React.createElement(Harness));
  });
  mounted.push(renderer);
  return renderer;
}

function resultOf(renderer: ReactTestRenderer) {
  return renderer.root.find((node) => (node.type as unknown) === RESULT_NODE)
    .props.supported as boolean | null;
}

afterEach(() => {
  act(() => {
    mounted.splice(0).forEach((renderer) => renderer.unmount());
  });
  api.setDeskSupportsBotModels(null);
});

test('is null until sync start sets the flag, then follows it', () => {
  const renderer = render();
  expect(resultOf(renderer)).toBeNull();

  act(() => {
    api.setDeskSupportsBotModels(true);
  });
  expect(resultOf(renderer)).toBe(true);

  act(() => {
    api.setDeskSupportsBotModels(false);
  });
  expect(resultOf(renderer)).toBe(false);
});
