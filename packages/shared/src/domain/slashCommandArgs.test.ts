import type { StewardCommandArgType } from '@tloncorp/api';
import { describe, expect, test } from 'vitest';

import { harnessCommands, workCommands } from '../test/harnessCommandsFixture';
import {
  applySlashCommandArgument,
  completeSlashCommandArgument,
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
        { value: 'on', more: false },
        { value: 'off', more: false },
      ],
      total: 2,
    });
  });

  test('the typed part of a word filters, a free line beside it offers nothing', () => {
    expect(complete('/memory o')).toMatchObject({
      help: 'switch or query',
      query: 'o',
      start: 8,
      end: 9,
      candidates: [{ value: 'on' }, { value: 'off' }],
      total: 2,
    });
    expect(values('/memory of')).toEqual(['off']);
  });

  test('a fork offers its fixed words and subcommands in order', () => {
    expect(complete('/model ')).toMatchObject({
      help: 'model or provider/model',
      candidates: [
        { value: 'list', more: false },
        {
          value: 'default',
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
        description: sub.description,
        more: true,
      }))
    );
    expect(values('/work ta')).toEqual([
      'tasks',
      'task',
      'task-new',
      'task-send',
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
      { value: 'dm', more: false },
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
      candidates: [{ value: 'default' }],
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

  test('offers nothing for a word that is typed out in full', () => {
    expect(completeSlashCommandArgument('/zdr on', 7, commands)).toBeNull();
    expect(completeSlashCommandArgument('/zdr o', 6, commands)).not.toBeNull();
    expect(
      completeSlashCommandArgument('/model default', 14, commands)
    ).toBeNull();
  });
});
