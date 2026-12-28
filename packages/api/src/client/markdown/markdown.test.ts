import { describe, expect, it } from 'vitest';

import type { Story } from '../../urbit/channel';
import { convertContent } from '../postContent';
import { parseGroupMentions } from './groupMentionPlugin';
import { markdownToStory, roleMentionCandidates } from './parse';
import {
  blockToMarkdown,
  inlinesToMarkdown,
  storyToMarkdown,
} from './serialize';

describe('ship mention parsing', () => {
  it('keeps text without ships as a single text inline', () => {
    expect(markdownToStory('Hello world')).toEqual([
      { inline: ['Hello world'] },
    ]);
  });
});

describe('parseGroupMentions', () => {
  it('parses an isolated term-shaped role mention', () => {
    expect(parseGroupMentions('Hello @admin!')).toEqual([
      { type: 'text', value: 'Hello ' },
      { type: 'groupMention', value: 'admin' },
      { type: 'text', value: '!' },
    ]);
  });
});

describe('markdownToStory', () => {
  describe('empty input handling', () => {
    it('returns empty array for empty string', () => {
      expect(markdownToStory('')).toEqual([]);
    });

    it('returns empty array for whitespace-only string', () => {
      expect(markdownToStory('   \n\t  ')).toEqual([]);
    });

    it('returns empty array for null/undefined', () => {
      expect(markdownToStory(null as unknown as string)).toEqual([]);
      expect(markdownToStory(undefined as unknown as string)).toEqual([]);
    });
  });

  describe('paragraph conversion', () => {
    it('converts single paragraph to VerseInline', () => {
      const result = markdownToStory('Hello world');
      expect(result).toEqual([{ inline: ['Hello world'] }]);
    });

    it('converts multiple paragraphs to multiple VerseInlines', () => {
      const result = markdownToStory('First paragraph\n\nSecond paragraph');
      expect(result).toEqual([
        { inline: ['First paragraph'] },
        { inline: ['Second paragraph'] },
      ]);
    });

    it('preserves inline formatting in paragraphs', () => {
      const result = markdownToStory('**bold** and *italic* text');
      expect(result).toEqual([
        {
          inline: [
            { bold: ['bold'] },
            ' and ',
            { italics: ['italic'] },
            ' text',
          ],
        },
      ]);
    });

    it('converts ship mentions in paragraphs', () => {
      const result = markdownToStory('Hello ~sampel-palnet!');
      expect(result).toEqual([
        { inline: ['Hello ', { ship: '~sampel-palnet' }, '!'] },
      ]);
    });
  });

  describe('inline formatting', () => {
    it('converts **bold** to Bold inline', () => {
      const result = markdownToStory('**bold text**');
      expect(result).toEqual([{ inline: [{ bold: ['bold text'] }] }]);
    });

    it('converts *italic* to Italics inline', () => {
      const result = markdownToStory('*italic text*');
      expect(result).toEqual([{ inline: [{ italics: ['italic text'] }] }]);
    });

    it('converts ~~strike~~ to Strikethrough inline', () => {
      const result = markdownToStory('~~struck text~~');
      expect(result).toEqual([{ inline: [{ strike: ['struck text'] }] }]);
    });

    it('converts `code` to InlineCode', () => {
      const result = markdownToStory('`inline code`');
      expect(result).toEqual([{ inline: [{ 'inline-code': 'inline code' }] }]);
    });

    it('converts [text](url) to Link inline', () => {
      const result = markdownToStory('[click here](https://example.com)');
      expect(result).toEqual([
        {
          inline: [
            {
              link: {
                href: 'https://example.com',
                content: 'click here',
              },
            },
          ],
        },
      ]);
    });

    it('preserves a ship mention in a link label', () => {
      const result = markdownToStory('[~zod](https://example.com)');
      expect(result).toEqual([
        {
          inline: [
            {
              link: {
                href: 'https://example.com',
                content: '~zod',
              },
            },
          ],
        },
      ]);
    });

    it('handles nested formatting (bold inside italic)', () => {
      const result = markdownToStory('*italic **bold** text*');
      expect(result).toEqual([
        {
          inline: [
            {
              italics: ['italic ', { bold: ['bold'] }, ' text'],
            },
          ],
        },
      ]);
    });
  });

  describe('ship mentions', () => {
    it('handles galaxy names', () => {
      const result = markdownToStory('~zod');
      expect(result).toEqual([{ inline: [{ ship: '~zod' }] }]);
    });

    it('handles star names', () => {
      const result = markdownToStory('~marzod');
      expect(result).toEqual([{ inline: [{ ship: '~marzod' }] }]);
    });

    it('handles planet names', () => {
      const result = markdownToStory('~sampel-palnet');
      expect(result).toEqual([{ inline: [{ ship: '~sampel-palnet' }] }]);
    });

    it('handles moon names', () => {
      const result = markdownToStory('~dozzod-dozzod-sampel-palnet');
      expect(result).toEqual([
        { inline: [{ ship: '~dozzod-dozzod-sampel-palnet' }] },
      ]);
    });

    it('handles multiple ship mentions', () => {
      const result = markdownToStory('~zod and ~bus are ships');
      expect(result).toEqual([
        {
          inline: [{ ship: '~zod' }, ' and ', { ship: '~bus' }, ' are ships'],
        },
      ]);
    });

    it('handles ship mention with formatting', () => {
      const result = markdownToStory('Hello **~sampel-palnet**!');
      expect(result).toEqual([
        {
          inline: ['Hello ', { bold: [{ ship: '~sampel-palnet' }] }, '!'],
        },
      ]);
    });
  });

  describe('escaped and referenced tildes stay literal', () => {
    it('keeps a backslash-escaped ship literal (the issue example)', () => {
      expect(markdownToStory('; \\~ripdys is your neighbor')).toEqual([
        { inline: ['; ~ripdys is your neighbor'] },
      ]);
    });

    it('keeps an escaped ship inside bold literal', () => {
      expect(markdownToStory('**\\~zod**')).toEqual([
        { inline: [{ bold: ['~zod'] }] },
      ]);
    });

    it('keeps an escaped ship in a link label literal', () => {
      expect(markdownToStory('[\\~zod](https://example.com)')).toEqual([
        {
          inline: [{ link: { href: 'https://example.com', content: '~zod' } }],
        },
      ]);
    });

    it('keeps an escaped ship in a header literal', () => {
      expect(markdownToStory('# \\~zod')).toEqual([
        { block: { header: { tag: 'h1', content: ['~zod'] } } },
      ]);
    });

    it.each(['&#126;zod hello', '&#x7E;zod hello'])(
      'keeps the character reference %s literal',
      (markdown) => {
        expect(markdownToStory(markdown)).toEqual([{ inline: ['~zod hello'] }]);
      }
    );

    it('keeps an escaped ship in a table cell literal', () => {
      const story = markdownToStory('| h |\n| --- |\n| \\~zod |');
      expect(JSON.stringify(story)).not.toContain('"ship"');
      expect(story).toEqual([{ inline: ['| h  |\n| ----- |\n| \\~zod |'] }]);
    });

    it('preserves the sigil in image alt text', () => {
      expect(markdownToStory('![~zod](https://x.test/i.png)')).toEqual([
        {
          block: {
            image: {
              src: 'https://x.test/i.png',
              alt: '~zod',
              width: 0,
              height: 0,
            },
          },
        },
      ]);
    });
  });

  describe('trailing boundary enforcement', () => {
    it.each([
      '~zod2 hello',
      'ping ~foo-bar ok',
      '~zodabcx',
      '~zod-monster',
      '~zod-ab',
      '~zo',
      '~ZOD',
      '~zodA',
      '~zod9',
    ])('keeps %s fully literal', (markdown) => {
      expect(markdownToStory(markdown)).toEqual([{ inline: [markdown] }]);
    });

    it('still permits a mention before punctuation', () => {
      expect(markdownToStory('~zod.')).toEqual([
        { inline: [{ ship: '~zod' }, '.'] },
      ]);
    });

    it('still permits a mention inside parentheses', () => {
      expect(markdownToStory('(~zod)')).toEqual([
        { inline: ['(', { ship: '~zod' }, ')'] },
      ]);
    });

    it('still permits two adjacent mentions', () => {
      expect(markdownToStory('~zod~bus')).toEqual([
        { inline: [{ ship: '~zod' }, { ship: '~bus' }] },
      ]);
    });

    it('still permits a mid-word mention (no left boundary)', () => {
      expect(markdownToStory('abc~zod')).toEqual([
        { inline: ['abc', { ship: '~zod' }] },
      ]);
    });
  });

  describe('comet names', () => {
    const comet = '~lisfed-hobtex-tinres-walmyr--donsut-toprep-fanfep-samzod';

    it('parses a full comet as one mention', () => {
      expect(markdownToStory(`hi ${comet} bye`)).toEqual([
        { inline: ['hi ', { ship: comet }, ' bye'] },
      ]);
    });

    it('keeps a --joined comet-shaped name with invalid syllables as text', () => {
      expect(markdownToStory('~zod--wordly')).toEqual([
        { inline: ['~zod--wordly'] },
      ]);
    });

    it.each(['~zod--', '~zod--word'])(
      'keeps the incomplete comet tail %s fully literal',
      (markdown) => {
        expect(markdownToStory(markdown)).toEqual([{ inline: [markdown] }]);
      }
    );

    it('round-trips a comet mention byte-stably', () => {
      const story: Story = [{ inline: [{ ship: comet }] }];
      const once = storyToMarkdown(story);
      expect(markdownToStory(once)).toEqual(story);
      expect(storyToMarkdown(markdownToStory(once))).toBe(once);
    });
  });

  describe('@p syllable validation', () => {
    it.each(['~word', '~thanks', '~hello', '~sampel-palnat'])(
      'keeps %s as plain text',
      (name) => {
        expect(markdownToStory(`hi ${name} bye`)).toEqual([
          { inline: [`hi ${name} bye`] },
        ]);
      }
    );

    it.each([
      '~zod',
      '~marzod',
      '~sampel-palnet',
      '~dozzod-dozzod-sampel-palnet',
      '~sampel-palnet-sampel-palnet-sampel-palnet-sampel-palnet',
    ])('parses %s as a mention', (name) => {
      expect(markdownToStory(`hi ${name} bye`)).toEqual([
        { inline: ['hi ', { ship: name }, ' bye'] },
      ]);
    });

    it('keeps an invalid name inside bold as bold text', () => {
      expect(markdownToStory('**~word**')).toEqual([
        { inline: [{ bold: ['~word'] }] },
      ]);
    });
  });

  describe('email-autolink coexistence', () => {
    it('does not splice a mention into an autolinked URL path', () => {
      const result = markdownToStory('see https://x.test/~zod/page ok');
      expect(result).toEqual([
        {
          inline: [
            'see ',
            {
              link: {
                href: 'https://x.test/~zod/page',
                content: 'https://x.test/~zod/page',
              },
            },
            ' ok',
          ],
        },
      ]);
    });

    it.each([
      ['~zod@example.com', '~', 'zod@example.com'],
      ['foo~zod@example.com', 'foo~', 'zod@example.com'],
      ['~zod.bar@example.com', '~', 'zod.bar@example.com'],
      ['~zod+x@example.com', '~', 'zod+x@example.com'],
      ['~zod-foo@example.com', '~', 'zod-foo@example.com'],
      ['~zod_x@example.com', '~', 'zod_x@example.com'],
    ])(
      'preserves the autolink and creates no mention for %s',
      (markdown, prefix, email) => {
        expect(markdownToStory(markdown)).toEqual([
          {
            inline: [
              prefix,
              { link: { href: `mailto:${email}`, content: email } },
            ],
          },
        ]);
      }
    );

    it('keeps a non-autolinking @-tail fully literal (documented divergence)', () => {
      // The base promoted a mention here; with no dotted domain no GFM
      // autolink forms, and the guard goes literal instead.
      expect(markdownToStory('~zod@example')).toEqual([
        { inline: ['~zod@example'] },
      ]);
    });

    it('keeps the mention when no @ follows the local-part run', () => {
      expect(markdownToStory('~zod.bar hello')).toEqual([
        { inline: [{ ship: '~zod' }, '.bar hello'] },
      ]);
      expect(markdownToStory('~zod_foo hello')).toEqual([
        { inline: [{ ship: '~zod' }, '_foo hello'] },
      ]);
    });
  });

  describe('strikethrough interplay', () => {
    it('parses a mention followed by a lone tilde', () => {
      expect(markdownToStory('~zod~ hi')).toEqual([
        { inline: [{ ship: '~zod' }, '~ hi'] },
      ]);
    });

    it('keeps an unpaired double-tilde run fully literal', () => {
      // Deliberate delta: the old post-parse scan promoted ~zod out of the
      // literal ~~zod text; the tokenizer consumes the run as close-only
      // strikethrough data and never re-attempts the ship construct.
      expect(markdownToStory('~~zod')).toEqual([{ inline: ['~~zod'] }]);
    });
  });

  describe('header conversion', () => {
    it('converts h1 header to VerseBlock', () => {
      const result = markdownToStory('# Header One');
      expect(result).toEqual([
        { block: { header: { tag: 'h1', content: ['Header One'] } } },
      ]);
    });

    it('converts multiple header levels', () => {
      const result = markdownToStory('# H1\n\n## H2\n\n### H3');
      expect(result).toEqual([
        { block: { header: { tag: 'h1', content: ['H1'] } } },
        { block: { header: { tag: 'h2', content: ['H2'] } } },
        { block: { header: { tag: 'h3', content: ['H3'] } } },
      ]);
    });

    it('preserves formatting in headers', () => {
      const result = markdownToStory('# **Bold** Header');
      expect(result).toEqual([
        {
          block: {
            header: { tag: 'h1', content: [{ bold: ['Bold'] }, ' Header'] },
          },
        },
      ]);
    });
  });

  describe('code block conversion', () => {
    it('converts fenced code block to VerseBlock with language', () => {
      const result = markdownToStory('```js\nconst x = 1;\n```');
      expect(result).toEqual([
        { block: { code: { code: 'const x = 1;', lang: 'js' } } },
      ]);
    });

    it('handles code block without language (defaults to text)', () => {
      const result = markdownToStory('```\nplain code\n```');
      expect(result).toEqual([
        { block: { code: { code: 'plain code', lang: 'text' } } },
      ]);
    });
  });

  describe('horizontal rule conversion', () => {
    it('converts --- to VerseBlock with Rule', () => {
      const result = markdownToStory('---');
      expect(result).toEqual([{ block: { rule: null } }]);
    });
  });

  describe('image conversion', () => {
    it('splits a paragraph around images and keeps nested images wire-legal', () => {
      const url = 'https://example.com/chart.png';
      const image = '![chart][ref]';
      const link = { link: { href: url, content: 'chart' } };
      expect(
        markdownToStory(
          `left ${image} right\n\n# ${image}\n\n**${image}**\n\n[ref]: ${url}`
        )
      ).toEqual([
        { inline: ['left '] },
        { block: { image: { src: url, alt: 'chart', height: 0, width: 0 } } },
        { inline: [' right'] },
        { block: { header: { tag: 'h1', content: [link] } } },
        { inline: [{ bold: [link] }] },
      ]);
    });

    it('converts standalone image to VerseBlock', () => {
      const result = markdownToStory('![alt text](image.png)');
      expect(result).toEqual([
        {
          block: {
            image: { src: 'image.png', alt: 'alt text', height: 0, width: 0 },
          },
        },
      ]);
    });
  });

  it('resolves full, collapsed and shortcut references from the first definition', () => {
    const href = 'https://example.com/first';
    const story = markdownToStory(
      'See **[the *guide*][D]**, [d][] and [d]. [missing]\n\n' +
        `> Source\n>\n> [d]: ${href}\n\n[D]: https://example.com/second`
    );
    expect(story).toEqual([
      {
        inline: [
          'See ',
          { bold: [{ link: { href, content: 'the guide' } }] },
          ', ',
          { link: { href, content: 'd' } },
          ' and ',
          { link: { href, content: 'd' } },
          '. [missing]',
        ],
      },
      { inline: [{ blockquote: ['Source'] }] },
    ]);
  });

  describe('list conversion', () => {
    it('keeps text following a nested list in the same checked item, in order', () => {
      const story = markdownToStory(
        '- [x] read\n  - chapter\n\n  discuss\n  1. next\n\n  finish'
      );
      expect(story[0]).toHaveProperty(
        'block.listing.list.items.0.item.0.task',
        {
          checked: true,
          content: [
            'read',
            { break: null },
            '* ',
            'chapter',
            { break: null },
            'discuss',
            { break: null },
            '1. ',
            'next',
            { break: null },
            'finish',
          ],
        }
      );
    });

    it('keeps a final sublist structured when followed by metadata', () => {
      const story = markdownToStory(
        '- parent\n  - [child][d]\n\n  [d]: https://example.com\n\n  <!-- hidden -->'
      );
      expect(story[0]).toHaveProperty('block.listing.list.items.0.list.items', [
        { item: [{ link: { href: 'https://example.com', content: 'child' } }] },
      ]);
    });

    it('keeps mentions and links active in a checklist before a continuation', () => {
      const story = markdownToStory(
        '- parent\n  - [x] ~zod @admin [doc][d]\n  - [ ] next\n\n  tail\n\n[d]: https://example.com',
        { roleMentions: { roleIds: new Set(['admin']) } }
      );
      expect(story[0]).toHaveProperty('block.listing.list.items.0.item', [
        'parent',
        { break: null },
        '* [x] ',
        { ship: '~zod' },
        ' ',
        { sect: 'admin' },
        ' ',
        { link: { href: 'https://example.com', content: 'doc' } },
        { break: null },
        '* [ ] ',
        'next',
        { break: null },
        'tail',
      ]);
      expect(storyToMarkdown(story, { strict: true })).toContain('tail');
    });

    it('converts unordered list to VerseBlock', () => {
      const result = markdownToStory('- item1\n- item2');
      expect(result).toEqual([
        {
          block: {
            listing: {
              list: {
                type: 'unordered',
                contents: [],
                items: [{ item: ['item1'] }, { item: ['item2'] }],
              },
            },
          },
        },
      ]);
    });

    it('converts ordered list to VerseBlock', () => {
      const result = markdownToStory('1. first\n2. second');
      expect(result).toEqual([
        {
          block: {
            listing: {
              list: {
                type: 'ordered',
                contents: [],
                items: [{ item: ['first'] }, { item: ['second'] }],
              },
            },
          },
        },
      ]);
    });

    it('converts task list to VerseBlock', () => {
      const result = markdownToStory('- [ ] todo\n- [x] done');
      expect(result).toEqual([
        {
          block: {
            listing: {
              list: {
                type: 'tasklist',
                contents: [],
                items: [
                  { item: [{ task: { checked: false, content: ['todo'] } }] },
                  { item: [{ task: { checked: true, content: ['done'] } }] },
                ],
              },
            },
          },
        },
      ]);
    });

    it('preserves a checked item after a plain item', () => {
      expect(markdownToStory('- plain\n- [x] done')).toEqual([
        {
          block: {
            listing: {
              list: {
                type: 'tasklist',
                contents: [],
                items: [
                  { item: ['plain'] },
                  { item: [{ task: { checked: true, content: ['done'] } }] },
                ],
              },
            },
          },
        },
      ]);
    });

    // A checked parent task containing a sub-list takes a different code path
    // from a flat task item, and that path previously had no coverage of its
    // checked state.
    it('preserves the checked state of a parent task with a nested list', () => {
      const result = markdownToStory('- [x] parent task\n  - child') as never;
      const parent = (result as any)[0].block.listing.list.items[0];
      expect(parent.list.contents[0]).toEqual({
        task: { checked: true, content: ['parent task'] },
      });
      expect(parent.list.items).toEqual([{ item: ['child'] }]);
    });

    it('keeps a plain item after a checked item plain', () => {
      expect(markdownToStory('- [x] done\n- plain')).toEqual([
        {
          block: {
            listing: {
              list: {
                type: 'tasklist',
                contents: [],
                items: [
                  { item: [{ task: { checked: true, content: ['done'] } }] },
                  { item: ['plain'] },
                ],
              },
            },
          },
        },
      ]);
    });

    it('preserves checked and unchecked items mixed with plain items', () => {
      expect(
        markdownToStory('- plain before\n- [ ] todo\n- [x] done\n- plain after')
      ).toEqual([
        {
          block: {
            listing: {
              list: {
                type: 'tasklist',
                contents: [],
                items: [
                  { item: ['plain before'] },
                  { item: [{ task: { checked: false, content: ['todo'] } }] },
                  { item: [{ task: { checked: true, content: ['done'] } }] },
                  { item: ['plain after'] },
                ],
              },
            },
          },
        },
      ]);
    });

    it('classifies a nested list as a task list when only its last item is checked', () => {
      expect(
        markdownToStory(
          '- parent\n  - first plain\n  - second plain\n  - [x] last'
        )
      ).toEqual([
        {
          block: {
            listing: {
              list: {
                type: 'unordered',
                contents: [],
                items: [
                  {
                    list: {
                      type: 'tasklist',
                      contents: ['parent'],
                      items: [
                        { item: ['first plain'] },
                        { item: ['second plain'] },
                        {
                          item: [
                            { task: { checked: true, content: ['last'] } },
                          ],
                        },
                      ],
                    },
                  },
                ],
              },
            },
          },
        },
      ]);
    });
  });

  describe('blockquote conversion', () => {
    it('converts blockquote to VerseInline with Blockquote', () => {
      const result = markdownToStory('> quoted text');
      expect(result).toEqual([{ inline: [{ blockquote: ['quoted text'] }] }]);
    });

    it('preserves formatting in blockquotes', () => {
      const result = markdownToStory('> **bold** quote');
      expect(result).toEqual([
        { inline: [{ blockquote: [{ bold: ['bold'] }, ' quote'] }] },
      ]);
    });

    it('preserves a quoted list as visible Markdown', () => {
      const result = markdownToStory('> - first\n> - second');
      expect(result).toEqual([
        { inline: [{ blockquote: ['* first\n* second'] }] },
      ]);
    });

    it('preserves a quoted heading as visible Markdown', () => {
      const result = markdownToStory('> ## Quoted heading');
      expect(result).toEqual([
        { inline: [{ blockquote: ['## Quoted heading'] }] },
      ]);
    });

    it('preserves a quoted rule as visible Markdown', () => {
      const result = markdownToStory('> ---');
      expect(result).toEqual([{ inline: [{ blockquote: ['***'] }] }]);
    });

    it('preserves a quoted table as visible Markdown', () => {
      const result = markdownToStory(
        '> | A | B |\n> | :--- | ---: |\n> | 1 | 2 |'
      );
      expect(result).toEqual([
        {
          inline: [
            {
              blockquote: ['| A | B |\n| :--- | ---: |\n| 1 | 2 |'],
            },
          ],
        },
      ]);
    });

    it('preserves a quoted HTML block as visible text', () => {
      const result = markdownToStory('> <div>quoted html</div>');
      expect(result).toEqual([
        { inline: [{ blockquote: ['<div>quoted html</div>'] }] },
      ]);
    });

    it('separates surrounding paragraphs from a quoted block child', () => {
      const result = markdownToStory('> intro\n>\n> - listed\n>\n> outro');
      expect(result).toEqual([
        {
          inline: [
            {
              blockquote: [
                'intro',
                { break: null },
                '* listed',
                { break: null },
                'outro',
              ],
            },
          ],
        },
      ]);
    });
  });

  describe('table conversion', () => {
    it('preserves renderable table syntax and alignment', () => {
      const markdown = '| A | B |\n| :--- | ---: |\n| 1 | 2 |';
      const story = markdownToStory(markdown);

      expect(story).toEqual([{ inline: [markdown] }]);
      expect(convertContent(story, null)).toEqual([
        {
          type: 'table',
          header: {
            cells: [
              { content: [{ type: 'text', text: 'A' }] },
              { content: [{ type: 'text', text: 'B' }] },
            ],
          },
          rows: [
            {
              cells: [
                { content: [{ type: 'text', text: '1' }] },
                { content: [{ type: 'text', text: '2' }] },
              ],
            },
          ],
          align: ['left', 'right'],
        },
      ]);
    });

    it('preserves literal markdown syntax and pipes in table cells', () => {
      const story = markdownToStory(
        '| Value |\n| --- |\n| \\*literal\\* |\n| a \\| b |'
      );

      expect(convertContent(story, null)).toEqual([
        {
          type: 'table',
          header: {
            cells: [{ content: [{ type: 'text', text: 'Value' }] }],
          },
          rows: [
            {
              cells: [{ content: [{ type: 'text', text: '*literal*' }] }],
            },
            {
              cells: [{ content: [{ type: 'text', text: 'a | b' }] }],
            },
          ],
          align: [null],
        },
      ]);
    });

    it('keeps a pipe inside a code span within its cell', () => {
      // GFM splits the cell on the unescaped pipe (GitHub does too); the
      // author meant the code span to protect it.
      const story = markdownToStory(
        '| A | B |\n| --- | --- |\n| `x | y` | z |'
      );

      expect(convertContent(story, null)).toEqual([
        {
          type: 'table',
          header: {
            cells: [
              { content: [{ type: 'text', text: 'A' }] },
              { content: [{ type: 'text', text: 'B' }] },
            ],
          },
          rows: [
            {
              cells: [
                {
                  content: [
                    {
                      type: 'style',
                      style: 'code',
                      children: [{ type: 'text', text: 'x | y' }],
                    },
                  ],
                },
                { content: [{ type: 'text', text: 'z' }] },
              ],
            },
          ],
          align: [null, null],
        },
      ]);
    });

    it('finds the rows whatever the line endings', () => {
      // remark counts bare `\r` and `\r\n` as line endings too; the row
      // lookup must agree with it or an ordinary table would throw.
      for (const eol of ['\r', '\r\n']) {
        const story = markdownToStory(
          ['| A | B |', '| --- | --- |', '| `x | y` | z |'].join(eol)
        );
        const [table] = convertContent(story, null);
        if (table.type !== 'table') throw new Error('unreachable');
        expect(table.rows[0].cells).toHaveLength(2);
        expect(table.rows[0].cells[0].content).toEqual([
          {
            type: 'style',
            style: 'code',
            children: [{ type: 'text', text: 'x | y' }],
          },
        ]);
      }
    });

    it('leaves a pipe inside a code span outside a table alone', () => {
      expect(markdownToStory('use `a | b` here')).toEqual([
        { inline: ['use ', { 'inline-code': 'a | b' }, ' here'] },
      ]);
      expect(markdownToStory('```\n| A |\n| --- |\n| `x | y` |\n```')).toEqual([
        {
          block: {
            code: { code: '| A |\n| --- |\n| `x | y` |', lang: 'text' },
          },
        },
      ]);
    });
  });

  describe('parse-side flattener boundaries', () => {
    it('separates a mention from text fused by a character reference in a table', () => {
      // The character reference is a token boundary, so the cell parses as
      // mention ~zod plus text abc; the flattener must not re-fuse them.
      const story = markdownToStory('| h |\n| --- |\n| ~zod&#97;bc |');
      expect(JSON.stringify(story)).toContain('~zod<!-- -->abc');
      expect(JSON.stringify(story)).not.toContain('~zodabc');
    });

    it('separates a mention in a quoted list flattened to markdown', () => {
      const story = markdownToStory('> - ~zod&#97;bc');
      expect(JSON.stringify(story)).toContain('~zod<!-- -->abc');
      expect(JSON.stringify(story)).not.toContain('~zodabc');
    });
  });

  describe('mixed content', () => {
    it('converts mixed inline and block content', () => {
      const result = markdownToStory(
        '# Title\n\nA paragraph with **bold**.\n\n- list item\n\n> quote'
      );
      expect(result).toEqual([
        { block: { header: { tag: 'h1', content: ['Title'] } } },
        { inline: ['A paragraph with ', { bold: ['bold'] }, '.'] },
        {
          block: {
            listing: {
              list: {
                type: 'unordered',
                contents: [],
                items: [{ item: ['list item'] }],
              },
            },
          },
        },
        { inline: [{ blockquote: ['quote'] }] },
      ]);
    });
  });
});

describe('Story to Markdown to Story structural round trips', () => {
  function expectRoundTrip(story: Story, expected: Story = story): void {
    expect(markdownToStory(storyToMarkdown(story, { strict: true }))).toEqual(
      expected
    );
  }

  it('preserves a nested quote with a block separator', () => {
    expectRoundTrip(
      [
        {
          inline: [
            {
              blockquote: ['outer', { blockquote: ['inner'] }],
            },
          ],
        },
      ],
      [
        {
          inline: [
            {
              blockquote: ['outer', { break: null }, { blockquote: ['inner'] }],
            },
          ],
        },
      ]
    );
  });

  it('preserves code inside a quote with block separators', () => {
    expectRoundTrip(
      [
        {
          inline: [
            {
              blockquote: [
                'before quoted code',
                { code: 'quoted-code()' },
                'after quoted code',
              ],
            },
          ],
        },
      ],
      [
        {
          inline: [
            {
              blockquote: [
                'before quoted code',
                { break: null },
                { code: 'quoted-code()' },
                { break: null },
                'after quoted code',
              ],
            },
          ],
        },
      ]
    );
  });

  it('preserves code inside a list item with block separators', () => {
    expectRoundTrip(
      [
        {
          block: {
            listing: {
              list: {
                type: 'unordered',
                contents: [],
                items: [
                  {
                    item: [
                      'before listed code',
                      { code: 'listed-code()' },
                      'after listed code',
                    ],
                  },
                ],
              },
            },
          },
        },
      ],
      [
        {
          block: {
            listing: {
              list: {
                type: 'unordered',
                contents: [],
                items: [
                  {
                    item: [
                      'before listed code',
                      { break: null },
                      { code: 'listed-code()' },
                      { break: null },
                      'after listed code',
                    ],
                  },
                ],
              },
            },
          },
        },
      ]
    );
  });

  it('preserves code inside task content with block separators', () => {
    expectRoundTrip(
      [
        {
          block: {
            listing: {
              list: {
                type: 'tasklist',
                contents: [],
                items: [
                  {
                    item: [
                      {
                        task: {
                          checked: true,
                          content: [
                            'before task code',
                            { code: 'task-code()' },
                            'after task code',
                          ],
                        },
                      },
                    ],
                  },
                ],
              },
            },
          },
        },
      ],
      [
        {
          block: {
            listing: {
              list: {
                type: 'tasklist',
                contents: [],
                items: [
                  {
                    item: [
                      {
                        task: {
                          checked: true,
                          content: [
                            'before task code',
                            { break: null },
                            { code: 'task-code()' },
                            { break: null },
                            'after task code',
                          ],
                        },
                      },
                    ],
                  },
                ],
              },
            },
          },
        },
      ]
    );
  });

  it('preserves a quoted ship mention', () => {
    expectRoundTrip([
      {
        inline: [
          {
            blockquote: ['quoted ', { ship: '~zod' }],
          },
        ],
      },
    ]);
  });

  it('preserves a backend-wire-shaped ship mention', () => {
    expectRoundTrip([{ inline: [{ ship: '~zod' }] }]);
  });

  it('preserves ship and group mentions in a link label', () => {
    expectRoundTrip([
      {
        inline: [
          {
            link: {
              href: 'https://example.com',
              content: '~zod and @wire-admin',
            },
          },
        ],
      },
    ]);
  });

  // Story link content is a plain string, so raw inline HTML in a label has
  // nowhere to go. remark yields the tags as sibling `html` nodes around the
  // visible `text`; emitting their values would surface `<span>label</span>`
  // to the reader as the link's text.
  it('drops raw inline HTML from a link label, keeping the visible text', () => {
    expect(
      markdownToStory('[<span>label</span>](https://example.com)')
    ).toEqual([
      {
        inline: [{ link: { href: 'https://example.com', content: 'label' } }],
      },
    ]);
  });

  it('keeps image alt text as the visible content of a link label', () => {
    expect(
      markdownToStory('[![diagram](image.png)](https://example.com)')
    ).toEqual([
      {
        inline: [
          {
            link: { href: 'https://example.com', content: 'diagram' },
          },
        ],
      },
    ]);
  });

  // Pinned deliberately. `%sect` survives Story → Markdown as `@all` / `@role`
  // text, but by default the parser returns it as plain text rather than a
  // `%sect` inline: converting every isolated `@word` in ordinary prose would
  // turn it into a role mention across the whole app. Callers opt in with
  // `roleMentions`; see the 'roleMentions option' tests.
  it.each([
    {
      name: 'null sect',
      story: [{ inline: [{ sect: null }] }] as Story,
      text: '@all',
    },
    {
      name: 'named sect',
      story: [{ inline: [{ sect: 'wire-admin' }] }] as Story,
      text: '@wire-admin',
    },
  ])(
    'renders $name forward but returns it as plain text',
    ({ story, text }) => {
      const markdown = storyToMarkdown(story);
      expect(markdown.trim()).toBe(text);
      expect(markdownToStory(markdown)).toEqual([{ inline: [text] }]);
    }
  );

  it('preserves a hard break inside a blockquote', () => {
    expectRoundTrip([
      {
        inline: [
          {
            blockquote: ['a', { break: null }, 'b'],
          },
        ],
      },
    ]);
  });

  it.each([
    {
      name: 'unordered parent with ordered child',
      story: [
        {
          block: {
            listing: {
              list: {
                type: 'unordered',
                contents: [],
                items: [
                  {
                    list: {
                      type: 'ordered',
                      contents: ['unordered parent'],
                      items: [{ item: ['ordered child'] }],
                    },
                  },
                ],
              },
            },
          },
        },
      ] as Story,
    },
    {
      name: 'ordered parent with unordered child',
      story: [
        {
          block: {
            listing: {
              list: {
                type: 'ordered',
                contents: [],
                items: [
                  {
                    list: {
                      type: 'unordered',
                      contents: ['ordered parent'],
                      items: [{ item: ['unordered child'] }],
                    },
                  },
                ],
              },
            },
          },
        },
      ] as Story,
    },
    {
      name: 'tasklist parent with ordered child',
      story: [
        {
          block: {
            listing: {
              list: {
                type: 'tasklist',
                contents: [],
                items: [
                  {
                    item: [
                      {
                        task: {
                          checked: true,
                          content: ['task item'],
                        },
                      },
                    ],
                  },
                  {
                    list: {
                      type: 'ordered',
                      contents: ['tasklist parent'],
                      items: [{ item: ['ordered child'] }],
                    },
                  },
                ],
              },
            },
          },
        },
      ] as Story,
    },
  ])('preserves mixed list types: $name', ({ story }) => {
    expectRoundTrip(story);
  });
});

describe('storyToMarkdown', () => {
  it('converts empty story', () => {
    expect(storyToMarkdown([])).toBe('');
  });

  it('handles null/undefined story gracefully', () => {
    expect(storyToMarkdown(null as any)).toBe('');
    expect(storyToMarkdown(undefined as any)).toBe('');
  });

  it('converts single VerseInline', () => {
    expect(storyToMarkdown([{ inline: ['Hello, world!'] }])).toBe(
      'Hello, world!'
    );
  });

  it('converts Bold to **text**', () => {
    expect(storyToMarkdown([{ inline: [{ bold: ['bold text'] }] }])).toBe(
      '**bold text**'
    );
  });

  it('converts Italics to *text*', () => {
    expect(storyToMarkdown([{ inline: [{ italics: ['italic text'] }] }])).toBe(
      '*italic text*'
    );
  });

  it('converts ship mention', () => {
    expect(storyToMarkdown([{ inline: [{ ship: 'zod' }] }])).toBe('~zod');
  });

  it('converts a backend-shaped ship mention with exactly one sigil', () => {
    expect(storyToMarkdown([{ inline: [{ ship: '~zod' }] }])).toBe('~zod');
  });
});

describe('inlinesToMarkdown', () => {
  it('converts plain string', () => {
    expect(inlinesToMarkdown(['Hello, world!'])).toBe('Hello, world!');
  });

  it('converts Bold to **text**', () => {
    expect(inlinesToMarkdown([{ bold: ['bold text'] }])).toBe('**bold text**');
  });

  it('converts ship mention', () => {
    expect(inlinesToMarkdown([{ ship: 'zod' }])).toBe('~zod');
  });

  it('converts a backend-shaped ship mention with exactly one sigil', () => {
    expect(inlinesToMarkdown([{ ship: '~zod' }])).toBe('~zod');
  });
});

describe('blockToMarkdown', () => {
  it('converts Header h1', () => {
    expect(
      blockToMarkdown({ header: { tag: 'h1', content: ['Heading 1'] } })
    ).toBe('# Heading 1');
  });

  it('converts Code block', () => {
    expect(
      blockToMarkdown({ code: { code: 'const x = 1;', lang: 'js' } })
    ).toBe('```js\nconst x = 1;\n```');
  });

  it('converts Rule', () => {
    expect(blockToMarkdown({ rule: null })).toBe('---');
  });
});

describe('roleMentions option', () => {
  const roles = (...ids: string[]) => ({
    roleMentions: { roleIds: new Set(ids) },
  });
  const NO_ROLES = roles();
  // Every `%sect` in a story, wherever it is nested.
  const sects = (story: Story) =>
    [...JSON.stringify(story).matchAll(/"sect":(null|"[^"]*")/g)].map(
      (match) => JSON.parse(match[1]) as string | null
    );

  it('converts an allowed role to a sect inline', () => {
    expect(markdownToStory('ping @admin', roles('admin'))).toEqual([
      { inline: ['ping ', { sect: 'admin' }] },
    ]);
  });

  it('converts @all to sect null with an empty allow-list', () => {
    expect(markdownToStory('see @all', NO_ROLES)).toEqual([
      { inline: ['see ', { sect: null }] },
    ]);
  });

  it('leaves a role outside the allow-list as text', () => {
    expect(markdownToStory('@mods', roles('admin'))).toEqual([
      { inline: ['@mods'] },
    ]);
  });

  it('normalizes case', () => {
    expect(markdownToStory('@Admin and @ALL', roles('admin'))).toEqual([
      { inline: [{ sect: 'admin' }, ' and ', { sect: null }] },
    ]);
  });

  it('mixes ship and role mentions', () => {
    expect(
      markdownToStory('hey ~sampel-palnet and @Admin, see @all', roles('admin'))
    ).toEqual([
      {
        inline: [
          'hey ',
          { ship: '~sampel-palnet' },
          ' and ',
          { sect: 'admin' },
          ', see ',
          { sect: null },
        ],
      },
    ]);
  });

  it('leaves inline code, fenced code, link labels, autolinks and emails alone', () => {
    const options = roles('admin');
    expect(markdownToStory('use `@admin`', options)).toEqual([
      { inline: ['use ', { 'inline-code': '@admin' }] },
    ]);
    expect(markdownToStory('```\n@admin\n```', options)).toEqual([
      { block: { code: { code: '@admin', lang: 'text' } } },
    ]);
    for (const label of ['@admin', '@ALL', '**@all**']) {
      expect(markdownToStory(`[${label}](https://x)`, options)).toEqual([
        {
          inline: [
            {
              link: {
                href: 'https://x',
                content: label.replaceAll('*', ''),
              },
            },
          ],
        },
      ]);
    }
    for (const autolink of ['<https://x.io/@all>', 'https://x.io/@all']) {
      expect(markdownToStory(autolink, options)).toEqual([
        {
          inline: [
            {
              link: { href: 'https://x.io/@all', content: 'https://x.io/@all' },
            },
          ],
        },
      ]);
    }
    expect(
      sects(markdownToStory('mail a@admin.io or b@all.io', options))
    ).toEqual([]);
  });

  it('converts inside bold, italics, strike, quotes, lists, tasks and headings', () => {
    const options = roles('admin');
    expect(markdownToStory('**@admin** _@all_ ~~@admin~~', options)).toEqual([
      {
        inline: [
          { bold: [{ sect: 'admin' }] },
          ' ',
          { italics: [{ sect: null }] },
          ' ',
          { strike: [{ sect: 'admin' }] },
        ],
      },
    ]);
    expect(markdownToStory('> hi @admin', options)).toEqual([
      { inline: [{ blockquote: ['hi ', { sect: 'admin' }] }] },
    ]);
    expect(markdownToStory('## @all here', options)).toEqual([
      { block: { header: { tag: 'h2', content: [{ sect: null }, ' here'] } } },
    ]);
    expect(markdownToStory('- a @admin\n  - b @all', options)).toEqual([
      {
        block: {
          listing: {
            list: {
              type: 'unordered',
              contents: [],
              items: [
                {
                  list: {
                    type: 'unordered',
                    contents: ['a ', { sect: 'admin' }],
                    items: [{ item: ['b ', { sect: null }] }],
                  },
                },
              ],
            },
          },
        },
      },
    ]);
    expect(markdownToStory('- [ ] ask @admin', options)).toEqual([
      {
        block: {
          listing: {
            list: {
              type: 'tasklist',
              contents: [],
              items: [
                {
                  item: [
                    {
                      task: {
                        checked: false,
                        content: ['ask ', { sect: 'admin' }],
                      },
                    },
                  ],
                },
              ],
            },
          },
        },
      },
    ]);
  });

  it('without the option, @all and @admin stay text', () => {
    expect(markdownToStory('ping @admin and @all')).toEqual([
      { inline: ['ping @admin and @all'] },
    ]);
  });

  // Default output, pinned literally: the option is opt-in and must not
  // change what the app's callers get.
  it.each([
    {
      name: 'links',
      markdown: '[@ALL](https://x) and <https://x.io/@admin>',
      story: [
        {
          inline: [
            { link: { href: 'https://x', content: '@ALL' } },
            ' and ',
            {
              link: {
                href: 'https://x.io/@admin',
                content: 'https://x.io/@admin',
              },
            },
          ],
        },
      ],
    },
    {
      name: 'tables',
      markdown: '| a | b |\n| - | - |\n| @Admin | `@all` |',
      story: [
        {
          inline: ['| a   | b   |\n| ------ | ------ |\n| @Admin | `@all` |'],
        },
      ],
    },
    {
      name: 'tasks',
      markdown: '- [x] @all done',
      story: [
        {
          block: {
            listing: {
              list: {
                type: 'tasklist',
                contents: [],
                items: [
                  {
                    item: [{ task: { checked: true, content: ['@all done'] } }],
                  },
                ],
              },
            },
          },
        },
      ],
    },
    {
      name: 'mixed formatting',
      markdown: '**@admin** _~zod_ @all `@x`',
      story: [
        {
          inline: [
            { bold: ['@admin'] },
            ' ',
            { italics: [{ ship: '~zod' }] },
            ' @all ',
            { 'inline-code': '@x' },
          ],
        },
      ],
    },
  ])('leaves default output unchanged for $name', ({ markdown, story }) => {
    expect(markdownToStory(markdown)).toEqual(story);
  });

  describe('boundaries', () => {
    // `admin` and `admin-team` are both allowed, so a token that converts to
    // neither was rejected by the boundary rule rather than the allow-list.
    const options = roles('admin', 'admin-team');

    it.each([
      { markdown: '@all-_team', sect: [] },
      { markdown: '@admin-team_more', sect: [] },
      { markdown: '@admin__team__', sect: [] },
      { markdown: '@all__team__', sect: [] },
      { markdown: '~zod@all', sect: [] },
      { markdown: '**~zod**@all', sect: [] },
      { markdown: '**hello!**@all', sect: [null] },
      // A following formatted sibling or ship mention ends the token too.
      { markdown: '@admin**team**', sect: [] },
      { markdown: '**@admin**~zod', sect: [] },
    ])('$markdown converts $sect', ({ markdown, sect }) => {
      expect(sects(markdownToStory(markdown, options))).toEqual(sect);
      expect(roleMentionCandidates(markdown)).toEqual(
        sect.length > 0 ? ['all'] : []
      );
      // An independent token that does trigger a lookup changes nothing
      // about the boundary decision.
      const withOther = `${markdown} and @admin`;
      expect(sects(markdownToStory(withOther, options))).toEqual([
        ...sect,
        'admin',
      ]);
      expect(roleMentionCandidates(withOther)).toEqual(
        sect.length > 0 ? ['all', 'admin'] : ['admin']
      );
    });

    it.each([
      '\\@all',
      '&#64;all',
      '&#x40;all',
      '&commat;all',
      '@&#97;ll',
      '@a&#108;l',
    ])('leaves an escaped %s as text', (markdown) => {
      expect(roleMentionCandidates(markdown)).toEqual([]);
      expect(markdownToStory(markdown, options)).toEqual([
        { inline: ['@all'] },
      ]);
    });

    it('converts only the unescaped mention beside an escaped one', () => {
      const markdown = 'see \\@all and @all';
      expect(roleMentionCandidates(markdown)).toEqual(['all']);
      expect(markdownToStory(markdown, options)).toEqual([
        { inline: ['see @all and ', { sect: null }] },
      ]);
    });

    it('still converts after an escape or a reference in the same text', () => {
      expect(markdownToStory('a \\* b @admin', options)).toEqual([
        { inline: ['a * b ', { sect: 'admin' }] },
      ]);
      expect(markdownToStory('&amp; @admin', options)).toEqual([
        { inline: ['& ', { sect: 'admin' }] },
      ]);
      expect(markdownToStory('&#x1F600; @admin', options)).toEqual([
        { inline: ['\u{1F600} ', { sect: 'admin' }] },
      ]);
    });

    it('converts on continuation lines of quotes, lists and tables', () => {
      expect(
        sects(markdownToStory('> a\n> b @admin\n\n- x\n  y @all', options))
      ).toEqual(['admin', null]);
      expect(
        roleMentionCandidates('| a |\n| - |\n| x \\| @admin |\n\nl1\r\nl2 @all')
      ).toEqual(['admin', 'all']);
    });

    it('keeps a trailing hyphen in the token', () => {
      // Role ids may end in a hyphen, so `@admin-` names `admin-`, not `admin`.
      expect(roleMentionCandidates('ping @admin-')).toEqual(['admin-']);
      expect(markdownToStory('ping @admin-', roles('admin'))).toEqual([
        { inline: ['ping @admin-'] },
      ]);
      expect(markdownToStory('ping @admin-', roles('admin-'))).toEqual([
        { inline: ['ping ', { sect: 'admin-' }] },
      ]);
    });

    it('reads an outside token after a formatted link label', () => {
      const markdown = '[**@label**](https://x)@foo';
      expect(roleMentionCandidates(markdown)).toEqual(['foo']);
      expect(markdownToStory(markdown, roles('label', 'foo'))).toEqual([
        {
          inline: [
            { link: { href: 'https://x', content: '@label' } },
            { sect: 'foo' },
          ],
        },
      ]);
    });
  });
});

describe('roleMentionCandidates', () => {
  it('returns the tokens as typed', () => {
    expect(
      roleMentionCandidates('hi @Admin and @types/node, mail a@b.co')
    ).toEqual(['Admin', 'types']);
  });

  it('de-duplicates case-insensitively, keeping the first spelling', () => {
    expect(roleMentionCandidates('@Mods @mods @ALL @MODS @all')).toEqual([
      'Mods',
      'ALL',
    ]);
  });

  it('returns nothing for text without a token, or for blank text', () => {
    expect(roleMentionCandidates('plain ~zod text')).toEqual([]);
    expect(roleMentionCandidates('')).toEqual([]);
  });

  it('skips code, links and footnote definitions', () => {
    expect(
      roleMentionCandidates(
        '`@a` [@b](https://x) <https://x/@c>\n\n```\n@d\n```\n\n[^1]: @e'
      )
    ).toEqual([]);
  });

  it('finds tokens inside task items', () => {
    expect(roleMentionCandidates('- [ ] ask @mods')).toEqual(['mods']);
  });

  it('agrees with the transform on protected table cells', () => {
    const markdown =
      '| a | b |\n| - | - |\n| `@types/node` | [@mods](https://x) |';
    expect(roleMentionCandidates(markdown)).toEqual([]);
    // Allowing the protected tokens converts nothing either.
    expect(
      markdownToStory(markdown, {
        roleMentions: { roleIds: new Set(['types', 'mods']) },
      })
    ).toEqual(markdownToStory(markdown));
  });

  it('finds a table-cell token that the transform also sees', () => {
    const markdown = '| a |\n| - |\n| @Admin |';
    expect(roleMentionCandidates(markdown)).toEqual(['Admin']);
    // Tables reach the Story as text, so an allowed role is normalized to
    // its id there rather than becoming a sect.
    expect(
      markdownToStory(markdown, {
        roleMentions: { roleIds: new Set(['admin']) },
      })
    ).toEqual([{ inline: ['| a   |\n| ------ |\n| @admin |'] }]);
  });
});
