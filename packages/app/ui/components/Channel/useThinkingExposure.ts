import { NavigationContext } from '@react-navigation/native';
import { observePresence, type PresenceEpisode } from '@tloncorp/shared';
import { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AppState, Dimensions, Keyboard, Platform } from 'react-native';

import type { TamaguiTextElement } from 'tamagui';

import { intersectsVisibleArea, PresenceViewport } from './presenceViewport';
import type { ConversationComputingState } from './useConversationComputingState';

type Surface = 'conversation' | 'thread';
type Display = {
  episode: PresenceEpisode;
  label: string;
  surface: Surface;
  thread?: string;
};

// Only committed, on-screen row transitions leave the device. Both the
// header and the permanently mounted zero-height footer use the indicator.
export function useThinkingExposure({
  conversationId,
  computing,
  visible,
  label,
  forced,
  surface,
  thread,
}: {
  conversationId: string;
  computing: ConversationComputingState | null;
  visible: boolean;
  label: string;
  forced: boolean;
  surface: Surface;
  thread?: string;
}) {
  const navigation = useContext(NavigationContext);
  const viewport = useContext(PresenceViewport);
  const ref = useRef<TamaguiTextElement | null>(null);
  const [view] = useState(() => Math.random().toString(36).slice(2, 10));
  const [exposure, setExposure] = useState<{
    conversationId: string;
    thread?: string;
    viewport: typeof viewport;
  } | null>(null);
  const exposed =
    exposure?.conversationId === conversationId &&
    exposure.thread === thread &&
    exposure.viewport === viewport;
  const [reason, setReason] = useState('viewport');
  const refresh = useRef<(() => void) | null>(null);
  const displayed = useRef(new Map<string, Display>());
  const held = useRef<{
    conversationId: string;
    episodes: PresenceEpisode[];
  } | null>(null);
  const current =
    computing?.ships.flatMap((ship) => (ship.episode ? [ship.episode] : [])) ??
    [];
  const active = visible && (current.length > 0 || !computing);

  useEffect(() => {
    if (!active || !ref.current) {
      setExposure(null);
      return;
    }
    let live = true;
    let intersecting = false;
    let measurement = 0;
    let frame: number | null = null;
    const web = Platform.OS === 'web';
    const update = () => {
      if (!live) return;
      const focused = navigation?.isFocused() ?? false;
      const foreground = web
        ? document.visibilityState === 'visible' && document.hasFocus()
        : AppState.currentState === 'active';
      setReason(
        !focused ? 'navigation' : !foreground ? 'background' : 'viewport'
      );
      setExposure((current) =>
        focused && foreground && intersecting
          ? current?.conversationId === conversationId &&
            current.thread === thread &&
            current.viewport === viewport
            ? current
            : { conversationId, thread, viewport }
          : null
      );
    };
    const measureNative = () => {
      if (!live || !viewport) return;
      measurement += 1;
      const ticket = measurement;
      viewport.measure((top, bottom) => {
        const node = ref.current;
        if (!node || !('measureInWindow' in node)) return;
        node.measureInWindow((_x, y, width, height) => {
          if (!live || measurement !== ticket) return;
          intersecting =
            width > 0 && intersectsVisibleArea(y, height, top, bottom);
          update();
        });
      });
    };
    const redraw = () => {
      if (web) {
        update();
        return;
      }
      if (frame !== null) return;
      frame = requestAnimationFrame(() => {
        frame = null;
        measureNative();
      });
    };
    refresh.current = redraw;
    const release: Array<() => void> = [];
    if (navigation)
      release.push(
        navigation.addListener('focus', redraw),
        navigation.addListener('blur', update)
      );
    if (web) {
      const target = ref.current as unknown as Element;
      // The browser clips intersection through the scroll pane and its ancestors.
      if (typeof IntersectionObserver !== 'undefined') {
        const observer = new IntersectionObserver(
          (entries) => {
            for (const entry of entries) {
              intersecting =
                entry.isIntersecting &&
                entry.intersectionRect.width > 0 &&
                entry.intersectionRect.height > 0;
            }
            update();
          },
          { threshold: [0, 0.001] }
        );
        observer.observe(target);
        release.push(() => observer.disconnect());
      }
      window.addEventListener('focus', update);
      window.addEventListener('blur', update);
      document.addEventListener('visibilitychange', update);
      release.push(() => {
        window.removeEventListener('focus', update);
        window.removeEventListener('blur', update);
        document.removeEventListener('visibilitychange', update);
      });
    } else if (viewport) {
      release.push(viewport.subscribe(redraw));
      const app = AppState.addEventListener('change', () => {
        update();
        redraw();
      });
      const dimensions = Dimensions.addEventListener('change', redraw);
      const keyboardShow = Keyboard.addListener('keyboardDidShow', redraw);
      const keyboardHide = Keyboard.addListener('keyboardDidHide', redraw);
      release.push(() => {
        app.remove();
        dimensions.remove();
        keyboardShow.remove();
        keyboardHide.remove();
      });
    }
    update();
    redraw();
    return () => {
      live = false;
      refresh.current = null;
      if (frame !== null) cancelAnimationFrame(frame);
      release.forEach((fn) => fn());
    };
  }, [active, conversationId, thread, navigation, viewport]);

  useEffect(() => {
    // A clear can leave "Thinking..." displayed briefly until a reply arrives.
    const episodes =
      computing || !visible || held.current?.conversationId !== conversationId
        ? current
        : held.current.episodes;
    held.current = visible ? { conversationId, episodes } : null;
    const next = new Map<string, Display>();
    if (active && exposed && navigation?.isFocused()) {
      for (const episode of episodes) {
        const key = episode.bot + '/' + episode.episode;
        next.set(key, { episode, label, surface, thread });
      }
    }
    for (const [key, old] of displayed.current) {
      if (!next.has(key))
        observePresence(old.episode, {
          step: 'hidden',
          surface: old.surface,
          view,
          thread: old.thread,
          reason: active ? reason : 'row-hidden',
        });
    }
    for (const [key, row] of next) {
      const previous = displayed.current.get(key);
      const changedLabel = previous?.label !== row.label;
      const changedMembership =
        row.episode.membershipSequence !== undefined &&
        row.episode.membershipSequence !== previous?.episode.membershipSequence;
      if (changedLabel || changedMembership) {
        observePresence(row.episode, {
          step: 'shown',
          surface,
          text: row.label,
          view,
          thread,
          reason: !changedLabel
            ? 'membership-change'
            : forced
              ? 'forced'
              : computing
                ? 'computing'
                : 'reply-hold',
        });
      }
    }
    displayed.current = next;
  });
  useEffect(
    () => () => {
      for (const row of displayed.current.values())
        observePresence(row.episode, {
          step: 'hidden',
          surface: row.surface,
          view,
          thread: row.thread,
          reason: 'unmounted',
        });
      displayed.current.clear();
    },
    [view]
  );
  const onLayout = useCallback(() => refresh.current?.(), []);
  return { ref, onLayout };
}
