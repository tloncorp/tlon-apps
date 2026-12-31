import { describe, expect, test } from 'vitest';

import {
  BOT_INFO_CONTACT_KEY,
  BOT_INFO_MAX_FIELD_CHARS,
  BOT_INFO_MAX_RAW_BYTES,
  RUNTIME_COMMANDS,
  STATIC_MANIFESTS,
  buildPublishedHarnessManifest,
  getStaticSlashCommandManifest,
  isBotAgentType,
  parseBotInfo,
  utf8ByteLength,
} from './slashCommands';

const claim = (overrides: Record<string, unknown> = {}) =>
  JSON.stringify({
    v: 1,
    harness: 'openclaw',
    version: '0.19.0',
    ...overrides,
  });

describe('parseBotInfo', () => {
  test('contact key is the wire contract key', () => {
    expect(BOT_INFO_CONTACT_KEY).toBe('bot-info');
  });

  test('parses a full claim', () => {
    expect(
      parseBotInfo(
        JSON.stringify({
          v: 1,
          harness: 'openclaw',
          version: '0.19.0',
          harnessVersion: '2026.5.28',
        })
      )
    ).toEqual({
      harness: 'openclaw',
      version: '0.19.0',
      harnessVersion: '2026.5.28',
    });
  });

  test('harnessVersion is optional: a claim without it still stands', () => {
    expect(parseBotInfo(claim())).toEqual({
      harness: 'openclaw',
      version: '0.19.0',
    });
  });

  test('keeps an unknown harness verbatim (selection happens elsewhere)', () => {
    expect(parseBotInfo(claim({ harness: 'someone-elses-bot' }))?.harness).toBe(
      'someone-elses-bot'
    );
  });

  test('harness matching is case-sensitive', () => {
    // Parsed, but not a harness we know: the claim is what the bot said.
    const parsed = parseBotInfo(claim({ harness: 'OpenClaw' }));
    expect(parsed?.harness).toBe('OpenClaw');
    expect(isBotAgentType(parsed?.harness)).toBe(false);
  });

  test('ignores unknown fields (forward compat)', () => {
    expect(
      parseBotInfo(claim({ capabilities: ['commands'], future: 42 }))
    ).toEqual({ harness: 'openclaw', version: '0.19.0' });
  });

  test('rejects non-string input', () => {
    expect(parseBotInfo(undefined)).toBeNull();
    expect(parseBotInfo(null)).toBeNull();
    expect(parseBotInfo(42)).toBeNull();
    expect(parseBotInfo({ v: 1, harness: 'openclaw' })).toBeNull();
  });

  test('rejects malformed JSON', () => {
    expect(parseBotInfo('{"v":1,"harness":')).toBeNull();
  });

  test('rejects JSON that is not an object', () => {
    expect(parseBotInfo('null')).toBeNull();
    expect(parseBotInfo('[1,2]')).toBeNull();
    expect(parseBotInfo('"openclaw"')).toBeNull();
    expect(parseBotInfo('1')).toBeNull();
  });

  test('rejects a wrong or missing v', () => {
    expect(parseBotInfo(claim({ v: 2 }))).toBeNull();
    expect(parseBotInfo(claim({ v: '1' }))).toBeNull();
    expect(
      parseBotInfo(JSON.stringify({ harness: 'openclaw', version: '1.0.0' }))
    ).toBeNull();
  });

  test.each(['harness', 'version'])('rejects a claim missing %s', (field) => {
    expect(parseBotInfo(claim({ [field]: undefined }))).toBeNull();
  });

  test.each(['harness', 'version', 'harnessVersion'])(
    'rejects an empty %s',
    (field) => {
      expect(parseBotInfo(claim({ [field]: '' }))).toBeNull();
    }
  );

  test.each(['harness', 'version', 'harnessVersion'])(
    'rejects a non-string %s',
    (field) => {
      expect(parseBotInfo(claim({ [field]: 42 }))).toBeNull();
      expect(parseBotInfo(claim({ [field]: ['openclaw'] }))).toBeNull();
      expect(parseBotInfo(claim({ [field]: { value: 'x' } }))).toBeNull();
      expect(parseBotInfo(claim({ [field]: true }))).toBeNull();
      expect(parseBotInfo(claim({ [field]: null }))).toBeNull();
    }
  );

  test.each(['harness', 'version', 'harnessVersion'])(
    'accepts %s at exactly the field cap and rejects one over',
    (field) => {
      expect(
        parseBotInfo(claim({ [field]: 'x'.repeat(BOT_INFO_MAX_FIELD_CHARS) }))
      ).not.toBeNull();
      expect(
        parseBotInfo(
          claim({ [field]: 'x'.repeat(BOT_INFO_MAX_FIELD_CHARS + 1) })
        )
      ).toBeNull();
    }
  );

  test('counts the field cap in code points, not UTF-16 units', () => {
    // An astral character is one character to a publisher but two `.length`
    // units, so a cap-length emoji string must still be accepted.
    expect(
      parseBotInfo(claim({ version: '🚀'.repeat(BOT_INFO_MAX_FIELD_CHARS) }))
    ).not.toBeNull();
    expect(
      parseBotInfo(
        claim({ version: '🚀'.repeat(BOT_INFO_MAX_FIELD_CHARS + 1) })
      )
    ).toBeNull();
  });

  test('rejects a raw claim over the UTF-8 byte cap', () => {
    // Non-ASCII: each é is two UTF-8 bytes, so this claim is under the cap in
    // characters and over it in bytes. Every declared field is individually
    // valid — only the total size fails, and the raw size is what the cap
    // guards (unknown fields are ignored but still cost bytes).
    const raw = claim({ note: 'é'.repeat(400) });
    expect(raw.length).toBeLessThan(BOT_INFO_MAX_RAW_BYTES);
    expect(utf8ByteLength(raw)).toBeGreaterThan(BOT_INFO_MAX_RAW_BYTES);
    expect(parseBotInfo(raw)).toBeNull();
  });

  test('accepts a raw claim under the byte cap with non-ASCII content', () => {
    const raw = claim({ version: 'é'.repeat(40) });
    expect(utf8ByteLength(raw)).toBeLessThan(BOT_INFO_MAX_RAW_BYTES);
    expect(parseBotInfo(raw)?.version).toBe('é'.repeat(40));
  });
});

describe('static command lists', () => {
  test('a known harness selects its own list', () => {
    expect(getStaticSlashCommandManifest('openclaw')).toBe(
      STATIC_MANIFESTS.openclaw
    );
    expect(getStaticSlashCommandManifest('hermes')).toBe(
      STATIC_MANIFESTS.hermes
    );
    expect(getStaticSlashCommandManifest('harness')).toBe(
      STATIC_MANIFESTS.harness
    );
  });

  test('an unknown, absent, or mis-cased harness falls back to openclaw', () => {
    expect(getStaticSlashCommandManifest('third-party')).toBe(
      STATIC_MANIFESTS.openclaw
    );
    expect(getStaticSlashCommandManifest('Hermes')).toBe(
      STATIC_MANIFESTS.openclaw
    );
    expect(getStaticSlashCommandManifest(null)).toBe(STATIC_MANIFESTS.openclaw);
    expect(getStaticSlashCommandManifest(undefined)).toBe(
      STATIC_MANIFESTS.openclaw
    );
  });

  test.each(['openclaw', 'hermes'] as const)(
    'the %s list is the runtime half plus a non-empty core half',
    (harness) => {
      const all = STATIC_MANIFESTS[harness].commands;
      const runtime = RUNTIME_COMMANDS[harness];
      expect(runtime.length).toBeGreaterThan(0);
      expect(all.length).toBeGreaterThan(runtime.length);
      // Every CI-bound runtime entry is actually in the rendered list.
      for (const option of runtime) {
        expect(all).toContain(option);
      }
    }
  );

  test("the harness list is exactly Harness's own commands", () => {
    const tokens = STATIC_MANIFESTS.harness.commands.map((c) => c.command);
    expect([...tokens].sort()).toEqual(
      [
        '/help',
        '/status',
        '/model',
        '/models',
        '/context',
        '/compact',
        '/new',
        '/memory',
        '/remember',
        '/forget',
        '/work',
        '/stop',
        '/pending',
        '/allow',
        '/reject',
        '/ban',
        '/banned',
        '/unban',
        '/revoke',
        '/owner-listen',
        '/zdr',
        '/proactive',
      ].sort()
    );
  });

  test.each(['openclaw', 'hermes', 'harness'] as const)(
    'the %s list has unique tokens and unique priorities',
    (harness) => {
      const commands = STATIC_MANIFESTS[harness].commands;
      expect(new Set(commands.map((c) => c.command)).size).toBe(
        commands.length
      );
      expect(new Set(commands.map((c) => c.priority)).size).toBe(
        commands.length
      );
    }
  );

  test.each(['openclaw', 'hermes', 'harness'] as const)(
    'every %s entry carries an icon and a popup-triggerable token',
    (harness) => {
      // A token that does not match this shape can never trigger the popup
      // (computeSlashCommandState in packages/app).
      for (const option of STATIC_MANIFESTS[harness].commands) {
        expect(option.icon, option.command).toBeTruthy();
        expect(option.command).toMatch(/^\/[a-zA-Z0-9-]+$/);
        expect(option.title, option.command).toBeTruthy();
      }
    }
  );
});

describe('buildPublishedHarnessManifest', () => {
  const staticEntry = (command: string) =>
    STATIC_MANIFESTS.harness.commands.find((c) => c.command === command)!;

  test('a command the static list knows keeps its title, icon and keywords', () => {
    const [stop] = buildPublishedHarnessManifest([
      { name: 'stop', description: 'Stop everything', ownerOnly: false },
    ]).commands;
    expect(stop).toMatchObject({
      command: '/stop',
      title: staticEntry('/stop').title,
      icon: staticEntry('/stop').icon,
      keywords: staticEntry('/stop').keywords,
      subtitle: 'Stop everything',
    });
  });

  test('an unseen command gets a title from its name and no icon', () => {
    const [option] = buildPublishedHarnessManifest([
      { name: 'owner-digest', description: 'Send a digest', ownerOnly: false },
    ]).commands;
    expect(option).toMatchObject({
      command: '/owner-digest',
      title: 'Owner digest',
      subtitle: 'Send a digest',
    });
    expect(option.icon).toBeUndefined();
    expect(option.keywords).toBeUndefined();
  });

  test('orders by weight, then by name, and keeps the flags', () => {
    const manifest = buildPublishedHarnessManifest([
      { name: 'stop', description: 'Stop', ownerOnly: false, weight: 0 },
      { name: 'forget', description: 'Forget', hint: 'name', ownerOnly: true },
      { name: 'status', description: 'Status', ownerOnly: false, weight: 1 },
      { name: 'help', description: 'Help', ownerOnly: false, weight: 2 },
      { name: 'ban', description: 'Ban', ownerOnly: true, weight: 0 },
    ]);
    expect(manifest.agent).toBe('harness');
    expect(
      manifest.commands.map(({ command, priority, ownerOnly, hint }) => ({
        command,
        priority,
        ownerOnly,
        hint,
      }))
    ).toEqual([
      { command: '/help', priority: 1, ownerOnly: false, hint: undefined },
      { command: '/status', priority: 2, ownerOnly: false, hint: undefined },
      { command: '/ban', priority: 3, ownerOnly: true, hint: undefined },
      { command: '/forget', priority: 4, ownerOnly: true, hint: 'name' },
      { command: '/stop', priority: 5, ownerOnly: false, hint: undefined },
    ]);
  });

  test('a list from a bot that sends no weights is alphabetical', () => {
    const manifest = buildPublishedHarnessManifest(
      ['stop', 'help', 'forget'].map((name) => ({
        name,
        description: name,
        ownerOnly: false,
      }))
    );
    expect(manifest.commands.map(({ command }) => command)).toEqual([
      '/forget',
      '/help',
      '/stop',
    ]);
  });

  test('carries the declared arguments, and none from an older bot', () => {
    const args = [{ type: 'word' as const, help: 'name', optional: false }];
    const [forget, stop] = buildPublishedHarnessManifest([
      { name: 'forget', description: 'Forget', ownerOnly: true, args },
      { name: 'stop', description: 'Stop', ownerOnly: false },
    ]).commands;
    expect(forget.args).toEqual(args);
    expect(stop.args).toBeUndefined();
  });

  test('an empty list gives no commands', () => {
    expect(buildPublishedHarnessManifest([])).toEqual({
      agent: 'harness',
      commands: [],
    });
  });
});
