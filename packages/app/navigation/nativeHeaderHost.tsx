import type { NavigationProp, ParamListBase } from '@react-navigation/native';
import { useCallback, useId, useMemo, useRef, useState } from 'react';
import { Platform } from 'react-native';

import { createNativeHeaderTitleStore } from '../ui/components/ScreenHeader/nativeTitle';
import type { NativeHeaderHost, NativeHeaderMode } from './nativeHeaderContext';
import { useInstalledNavigationOptions } from './useInstalledNavigationOptions';

type HeaderOptions = Record<string, unknown>;

/** What one part of a screen asks of the native header. */
export interface NativeHeaderDeclaration {
  /** When it first declared; a newer part wins a key both set. */
  order: number;
  options: HeaderOptions;
  /** Something over this part has the header, as the panel over a chat. */
  paused: boolean;
}

/**
 * The options a screen's host installs: what it installed before, with each
 * key taken from the newest part that isn't paused and sets it. A part that
 * goes away leaves its keys as they are until another sets them, so a chat
 * between unmounting and remounting doesn't take the header with it.
 */
export function resolveNativeHeaderOptions(
  declarations: Iterable<NativeHeaderDeclaration>,
  installed: HeaderOptions
): HeaderOptions {
  const front = [...declarations]
    .filter((declaration) => !declaration.paused)
    .sort((a, b) => a.order - b.order);
  return Object.assign({}, installed, ...front.map((d) => d.options));
}

export function nativeHeaderMode(options: HeaderOptions): NativeHeaderMode {
  if (options.headerShown === false) {
    return 'hidden';
  }
  return options.headerTransparent ? 'transparent' : 'opaque';
}

function sameOptions(a: HeaderOptions, b: HeaderOptions) {
  const keys = Object.keys(b);
  return (
    keys.length === Object.keys(a).length &&
    keys.every((key) => Object.is(a[key], b[key]))
  );
}

/**
 * Makes a screen the only writer of its native header options. Its parts (its
 * header, a panel pulled over it, its scroll-edge options) declare what they
 * want through the returned host, which installs what the parts in front ask
 * for. Also returns the mode installed, so the screen's layout can follow the
 * header rather than guess it. Web has no native header, so no host there.
 */
export function useNativeHeaderHost(
  navigation: NavigationProp<ParamListBase> | undefined
): { host: NativeHeaderHost | null; mode: NativeHeaderMode } {
  const enabled = Platform.OS !== 'web' && navigation != null;
  const declarations = useRef(new Map<string, NativeHeaderDeclaration>());
  const nextOrder = useRef(0);
  const [installed, setInstalled] = useState<HeaderOptions>({});
  const titleKey = useId();
  const [titleStore] = useState(() => createNativeHeaderTitleStore(null));

  const resolve = useCallback(() => {
    setInstalled((previous) => {
      const next = resolveNativeHeaderOptions(
        declarations.current.values(),
        previous
      );
      return sameOptions(previous, next) ? previous : next;
    });
  }, []);

  const host = useMemo<NativeHeaderHost>(
    () => ({
      declare(id, options, paused) {
        const held = declarations.current.get(id);
        declarations.current.set(id, {
          order: held?.order ?? nextOrder.current++,
          options: options as HeaderOptions,
          paused,
        });
        resolve();
      },
      withdraw(id) {
        if (declarations.current.delete(id)) {
          resolve();
        }
      },
      title: { key: titleKey, store: titleStore },
    }),
    [resolve, titleKey, titleStore]
  );

  useInstalledNavigationOptions(
    navigation,
    installed,
    enabled && Object.keys(installed).length > 0
  );

  return {
    host: enabled ? host : null,
    mode: nativeHeaderMode(installed),
  };
}
