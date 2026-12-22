import { describe, expect, test } from 'vitest';

import {
  FrameTally,
  ScrollDiagEvent,
  ScrollDiagRecorder,
  activityAt,
  describeChanges,
  describeLateFrame,
  missedFrames,
} from './scrollDiagnosticsCore';

describe('ScrollDiagRecorder', () => {
  test('counts flags and returns the lead-up to an event for one conversation', () => {
    let now = 0;
    const recorder = new ScrollDiagRecorder(100, () => now);
    recorder.record({ list: 'chat#1', type: 'data', message: 'old' });
    now = 900;
    recorder.record({ list: 'other#1', type: 'data', message: 'elsewhere' });
    recorder.record({ list: 'chat', type: 'page', message: 'start reached' });
    now = 1000;
    recorder.record({ list: 'chat#1', type: 'size', message: 'rows grew' });
    const jump = recorder.record({
      list: 'chat#1',
      type: 'shift',
      message: 'rows moved',
      flag: 'jump',
    });

    expect(recorder.getCounts()).toEqual({
      jump: 1,
      flicker: 0,
      warn: 0,
      hitch: 0,
    });
    expect(
      recorder.contextFor(jump, 500).map((event) => event.message)
    ).toEqual(['start reached', 'rows grew']);
  });

  test('keeps only the most recent events', () => {
    const recorder = new ScrollDiagRecorder(10, () => 0);
    for (let i = 0; i < 40; i++) {
      recorder.record({ list: 'chat', type: 'n', message: String(i) });
    }
    const events = recorder.getEvents();
    expect(events.length).toBeLessThanOrEqual(13);
    expect(events[events.length - 1].message).toBe('39');
  });
});

test('describeChanges lists only the values that changed', () => {
  expect(
    describeChanges(
      { isNearEnd: true, mvcp: undefined, rows: 10 },
      { isNearEnd: false, mvcp: true, rows: 10 }
    )
  ).toEqual(['isNearEnd true→false', 'mvcp undefined→true']);
});

describe('frame pacing', () => {
  const FRAME = 1000 / 60;

  test('counts the frames the display went without', () => {
    expect(missedFrames({ gap: FRAME * 2, interval: FRAME })).toBe(1);
    expect(missedFrames({ gap: FRAME * 4.1, interval: FRAME })).toBe(3);
    // Anything reported as late missed at least one.
    expect(missedFrames({ gap: FRAME * 1.5, interval: FRAME })).toBe(1);
  });

  test('totals late time per second watched', () => {
    const tally = new FrameTally();
    tally.add(60, 1000, []);
    tally.add(57, 1000, [
      { gap: FRAME * 2, interval: FRAME },
      { gap: FRAME * 3, interval: FRAME },
    ]);

    expect(tally.summary()).toEqual({
      seconds: 2,
      frames: 117,
      lateFrames: 2,
      missedFrames: 3,
      hitchMs: 50,
      worstGapMs: 50,
      hitchMsPerSecond: 25,
    });

    tally.reset();
    expect(tally.summary().hitchMsPerSecond).toBe(0);
  });

  test('places an entry reported late where it happened', () => {
    let now = 0;
    const recorder = new ScrollDiagRecorder(100, () => now);
    recorder.record({ list: 'chat#1', type: 'data', message: 'first' });
    now = 500;
    recorder.record({ list: 'chat#1', type: 'data', message: 'third' });
    recorder.record({
      list: 'ui',
      type: 'frames',
      message: 'second',
      flag: 'hitch',
      at: 200,
    });

    expect(recorder.getEvents().map((event) => event.message)).toEqual([
      'first',
      'second',
      'third',
    ]);
    expect(recorder.getCounts().hitch).toBe(1);
  });

  const timeline = (
    entries: Array<[t: number, list: string, type: string, message: string]>
  ): ScrollDiagEvent[] =>
    entries.map(([t, list, type, message], index) => ({
      seq: index + 1,
      t,
      list,
      type,
      message,
    }));

  test('names what was moving when a frame came late', () => {
    const events = timeline([
      [0, 'chat', 'nav', 'screen transition began'],
      [100, 'chat#1', 'lifecycle', 'list mounted with 30 rows (chat:latest)'],
      [400, 'chat', 'nav', 'screen transition ended'],
      [600, 'chat#1', 'visibility', 'list first shown 500ms after mounting'],
      [2000, 'chat#1', 'gesture', 'drag began'],
      [2300, 'chat#1', 'gesture', 'drag released'],
      [2310, 'chat#1', 'gesture', 'momentum began'],
      [3000, 'chat#1', 'gesture', 'momentum ended'],
    ]);

    expect(activityAt(events, 50)).toBe('a screen was sliding in');
    // The slide is what is on screen; the list behind it is still hidden.
    expect(activityAt(events, 300)).toBe('a screen was sliding in');
    expect(activityAt(events, 500)).toBe('opening chat');
    expect(activityAt(events, 1000)).toBeNull();
    expect(activityAt(events, 2100)).toBe('scrolling chat');
    expect(activityAt(events, 2305)).toBeNull();
    expect(activityAt(events, 2500)).toBe('scrolling chat');
    expect(activityAt(events, 3500)).toBeNull();
  });

  test('flags late frames that could be seen, and long stalls regardless', () => {
    const late = (frames: number) => ({
      t: 0,
      gap: FRAME * frames,
      interval: FRAME,
    });

    expect(describeLateFrame(late(2), 'scrolling chat')).toEqual({
      message:
        'UI thread missed 1 frame (33ms between frames) while scrolling chat',
      flag: undefined,
    });
    expect(describeLateFrame(late(3), 'scrolling chat').flag).toBe('hitch');
    expect(describeLateFrame(late(3), null)).toEqual({
      message:
        'UI thread missed 2 frames (50ms between frames) with nothing moving',
      flag: undefined,
    });
    expect(describeLateFrame(late(7), null).flag).toBe('hitch');
  });
});
