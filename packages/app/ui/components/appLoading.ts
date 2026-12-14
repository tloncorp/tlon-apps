// Shorter waits than this never show the flower, so a fast launch doesn't flash it.
export const SHOW_DELAY_MS = 150;
export const LEAVE_MS = 500;
// One loading screen often unmounts just before the next one mounts.
const HANDOFF_MS = 50;

export type AppLoadingState = {
  phase: 'hidden' | 'loading' | 'leaving';
  /** Counts separate waits, so each one starts a new drawing. */
  wait: number;
};

/**
 * Tracks whether any full-screen loading state is up. Launch passes through
 * several in a row (routing, hosting auth, session start, navigation restore),
 * mounted in different places, so each one holds and the wait ends when the
 * last lets go.
 */
export function createAppLoading() {
  let state: AppLoadingState = { phase: 'hidden', wait: 0 };
  let holds = 0;
  let startedAt = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const listeners = new Set<() => void>();

  const set = (next: AppLoadingState) => {
    state = next;
    listeners.forEach((listener) => listener());
  };

  const finish = () => {
    if (Date.now() - startedAt < SHOW_DELAY_MS) {
      set({ ...state, phase: 'hidden' });
      return;
    }
    set({ ...state, phase: 'leaving' });
    timer = setTimeout(() => set({ ...state, phase: 'hidden' }), LEAVE_MS);
  };

  return {
    getState: () => state,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    hold: () => {
      holds += 1;
      clearTimeout(timer);
      if (state.phase !== 'loading') {
        startedAt = Date.now();
        set({ phase: 'loading', wait: state.wait + 1 });
      }
      return () => {
        holds -= 1;
        if (holds === 0) {
          timer = setTimeout(finish, HANDOFF_MS);
        }
      };
    },
  };
}

export const appLoading = createAppLoading();
