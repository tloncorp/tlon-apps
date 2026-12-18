import { describe, expect, it } from 'vitest';
import {
  summarizeWrites,
  type WriteSample,
} from '../dev/writeConfirmationEval';

describe('write confirmation evaluation', () => {
  it('distinguishes a missing fact from a missing stored write', () => {
    const sample: WriteSample = {
      sentAt: 1,
      startedAt: 1000,
      ackAt: 1100,
      facts: [],
      storedCopies: 1,
    };
    expect(summarizeWrites([sample], 20999, 20000)).toMatchObject({
      awaitingConfirmationDeadline: 1,
      ackedWithoutTimelyFact: 0,
    });
    expect(summarizeWrites([sample], 21000, 20000)).toMatchObject({
      ackedWithoutTimelyFact: 1,
      ackedButNotStored: 0,
    });
    sample.facts.push(22000);
    expect(summarizeWrites([sample], 23000, 20000).ackedWithoutTimelyFact).toBe(
      1
    );
  });
  it('separates replayed facts, duplicate stored writes, and an ambiguous failed poke', () => {
    const samples: WriteSample[] = [
      {
        sentAt: 1,
        startedAt: 1000,
        facts: [1500, 1800],
        ackAt: 1200,
        storedCopies: 1,
      },
      {
        sentAt: 2,
        startedAt: 1000,
        facts: [],
        error: 'ack timeout',
        storedCopies: 2,
      },
      { sentAt: 3, startedAt: 1000, facts: [], ackAt: 1200 },
    ];
    expect(summarizeWrites(samples, 25000, 20000)).toMatchObject({
      storedDespitePokeError: 1,
      duplicateFacts: 1,
      duplicateStoredPosts: 1,
      ackedButNotStored: 0,
      reconciled: false,
    });
  });
});
