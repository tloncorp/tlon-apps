import { makePrettyTimeFromMs } from '@tloncorp/api/lib/utils';
import { AnalyticsEvent, trackEvent, useMutableRef } from '@tloncorp/shared';
import { throttle } from 'lodash';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { useNowPlayingController } from '../../../contexts/nowPlaying';

/** How the voice memo being played is going, as VoiceMemoBlock draws it. */
export type NativeVoiceMemoPlayback = {
  /** The memo's file. */
  src: string;
  status: 'playing' | 'paused' | 'loading' | null;
  /** How much has played, from 0 to 1. */
  played: number;
  /** The time played so far, shown in place of the length once loaded. */
  time: string | null;
};

/**
 * A scrub along a voice memo's waveform: `id` is "<seconds><US><src>", as the
 * waveform's tap target names it.
 */
export type NativeVoiceMemoScrub = {
  phase: 'begin' | 'move' | 'end';
  fraction: number;
  id: string;
};

type Controller = ReturnType<typeof useNowPlayingController>;

function parseId(id: string): { seconds: number; src: string } {
  const separator = id.indexOf('\u001f');
  return {
    seconds: Number(id.slice(0, separator)) || 0,
    src: id.slice(separator + 1),
  };
}

/**
 * Voice memo playback for the native list: one useNowPlayingController,
 * pointed at whichever memo was last pressed (only one plays at a time), so
 * play, seek and scrub act as VoiceMemoBlock's do.
 */
export function useNativeVoiceMemos() {
  const [activeSrc, setActiveSrc] = useState<string | null>(null);
  const controller = useNowPlayingController({ sourceUri: activeSrc });
  const controllerRef = useMutableRef(controller);
  const activeSrcRef = useMutableRef(activeSrc);

  // An action on another memo waits for the controller to point at it.
  const pending = useRef<
    { src: string; action: (controller: Controller) => void }[]
  >([]);
  useEffect(() => {
    const ready = pending.current.filter((item) => item.src === activeSrc);
    pending.current = pending.current.filter((item) => item.src !== activeSrc);
    ready.forEach((item) => item.action(controllerRef.current));
  }, [activeSrc, controllerRef]);
  const run = useCallback(
    (src: string, action: (controller: Controller) => void) => {
      if (src === activeSrcRef.current) {
        action(controllerRef.current);
      } else {
        // Only the memo pressed last gets its actions.
        pending.current = [
          ...pending.current.filter((item) => item.src === src),
          { src, action },
        ];
        setActiveSrc(src);
      }
    },
    [activeSrcRef, controllerRef]
  );

  const seek = useCallback(
    (src: string, fraction: number, seconds: number) =>
      run(src, (c) => {
        // the loaded duration can be 0 before expo-audio has determined it;
        // fall back to the memo's metadata duration
        const loaded =
          c.progress?.loadState === 'loaded' && c.isThisSourceLoaded
            ? c.progress.duration
            : 0;
        const duration = loaded > 0 ? loaded : seconds;
        if (duration > 0) c.seekTo(fraction * duration);
      }),
    [run]
  );

  const togglePlayback = useCallback(
    (src: string) =>
      run(src, (c) => {
        if (c.status === null || c.status === 'paused') {
          trackEvent(AnalyticsEvent.VoiceMemoPlaybackRequested);
        }
        c.togglePlayback();
      }),
    [run]
  );

  // throttled so scrubbing doesn't spam the native player with seeks
  const throttledSeek = useMemo(() => throttle(seek, 100), [seek]);
  const scrub = useCallback(
    ({ phase, fraction, id }: NativeVoiceMemoScrub) => {
      const { seconds, src } = parseId(id);
      switch (phase) {
        case 'begin':
          // pause a playing memo while scrubbing, resume on release
          run(src, (c) => c.beginScrub());
          throttledSeek(src, fraction, seconds);
          return;
        case 'move':
          throttledSeek(src, fraction, seconds);
          return;
        case 'end':
          throttledSeek.cancel();
          seek(src, fraction, seconds);
          run(src, (c) => c.endScrub());
          return;
      }
    },
    [run, seek, throttledSeek]
  );

  /** A press on a memo's play button (id: its src) or waveform. */
  const pressVoiceMemo = useCallback(
    (control: 'voicememo' | 'seek', id: string) => {
      if (control === 'voicememo') {
        togglePlayback(id);
        return;
      }
      const separator = id.indexOf('\u001f');
      const fraction = Number(id.slice(0, separator)) || 0;
      const { seconds, src } = parseId(id.slice(separator + 1));
      seek(src, fraction, seconds);
    },
    [seek, togglePlayback]
  );

  const { progress, status, isThisSourceLoaded } = controller;
  const playback = useMemo<NativeVoiceMemoPlayback | null>(() => {
    if (activeSrc == null) return null;
    const loaded =
      progress?.loadState === 'loaded' && isThisSourceLoaded ? progress : null;
    return {
      src: activeSrc,
      status,
      played:
        loaded && loaded.duration > 0
          ? Math.min(Math.max(loaded.currentTime / loaded.duration, 0), 1)
          : 0,
      time:
        progress?.loadState === 'loaded'
          ? makePrettyTimeFromMs(progress.currentTime * 1000)
          : null,
    };
  }, [activeSrc, isThisSourceLoaded, progress, status]);

  return { playback, pressVoiceMemo, scrubVoiceMemo: scrub };
}
