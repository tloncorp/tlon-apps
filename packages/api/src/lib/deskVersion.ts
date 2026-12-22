const SEMVER_RE = /^(\d+)\.(\d+)\.(\d+)(?:[-+].+)?$/;

// Parse a full semver string into its numeric core, or null if the entire
// string is not a valid semver (a partially parseable prefix like
// "11.2.2 dirty" returns null, not [11, 2, 2]).
export function parseVersion(version: string): [number, number, number] | null {
  const match = SEMVER_RE.exec(version.trim());
  if (!match) return null;
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

function compareCore(a: string, b: string): number {
  const parsedA = parseVersion(a);
  const parsedB = parseVersion(b);
  if (!parsedA || !parsedB) return 0;
  for (let i = 0; i < 3; i++) {
    if (parsedA[i] !== parsedB[i]) return parsedA[i] - parsedB[i];
  }
  return 0;
}

export function isVersionBelow(current: string, minimum: string): boolean {
  return compareCore(current, minimum) < 0;
}

// Oldest %groups desk this client supports. Ships reporting a lower docket
// version get the desk-outdated notice instead of an empty home (12.2.0 =
// first desk with /v10/init and the /v3/groups subscription, which the
// client currently requires with no fallback).
//
// By policy this is the previous desk release
// (docs/apps/desk-compatibility.md). This constant RECORDS the floor;
// it is NOT the lever for shipping a new desk dependency: a client change
// needing something only the current desk serves waits for that desk to
// become N-1, or carries a fallback tested against N-1. Raise it only as
// part of a release, once the desk release it names has shipped and the
// N-1 E2E job passes against it. The registry check
// (client/requests/floor.test.ts) fails any non-exempt declared desk request
// whose `since` is above it unless it names a guard.
export const MIN_GROUPS_VERSION = '12.2.0';

// The first %groups release with %buckets and /v11/init (/v10 plus Buckets
// and their writer roles). It sits above MIN_GROUPS_VERSION, so the supported
// 12.2.x band passes the desk gate without %buckets at all: everything
// buckets-specific is gated on this version (getDeskSupportsBuckets), not on
// the gate alone. Guarded registry entries name it as their `since`. Must
// move in lockstep with desk/desk.docket-0's version if the release number
// changes.
export const BUCKETS_MIN_GROUPS_VERSION = '12.3.0';

// The first %groups release whose %steward carries a task's delivery block.
// The mirror and the edit loop arrived a release earlier, but an edit sent
// to that release drops the destination and still answers "created", so the
// owner's task screens are gated on this one. Guarded registry entries name
// it as their `since`.
export const AUTOMATIONS_MIN_GROUPS_VERSION = '12.3.1';

// The first %groups release whose init and changes scries count every seat,
// not just the 15 they keep (TLON-6779). Below it, a member count of exactly
// 15 may be that cap (getDeskCountsAllSeats). Must move in lockstep with
// desk/desk.docket-0's version if the release number changes.
export const FULL_MEMBER_COUNT_MIN_GROUPS_VERSION = '12.4.0';

// The first %groups release that serves a big roster in parts: the light ui
// group and the seat pages (TLON-4698, desk side in tloncorp/tlon-apps#6752).
// 12.4.0 ships without them, and 12.5.0 is the first release with #6752. It
// must name the release that actually ships #6752. Guarded registry entries
// name it as their `since`. Must move in lockstep with desk/desk.docket-0's
// version if the release number changes.
export const ROSTER_PAGES_MIN_GROUPS_VERSION = '12.5.0';

// The first %groups release whose %steward has the prompts module: the
// owner-side mirror of a bot's OpenClaw prompt files and the edit relay
// (/steward/~/v1/prompts). Guarded registry entries name it as their `since`.
// Must move in lockstep with desk/desk.docket-0's version if the release
// number changes.
export const STEWARD_PROMPTS_MIN_GROUPS_VERSION = '12.4.0';

// The first %groups release whose %steward pages one cron job's lens runs
// (/v1/lens/cron) and relays a test run of a task (the %test edit). 12.4.0
// shipped without them. Guarded registry entries name it as their `since`.
// Must move in lockstep with desk/desk.docket-0's version if the release
// number changes.
export const TASK_RUNS_MIN_GROUPS_VERSION = '12.5.0';

// The first %groups release whose %steward serves its trusted bots
// (/v1/bots), which workspace config reads to name the bot a workspace is
// for. Guarded registry entries name it as their `since`. Must move in
// lockstep with desk/desk.docket-0's version if the release number changes.
export const STEWARD_BOTS_MIN_GROUPS_VERSION = '12.5.0';

// The first %groups release whose %steward has the commands module: every
// slash command list it holds, its own and each trusted bot's
// (/v1/commands), and the local feed of their changes. Guarded registry
// entries name it as their `since`. Must move in lockstep with
// desk/desk.docket-0's version if the release number changes.
export const BOT_COMMANDS_MIN_GROUPS_VERSION = '12.6.0';

// The first %groups release whose %steward has the models module: each
// trusted bot's default and pinned models (/v1/models), the local feed of
// their changes, and the relay of a change to one conversation's model with
// the bot's answer. Guarded registry entries name it as their `since`. Must
// move in lockstep with desk/desk.docket-0's version if the release number
// changes.
export const BOT_MODELS_MIN_GROUPS_VERSION = '12.6.0';

// The first %groups release whose %lanyard keeps the contact discovery cursor
// and takes a whole address book (%lanyard-query-2's %whose-set). Below it,
// the client keeps the cursor itself. Guarded registry entries name it as
// their `since`. Must move in lockstep with desk/desk.docket-0's version if
// the release number changes.
export const DISCOVERY_CURSOR_MIN_GROUPS_VERSION = '12.6.0';

// First %groups release with the ship-local %search index.
export const SEARCH_MIN_GROUPS_VERSION = '12.7.0';

// The first %groups release whose %reel runs the whole lure flow
// (TLON-6761): grouper-enable is poked at %reel, and %grouper only hands its
// old state over before it is deleted. Guarded registry entries name it as
// their `since`. Must move in lockstep with desk/desk.docket-0's version if
// the release number changes.
export const LURE_ON_REEL_MIN_GROUPS_VERSION = '12.8.0';
