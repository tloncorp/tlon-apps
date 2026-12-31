import {
  type SlashCommandArgumentCandidate,
  type SlashCommandArgumentCompletion,
  type SlashCommandManifest,
  type SlashCommandOption,
  applySlashCommandArgument,
  completeSlashCommandArgument,
  slashCommandArgumentHint,
} from '@tloncorp/shared/domain';
import { useCallback, useMemo, useState } from 'react';

import {
  type BotCommandValuesSource,
  useBotCommandValues,
} from '../../../features/botCommands/useBotCommandValues';

export type {
  SlashCommandArgumentCandidate,
  SlashCommandArgumentCompletion,
  SlashCommandManifest,
  SlashCommandOption,
};

export interface SlashCommandState {
  isActive: boolean;
  query: string;
}

export interface SlashCommandSelection {
  text: string;
  delta: number;
  cursorPosition: number;
  // Where the replaced text ended in the old text: what lay after it moved
  // by `delta`.
  replacedEnd: number;
}

// Commands trigger only at message start (index 0). The leading token runs from
// the initial '/' to the first whitespace; only `[a-zA-Z0-9-]` is allowed in
// it. Anything else — a non-leading slash, a space, an illegal char — makes the
// state inactive. This is the single source of truth for "is the popup open".
export function computeSlashCommandState(
  text: string,
  cursorPosition?: number
): SlashCommandState {
  const inactive: SlashCommandState = { isActive: false, query: '' };

  if (text[0] !== '/') {
    return inactive;
  }

  const whitespaceIndex = text.search(/\s/);
  const token = whitespaceIndex === -1 ? text : text.slice(0, whitespaceIndex);
  if (!/^\/[a-zA-Z0-9-]*$/.test(token)) {
    return inactive;
  }

  // Native TextInput doesn't give us a cursor, so fall back to end-of-text —
  // which degrades the same way mentions do.
  const cursor = cursorPosition ?? text.length;
  if (cursor < 1 || cursor > token.length) {
    return inactive;
  }

  return { isActive: true, query: text.slice(1, cursor) };
}

function slashCommandTier(
  option: SlashCommandOption,
  query: string
): number | null {
  const name = option.command.slice(1).toLowerCase();
  const title = option.title.toLowerCase();
  const keywords = (option.keywords ?? []).map((k) => k.toLowerCase());

  if (name.startsWith(query)) {
    return 0;
  }
  if (title.startsWith(query) || keywords.some((k) => k.startsWith(query))) {
    return 1;
  }
  if (
    name.includes(query) ||
    title.includes(query) ||
    keywords.some((k) => k.includes(query))
  ) {
    return 2;
  }
  return null;
}

// Ranks matches by tier (name-prefix > title/keyword-prefix > substring), then
// by static priority, then alphabetically. Empty query returns everything by
// priority. Case-insensitive.
export function rankSlashCommands(
  commands: SlashCommandOption[],
  query: string
): SlashCommandOption[] {
  const normalized = query.trim().toLowerCase();

  if (normalized.length === 0) {
    return [...commands].sort(
      (a, b) => a.priority - b.priority || a.command.localeCompare(b.command)
    );
  }

  const ranked: { option: SlashCommandOption; tier: number }[] = [];
  for (const option of commands) {
    const tier = slashCommandTier(option, normalized);
    if (tier !== null) {
      ranked.push({ option, tier });
    }
  }

  ranked.sort(
    (a, b) =>
      a.tier - b.tier ||
      a.option.priority - b.option.priority ||
      a.option.command.localeCompare(b.option.command)
  );

  return ranked.map((r) => r.option);
}

// Replaces the entire leading command token with the option's insert text
// (default `${command} `), preserving any text after the token and avoiding a
// double space. Returns the new text, the length delta so callers can shift
// mentions, and the cursor position immediately after the inserted command
// (before any preserved trailing message text).
export function applySlashCommandSelection(
  text: string,
  option: SlashCommandOption
): SlashCommandSelection {
  const whitespaceIndex = text.search(/\s/);
  const tokenLength = whitespaceIndex === -1 ? text.length : whitespaceIndex;
  const after = text.slice(tokenLength);

  let insert = option.insertText ?? `${option.command} `;
  let cursorPosition = insert.length;
  if (/\s$/.test(insert) && /^\s/.test(after)) {
    insert = insert.replace(/\s+$/, '');
    cursorPosition = insert.length + (after.match(/^\s+/)?.[0].length ?? 0);
  }

  const newText = insert + after;
  return {
    text: newText,
    delta: newText.length - text.length,
    cursorPosition,
    replacedEnd: tokenLength,
  };
}

// For in-input highlighting: the leading token must exactly equal a known
// command and be followed by whitespace or end-of-text. Returns the token
// length, or null when there's nothing valid to highlight.
export function getActiveCommandLength(
  text: string,
  commands?: SlashCommandOption[]
): number | null {
  if (!commands || commands.length === 0) {
    return null;
  }
  if (text[0] !== '/') {
    return null;
  }

  const whitespaceIndex = text.search(/\s/);
  const token = whitespaceIndex === -1 ? text : text.slice(0, whitespaceIndex);
  const isCommand = commands.some((c) => c.command === token);
  return isCommand ? token.length : null;
}

const EMPTY_COMMANDS: SlashCommandOption[] = [];

interface SlashCommandInput {
  text: string;
  cursorPosition?: number;
}

export function useSlashCommands({
  manifest,
  completeArguments = true,
  valuesSource = null,
}: {
  manifest?: SlashCommandManifest | null;
  // Off, no argument is completed and no live value is read; command names
  // still are.
  completeArguments?: boolean;
  // Where the values of a live argument are read from, if anywhere.
  valuesSource?: BotCommandValuesSource | null;
}) {
  const commands = manifest?.commands ?? EMPTY_COMMANDS;
  // The text and cursor the popup follows; null while it is closed.
  const [input, setInput] = useState<SlashCommandInput | null>(null);
  // Keep the popup closed after Escape until the leading slash is removed.
  const [wasDismissedByEscape, setWasDismissedByEscape] = useState(false);

  const nameState = useMemo(
    () =>
      input ? computeSlashCommandState(input.text, input.cursorPosition) : null,
    [input]
  );

  // Past a command's name, its declared arguments, if it has any.
  const declaredCompletion = useMemo(
    () =>
      completeArguments && input && !nameState?.isActive
        ? completeSlashCommandArgument(
            input.text,
            input.cursorPosition ?? input.text.length,
            commands
          )
        : null,
    [completeArguments, input, nameState, commands]
  );

  const liveValues = useBotCommandValues({
    source: valuesSource,
    argument: declaredCompletion?.live ?? null,
    enabled: completeArguments,
  });

  // With the bot's values for a live argument, or the read for them.
  const argumentCompletion = useMemo(
    () =>
      input && declaredCompletion?.live && liveValues
        ? completeSlashCommandArgument(
            input.text,
            input.cursorPosition ?? input.text.length,
            commands,
            liveValues
          )
        : declaredCompletion,
    [input, declaredCompletion, liveValues, commands]
  );

  // The command whose argument is being completed.
  const argumentCommand = useMemo(
    () =>
      argumentCompletion
        ? (commands.find((c) => c.command === argumentCompletion.command) ??
          null)
        : null,
    [argumentCompletion, commands]
  );

  const argumentHint = useMemo(
    () =>
      input
        ? slashCommandArgumentHint(
            input.text,
            input.cursorPosition ?? input.text.length,
            commands
          )
        : null,
    [input, commands]
  );

  const isNameModeActive = nameState?.isActive ?? false;
  const isSlashCommandModeActive =
    isNameModeActive || argumentCompletion !== null;
  const slashCommandQuery = isNameModeActive ? (nameState?.query ?? '') : '';

  const rankedSlashCommands = useMemo(
    () =>
      isNameModeActive ? rankSlashCommands(commands, slashCommandQuery) : [],
    [isNameModeActive, commands, slashCommandQuery]
  );

  const hasSlashCommandCandidates =
    rankedSlashCommands.length > 0 ||
    (argumentCompletion?.candidates.length ?? 0) > 0;
  // An argument with nothing to pick still shows its help, the kind of word
  // the user may write, or that its values are being read.
  const isSlashCommandPopupVisible =
    hasSlashCommandCandidates ||
    !!argumentCompletion?.help ||
    !!argumentCompletion?.freeKind ||
    !!argumentCompletion?.loading;

  const resetSlashCommandMode = useCallback(() => {
    setInput(null);
    setWasDismissedByEscape(false);
  }, []);

  const handleSlashCommandInput = useCallback(
    (text: string, cursorPosition?: number) => {
      // Escape suppression clears the moment the leading slash is gone.
      if (text[0] !== '/') {
        setWasDismissedByEscape(false);
        setInput(null);
        return;
      }

      if (wasDismissedByEscape) {
        setInput(null);
        return;
      }

      setInput({ text, cursorPosition });
    },
    [wasDismissedByEscape]
  );

  // The popup follows the selection, so a command's first argument is
  // offered as soon as its name is picked.
  const handleSelectSlashCommand = useCallback(
    (option: SlashCommandOption, text: string): SlashCommandSelection => {
      const selection = applySlashCommandSelection(text, option);
      setInput({
        text: selection.text,
        cursorPosition: selection.cursorPosition,
      });
      setWasDismissedByEscape(false);
      return selection;
    },
    []
  );

  const handleSelectSlashCommandArgument = useCallback(
    (
      candidate: SlashCommandArgumentCandidate,
      text: string
    ): SlashCommandSelection | null => {
      if (!argumentCompletion) {
        return null;
      }
      const selection = applySlashCommandArgument(
        text,
        argumentCompletion,
        candidate
      );
      setInput({
        text: selection.text,
        cursorPosition: selection.cursorPosition,
      });
      setWasDismissedByEscape(false);
      return { ...selection, replacedEnd: argumentCompletion.end };
    },
    [argumentCompletion]
  );

  // Whether the candidate is the word at the cursor, already typed out: the
  // user's own word, or a fixed one typed in full.
  const isTypedInFull = useCallback(
    (candidate: SlashCommandArgumentCandidate) =>
      candidate.value === argumentCompletion?.query,
    [argumentCompletion]
  );

  const handleSlashCommandEscape = useCallback(() => {
    setInput(null);
    setWasDismissedByEscape(true);
  }, []);

  return {
    isSlashCommandModeActive,
    slashCommandQuery,
    rankedSlashCommands,
    argumentCompletion,
    argumentCommand,
    argumentHint,
    hasSlashCommandCandidates,
    isSlashCommandPopupVisible,
    isTypedInFull,
    handleSlashCommandInput,
    handleSelectSlashCommand,
    handleSelectSlashCommandArgument,
    handleSlashCommandEscape,
    resetSlashCommandMode,
  };
}
