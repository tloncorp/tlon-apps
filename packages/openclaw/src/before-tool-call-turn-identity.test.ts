import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import entry from '../index.js';
import { setHeartbeatSetupReader } from './heartbeat-evidence.js';
import { HEARTBEAT_LEDGER_TOOL } from './heartbeat-ledger.js';
import {
  getHeartbeatLastRun,
  HEARTBEAT_SKIP_MAX_MS,
  setHeartbeatOwnerMessageReader,
  _testing as skipTesting,
} from './heartbeat-skip.js';
import {
  setErrorTelemetryReporter,
  setHeartbeatMessageSentReporter,
  setHeartbeatRunReporter,
  setHeartbeatRunEndedReporter,
  setHeartbeatRunSkippedReporter,
} from './telemetry.js';
import {
  _testing as boundaryTesting,
  claimTlonChoiceCall,
  claimTlonTaskPlanCall,
  getTlonSessionRunSurface,
  rememberTlonSessionRunSurface,
  setTlonSessionSurface,
} from './onboarding-tool-boundary.js';
import {
  SEALED_HEARTBEAT_BLOCK_REASON,
  SEALED_HEARTBEAT_RESPOND_BLOCK_REASON,
  formatOwnerOnlyDelegationBlockReason,
  formatOwnerOnlyToolBlockReason,
} from './owner-only-tools.js';
import { _testing as rolesTesting, setSessionRole } from './session-roles.js';
import { _testing as approvalsTesting } from './tlon-call-approvals.js';
import { _testing as sentAtTesting } from './tlon-tool-command.js';
import { runTlonCommand } from './tlon-command-runner.js';
import {
  RUN_ACTIVE_TTL_MS,
  _testing as identityTesting,
  getHeartbeatLedgerRun,
  isHeartbeatOwnerReadRun,
  isSealedHeartbeatRun,
  noteCrossSessionSend,
  noteInboundDispatching,
} from './turn-identity.js';

// The bot's CLI never runs here; a call that reaches it records its argv.
vi.mock('./tlon-command-runner.js', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('./tlon-command-runner.js')>();
  return { ...actual, runTlonCommand: vi.fn(async () => 'ran') };
});

vi.mock('./monitor/agent-onboarding.js', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('./monitor/agent-onboarding.js')>();
  return { ...actual, isAgentOnboardingCronJob: vi.fn(async () => false) };
});

type Ctx = { sessionKey?: string; runId?: string };
type BeforeToolCallHandler = (
  event: {
    toolName: string;
    params: Record<string, unknown>;
    toolCallId?: string;
  },
  ctx: Ctx
) => Promise<unknown>;
type AgentHook = (
  event: Record<string, unknown>,
  ctx: Ctx & {
    trigger?: string;
    messageProvider?: string;
    jobId?: string;
    workspaceDir?: string;
    inputProvenance?: { kind: string; sourceTool?: string };
  }
) => unknown;

type HeartbeatContribution = {
  prependContext?: string;
  appendContext?: string;
};
type HeartbeatHook = (
  ...args: Parameters<AgentHook>
) => HeartbeatContribution | void | Promise<HeartbeatContribution | void>;

type TlonTool = {
  name: string;
  description: string;
  execute: (
    id: string,
    params: { command: string }
  ) => Promise<{ content: Array<{ text: string }> }>;
};
type ToolFactory = (ctx: {
  workspaceDir: string;
  sessionKey?: string;
}) => TlonTool | null;
type LedgerTool = {
  execute(
    id: string,
    params: Record<string, unknown>
  ): Promise<{ details: unknown }>;
};

/** Recording stand-in for the plugin api (see before-tool-call-cron.test.ts). */
function registerEntry(
  config: Record<string, unknown> = {
    channels: { tlon: { ownerDefault: true, ownerShip: '~zod' } },
  },
  warn?: (message: string) => void
) {
  const hooks = new Map<string, unknown>();
  const gatewayStarts: AgentHook[] = [];
  const heartbeatHooks: HeartbeatHook[] = [];
  const tools: ToolFactory[] = [];
  // The registration snapshot is `api.config`; a reload changes only what
  // `api.runtime.config.current()` returns.
  let liveConfig = config;
  type AgentEvent = {
    runId: string;
    ts: number;
    stream: string;
    data: Record<string, unknown>;
  };
  let agentEventListener: ((event: AgentEvent) => void) | undefined;
  const runtime: unknown = new Proxy(
    {},
    {
      get(_target, prop) {
        if (prop === 'config') return { current: () => liveConfig };
        if (prop === 'events')
          return {
            onAgentEvent(listener: (event: AgentEvent) => void) {
              agentEventListener = listener;
              return () => {
                agentEventListener = undefined;
              };
            },
          };
        if (prop === 'then' || typeof prop === 'symbol') return undefined;
        return proxy;
      },
    }
  );
  const proxy: unknown = new Proxy(() => undefined, {
    get(_target, prop) {
      if (prop === 'registrationMode') return 'full';
      if (prop === 'config') return config;
      if (prop === 'runtime') return runtime;
      if (prop === 'logger' && warn) {
        return new Proxy(
          {},
          { get: (_t, level) => (level === 'warn' ? warn : () => undefined) }
        );
      }
      if (prop === 'registerTool') {
        return (factory: unknown) => {
          if (typeof factory === 'function') tools.push(factory as ToolFactory);
        };
      }
      if (prop === 'on') {
        return (name: string, handler: unknown) => {
          if (name === 'gateway_start')
            gatewayStarts.push(handler as AgentHook);
          if (name === 'heartbeat_prompt_contribution')
            heartbeatHooks.push(handler as HeartbeatHook);
          hooks.set(name, handler);
        };
      }
      if (prop === 'toString' || prop === 'valueOf') return () => '[api]';
      if (prop === 'then' || typeof prop === 'symbol') return undefined;
      return proxy;
    },
    apply: () => proxy,
  });
  entry.register(proxy as never);
  return {
    reloadConfig: (next: Record<string, unknown>) => {
      liveConfig = next;
    },
    tlonTool: () =>
      tools
        .map((factory) => factory({ workspaceDir: '/tmp' }))
        .find((tool) => tool?.name === 'tlon'),
    ledgerTool: (workspaceDir: string, sessionKey?: string) =>
      tools
        .map((factory) => factory({ workspaceDir, sessionKey }))
        .find(
          (tool) => tool?.name === HEARTBEAT_LEDGER_TOOL
        ) as unknown as LedgerTool,
    beforeToolCall: hooks.get('before_tool_call') as BeforeToolCallHandler,
    prepare: hooks.get('agent_turn_prepare') as AgentHook,
    modelCallStarted: hooks.get('model_call_started') as AgentHook,
    agentEnd: hooks.get('agent_end') as AgentHook,
    gatewayStart: async (event: Record<string, unknown>, ctx: Ctx) => {
      for (const hook of gatewayStarts) await hook(event, ctx);
    },
    heartbeatPrompt: async (...args: Parameters<AgentHook>) => {
      const prepend: string[] = [];
      const append: string[] = [];
      for (const hook of heartbeatHooks) {
        const contribution = await hook(...args);
        if (contribution?.prependContext)
          prepend.push(contribution.prependContext);
        if (contribution?.appendContext)
          append.push(contribution.appendContext);
      }
      return {
        prependContext: prepend.join('\n\n') || undefined,
        appendContext: append.join('\n\n') || undefined,
      };
    },
    beforeAgentReply: hooks.get('before_agent_reply') as AgentHook,
    afterToolCall: hooks.get('after_tool_call') as AgentHook,
    llmOutput: hooks.get('llm_output') as AgentHook,
    emitAgentEvent: (event: AgentEvent) => agentEventListener?.(event),
    messageSent: hooks.get('message_sent') as (
      event: Record<string, unknown>,
      ctx: Ctx & { channelId?: string }
    ) => void,
  };
}

const GROUP = 'agent:main:tlon:group:chat/~h/general';
const OTHER_GROUP = 'agent:main:tlon:group:chat/~h/other';
const TLON_CALL = {
  toolName: 'tlon',
  params: { command: 'contacts self' },
};
const SELF_CALL = { params: { command: '--self contacts self' } };

function inbound(role: 'owner' | 'user', runId: string, sessionKey = GROUP) {
  setSessionRole(sessionKey, role);
  setTlonSessionSurface(sessionKey, {
    kind: 'group',
    senderRole: role,
    channelNest: 'chat/~h/general',
    messageId: `${role}/${runId}`,
  });
  noteInboundDispatching({ sessionKeys: [sessionKey], role });
  rememberTlonSessionRunSurface(runId, sessionKey, { senderRole: role });
}

describe('before_tool_call turn identity', () => {
  beforeEach(() => {
    identityTesting.clearAll();
    boundaryTesting.clearAll();
    rolesTesting.clearAll();
    approvalsTesting.clearAll();
    vi.mocked(runTlonCommand).mockClear();
  });

  afterEach(() => {
    identityTesting.clearAll();
    boundaryTesting.clearAll();
    rolesTesting.clearAll();
    approvalsTesting.clearAll();
  });

  /**
   * A tlon call as core makes it: the gate, then the tool's execute with the
   * same call id and the params the gate returned.
   */
  async function callTlon(
    harness: Pick<ReturnType<typeof registerEntry>, 'beforeToolCall'>,
    tool: TlonTool | undefined,
    command: string,
    ctx: Ctx,
    id: string,
    betweenGateAndExecute: () => void = () => {}
  ): Promise<string> {
    const outcome = (await harness.beforeToolCall(
      { toolName: 'tlon', params: { command }, toolCallId: id },
      ctx
    )) as { block?: boolean; params?: { command: string } } | undefined;
    if (outcome?.block) return 'blocked';
    betweenGateAndExecute();
    const result = await tool!.execute(id, {
      command: outcome?.params?.command ?? command,
    });
    return result.content[0].text;
  }

  const ranArgs = () =>
    vi.mocked(runTlonCommand).mock.lastCall?.[1] as string[] | undefined;

  it('still vetoes a non-owner turn with the owner-only reason', async () => {
    const { beforeToolCall } = registerEntry();
    inbound('user', 'run-1');
    await expect(
      beforeToolCall(TLON_CALL, { sessionKey: GROUP, runId: 'run-1' })
    ).resolves.toEqual({
      block: true,
      blockReason: formatOwnerOnlyToolBlockReason('tlon'),
    });
  });

  it('leaves an owner-directed call unchanged', async () => {
    const { beforeToolCall } = registerEntry();
    inbound('owner', 'run-1');
    await expect(
      beforeToolCall(TLON_CALL, { sessionKey: GROUP, runId: 'run-1' })
    ).resolves.toBeUndefined();
  });

  it.each([
    ['an isolated cron run', 'agent:main:cron:job-1:run:1', 'cron'],
    ['a main-session cron run', 'agent:main:cron:j:run:1', 'heartbeat'],
    [
      'a heartbeat on the owner-DM main session',
      'agent:main:main',
      'heartbeat',
    ],
    ['a subagent', 'agent:main:subagent:abc', 'user'],
    ['an ACP session', 'agent:main:acp:6f0c2a1e', 'user'],
    ['a restart catch-up run', GROUP, 'manual'],
  ])('rewrites %s to --self', async (_label, sessionKey, trigger) => {
    const { beforeToolCall, prepare } = registerEntry();
    setSessionRole('agent:main:main', 'owner');
    inbound('owner', 'run-0');
    const ctx = { sessionKey, runId: 'internal-1' };
    await prepare({}, { ...ctx, trigger, jobId: 'job-1' });
    await expect(beforeToolCall(TLON_CALL, ctx)).resolves.toEqual(SELF_CALL);
  });

  it('rewrites a control-UI or gateway run to --self', async () => {
    const { beforeToolCall, prepare } = registerEntry();
    inbound('owner', 'run-0');
    const ctx = { sessionKey: GROUP, runId: 'webchat-1' };
    await prepare({}, { ...ctx, trigger: 'user', messageProvider: 'webchat' });
    await expect(beforeToolCall(TLON_CALL, ctx)).resolves.toEqual(SELF_CALL);
  });

  it("rewrites the owner's queued follow-up (fresh runId, no snapshot) to --self", async () => {
    const { beforeToolCall, prepare } = registerEntry();
    inbound('owner', 'run-1');
    const ctx = { sessionKey: GROUP, runId: 'follow-1' };
    await prepare({}, { ...ctx, trigger: 'user', messageProvider: 'tlon' });
    await expect(beforeToolCall(TLON_CALL, ctx)).resolves.toEqual(SELF_CALL);
  });

  it('revokes owner-only tools for an owner run once a non-owner message reached its session', async () => {
    const { beforeToolCall } = registerEntry();
    inbound('owner', 'run-1');
    inbound('owner', 'run-plain', OTHER_GROUP);
    inbound('user', 'run-2');
    inbound('owner', 'run-3');
    const ctx = { sessionKey: GROUP, runId: 'run-1' };
    for (const call of [
      TLON_CALL,
      {
        toolName: 'tlon',
        params: { command: '--self settings allow-dm ~mug' },
      },
      { toolName: 'read', params: { path: 'MEMORY.md' } },
      { toolName: 'cron', params: { action: 'list' } },
    ]) {
      await expect(beforeToolCall(call, ctx)).resolves.toMatchObject({
        block: true,
        blockReason: formatOwnerOnlyToolBlockReason(call.toolName),
      });
    }
    // An owner run on another session, and the owner's new run, are untouched.
    await expect(
      beforeToolCall(TLON_CALL, { sessionKey: OTHER_GROUP, runId: 'run-plain' })
    ).resolves.toBeUndefined();
    await expect(
      beforeToolCall(TLON_CALL, { sessionKey: GROUP, runId: 'run-3' })
    ).resolves.toBeUndefined();
  });

  it('keeps a non-owner turn blocked after the session role flips to owner mid-turn', async () => {
    const { beforeToolCall } = registerEntry();
    inbound('user', 'run-a');
    setSessionRole(GROUP, 'owner');
    await expect(
      beforeToolCall(TLON_CALL, { sessionKey: GROUP, runId: 'run-a' })
    ).resolves.toMatchObject({ block: true });
  });

  it('demotes owner runs on a sessions_send call', async () => {
    const { beforeToolCall } = registerEntry();
    inbound('owner', 'run-1');
    await beforeToolCall(
      { toolName: 'sessions_send', params: { label: 'main', message: 'hi' } },
      { sessionKey: 'agent:main:main', runId: 'sender' }
    );
    await expect(
      beforeToolCall(TLON_CALL, { sessionKey: GROUP, runId: 'run-1' })
    ).resolves.toMatchObject({
      block: true,
      blockReason: formatOwnerOnlyToolBlockReason('tlon'),
    });
  });

  it('keeps a run first seen at model_call_started on --self after preparation', async () => {
    const { beforeToolCall, prepare, modelCallStarted } = registerEntry();
    inbound('owner', 'run-0');
    const ctx = { sessionKey: GROUP, runId: 'model-first' };
    await modelCallStarted({}, ctx);
    await prepare({}, { ...ctx, trigger: 'user', messageProvider: 'tlon' });
    await expect(beforeToolCall(TLON_CALL, ctx)).resolves.toEqual(SELF_CALL);
  });

  it('keeps identity, demotion and publication claims across agent_end', async () => {
    const { beforeToolCall, agentEnd } = registerEntry();
    inbound('owner', 'run-1');
    expect(
      claimTlonChoiceCall({
        toolCallId: 'choice-1',
        runId: 'run-1',
        sessionKey: GROUP,
      })
    ).toBeUndefined();
    inbound('owner', 'run-2');
    expect(
      claimTlonTaskPlanCall({
        toolCallId: 'plan-1',
        runId: 'run-2',
        sessionKey: GROUP,
      })
    ).toBeUndefined();
    inbound('user', 'run-3');

    for (const runId of ['run-1', 'run-2']) {
      await agentEnd(
        { messages: [], success: true },
        { sessionKey: GROUP, runId }
      );
    }

    expect(getTlonSessionRunSurface('run-1')).toMatchObject({
      senderRole: 'owner',
    });
    // The demoted runs stay vetoed on their next attempt.
    for (const runId of ['run-1', 'run-2']) {
      await expect(
        beforeToolCall(TLON_CALL, { sessionKey: GROUP, runId })
      ).resolves.toMatchObject({
        block: true,
        blockReason: formatOwnerOnlyToolBlockReason('tlon'),
      });
    }
    expect(
      claimTlonChoiceCall({
        toolCallId: 'choice-2',
        runId: 'run-1',
        sessionKey: GROUP,
      })
    ).toContain('choice was already posted');
    expect(
      claimTlonTaskPlanCall({
        toolCallId: 'plan-2',
        runId: 'run-2',
        sessionKey: GROUP,
      })
    ).toContain('Only one task plan');
  });

  describe('hour boundary', () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());

    it('keeps a non-owner run vetoed when it is retried after an hour', async () => {
      const { beforeToolCall, prepare } = registerEntry();
      inbound('user', 'retry-user');
      const ctx = { sessionKey: GROUP, runId: 'retry-user' };
      await prepare({}, { ...ctx, trigger: 'user', messageProvider: 'tlon' });
      vi.advanceTimersByTime(RUN_ACTIVE_TTL_MS + 60_000);
      inbound('owner', 'run-2');
      await prepare({}, { ...ctx, trigger: 'user', messageProvider: 'tlon' });
      await expect(beforeToolCall(TLON_CALL, ctx)).resolves.toEqual({
        block: true,
        blockReason: formatOwnerOnlyToolBlockReason('tlon'),
      });
    });

    it('keeps a run first seen on a vetoed tool call vetoed after an hour', async () => {
      const { beforeToolCall, prepare } = registerEntry();
      inbound('user', 'veto-first');
      const ctx = { sessionKey: GROUP, runId: 'veto-first' };
      // No preparation or model hook: the vetoed call is the first sight.
      await expect(beforeToolCall(TLON_CALL, ctx)).resolves.toMatchObject({
        block: true,
      });
      vi.advanceTimersByTime(61 * 60_000);
      inbound('owner', 'run-2');
      await prepare({}, { ...ctx, trigger: 'user', messageProvider: 'tlon' });
      await expect(beforeToolCall(TLON_CALL, ctx)).resolves.toMatchObject({
        block: true,
      });
    });

    it('keeps a snapshotless bot run on --self while active, and vetoes it after an hour idle', async () => {
      const { beforeToolCall, prepare } = registerEntry();
      setSessionRole(GROUP, 'owner');
      const ctx = { sessionKey: GROUP, runId: 'gateway-1' };
      await prepare({}, { ...ctx, trigger: 'user', messageProvider: 'tlon' });
      await expect(beforeToolCall(TLON_CALL, ctx)).resolves.toEqual(SELF_CALL);
      vi.advanceTimersByTime(RUN_ACTIVE_TTL_MS + 60_000);
      inbound('owner', 'run-2');
      await prepare({}, { ...ctx, trigger: 'user', messageProvider: 'tlon' });
      // Never the owner; a tombstone fails closed for owner-only tools.
      await expect(beforeToolCall(TLON_CALL, ctx)).resolves.toMatchObject({
        block: true,
        blockReason: formatOwnerOnlyToolBlockReason('tlon'),
      });
    });

    it('vetoes every owner-only tool for an owner run idle for over an hour', async () => {
      const { beforeToolCall } = registerEntry();
      inbound('owner', 'run-1');
      const ctx = { sessionKey: GROUP, runId: 'run-1' };
      await expect(beforeToolCall(TLON_CALL, ctx)).resolves.toBeUndefined();
      vi.advanceTimersByTime(RUN_ACTIVE_TTL_MS + 60_000);
      for (const call of [
        TLON_CALL,
        { toolName: 'read', params: { path: 'MEMORY.md' } },
        { toolName: 'cron', params: { action: 'list' } },
      ]) {
        await expect(beforeToolCall(call, ctx)).resolves.toMatchObject({
          block: true,
          blockReason: formatOwnerOnlyToolBlockReason(call.toolName),
        });
      }
    });

    it('keeps an owner run the owner past an hour while it stays active', async () => {
      const { beforeToolCall } = registerEntry();
      inbound('owner', 'run-1');
      const ctx = { sessionKey: GROUP, runId: 'run-1' };
      for (let step = 0; step < 3; step += 1) {
        vi.advanceTimersByTime(30 * 60_000);
        await expect(beforeToolCall(TLON_CALL, ctx)).resolves.toBeUndefined();
      }
    });
  });

  it('does not rewrite to --self with ownerDefault off', async () => {
    const { beforeToolCall, prepare } = registerEntry({});
    inbound('owner', 'run-0');
    const ctx = { sessionKey: 'agent:main:cron:job-1:run:1', runId: 'cron-1' };
    await prepare({}, { ...ctx, trigger: 'cron' });
    await expect(beforeToolCall(TLON_CALL, ctx)).resolves.toBeUndefined();
    inbound('user', 'run-1');
    await expect(
      beforeToolCall(TLON_CALL, { sessionKey: GROUP, runId: 'run-1' })
    ).resolves.toMatchObject({ block: true });
  });

  describe('a channels.tlon reload that flips ownerDefault', () => {
    const ON = {
      channels: { tlon: { ownerDefault: true, ownerShip: '~zod' } },
    };
    const OFF = { channels: { tlon: {} } };
    const CRON = { sessionKey: 'agent:main:cron:job-1:run:1', runId: 'cron-1' };
    // Rejected with the flag in both states, with a message that names the
    // state, so the executor's reading is visible without running the CLI.
    const CREDENTIAL_SETTINGS = { command: '--config /x.json settings get' };

    it.each([
      ['true to false', ON, OFF, false],
      ['false to true', OFF, ON, true],
    ])(
      'takes effect without re-registering: %s',
      async (_label, initial, reloaded, ownerDefault) => {
        const { beforeToolCall, prepare, reloadConfig, tlonTool } =
          registerEntry(initial);
        inbound('owner', 'run-0');
        await prepare({}, { ...CRON, trigger: 'cron' });
        const before = tlonTool();
        reloadConfig(reloaded);

        await expect(beforeToolCall(TLON_CALL, CRON)).resolves.toEqual(
          ownerDefault ? SELF_CALL : undefined
        );
        // The tool resolved before the reload executes with the new value too.
        const text = await callTlon(
          { beforeToolCall },
          before,
          CREDENTIAL_SETTINGS.command,
          CRON,
          'reload'
        );
        expect(text).toContain(
          ownerDefault
            ? 'Commands run as the owner by default'
            : 'are not accepted on settings, browser or hooks'
        );
        expect(tlonTool()!.description).toContain(
          ownerDefault
            ? 'Commands act as your owner by default'
            : 'Commands act as this bot.'
        );
      }
    );
  });

  describe('a channels.tlon reload that changes ownerShip', () => {
    const withOwner = (
      ownerShip: string,
      extra: Record<string, unknown> = {}
    ) => ({
      channels: { tlon: { ownerDefault: true, ownerShip, ...extra } },
    });
    // No credential file exists for either owner here, so the executor's
    // fail-closed error names the owner it would act as without running the
    // CLI.
    let callCount = 0;
    const actsAs = async (
      harness: Pick<ReturnType<typeof registerEntry>, 'beforeToolCall'>,
      tool: TlonTool | undefined,
      runId: string
    ) =>
      callTlon(
        harness,
        tool,
        'contacts self',
        { sessionKey: GROUP, runId },
        `owner-${(callCount += 1)}`
      );

    it.each([
      ['to another ship', withOwner('~nec'), false],
      [
        'with the owner unchanged',
        withOwner('~zod', { dmAllowlist: ['~bus'] }),
        true,
      ],
    ])(
      'revokes a running owner-directed run when the owner changes: %s',
      async (_label, reloaded, stillOwner) => {
        const { beforeToolCall, reloadConfig } = registerEntry(
          withOwner('~zod')
        );
        inbound('owner', 'run-1');
        const ctx = { sessionKey: GROUP, runId: 'run-1' };
        await expect(beforeToolCall(TLON_CALL, ctx)).resolves.toBeUndefined();

        reloadConfig(reloaded);
        // Demoted like a run a non-owner message reached: the ex-owner's run
        // keeps no owner-only tools, tlon included.
        await expect(beforeToolCall(TLON_CALL, ctx)).resolves.toEqual(
          stillOwner
            ? undefined
            : {
                block: true,
                blockReason: formatOwnerOnlyToolBlockReason('tlon'),
              }
        );
        // Records only move toward the bot: restoring the owner does not
        // restore the run.
        reloadConfig(withOwner('~zod'));
        await expect(beforeToolCall(TLON_CALL, ctx)).resolves.toEqual(
          stillOwner
            ? undefined
            : {
                block: true,
                blockReason: formatOwnerOnlyToolBlockReason('tlon'),
              }
        );
      }
    );

    it.each([
      ['to another ship', withOwner('~nec'), '~nec'],
      [
        'with the owner unchanged',
        withOwner('~zod', { dmAllowlist: ['~bus'] }),
        '~zod',
      ],
    ])(
      'runs the next owner-directed call as the live owner: %s',
      async (_label, reloaded, expectedOwner) => {
        const { beforeToolCall, reloadConfig, tlonTool } = registerEntry(
          withOwner('~zod')
        );
        const before = tlonTool();
        inbound('owner', 'run-0');
        expect(await actsAs({ beforeToolCall }, before, 'run-0')).toContain(
          'owner credentials for ~zod'
        );

        reloadConfig(reloaded);
        inbound('owner', 'run-1');
        await expect(
          beforeToolCall(TLON_CALL, { sessionKey: GROUP, runId: 'run-1' })
        ).resolves.toBeUndefined();
        for (const tool of [before, tlonTool()]) {
          const text = await actsAs({ beforeToolCall }, tool, 'run-1');
          expect(text).toContain(`owner credentials for ${expectedOwner}`);
          if (expectedOwner !== '~zod') expect(text).not.toContain('~zod');
        }
      }
    );
  });

  describe("the executor runs on the gate's approval for that call", () => {
    const withOwner = (ownerShip: string, ownerDefault = true) => ({
      channels: { tlon: { ownerDefault, ownerShip } },
    });
    const CHANGED =
      "Error: the bot's owner configuration changed while this command was pending; nothing was run. Run it again.";

    it.each([
      ['the owner changes', withOwner('~zod'), withOwner('~nec')],
      ['the flag turns on', withOwner('~zod', false), withOwner('~zod')],
      ['the flag turns off', withOwner('~zod'), withOwner('~zod', false)],
    ])(
      'refuses a call when %s between the gate and the executor',
      async (_label, initial, reloaded) => {
        const harness = registerEntry(initial);
        // Registration itself may call the CLI; only the tlon call counts.
        vi.mocked(runTlonCommand).mockClear();
        inbound('owner', 'run-1');
        const text = await callTlon(
          harness,
          harness.tlonTool(),
          'activity mute ~zod/g',
          { sessionKey: GROUP, runId: 'run-1' },
          'call-1',
          () => harness.reloadConfig(reloaded)
        );
        expect(text).toBe(CHANGED);
        expect(runTlonCommand).not.toHaveBeenCalled();
      }
    );

    it('runs the call on the approved config when nothing changed', async () => {
      const harness = registerEntry(withOwner('~zod'));
      inbound('owner', 'run-1');
      const text = await callTlon(
        harness,
        harness.tlonTool(),
        'contacts self',
        { sessionKey: GROUP, runId: 'run-1' },
        'call-1',
        () => harness.reloadConfig(withOwner('~zod'))
      );
      expect(text).toContain('owner credentials for ~zod');
    });

    it('takes each approval once', async () => {
      const harness = registerEntry(withOwner('~zod'));
      inbound('owner', 'run-1');
      const tool = harness.tlonTool();
      await callTlon(
        harness,
        tool,
        'contacts self',
        {
          sessionKey: GROUP,
          runId: 'run-1',
        },
        'call-1'
      );
      // A replay of the same call id without the gate runs as the bot.
      await tool!.execute('call-1', { command: 'contacts self' });
      expect(ranArgs()).toEqual(['contacts', 'self']);
    });

    it.each([
      ['no gate call at all', undefined],
      ['a gate call for another command', 'contacts list'],
    ])(
      'acts as the bot, with credential flags rejected, for %s',
      async (_label, gatedCommand) => {
        const harness = registerEntry(withOwner('~zod', false));
        inbound('owner', 'run-1');
        const tool = harness.tlonTool();
        if (gatedCommand) {
          await harness.beforeToolCall(
            {
              toolName: 'tlon',
              params: { command: gatedCommand },
              toolCallId: 'call-1',
            },
            { sessionKey: GROUP, runId: 'run-1' }
          );
        }
        vi.mocked(runTlonCommand).mockClear();
        await tool!.execute('call-1', { command: 'contacts self' });
        expect(ranArgs()).toEqual(['contacts', 'self']);
        // A legacy owner operation, owner when approved, has no owner here.
        const legacy = await tool!.execute('call-1', {
          command: 'activity mute ~zod/g',
        });
        expect(legacy.content[0].text).toContain('no owner ship is configured');
        expect(runTlonCommand).toHaveBeenCalledTimes(1);
        const refused = await tool!.execute('call-2', {
          command: '--config /x.json contacts self',
        });
        expect(refused.content[0].text).toContain(
          'credential flags (--config, --ship, --url, --code, --cookie) are not accepted'
        );
        const help = await tool!.execute('call-3', { command: 'help' });
        expect(help.content[0].text).toContain('Commands act as this bot.');
        expect(help.content[0].text).not.toContain('Owner or bot:');
      }
    );
  });

  describe('a run demoted between the gate and the executor', () => {
    const OWNER = {
      channels: { tlon: { ownerDefault: true, ownerShip: '~zod' } },
    };
    const LOST =
      'Error: this run lost owner identity while the command was pending; nothing was run. Run it again.';
    const ctx = { sessionKey: GROUP, runId: 'run-1' };
    // A provisioned owner, so an owner call reaches the CLI.
    let skillDir: string;
    beforeEach(() => {
      skillDir = mkdtempSync(join(tmpdir(), 'tlon-skill-'));
      mkdirSync(join(skillDir, 'ships'));
      writeFileSync(join(skillDir, 'ships', 'zod.json'), '{}');
      vi.stubEnv('TLON_SKILL_DIR', skillDir);
    });
    afterEach(() => {
      vi.unstubAllEnvs();
      rmSync(skillDir, { recursive: true, force: true });
    });

    it.each([
      ['a non-owner inbound message', () => inbound('user', 'run-2')],
      [
        'a sessions_send into its session',
        () => noteCrossSessionSend({ sessionKey: GROUP }, 'sender'),
      ],
    ])('refuses an owner call after %s', async (_label, demote) => {
      const harness = registerEntry(OWNER);
      vi.mocked(runTlonCommand).mockClear();
      inbound('owner', 'run-1');
      const text = await callTlon(
        harness,
        harness.tlonTool(),
        'contacts self',
        ctx,
        'call-1',
        demote
      );
      expect(text).toBe(LOST);
      expect(runTlonCommand).not.toHaveBeenCalled();
    });

    it.each([
      ['is demoted', () => inbound('user', 'run-2'), LOST],
      [
        'has its owner replaced',
        (harness: ReturnType<typeof registerEntry>) =>
          harness.reloadConfig({
            channels: { tlon: { ownerDefault: true, ownerShip: '~nec' } },
          }),
        "Error: the bot's owner configuration changed while this command was pending; nothing was run. Run it again.",
      ],
    ])(
      'refuses an owner send whose run %s during the CLI probe',
      async (_label, change, message) => {
        sentAtTesting.clearSentAtSupport();
        // With the bot's own credentials, so its ship is known for owner sends.
        const harness = registerEntry({
          channels: {
            tlon: {
              ...OWNER.channels.tlon,
              ship: '~bot',
              url: 'http://localhost:8080',
              code: 'code',
            },
          },
        });
        vi.mocked(runTlonCommand).mockClear();
        vi.mocked(runTlonCommand).mockImplementation(async (_bin, args) => {
          if (!args.includes('--help')) return 'ran';
          change(harness);
          return 'Usage: tlon posts send <channel> [message] [--sent-at <ms>]';
        });
        inbound('owner', 'run-1');
        try {
          const text = await callTlon(
            harness,
            harness.tlonTool(),
            'posts send chat/~h/general hi',
            ctx,
            'call-1'
          );
          expect(text).toBe(message);
          expect(vi.mocked(runTlonCommand).mock.calls.map((c) => c[1])).toEqual(
            [['posts', 'send', '--help']]
          );
        } finally {
          vi.mocked(runTlonCommand).mockImplementation(async () => 'ran');
          sentAtTesting.clearSentAtSupport();
        }
      }
    );

    it('runs an unchanged owner run as the owner', async () => {
      const harness = registerEntry(OWNER);
      vi.mocked(runTlonCommand).mockClear();
      inbound('owner', 'run-1');
      await callTlon(harness, harness.tlonTool(), 'contacts self', ctx, 'c-1');
      expect(ranArgs()).toEqual(['--ship', '~zod', 'contacts', 'self']);
    });

    it('runs a call the gate already sent as the bot', async () => {
      const harness = registerEntry(OWNER);
      vi.mocked(runTlonCommand).mockClear();
      const cron = { sessionKey: 'agent:main:cron:j:run:1', runId: 'cron-1' };
      await harness.prepare({}, { ...cron, trigger: 'cron', jobId: 'j' });
      await callTlon(
        harness,
        harness.tlonTool(),
        'contacts self',
        cron,
        'c-1',
        () => noteCrossSessionSend({ sessionKey: cron.sessionKey }, 'sender')
      );
      expect(ranArgs()).toEqual(['contacts', 'self']);
    });

    it("runs an owner run's --self call after a demotion", async () => {
      const harness = registerEntry(OWNER);
      vi.mocked(runTlonCommand).mockClear();
      inbound('owner', 'run-1');
      await callTlon(
        harness,
        harness.tlonTool(),
        '--self contacts self',
        ctx,
        'c-1',
        () => inbound('user', 'run-2')
      );
      expect(ranArgs()).toEqual(['contacts', 'self']);
    });
  });

  describe('ownerDefault without an ownerShip', () => {
    const OWNERLESS = { channels: { tlon: { ownerDefault: true } } };
    const WARNING =
      '[tlon] ownerDefault is enabled but no ownerShip is configured; commands run as the bot.';

    it('behaves like the flag off and warns once', async () => {
      const warn = vi.fn();
      const harness = registerEntry(OWNERLESS, warn);
      vi.mocked(runTlonCommand).mockClear();
      const tool = harness.tlonTool();
      expect(tool!.description).toContain('Commands act as this bot.');
      expect(tool!.description).not.toContain('Commands act as your owner');
      inbound('owner', 'run-1');
      const ctx = { sessionKey: GROUP, runId: 'run-1' };
      // No --self rewrite: the bot is already the default.
      await expect(
        harness.beforeToolCall(TLON_CALL, ctx)
      ).resolves.toBeUndefined();
      await callTlon(harness, tool, 'contacts self', ctx, 'c-1');
      expect(ranArgs()).toEqual(['contacts', 'self']);
      // The legacy owner operations still need an owner, as with the flag off.
      const legacy = await callTlon(
        harness,
        tool,
        'activity mute ~zod/g',
        ctx,
        'c-2'
      );
      expect(legacy).toContain('no owner ship is configured');
      expect(runTlonCommand).toHaveBeenCalledTimes(1);
      expect(warn.mock.calls.filter(([m]) => m === WARNING)).toHaveLength(1);
    });

    it('warns again after a reload that sets an owner and clears it', async () => {
      const warn = vi.fn();
      const harness = registerEntry(OWNERLESS, warn);
      harness.tlonTool();
      harness.reloadConfig({
        channels: { tlon: { ownerDefault: true, ownerShip: '~zod' } },
      });
      expect(harness.tlonTool()!.description).toContain(
        'Commands act as your owner by default'
      );
      harness.reloadConfig(OWNERLESS);
      harness.tlonTool();
      expect(warn.mock.calls.filter(([m]) => m === WARNING)).toHaveLength(2);
    });
  });

  it("never lends the tool's owner to a run answering another account's message", async () => {
    const { beforeToolCall } = registerEntry();
    setSessionRole(GROUP, 'owner');
    setTlonSessionSurface(GROUP, {
      kind: 'group',
      senderRole: 'owner',
      channelNest: 'chat/~h/general',
      messageId: 'owner/second',
    });
    rememberTlonSessionRunSurface('run-second', GROUP, {
      senderRole: 'owner',
      accountId: 'second',
    });
    rememberTlonSessionRunSurface('run-default', GROUP, {
      senderRole: 'owner',
      accountId: 'default',
    });
    await expect(
      beforeToolCall(TLON_CALL, { sessionKey: GROUP, runId: 'run-second' })
    ).resolves.toEqual(SELF_CALL);
    await expect(
      beforeToolCall(TLON_CALL, { sessionKey: GROUP, runId: 'run-default' })
    ).resolves.toBeUndefined();
  });

  it('revokes owner-only tools for roleless runs on a session that gets a non-owner message', async () => {
    const { beforeToolCall, prepare } = registerEntry();
    // An internal run on the group session, seen before any role was stored.
    const ctx = { sessionKey: GROUP, runId: 'internal-1' };
    await prepare({}, { ...ctx, trigger: 'manual' });
    await expect(
      beforeToolCall({ toolName: 'read', params: { path: 'x' } }, ctx)
    ).resolves.toBeUndefined();
    inbound('user', 'run-mug');
    for (const call of [
      TLON_CALL,
      { toolName: 'read', params: { path: 'MEMORY.md' } },
      { toolName: 'cron', params: { action: 'list' } },
    ]) {
      await expect(beforeToolCall(call, ctx)).resolves.toMatchObject({
        block: true,
        blockReason: formatOwnerOnlyToolBlockReason(call.toolName),
      });
    }
  });

  it("revokes a subagent run's owner-only tools on a sessions_send into its session", async () => {
    const { beforeToolCall, prepare } = registerEntry();
    const subagent = 'agent:main:subagent:abc';
    const ctx = { sessionKey: subagent, runId: 'sub-1' };
    await prepare({}, { ...ctx, trigger: 'user' });
    await expect(
      beforeToolCall({ toolName: 'read', params: { path: 'x' } }, ctx)
    ).resolves.toBeUndefined();
    const send = {
      toolName: 'sessions_send',
      params: { sessionKey: subagent, message: 'hi' },
    };
    // A non-owner run cannot send at all, so the subagent keeps its tools.
    inbound('user', 'run-mug');
    await expect(
      beforeToolCall(send, { sessionKey: GROUP, runId: 'run-mug' })
    ).resolves.toMatchObject({
      block: true,
      blockReason: formatOwnerOnlyDelegationBlockReason('sessions_send'),
    });
    await expect(
      beforeToolCall({ toolName: 'read', params: { path: 'x' } }, ctx)
    ).resolves.toBeUndefined();
    // An allowed send still counts as outside input on the target.
    await expect(
      beforeToolCall(send, {
        sessionKey: 'agent:main:cron:job-1',
        runId: 'cron-1',
      })
    ).resolves.toBeUndefined();
    await expect(
      beforeToolCall({ toolName: 'read', params: { path: 'x' } }, ctx)
    ).resolves.toMatchObject({ block: true });
  });

  it("vetoes an owner run once another account's owner message reaches its session", async () => {
    const { beforeToolCall } = registerEntry();
    const ownerOn = (accountId: string, runId: string) => {
      setSessionRole(GROUP, 'owner');
      setTlonSessionSurface(GROUP, {
        kind: 'group',
        senderRole: 'owner',
        channelNest: 'chat/~h/general',
        messageId: `owner/${runId}`,
      });
      noteInboundDispatching({
        sessionKeys: [GROUP],
        role: 'owner',
        accountId,
      });
      rememberTlonSessionRunSurface(runId, GROUP, {
        senderRole: 'owner',
        accountId,
      });
    };
    ownerOn('default', 'run-a');
    const ctx = { sessionKey: GROUP, runId: 'run-a' };
    await expect(beforeToolCall(TLON_CALL, ctx)).resolves.toBeUndefined();
    ownerOn('default', 'run-a2');
    await expect(beforeToolCall(TLON_CALL, ctx)).resolves.toBeUndefined();
    ownerOn('second', 'run-b');
    await expect(beforeToolCall(TLON_CALL, ctx)).resolves.toMatchObject({
      block: true,
      blockReason: formatOwnerOnlyToolBlockReason('tlon'),
    });
  });

  describe('heartbeat owner reads', () => {
    const OWNER = {
      channels: { tlon: { ownerDefault: true, ownerShip: '~zod' } },
    };
    const HB = 'agent:main:main';
    const SEAL = { block: true, blockReason: SEALED_HEARTBEAT_BLOCK_REASON };
    const LOST =
      'Error: this run lost owner identity while the command was pending; nothing was run. Run it again.';
    const CHANGED =
      "Error: the bot's owner configuration changed while this command was pending; nothing was run. Run it again.";
    const provenance = (sourceTool: string | null) => ({
      trigger: 'heartbeat',
      ...(sourceTool
        ? { inputProvenance: { kind: 'internal_system', sourceTool } }
        : {}),
    });
    let skillDir: string;
    beforeEach(() => {
      skillDir = mkdtempSync(join(tmpdir(), 'tlon-skill-'));
      mkdirSync(join(skillDir, 'ships'));
      writeFileSync(join(skillDir, 'ships', 'zod.json'), '{}');
      vi.stubEnv('TLON_SKILL_DIR', skillDir);
    });
    afterEach(() => {
      vi.unstubAllEnvs();
      rmSync(skillDir, { recursive: true, force: true });
    });

    async function heartbeat(
      harness: ReturnType<typeof registerEntry>,
      runId = 'hb-1',
      sourceTool: string | null = 'heartbeat',
      sessionKey = HB
    ) {
      const ctx = { sessionKey, runId };
      await harness.prepare({}, { ...ctx, ...provenance(sourceTool) });
      return ctx;
    }
    const gate = (
      harness: ReturnType<typeof registerEntry>,
      toolName: string,
      params: Record<string, unknown>,
      ctx: Ctx,
      toolCallId?: string
    ) => harness.beforeToolCall({ toolName, params, toolCallId }, ctx);
    const tlonGate = (
      harness: ReturnType<typeof registerEntry>,
      command: string,
      ctx: Ctx,
      toolCallId?: string
    ) => gate(harness, 'tlon', { command }, ctx, toolCallId);

    it('advertises the ledger tool in isolated heartbeat sessions', () => {
      const harness = registerEntry(OWNER);
      for (const sessionKey of [
        undefined,
        HB,
        'agent:main:cron:job-1',
        `${HB}:heartbeat:child`,
      ]) {
        expect(harness.ledgerTool('/tmp', sessionKey)).toBeUndefined();
      }
      expect(harness.ledgerTool('/tmp', `${HB}:heartbeat`)).toBeDefined();
    });

    it('records only approved heartbeat calls, including sealed calls and repeats', async () => {
      const harness = registerEntry(OWNER);
      const workspace = mkdtempSync(join(tmpdir(), 'heartbeat-tool-'));
      const file = join(workspace, 'PROACTIVE_LEDGER.md');
      const sessionKey = `${HB}:heartbeat`;
      const tool = harness.ledgerTool(workspace, sessionKey);
      const submit = { sources: 'private notes', candidates: [] };
      const onRecorded = vi.fn();
      const onError = vi.fn();
      setHeartbeatRunReporter(onRecorded);
      setErrorTelemetryReporter(onError);
      try {
        for (const source of ['cron', null]) {
          const ctx = await heartbeat(
            harness,
            `other-${source}`,
            source,
            sessionKey
          );
          await expect(
            gate(harness, HEARTBEAT_LEDGER_TOOL, submit, ctx, 'denied')
          ).resolves.toMatchObject({ block: true });
        }
        await expect(
          gate(
            harness,
            HEARTBEAT_LEDGER_TOOL,
            submit,
            {
              runId: 'interactive',
              sessionKey,
            },
            'denied'
          )
        ).resolves.toMatchObject({ block: true });
        await expect(tool.execute('denied', submit)).rejects.toThrow(
          'approved heartbeat'
        );
        const ctx = await heartbeat(harness, 'hb-1', 'heartbeat', sessionKey);
        await expect(tool.execute('no-approval', submit)).rejects.toThrow(
          'approved heartbeat'
        );

        for (const id of ['first', 'repeat']) {
          await expect(
            gate(harness, HEARTBEAT_LEDGER_TOOL, submit, ctx, id)
          ).resolves.toBeUndefined();
        }
        const results = await Promise.all([
          tool.execute('first', submit),
          tool.execute('repeat', { ...submit, sources: 'changed' }),
        ]);
        expect(results[0].details).toEqual(results[1].details);
        expect(onRecorded).toHaveBeenCalledOnce();
        expect(onRecorded).toHaveBeenCalledWith({
          selected: 0,
          held: 0,
          silenced: 0,
          confirmedDeliveries: 0,
          liveRecords: 1,
          rotated: false,
        });

        const sealed = await heartbeat(
          harness,
          'hb-sealed',
          'heartbeat',
          sessionKey
        );
        await tlonGate(harness, 'activity mentions', sealed, 'owner-read');
        expect(isSealedHeartbeatRun(sealed.runId)).toBe(true);
        const confirmed = { ...submit, delivered: ['earlier item'] };
        await expect(
          gate(harness, HEARTBEAT_LEDGER_TOOL, confirmed, sealed, 'sealed')
        ).resolves.toBeUndefined();
        await tool.execute('sealed', confirmed);
        expect(readFileSync(file, 'utf8')).toContain(
          '| delivered | earlier item'
        );
        expect(onRecorded).toHaveBeenCalledTimes(2);

        const invalid = await heartbeat(
          harness,
          'hb-invalid',
          'heartbeat',
          sessionKey
        );
        const selected = {
          outcome: 'selected',
          what: 'item',
          source: 'DM',
          why: 'due',
        };
        const badSubmission = { ...submit, candidates: [selected, selected] };
        const before = readFileSync(file, 'utf8');
        await gate(
          harness,
          HEARTBEAT_LEDGER_TOOL,
          badSubmission,
          invalid,
          'invalid'
        );
        await expect(tool.execute('invalid', badSubmission)).rejects.toThrow(
          'At most one candidate can be selected'
        );
        expect(readFileSync(file, 'utf8')).toBe(before);
        expect(onRecorded).toHaveBeenCalledTimes(2);
        expect(onError).not.toHaveBeenCalled();

        const failing = await heartbeat(
          harness,
          'hb-fails',
          'heartbeat',
          sessionKey
        );
        rmSync(file);
        mkdirSync(file);
        await gate(harness, HEARTBEAT_LEDGER_TOOL, submit, failing, 'failing');
        await expect(tool.execute('failing', submit)).rejects.toThrow(
          'regular files'
        );
        expect(onRecorded).toHaveBeenCalledTimes(2);
        expect(onError).toHaveBeenCalledExactlyOnceWith({
          kind: 'plugin',
          event: {
            pluginErrorSource: 'heartbeat_ledger',
            errorKind: 'Error',
            errorText: 'Ledger paths must be singly linked regular files.',
          },
        });
      } finally {
        setHeartbeatRunReporter(null);
        setErrorTelemetryReporter(null);
        rmSync(workspace, { recursive: true, force: true });
      }
    });

    it('counts final calls and usage once after retries, including failed runs without a ledger', async () => {
      const harness = registerEntry(OWNER);
      const event = vi.fn();
      setHeartbeatRunEndedReporter(event);
      const terminal = (runId: string, phase = 'end') =>
        harness.emitAgentEvent({
          runId,
          ts: Date.now(),
          stream: 'lifecycle',
          data: { phase },
        });
      try {
        await harness.gatewayStart({}, {});
        const ctx = await heartbeat(harness);
        await harness.modelCallStarted({}, ctx);
        await harness.llmOutput({ usage: { input: 10, output: 1 } }, ctx);
        await harness.agentEnd({ success: false }, ctx);
        expect(event).not.toHaveBeenCalled();

        await heartbeat(harness);
        await harness.modelCallStarted({}, ctx);
        await harness.afterToolCall({ toolName: 'read' }, ctx);
        await harness.modelCallStarted({}, ctx);
        await harness.llmOutput(
          { usage: { input: 20, output: 5, cacheRead: 8 } },
          ctx
        );
        await harness.agentEnd({ success: true }, ctx);
        terminal(ctx.runId);
        terminal(ctx.runId);
        expect(event).toHaveBeenCalledOnce();
        expect(event).toHaveBeenLastCalledWith(
          expect.objectContaining({
            runId: ctx.runId,
            modelCalls: 3,
            toolCalls: 1,
            inputTokens: 30,
            outputTokens: 6,
            cacheReadTokens: 8,
            cacheWriteTokens: null,
            success: true,
            packetBytes: 0,
            packetVersion: 0,
            ledgerRecorded: false,
            selected: 0,
          })
        );

        const failure = await heartbeat(harness, 'failed-heartbeat');
        terminal(failure.runId, 'error');
        expect(event).toHaveBeenCalledTimes(2);
        expect(event).toHaveBeenLastCalledWith(
          expect.objectContaining({
            runId: failure.runId,
            success: false,
            ledgerRecorded: false,
            inputTokens: null,
          })
        );
        await heartbeat(harness, 'cron-wake', 'cron');
        terminal('cron-wake');
        await harness.prepare({}, { runId: 'interactive', trigger: 'user' });
        terminal('interactive');
        expect(event).toHaveBeenCalledTimes(2);
      } finally {
        setHeartbeatRunEndedReporter(null);
      }
    });

    it('builds a packet only on an opted-in heartbeat and reuses it on retry', async () => {
      const harness = registerEntry(OWNER);
      const workspaceDir = mkdtempSync(join(tmpdir(), 'heartbeat-packet-'));
      const prefs = join(workspaceDir, 'PROACTIVE_PREFERENCES.md');
      const prompt = 'Heartbeat\n<!-- tlon-uses: heartbeat-evidence-v1 -->\n';
      try {
        const ctx = {
          runId: 'evidence',
          sessionKey: HB,
          workspaceDir,
          ...provenance('heartbeat'),
        };
        await harness.prepare({}, { ...ctx, runId: 'legacy' });
        const legacy = await harness.heartbeatPrompt(
          {},
          { ...ctx, runId: 'legacy' }
        );
        expect(legacy.prependContext).toBeUndefined();
        expect(legacy.appendContext).toContain('reply exactly NO_REPLY');
        for (const [runId, sourceTool, trigger] of [
          ['cron-wake', 'cron', 'heartbeat'],
          ['user', 'heartbeat', 'user'],
        ]) {
          const other = { ...ctx, runId, ...provenance(sourceTool), trigger };
          await harness.prepare({ prompt }, other);
          expect(
            (await harness.heartbeatPrompt({}, other)).prependContext
          ).toBeUndefined();
        }
        writeFileSync(prefs, 'initial preferences');
        // Appended scratch can contain a declaration without opting the bot in.
        await harness.prepare(
          { prompt: prompt + '<!-- tlon-uses: heartbeat-evidence-v2 -->' },
          ctx
        );
        vi.mocked(runTlonCommand).mockClear();
        const first = await harness.heartbeatPrompt({}, ctx);
        expect(first.prependContext).toContain('initial preferences');
        expect(first.appendContext).toBe(legacy.appendContext);
        expect(isSealedHeartbeatRun(ctx.runId)).toBe(false);
        expect(first.prependContext).not.toContain('Bot activity');
        expect(runTlonCommand).not.toHaveBeenCalled();
        writeFileSync(prefs, 'updated preferences');
        await harness.prepare({ prompt }, ctx);
        expect(await harness.heartbeatPrompt({}, ctx)).toEqual(first);
      } finally {
        rmSync(workspaceDir, { recursive: true, force: true });
      }
    });

    describe('v2 evidence activity', () => {
      const prompt = '<!-- tlon-uses: heartbeat-evidence-v2 -->';
      const runner = vi.mocked(runTlonCommand);
      let workspaceDir: string;

      beforeEach(() => {
        workspaceDir = mkdtempSync(join(tmpdir(), 'heartbeat-activity-'));
        runner.mockImplementation(async (_binary, args) => {
          const [list] = args.slice(-1);
          return args.includes('--ship') ? `owner ${list}` : `bot ${list}`;
        });
      });

      afterEach(() => {
        runner.mockImplementation(async () => 'ran');
        setHeartbeatSetupReader(null);
        setHeartbeatRunEndedReporter(null);
        rmSync(workspaceDir, { recursive: true, force: true });
      });

      async function prepare(harness: ReturnType<typeof registerEntry>) {
        const ctx = {
          runId: 'activity',
          sessionKey: HB,
          workspaceDir,
          ...provenance('heartbeat'),
        };
        await harness.prepare({ prompt }, ctx);
        runner.mockClear();
        return ctx;
      }

      it('fetches both identities in parallel even before setup and seals the first attempt', async () => {
        setHeartbeatSetupReader(() => false);
        const event = vi.fn();
        setHeartbeatRunEndedReporter(event);
        const harness = registerEntry({
          ...OWNER,
          agents: { defaults: { heartbeat: { prompt } } },
        });
        await harness.gatewayStart({}, {});
        const ctx = await prepare(harness);
        const pending = harness.heartbeatPrompt({}, ctx);
        const calls = runner.mock.calls;
        expect(calls.map((call) => call[1])).toEqual([
          ['activity', 'mentions'],
          ['activity', 'replies'],
          ['--ship', '~zod', 'activity', 'mentions'],
          ['--ship', '~zod', 'activity', 'replies'],
          ['--ship', '~zod', 'activity', 'unreads'],
        ]);
        for (const call of calls) {
          expect(call[3]?.cwd).toBe(workspaceDir);
          expect(call[3]?.timeoutMs).toBeGreaterThan(0);
          expect(call[3]?.timeoutMs).toBeLessThanOrEqual(10_000);
        }
        const packet = (await pending).prependContext;
        expect(packet).toContain('bootstrapComplete: false');
        expect(packet).toContain('> owner unreads');
        expect(packet).toContain('> bot mentions');
        expect(packet).toContain('messages written by other people');
        await expect(
          gate(harness, 'cron', { action: 'list' }, ctx)
        ).resolves.toEqual(SEAL);

        noteCrossSessionSend({ sessionKey: HB }, 'sender');
        const retry = (await harness.heartbeatPrompt({}, ctx)).prependContext;
        expect(retry).toContain('Owner activity (unavailable)');
        expect(retry).not.toContain('> owner');
        expect(retry).toContain('> bot mentions');
        expect(runner).toHaveBeenCalledTimes(5);
        expect(isSealedHeartbeatRun(ctx.runId)).toBe(true);

        harness.emitAgentEvent({
          runId: ctx.runId,
          ts: Date.now(),
          stream: 'lifecycle',
          data: { phase: 'end' },
        });
        expect(event).toHaveBeenCalledExactlyOnceWith(
          expect.objectContaining({
            packetVersion: 2,
            packetBytes: Buffer.byteLength(retry),
          })
        );
      });

      it('hands over owner activity without a seal when ownerDefault is off', async () => {
        const harness = registerEntry({
          channels: { tlon: { ownerShip: '~zod' } },
          agents: { defaults: { heartbeat: { prompt } } },
        });
        const ctx = await prepare(harness);
        const packet = (await harness.heartbeatPrompt({}, ctx)).prependContext;
        expect(packet).toContain('> owner unreads');
        expect(packet).toContain('> bot mentions');
        expect(runner).toHaveBeenCalledTimes(5);
        expect(isSealedHeartbeatRun(ctx.runId)).toBe(false);
      });

      it.each([
        'grant revoked',
        'grant revoked during fetch',
        'owner reads timed out',
      ])('hands over only bot activity when %s', async (failure) => {
        const harness = registerEntry({
          ...OWNER,
          agents: { defaults: { heartbeat: { prompt } } },
        });
        const ctx = await prepare(harness);
        if (failure === 'grant revoked')
          noteCrossSessionSend({ sessionKey: HB }, 'sender');
        if (failure === 'owner reads timed out') {
          runner.mockImplementation(async (_binary, args) => {
            if (args.includes('--ship'))
              throw new Error('tlon command timed out');
            return 'bot result';
          });
        }
        const pending = harness.heartbeatPrompt({}, ctx);
        if (failure === 'grant revoked during fetch')
          noteCrossSessionSend({ sessionKey: HB }, 'sender');
        const packet = (await pending).prependContext;
        expect(packet).toContain('Owner activity (unavailable)');
        expect(packet).toContain('> bot');
        expect(packet).not.toContain('> owner');
        expect(isSealedHeartbeatRun(ctx.runId)).toBe(false);
        expect(runner).toHaveBeenCalledTimes(
          failure === 'grant revoked' ? 2 : 5
        );
      });
    });

    describe('skipping an unchanged heartbeat', () => {
      const prompt =
        '# Heartbeat\n<!-- tlon-uses: heartbeat-evidence-v2 -->\n<!-- tlon-uses: heartbeat-skip-v1 -->\nDo the work.';
      const body = `${prompt}\nCurrent time: Friday (UTC)\nReference UTC: 2026-11-20 15:00 UTC`;
      const runner = vi.mocked(runTlonCommand);
      const ended = vi.fn();
      const skipped = vi.fn();
      let workspaceDir: string;
      let ownerMentions: string;

      beforeEach(() => {
        workspaceDir = mkdtempSync(join(tmpdir(), 'heartbeat-skip-'));
        ownerMentions = 'No mentions activity found.';
        runner.mockImplementation(async (_binary, args) =>
          args.includes('--ship') && args.at(-1) === 'mentions'
            ? ownerMentions
            : `none in ${args.at(-1)}`
        );
        setHeartbeatOwnerMessageReader(() => 0);
        setHeartbeatRunEndedReporter(ended);
        setHeartbeatRunSkippedReporter(skipped);
      });

      afterEach(() => {
        vi.restoreAllMocks();
        runner.mockImplementation(async () => 'ran');
        setHeartbeatOwnerMessageReader(null);
        setHeartbeatRunEndedReporter(null);
        setHeartbeatRunSkippedReporter(null);
        skipTesting.clearAll();
        ended.mockReset();
        skipped.mockReset();
        rmSync(workspaceDir, { recursive: true, force: true });
      });

      async function start(heartbeatPrompt = prompt) {
        const harness = registerEntry({
          ...OWNER,
          agents: { defaults: { heartbeat: { prompt: heartbeatPrompt } } },
        });
        await harness.gatewayStart({}, {});
        // Registration probes the CLI's version.
        runner.mockClear();
        return harness;
      }

      /** One scheduled tick: the skip check, then the run if it goes ahead. */
      async function tick(
        harness: ReturnType<typeof registerEntry>,
        runId: string,
        opts: {
          body?: string;
          selected?: number;
          ledger?: boolean;
          revokeGrant?: boolean;
        } = {}
      ) {
        const ctx = {
          runId,
          sessionKey: HB,
          workspaceDir,
          ...provenance('heartbeat'),
        };
        const cleanedBody = opts.body ?? body;
        const handled = await harness.beforeAgentReply({ cleanedBody }, ctx);
        if (handled) return { handled };
        await harness.prepare({ prompt: cleanedBody }, ctx);
        if (opts.revokeGrant)
          noteCrossSessionSend({ sessionKey: HB }, 'sender');
        const packet = await harness.heartbeatPrompt({}, ctx);
        const ledger = getHeartbeatLedgerRun(runId);
        if (ledger && opts.ledger !== false) {
          ledger.receipt = {
            selected: opts.selected ?? 0,
            held: 0,
            silenced: 0,
            confirmedDeliveries: 0,
            liveRecords: 1,
            rotated: false,
          };
        }
        harness.emitAgentEvent({
          runId,
          ts: Date.now(),
          stream: 'lifecycle',
          data: { phase: 'end' },
        });
        // The files key is taken just after the run ends.
        await new Promise((resolve) => setTimeout(resolve, 25));
        return { packet: packet.prependContext };
      }

      it('skips ticks after a quiet run until a watched file changes', async () => {
        const harness = await start();
        const first = await tick(harness, 'hb-1');
        expect(first.handled).toBeUndefined();
        // The packet reuses the reads the skip check made.
        expect(first.packet).toContain('> No mentions activity found.');
        expect(runner).toHaveBeenCalledTimes(5);
        expect(ended).toHaveBeenLastCalledWith(
          expect.objectContaining({
            runId: 'hb-1',
            skipBlockedBy: 'no_previous_run',
            skippedTicksBefore: 0,
          })
        );
        expect(getHeartbeatLastRun(workspaceDir)?.filesKey).toBeDefined();

        expect((await tick(harness, 'hb-2')).handled).toEqual({
          handled: true,
          reason: 'heartbeat inputs unchanged',
        });
        expect((await tick(harness, 'hb-3')).handled).toBeDefined();
        expect(ended).toHaveBeenCalledOnce();
        expect(skipped).toHaveBeenCalledTimes(2);
        expect(skipped).toHaveBeenLastCalledWith({
          runId: 'hb-3',
          sinceLastRunMs: expect.any(Number),
          skippedTicks: 2,
        });

        writeFileSync(join(workspaceDir, 'MEMORY.md'), 'the owner said more');
        expect((await tick(harness, 'hb-4')).handled).toBeUndefined();
        expect(ended).toHaveBeenLastCalledWith(
          expect.objectContaining({
            runId: 'hb-4',
            skipBlockedBy: 'files_changed',
            skippedTicksBefore: 2,
          })
        );
        // The new run is the one later ticks are compared with.
        expect((await tick(harness, 'hb-5')).handled).toBeDefined();
      });

      it.each([
        [
          'owner_message',
          () => setHeartbeatOwnerMessageReader(() => Date.now() + 1),
        ],
        [
          'owner_message_unknown',
          () => setHeartbeatOwnerMessageReader(() => undefined),
        ],
        [
          'activity_changed',
          () => {
            ownerMentions = '📝 Post [MENTION] by ~nec\n   Content: you there?';
          },
        ],
        [
          'activity_unknown',
          () =>
            runner.mockImplementation(async () => {
              throw new Error('tlon command timed out');
            }),
        ],
        [
          'max_interval',
          () => {
            const later = Date.now() + HEARTBEAT_SKIP_MAX_MS;
            vi.spyOn(Date, 'now').mockReturnValue(later);
          },
        ],
      ] as const)('runs the next tick with %s', async (blockedBy, change) => {
        const harness = await start();
        await tick(harness, 'hb-1');
        change();
        expect((await tick(harness, 'hb-2')).handled).toBeUndefined();
        expect(ended).toHaveBeenLastCalledWith(
          expect.objectContaining({ runId: 'hb-2', skipBlockedBy: blockedBy })
        );
        expect(skipped).not.toHaveBeenCalled();
      });

      it.each([
        ['selected something', { selected: 1 }],
        ['recorded no ledger submission', { ledger: false }],
      ])('runs the next tick when the last run %s', async (_name, opts) => {
        const harness = await start();
        await tick(harness, 'hb-1', opts);
        expect((await tick(harness, 'hb-2')).handled).toBeUndefined();
        expect(ended).toHaveBeenLastCalledWith(
          expect.objectContaining({ skipBlockedBy: 'previous_run_not_quiet' })
        );
      });

      it('does not skip against owner activity the model was not given', async () => {
        const harness = await start();
        const first = await tick(harness, 'hb-1', { revokeGrant: true });
        expect(first.packet).toContain('Owner activity (unavailable)');
        expect((await tick(harness, 'hb-2')).handled).toBeUndefined();
        expect(ended).toHaveBeenLastCalledWith(
          expect.objectContaining({
            runId: 'hb-2',
            skipBlockedBy: 'activity_unknown',
          })
        );
        // The second run was given the activity, so the third tick can skip.
        expect((await tick(harness, 'hb-3')).handled).toBeDefined();
      });

      it('does not skip when the prompt takes no activity packet', async () => {
        const filesOnly = (text: string) =>
          text.replace('heartbeat-evidence-v2', 'heartbeat-evidence-v1');
        const harness = await start(filesOnly(prompt));
        await tick(harness, 'hb-1', { body: filesOnly(body) });
        expect(
          (await tick(harness, 'hb-2', { body: filesOnly(body) })).handled
        ).toBeUndefined();
        expect(ended).toHaveBeenLastCalledWith(
          expect.objectContaining({ skipBlockedBy: 'activity_unknown' })
        );
      });

      it('runs the next tick when the owner wrote during the last check', async () => {
        const harness = await start();
        // The message lands while the first tick is still reading activity.
        runner.mockImplementationOnce(async () => {
          const arrivedAt = Date.now();
          setHeartbeatOwnerMessageReader(() => arrivedAt);
          return 'none';
        });
        await tick(harness, 'hb-1');
        expect((await tick(harness, 'hb-2')).handled).toBeUndefined();
        expect(ended).toHaveBeenLastCalledWith(
          expect.objectContaining({ skipBlockedBy: 'owner_message' })
        );
      });

      it('never skips without the opt-in line and makes no reads to decide', async () => {
        const harness = await start(
          prompt.replace('<!-- tlon-uses: heartbeat-skip-v1 -->\n', '')
        );
        const plain = body.replace(
          '<!-- tlon-uses: heartbeat-skip-v1 -->\n',
          ''
        );
        const ctx = {
          runId: 'hb-0',
          sessionKey: HB,
          workspaceDir,
          ...provenance('heartbeat'),
        };
        expect(
          await harness.beforeAgentReply({ cleanedBody: plain }, ctx)
        ).toBeUndefined();
        expect(runner).not.toHaveBeenCalled();
        await tick(harness, 'hb-1', { body: plain });
        expect(
          (await tick(harness, 'hb-2', { body: plain })).handled
        ).toBeUndefined();
        expect(ended).toHaveBeenLastCalledWith(
          expect.objectContaining({ skipBlockedBy: 'disabled' })
        );
      });

      it('never skips a tick that carries more than the configured prompt', async () => {
        const harness = await start();
        await tick(harness, 'hb-1');
        const withEvent = `System: a command finished\n\n${body}`;
        expect(
          (await tick(harness, 'hb-2', { body: withEvent })).handled
        ).toBeUndefined();
        expect(ended).toHaveBeenLastCalledWith(
          expect.objectContaining({ skipBlockedBy: 'not_plain_tick' })
        );
      });

      it('ignores runs that are not heartbeats', async () => {
        const harness = await start();
        await tick(harness, 'hb-1');
        runner.mockClear();
        for (const trigger of ['user', 'cron']) {
          expect(
            await harness.beforeAgentReply(
              { cleanedBody: body },
              {
                runId: `other-${trigger}`,
                sessionKey: HB,
                workspaceDir,
                trigger,
              }
            )
          ).toBeUndefined();
        }
        expect(runner).not.toHaveBeenCalled();
      });

      it('does not hand over owner activity read for the check once the grant is gone', async () => {
        const harness = await start();
        ownerMentions = 'a private mention';
        const ctx = {
          runId: 'hb-1',
          sessionKey: HB,
          workspaceDir,
          ...provenance('heartbeat'),
        };
        await harness.beforeAgentReply({ cleanedBody: body }, ctx);
        await harness.prepare({ prompt: body }, ctx);
        noteCrossSessionSend({ sessionKey: HB }, 'sender');
        const packet = (await harness.heartbeatPrompt({}, ctx)).prependContext;
        expect(packet).toContain('Owner activity (unavailable)');
        expect(packet).not.toContain('a private mention');
        expect(isSealedHeartbeatRun(ctx.runId)).toBe(false);
      });
    });

    it.each(['activity mentions', 'activity unread'])(
      'runs %s as the owner, with no rewrite',
      async (command) => {
        const harness = registerEntry(OWNER);
        const ctx = await heartbeat(harness);
        await expect(tlonGate(harness, command, ctx)).resolves.toBeUndefined();
        await callTlon(harness, harness.tlonTool(), command, ctx, 'c-1');
        expect(ranArgs()).toEqual(['--ship', '~zod', ...command.split(' ')]);
      }
    );

    it.each([
      ['activity mentions --self', ['activity', 'mentions', '--self']],
      ['--self activity mentions', ['activity', 'mentions']],
    ])('keeps %s as the bot', async (command, argv) => {
      const harness = registerEntry(OWNER);
      const ctx = await heartbeat(harness);
      await callTlon(harness, harness.tlonTool(), command, ctx, 'c-1');
      expect(ranArgs()).toEqual(argv);
      expect(isSealedHeartbeatRun('hb-1')).toBe(false);
    });

    it.each([
      'channels list',
      'activity volume chat/~h/general',
      'activity volume base',
      'messages search hello',
      'contacts self',
    ])('rewrites %s to --self', async (command) => {
      const harness = registerEntry(OWNER);
      const ctx = await heartbeat(harness);
      await expect(tlonGate(harness, command, ctx)).resolves.toEqual({
        params: { command: `--self ${command}` },
      });
    });

    it('keeps rejecting credential flags', async () => {
      const harness = registerEntry(OWNER);
      vi.mocked(runTlonCommand).mockClear();
      const ctx = await heartbeat(harness);
      const text = await callTlon(
        harness,
        harness.tlonTool(),
        '--config /x.json activity mentions',
        ctx,
        'c-1'
      );
      expect(text).toContain('credential flags (--config');
      expect(runTlonCommand).not.toHaveBeenCalled();
    });

    it('rewrites a write to --self before an owner read, and blocks it after', async () => {
      const harness = registerEntry(OWNER);
      const ctx = await heartbeat(harness);
      await expect(
        tlonGate(harness, 'posts send ~bus hi', ctx)
      ).resolves.toEqual({ params: { command: '--self posts send ~bus hi' } });
      await callTlon(
        harness,
        harness.tlonTool(),
        'activity mentions',
        ctx,
        'c-1'
      );
      vi.mocked(runTlonCommand).mockClear();
      await expect(
        callTlon(harness, harness.tlonTool(), 'posts send ~bus hi', ctx, 'c-2')
      ).resolves.toBe('blocked');
      await expect(
        tlonGate(harness, 'posts send ~bus hi', ctx)
      ).resolves.toEqual(SEAL);
      expect(runTlonCommand).not.toHaveBeenCalled();
    });

    it('keeps reads available after sealing, the bot reads as the bot', async () => {
      const harness = registerEntry(OWNER);
      const ctx = await heartbeat(harness);
      const tool = harness.tlonTool();
      await callTlon(harness, tool, 'activity mentions', ctx, 'c-1');
      await callTlon(harness, tool, '--self messages dm ~zod', ctx, 'c-2');
      expect(ranArgs()).toEqual(['messages', 'dm', '~zod']);
      await callTlon(harness, tool, 'settings get', ctx, 'c-3');
      expect(ranArgs()).toEqual(['settings', 'get']);
      await callTlon(harness, tool, 'messages dm ~bus', ctx, 'c-4');
      expect(ranArgs()).toEqual(['--ship', '~zod', 'messages', 'dm', '~bus']);
      await expect(
        tlonGate(harness, 'help activity', ctx)
      ).resolves.toMatchObject({ params: { command: '--self help activity' } });
    });

    it('seals the run at the gate, before the read executes', async () => {
      const harness = registerEntry(OWNER);
      const ctx = await heartbeat(harness);
      await expect(
        tlonGate(harness, 'activity mentions', ctx, 'c-1')
      ).resolves.toBeUndefined();
      const message = { action: 'send', target: '~bus', message: 'inbox' };
      await expect(gate(harness, 'message', message, ctx)).resolves.toEqual(
        SEAL
      );
      // Revoked by an owner change: the seal stays.
      harness.reloadConfig({
        channels: { tlon: { ownerDefault: true, ownerShip: '~nec' } },
      });
      await heartbeat(harness);
      expect(isHeartbeatOwnerReadRun(ctx, '~nec')).toBe(false);
      await expect(gate(harness, 'message', message, ctx)).resolves.toEqual(
        SEAL
      );
    });

    describe('message_sent labelling', () => {
      const sent = vi.fn();
      beforeEach(() => {
        sent.mockClear();
        setHeartbeatMessageSentReporter(sent);
      });
      afterEach(() => setHeartbeatMessageSentReporter(null));

      const deliver = (
        harness: ReturnType<typeof registerEntry>,
        overrides: Record<string, unknown> = {},
        sessionKey = HB
      ) =>
        harness.messageSent(
          {
            to: '~zod',
            content: 'private heartbeat text',
            success: true,
            messageId: '~nec/170.141',
            sessionKey,
            ...overrides,
          },
          { channelId: 'tlon', sessionKey }
        );

      it("labels a heartbeat run's delivery to the owner", async () => {
        const harness = registerEntry(OWNER);
        const ctx = await heartbeat(harness);
        await harness.agentEnd({}, ctx);
        deliver(harness, { to: 'dm/~ZOD' });
        expect(sent).toHaveBeenCalledExactlyOnceWith({
          messageId: '~nec/170.141',
          runId: 'hb-1',
        });
      });

      it.each([
        ['a failed send', { success: false }],
        ['a send to someone else', { to: '~bus' }],
        ['a send to a channel', { to: 'chat/~zod/general' }],
        ['a send with no message id', { messageId: undefined }],
      ])('does not label %s', async (_name, overrides) => {
        const harness = registerEntry(OWNER);
        await heartbeat(harness);
        deliver(harness, overrides);
        expect(sent).not.toHaveBeenCalled();
      });

      it('does not label a reply to a user turn', async () => {
        const harness = registerEntry(OWNER);
        const dm = 'agent:main:tlon:direct:~zod';
        inbound('owner', 'run-1', dm);
        await harness.prepare({}, { sessionKey: dm, runId: 'run-1' });
        deliver(harness, {}, dm);
        expect(sent).not.toHaveBeenCalled();
      });

      it('does not label a cron turn that ran after a heartbeat on its session', async () => {
        const harness = registerEntry(OWNER);
        await heartbeat(harness);
        await heartbeat(harness, 'cron-1', 'cron');
        deliver(harness);
        expect(sent).not.toHaveBeenCalled();
      });
    });

    describe('a sealed run', () => {
      async function sealed(harness: ReturnType<typeof registerEntry>) {
        const ctx = await heartbeat(harness);
        await tlonGate(harness, 'activity mentions', ctx, 'c-0');
        expect(isSealedHeartbeatRun(ctx.runId)).toBe(true);
        return ctx;
      }

      const BLOCKED: Array<[string, Record<string, unknown>]> = [
        ['message', { action: 'send', target: '~bus', message: 'hi' }],
        ['conversations_send', { message: 'hi' }],
        ['sessions_spawn', { task: 'x' }],
        ['sessions_send', { sessionKey: GROUP, message: 'hi' }],
        ['sessions_yield', {}],
        ['subagents', { action: 'list' }],
        ['cron', { action: 'list' }],
        ['exec', { command: 'ls' }],
        ['terminal', { input: 'ls' }],
        ['create_goal', { goal: 'x' }],
        ['image_generate', { prompt: 'x' }],
        ['ask_user', { question: 'x' }],
        ['future_tool', {}],
      ];
      const ALLOWED: Array<[string, Record<string, unknown>]> = [
        ['web_fetch', { url: 'https://example.com' }],
        ['browser_navigate', { url: 'https://example.com' }],
        ['memory_search', { query: 'deadlines' }],
        ['read', { path: 'MEMORY.md' }],
        ['write', { path: 'memory/today.md', content: 'notes' }],
        ['mcp__call', { name: 'calendar_list', arguments: {} }],
        // The target of a tool_call goes through this gate under its own name.
        ['tool_search', { query: 'calendar' }],
        ['tool_describe', { name: 'web_fetch' }],
        ['tool_call', { name: 'web_fetch', arguments: {} }],
      ];

      it.each(BLOCKED)('blocks %s', async (toolName, params) => {
        const harness = registerEntry(OWNER);
        // On another run and session: an unsealed sessions_send demotes.
        const before = await gate(harness, toolName, params, {
          sessionKey: 'agent:main:other',
          runId: 'pre-1',
        });
        expect(before).not.toEqual(SEAL);
        const ctx = await sealed(harness);
        await expect(gate(harness, toolName, params, ctx)).resolves.toEqual(
          SEAL
        );
      });

      it.each(ALLOWED)('allows %s', async (toolName, params) => {
        const harness = registerEntry(OWNER);
        const ctx = await sealed(harness);
        await expect(
          gate(harness, toolName, params, ctx)
        ).resolves.toBeUndefined();
      });

      it('does not demote another session when its sessions_send is blocked', async () => {
        const harness = registerEntry(OWNER);
        inbound('owner', 'run-1');
        const ctx = await sealed(harness);
        await gate(
          harness,
          'sessions_send',
          { sessionKey: GROUP, message: 'hi' },
          ctx
        );
        await expect(
          harness.beforeToolCall(TLON_CALL, {
            sessionKey: GROUP,
            runId: 'run-1',
          })
        ).resolves.toBeUndefined();
      });

      const RESPOND = {
        outcome: 'progress',
        notify: false,
        summary: 'Two new mentions',
        notificationText: 'Two new mentions',
      };

      it.each([
        ['scratch', 'inbox digest'],
        ['reason', 'mentions pending'],
        ['nextCheck', 'in an hour'],
        ['next_check', 'in an hour'],
      ])(
        'blocks heartbeat_respond carrying %s, without rewriting it',
        async (key, value) => {
          const harness = registerEntry(OWNER);
          const params = { ...RESPOND, [key]: value };
          // Not this rule's business before the seal.
          await expect(
            gate(harness, 'heartbeat_respond', params, {
              sessionKey: HB,
              runId: 'hb-1',
            })
          ).resolves.toBeUndefined();
          const ctx = await sealed(harness);
          await expect(
            gate(harness, 'heartbeat_respond', params, ctx)
          ).resolves.toStrictEqual({
            block: true,
            blockReason: SEALED_HEARTBEAT_RESPOND_BLOCK_REASON,
          });
        }
      );

      it('passes heartbeat_respond without persisted fields unchanged', async () => {
        const harness = registerEntry(OWNER);
        const ctx = await sealed(harness);
        // No params in the result: the Codex native relay refuses a rewrite.
        await expect(
          gate(harness, 'heartbeat_respond', RESPOND, ctx)
        ).resolves.toBeUndefined();
      });
    });

    it.each([
      ['no input provenance', null, HB],
      ['cron provenance on the main session', 'cron', HB],
      ['exec provenance', 'exec', HB],
    ])(
      'keeps a heartbeat trigger with %s on --self',
      async (_l, source, key) => {
        const harness = registerEntry(OWNER);
        const ctx = await heartbeat(harness, 'hb-1', source, key);
        await expect(
          tlonGate(harness, 'activity mentions', ctx)
        ).resolves.toEqual({ params: { command: '--self activity mentions' } });
      }
    );

    it('keeps a run first seen at before_tool_call on --self', async () => {
      const harness = registerEntry(OWNER);
      await expect(
        tlonGate(harness, 'activity mentions', { sessionKey: HB, runId: 'x' })
      ).resolves.toEqual({ params: { command: '--self activity mentions' } });
    });

    it('on the owner-DM main session, reads as the owner and keeps the rest on --self', async () => {
      const harness = registerEntry(OWNER);
      setSessionRole(HB, 'owner');
      const ctx = await heartbeat(harness);
      await expect(harness.beforeToolCall(TLON_CALL, ctx)).resolves.toEqual(
        SELF_CALL
      );
      await expect(
        tlonGate(harness, 'activity mentions', ctx)
      ).resolves.toBeUndefined();
    });

    it.each([
      [
        'a non-owner message on its session',
        (_h: ReturnType<typeof registerEntry>) => inbound('user', 'run-2', HB),
        LOST,
      ],
      [
        'a sessions_send into its session',
        (_h: ReturnType<typeof registerEntry>) =>
          noteCrossSessionSend({ sessionKey: HB }, 'sender'),
        LOST,
      ],
      [
        'an owner change',
        (h: ReturnType<typeof registerEntry>) =>
          h.reloadConfig({
            channels: { tlon: { ownerDefault: true, ownerShip: '~nec' } },
          }),
        CHANGED,
      ],
    ])(
      'refuses an approved owner read after %s',
      async (_label, revoke, message) => {
        const harness = registerEntry(OWNER);
        vi.mocked(runTlonCommand).mockClear();
        const ctx = await heartbeat(harness);
        const text = await callTlon(
          harness,
          harness.tlonTool(),
          'activity mentions',
          ctx,
          'c-1',
          () => revoke(harness)
        );
        expect(text).toBe(message);
        expect(runTlonCommand).not.toHaveBeenCalled();
      }
    );

    it('rewrites to --self once the owner is reassigned between calls', async () => {
      const harness = registerEntry(OWNER);
      const ctx = await heartbeat(harness);
      harness.reloadConfig({
        channels: { tlon: { ownerDefault: true, ownerShip: '~nec' } },
      });
      await expect(
        tlonGate(harness, 'activity mentions', ctx)
      ).resolves.toEqual({ params: { command: '--self activity mentions' } });
    });

    it('does not grant again on a later preparation after an owner change', async () => {
      const harness = registerEntry(OWNER);
      const ctx = await heartbeat(harness);
      harness.reloadConfig({
        channels: { tlon: { ownerDefault: true, ownerShip: '~nec' } },
      });
      await heartbeat(harness);
      harness.reloadConfig(OWNER);
      await heartbeat(harness);
      expect(isHeartbeatOwnerReadRun(ctx, '~zod')).toBe(false);
      await expect(
        tlonGate(harness, 'activity mentions', ctx)
      ).resolves.toEqual({ params: { command: '--self activity mentions' } });
    });

    it('does not grant again on a later preparation after a non-owner demotion', async () => {
      const harness = registerEntry(OWNER);
      const ctx = await heartbeat(harness);
      inbound('user', 'run-2', HB);
      await heartbeat(harness);
      expect(isHeartbeatOwnerReadRun(ctx, '~zod')).toBe(false);
      await expect(
        tlonGate(harness, 'activity mentions', ctx)
      ).resolves.toEqual({
        block: true,
        blockReason: formatOwnerOnlyToolBlockReason('tlon'),
      });
    });

    it('changes nothing with ownerDefault off', async () => {
      const harness = registerEntry({
        channels: { tlon: { ownerDefault: false, ownerShip: '~zod' } },
      });
      const ctx = await heartbeat(harness);
      await callTlon(
        harness,
        harness.tlonTool(),
        'activity mentions',
        ctx,
        'c-1'
      );
      expect(ranArgs()).toEqual(['activity', 'mentions']);
      expect(isSealedHeartbeatRun('hb-1')).toBe(false);
      for (const [toolName, params] of [
        ['message', { action: 'send', target: '~bus', message: 'hi' }],
        ['future_tool', {}],
      ] as const) {
        await expect(
          gate(harness, toolName, params, ctx)
        ).resolves.toBeUndefined();
      }
      await expect(
        tlonGate(harness, 'posts send ~bus hi', ctx)
      ).resolves.toBeUndefined();
    });
  });
});
