import type {
  StewardCommandArg,
  StewardCommandArgType,
  StewardCompletionValue,
} from '@tloncorp/api';

// What the bot's parser separates words with
// (packages/harness/desk/lib/harness-command-parser.hoon, `white`).
const WHITE = /[ \t\n\r]/;
const WORDS = /[^ \t\n\r]+/g;

/** A command whose arguments can be completed. */
export interface SlashCommandWithArgs {
  command: `/${string}`;
  args?: readonly StewardCommandArg[];
}

/** An argument the user writes themselves rather than picks. */
export type SlashCommandFreeKind = 'word' | 'numb' | 'ship' | 'line';

/** What a candidate is: a fixed word, a subcommand, or a word of the user's own. */
export type SlashCommandArgumentKind = 'tell' | 'cmd' | SlashCommandFreeKind;

export interface SlashCommandArgumentCandidate {
  value: string;
  kind: SlashCommandArgumentKind;
  // A subcommand's description; a fixed word has none.
  description?: string;
  // Another argument may follow it, so selecting it adds a space.
  more: boolean;
  // The word as the user typed it, read as a free kind; selecting it changes
  // nothing.
  own?: boolean;
  // A value the bot offered when asked, rather than one it declared.
  live?: boolean;
}

/**
 * Where a live argument sits in a command's declaration: the command and any
 * subcommands down to its argument list, and its 1-based place in that list.
 */
export interface SlashCommandLiveArgument {
  names: string[];
  index: number;
}

export interface SlashCommandArgumentCompletion {
  command: `/${string}`;
  // What the argument at the cursor is, as the bot describes it.
  help: string | null;
  // The word at the cursor, up to the cursor.
  query: string;
  // The whole word at the cursor, which a selection replaces.
  start: number;
  end: number;
  // The candidates that start with `query`: the declared ones in the bot's
  // order of preference, then the live values it offered.
  candidates: SlashCommandArgumentCandidate[];
  // How many declared and live candidates there are before `query` filters
  // them.
  total: number;
  // Beside fixed candidates, the kind of word the user may write instead,
  // named when nothing typed is offered as their own and no candidate is
  // typed in full; null otherwise.
  freeKind: SlashCommandFreeKind | null;
  // The argument at the cursor when the bot offers values for it on demand.
  live: SlashCommandLiveArgument | null;
  // Its values are being read and none are known yet.
  loading: boolean;
  // The text is a whole command as it stands: nothing is typed at the cursor
  // or after it, and every argument still to come may be left out.
  whole: boolean;
}

export interface SlashCommandArgumentSelection {
  text: string;
  delta: number;
  cursorPosition: number;
}

// Where the parser stands after some words: the declared arguments still to
// come, from `from` on, or inside a `line`, which runs to the end of the
// message.
// `names` are the command and the subcommands that led to `entries`.
type ParseState =
  | {
      entries: readonly StewardCommandArg[];
      from: number;
      names: readonly string[];
    }
  | 'line';

function alternatives(type: StewardCommandArgType): StewardCommandArgType[] {
  if (typeof type === 'object' && 'fork' in type) {
    return type.fork.flatMap(alternatives);
  }
  return [type];
}

// A ship as `who` reads one: any case, with or without the sig. The syllables
// themselves are not checked.
function isShip(word: string): boolean {
  return /^~?[a-z]{3}(?:[a-z]{3})?(?:-{1,2}[a-z]{6})*$/i.test(word);
}

// Whether a word reads as an argument of this type, whatever follows it. A
// type this client does not know reads nothing.
function reads(type: StewardCommandArgType, word: string): boolean {
  if (type === 'line' || type === 'word') return true;
  if (type === 'numb') return /^\d+$/.test(word);
  if (type === 'ship') return isShip(word);
  if (typeof type !== 'object') return false;
  if ('tell' in type) return type.tell === word;
  if ('cmd' in type) return type.cmd.some((sub) => sub.name === word);
  return false;
}

// A subcommand's or a line's arguments run to the end of the message, so
// whatever is declared after it can only be left out.
function restIsOptional(
  entries: readonly StewardCommandArg[],
  index: number
): boolean {
  return entries.slice(index + 1).every((entry) => entry.optional);
}

// Every way the parser can read one more word, earlier alternatives first, as
// `args` in the parser tries them: each alternative of an argument, then, if
// it is optional, the arguments after it.
function advance(state: ParseState, word: string): ParseState[] {
  if (state === 'line') return ['line'];
  const next: ParseState[] = [];
  const { entries, names } = state;
  for (let i = state.from; i < entries.length; i++) {
    for (const type of alternatives(entries[i].type)) {
      if (!reads(type, word)) continue;
      if (type === 'line') {
        if (restIsOptional(entries, i)) next.push('line');
      } else if (typeof type === 'object' && 'cmd' in type) {
        const sub = type.cmd.find((entry) => entry.name === word);
        if (sub && restIsOptional(entries, i)) {
          next.push({ entries: sub.args, from: 0, names: [...names, word] });
        }
      } else {
        next.push({ entries, from: i + 1, names });
      }
    }
    if (!entries[i].optional) break;
  }
  return next;
}

function isFreeKind(type: StewardCommandArgType): type is SlashCommandFreeKind {
  return (
    type === 'word' || type === 'numb' || type === 'ship' || type === 'line'
  );
}

function addCandidate(
  out: SlashCommandArgumentCandidate[],
  earlier: StewardCommandArgType[],
  candidate: SlashCommandArgumentCandidate
) {
  // A word an earlier alternative reads would be read there instead.
  if (earlier.some((type) => reads(type, candidate.value))) return;
  out.push(candidate);
}

// What the parser could read next from each state, in order of preference:
// the fixed words and subcommands, the kinds the user writes themselves, and
// the first live argument among them, whose values follow as `more` says.
function offers(states: ParseState[]): {
  help: string | null;
  candidates: SlashCommandArgumentCandidate[];
  free: SlashCommandFreeKind[];
  live: (SlashCommandLiveArgument & { more: boolean }) | null;
} {
  let help: string | null = null;
  let live: (SlashCommandLiveArgument & { more: boolean }) | null = null;
  const candidates: SlashCommandArgumentCandidate[] = [];
  const free: SlashCommandFreeKind[] = [];
  const earlier: StewardCommandArgType[] = [];
  for (const state of states) {
    if (state === 'line') continue;
    const { entries, names } = state;
    for (let i = state.from; i < entries.length; i++) {
      const entry = entries[i];
      const more = i + 1 < entries.length;
      const subsRead = restIsOptional(entries, i);
      for (const type of alternatives(entry.type)) {
        if (typeof type === 'object' && 'tell' in type) {
          addCandidate(candidates, earlier, {
            value: type.tell,
            kind: 'tell',
            more,
          });
        } else if (typeof type === 'object' && 'cmd' in type) {
          if (!subsRead) continue;
          for (const sub of type.cmd) {
            addCandidate(candidates, earlier, {
              value: sub.name,
              kind: 'cmd',
              description: sub.description,
              more: sub.args.length > 0,
            });
          }
        } else if (isFreeKind(type)) {
          if (type === 'line' && !subsRead) continue;
          if (!free.includes(type)) free.push(type);
        } else {
          continue;
        }
        help ??= entry.help || null;
        if (entry.live) {
          live ??= { names: [...names], index: i + 1, more };
        }
        earlier.push(type);
      }
      if (!entry.optional) break;
    }
  }
  return { help, candidates, free, live };
}

// The words before the cursor, split as the parser reads them, and where the
// parser stands after the finished ones. Null when the text is not a known
// command with arguments or the cursor is still in its name.
function readCommand(
  text: string,
  cursor: number,
  commands: readonly SlashCommandWithArgs[]
): {
  command: SlashCommandWithArgs;
  // The word at the cursor, if the cursor is in one.
  typing: { word: string; start: number } | undefined;
  states: ParseState[];
} | null {
  if (text[0] !== '/') return null;
  const head = text.slice(0, cursor);
  const nameEnd = head.search(WHITE);
  if (nameEnd === -1) return null;
  const command = commands.find((c) => c.command === head.slice(0, nameEnd));
  if (!command?.args?.length) return null;

  const words = [...head.slice(nameEnd).matchAll(WORDS)].map((match) => ({
    word: match[0],
    start: nameEnd + (match.index ?? 0),
  }));
  const typing = WHITE.test(head[head.length - 1]) ? undefined : words.pop();

  let states: ParseState[] = [
    { entries: command.args, from: 0, names: [command.command.slice(1)] },
  ];
  for (const { word } of words) {
    states = states.flatMap((state) => advance(state, word));
  }
  return { command, typing, states };
}

/** A bot's values for a live argument, or `loading` while none are known. */
export type SlashCommandLiveValues =
  | readonly StewardCompletionValue[]
  | 'loading';

// A ship is matched without its sig, which the parser reads either way.
function matchable(candidate: SlashCommandArgumentCandidate, word: string) {
  return candidate.kind === 'ship' ? word.replace(/^~/, '') : word;
}

// Whether the candidate is the word typed. The parser matches fixed words
// case-sensitively, so a value differing only in case is another word.
function isTyped(candidate: SlashCommandArgumentCandidate, query: string) {
  return matchable(candidate, candidate.value) === matchable(candidate, query);
}

// Candidates the typed part of a word begins, in any case. A word typed out
// in full leads, ahead of longer words it begins, so it is the one Enter
// stands on.
function fittingFirst(
  candidates: SlashCommandArgumentCandidate[],
  query: string
): SlashCommandArgumentCandidate[] {
  return candidates
    .filter((c) =>
      matchable(c, c.value)
        .toLowerCase()
        .startsWith(matchable(c, query).toLowerCase())
    )
    .sort((a, b) => Number(isTyped(b, query)) - Number(isTyped(a, query)));
}

/**
 * What can be completed at the cursor once a slash command's name is typed:
 * the declared argument the cursor is in, its help, and the fixed words and
 * subcommands that fit there, mirroring the bot's parser
 * (packages/harness/desk/lib/harness-command-parser.hoon). Where that
 * argument is live, `live` gives its values as last read from the bot; they
 * follow the declared candidates, less any the bot declared, and only
 * suggest: a word not among them still sends. Null when the text is not a
 * known command with arguments, the cursor is still in the name or in free
 * text past a `line`'s first word, or nothing can follow.
 */
export function completeSlashCommandArgument(
  text: string,
  cursor: number,
  commands: readonly SlashCommandWithArgs[],
  live?: SlashCommandLiveValues
): SlashCommandArgumentCompletion | null {
  const read = readCommand(text, cursor, commands);
  if (!read) return null;
  const { command, typing, states } = read;
  const start = typing?.start ?? cursor;
  const query = typing?.word ?? '';
  const end =
    cursor + (text.slice(cursor).match(/^[^ \t\n\r]*/)?.[0].length ?? 0);

  const offered = offers(states);
  const { help, candidates, free } = offered;
  if (help === null && candidates.length === 0) return null;

  const liveArgument = offered.live;
  const liveCandidates: SlashCommandArgumentCandidate[] = [];
  if (liveArgument && live && live !== 'loading') {
    const taken = new Set(candidates.map((c) => c.value));
    for (const entry of live) {
      const value = String(entry.value);
      if (taken.has(value)) continue;
      taken.add(value);
      liveCandidates.push({
        value,
        kind: entry.type,
        ...(entry.help ? { description: entry.help } : {}),
        more: liveArgument.more,
        live: true,
      });
    }
  }
  const fitting = fittingFirst(candidates, query);
  const fittingLive = fittingFirst(liveCandidates, query);
  const total = candidates.length + liveCandidates.length;

  // Where the user may also write a word of their own beside the choices,
  // say so: as a candidate for what is typed, or by naming the kind that
  // could be. The user's own word sits between the declared and the live
  // candidates, so live values landing later do not move it.
  let freeKind: SlashCommandFreeKind | null = null;
  const shown = [...fitting];
  if (
    total > 0 &&
    free.length > 0 &&
    ![...fitting, ...fittingLive].some((c) => isTyped(c, query))
  ) {
    const kind = query ? free.find((type) => reads(type, query)) : undefined;
    if (kind) {
      shown.push({ value: query, kind, more: false, own: true });
    } else {
      freeKind = free[0];
    }
  }
  shown.push(...fittingLive);
  return {
    command: command.command,
    help,
    query,
    start,
    end,
    candidates: shown,
    total,
    freeKind,
    live: liveArgument
      ? { names: liveArgument.names, index: liveArgument.index }
      : null,
    loading: liveArgument !== null && live === 'loading',
    whole:
      query === '' &&
      /^[ \t\n\r]*$/.test(text.slice(cursor)) &&
      states.some(
        (state) =>
          state === 'line' ||
          state.entries.slice(state.from).every((entry) => entry.optional)
      ),
  };
}

/**
 * The arguments still to come after the cursor, as the bot's usage line
 * writes them: `<help>` for a needed one, `[help]` for an optional one. Null
 * unless the cursor ends the text after whitespace, the words typed so far
 * parse, and something other than the rest of a `line` can follow.
 */
export function slashCommandArgumentHint(
  text: string,
  cursor: number,
  commands: readonly SlashCommandWithArgs[]
): string | null {
  if (cursor !== text.length || !WHITE.test(text[cursor - 1] ?? '')) {
    return null;
  }
  const state = readCommand(text, cursor, commands)?.states[0];
  if (!state || state === 'line') return null;
  const rest = state.entries.slice(state.from);
  if (rest.length === 0) return null;
  return rest
    .map((entry) => (entry.optional ? `[${entry.help}]` : `<${entry.help}>`))
    .join(' ');
}

/**
 * Replaces the word at the cursor with a candidate, adding a space when
 * another argument may follow and none is there already. The cursor lands
 * after the candidate and its space.
 */
export function applySlashCommandArgument(
  text: string,
  completion: Pick<SlashCommandArgumentCompletion, 'start' | 'end'>,
  candidate: SlashCommandArgumentCandidate
): SlashCommandArgumentSelection {
  const before = text.slice(0, completion.start);
  const after = text.slice(completion.end);
  const spaced = candidate.more && !WHITE.test(after[0] ?? '');
  const insert = spaced ? `${candidate.value} ` : candidate.value;
  const newText = before + insert + after;
  const following =
    candidate.more && !spaced
      ? (after.match(/^[ \t\n\r]+/)?.[0].length ?? 0)
      : 0;
  return {
    text: newText,
    delta: newText.length - text.length,
    cursorPosition: before.length + insert.length + following,
  };
}
