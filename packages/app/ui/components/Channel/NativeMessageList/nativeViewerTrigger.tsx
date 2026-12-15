import { GestureTrigger } from '@tloncorp/ui';
import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

/** Where pressed media is, in the native list's coordinates. */
export type NativeMediaFrame = {
  x: number;
  y: number;
  width: number;
  height: number;
};

type PendingOpen = {
  id: string;
  frame: NativeMediaFrame;
  open: () => void;
};

/**
 * Opens the media viewer from media a native row drew, as develop's
 * GestureTrigger does around an image or video: the viewer measures the
 * trigger to grow from it. A native row has no React view to measure, so an
 * invisible one is put where the media is and pressed in its place.
 */
export function useNativeViewerTrigger() {
  const [pending, setPending] = useState<PendingOpen | null>(null);
  const openFrom = useCallback(
    (
      id: string | undefined,
      frame: NativeMediaFrame | undefined,
      open: () => void
    ) => {
      if (!id || !frame) {
        open();
        return;
      }
      setPending({ id, frame, open });
    },
    []
  );
  const clear = useCallback(() => setPending(null), []);
  const trigger = pending ? (
    <View
      key={`${pending.id}:${pending.frame.x}:${pending.frame.y}`}
      pointerEvents="none"
      style={[styles.trigger, { left: pending.frame.x, top: pending.frame.y }]}
    >
      <GestureTrigger id={pending.id}>
        <PressOnMount
          width={pending.frame.width}
          height={pending.frame.height}
          onDone={clear}
          onPress={pending.open}
        />
      </GestureTrigger>
    </View>
  ) : null;
  return { openFrom, trigger };
}

/**
 * GestureTrigger hands its child the press that registers the trigger and
 * then calls `onPress`; this presses it once it is laid out.
 */
function PressOnMount({
  width,
  height,
  onPress,
  onDone,
}: {
  width: number;
  height: number;
  onPress?: () => void;
  onDone: () => void;
}) {
  // Pressed once, when it mounts; GestureTrigger hands over a new press on
  // each of its renders.
  const pressed = useRef(false);
  useEffect(() => {
    if (pressed.current) return;
    pressed.current = true;
    onPress?.();
  }, [onPress]);
  // The viewer measures the trigger when it opens; kept until then.
  useEffect(() => {
    const timeout = setTimeout(onDone, 2000);
    return () => clearTimeout(timeout);
  }, [onDone]);
  return <View style={{ width, height }} />;
}

const styles = StyleSheet.create({
  trigger: { position: 'absolute' },
});
