import { SEARCH_MIN_GROUPS_VERSION } from '@tloncorp/api/lib/deskVersion';
import { isVersionBelow, parseVersion } from './semver';

export function deskVersionSupportsSearch(version?: string | null) {
  return (
    !!version &&
    parseVersion(version) !== null &&
    !isVersionBelow(version, SEARCH_MIN_GROUPS_VERSION)
  );
}
