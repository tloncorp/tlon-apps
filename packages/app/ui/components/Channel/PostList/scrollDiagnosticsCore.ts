/**
 * Platform-free core of the conversation scroll diagnostics: the event
 * timeline, the data diff, and the analysis that decides whether rows moved on
 * screen without anything asking them to. Nothing here touches React or the
 * list library, so it can be unit tested.
 */

export type ScrollDiagFlag = 'jump' | 'flicker' | 'warn' | 'hitch';

export type ScrollDiagEvent = {
  seq: number;
  /** Milliseconds since the recorder was created. */
  t: number;
  list: string;
  type: string;
  message: string;
  flag?: ScrollDiagFlag;
  data?: Record<string, unknown>;
};

export type ScrollDiagCounts = Record<ScrollDiagFlag, number>;

type ScrollDiagListener = (event: ScrollDiagEvent) => void;

const DEFAULT_CAPACITY = 1500;

function defaultNow() {
  return globalThis.performance?.now?.() ?? Date.now();
}

function noCounts(): ScrollDiagCounts {
  return { jump: 0, flicker: 0, warn: 0, hitch: 0 };
}

export class ScrollDiagRecorder {
  private events: ScrollDiagEvent[] = [];
  private seq = 0;
  private counts: ScrollDiagCounts = noCounts();
  private listeners = new Set<ScrollDiagListener>();
  private origin: number;

  constructor(
    private capacity = DEFAULT_CAPACITY,
    private now: () => number = defaultNow
  ) {
    this.origin = now();
  }

  time() {
    return Math.round((this.now() - this.origin) * 10) / 10;
  }

  /**
   * `at` records something that happened earlier than it is being reported,
   * as with what the UI thread saw while this one was busy. The entry goes
   * where it belongs in time, so the timeline still reads in order.
   */
  record(
    input: Omit<ScrollDiagEvent, 'seq' | 't'> & { at?: number }
  ): ScrollDiagEvent {
    const { at, ...rest } = input;
    const event: ScrollDiagEvent = {
      seq: ++this.seq,
      t: at ?? this.time(),
      ...rest,
    };
    let index = this.events.length;
    while (index > 0 && this.events[index - 1].t > event.t) {
      index--;
    }
    this.events.splice(index, 0, event);
    // Trim in chunks so a full buffer does not pay for a shift on every event.
    if (this.events.length > this.capacity * 1.25) {
      this.events = this.events.slice(-this.capacity);
    }
    if (event.flag) {
      this.counts[event.flag] += 1;
    }
    this.listeners.forEach((listener) => listener(event));
    return event;
  }

  getEvents() {
    return this.events;
  }

  getCounts(): ScrollDiagCounts {
    return { ...this.counts };
  }

  /**
   * Events for the same conversation in the `windowMs` before `event`, oldest
   * first. Labels look like `channel#3`; the part before `#` is shared by the
   * list instance and the components around it.
   */
  contextFor(event: ScrollDiagEvent, windowMs: number, limit = 12) {
    const conversation = conversationOf(event.list);
    const context: ScrollDiagEvent[] = [];
    for (let i = this.events.length - 1; i >= 0; i--) {
      const candidate = this.events[i];
      if (candidate.seq >= event.seq) {
        continue;
      }
      if (event.t - candidate.t > windowMs || context.length >= limit) {
        break;
      }
      if (conversationOf(candidate.list) === conversation) {
        context.push(candidate);
      }
    }
    return context.reverse();
  }

  clear() {
    this.events = [];
    this.counts = noCounts();
  }

  subscribe(listener: ScrollDiagListener) {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }
}

function conversationOf(list: string) {
  return list.split('#')[0];
}

export function formatScrollDiagEvent(event: ScrollDiagEvent) {
  const flag = event.flag ? ` !${event.flag.toUpperCase()}` : '';
  return `#${event.seq} ${event.t.toFixed(0)}ms${flag} ${event.type}: ${event.message}`;
}

export function formatScrollDiagEvents(events: ScrollDiagEvent[]) {
  return events.map(formatScrollDiagEvent).join('\n');
}

/** Describes which watched values changed, e.g. `isNearEnd true→false`. */
export function describeChanges(
  prev: Record<string, unknown>,
  next: Record<string, unknown>
) {
  const changes: string[] = [];
  for (const key of Object.keys(next)) {
    if (!Object.is(prev[key], next[key])) {
      changes.push(`${key} ${String(prev[key])}→${String(next[key])}`);
    }
  }
  return changes;
}

// --- Frame pacing -----------------------------------------------------------

/** A display frame that arrived later than the one before it allowed for. */
export type LateFrame = {
  /** When it arrived, on the recorder's clock. */
  t: number;
  /** Time since the frame before it. */
  gap: number;
  /** What that time should have been at the display's refresh rate. */
  interval: number;
};

/** A stall this long is worth a flag even when nothing was moving. */
const LONG_STALL_MS = 100;

/** How many frames the display went without between two it did get. */
export function missedFrames({ gap, interval }: Omit<LateFrame, 't'>) {
  return Math.max(1, Math.round(gap / interval) - 1);
}

export type FrameSummary = {
  seconds: number;
  frames: number;
  lateFrames: number;
  missedFrames: number;
  /** Total time frames arrived late by. */
  hitchMs: number;
  worstGapMs: number;
  /**
   * Late time per second watched, the figure Apple grades scrolling and
   * transitions by: under 5 reads as smooth, over 10 as plainly stuttering.
   */
  hitchMsPerSecond: number;
};

/** Running totals of what the UI thread's frame clock reported. */
export class FrameTally {
  private elapsedMs = 0;
  private frames = 0;
  private late = 0;
  private missed = 0;
  private hitchMs = 0;
  private worstGapMs = 0;

  add(frames: number, elapsedMs: number, late: Omit<LateFrame, 't'>[]) {
    this.frames += frames;
    this.elapsedMs += elapsedMs;
    for (const frame of late) {
      this.late += 1;
      this.missed += missedFrames(frame);
      this.hitchMs += frame.gap - frame.interval;
      this.worstGapMs = Math.max(this.worstGapMs, frame.gap);
    }
  }

  summary(): FrameSummary {
    const seconds = this.elapsedMs / 1000;
    const round = (value: number) => Math.round(value * 10) / 10;
    return {
      seconds: round(seconds),
      frames: this.frames,
      lateFrames: this.late,
      missedFrames: this.missed,
      hitchMs: round(this.hitchMs),
      worstGapMs: round(this.worstGapMs),
      hitchMsPerSecond: seconds > 0 ? round(this.hitchMs / seconds) : 0,
    };
  }

  reset() {
    this.elapsedMs = 0;
    this.frames = 0;
    this.late = 0;
    this.missed = 0;
    this.hitchMs = 0;
    this.worstGapMs = 0;
  }
}

const ACTIVITY_LOOKBACK_MS = 30_000;

/**
 * What was on the move at `t`, read back from the timeline: a conversation
 * being scrolled, a screen sliding in, or a conversation still being put in
 * place before it is shown. Null when nothing was, which is when a late frame
 * cannot be seen.
 */
export function activityAt(events: ScrollDiagEvent[], t: number) {
  const decided = new Map<string, string | null>();
  for (let i = events.length - 1; i >= 0; i--) {
    const event = events[i];
    if (event.t > t) {
      continue;
    }
    if (t - event.t > ACTIVITY_LOOKBACK_MS) {
      break;
    }
    const key = `${event.type === 'nav' ? 'nav' : 'list'}:${event.list}`;
    if (decided.has(key)) {
      continue;
    }
    const name = conversationOf(event.list);
    if (event.type === 'gesture') {
      decided.set(
        key,
        /^(drag|momentum) began/.test(event.message)
          ? `scrolling ${name}`
          : null
      );
    } else if (event.type === 'nav') {
      decided.set(
        key,
        event.message.endsWith('began') ? 'a screen was sliding in' : null
      );
    } else if (event.type === 'lifecycle') {
      decided.set(
        key,
        event.message.startsWith('list mounted') ? `opening ${name}` : null
      );
    } else if (
      event.type === 'visibility' &&
      event.message.startsWith('list first shown')
    ) {
      decided.set(key, null);
    }
  }
  const activities = [...decided.values()].filter(
    (activity): activity is string => activity !== null
  );
  // What the eye is on first: a list under a finger, then a moving screen.
  return (
    activities.find((activity) => activity.startsWith('scrolling')) ??
    activities.find((activity) => !activity.startsWith('opening')) ??
    activities[0] ??
    null
  );
}

/** A late frame as a timeline entry. */
export function describeLateFrame(
  frame: LateFrame,
  activity: string | null
): { message: string; flag?: ScrollDiagFlag } {
  const missed = missedFrames(frame);
  const visible = activity !== null && missed >= 2;
  return {
    message: `UI thread missed ${missed} frame${missed === 1 ? '' : 's'} (${Math.round(frame.gap)}ms between frames) ${activity ? `while ${activity}` : 'with nothing moving'}`,
    flag: visible || frame.gap >= LONG_STALL_MS ? 'hitch' : undefined,
  };
}
