export const LEAVE_MS = 650;
// One loading screen often unmounts just before the next one mounts.
const HANDOFF_MS = 50;

export type AppLoadingState = {
  phase: 'hidden' | 'loading' | 'leaving';
  /** Counts separate waits. The first one follows the native splash. */
  wait: number;
  /** Whether the screen being revealed has the flower in the same place. */
  keepsFlower: boolean;
};

/**
 * Tracks whether any full-screen loading state is up. Launch passes through
 * several in a row (routing, hosting auth, session start, navigation restore),
 * mounted in different places, so each one holds and the wait ends when the
 * last lets go.
 */
export function createAppLoading() {
  let state: AppLoadingState = {
    phase: 'hidden',
    wait: 0,
    keepsFlower: false,
  };
  let holds = 0;
  let flowerScreens = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const listeners = new Set<() => void>();

  const set = (next: Partial<AppLoadingState>) => {
    state = { ...state, ...next };
    listeners.forEach((listener) => listener());
  };

  const finish = () => {
    set({ phase: 'leaving', keepsFlower: flowerScreens > 0 });
    timer = setTimeout(() => set({ phase: 'hidden' }), LEAVE_MS);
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
        set({ phase: 'loading', wait: state.wait + 1 });
      }
      return () => {
        holds -= 1;
        if (holds === 0) {
          timer = setTimeout(finish, HANDOFF_MS);
        }
      };
    },
    /** Call while a screen that has the flower in the same place is mounted. */
    keepFlower: () => {
      flowerScreens += 1;
      return () => {
        flowerScreens -= 1;
      };
    },
  };
}

export const appLoading = createAppLoading();
