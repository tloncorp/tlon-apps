import type {
  BlockContent,
  Definition,
  Heading,
  Html,
  ImageReference,
  LinkReference,
  Blockquote as MdastBlockquote,
  Code as MdastCode,
  Image as MdastImage,
  InlineCode as MdastInlineCode,
  Link as MdastLink,
  List as MdastList,
  ListItem as MdastListItem,
  Paragraph,
  PhrasingContent,
  Root,
  RootContent,
  Text,
  ThematicBreak,
} from 'mdast';
import { gfmToMarkdown } from 'mdast-util-gfm';
import { toMarkdown } from 'mdast-util-to-markdown';
import type { Node } from 'unist';

import { assertNever } from '../../lib/assertNever';
import { Story, Verse, VerseBlock, VerseInline } from '../../urbit/channel';
import {
  Block,
  BlockCode,
  Blockquote,
  Bold,
  Break,
  Code,
  Header,
  HeaderLevel,
  Inline,
  InlineCode,
  Italics,
  Link,
  List,
  Listing,
  ListingBlock,
  Rule,
  Sect,
  Ship,
  Strikethrough,
  isBreak,
} from '../../urbit/content';
import { visit, visitAll } from './astUtils';
import type { GroupMention } from './groupMentionPlugin';
import { separateShipMentionsFromFusableSiblings } from './serialize';
import type { ShipMention } from './shipMentionPlugin';
import { liftBreaksThroughMarks } from './storyToMdast';

const HTML_BREAK = /^<br\s*\/?>$/i;

function stripComments(value: string) {
  return value.replace(/<!--[\s\S]*?(?:-->|$)/g, '');
}

// Definitions apply to the whole document, including earlier paragraphs,
// quotes and tables. Remark normalizes the identifiers. The first match wins.
function resolveReferences(tree: Root) {
  const definitions = new Map<string, Definition>();
  visitAll<Definition>(tree, 'definition', (node) => {
    if (!definitions.has(node.identifier)) {
      definitions.set(node.identifier, node);
    }
  });
  if (!definitions.size) return;

  visit<LinkReference>(tree, 'linkReference', (node, index, parent) => {
    const definition = definitions.get(node.identifier);
    if (!definition || !parent || index === undefined) return;
    parent.children[index] = {
      type: 'link',
      url: definition.url,
      title: definition.title,
      children: node.children,
    };
  });
  visit<ImageReference>(tree, 'imageReference', (node, index, parent) => {
    const definition = definitions.get(node.identifier);
    if (!definition || !parent || index === undefined) return;
    parent.children[index] = {
      type: 'image',
      url: definition.url,
      title: definition.title,
      alt: node.alt,
    };
  });
}

const tableMentionHandlers = {
  handlers: {
    shipMention(node: { value: string }) {
      return node.value;
    },
    groupMention(node: { value: string }) {
      return `@${node.value}`;
    },
  },
} as unknown as NonNullable<Parameters<typeof toMarkdown>[1]>;

/**
 * Check if a node is a ship mention (custom node type from our plugin).
 */
function isShipMention(node: unknown): node is ShipMention {
  return (
    typeof node === 'object' &&
    node !== null &&
    (node as { type?: string }).type === 'shipMention'
  );
}

/**
 * Check if a node is a group mention (custom node type from our plugin).
 */
function isGroupMention(node: unknown): node is GroupMention {
  return (
    typeof node === 'object' &&
    node !== null &&
    (node as { type?: string }).type === 'groupMention'
  );
}

/**
 * Flatten mdast link-label children to Story's string-only link content.
 * Formatting contributes its visible text; ship mention values already carry
 * their sigil, while group mention values restore their `@`.
 */
function linkLabelToText(nodes: PhrasingContent[]): string {
  return nodes
    .map((node) => {
      if (isShipMention(node)) {
        return (node as unknown as ShipMention).value;
      }
      if (isGroupMention(node)) {
        return `@${(node as unknown as GroupMention).value}`;
      }

      switch (node.type) {
        case 'text':
        case 'inlineCode':
          return node.value;
        // remark parses inline HTML inside a label as `html` nodes holding the
        // raw tags, with the visible text as a sibling `text` node. Emitting
        // `node.value` here would put `<span>label</span>` in the link rather
        // than `label`. Story link content is a plain string.
        case 'html':
          return HTML_BREAK.test(node.value) ? '\n' : '';
        case 'break':
          return '\n';
        case 'image':
          return node.alt ?? '';
        default:
          if ('children' in node) {
            return linkLabelToText(node.children as PhrasingContent[]);
          }
          return '';
      }
    })
    .join('');
}

/**
 * Check if a node has a 'checked' property (GFM task list item).
 */
function isTaskListItem(
  node: MdastListItem
): node is MdastListItem & { checked: boolean } {
  return typeof node.checked === 'boolean';
}

/**
 * Classify a list from all of its items. GFM permits task and plain items in
 * the same list, so the list is a task list when any item has checkbox state.
 */
function getListType(list: MdastList): 'ordered' | 'unordered' | 'tasklist' {
  if (list.children.some(isTaskListItem)) {
    return 'tasklist';
  }
  return list.ordered ? 'ordered' : 'unordered';
}

function blockContentToMarkdown(node: BlockContent): string {
  // A mention adjacent to text would fuse into a different ship when this
  // fragment is reserialized and reparsed, so separate them first.
  separateShipMentionsFromFusableSiblings(node as unknown as Node);
  return toMarkdown(node as Parameters<typeof toMarkdown>[0], {
    extensions: [
      gfmToMarkdown({
        // Keep GFM table alignment delimiters parseable in the fallback text.
        stringLength: (value) => Math.max(value.length, 4),
      }),
      tableMentionHandlers,
    ],
  }).trimEnd();
}

/**
 * Convert block-capable mdast children into Story's inline representation.
 * Nested blockquotes and code blocks use the legal inline `%blockquote` and
 * `%code` arms. Block-only children fall back to visible Markdown because
 * Story list and blockquote content cannot contain Blocks.
 */
function blockChildrenToInlines(
  parent: MdastBlockquote | MdastListItem,
  children = parent.children
): Inline[] {
  const inlines: Inline[] = [];

  for (const child of children) {
    let blockInlines: Inline[];

    switch (child.type) {
      case 'paragraph': {
        blockInlines = phrasingToInlines((child as Paragraph).children);
        break;
      }

      case 'blockquote': {
        const blockquote: Blockquote = {
          blockquote: blockChildrenToInlines(child),
        };
        blockInlines = [blockquote];
        break;
      }

      case 'code': {
        // Wire limitation: inline %code is [%code p=cord] — a bare string
        // (sur/story.hoon, decoded by code/so in story-json.hoon). A fence
        // nested in a quote or list item therefore cannot carry a language;
        // emitting the block-shaped {code:{code,lang}} here produced a Story
        // the ship cannot decode. The language is dropped, documented, and
        // the serialize direction stays tolerant of the object shape for
        // anything already in client memory.
        const codeNode = child as MdastCode;
        blockInlines = [{ code: codeNode.value }];
        break;
      }

      case 'html':
        if (!child.value.trim()) continue;
        blockInlines = [child.value];
        break;

      case 'list': {
        if (parent.type === 'blockquote') {
          blockInlines = [blockContentToMarkdown(child)];
          break;
        }
        // A sublist before more prose cannot be a child Listing. Only its
        // markers become text so links, mentions and line breaks still work.
        blockInlines = [];
        for (const [index, item] of child.children.entries()) {
          if (index > 0) blockInlines.push({ break: null });
          let marker = child.ordered ? `${(child.start ?? 1) + index}. ` : '* ';
          // A structured task would make the editor treat the whole parent
          // as one task and discard its other children.
          if (isTaskListItem(item)) marker += item.checked ? '[x] ' : '[ ] ';
          blockInlines.push(marker, ...blockChildrenToInlines(item));
        }
        break;
      }

      case 'heading':
      case 'table':
      case 'thematicBreak': {
        blockInlines = [blockContentToMarkdown(child)];
        break;
      }

      case 'definition':
      case 'footnoteDefinition':
        continue;

      default: {
        blockInlines = assertNever(child);
        break;
      }
    }

    if (blockInlines.length === 0) {
      continue;
    }
    if (inlines.length > 0) {
      inlines.push({ break: null });
    }
    inlines.push(...blockInlines);
  }

  return inlines;
}

/**
 * Convert mdast phrasing content (inline nodes) to Story Inline array.
 */
export function phrasingToInlines(nodes: PhrasingContent[]): Inline[] {
  const result: Inline[] = [];

  for (const node of nodes) {
    // Check for ship mention first (custom node type)
    if (isShipMention(node)) {
      const ship: Ship = {
        ship: (node as unknown as ShipMention).value,
      };
      result.push(ship);
      continue;
    }

    // Group mentions: `@all` → { sect: null }, `@admin` → { sect: 'admin' }
    if (isGroupMention(node)) {
      const value = (node as GroupMention).value;
      const sect: Sect = { sect: value === 'all' ? null : value };
      result.push(sect);
      continue;
    }

    // Type assertion needed because TypeScript doesn't know about our custom node type
    const mdastNode = node as PhrasingContent;

    switch (mdastNode.type) {
      case 'text': {
        const text = mdastNode as Text;
        result.push(text.value);
        break;
      }

      case 'strong':
      case 'emphasis':
      case 'delete': {
        const inner = phrasingToInlines(mdastNode.children);
        const mark: Bold | Italics | Strikethrough =
          mdastNode.type === 'strong'
            ? { bold: inner }
            : mdastNode.type === 'emphasis'
              ? { italics: inner }
              : { strike: inner };
        // The renderer trims a final break in each span as a paragraph end.
        if (isBreak(inner.at(-1))) {
          result.push(...liftBreaksThroughMarks([mark]));
        } else {
          result.push(mark);
        }
        break;
      }

      case 'inlineCode': {
        const code = node as MdastInlineCode;
        const inlineCode: InlineCode = { 'inline-code': code.value };
        result.push(inlineCode);
        break;
      }

      case 'link': {
        const link = node as MdastLink;
        const content = linkLabelToText(link.children);
        const linkInline: Link = {
          link: {
            href: link.url,
            content: content || link.url,
          },
        };
        result.push(linkInline);
        break;
      }

      case 'image': {
        // Only paragraphs can split around an image block. Keep a link
        // inside a heading, quote, list item or formatting span.
        result.push({
          link: {
            href: mdastNode.url,
            content: mdastNode.alt || mdastNode.url,
          },
        });
        break;
      }

      case 'html': {
        if (HTML_BREAK.test(mdastNode.value)) result.push({ break: null });
        break;
      }

      case 'break': {
        const lineBreak: Break = { break: null };
        result.push(lineBreak);
        break;
      }

      default:
        break;
    }
  }

  return result;
}

function listItemsToListings(items: MdastListItem[]): Listing[] {
  return items.map((item): Listing => {
    // A Story item can only end with a child list. Metadata after it is hidden.
    const children = item.children.filter(
      (child) =>
        child.type !== 'definition' &&
        child.type !== 'footnoteDefinition' &&
        (child.type !== 'html' || child.value.trim())
    );
    const last = children.at(-1);
    const nested = last?.type === 'list' ? last : undefined;
    const content = blockChildrenToInlines(
      item,
      nested ? children.slice(0, -1) : children
    );
    const contents: Inline[] = isTaskListItem(item)
      ? [{ task: { checked: item.checked, content } }]
      : content;
    if (!nested) {
      return { item: contents };
    }

    return {
      list: {
        type: getListType(nested),
        contents,
        items: listItemsToListings(nested.children),
      },
    };
  });
}

/**
 * Convert a mdast block node to a Story Block.
 */
function nodeToBlock(node: RootContent): Block | null {
  switch (node.type) {
    case 'heading': {
      const heading = node as Heading;
      const tag = `h${heading.depth}` as HeaderLevel;
      const content = phrasingToInlines(heading.children);
      const header: Header = { header: { tag, content } };
      return header;
    }

    case 'code': {
      const codeNode = node as MdastCode;
      // Normalize language to lowercase alphanumeric, default to 'text'
      const lang =
        codeNode.lang
          ?.trim()
          .toLowerCase()
          .replace(/[^a-z0-9-]/g, '') || 'text';
      const code: Code = {
        code: {
          code: codeNode.value,
          lang,
        },
      };
      return code;
    }

    case 'thematicBreak': {
      const rule: Rule = { rule: null };
      return rule;
    }

    case 'list': {
      const list = node as MdastList;
      const listType = getListType(list);

      const items = listItemsToListings(list.children);

      const storyList: List = {
        list: {
          type: listType,
          contents: [],
          items,
        },
      };
      const listingBlock: ListingBlock = { listing: storyList };
      return listingBlock;
    }

    default:
      return null;
  }
}

function appendParagraph(verses: Story, { children }: Paragraph) {
  let start = 0;
  function flushText(end: number) {
    if (end === start) return;
    const inline = phrasingToInlines(
      start === 0 && end === children.length
        ? children
        : children.slice(start, end)
    );
    if (inline.length) verses.push({ inline });
  }

  for (const [index, child] of children.entries()) {
    if (child.type !== 'image') continue;
    flushText(index);
    verses.push({
      block: {
        image: { src: child.url, alt: child.alt ?? '', width: 0, height: 0 },
      },
    });
    start = index + 1;
  }
  flushText(children.length);
}

/**
 * Convert a mdast blockquote to a VerseInline with Blockquote inline.
 */
function blockquoteToVerse(blockquote: MdastBlockquote): VerseInline {
  const bq: Blockquote = {
    blockquote: blockChildrenToInlines(blockquote),
  };
  return { inline: [bq] };
}

/**
 * Convert a mdast table to a VerseInline with text representation.
 * (Tables don't have a direct Story equivalent)
 */
function tableToVerse(node: RootContent): VerseInline | null {
  if (node.type !== 'table') return null;

  // A mention adjacent to text in a cell would fuse into a different ship
  // when the table is reserialized and reparsed, so separate them first.
  separateShipMentionsFromFusableSiblings(node);
  const tableText = toMarkdown(node as Parameters<typeof toMarkdown>[0], {
    extensions: [
      gfmToMarkdown({
        // Keep alignment delimiters parseable by remark-gfm after serialization.
        stringLength: (value) => Math.max(value.length, 4),
      }),
      tableMentionHandlers,
    ],
  }).trimEnd();
  return { inline: [tableText] };
}

/**
 * Convert mdast Root content to Story (Verse[]).
 */
export function mdastToStory(
  nodes: RootContent[],
  validateImageUrl?: (url: string) => void
): Story {
  const tree: Root = { type: 'root', children: nodes };
  resolveReferences(tree);
  // Keep author comments and invisible separators out of published notes,
  // even inside blocks that fall back to visible Markdown.
  visitAll<Html>(tree, 'html', (node) => {
    node.value = stripComments(node.value);
  });
  visitAll<MdastImage>(tree, 'image', (node) => {
    validateImageUrl?.(node.url);
    if (node.alt) node.alt = stripComments(node.alt);
  });
  const verses: Verse[] = [];

  for (const node of nodes) {
    switch (node.type) {
      case 'paragraph': {
        appendParagraph(verses, node);
        break;
      }

      case 'html': {
        if (node.value.trim()) verses.push({ inline: [node.value] });
        break;
      }

      case 'heading':
      case 'code':
      case 'thematicBreak':
      case 'list': {
        const block = nodeToBlock(node);
        if (block) {
          const verseBlock: VerseBlock = { block };
          verses.push(verseBlock);
        }
        break;
      }

      case 'blockquote': {
        const verse = blockquoteToVerse(node as MdastBlockquote);
        verses.push(verse);
        break;
      }

      case 'table': {
        const verse = tableToVerse(node);
        if (verse) {
          verses.push(verse);
        }
        break;
      }

      default:
        break;
    }
  }

  return verses;
}
