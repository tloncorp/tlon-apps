import type { StewardCommandArgType } from '@tloncorp/api';
import { describe, expect, test } from 'vitest';

import { harnessCommands, workCommands } from '../test/harnessCommandsFixture';
import {
  applySlashCommandArgument,
  completeSlashCommandArgument,
  slashCommandArgumentHint,
} from './slashCommandArgs';
import { buildPublishedHarnessManifest } from './slashCommands';

const commands = buildPublishedHarnessManifest(harnessCommands).commands;

// The completion with the cursor at the end of the text.
const complete = (text: string) =>
  completeSlashCommandArgument(text, text.length, commands);

const values = (text: string) => complete(text)?.candidates.map((c) => c.value);

describe('completeSlashCommandArgument', () => {
  test('a switch offers on and off', () => {
    expect(complete('/zdr ')).toEqual({
      command: '/zdr',
      help: 'switch',
      query: '',
      start: 5,
      end: 5,
      candidates: [
        { value: 'on', kind: 'tell', more: false },
        { value: 'off', kind: 'tell', more: false },
      ],
      total: 2,
      freeKind: null,
      live: null,
      loading: false,
      whole: true,
    });
  });

  test('a command is whole while nothing is typed and what is left may be left out', () => {
    expect(complete('/zdr ')?.whole).toBe(true);
    expect(complete('/models openai ')?.whole).toBe(true);
    expect(complete('/zdr o')?.whole).toBe(false);
    expect(complete('/remember ')?.whole).toBe(false);
    expect(completeSlashCommandArgument('/zdr  on', 5, commands)?.whole).toBe(
      false
    );
  });

  test('the typed part of a word filters, and the word itself may be sent as text', () => {
    expect(complete('/memory o')).toMatchObject({
      help: 'switch or query',
      query: 'o',
      start: 8,
      end: 9,
      candidates: [
        { value: 'on' },
        { value: 'off' },
        { value: 'o', kind: 'line', more: false, own: true },
      ],
      total: 2,
      freeKind: null,
    });
    expect(values('/memory of')).toEqual(['off', 'of']);
  });

  test('a fork offers its fixed words and subcommands in order', () => {
    expect(complete('/model ')).toMatchObject({
      help: 'model or provider/model',
      candidates: [
        { value: 'list', kind: 'tell', more: false },
        {
          value: 'default',
          kind: 'cmd',
          description: 'Follow the default model, including later changes',
          more: true,
        },
      ],
    });
  });

  test("a subcommand's own arguments follow it", () => {
    expect(complete('/model default ')).toMatchObject({
      help: 'every conversation',
      candidates: [{ value: 'all', more: true }],
    });
    expect(complete('/model default all ')).toMatchObject({
      help: 'apply it',
      candidates: [{ value: 'confirm', more: false }],
    });
    expect(complete('/model default all confirm ')).toBeNull();
  });

  test('/work lists its actions with their descriptions', () => {
    const result = complete('/work ');
    expect(result?.help).toBe('action');
    expect(result?.total).toBe(19);
    expect(result?.candidates).toEqual(
      workCommands.map((sub) => ({
        value: sub.name,
        kind: 'cmd',
        description: sub.description,
        more: true,
      }))
    );
    expect(values('/work ta')).toEqual([
      'tasks',
      'task',
      'task-new',
      'task-send',
      'ta',
    ]);
  });

  test("a subcommand's free text shows its help and nothing to pick", () => {
    expect(complete('/work tasks ')).toMatchObject({
      help: 'all, or a JSON filter',
      candidates: [],
      total: 0,
    });
    expect(complete('/work tasks al')?.help).toBe('all, or a JSON filter');
  });

  test('past the first word of free text there is nothing', () => {
    expect(complete('/work tasks all ')).toBeNull();
    expect(complete('/remember name some text')).toBeNull();
    expect(complete('/memory what was ')).toBeNull();
  });

  test('a word that a free word before it would read is not offered', () => {
    // `all` here would be read as the provider.
    expect(complete('/models ')).toMatchObject({
      help: 'provider',
      candidates: [],
    });
    expect(complete('/models openai ')).toMatchObject({
      help: 'page',
      candidates: [{ value: 'all', more: false }],
    });
  });

  test('a ship, then a place', () => {
    expect(complete('/revoke ')).toMatchObject({
      help: 'ship',
      candidates: [],
    });
    expect(complete('/revoke ~nec ')).toMatchObject({
      help: 'dm or channel nest',
      candidates: [{ value: 'dm', more: false }],
    });
    expect(complete('/revoke SAMPEL-palnet ')?.candidates).toEqual([
      { value: 'dm', kind: 'tell', more: false },
    ]);
    // Not a ship, so the message cannot read.
    expect(complete('/revoke 123 ')).toBeNull();
  });

  test('a required fork, then an optional switch', () => {
    expect(complete('/owner-listen ')).toMatchObject({
      help: 'channel nest',
      candidates: [{ value: 'all', more: true }],
    });
    expect(values('/owner-listen all ')).toEqual(['on', 'off']);
    expect(values('/owner-listen chat/~zod/general ')).toEqual(['on', 'off']);
  });

  test('a free word shows only its help', () => {
    expect(complete('/remember ')).toMatchObject({
      help: 'name',
      candidates: [],
    });
    expect(complete('/remember name ')).toMatchObject({
      help: 'text',
      candidates: [],
    });
  });

  test('no completion without arguments, past them, or outside a command', () => {
    expect(complete('/help ')).toBeNull();
    expect(complete('/zdr on ')).toBeNull();
    expect(complete('/zdr maybe ')).toBeNull();
    expect(complete('/unknown ')).toBeNull();
    expect(complete('hello /zdr ')).toBeNull();
    expect(complete('/zdr')).toBeNull();
  });

  test('a word that fits nothing keeps the help and the total', () => {
    expect(complete('/zdr x')).toMatchObject({
      help: 'switch',
      candidates: [],
      total: 2,
    });
  });

  test('a command an older bot published has no arguments to complete', () => {
    const old = buildPublishedHarnessManifest([
      { name: 'zdr', description: 'Zero data retention', ownerOnly: false },
    ]).commands;
    expect(completeSlashCommandArgument('/zdr ', 5, old)).toBeNull();
  });

  test('the cursor decides the word, and the whole word is replaced', () => {
    const text = '/model defa all';
    expect(completeSlashCommandArgument(text, 9, commands)).toMatchObject({
      query: 'de',
      start: 7,
      end: 11,
      candidates: [{ value: 'default' }, { value: 'de', own: true }],
    });
    expect(completeSlashCommandArgument(text, 3, commands)).toBeNull();
  });

  test('typed case is ignored when filtering', () => {
    expect(values('/zdr O')).toEqual(['on', 'off']);
  });

  test('a type this client does not know is skipped', () => {
    const future = [
      {
        command: '/future' as const,
        args: [
          {
            type: {
              fork: [
                { someday: 'x' } as unknown as StewardCommandArgType,
                { tell: 'now' },
              ],
            },
            help: 'when',
            optional: true,
          },
          {
            type: 'date' as unknown as StewardCommandArgType,
            help: 'date',
            optional: true,
          },
        ],
      },
    ];
    expect(completeSlashCommandArgument('/future ', 8, future)).toMatchObject({
      help: 'when',
      candidates: [{ value: 'now', more: true }],
    });
    expect(completeSlashCommandArgument('/future now ', 12, future)).toBeNull();
  });
});

describe("a word of the user's own beside fixed choices", () => {
  const own = (text: string) =>
    complete(text)?.candidates.find((candidate) => candidate.own);

  test('with nothing typed, the free kind is named', () => {
    expect(complete('/memory ')?.freeKind).toBe('line');
    expect(complete('/model ')?.freeKind).toBe('word');
    expect(complete('/revoke ~nec ')?.freeKind).toBe('word');
    expect(complete('/owner-listen ')?.freeKind).toBe('word');
    expect(complete('/models openai ')?.freeKind).toBe('numb');
    expect(complete('/work ')?.freeKind).toBe('word');
  });

  test('a typed word that reads as the free kind is offered last, as typed', () => {
    expect(complete('/memory what')).toMatchObject({
      candidates: [{ value: 'what', kind: 'line', more: false, own: true }],
      total: 2,
      freeKind: null,
    });
    expect(own('/model gpt-5')).toMatchObject({ value: 'gpt-5', kind: 'word' });
    expect(own('/revoke ~nec d')).toMatchObject({ value: 'd', kind: 'word' });
    expect(values('/owner-listen a')).toEqual(['all', 'a']);
    expect(own('/models openai 3')).toMatchObject({ value: '3', kind: 'numb' });
    expect(own('/work raw')).toMatchObject({ value: 'raw', kind: 'word' });
  });

  test('a word that fits no free kind names the kind instead', () => {
    expect(complete('/models openai x')).toMatchObject({
      candidates: [],
      total: 1,
      freeKind: 'numb',
    });
  });

  test("a fixed word typed in full is not offered again as the user's own", () => {
    expect(complete('/work task')).toMatchObject({
      candidates: [
        { value: 'task' },
        { value: 'tasks' },
        { value: 'task-new' },
        { value: 'task-send' },
      ],
      freeKind: null,
    });
  });

  test('applying it leaves the text as it is', () => {
    const text = '/memory what';
    const completion = complete(text)!;
    expect(
      applySlashCommandArgument(text, completion, completion.candidates[0])
    ).toEqual({ text, delta: 0, cursorPosition: text.length });
  });

  test('arguments with no fixed choices show only their help', () => {
    expect(complete('/remember ')).toMatchObject({
      candidates: [],
      freeKind: null,
    });
    expect(complete('/forget na')).toMatchObject({
      candidates: [],
      freeKind: null,
    });
  });
});

describe('live values', () => {
  const live = (
    text: string,
    values?: Parameters<typeof completeSlashCommandArgument>[3]
  ) => completeSlashCommandArgument(text, text.length, commands, values);

  const models = [
    { type: 'word', value: 'claude-fable-5-2', help: 'Claude Fable 5.2' },
    { type: 'word', value: 'list' },
    { type: 'word', value: 'gpt-6' },
  ] as const;

  test('a live argument gives its address: the names and its place', () => {
    expect(live('/forget ')?.live).toEqual({ names: ['forget'], index: 1 });
    expect(live('/allow ')?.live).toEqual({ names: ['allow'], index: 1 });
    expect(live('/model ')?.live).toEqual({ names: ['model'], index: 1 });
    expect(live('/zdr ')?.live).toBeNull();
    // The second argument of /models is not live.
    expect(live('/models openai ')?.live).toBeNull();
  });

  test('the address follows subcommands down to the innermost list', () => {
    const nested = [
      {
        command: '/top' as const,
        args: [
          {
            type: {
              cmd: [
                {
                  name: 'sub',
                  description: '',
                  args: [
                    { type: 'word' as const, help: 'first', optional: false },
                    {
                      type: 'word' as const,
                      help: 'second',
                      optional: false,
                      live: true,
                    },
                  ],
                },
              ],
            },
            help: 'action',
            optional: false,
          },
        ],
      },
    ];
    const at = (text: string) =>
      completeSlashCommandArgument(text, text.length, nested);
    expect(at('/top sub ')?.live).toBeNull();
    expect(at('/top sub one ')?.live).toEqual({
      names: ['top', 'sub'],
      index: 2,
    });
  });

  test('live values follow the declared candidates, less any declared', () => {
    expect(live('/model ', models)).toMatchObject({
      candidates: [
        { value: 'list', kind: 'tell' },
        { value: 'default', kind: 'cmd' },
        {
          value: 'claude-fable-5-2',
          kind: 'word',
          description: 'Claude Fable 5.2',
          more: false,
          live: true,
        },
        { value: 'gpt-6', kind: 'word', live: true },
      ],
      total: 4,
      loading: false,
    });
  });

  test('what is typed filters them as it filters declared ones', () => {
    expect(values('/model g')).toEqual(['g']);
    expect(live('/model g', models)?.candidates.map((c) => c.value)).toEqual([
      'g',
      'gpt-6',
    ]);
    expect(
      live('/model gpt-6', models)?.candidates.map((c) => [c.value, c.own])
    ).toEqual([['gpt-6', undefined]]);
  });

  test('each value has the kind its type gives', () => {
    const ships = [
      { type: 'ship', value: '~sampel' },
      { type: 'numb', value: 7 },
    ] as const;
    expect(live('/unban ', ships)?.candidates).toEqual([
      { value: '~sampel', kind: 'ship', more: false, live: true },
      { value: '7', kind: 'numb', more: false, live: true },
    ]);
  });

  test('a value with capitals is listed for its prefix in either case', () => {
    const ids = [{ type: 'word', value: 'ft:gpt-4o:AbC12' }] as const;
    const listed = (text: string) =>
      live(text, ids)
        ?.candidates.filter((c) => c.live)
        .map((c) => c.value);
    expect(listed('/model ft:gpt-4o:a')).toEqual(['ft:gpt-4o:AbC12']);
    expect(listed('/model FT:GPT-4O:A')).toEqual(['ft:gpt-4o:AbC12']);
    expect(
      live('/model ft:gpt-4o:AbC12', ids)?.candidates.map((c) => [
        c.value,
        c.own,
      ])
    ).toEqual([['ft:gpt-4o:AbC12', undefined]]);
  });

  test('a ship value matches what is typed with or without its sig', () => {
    const ships = [{ type: 'ship', value: '~zod' }] as const;
    expect(live('/unban zo', ships)?.candidates).toEqual([
      { value: '~zod', kind: 'ship', more: false, live: true },
    ]);
    expect(live('/unban ~zo', ships)?.candidates).toEqual([
      { value: '~zod', kind: 'ship', more: false, live: true },
    ]);
    // The same ship typed in full is not offered again as the user's own.
    expect(live('/unban zod', ships)).toMatchObject({
      candidates: [{ value: '~zod', live: true }],
      freeKind: null,
    });
    expect(live('/unban zod', ships)?.candidates).toHaveLength(1);
  });

  test("values only suggest: a word not among them is offered as the user's own", () => {
    const names = [{ type: 'word', value: 'launch-day' }] as const;
    expect(live('/forget ', names)).toMatchObject({
      candidates: [{ value: 'launch-day', live: true }],
      freeKind: 'word',
    });
    expect(live('/forget other', names)).toMatchObject({
      candidates: [{ value: 'other', own: true }],
      freeKind: null,
    });
  });

  test("the user's own word sits before the live values", () => {
    expect(
      live('/model g', [{ type: 'word', value: 'gpt-6' }])?.candidates.map(
        (c) => c.value
      )
    ).toEqual(['g', 'gpt-6']);
  });

  test('loading is said only for a live argument', () => {
    expect(live('/forget ', 'loading')?.loading).toBe(true);
    expect(live('/model ', 'loading')).toMatchObject({
      loading: true,
      candidates: [{ value: 'list' }, { value: 'default' }],
    });
    expect(live('/zdr ', 'loading')?.loading).toBe(false);
    expect(live('/zdr ', models)?.candidates.map((c) => c.value)).toEqual([
      'on',
      'off',
    ]);
  });
});

describe('slashCommandArgumentHint', () => {
  const hint = (text: string) =>
    slashCommandArgumentHint(text, text.length, commands);

  test('the arguments still to come, needed and optional', () => {
    expect(hint('/zdr ')).toBe('[switch]');
    expect(hint('/remember ')).toBe('<name> <text>');
    expect(hint('/remember launch-day ')).toBe('<text>');
    expect(hint('/work ')).toBe('[action] [JSON for a Workspace action]');
    expect(hint('/model default all ')).toBe('[apply it]');
    expect(hint('/revoke ')).toBe('<ship> [dm or channel nest]');
  });

  test('nothing inside a word, past the arguments, in free text, or off the end', () => {
    expect(hint('/stop ')).toBeNull();
    expect(hint('/zdr on ')).toBeNull();
    expect(hint('/zdr o')).toBeNull();
    expect(hint('/zdr maybe ')).toBeNull();
    expect(hint('/memory what ')).toBeNull();
    expect(hint('/unknown ')).toBeNull();
    expect(slashCommandArgumentHint('/zdr  ', 5, commands)).toBeNull();
  });
});

describe('applySlashCommandArgument', () => {
  test('replaces the typed word and adds a space when more may follow', () => {
    const text = '/model de';
    const completion = complete(text)!;
    expect(
      applySlashCommandArgument(text, completion, completion.candidates[0])
    ).toEqual({
      text: '/model default ',
      delta: 6,
      cursorPosition: 15,
    });
  });

  test('adds no space after the last argument', () => {
    const text = '/zdr o';
    const completion = complete(text)!;
    expect(
      applySlashCommandArgument(text, completion, completion.candidates[1])
    ).toEqual({ text: '/zdr off', delta: 2, cursorPosition: 8 });
  });

  test('keeps the text after the word without doubling its space', () => {
    const text = '/model d all';
    const completion = completeSlashCommandArgument(text, 8, commands)!;
    expect(
      applySlashCommandArgument(text, completion, completion.candidates[0])
    ).toEqual({
      text: '/model default all',
      delta: 6,
      cursorPosition: 15,
    });
  });

  test('a word typed out in full stays listed, ahead of longer words it begins', () => {
    expect(completeSlashCommandArgument('/zdr on', 7, commands)).toMatchObject({
      query: 'on',
      candidates: [{ value: 'on' }],
    });
    expect(
      completeSlashCommandArgument('/work task', 10, commands)?.candidates[0]
    ).toMatchObject({ value: 'task' });
  });
});
