import { getClientGeneration } from './urbit';

// The probe also distinguishes mixed builds reporting the same desk version.
let last: { generation: number; supported: boolean; until: number } | undefined;

export function getPresenceLensCapability(): boolean | null {
  return last?.generation === getClientGeneration() && last.until > Date.now()
    ? last.supported
    : null;
}

export function rememberPresenceLensCapability(
  generation: number,
  supported: boolean
) {
  if (generation === getClientGeneration()) {
    last = { generation, supported, until: Date.now() + 60_000 };
  }
}
