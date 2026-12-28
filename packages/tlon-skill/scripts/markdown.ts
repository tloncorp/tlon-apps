import type { Story } from '@tloncorp/api';
import {
  markdownToStory as apiMarkdownToStory,
  roleMentionCandidates,
} from '@tloncorp/api/client/markdown';

import { commandError } from './commands/command';

export type { Story } from '@tloncorp/api';
export type StoryVerse = Story[number];

type Inline = Extract<StoryVerse, { inline: unknown }>['inline'][number];
type Block = Extract<StoryVerse, { block: unknown }>['block'];
type Listing = Extract<Block, { listing: unknown }>['listing'];

function hasRenderableInline(inline: Inline): boolean {
  if (typeof inline === 'string') {
    return inline.trim() !== '';
  }
  if ('break' in inline) {
    return false;
  }
  if (
    'ship' in inline ||
    'sect' in inline ||
    'inline-code' in inline ||
    'code' in inline
  ) {
    return true;
  }
  if ('link' in inline) {
    return inline.link.content.trim() !== '';
  }
  if ('bold' in inline) {
    return hasRenderableInlineList(inline.bold);
  }
  if ('italics' in inline) {
    return hasRenderableInlineList(inline.italics);
  }
  if ('strike' in inline) {
    return hasRenderableInlineList(inline.strike);
  }
  if ('blockquote' in inline) {
    return hasRenderableInlineList(inline.blockquote);
  }
  if ('task' in inline) {
    return hasRenderableInlineList(inline.task.content);
  }
  // Fail open: an unrecognized shape counts as renderable so future converter
  // arms can never cause a false refusal.
  return true;
}

function hasRenderableInlineList(inlines: Inline[]): boolean {
  return inlines.some((inline) => hasRenderableInline(inline));
}

function hasRenderableListing(listing: Listing): boolean {
  if ('item' in listing) {
    return hasRenderableInlineList(listing.item);
  }
  if ('list' in listing) {
    return (
      hasRenderableInlineList(listing.list.contents) ||
      listing.list.items.some((item) => hasRenderableListing(item))
    );
  }
  return true;
}

function hasRenderableBlock(block: Block): boolean {
  if ('image' in block || 'rule' in block || 'code' in block) {
    return true;
  }
  if ('header' in block) {
    return hasRenderableInlineList(block.header.content);
  }
  if ('listing' in block) {
    return hasRenderableListing(block.listing);
  }
  return true;
}

function hasRenderableStory(story: Story): boolean {
  return story.some((verse) => {
    if ('inline' in verse) {
      return hasRenderableInlineList(verse.inline);
    }
    if ('block' in verse) {
      return hasRenderableBlock(verse.block);
    }
    return true;
  });
}

function hasNonHttpImageBlock(story: Story): boolean {
  return story.some((verse) => {
    if ('block' in verse && 'image' in verse.block) {
      return !/^https?:\/\//i.test(verse.block.image.src);
    }
    return false;
  });
}

// A comment or empty formatting can leave no visible content. Never let
// a nonempty message silently erase a post on edit.
//
// With `mentions`, `@all` and `@<id>` for ids in `roleIds` become %sect
// mentions; without it every `@word` stays text.
export function markdownToStory(
  markdown: string,
  mentions?: { roleIds: ReadonlySet<string> }
): Story {
  const story: Story = apiMarkdownToStory(
    markdown,
    mentions ? { roleMentions: mentions } : undefined
  );
  if (hasNonHttpImageBlock(story)) {
    throw commandError(
      'markdown image targets must be http(s) URLs; upload the file first (tlon upload) or use --image'
    );
  }
  if (markdown.trim() !== '' && !hasRenderableStory(story)) {
    throw commandError(
      'message text produced no sendable content (unsupported Markdown or empty formatting); rephrase using inline Markdown'
    );
  }
  return story;
}

// Mentions where no group roles exist (DMs and clubs): `@all` only.
export const NO_ROLES: ReadonlySet<string> = new Set();

// The typed `@word` tokens in `markdown` that `roleIds` would leave as text:
// not `@all`, not a known role id. Code and link text never count.
export function unknownRoleMentions(
  markdown: string,
  roleIds: ReadonlySet<string>
): string[] {
  return roleMentionCandidates(markdown).filter((token) => {
    const id = token.toLowerCase();
    return id !== 'all' && !roleIds.has(id);
  });
}

function mentionList(tokens: string[]): string {
  return tokens.map((token) => `@${token}`).join(', ');
}

function backtickHint(tokens: string[]): string {
  return `To send @${tokens[0]} as plain text, wrap it in backticks: \`@${tokens[0]}\`.`;
}

export function groupRoleMentionError(
  nest: string,
  groupId: string,
  roleIds: ReadonlySet<string>,
  unknown: string[]
): string {
  const s = unknown.length > 1 ? 's' : '';
  const ids = roleIds.size > 0 ? mentionList([...roleIds].sort()) : 'none';
  return `Unknown role mention${s} ${mentionList(unknown)} in ${nest}. Role ids in group ${groupId}: ${ids}; @all mentions every member. Use the role id, not its title. ${backtickHint(unknown)} If the role was just created, retry in a moment.`;
}

export function dmRoleMentionError(target: string, unknown: string[]): string {
  const s = unknown.length > 1 ? 's' : '';
  return `Unknown role mention${s} ${mentionList(unknown)}: ${target} is a DM, and roles exist only in group channels, so only @all is available here. ${backtickHint(unknown)}`;
}
