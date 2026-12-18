import { describe, expect, it, vi } from 'vitest';

import {
  nativeHeaderMode,
  resolveNativeHeaderOptions,
} from './nativeHeaderHost';

// The host only needs the route context, which the native package re-exports
// from core. Loading the native package itself pulls in React Native.
vi.mock('@react-navigation/native', () =>
  vi.importActual('@react-navigation/core')
);

const declaration = (
  order: number,
  options: Record<string, unknown>,
  paused = false
) => ({ order, options, paused });

describe('resolveNativeHeaderOptions', () => {
  it('takes each key from the newest part in front', () => {
    expect(
      resolveNativeHeaderOptions(
        [
          declaration(1, { title: 'Panel' }),
          declaration(0, { title: 'Chat', headerTransparent: true }),
        ],
        {}
      )
    ).toEqual({ title: 'Panel', headerTransparent: true });
  });

  it('ignores parts something is over', () => {
    expect(
      resolveNativeHeaderOptions(
        [
          declaration(0, { title: 'Chat' }, true),
          declaration(1, { title: 'Panel' }),
        ],
        {}
      )
    ).toEqual({ title: 'Panel' });
  });

  it('keeps what is installed where no part in front sets a key', () => {
    expect(
      resolveNativeHeaderOptions([declaration(0, { title: 'Notes' })], {
        title: 'Chat',
        headerTransparent: true,
      })
    ).toEqual({ title: 'Notes', headerTransparent: true });
    expect(resolveNativeHeaderOptions([], { title: 'Chat' })).toEqual({
      title: 'Chat',
    });
  });

  it('lets a part clear a key by setting it', () => {
    expect(
      resolveNativeHeaderOptions(
        [
          declaration(0, {
            headerTransparent: false,
            scrollEdgeEffects: undefined,
          }),
        ],
        { headerTransparent: true, scrollEdgeEffects: { top: 'soft' } }
      )
    ).toEqual({ headerTransparent: false, scrollEdgeEffects: undefined });
  });
});

describe('nativeHeaderMode', () => {
  it('reads the layout the options give the screen', () => {
    expect(nativeHeaderMode({ headerTransparent: true })).toBe('transparent');
    expect(nativeHeaderMode({ headerTransparent: false })).toBe('opaque');
    expect(nativeHeaderMode({})).toBe('opaque');
    expect(
      nativeHeaderMode({ headerShown: false, headerTransparent: true })
    ).toBe('hidden');
  });
});
