// Desktop installs a bundled client independently of the ship's web desk.
export default function useAppUpdates() {
  return { needsUpdate: false, triggerUpdate: async () => {} };
}
