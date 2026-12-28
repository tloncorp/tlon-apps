import {
  Mention,
  contentToTextAndMentions,
  textAndMentionsToContent,
} from '@tloncorp/api/client/content-helpers';
import { Story, constructStory } from '@tloncorp/api/urbit/channel';
import { describe, expect, test } from 'vitest';

import { JSONToInlines, diaryMixedToJSON } from './tiptap';

test('textAndMentionsToContent: multiline mentions', () => {
  const text = "User One Hello, world! here's more to the message.\nUser Two";
  const mentions: Mention[] = [
    { id: 'user1', display: 'User One', start: 0, end: 8 },
    { id: 'user2', display: 'User Two', start: 51, end: 59 },
  ];

  const result = textAndMentionsToContent(text, mentions);

  expect(result).toEqual({
    type: 'doc',
    content: [
      {
        type: 'paragraph',
        content: [
          {
            type: 'mention',
            attrs: {
              id: 'user1',
            },
          },
          {
            type: 'text',
            text: " Hello, world! here's more to the message. ",
          },
        ],
      },
      {
        type: 'paragraph',
        content: [
          {
            type: 'mention',
            attrs: {
              id: 'user2',
            },
          },
        ],
      },
    ],
  });
});

test('textAndMentionsToContent: code blocks without mentions', () => {
  const text = 'This is a code block:\n```\n  const x = 42;\n```';
  const mentions: Mention[] = [];

  const result = textAndMentionsToContent(text, mentions);

  expect(result).toEqual({
    type: 'doc',
    content: [
      {
        type: 'paragraph',
        content: [
          {
            type: 'text',
            text: 'This is a code block: ',
          },
        ],
      },
      {
        type: 'codeBlock',
        attrs: {
          language: 'plaintext',
        },
        content: [
          {
            type: 'text',
            text: '  const x = 42;',
          },
        ],
      },
    ],
  });
});

test('textAndMentionsToContent: mixed text mentions with code blocks in between', () => {
  const text =
    'This is a code block:\n```\nconst x = 42;\n```\nUser One Hello, world!';
  const mentions: Mention[] = [
    { id: 'user1', display: 'User One', start: 44, end: 52 },
  ];

  const result = textAndMentionsToContent(text, mentions);

  expect(result).toEqual({
    type: 'doc',
    content: [
      {
        type: 'paragraph',
        content: [
          {
            type: 'text',
            text: 'This is a code block: ',
          },
        ],
      },
      {
        type: 'codeBlock',
        attrs: {
          language: 'plaintext',
        },
        content: [
          {
            type: 'text',
            text: 'const x = 42;',
          },
        ],
      },
      {
        type: 'paragraph',
        content: [
          {
            type: 'mention',
            attrs: {
              id: 'user1',
            },
          },
          {
            type: 'text',
            text: ' Hello, world! ',
          },
        ],
      },
    ],
  });
});

test('textAndMentionsToContent: inline code with punctuation after closing backtick', () => {
  const text = '`some text that should be in an inline code block`, more text';
  const mentions: Mention[] = [];

  const result = textAndMentionsToContent(text, mentions);

  expect(result).toEqual({
    type: 'doc',
    content: [
      {
        type: 'paragraph',
        content: [
          {
            type: 'text',
            text: 'some text that should be in an inline code block',
            marks: [{ type: 'code' }],
          },
          {
            type: 'text',
            text: ', more text ',
          },
        ],
      },
    ],
  });
});

test('textAndMentionsToContent: inline code with various punctuation', () => {
  const text = 'Here is `code`. And `more code`! Also `code`; works';
  const mentions: Mention[] = [];

  const result = textAndMentionsToContent(text, mentions);

  expect(result).toEqual({
    type: 'doc',
    content: [
      {
        type: 'paragraph',
        content: [
          {
            type: 'text',
            text: 'Here is ',
          },
          {
            type: 'text',
            text: 'code',
            marks: [{ type: 'code' }],
          },
          {
            type: 'text',
            text: '. And ',
          },
          {
            type: 'text',
            text: 'more code',
            marks: [{ type: 'code' }],
          },
          {
            type: 'text',
            text: '! Also ',
          },
          {
            type: 'text',
            text: 'code',
            marks: [{ type: 'code' }],
          },
          {
            type: 'text',
            text: '; works ',
          },
        ],
      },
    ],
  });
});

test('textAndMentionsToContent: inline code followed by space', () => {
  const text = 'This is `code` with space after';
  const mentions: Mention[] = [];

  const result = textAndMentionsToContent(text, mentions);

  expect(result).toEqual({
    type: 'doc',
    content: [
      {
        type: 'paragraph',
        content: [
          {
            type: 'text',
            text: 'This is ',
          },
          {
            type: 'text',
            text: 'code',
            marks: [{ type: 'code' }],
          },
          {
            type: 'text',
            text: ' with space after ',
          },
        ],
      },
    ],
  });
});

test('textAndMentionsToContent: inline code followed multipl chars', () => {
  const text =
    'This is `code`!! with multiple characters in the same word after';
  const mentions: Mention[] = [];

  const result = textAndMentionsToContent(text, mentions);

  expect(result).toEqual({
    type: 'doc',
    content: [
      {
        type: 'paragraph',
        content: [
          {
            type: 'text',
            text: 'This is ',
          },
          {
            type: 'text',
            text: 'code',
            marks: [{ type: 'code' }],
          },
          {
            type: 'text',
            text: '!! with multiple characters in the same word after ',
          },
        ],
      },
    ],
  });
});

test('textAndMentionsToContent: mention followed by punctuation (no space)', () => {
  // This test verifies the fix for TLON-5039: characters immediately after mentions are eaten
  const text = '~sampel-palnet, how are you?';
  const mentions: Mention[] = [
    { id: 'sampel-palnet', display: '~sampel-palnet', start: 0, end: 14 },
  ];

  const result = textAndMentionsToContent(text, mentions);

  expect(result).toEqual({
    type: 'doc',
    content: [
      {
        type: 'paragraph',
        content: [
          {
            type: 'mention',
            attrs: {
              id: 'sampel-palnet',
            },
          },
          {
            type: 'text',
            text: ', how are you? ',
          },
        ],
      },
    ],
  });
});

test('textAndMentionsToContent: mention followed by colon', () => {
  const text = '~sampel-palnet: hello there';
  const mentions: Mention[] = [
    { id: 'sampel-palnet', display: '~sampel-palnet', start: 0, end: 14 },
  ];

  const result = textAndMentionsToContent(text, mentions);

  expect(result).toEqual({
    type: 'doc',
    content: [
      {
        type: 'paragraph',
        content: [
          {
            type: 'mention',
            attrs: {
              id: 'sampel-palnet',
            },
          },
          {
            type: 'text',
            text: ': hello there ',
          },
        ],
      },
    ],
  });
});

test('textAndMentionsToContent: text immediately before mention (no space)', () => {
  // Verify text directly before a mention is not truncated
  const text = 'Hello~sampel-palnet';
  const mentions: Mention[] = [
    { id: 'sampel-palnet', display: '~sampel-palnet', start: 5, end: 19 },
  ];

  const result = textAndMentionsToContent(text, mentions);

  expect(result).toEqual({
    type: 'doc',
    content: [
      {
        type: 'paragraph',
        content: [
          {
            type: 'text',
            text: 'Hello ',
          },
          {
            type: 'mention',
            attrs: {
              id: 'sampel-palnet',
            },
          },
        ],
      },
    ],
  });
});

/**
 * The bare chat input round-trips a message through the wire format when you
 * edit it: text -> editor JSON -> story (what the backend stores) -> editor
 * JSON -> text. Fenced code blocks used to be dropped on the way back.
 */
describe('chat edit round-trip', () => {
  const editText = (sent: string) => {
    const story = constructStory(
      JSONToInlines(textAndMentionsToContent(sent, []))
    ) as Story;
    return contentToTextAndMentions(diaryMixedToJSON(story)).text;
  };

  test('preserves a lone code block', () => {
    expect(editText('```\nconst x = 42;\n```')).toBe('```\nconst x = 42;\n```');
  });

  test('expands a single-line fence for editing and preserves it on resend', () => {
    const edited = editText('```const x = 42;```');
    expect(edited).toBe('```\nconst x = 42;\n```');
    expect(editText(edited)).toBe(edited);
  });

  test('keeps surrounding prose outside a single-line fence', () => {
    expect(editText('before\n```x```\nafter')).toBe(
      'before \n```\nx\n```\nafter '
    );
  });

  test('keeps a leading template literal and prose after the fence', () => {
    const sent = ['Lead\n', '```', '`foo` + 1', '``` after'].join('');
    const edited = editText(sent);
    expect(edited).toBe('Lead \n```\n`foo` + 1\n```\nafter ');
    expect(editText(edited)).toBe(edited);
  });

  test('treats equal runs as fences and preserves literal ticks on their own line', () => {
    expect(editText('````foo````')).toBe('```\nfoo\n```');
    expect(editText('```\n`foo`\n```')).toBe('```\n`foo`\n```');
  });

  test('keeps the language hint out of a multiline code block', () => {
    expect(editText('```js\nlet x = 42;\n```')).toBe('```\nlet x = 42;\n```');
  });

  test('preserves a multiline code block', () => {
    expect(editText('```\nconst x = 42;\nconst y = x + 1;\n```')).toBe(
      '```\nconst x = 42;\nconst y = x + 1;\n```'
    );
  });

  test('preserves a code block between paragraphs', () => {
    // `processLine` pads each line with a trailing space on the way in, so the
    // surrounding prose comes back padded — only the fenced block matters here.
    expect(editText('before\n```\nconst x = 42;\n```\nafter')).toBe(
      'before \n```\nconst x = 42;\n```\nafter '
    );
  });

  test('preserves two code blocks', () => {
    expect(editText('```\nfirst\n```\n```\nsecond\n```')).toBe(
      '```\nfirst\n```\n```\nsecond\n```'
    );
  });

  test('leaves inline code alone', () => {
    expect(editText('use `const x = 42;` here')).toBe(
      'use `const x = 42;` here '
    );
  });

  // Editing a code block puts the caret right after the closing fence, so
  // typing there is an easy way to lose text if the fence line's remainder is
  // discarded.
  test('keeps prose typed directly onto the closing fence', () => {
    expect(editText('```\nconst x = 42;\n```after')).toBe(
      '```\nconst x = 42;\n```\nafter '
    );
  });

  test('keeps prose typed onto a longer closing fence', () => {
    expect(editText('````\nconst x = 42;\n````after')).toBe(
      '```\nconst x = 42;\n```\nafter '
    );
  });

  test('ignores whitespace after a closing fence', () => {
    expect(editText('```\nconst x = 42;\n```   ')).toBe(
      '```\nconst x = 42;\n```'
    );
  });
});

test.each(['  ', '> ', '  > '])(
  'keeps mention offsets after a %j prefix',
  (prefix) => {
    const text = prefix + '@Ada please';
    const result = textAndMentionsToContent(text, [
      {
        start: prefix.length,
        end: prefix.length + 4,
        display: '@Ada',
        id: '~zod',
      },
    ]);
    const restored = contentToTextAndMentions(result);
    expect(restored.text).toBe(
      (prefix.includes('>') ? '> ' : '') + '~zod please '
    );
    const [mention] = restored.mentions;
    expect(mention.id).toBe('~zod');
    expect(restored.text.slice(mention.start, mention.end)).toBe('~zod');
  }
);

test('editing the caption around a labeled link retains its destination', () => {
  const link = {
    type: 'text',
    text: 'meeting [notes]',
    marks: [
      { type: 'link', attrs: { href: 'https://example.com/agenda_(today)' } },
    ],
  };
  const { text } = contentToTextAndMentions({
    type: 'doc',
    content: [{ type: 'paragraph', content: [link] }],
  });
  expect(
    textAndMentionsToContent(text + ' here', []).content?.[0].content
  ).toContainEqual(link);
});

test.each([
  ['bold', '**'],
  ['italics', '*'],
])('editing around a %s labeled link keeps its formatting', (mark) => {
  const href = 'https://example.com';
  const { text } = contentToTextAndMentions({
    type: 'doc',
    content: [
      {
        type: 'paragraph',
        content: [
          {
            type: 'text',
            text: 'notes',
            marks: [{ type: mark }, { type: 'link', attrs: { href } }],
          },
          { type: 'text', text: ' after' },
        ],
      },
    ],
  });
  const content = textAndMentionsToContent(text, []).content?.[0].content;
  expect(content?.find((node) => node.text === 'notes')?.marks).toEqual(
    expect.arrayContaining([{ type: mark }, { type: 'link', attrs: { href } }])
  );
  expect(content?.find((node) => node.text?.includes('after'))?.marks).toBe(
    undefined
  );
});

test('a labeled link inside a longer bold run stays bold', () => {
  const content = textAndMentionsToContent(
    '**see [notes](https://example.com) now** later',
    []
  ).content?.[0].content;
  expect(content?.find((node) => node.text === 'notes')?.marks).toEqual([
    { type: 'bold' },
    { type: 'link', attrs: { href: 'https://example.com' } },
  ]);
  expect(content?.find((node) => node.text?.includes('later'))?.marks).toBe(
    undefined
  );
});
