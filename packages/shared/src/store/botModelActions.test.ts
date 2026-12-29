import { beforeEach, describe, expect, it, vi } from 'vitest';

import { setBotConversationModel } from './botModelActions';

const mocks = vi.hoisted(() => {
  class StewardModelEditError extends Error {
    constructor(
      readonly reason: string,
      readonly reported: boolean
    ) {
      super(`Model change ${reason}`);
    }
  }
  return {
    editStewardModel: vi.fn(),
    trackEvent: vi.fn(),
    trackError: vi.fn(),
    StewardModelEditError,
  };
});

vi.mock('@tloncorp/api', () => ({
  editStewardModel: mocks.editStewardModel,
  StewardModelEditError: mocks.StewardModelEditError,
}));
vi.mock('../analytics', () => ({ trackEvent: mocks.trackEvent }));
vi.mock('../debug', () => ({
  createDevLogger: () => ({ trackError: mocks.trackError }),
}));

const A = { provider: 'openrouter', model: 'a/one' };
const B = { provider: 'anthropic', model: 'b-two' };

function change(choice: typeof A | null, previousPin: typeof A | null = null) {
  return setBotConversationModel({
    bot: '~bus',
    address: 'dm/~zod',
    choice,
    previousPin,
  });
}

const events = () =>
  mocks.trackEvent.mock.calls.map(([event, properties]) => [event, properties]);

beforeEach(() => {
  mocks.editStewardModel.mockReset();
  mocks.trackEvent.mockReset();
  mocks.trackError.mockReset();
});

describe('setBotConversationModel', () => {
  it('sends a pin and records its success', async () => {
    mocks.editStewardModel.mockResolvedValue({ type: 'ok', message: '' });
    await expect(change(A)).resolves.toEqual({ type: 'ok', message: '' });
    expect(mocks.editStewardModel).toHaveBeenCalledWith({
      bot: '~bus',
      address: 'dm/~zod',
      choice: A,
    });
    expect(events()).toEqual([
      [
        'Tlonbot Chat Model Change Requested',
        { action: 'set', provider: 'openrouter' },
      ],
      [
        'Tlonbot Chat Model Change Succeeded',
        {
          action: 'set',
          provider: 'openrouter',
          durationMs: expect.any(Number),
        },
      ],
    ]);
    expect(mocks.trackError).not.toHaveBeenCalled();
  });

  it.each(['invalid', 'refused', 'harness-offline', 'unsupported', 'expired'])(
    'records the bot’s %s answer without reporting an error',
    async (errorType) => {
      const answer = { type: 'error', errorType, message: 'no' };
      mocks.editStewardModel.mockResolvedValue(answer);
      await expect(change(null, A)).resolves.toEqual(answer);
      expect(events()).toEqual([
        ['Tlonbot Chat Model Change Requested', { action: 'clear' }],
        [
          'Tlonbot Chat Model Change Failed',
          { action: 'clear', durationMs: expect.any(Number), errorType },
        ],
      ]);
      expect(mocks.trackError).not.toHaveBeenCalled();
    }
  );

  it.each([
    ['nack', true],
    ['timeout', true],
    ['timeout', false],
    ['lost', true],
    ['lost', false],
  ])(
    'records a thrown %s and reports it once (client reported: %s)',
    async (reason, reported) => {
      const error = new mocks.StewardModelEditError(reason, reported);
      mocks.editStewardModel.mockRejectedValue(error);
      await expect(change(B as typeof A)).rejects.toBe(error);
      expect(events()[1]).toEqual([
        'Tlonbot Chat Model Change Failed',
        {
          action: 'set',
          provider: 'anthropic',
          durationMs: expect.any(Number),
          errorType: reason,
        },
      ]);
      // Together with the client's own report, one per failure.
      expect(mocks.trackError.mock.calls.length + (reported ? 1 : 0)).toBe(1);
    }
  );

  it('neither records nor reports an abort', async () => {
    const error = new mocks.StewardModelEditError('aborted', false);
    mocks.editStewardModel.mockRejectedValue(error);
    await expect(change(A)).rejects.toBe(error);
    expect(events()).toHaveLength(1);
    expect(mocks.trackError).not.toHaveBeenCalled();
  });

  it('skips a change that changes nothing', async () => {
    await expect(change(null, null)).resolves.toBeNull();
    await expect(change(A, { ...A })).resolves.toBeNull();
    expect(mocks.editStewardModel).not.toHaveBeenCalled();
    expect(mocks.trackEvent).not.toHaveBeenCalled();
  });

  it('pins the default’s own model, and replaces one pin with another', async () => {
    mocks.editStewardModel.mockResolvedValue({ type: 'ok', message: '' });
    await change(A, null);
    await change(A, B as typeof A);
    expect(mocks.editStewardModel).toHaveBeenCalledTimes(2);
  });
});
