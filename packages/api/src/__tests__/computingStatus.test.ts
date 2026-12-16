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
  test('round trips a replaceable plain text prefix without changing the fallback', () => {
    const replyPreview = { id: 'turn', request: '42', text: 'The sun 🌞 ' };
    const encoded = serializeComputingStatus({ thinking: true, replyPreview });
    const status = parseComputingStatus(encoded)!;
    expect(status.replyPreview).toEqual(replyPreview);
    expect(getComputingStatusText(status)).toBe('Thinking...');
  });

  test('ignores invalid, idle or oversized previews without dropping the status', () => {
    const status = createComputingStatus({ thinking: true });
    for (const replyPreview of [
      { id: 'i', request: 1, text: 'ok' },
      { id: 'i', request: ' '.repeat(129), text: 'ok' },
      null,
      1,
      'reply',
      { id: null, text: 'ok' },
      { id: 'i', text: ' ' },
      { id: ' ', text: 'ok' },
      { id: 'i', text: 42 },
      { id: 'i', text: 'a'.repeat(4097) },
      { id: 'a'.repeat(129), text: 'ok' },
    ]) {
      expect(
        parseComputingStatus(JSON.stringify({ ...status, replyPreview }))
      ).toStrictEqual(status);
    }
    expect(
      parseComputingStatus(
        JSON.stringify({
          ...status,
          thinking: false,
          replyPreview: { id: 'i', text: 'ok' },
        })
      )
    ).toStrictEqual({ ...status, thinking: false });
  });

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
