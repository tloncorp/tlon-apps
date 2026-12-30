import { valid } from '@urbit/aura';
import type { Link as MarkdownLink, Nodes, Parent } from 'mdast';
import { fromMarkdown } from 'mdast-util-from-markdown';
import { toMarkdown } from 'mdast-util-to-markdown';
import isURL from 'validator/lib/isURL.js';
import { z } from 'zod';

import { createDevLogger } from '../lib/logger';
import {
  FinalizedAttachment,
  LinkAttachment,
  ReferenceAttachment,
  UploadedFileAttachment,
  UploadedImageAttachment,
  UploadedVideoAttachment,
  uploadStateUri,
} from '../types';
import type { ChannelType, PostMetadata } from '../types/models';
import {
  Block,
  Inline,
  JSONContent,
  Story,
  constructStory,
  pathToCite,
} from '../urbit';
import { A2UI } from './a2ui';
import { isCanonicalPostId } from './apiUtils';
import {
  PostBlobDataEntryBrowserWalletSchema,
  PostBlobDataEntryBrowserSessionSchema,
  PostBlobDataEntryBrowserSecureEntrySchema,
} from './browserCards';
export * from './browserCards';
import {
  AGENT_PROTOCOL_LIMITS,
  AgentProviderConfigContextSchema,
  AgentProvisionActionContextSchema,
  agentProtocolString,
} from './agentProtocol';

export * from './agentProtocol';
export * from './a2ui';

const logger = createDevLogger('content-helpers', false);

const makeText = (text: string): JSONContent => ({
  type: 'text',
  text,
});

const makeMention = (id: string): JSONContent => ({
  type: 'mention',
  attrs: { id },
});

const makeParagraph = (content?: JSONContent[]): JSONContent => {
  const paragraph: JSONContent = { type: 'paragraph' };

  if (!content) {
    return paragraph;
  }

  if (
    content.length > 0 &&
    content[0].type === 'text' &&
    content[0].text === ''
  ) {
    return paragraph;
  }

  return { ...paragraph, content };
};

function filenameFromPath(
  path: string,
  opts: { decodeURI?: boolean } = {}
): string | null {
  if (path.endsWith('/')) {
    return null;
  }

  let out = path.split('/').pop() ?? null;
  if (opts.decodeURI && out) {
    out = decodeURIComponent(out);
  }

  return out;
}

const isBoldStart = (text: string): boolean => {
  return text.startsWith('**');
};

const isBoldEnd = (text: string): boolean => {
  return text.endsWith('**');
};

const isItalicStart = (text: string): boolean => {
  return text.startsWith('*');
};

const isItalicEnd = (text: string): boolean => {
  return text.endsWith('*');
};

const isCodeStart = (text: string): boolean => {
  return text.startsWith('`');
};

const isCodeEnd = (text: string): boolean => {
  return /`[^`]*$/.test(text);
};

const getCodeEndIndex = (text: string): number => {
  const match = text.match(/`[^`]*$/);
  if (!match) return -1;
  return text.lastIndexOf('`');
};

const isUrl = (text: string): boolean => {
  return isURL(text);
};

function areMarksEqual(
  marks1: Record<string, unknown>[] = [],
  marks2: Record<string, unknown>[] = []
): boolean {
  if (marks1.length !== marks2.length) return false;
  return marks1.every((mark1, i) => {
    const mark2 = marks2[i];
    return (
      mark1.type === mark2.type &&
      JSON.stringify(mark1.attrs || {}) === JSON.stringify(mark2.attrs || {})
    );
  });
}

// Merge adjacent text nodes with the same marks
function mergeTextNodes(nodes: JSONContent[]): JSONContent[] {
  const merged: JSONContent[] = [];
  let currentNode: JSONContent | null = null;

  nodes.forEach((node) => {
    if (!currentNode) {
      currentNode = { ...node };
      return;
    }

    if (
      currentNode.type === 'text' &&
      node.type === 'text' &&
      areMarksEqual(currentNode.marks, node.marks)
    ) {
      currentNode.text! += node.text;
    } else {
      merged.push(currentNode);
      currentNode = { ...node };
    }
  });

  if (currentNode) {
    merged.push(currentNode);
  }

  return merged;
}

export interface Mention {
  id: string;
  display: string;
  start: number;
  end: number;
}

interface TextNode {
  type: 'text';
  text: string;
}

interface InlineRange {
  start: number;
  end: number;
  node: JSONContent;
}

interface Line {
  text: string;
  mentions: Mention[];
}

/** Explicit Markdown links keep the destination editable alongside the label. */
export function findChatInputLinks(text: string): InlineRange[] {
  if (!text.includes('](')) return [];
  const links: InlineRange[] = [];
  // Emphasis wrapping only the link joins its range, so the delimiters are
  // not left behind as standalone words for processLine to misread.
  const walk = (
    node: Nodes,
    outer?: Nodes,
    marks: NonNullable<JSONContent['marks']> = []
  ) => {
    if (node.type === 'link') {
      const link = node as MarkdownLink;
      const range = (outer ?? link).position;
      if (
        !range ||
        text[link.position!.start.offset!] !== '[' ||
        !/^(https?:\/\/|mailto:)/i.test(link.url) ||
        !link.children.every((child) => child.type === 'text')
      )
        return;
      links.push({
        start: range.start.offset!,
        end: range.end.offset!,
        node: {
          type: 'text',
          text: link.children
            .map((child) => (child.type === 'text' ? child.value : ''))
            .join(''),
          marks: [...marks, { type: 'link', attrs: { href: link.url } }],
        },
      });
      return;
    }
    if (!('children' in node)) return;
    const children = (node as Parent).children as Nodes[];
    const mark =
      node.type === 'strong'
        ? 'bold'
        : node.type === 'emphasis'
          ? 'italics'
          : null;
    for (const child of children) {
      if (mark && children.length === 1) {
        walk(child, outer ?? node, [...marks, { type: mark }]);
      } else {
        walk(child);
      }
    }
  };
  walk(fromMarkdown(text));
  return links;
}

function skipLinePrefix(line: Line, length: number): Line {
  return {
    text: line.text.slice(length),
    mentions: line.mentions
      .filter((mention) => mention.start >= length)
      .map((mention) => ({
        ...mention,
        start: mention.start - length,
        end: mention.end - length,
      })),
  };
}

const processLine = (line: Line): JSONContent => {
  const prefix = line.text.length - line.text.trimStart().length;
  const { text: trimmedStart, mentions } = prefix
    ? skipLinePrefix(line, prefix)
    : line;
  const text = trimmedStart.trimEnd();
  const parsedContent: JSONContent[] = [];
  let isBolding = false;
  let isItalicizing = false;
  let isCoding = false;
  let isEndOfFormatting = false;

  if (text.startsWith('> ')) {
    const quotedContent = processLine(skipLinePrefix({ text, mentions }, 2));
    return {
      type: 'blockquote',
      content: [quotedContent],
    };
  }

  const ranges: InlineRange[] = mentions.map((mention) => ({
    start: mention.start,
    end: mention.end,
    node: makeMention(mention.id),
  }));
  for (const link of findChatInputLinks(text)) {
    if (
      !mentions.some(
        (mention) => mention.start < link.end && mention.end > link.start
      )
    ) {
      ranges.push(link);
    }
  }
  ranges.sort((a, b) => a.start - b.start);

  const segments: (TextNode | { type: 'inline'; node: JSONContent })[] = [];
  const addWords = (part: string) => {
    for (const word of part.split(' '))
      segments.push({ type: 'text', text: word });
  };
  let index = 0;
  for (const range of ranges) {
    if (index < range.start) addWords(text.slice(index, range.start));
    segments.push({ type: 'inline', node: range.node });
    index = range.end;
  }
  if (!ranges.length || index < text.length) addWords(text.slice(index));

  segments.forEach((node) => {
    const marks = [];
    if (node.type === 'inline') {
      // A link inside a longer bold or italic run keeps the active formatting.
      const active = [
        ...(isBolding ? [{ type: 'bold' }] : []),
        ...(isItalicizing ? [{ type: 'italics' }] : []),
      ];
      parsedContent.push(
        active.length && node.node.type === 'text'
          ? { ...node.node, marks: [...active, ...(node.node.marks ?? [])] }
          : node.node
      );
      return;
    }
    let word = node.text;
    if (isUrl(word)) {
      const leadingPunct = word.match(/^[^\w\s]/)?.[0] || '';
      const trailingPunct = word.match(/[,?!.]$/)?.[0] || '';
      const cleanUrl = word.slice(
        leadingPunct.length,
        trailingPunct ? -1 : undefined
      );

      if (leadingPunct) {
        parsedContent.push(makeText(leadingPunct));
      }

      parsedContent.push({
        type: 'text',
        text: cleanUrl,
        marks: cleanUrl.startsWith('http')
          ? [
              {
                type: 'link',
                attrs: {
                  href: cleanUrl,
                },
              },
            ]
          : undefined,
      });

      if (trailingPunct) {
        parsedContent.push(makeText(trailingPunct));
      }

      parsedContent.push(makeText(' '));
      return;
    }

    if (isCodeStart(word)) {
      isCoding = true;
      word = word.slice(1);
    }

    if (isCoding) {
      marks.push({ type: 'code' });
      if (isCodeEnd(word)) {
        isEndOfFormatting = true;
        isCoding = false;
        const endIndex = getCodeEndIndex(word);
        const codeContent = word.slice(0, endIndex);
        const afterBacktick = word.slice(endIndex + 1);

        if (codeContent) {
          parsedContent.push({
            ...makeText(codeContent),
            marks,
          });
        }

        if (!afterBacktick) {
          parsedContent.push(makeText(' '));
        } else {
          parsedContent.push(makeText(afterBacktick));
          parsedContent.push(makeText(' '));
        }

        return;
      }

      parsedContent.push({
        ...makeText(word),
        marks,
      });

      parsedContent.push({ ...makeText(' '), marks });
      return;
    }

    // A word can be both bold and italicized
    if (isBoldStart(word)) {
      isBolding = true;
      word = word.slice(2);
    }

    if (isItalicStart(word)) {
      isItalicizing = true;
      word = word.slice(1);
    }

    if (isBolding) {
      marks.push({ type: 'bold' });
      if (isBoldEnd(word)) {
        isBolding = false;
        isEndOfFormatting = true;
        word = word.slice(0, -2);
      }
    }

    if (isItalicizing) {
      marks.push({ type: 'italics' });
      if (isItalicEnd(word)) {
        isItalicizing = false;
        isEndOfFormatting = true;
        word = word.slice(0, -1);
      }
    }

    if (marks.length > 0) {
      parsedContent.push({
        ...makeText(word),
        marks,
      });

      if (isEndOfFormatting) {
        parsedContent.push(makeText(' '));
        isEndOfFormatting = false;
        return;
      }

      parsedContent.push({
        ...makeText(' '),
        marks,
      });
      return;
    } else {
      parsedContent.push(makeText(word));
      parsedContent.push(makeText(' '));
    }
  });

  return makeParagraph(mergeTextNodes(parsedContent));
};

function processTextLines(lines: Line[]): JSONContent[] {
  return lines.map(processLine);
}

export function textAndMentionsToContent(
  text: string,
  mentions: Mention[]
): JSONContent {
  if (text === '') {
    return [];
  }

  const lines = text.split('\n');
  const content: JSONContent[] = [];
  let currentLines: Line[] = [];
  let inCodeBlock = false;
  let currentCodeBlock: string[] = [];
  const pushCodeBlock = (code: string) => {
    content.push({
      type: 'codeBlock',
      content: [{ type: 'text', text: code }],
      attrs: { language: 'plaintext' },
    });
  };
  const normalizedLines: Line[] = [];
  let absoluteStart = 0;
  lines.forEach((line) => {
    const absoluteEnd = absoluteStart + line.length + 1;
    const found = mentions.filter(
      (mention) => mention.start >= absoluteStart && mention.end < absoluteEnd
    );
    normalizedLines.push({
      text: line,
      mentions: found.map((mention) => ({
        ...mention,
        start: mention.start - absoluteStart,
        end: mention.end - absoluteStart,
      })),
    });
    absoluteStart += line.length + 1;
  });

  normalizedLines.forEach((line) => {
    const { text } = line;
    const fence = text.match(/^`{3,}/)?.[0];
    if (fence) {
      let end = fence.length;
      if (inCodeBlock) {
        pushCodeBlock(currentCodeBlock.join('\n'));
        currentCodeBlock = [];
        inCodeBlock = false;
      } else {
        if (currentLines.length > 0) {
          content.push(...processTextLines(currentLines));
          currentLines = [];
        }

        // Prefer the full opener so longer fences can enclose shorter ones.
        let closing = text.indexOf(fence, fence.length);
        if (closing === -1 && fence.length > 3) {
          closing = text.indexOf('```', fence.length);
        }
        if (closing === -1) {
          inCodeBlock = true;
          return;
        }

        // A template literal can touch either fence. Only paired ticks delimit it.
        end = closing + 3;
        while (text[end] === '`') end++;
        const width = Math.min(fence.length, end - closing);
        pushCodeBlock(text.slice(width, end - width));
      }

      if (text.slice(end).trimStart()) {
        currentLines.push(skipLinePrefix(line, end));
      }
    } else if (inCodeBlock) {
      currentCodeBlock.push(text);
    } else {
      currentLines.push(line);
    }
  });

  if (inCodeBlock && currentCodeBlock.length > 0) {
    pushCodeBlock(currentCodeBlock.join('\n'));
  }

  if (currentLines.length > 0) {
    content.push(...processTextLines(currentLines));
  }

  return {
    type: 'doc',
    content,
  };
}

export function contentToTextAndMentions(jsonContent: JSONContent): {
  text: string;
  mentions: Mention[];
} {
  const text: string[] = [];
  const mentions: Mention[] = [];
  const content = jsonContent.content;

  if (!content) {
    return {
      text: '',
      mentions: [],
    };
  }

  // Every top-level node starts on its own line, so each one but the first is
  // preceded by a newline.
  let hasEmittedNode = false;
  const startNode = () => {
    if (hasEmittedNode) {
      text.push('\n');
    }
    hasEmittedNode = true;
  };

  content.forEach((node) => {
    if (node.type === 'paragraph') {
      startNode();
      if (!node.content) {
        return;
      }

      let isBolding = false;
      let isItalicizing = false;
      let isCoding = false;
      let lastMarks: string[] = [];
      node.content.forEach((child) => {
        if (child.type === 'text') {
          if (!child.text) {
            return;
          }
          if (child.marks) {
            child.marks.forEach((mark) => {
              if (mark.type === 'bold') {
                isBolding = true;
              } else if (mark.type === 'italics') {
                isItalicizing = true;
              } else if (mark.type === 'code') {
                isCoding = true;
              }
            });

            if (isBolding && !lastMarks.includes('bold')) {
              text.push('**');
            }

            if (isItalicizing && !lastMarks.includes('italics')) {
              text.push('*');
            }

            if (isCoding && !lastMarks.includes('code')) {
              text.push('`');
            }

            const href = child.marks.find((mark) => mark.type === 'link')?.attrs
              ?.href;
            text.push(
              typeof href === 'string' && href !== child.text
                ? toMarkdown({
                    type: 'link',
                    url: href,
                    children: [{ type: 'text', value: child.text }],
                  }).trimEnd()
                : child.text
            );

            if (isBolding && !lastMarks.includes('bold')) {
              text.push('**');
            }

            if (isItalicizing && !lastMarks.includes('italics')) {
              text.push('*');
            }

            if (isCoding && !lastMarks.includes('code')) {
              text.push('`');
            }

            lastMarks = child.marks.map((mark) => mark.type);
          } else {
            text.push(child.text);
          }
        } else if (child.type === 'mention') {
          if (!child.attrs || !child.attrs.id) {
            return;
          }

          const id = child.attrs.id;
          const mentionText = id.startsWith('~') ? id : `~${id}`;
          const mentionStartIndex = text.join('').length;

          text.push(mentionText);

          mentions.push({
            id,
            display: mentionText,
            start: mentionStartIndex,
            end: mentionStartIndex + mentionText.length,
          });
        }
      });
    } else if (node.type === 'codeBlock') {
      if (!node.content || !node.content[0].text) {
        return;
      }
      startNode();
      text.push('```\n');
      text.push(node.content[0].text);
      text.push('\n```');
    } else if (node.type === 'blockquote') {
      if (!node.content) {
        return;
      }
      startNode();
      text.push('> ');
      node.content.forEach((child, index) => {
        if (index > 0) text.push('\n> ');
        const offset = text.join('').length;
        const quoted = contentToTextAndMentions({
          type: 'doc',
          content: [child],
        });
        text.push(quoted.text);
        mentions.push(
          ...quoted.mentions.map((mention) => ({
            ...mention,
            start: offset + mention.start,
            end: offset + mention.end,
          }))
        );
      });
    }
  });

  return {
    text: text.join(''),
    mentions,
  };
}

/** helper to build similarly-shaped entry types */
function definePostBlobDataEntrySchema<
  Type extends string,
  Version extends number,
  Payload extends z.ZodRawShape,
>(type: Type, version: Version, payload: Payload) {
  return z.object({
    type: z.literal(type),
    version: z.literal(version),
    ...payload,
  });
}

const postBlobSizeSchema = z
  .number()
  .finite()
  // Existing upload flows use -1 when size is unknown.
  .refine((size) => size >= 0 || size === -1, {
    message: 'size must be nonnegative or -1',
  });

export const PostBlobDataEntryFileSchema = definePostBlobDataEntrySchema(
  'file',
  1,
  {
    fileUri: z.string().min(1),
    mimeType: z.string().optional(),
    name: z.string().optional(),
    /** in bytes */
    size: postBlobSizeSchema,
  }
);

export type PostBlobDataEntryFile = z.infer<typeof PostBlobDataEntryFileSchema>;

export const PostBlobDataEntryVoiceMemoSchema = definePostBlobDataEntrySchema(
  'voicememo',
  1,
  {
    fileUri: z.string().min(1),
    /** in bytes */
    size: postBlobSizeSchema,
    transcription: z.string().optional(),
    /** waveform preview; values should be between 0 and 1 */
    waveformPreview: z.array(z.number().finite().min(0).max(1)).optional(),
    /** in seconds */
    duration: z.number().finite().nonnegative().optional(),
  }
);

export type PostBlobDataEntryVoiceMemo = z.infer<
  typeof PostBlobDataEntryVoiceMemoSchema
>;

export const PostBlobDataEntryVideoSchema = definePostBlobDataEntrySchema(
  'video',
  1,
  {
    fileUri: z.string().min(1),
    mimeType: z.string().optional(),
    name: z.string().optional(),
    /** in bytes */
    size: postBlobSizeSchema,
    /** in pixels */
    width: z.number().finite().nonnegative().optional(),
    /** in pixels */
    height: z.number().finite().nonnegative().optional(),
    /** in seconds */
    duration: z.number().finite().nonnegative().optional(),
    /** local preview URI (optional in v1) */
    posterUri: z.string().optional(),
  }
);

export type PostBlobDataEntryVideo = z.infer<
  typeof PostBlobDataEntryVideoSchema
>;

/** Optional namespaced context. Consumers validate only payloads they understand. */
export const PostBlobDataEntryMetadataSchema = definePostBlobDataEntrySchema(
  'metadata',
  1,
  { data: z.record(z.unknown()) }
);

export type PostBlobDataEntryMetadata = z.infer<
  typeof PostBlobDataEntryMetadataSchema
>;

export const PostClientMetadataSchema = z.object({
  version: z.literal(1),
  rendererRevision: z.number().int().positive(),
});

export type PostClientMetadata = z.infer<typeof PostClientMetadataSchema>;

const QUOTE_METADATA_KEY = 'tlon.quote';

const canonicalPostIdSchema = z.string().refine(isCanonicalPostId);

/**
 * The DM post a leading blockquote quotes. It omits the channel, since each
 * side of a DM knows it by a different id.
 */
export const PostQuoteMetadataSchema = z.object({
  version: z.literal(1),
  authorId: z.string().refine((id) => valid('p', id)),
  postId: canonicalPostIdSchema,
  /** Set when the quoted post is a thread reply; postId is then its parent. */
  replyId: canonicalPostIdSchema.optional(),
});

export type PostQuoteMetadata = z.infer<typeof PostQuoteMetadataSchema>;

export const PostBlobDataEntryContextLensSchema = definePostBlobDataEntrySchema(
  'tlon-context-lens',
  1,
  {
    lensId: z.string().min(1),
    /** ship hosting the bot that produced this run, e.g. `~zod` */
    botShip: z.string().min(1).optional(),
  }
);

export type PostBlobDataEntryContextLens = z.infer<
  typeof PostBlobDataEntryContextLensSchema
>;

export const PostBlobDataEntryAgentIntroRequestSchema =
  definePostBlobDataEntrySchema('tlon-agent-intro-request', 1, {
    groupId: z.string().min(1).max(512),
    isFirstGroup: z.boolean().optional(),
    /** Hidden device context for local-time planning; never rendered as copy. */
    clientTimezone: agentProtocolString(
      AGENT_PROTOCOL_LIMITS.timezoneLength
    ).optional(),
    clientLocale: agentProtocolString(
      AGENT_PROTOCOL_LIMITS.localeLength
    ).optional(),
    timezone: z.string().min(1).max(128).optional(),
    /** Present only on new clients' initial onboarding requests. */
    campaignVersion: z.number().int().min(1).max(65_535).optional(),
  });

export type PostBlobDataEntryAgentIntroRequest = z.infer<
  typeof PostBlobDataEntryAgentIntroRequestSchema
>;

export const PostBlobDataEntryAgentProvisionSchema =
  definePostBlobDataEntrySchema('tlon-agent-provision', 1, {
    provisionId: agentProtocolString(AGENT_PROTOCOL_LIMITS.identifierLength),
    ...AgentProvisionActionContextSchema.shape,
    timezone: agentProtocolString(AGENT_PROTOCOL_LIMITS.timezoneLength),
    notebookNest: agentProtocolString(AGENT_PROTOCOL_LIMITS.notebookNestLength),
    notebookTitle: agentProtocolString(
      AGENT_PROTOCOL_LIMITS.notebookTitleLength
    ).optional(),
  });

export type PostBlobDataEntryAgentProvision = z.infer<
  typeof PostBlobDataEntryAgentProvisionSchema
>;

export const PostBlobDataEntryAgentProviderConfigSchema =
  definePostBlobDataEntrySchema(
    'tlon-agent-provider-config',
    1,
    AgentProviderConfigContextSchema.shape
  );

export type PostBlobDataEntryAgentProviderConfig = z.infer<
  typeof PostBlobDataEntryAgentProviderConfigSchema
>;

export const PostBlobDataEntryAgentProvisionAckSchema =
  definePostBlobDataEntrySchema('tlon-agent-provision-ack', 1, {
    provisionId: z.string().min(1).max(AGENT_PROTOCOL_LIMITS.identifierLength),
    cronJobId: z.string().min(1).max(AGENT_PROTOCOL_LIMITS.identifierLength),
  });

export type PostBlobDataEntryAgentProvisionAck = z.infer<
  typeof PostBlobDataEntryAgentProvisionAckSchema
>;

export const PostBlobDataEntryAgentPostMarkerSchema =
  definePostBlobDataEntrySchema('tlon-agent-post-marker', 1, {
    key: z.string().min(1).max(256),
    interviewStartMessageId: z.string().min(1).max(512).optional(),
  });

export type PostBlobDataEntryAgentPostMarker = z.infer<
  typeof PostBlobDataEntryAgentPostMarkerSchema
>;

/**
 * Durable record of an answered A2UI control, attached to the reply post it
 * produced; prose remains presentation only. Its presence — matched on
 * sourcePostId + surfaceId + componentId in posts authored by the viewer — is
 * what marks a one-shot control consumed across remounts and devices.
 */
export const PostBlobDataEntryA2UISelectionSchema =
  definePostBlobDataEntrySchema('tlon-a2ui-selection', 1, {
    surfaceId: agentProtocolString(512),
    componentId: agentProtocolString(512),
    /** The bot post containing the answered surface. */
    sourcePostId: agentProtocolString(512).optional(),
    /** For a Choice, the id of the tapped option, so restore can mark it. */
    optionId: agentProtocolString(512).optional(),
    /** Timezone of the device that submitted this owner answer. */
    clientTimezone: agentProtocolString(
      AGENT_PROTOCOL_LIMITS.timezoneLength
    ).optional(),
    // Entries are bounded by the A2UI send-message limit, not topicLength: a
    // one-shot Button records the full message text it posted.
    values: z
      .array(agentProtocolString(1000))
      .min(1)
      .max(AGENT_PROTOCOL_LIMITS.topicCount),
  });

export type PostBlobDataEntryA2UISelection = z.infer<
  typeof PostBlobDataEntryA2UISelectionSchema
>;

const postBlobDataEntryDefinitions = [
  PostBlobDataEntryFileSchema,
  PostBlobDataEntryVoiceMemoSchema,
  PostBlobDataEntryVideoSchema,
  PostBlobDataEntryMetadataSchema,
  PostBlobDataEntryContextLensSchema,
  PostBlobDataEntryAgentIntroRequestSchema,
  PostBlobDataEntryAgentProvisionSchema,
  PostBlobDataEntryAgentProviderConfigSchema,
  PostBlobDataEntryAgentProvisionAckSchema,
  PostBlobDataEntryAgentPostMarkerSchema,
  PostBlobDataEntryA2UISelectionSchema,
  A2UI.blobEntrySchema,
  PostBlobDataEntryBrowserWalletSchema,
  PostBlobDataEntryBrowserSessionSchema,
  PostBlobDataEntryBrowserSecureEntrySchema,
] as const;

export const PostBlobDataEntrySchema = z.union(postBlobDataEntryDefinitions);

/**
 * An element of the `blob` array on an API resource for a post, used to hold
 * arbitrary off-schema data.
 */
export type PostBlobDataEntry = z.infer<typeof PostBlobDataEntrySchema>;

/** The `type` of every registered post-blob entry, for messages naming them. */
export const POST_BLOB_ENTRY_TYPES = [
  'file',
  'voicememo',
  'video',
  'metadata',
  'tlon-context-lens',
  'tlon-agent-intro-request',
  'tlon-agent-provision',
  'tlon-agent-provider-config',
  'tlon-agent-provision-ack',
  'tlon-agent-post-marker',
  'tlon-a2ui-selection',
  'a2ui',
  'browser-wallet',
  'browser-session',
  'browser-secure-entry',
] as const satisfies readonly PostBlobDataEntry['type'][];

// Compile-time completeness: a type registered in postBlobDataEntryDefinitions
// but missing from POST_BLOB_ENTRY_TYPES fails here.
const allPostBlobEntryTypesListed: [
  Exclude<PostBlobDataEntry['type'], (typeof POST_BLOB_ENTRY_TYPES)[number]>,
] extends [never]
  ? true
  : never = true;
void allPostBlobEntryTypesListed;
export type UnknownPostBlobDataEntry = { type: 'unknown' };

/**
 * Replaces browser bearer capabilities at any depth, so blob data can be
 * logged or shown to a model without granting access to the session.
 */
export function redactPostBlobCapabilities(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(redactPostBlobCapabilities);
  }
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([key, entry]) => [
        key,
        key === 'viewerUrl' || key === 'fillUrl'
          ? '[REDACTED]'
          : redactPostBlobCapabilities(entry),
      ])
    );
  }
  return value;
}

function parseRawPostBlobData(blob: string): unknown[] | null {
  try {
    const parsed = JSON.parse(blob);
    if (Array.isArray(parsed)) {
      return parsed;
    }
    logger.warn('Failed to parse PostBlob data: expected array', {
      receivedType: parsed === null ? 'null' : typeof parsed,
    });
  } catch (error) {
    // The parser's own message quotes the input, which is message content.
    logger.warn('Failed to parse PostBlob data', {
      blobLength: blob.length,
      errorName: error instanceof Error ? error.name : typeof error,
    });
  }
  return null;
}

export function appendToPostBlob(
  blob: string | undefined,
  entry: PostBlobDataEntry
): string {
  const parsedEntry = PostBlobDataEntrySchema.safeParse(entry);
  if (!parsedEntry.success) {
    logger.trackError('Failed to validate PostBlobDataEntry before append', {
      entry: redactPostBlobCapabilities(entry),
      issueCodes: parsedEntry.error.issues.map((issue) => issue.code),
    });
    throw new Error('Invalid PostBlobDataEntry');
  }

  const data: unknown[] = (() => {
    if (!blob) {
      return [];
    }
    const arr = parseRawPostBlobData(blob);
    if (arr) {
      return arr;
    }
    // Once we warn, start over with an empty blob so we can
    // respect the user's intent to add the file
    return [];
  })();
  data.push(parsedEntry.data);
  return JSON.stringify(data);
}

export function appendFileUploadToPostBlob(
  blob: string | undefined,
  opts: {
    fileUri: string;
    mimeType?: string;
    name?: string;
    /** in bytes */
    size: number;
  }
) {
  return appendToPostBlob(blob, {
    type: 'file',
    version: 1,
    fileUri: opts.fileUri,
    name: opts.name,
    mimeType: opts.mimeType,
    size: opts.size,
  });
}

export function appendVideoToPostBlob(
  blob: string | undefined,
  opts: {
    fileUri: string;
    mimeType?: string;
    name?: string;
    /** in bytes */
    size: number;
    /** in pixels */
    width?: number;
    /** in pixels */
    height?: number;
    /** in seconds */
    duration?: number;
    /** local preview URI (optional in v1) */
    posterUri?: string;
  }
) {
  return appendToPostBlob(blob, {
    type: 'video',
    version: 1,
    fileUri: opts.fileUri,
    name: opts.name,
    mimeType: opts.mimeType,
    size: opts.size,
    width: opts.width,
    height: opts.height,
    duration: opts.duration,
    posterUri: opts.posterUri,
  });
}

/**
 * The posts quoted by a post's leading blockquotes, in order. An entry this
 * build can't read is null, so the others still line up.
 */
export function getQuoteMetadata(
  blob: ClientPostBlobData
): (PostQuoteMetadata | null)[] {
  return blob.flatMap((entry) =>
    entry.type === 'metadata' && QUOTE_METADATA_KEY in entry.data
      ? [
          PostQuoteMetadataSchema.safeParse(entry.data[QUOTE_METADATA_KEY])
            .data ?? null,
        ]
      : []
  );
}

/** Client-side parsed representation of PostBlob data */
export type ClientPostBlobData = Array<
  PostBlobDataEntry | UnknownPostBlobDataEntry
>;

export function parsePostBlob(blob: string): ClientPostBlobData {
  const arr = parseRawPostBlobData(blob);
  if (!arr) {
    return [{ type: 'unknown' }];
  }

  return arr.flatMap((entry): ClientPostBlobData => {
    const parsed = PostBlobDataEntrySchema.safeParse(entry);
    if (parsed.success) {
      return [parsed.data];
    }
    // Metadata is optional context, never missing display content. This also
    // applies to malformed entries and container versions we do not understand.
    if (
      entry !== null &&
      typeof entry === 'object' &&
      'type' in entry &&
      entry.type === 'metadata'
    ) {
      return [];
    }
    // Unknown content still needs the renderer's upgrade notice.
    logger.warn('Failed to parse PostBlobDataEntry', {
      entry: redactPostBlobCapabilities(entry),
    });
    return [{ type: 'unknown' }];
  });
}

/** Find the first validated entry of a given type in a post blob. */
export function findPostBlobEntry<
  Type extends PostBlobDataEntry['type'],
  Entry extends Extract<PostBlobDataEntry, { type: Type }> = Extract<
    PostBlobDataEntry,
    { type: Type }
  >,
>(blob: string | null | undefined, type: Type): Entry | undefined {
  if (!blob) return undefined;
  return parsePostBlob(blob).find(
    (entry): entry is Entry => entry.type === type
  );
}

/** Whether a post blob contains a validated entry of a given type. */
export function postHasBlobEntry<Type extends PostBlobDataEntry['type']>(
  blob: string | null | undefined,
  type: Type
): boolean {
  return findPostBlobEntry(blob, type) !== undefined;
}

/** Inspect raw entries: even an unrenderable card can expose its capability. */
export function postHasBrowserHandoff(blob: string): boolean {
  function containsHandoff(value: unknown): boolean {
    if (!value || typeof value !== 'object') return false;
    return (
      ('viewerUrl' in value && typeof value.viewerUrl === 'string') ||
      ('screen' in value && value.screen === 'browserWallet') ||
      Object.values(value).some(containsHandoff)
    );
  }
  return containsHandoff(parseRawPostBlobData(blob));
}

export function toPostData({
  attachments,
  blob: initialBlob,
  content,
  image,
  channelType,
  title,
}: {
  content: (Inline | Block)[];
  attachments: FinalizedAttachment[];
  blob?: string;
  channelType: ChannelType;
  title?: string;
  image?: string;
}): { story: Story; metadata: PostMetadata; blob?: string } {
  const blocks: Block[] = [];
  const quotes: Inline[] = [];
  let blob = initialBlob;

  attachments
    // For notebooks, skip header image - it goes in metadata only, not content
    .filter((attachment) => {
      if (channelType === 'notebook' && image && attachment.type === 'image') {
        return attachment.file.uri !== image;
      }
      return true;
    })
    .forEach((attachment) => {
      switch (attachment.type) {
        case 'reference': {
          const { quotedPost, reference } = attachment;
          if (quotedPost && reference.referenceType === 'channel') {
            // The text stays in the story for bots and older clients.
            quotes.push(createBlockquote(quotedPost.text));
            blob = appendToPostBlob(blob, {
              type: 'metadata',
              version: 1,
              data: {
                [QUOTE_METADATA_KEY]: {
                  version: 1,
                  authorId: quotedPost.authorId,
                  postId: reference.postId,
                  replyId: reference.replyId,
                } satisfies PostQuoteMetadata,
              },
            });
            break;
          }
          const block = createReferenceBlock(attachment);
          if (block) {
            blocks.push(block);
          }
          break;
        }

        case 'image': {
          blocks.push(createImageBlock(attachment));
          break;
        }

        case 'link': {
          blocks.push(createLinkBlock(attachment));
          break;
        }

        case 'file': {
          const name =
            attachment.name ??
            (attachment.localFile instanceof File
              ? attachment.localFile.name
              : filenameFromPath(attachment.localFile, {
                  decodeURI: true,
                })) ??
            undefined;
          blob = appendFileUploadToPostBlob(blob, {
            fileUri: UploadedFileAttachment.uri(attachment),
            name,
            mimeType: attachment.mimeType,
            size: attachment.size,
          });
          break;
        }

        case 'voicememo': {
          blob = appendToPostBlob(blob, {
            type: 'voicememo',
            version: 1,
            fileUri: uploadStateUri(attachment.uploadState),
            size: attachment.size,
            transcription: attachment.transcription,
            waveformPreview: attachment.waveformPreview,
            duration: attachment.duration,
          });
          break;
        }

        case 'video': {
          const name =
            attachment.name ??
            (attachment.localFile instanceof File
              ? attachment.localFile.name
              : filenameFromPath(attachment.localFile, { decodeURI: true })) ??
            undefined;
          blob = appendVideoToPostBlob(blob, {
            fileUri: UploadedVideoAttachment.uri(attachment),
            name,
            mimeType: attachment.mimeType,
            size: attachment.size,
            width: attachment.width,
            height: attachment.height,
            duration: attachment.duration,
            posterUri: attachment.posterUri,
          });
          break;
        }
      }
    });

  const story = constructStory(content);

  if (blocks && blocks.length > 0) {
    if (channelType === 'chat') {
      story.unshift(...blocks.map((block) => ({ block })));
    } else {
      story.push(...blocks.map((block) => ({ block })));
    }
  }

  story.unshift(...quotes.map((quote) => ({ inline: [quote] })));

  const metadata: PostMetadata = { title };

  if (image) {
    // HACK: `draft.image` is a URI string, which might be local (e.g. `file://`).
    // We want to set `metadata.image` to a web-accessible URI, so if it's local,
    // find the corresponding finalized attachment to get the web-accessible URI.
    //
    // (We could do this unconditionally, but we omit *some* images from
    // `attachments` for historical reasons - in these cases, we won't be able
    // to find the finalized attachment. If we are omitting an attachment, it's
    // likely because the image is already uploaded -> `draft.image` is already
    // a web-accessible URI. If `draft.image` is web-accessible, we can just
    // use it directly.)
    const localPrefixes = ['file:', 'blob:', 'data:', 'content:'];
    const isLocal = localPrefixes.some((prefix) => image.startsWith(prefix));

    if (isLocal) {
      const attachment = attachments.find(
        (a): a is UploadedImageAttachment =>
          a.type === 'image' && a.file.uri === image
      );
      if (!attachment) {
        throw new Error('unable to attach image');
      }
      metadata.image =
        attachment.uploadState.status === 'success'
          ? attachment.uploadState.remoteUri
          : attachment.uploadState.localUri;
    } else {
      metadata.image = image;
    }
  } else {
    metadata.image = null;
  }

  return { story, metadata, blob };
}

function createImageBlock(attachment: UploadedImageAttachment): Block {
  return {
    image: {
      src:
        attachment.uploadState.status === 'success'
          ? attachment.uploadState.remoteUri
          : attachment.uploadState.localUri,
      height: attachment.file.height,
      width: attachment.file.width,
      alt: 'image',
    },
  };
}

function createLinkBlock(attachment: LinkAttachment): Block {
  if (attachment.type !== 'link') {
    throw new Error('createLinkBlock called with non-link attachment');
  }
  return {
    link: {
      url: attachment.url,
      meta: {
        siteIconUrl: attachment.siteIconUrl,
        siteName: attachment.siteName,
        title: attachment.title,
        author: attachment.author,
        description: attachment.description,
        previewImageUrl: attachment.previewImageUrl,
        previewImageHeight: attachment.previewImageHeight,
        previewImageWidth: attachment.previewImageWidth,
      },
    },
  };
}

function createBlockquote(text: string): Inline {
  return {
    blockquote: text
      .split('\n')
      .flatMap((line, i): Inline[] => (i ? [{ break: null }, line] : [line])),
  };
}

function createReferenceBlock(
  attachment: ReferenceAttachment
): Block | undefined {
  const cite = pathToCite(attachment.path);
  return cite ? { cite } : undefined;
}
