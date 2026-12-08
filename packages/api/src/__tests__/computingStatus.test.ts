import { describe, expect, test } from 'vitest';

import {
  COMPUTING_STATUS_PROTOCOL,
  createComputingStatus,
  formatComputingToolCallLabel,
  getComputingStatusText,
  parseComputingStatus,
  serializeComputingStatus,
} from '../client/computingStatus';

describe('computingStatus', () => {
  test('formats known and unknown tool labels', () => {
    expect(formatComputingToolCallLabel('web_fetch')).toBe('Checking the web');
    expect(formatComputingToolCallLabel('custom_tool')).toBe(
      'Using custom tool'
    );
    expect(formatComputingToolCallLabel()).toBe('Using a tool');
  });

  test('creates a normalized computing status payload', () => {
    expect(
      createComputingStatus({
        thinking: true,
        toolCalls: [
          { toolName: 'web_fetch' },
          { toolName: 'exec', label: 'Shelling out' },
          { toolName: 'web_fetch', label: 'ignored duplicate' },
          { toolName: '' },
        ],
      })
    ).toStrictEqual({
      protocol: COMPUTING_STATUS_PROTOCOL,
      thinking: true,
      toolCalls: [
        { toolName: 'web_fetch', label: 'Checking the web' },
        { toolName: 'exec', label: 'Shelling out' },
      ],
    });
  });

  test('serializes and parses the payload round-trip', () => {
    const blob = serializeComputingStatus({
      thinking: true,
      toolCalls: [{ toolName: 'read' }],
    });

    expect(parseComputingStatus(blob)).toStrictEqual({
      protocol: COMPUTING_STATUS_PROTOCOL,
      thinking: true,
      toolCalls: [{ toolName: 'read', label: 'Reading files' }],
    });
  });

  test('rejects malformed or unrelated blobs', () => {
    expect(parseComputingStatus(null)).toBeNull();
    expect(parseComputingStatus('not json')).toBeNull();
    expect(
      parseComputingStatus(
        JSON.stringify({
          protocol: 'something-else',
          thinking: true,
          toolCalls: [],
        })
      )
    ).toBeNull();
  });

  test('derives indicator text from the current tool state', () => {
    expect(
      getComputingStatusText(
        createComputingStatus({
          thinking: true,
          toolCalls: [],
        })
      )
    ).toBe('Thinking...');

    expect(
      getComputingStatusText(
        createComputingStatus({
          thinking: true,
          toolCalls: [{ toolName: 'web_fetch' }],
        })
      )
    ).toBe('Checking the web');

    expect(
      getComputingStatusText(
        createComputingStatus({
          thinking: true,
          toolCalls: [{ toolName: 'web_fetch' }, { toolName: 'read' }],
        })
      )
    ).toBe('Using tools...');
  });
});

test('accepts a native episode only with a complete, bounded wire identity', () => {
  const blob = {
    protocol: 'tlon.computing-status.v1',
    thinking: true,
    toolCalls: [],
  };
  const parse = (fields: object) =>
    parseComputingStatus(JSON.stringify({ ...blob, ...fields }));
  expect(parse({ episodeId: '0v1.abcde', sequence: 7 })).toMatchObject({
    episodeId: '0v1.abcde',
    sequence: 7,
  });
  const publication = { episodeId: '0v1.abcde', sequence: 7 };
  expect(
    parse({ ...publication, membershipSequence: 4 })?.membershipSequence
  ).toBe(4);
  for (const invalid of [0, -1, 8, 1.5, '4']) {
    expect(parse({ ...publication, membershipSequence: invalid })).toEqual(
      parse(publication)
    );
  }
  for (const fields of [
    { episodeId: 'not an episode', sequence: 2 },
    { episodeId: '0v1.a', sequence: 0 },
    { episodeId: '0v1.a', sequence: 1.5 },
    { episodeId: '0v1.a' },
  ]) {
    expect(parse(fields)).toEqual(blob);
  }
});
