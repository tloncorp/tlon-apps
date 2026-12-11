import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveAgentConfig } from 'openclaw/plugin-sdk/agent-scope-runtime';
import { defineBundledChannelEntry } from 'openclaw/plugin-sdk/channel-entry-contract';
import { type OpenClawPluginApi } from 'openclaw/plugin-sdk/core';
import type { OpenClawConfig } from 'openclaw/plugin-sdk/core';
import {
  emitDiagnosticEvent,
  onDiagnosticEvent,
  onInternalDiagnosticEvent,
} from 'openclaw/plugin-sdk/diagnostic-runtime';

import { cleanCronToolArgs } from './src/cron-tool-args.js';
import { diagnosticSummary } from './src/diagnostic-summary.js';
import { TLON_HEARTBEAT_SILENCE_CONTEXT } from './src/heartbeat-prompt.js';
import {
  isHeartbeatToolFailureWarning,
  noteAgentTurnEnd,
  noteAgentTurnStart,
} from './src/heartbeat-tool-warning.js';
import { reportMemorySampleDiagnostic } from './src/memory-sample-telemetry.js';
import { modelPrivacyNote } from './src/model-privacy-context.js';
import { registerTlonCommands } from './src/commands-registry.js';
import { notifyCampaignCronChanged } from './src/monitor/campaign/live.js';
import {
  campaignStoreForDirectory,
  setCampaignStore,
} from './src/monitor/campaign/store.js';
import { publishContextLensEvent } from './src/context-lens-events.js';
import { registerContextLensRoutes } from './src/context-lens-routes.js';
import { initContextLensShipSync } from './src/context-lens-ship-sync.js';
import { initContextLensStore } from './src/context-lens-store.js';
import { detailToolParams } from './src/context-lens-tool-params.js';
import {
  cronLensTtlMs,
  ensureBackgroundContextLensForSession,
  recordContextLensModelForSession,
  recordContextLensToolResultForSession,
  recordContextLensToolStartForSession,
  recordCronRunOutcome,
  scheduleBackgroundContextLensFinalization,
} from './src/context-lens.js';
import {
  recordTlonCronAgentContext,
  resetTlonCronObservability,
} from './src/cron-observability.js';
import {
  clearCronServiceAccessor,
  getTlonCronService,
  handleCronChangedEvent,
  setCronServiceAccessor,
} from './src/cron-telemetry.js';
import {
  CRON_ARGS_BLOCK_REASON,
  findForbiddenCronArgs,
  isCronArgsGuardEnabled,
  isCronToolName,
} from './src/cron-tool-args-guard.js';
import {
  beginCronSilenceObservation,
  peekCronSilenceOutput,
  recordCronSilenceOutput,
} from './src/cron-silence.js';
import {
  cronTestRunToolBlock,
  isCronTestSessionKey,
} from './src/cron-test-run.js';
import {
  installTlonDiagnosticSubscriptions,
  shouldInstallTlonDiagnosticSubscriptions,
} from './src/diagnostic-subscriptions.js';
import { notifyDiaryMigrationDiscovery } from './src/diary-migration-discovery.js';
import { suppressTlonFallbackNotice } from './src/fallback-notice-delivery.js';
import {
  recordSuccessfulAgentOnboardingSurface,
  suppressReplyAfterSuccessfulAgentOnboardingSurface,
} from './src/agent-task-plan-reply-delivery.js';
import {
  bindTlonServiceSetupCall,
  claimTlonChoiceCall,
  claimTlonTaskPlanCall,
  getTlonSessionRunSurface,
  getTlonSessionSurface,
  managedCronJobIdOf,
  onboardingToolBlockReason,
} from './src/onboarding-tool-boundary.js';
import { registerGatewayStatusHooks } from './src/gateway-status-registration.js';
import {
  handleGroupContextBeforePromptBuild,
  isKnownWorkspaceMainChat,
} from './src/group-context.js';
import {
  isWorkspaceMainChatLive,
  scryOwnerShipGroupsV3,
} from './src/workspace-pin-tool.js';
import {
  registerBudgetHoldHooks,
  registerBudgetRunGuard,
} from './src/cron-budget-runtime.js';
import { registerRestartCatchupHooks } from './src/restart-catchup.js';
import { createMigrateCommandHandler } from './src/migrate-command.js';
import {
  clearCronJobForSession,
  cronJobForSession,
  isMcpCallToolName,
  isMcpDescribeToolName,
  isMcpListUpstreamsToolName,
  mayCallDescribedReadOnlyMcpTool,
  mayDescribeMcpTool,
  rememberCronJobForSession,
  rememberDescribedReadOnlyMcpTool,
  rememberMcpUpstreams,
} from './src/mcp-readonly-policy.js';
import { setAgentOnboardingRunStore } from './src/monitor/agent-onboarding-run-store.js';
import {
  agentOnboardingCronChannelNest,
  agentOnboardingCronProviderIds,
  handleAgentOnboardingCronChanged,
  handleAgentOnboardingMessageSent,
  isAgentOnboardingCronJob,
} from './src/monitor/agent-onboarding.js';
import { isRouteDebugEnabled } from './src/monitor/session-routing.js';
import { setTlonRuntime } from './src/runtime.js';
import { coreMessageMedia } from './src/core-message-media.js';
import {
  NON_OWNER_MAX_IMAGE_BLOCKS,
  NON_OWNER_MAX_MEDIA_REFS,
  isNonOwnerMediaAllowed,
} from './src/non-owner-media.js';
import {
  MESSAGE_MEDIA_BLOCK_REASON,
  SEALED_HEARTBEAT_BLOCK_REASON,
  isSealedHeartbeatAllowedTool,
  normalizePolicyToolName,
  resolveOwnerOnlyToolBlock,
  sealedHeartbeatRespondBlockReason,
} from './src/owner-only-tools.js';
import { getSessionRole } from './src/session-roles.js';
import { sharedSlot } from './src/shared-state.js';
import { registerStewardAutomationReconciliationHooks } from './src/steward-automation-reconciliation.js';
import { resolveActiveHoursTimezone } from './src/nudge-decision.js';
import {
  HEARTBEAT_LEDGER_TOOL,
  HeartbeatLedgerError,
  HeartbeatLedgerInputError,
  heartbeatLedgerToolDefinition,
  recordHeartbeatLedger,
} from './src/heartbeat-ledger.js';
import {
  buildHeartbeatEvidence,
  heartbeatEvidenceVersion,
  renderHeartbeatEvidence,
} from './src/heartbeat-evidence.js';
import {
  readHeartbeatActivity,
  type ReadHeartbeatActivity,
  UNAVAILABLE_BOT_ACTIVITY,
  UNAVAILABLE_OWNER_ACTIVITY,
} from './src/heartbeat-activity.js';
import { accumulateHeartbeatUsage } from './src/heartbeat-run.js';
import {
  decideHeartbeatSkip,
  getHeartbeatLastRun,
  getHeartbeatTick,
  heartbeatFilesKey,
  type HeartbeatLastRun,
  type HeartbeatSkipBlock,
  heartbeatSkipRequested,
  type HeartbeatTick,
  isPlainHeartbeatTick,
  noteHeartbeatTick,
  readHeartbeatOwnerMessageAt,
  setHeartbeatLastRun,
  takeHeartbeatTick,
} from './src/heartbeat-skip.js';
import { normalizeShip, parseTlonTarget } from './src/targets.js';
import {
  configuredTlonShipHosts,
  resolveTlonAppBrowserBlock,
} from './src/tlon-app-browser-gate.js';
import {
  type TlonDiagnosticLogAttributes,
  type TlonSessionDiagnosticReportInput,
  formatTlonTelemetryErrorText,
  recordCronRunAttribution,
  recordToolCall,
  reportHarnessDebug,
  reportHarnessError,
  reportHeartbeatMessageSent,
  reportHeartbeatRun,
  reportHeartbeatRunEnded,
  reportHeartbeatRunSkipped,
  reportPluginError,
  reportOutboundRoute,
  reportSessionDiagnostic,
  reportSessionLifecycle,
  reportSessionTurnCreated,
  reportTelemetryError,
} from './src/telemetry.js';
import { resolveTlonBinary } from './src/tlon-binary.js';
import { registerWalletHandoffs } from './src/wallet-handoffs.js';
import {
  callBrowserMcpTool,
  runBrowserSessionHandoff,
} from './src/browser-session-handoff.js';
import {
  BROWSER_LOGIN_MCP_USE_REASON,
  BROWSER_LOGIN_TOOL,
  browserLoginToolDefinition,
  createBrowserLoginApprovalExecutor,
  isDirectBrowserLoginUse,
} from './src/browser-login-approval.js';
import {
  registerBrowserHandoffResults,
  browserToolSessionId,
} from './src/browser-handoff-results.js';
import {
  resolveBrowserHandoffAccount,
  resolveExecutionBotShip,
  runTlonCommand,
} from './src/tlon-command-runner.js';
import {
  createTlonToolExecutor,
  type TlonToolExecutorDeps,
  formatTlonToolDescription,
  findTlonSubcommandIndex,
  isHeartbeatOwnerRead,
  isSealedHeartbeatTlonCall,
  OWNER_CONFIG_CHANGED_MESSAGE,
  resolveTlonActingIdentity,
  summarizeTlonCommand,
} from './src/tlon-tool-command.js';
import {
  recordTlonCallApproval,
  takeTlonCallApproval,
} from './src/tlon-call-approvals.js';
import { buildTlonToolDiagnosticRecord } from './src/tlon-tool-diagnostics.js';
import {
  setWorkspaceProposalStore,
  setWorkspaceTlonRunner,
  workspaceCreateToolMetadata,
} from './src/workspace-plan-tool.js';

/** The approval key for a workspace create's tlon commands. */
const WORKSPACE_CREATE_APPROVAL = 'tlon_workspace_create';
import {
  getHeartbeatLedgerRun,
  getHeartbeatRunObservation,
  getLatestHeartbeatRunId,
  getRecordedRunRole,
  getRunAccountId,
  isHeartbeatOwnerReadRun,
  isSealedHeartbeatRun,
  markHeartbeatRun,
  noteCrossSessionSend,
  observeRun,
  resolveTurnIdentity,
  sealHeartbeatRun,
} from './src/turn-identity.js';
import {
  formatToolTraceEvent,
  liveToolTraceContentsEnabled,
  shouldLogAfterToolTrace,
} from './src/tool-trace.js';
import {
  beginTlonTurnSilenceObservation,
  recordTlonTurnSilenceOutput,
  recordActiveTlonTurnToolCall,
  recordTlonAgentRunTrace,
} from './src/turn-recorder.js';
import { resolveTlonAccount } from './src/types.js';
import { handleWorkspaceBeforePromptBuild } from './src/workspace-instructions.js';
import {
  formatTlonVersionIdentity,
  resolveTlonSkillVersion,
  setTlonSkillVersionResolver,
} from './src/version.js';

export { tlonPlugin } from './src/channel.js';
export { setTlonRuntime } from './src/runtime.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

function readToolCallId(event: unknown): string | undefined {
  if (!event || typeof event !== 'object') {
    return undefined;
  }
  const value =
    (
      event as {
        toolCallId?: unknown;
        callId?: unknown;
        id?: unknown;
      }
    ).toolCallId ??
    (event as { callId?: unknown }).callId ??
    (event as { id?: unknown }).id;
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}
const require = createRequire(import.meta.url);

function summarizeToolParams(params: unknown): string | undefined {
  if (params === null || params === undefined) {
    return undefined;
  }
  if (Array.isArray(params)) {
    return `${params.length} array item${params.length === 1 ? '' : 's'}`;
  }
  if (typeof params === 'object') {
    const keys = Object.keys(params);
    if (!keys.length) {
      return 'empty object';
    }
    const shown = keys.slice(0, 4).join(', ');
    const suffix = keys.length > 4 ? ` +${keys.length - 4}` : '';
    return `${keys.length} key${keys.length === 1 ? '' : 's'}: ${shown}${suffix}`;
  }
  return typeof params;
}

function firstLine(value: string): string {
  return value.trim().split(/\r?\n/)[0]?.trim() || 'unknown';
}

function summarizeError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  return firstLine(message).slice(0, 180);
}

async function readTlonSkillVersion(binary: string): Promise<string> {
  try {
    return firstLine(
      await runTlonCommand(binary, ['--version'], undefined, {
        timeoutMs: 5_000,
      })
    );
  } catch (error) {
    return `unavailable (${summarizeError(error)})`;
  }
}

function isTlonSessionDiagnosticEvent(event: {
  type: string;
}): event is TlonSessionDiagnosticReportInput {
  return (
    event.type === 'session.stalled' ||
    event.type === 'session.stuck' ||
    event.type === 'session.recovery.requested' ||
    event.type === 'session.recovery.completed'
  );
}

type DiagnosticCandidate = Record<string, unknown> & { type?: unknown };

function stringField(event: DiagnosticCandidate, key: string): string | null {
  const value = event[key];
  return typeof value === 'string' && value.trim() ? value : null;
}

function numberField(event: DiagnosticCandidate, key: string): number | null {
  const value = event[key];
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function objectField(
  event: DiagnosticCandidate,
  key: string
): Record<string, unknown> | null {
  const value = event[key];
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return null;
  }
  return value as Record<string, unknown>;
}

function diagnosticLogAttributes(
  event: DiagnosticCandidate
): TlonDiagnosticLogAttributes | null {
  const attributes = objectField(event, 'attributes');
  if (!attributes) {
    return null;
  }

  const normalized = Object.create(null) as TlonDiagnosticLogAttributes;
  for (const [key, value] of Object.entries(attributes)) {
    if (typeof value === 'string') {
      normalized[key] = value;
      continue;
    }
    if (typeof value === 'boolean') {
      normalized[key] = value;
      continue;
    }
    if (typeof value === 'number' && Number.isFinite(value)) {
      normalized[key] = value;
    }
  }

  return Object.keys(normalized).length > 0 ? normalized : null;
}

function stringAttribute(
  attributes: TlonDiagnosticLogAttributes | null,
  key: string
): string | null {
  const value = attributes?.[key];
  return typeof value === 'string' && value.trim() ? value : null;
}

function numberAttribute(
  attributes: TlonDiagnosticLogAttributes | null,
  key: string
): number | null {
  const value = attributes?.[key];
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function diagnosticErrorText(event: DiagnosticCandidate): string | null {
  return stringField(event, 'error') ?? stringField(event, 'message');
}

function stringListField(event: DiagnosticCandidate, key: string): string[] {
  const value = event[key];
  if (!Array.isArray(value)) {
    return [];
  }
  return value
    .map((entry) => (typeof entry === 'string' ? entry.trim() : ''))
    .filter(Boolean);
}

const HARNESS_DEBUG_EVENT_TYPES = new Set([
  'session.turn.created',
  'run.started',
  'run.completed',
  'context.assembled',
  'model.call.started',
  'model.call.completed',
  'model.call.error',
  'harness.run.started',
  'harness.run.completed',
  'harness.run.error',
  'tool.execution.started',
  'tool.execution.completed',
  'tool.execution.error',
  'tool.execution.blocked',
]);

const HARNESS_DEBUG_LOG_PATTERNS = [
  '[context-engine]',
  '[lcm]',
  '[trace:embedded-run]',
  'context engine',
  'lossless-claw',
];

function debugEventKind(type: string): string {
  if (type === 'session.turn.created') {
    return 'turn';
  }
  if (type === 'context.assembled') {
    return 'context';
  }
  if (type.startsWith('model.call.')) {
    return 'model';
  }
  if (type.startsWith('harness.run.')) {
    return 'harness';
  }
  if (type.startsWith('tool.execution.')) {
    return 'tool';
  }
  if (type.startsWith('run.')) {
    return 'run';
  }
  if (type === 'log.record') {
    return 'log';
  }
  return 'diagnostic';
}

function isContextEngineDebugMessage(message: string | null): boolean {
  const normalized = message?.toLowerCase() ?? '';
  return HARNESS_DEBUG_LOG_PATTERNS.some((pattern) =>
    normalized.includes(pattern)
  );
}

function extractContextEngineTaskId(message: string | null): string | null {
  return extractDiagnosticKeyValue(message, 'taskId');
}

function extractDiagnosticKeyValue(
  message: string | null,
  key: string
): string | null {
  if (!message) {
    return null;
  }
  return new RegExp(`\\b${key}=([^\\s]+)`).exec(message)?.[1] ?? null;
}

function extractDiagnosticSessionKey(message: string | null): string | null {
  if (!message) {
    return null;
  }
  return /\bsessionKey=([^\s]+)/.exec(message)?.[1] ?? null;
}

function shouldReportHarnessDebug(event: DiagnosticCandidate, type: string) {
  if (HARNESS_DEBUG_EVENT_TYPES.has(type)) {
    return true;
  }
  if (type !== 'log.record') {
    return false;
  }

  const message = stringField(event, 'message');
  if (isContextEngineDebugMessage(message)) {
    return true;
  }

  const level = stringField(event, 'level')?.toLowerCase();
  const attributes = diagnosticLogAttributes(event);
  return (
    Boolean(
      stringField(event, 'sessionKey') ??
      stringAttribute(attributes, 'sessionKey')
    ) &&
    (level === 'warn' || level === 'warning' || level === 'error')
  );
}

function reportHarnessDebugDiagnostic(
  event: DiagnosticCandidate,
  type: string
) {
  if (!shouldReportHarnessDebug(event, type)) {
    return;
  }

  const message = stringField(event, 'message');
  const attributes = diagnosticLogAttributes(event);
  const code = objectField(event, 'code');
  const codeFunctionName =
    typeof code?.functionName === 'string' && code.functionName.trim()
      ? code.functionName
      : null;
  const codeLine =
    typeof code?.line === 'number' && Number.isFinite(code.line)
      ? code.line
      : null;
  const isContextEngineEvent = isContextEngineDebugMessage(message);
  const contextEngineTaskId =
    stringField(event, 'contextEngineTaskId') ??
    stringAttribute(attributes, 'contextEngineTaskId') ??
    stringAttribute(attributes, 'taskId') ??
    extractContextEngineTaskId(message);
  const contextEngineOperation =
    stringField(event, 'contextEngineOperation') ??
    stringAttribute(attributes, 'contextEngineOperation') ??
    stringAttribute(attributes, 'operation') ??
    extractDiagnosticKeyValue(message, 'operation');
  const contextEngineLane =
    stringField(event, 'contextEngineLane') ??
    stringAttribute(attributes, 'contextEngineLane') ??
    stringAttribute(attributes, 'lane') ??
    extractDiagnosticKeyValue(message, 'lane');
  reportHarnessDebug({
    harnessEventType: type,
    debugEventKind: debugEventKind(type),
    sessionKey:
      stringField(event, 'sessionKey') ??
      stringAttribute(attributes, 'sessionKey') ??
      extractDiagnosticSessionKey(message),
    sessionId:
      stringField(event, 'sessionId') ??
      stringAttribute(attributes, 'sessionId'),
    runId: stringField(event, 'runId') ?? stringAttribute(attributes, 'runId'),
    agentId:
      stringField(event, 'agentId') ?? stringAttribute(attributes, 'agentId'),
    provider:
      stringField(event, 'provider') ?? stringAttribute(attributes, 'provider'),
    model: stringField(event, 'model') ?? stringAttribute(attributes, 'model'),
    phase: stringField(event, 'phase') ?? stringAttribute(attributes, 'phase'),
    outcome:
      stringField(event, 'outcome') ?? stringAttribute(attributes, 'outcome'),
    durationMs:
      numberField(event, 'durationMs') ??
      numberAttribute(attributes, 'durationMs'),
    toolName:
      stringField(event, 'toolName') ?? stringAttribute(attributes, 'toolName'),
    toolCallId:
      stringField(event, 'toolCallId') ??
      stringAttribute(attributes, 'toolCallId'),
    toolSource:
      stringField(event, 'toolSource') ??
      stringAttribute(attributes, 'toolSource'),
    toolOwner:
      stringField(event, 'toolOwner') ??
      stringAttribute(attributes, 'toolOwner'),
    pluginId:
      stringField(event, 'pluginId') ?? stringAttribute(attributes, 'pluginId'),
    harnessId:
      stringField(event, 'harnessId') ??
      stringAttribute(attributes, 'harnessId'),
    modelCallId:
      stringField(event, 'modelCallId') ??
      stringField(event, 'callId') ??
      stringAttribute(attributes, 'modelCallId') ??
      stringAttribute(attributes, 'callId'),
    modelApi:
      stringField(event, 'modelApi') ?? stringAttribute(attributes, 'modelApi'),
    modelTransport:
      stringField(event, 'modelTransport') ??
      stringAttribute(attributes, 'modelTransport'),
    requestPayloadBytes:
      numberField(event, 'requestPayloadBytes') ??
      numberAttribute(attributes, 'requestPayloadBytes'),
    responseStreamBytes:
      numberField(event, 'responseStreamBytes') ??
      numberAttribute(attributes, 'responseStreamBytes'),
    timeToFirstByteMs:
      numberField(event, 'timeToFirstByteMs') ??
      numberAttribute(attributes, 'timeToFirstByteMs'),
    logLevel: stringField(event, 'level'),
    loggerName: stringField(event, 'loggerName'),
    codeFunctionName,
    codeLine,
    logAttributes: attributes,
    message,
    contextEngineEvent: isContextEngineEvent ? type : null,
    contextEngineTaskId,
    contextEngineOperation,
    contextEngineLane,
    errorName:
      stringField(event, 'errorName') ??
      stringAttribute(attributes, 'errorName'),
    errorCode:
      stringField(event, 'errorCode') ??
      stringAttribute(attributes, 'errorCode'),
    messageCount:
      numberField(event, 'messageCount') ??
      numberAttribute(attributes, 'messageCount'),
    historyTextChars:
      numberField(event, 'historyTextChars') ??
      numberAttribute(attributes, 'historyTextChars'),
    historyImageBlocks:
      numberField(event, 'historyImageBlocks') ??
      numberAttribute(attributes, 'historyImageBlocks'),
    maxMessageTextChars:
      numberField(event, 'maxMessageTextChars') ??
      numberAttribute(attributes, 'maxMessageTextChars'),
    systemPromptChars:
      numberField(event, 'systemPromptChars') ??
      numberAttribute(attributes, 'systemPromptChars'),
    promptChars:
      numberField(event, 'promptChars') ??
      numberAttribute(attributes, 'promptChars'),
    promptImages:
      numberField(event, 'promptImages') ??
      numberAttribute(attributes, 'promptImages'),
    contextTokenBudget:
      numberField(event, 'contextTokenBudget') ??
      numberAttribute(attributes, 'contextTokenBudget'),
    reserveTokens:
      numberField(event, 'reserveTokens') ??
      numberAttribute(attributes, 'reserveTokens'),
    contextChannel:
      stringField(event, 'contextChannel') ??
      stringField(event, 'channel') ??
      stringAttribute(attributes, 'contextChannel') ??
      stringAttribute(attributes, 'channel'),
    contextTrigger:
      stringField(event, 'contextTrigger') ??
      stringField(event, 'trigger') ??
      stringAttribute(attributes, 'contextTrigger') ??
      stringAttribute(attributes, 'trigger'),
  });
}

export function reportHarnessDiagnostic(event: DiagnosticCandidate): void {
  const type = stringField(event, 'type');
  if (!type) {
    return;
  }

  if (type === 'session.turn.created') {
    reportSessionTurnCreated({
      type,
      sessionKey: stringField(event, 'sessionKey'),
      sessionId: stringField(event, 'sessionId'),
      runId: stringField(event, 'runId'),
      agentId: stringField(event, 'agentId'),
    });
    reportHarnessDebugDiagnostic(event, type);
    return;
  }

  reportHarnessDebugDiagnostic(event, type);

  const common = {
    harnessEventType: type,
    sessionKey: stringField(event, 'sessionKey'),
    sessionId: stringField(event, 'sessionId'),
    runId: stringField(event, 'runId'),
    agentId: stringField(event, 'agentId'),
    provider: stringField(event, 'provider'),
    model: stringField(event, 'model'),
    phase: stringField(event, 'phase'),
    outcome: stringField(event, 'outcome'),
    errorCategory: stringField(event, 'errorCategory'),
    failureKind: stringField(event, 'failureKind'),
    durationMs: numberField(event, 'durationMs'),
    errorText: diagnosticErrorText(event),
  };

  switch (type) {
    case 'harness.run.error':
      reportHarnessError({
        ...common,
        errorScope: 'harness',
      });
      return;
    case 'harness.run.completed':
      if (common.outcome === 'completed') {
        return;
      }
      reportHarnessError({
        ...common,
        errorScope: 'harness',
      });
      return;
    case 'model.call.error':
      reportHarnessError({
        ...common,
        errorScope: 'model',
      });
      return;
    case 'model.failover': {
      const reason = stringField(event, 'reason');
      const fromProvider = stringField(event, 'fromProvider');
      const fromModel = stringField(event, 'fromModel');
      const toProvider = stringField(event, 'toProvider');
      const toModel = stringField(event, 'toModel');
      reportHarnessError({
        ...common,
        errorScope: 'model',
        provider: fromProvider,
        model: fromModel,
        phase: stringField(event, 'lane'),
        outcome: 'failover',
        errorCategory: 'model_failover',
        failureKind: reason,
        errorText: diagnosticSummary([
          ['fromProvider', fromProvider],
          ['fromModel', fromModel],
          ['toProvider', toProvider],
          ['toModel', toModel],
          ['reason', reason],
          ['cascadeDepth', numberField(event, 'cascadeDepth')],
        ]),
      });
      return;
    }
    case 'tool.execution.error':
      reportHarnessError({
        ...common,
        errorScope: 'tool',
        toolName: stringField(event, 'toolName'),
      });
      return;
    case 'tool.execution.blocked': {
      const deniedReason = stringField(event, 'deniedReason');
      const reason = stringField(event, 'reason');
      reportHarnessError({
        ...common,
        errorScope: 'tool',
        toolName: stringField(event, 'toolName'),
        phase: stringField(event, 'toolSource'),
        outcome: 'blocked',
        errorCategory: 'tool_blocked',
        failureKind: deniedReason,
        errorText: reason ?? deniedReason,
      });
      return;
    }
    case 'tool.loop': {
      const level = stringField(event, 'level');
      const action = stringField(event, 'action');
      if (level !== 'critical' && action !== 'block') {
        return;
      }
      reportHarnessError({
        ...common,
        errorScope: 'tool',
        toolName: stringField(event, 'toolName'),
        phase: level,
        outcome: action,
        errorCategory: 'tool_loop',
        failureKind: stringField(event, 'detector'),
        errorText:
          stringField(event, 'message') ??
          diagnosticSummary([
            ['level', level],
            ['action', action],
            ['detector', stringField(event, 'detector')],
            ['count', numberField(event, 'count')],
          ]),
      });
      return;
    }
    case 'run.completed':
      if (common.outcome === 'completed') {
        return;
      }
      reportHarnessError({
        ...common,
        errorScope: 'run',
      });
      return;
    case 'message.delivery.error':
      reportHarnessError({
        ...common,
        errorScope: 'message_delivery',
        phase: stringField(event, 'deliveryKind'),
      });
      return;
    case 'message.dispatch.completed':
      if (common.outcome !== 'error') {
        return;
      }
      reportHarnessError({
        ...common,
        errorScope: 'message_dispatch',
        phase: stringField(event, 'source'),
      });
      return;
    case 'message.processed':
      if (common.outcome !== 'error') {
        return;
      }
      reportHarnessError({
        ...common,
        errorScope: 'message_processing',
        phase: stringField(event, 'channel'),
      });
      return;
    case 'diagnostic.async_queue.dropped':
      reportHarnessError({
        ...common,
        errorScope: 'diagnostics',
        outcome: 'dropped',
        errorCategory: 'diagnostic_async_queue_dropped',
        failureKind: 'queue_full',
        errorText: diagnosticSummary([
          ['droppedEvents', numberField(event, 'droppedEvents')],
          ['droppedTrustedEvents', numberField(event, 'droppedTrustedEvents')],
          [
            'droppedUntrustedEvents',
            numberField(event, 'droppedUntrustedEvents'),
          ],
          ['queueLength', numberField(event, 'queueLength')],
          ['maxQueueLength', numberField(event, 'maxQueueLength')],
        ]),
      });
      return;
    case 'diagnostic.liveness.warning': {
      const reasons = stringListField(event, 'reasons');
      reportHarnessError({
        ...common,
        errorScope: 'runtime',
        phase: stringField(event, 'phase'),
        outcome: 'warning',
        errorCategory: 'liveness_warning',
        failureKind: reasons.join(',') || null,
        durationMs: numberField(event, 'intervalMs'),
        errorText: diagnosticSummary([
          ['reasons', reasons.join(',')],
          ['eventLoopDelayP99Ms', numberField(event, 'eventLoopDelayP99Ms')],
          ['eventLoopDelayMaxMs', numberField(event, 'eventLoopDelayMaxMs')],
          ['cpuCoreRatio', numberField(event, 'cpuCoreRatio')],
          ['active', numberField(event, 'active')],
          ['waiting', numberField(event, 'waiting')],
          ['queued', numberField(event, 'queued')],
        ]),
      });
      return;
    }
    case 'diagnostic.memory.pressure': {
      const level = stringField(event, 'level');
      if (level !== 'critical') {
        return;
      }
      const memory = event.memory as Record<string, unknown> | undefined;
      const memoryNumber = (key: string) => {
        const value = memory?.[key];
        return typeof value === 'number' && Number.isFinite(value)
          ? value
          : null;
      };
      reportHarnessError({
        ...common,
        errorScope: 'runtime',
        outcome: level,
        errorCategory: 'memory_pressure',
        failureKind: stringField(event, 'reason'),
        durationMs: numberField(event, 'windowMs'),
        errorText: diagnosticSummary([
          ['level', level],
          ['reason', stringField(event, 'reason')],
          ['rssBytes', memoryNumber('rssBytes')],
          ['heapUsedBytes', memoryNumber('heapUsedBytes')],
          ['thresholdBytes', numberField(event, 'thresholdBytes')],
          ['rssGrowthBytes', numberField(event, 'rssGrowthBytes')],
        ]),
      });
      return;
    }
    case 'diagnostic.memory.sample':
      reportMemorySampleDiagnostic(event);
      return;
    case 'payload.large':
      if (stringField(event, 'action') !== 'rejected') {
        return;
      }
      reportHarnessError({
        ...common,
        errorScope: 'payload',
        phase: stringField(event, 'surface'),
        outcome: 'rejected',
        errorCategory: 'payload_large',
        failureKind: stringField(event, 'reason'),
        errorText: diagnosticSummary([
          ['surface', stringField(event, 'surface')],
          ['channel', stringField(event, 'channel')],
          ['pluginId', stringField(event, 'pluginId')],
          ['bytes', numberField(event, 'bytes')],
          ['limitBytes', numberField(event, 'limitBytes')],
          ['count', numberField(event, 'count')],
          ['reason', stringField(event, 'reason')],
        ]),
      });
      return;
  }
}

function heartbeatTimezone(cfg: OpenClawConfig): string {
  return resolveActiveHoursTimezone(
    cfg,
    cfg.agents?.defaults?.heartbeat?.activeHours?.timezone
  );
}

function safeTelemetryObserver(params: {
  logger: { warn: (message: string) => void };
  telemetrySource: string;
  sourceEventName?: string | null;
  sessionKey?: string | null;
  sessionId?: string | null;
  runId?: string | null;
  agentId?: string | null;
  run: () => void;
}): void {
  try {
    params.run();
  } catch (error) {
    params.logger.warn(
      `[tlon] Telemetry observer failed (${params.telemetrySource}${params.sourceEventName ? `:${params.sourceEventName}` : ''}): ${String(error)}`
    );
    try {
      reportTelemetryError({
        telemetrySource: params.telemetrySource,
        sourceEventName: params.sourceEventName,
        sessionKey: params.sessionKey,
        sessionId: params.sessionId,
        runId: params.runId,
        agentId: params.agentId,
        errorKind: error instanceof Error ? error.name : typeof error,
        errorText: formatTlonTelemetryErrorText(error),
      });
    } catch (reportError) {
      params.logger.warn(
        `[tlon] Telemetry error reporting failed: ${String(reportError)}`
      );
    }
  }
}

function installTelemetryDiagnosticObservers(
  api: OpenClawPluginApi
): () => void {
  return installTlonDiagnosticSubscriptions(() => {
    const unsubscribeDiagnosticEvents = onDiagnosticEvent((event) => {
      const candidate = event as unknown as { type: string };
      safeTelemetryObserver({
        logger: api.logger,
        telemetrySource: 'diagnostic_session',
        sourceEventName: candidate.type,
        sessionKey: (candidate as { sessionKey?: string }).sessionKey,
        sessionId: (candidate as { sessionId?: string }).sessionId,
        run: () => {
          if (isTlonSessionDiagnosticEvent(candidate)) {
            reportSessionDiagnostic(candidate);
          }
        },
      });
    });
    const unsubscribeInternalDiagnosticEvents = onInternalDiagnosticEvent(
      (event) => {
        const candidate = event as DiagnosticCandidate;
        safeTelemetryObserver({
          logger: api.logger,
          telemetrySource: 'diagnostic_internal',
          sourceEventName: stringField(candidate, 'type'),
          sessionKey: stringField(candidate, 'sessionKey'),
          sessionId: stringField(candidate, 'sessionId'),
          runId: stringField(candidate, 'runId'),
          agentId: stringField(candidate, 'agentId'),
          run: () => reportHarnessDiagnostic(candidate),
        });
      }
    );

    return () => {
      unsubscribeDiagnosticEvents();
      unsubscribeInternalDiagnosticEvents();
    };
  });
}

// ── Agent-turn hooks ───────────────────────────────────────────────────
// Hook dispatch inside an agent turn consults the turn's plugin registry.
// On OpenClaw 2026.9.33 a gateway-hosted turn normally borrows the gateway's
// own instance of this plugin and runs its full-mode registrations. When the
// gateway lacks the plugin or configures it differently, or there is no
// unambiguous gateway owner, the turn instead loads a separate instance in
// "discovery" registration mode, where the bundled channel entry helper skips
// registerFull and only calls registerCapabilities. Hooks that must observe
// or gate anything during a turn — tool calls, cron attribution, session
// lifecycle, and the outbound sends a turn makes through the message tool or
// streamed reply — are therefore registered from registerCapabilities, which
// both paths run (full mode calls it after registerFull). Registering them
// only in registerFull left them invisible to every turn on 2026.9.4, which
// always used a separate discovery registry (the owner-only tool gate was
// silently inert there for exactly this reason). Gateway-lifetime hooks
// (gateway_start/stop, cron_changed) stay in registerFull with the state they
// manage.
//
// The hooks read the state registerFull computed at gateway boot through
// agentTurnHookDepsSlot, a shared-state slot keyed on globalThis. A separately
// loaded instance is a fresh module evaluation where registerFull never ran,
// so a plain module-level variable would be empty there; the slot is shared
// by every instance in the process, so a discovery-mode turn in the gateway
// process still sees the gateway's deps — including onCronAgentHook, whose
// cron attribution the onboarding cron's MCP restriction depends on. The
// closure stays bound to the gateway instance's registerFull scope, which is
// where the cron telemetry it records is read. Only a process where no full
// registration ran (CLI inspection, doctor) finds the slot empty: the
// owner-only gate still applies, the cron args guard reads its env flag, and
// the lens, trace, and cron-attribution extras are skipped.
type AgentTurnHookDeps = {
  contextLensEnabled: boolean;
  logToolTraceContents: boolean;
  // Read once per registerFull pass; a hot reload that skips registerFull
  // keeps the value the gateway started with.
  cronArgsGuardEnabled: boolean;
  onCronAgentHook: (ctx: {
    sessionId?: string;
    sessionKey?: string;
    trigger?: string;
    jobId?: string;
    runId?: string;
  }) => Promise<void>;
  // The before_tool_call gate and the tlon executor (registered in
  // registerFull) must decide owner-default calls with the same predicates:
  // the gate records an approval the executor re-checks before the CLI runs.
  liveAccount: () => LiveTlonOwner;
  isOwnerRun: OwnerRunCheck;
  readHeartbeatActivity: ReadHeartbeatActivity;
  browserHandoffs: ReturnType<typeof registerBrowserHandoffResults>;
  walletHandoffs: ReturnType<typeof registerWalletHandoffs>;
};

const agentTurnHookDepsSlot = sharedSlot<AgentTurnHookDeps>(
  'agentTurnHooks.deps'
);

type LiveTlonOwner = { ownerDefault: boolean; ownerShip: string | undefined };
type OwnerRunCheck = (
  run: { runId?: string; sessionKey?: string },
  ownerShip: string | undefined
) => boolean;

// The staged-rollout flag and the owner ship are read from the live runtime
// config, not the registration snapshot: a channels.tlon reload restarts
// monitors (which then authorize the new owner) without re-running
// registerFull, and an operator rollback or owner change must take effect
// without a gateway restart. The bot's own credentials stay as registered.
// `ownerDefault` is the effective flag: on only with an owner to act as. Set
// without an owner, every command runs as the bot, exactly as with the flag
// off, and the tool says so.
function createLiveTlonOwnerReader(
  api: OpenClawPluginApi
): () => LiveTlonOwner {
  let warnedOwnerlessDefault = false;
  return () => {
    const live = resolveTlonAccount(
      api.runtime.config.current() as OpenClawConfig
    );
    const ownerShip = normalizeShip(live.ownerShip ?? '') || undefined;
    const ownerless = live.ownerDefault && !ownerShip;
    if (ownerless && !warnedOwnerlessDefault) {
      api.logger.warn(
        '[tlon] ownerDefault is enabled but no ownerShip is configured; commands run as the bot.'
      );
    }
    warnedOwnerlessDefault = ownerless;
    return { ownerDefault: live.ownerDefault && !ownerless, ownerShip };
  };
}

// Whether the gate lets a run's tlon calls act as the owner. The executor
// re-checks the same predicate just before the CLI runs.
function createOwnerRunCheck(accountId: string): OwnerRunCheck {
  return (run, ownerShip) =>
    resolveTurnIdentity({
      runId: run.runId,
      sessionKey: run.sessionKey,
      ownerShip,
    }) === 'owner' &&
    // The tool acts with this account's owner; a run answering a message on
    // another account must not borrow it.
    (getRunAccountId(run.runId) ?? accountId) === accountId;
}

function resolveAgentTurnHookDeps(): Pick<
  AgentTurnHookDeps,
  'contextLensEnabled' | 'logToolTraceContents' | 'cronArgsGuardEnabled'
> {
  const agentTurnHookDeps = agentTurnHookDepsSlot.get();
  return {
    contextLensEnabled: agentTurnHookDeps?.contextLensEnabled ?? false,
    logToolTraceContents: agentTurnHookDeps?.logToolTraceContents ?? false,
    // A gate, not an extra: without gateway-boot state, read it directly.
    cronArgsGuardEnabled:
      agentTurnHookDeps?.cronArgsGuardEnabled ?? isCronArgsGuardEnabled(),
  };
}

function recordBlockedToolCallInLens(
  contextLensEnabled: boolean,
  sessionKey: string | null | undefined,
  toolName: string,
  reason: string | undefined,
  toolCallId: string | undefined
): void {
  if (!contextLensEnabled) {
    return;
  }
  const blockedLens = recordContextLensToolResultForSession(
    sessionKey,
    toolName,
    {
      error: reason,
      status: 'blocked',
      toolCallId,
    }
  );
  if (!blockedLens) {
    return;
  }
  publishContextLensEvent('tool_result', blockedLens, {
    toolName,
    ...(toolCallId ? { toolCallId } : {}),
    toolPhase: 'blocked',
    toolCallCount: blockedLens.tools.callCount,
  });
  scheduleBackgroundContextLensFinalization(sessionKey, (finalLens) => {
    publishContextLensEvent('final', finalLens);
  });
}

let warnedCoreMessageTextUnavailable = false;

/**
 * Whether core would deliver media from a non-owner `message` call's body
 * that the non-owner media rule refuses (anything but a public https URL),
 * or more attachments or image blocks than a non-owner call may carry.
 * Fails closed: if core's functions cannot be loaded or throw, the call is
 * treated as carrying refused media, and the first such failure in the
 * process is logged so a core upgrade that moves them is visible.
 */
async function nonOwnerMessageYieldsRefusedMedia(
  params: Record<string, unknown>,
  cfg: OpenClawConfig | undefined,
  logger: { warn: (message: string) => void }
): Promise<boolean> {
  try {
    const { media, downloads, imageBlocks } = await coreMessageMedia(params);
    return (
      downloads > NON_OWNER_MAX_MEDIA_REFS ||
      imageBlocks > NON_OWNER_MAX_IMAGE_BLOCKS ||
      media.some((ref) => !isNonOwnerMediaAllowed(ref, { cfg }))
    );
  } catch (error) {
    if (!warnedCoreMessageTextUnavailable) {
      warnedCoreMessageTextUnavailable = true;
      const detail = error instanceof Error ? error.message : String(error);
      logger.warn(
        `[tlon] ${detail}; non-owner message bodies are blocked until the plugin is updated for this core version`
      );
    }
    return true;
  }
}

export function registerAgentTurnHooks(api: OpenClawPluginApi): void {
  // The gateway's owner checks when a full registration ran in this process;
  // otherwise the same checks against this registration's live config.
  const fallbackLiveAccount = createLiveTlonOwnerReader(api);
  const resolveOwnerDeps = (): Pick<
    AgentTurnHookDeps,
    'liveAccount' | 'isOwnerRun'
  > =>
    agentTurnHookDepsSlot.get() ?? {
      liveAccount: fallbackLiveAccount,
      isOwnerRun: createOwnerRunCheck(
        resolveTlonAccount(api.runtime.config.current() as OpenClawConfig)
          .accountId
      ),
    };
  const liveOwnerShip = () => resolveOwnerDeps().liveAccount().ownerShip;

  // Tool access control: block sensitive tools for non-owners
  api.on('before_tool_call', async (event, ctx) => {
    const { contextLensEnabled, logToolTraceContents, cronArgsGuardEnabled } =
      resolveAgentTurnHookDeps();
    const { liveAccount, isOwnerRun } = resolveOwnerDeps();
    // One read of the live config per call: the decision below and the
    // approval handed to the executor use the same snapshot.
    const live = liveAccount();
    // Record the run before any decision below can return, vetoes included.
    observeRun({
      runId: ctx.runId,
      sessionKey: ctx.sessionKey,
      ownerShip: live.ownerShip,
    });
    const toolCallId = readToolCallId(event);
    if (normalizePolicyToolName(event.toolName) === HEARTBEAT_LEDGER_TOOL) {
      const runId = ctx.runId?.trim();
      if (!toolCallId || !runId || !getHeartbeatLedgerRun(runId)) {
        return {
          block: true,
          blockReason: 'The ledger tool requires a scheduled heartbeat run.',
        };
      }
      recordTlonCallApproval(toolCallId, HEARTBEAT_LEDGER_TOOL, {
        ...live,
        heartbeatLedgerRun: { runId, sessionKey: ctx.sessionKey },
      });
      return;
    }
    // What the model meant, without the schema placeholders it fills in.
    const cronParams = isCronToolName(event.toolName)
      ? cleanCronToolArgs(event.params)
      : undefined;
    const allowed = () => (cronParams ? { params: cronParams } : undefined);
    // A heartbeat run that read the owner's data keeps only the tools in
    // SEALED_HEARTBEAT_ALLOWED_TOOLS, `tlon` only for reads, and
    // heartbeat_respond only without the fields core always persists.
    const sealedRun = isSealedHeartbeatRun(ctx.runId);
    const sealedToolReason =
      sealedRun &&
      !(
        isSealedHeartbeatAllowedTool(event.toolName) &&
        (normalizePolicyToolName(event.toolName) !== 'tlon' ||
          (typeof event.params.command === 'string' &&
            isSealedHeartbeatTlonCall(event.params.command)))
      )
        ? SEALED_HEARTBEAT_BLOCK_REASON
        : undefined;
    const sealedHeartbeatReason =
      sealedToolReason ??
      (sealedRun &&
      normalizePolicyToolName(event.toolName) === 'heartbeat_respond'
        ? sealedHeartbeatRespondBlockReason(event.params)
        : undefined);
    const blocksSealedHeartbeat = sealedHeartbeatReason !== undefined;
    const runSurface = getTlonSessionRunSurface(ctx.runId);
    // A seen run keeps the role recorded at its first sight (the answered
    // message's sender, else the session's role then); only a call with no
    // runId reads the session's current role.
    const recordedRole = getRecordedRunRole(ctx.runId);
    const role =
      recordedRole !== undefined
        ? (recordedRole ?? undefined)
        : (runSurface?.senderRole ?? getSessionRole(ctx.sessionKey ?? ''));
    // Only `message` consults the config (the non-owner media rule's ship
    // hosts). Compared by policy name, so a Codex-namespaced `message`
    // (`openclawmessage`) gets the same config and body checks.
    const policyToolName = normalizePolicyToolName(event.toolName);
    const liveConfig =
      policyToolName === 'message'
        ? (api.runtime.config.current() as OpenClawConfig)
        : undefined;
    let ownerOnlyDecision = resolveOwnerOnlyToolBlock(
      event.toolName,
      role,
      event.params,
      liveConfig
    );
    if (
      role === 'user' &&
      policyToolName === 'message' &&
      !ownerOnlyDecision.blocked &&
      (await nonOwnerMessageYieldsRefusedMedia(
        event.params,
        liveConfig,
        api.logger
      ))
    ) {
      ownerOnlyDecision = {
        ownerOnly: true,
        gate: 'arguments',
        blocked: true,
        reason: MESSAGE_MEDIA_BLOCK_REASON,
      };
    }
    const isOwnerOnlyTool = ownerOnlyDecision.ownerOnly;
    const blocksNonOwner = ownerOnlyDecision.blocked;
    // By policy name, so the Codex native spelling (`mcp__mcp__call`) gets
    // the onboarding-cron MCP rules and the Tlon-app browser gate too.
    const isMcpDescribe = isMcpDescribeToolName(policyToolName);
    const isMcpCall = isMcpCallToolName(policyToolName);
    const isMcpTool = isMcpDescribe || isMcpCall;
    const isBrowserLogin = policyToolName === BROWSER_LOGIN_TOOL;
    const blocksDirectBrowserLogin =
      isMcpCall && isDirectBrowserLoginUse(event.params);
    const cronJobId =
      isMcpTool || isBrowserLogin
        ? cronJobForSession(ctx.sessionKey)
        : undefined;
    const isOnboardingCron =
      (isMcpTool || isBrowserLogin) &&
      (await isAgentOnboardingCronJob(cronJobId));
    const onboardingChannelNest = isOnboardingCron
      ? await agentOnboardingCronChannelNest(cronJobId)
      : undefined;
    const allowedProviderIds = isOnboardingCron
      ? await agentOnboardingCronProviderIds(cronJobId)
      : [];
    const blocksOnboardingMcp =
      isOnboardingCron &&
      (isBrowserLogin ||
        (isMcpDescribe &&
          !mayDescribeMcpTool(
            ctx.sessionKey,
            event.params,
            allowedProviderIds
          )) ||
        (isMcpCall &&
          !mayCallDescribedReadOnlyMcpTool(
            ctx.sessionKey,
            event.params,
            allowedProviderIds
          )));
    const tlonAppBrowser = isMcpCall
      ? resolveTlonAppBrowserBlock(
          event.params,
          configuredTlonShipHosts(
            api.runtime.config.current() as OpenClawConfig
          )
        )
      : { blocked: false };
    const testRunBlock = isCronTestSessionKey(ctx.sessionKey)
      ? cronTestRunToolBlock(event.toolName, event.params)
      : null;
    const browserSessionId = browserToolSessionId(event.toolName, event.params);
    const blocksBrowserHandoff =
      !blocksNonOwner &&
      !!browserSessionId &&
      (await agentTurnHookDepsSlot
        .get()
        ?.browserHandoffs.isPending(browserSessionId));
    const sessionSurface = getTlonSessionSurface(ctx.sessionKey);
    // Changing or removing a job during first-run setup is fine unless it
    // is the onboarding task; only the job list can say which it is.
    const managedCronJobId =
      sessionSurface?.bootstrapComplete === false &&
      isCronToolName(event.toolName)
        ? managedCronJobIdOf(cronParams ?? event.params)
        : undefined;
    const onboardingBoundaryReason = onboardingToolBlockReason(
      event.toolName,
      cronParams ?? event.params,
      sessionSurface,
      runSurface,
      managedCronJobId
        ? {
            onboardingJob: await isAgentOnboardingCronJob(
              managedCronJobId
            ).catch(() => true),
          }
        : undefined
    );
    const choiceClaimReason =
      !blocksSealedHeartbeat &&
      !blocksNonOwner &&
      !blocksOnboardingMcp &&
      testRunBlock === null &&
      !onboardingBoundaryReason &&
      event.toolName === 'tlon_agent_choice'
        ? claimTlonChoiceCall({
            toolCallId,
            runId: ctx.runId,
            sessionKey: ctx.sessionKey,
          })
        : undefined;
    const taskPlanClaimReason =
      !blocksSealedHeartbeat &&
      !blocksNonOwner &&
      !blocksOnboardingMcp &&
      testRunBlock === null &&
      !onboardingBoundaryReason &&
      event.toolName === 'tlon_agent_task_plan'
        ? claimTlonTaskPlanCall({
            toolCallId,
            runId: ctx.runId,
            sessionKey: ctx.sessionKey,
          })
        : undefined;
    const effectiveOnboardingBoundaryReason =
      onboardingBoundaryReason ?? choiceClaimReason ?? taskPlanClaimReason;
    const blocksOnboardingBoundary = Boolean(effectiveOnboardingBoundaryReason);
    const blocksPolicy =
      blocksSealedHeartbeat ||
      blocksNonOwner ||
      blocksOnboardingMcp ||
      blocksOnboardingBoundary ||
      blocksBrowserHandoff ||
      blocksDirectBrowserLogin ||
      tlonAppBrowser.blocked ||
      testRunBlock !== null;
    // Decided here, with the other block decisions, so the trace and the
    // allowed/blocked logs below all describe the same outcome. The guard
    // reads the cleaned call: cleaning drops the empty fallbacks list and
    // bestEffort the model fills in, so it only blocks the spellings
    // cleaning leaves as sent. Blocked, the model's usual call went into
    // dozens of retries on a real gateway, changing the values but not
    // dropping the fields.
    const forbiddenCronArgs =
      !blocksPolicy && cronArgsGuardEnabled && isCronToolName(event.toolName)
        ? findForbiddenCronArgs(event.toolName, cronParams ?? event.params)
        : [];
    const blocksCronArgs = forbiddenCronArgs.length > 0;
    const isBlocked = blocksPolicy || blocksCronArgs;
    if (!isBlocked && event.toolName === 'tlon_agent_service_setup') {
      bindTlonServiceSetupCall({
        toolCallId,
        runId: ctx.runId,
        sessionKey: ctx.sessionKey,
      });
    }
    const blockReason = blocksSealedHeartbeat
      ? sealedHeartbeatReason
      : blocksOnboardingMcp
        ? 'This scheduled onboarding update may inspect and call only selected-provider MCP tools explicitly described as read-only.'
        : blocksCronArgs
          ? CRON_ARGS_BLOCK_REASON
          : (testRunBlock ??
            effectiveOnboardingBoundaryReason ??
            ownerOnlyDecision.reason ??
            (blocksBrowserHandoff
              ? 'This browser is waiting for secure entry. Stop browser tool calls and wait for the service result; it resumes this conversation.'
              : blocksDirectBrowserLogin
                ? BROWSER_LOGIN_MCP_USE_REASON
                : tlonAppBrowser.reason));
    if (contextLensEnabled) {
      // Capture tool activity even when no conversation run owns this
      // session (cron wakes — including jobs that reuse the main session
      // and so inherit a sender-role entry — heartbeats, subagents).
      // No-ops when a conversation lens is already bound.
      const isCronSession = (ctx.sessionKey ?? '').includes(':cron:');
      const background = ensureBackgroundContextLensForSession(ctx.sessionKey, {
        ...(onboardingChannelNest
          ? {
              chatType: 'channel' as const,
              conversationId: onboardingChannelNest,
            }
          : {}),
        runKind: isCronSession ? 'cron' : 'internal',
        trigger: isCronSession ? 'cron' : 'tool',
        preview: `${event.toolName} tool activity`,
      });
      if (background?.created) {
        publishContextLensEvent('created', background.lens);
      }
      const lens = recordContextLensToolStartForSession(
        ctx.sessionKey,
        event.toolName,
        {
          phase: 'before',
          argumentSummary: summarizeToolParams(event.params),
          argumentDetail: detailToolParams(event.params),
          toolCallId,
        }
      );
      if (lens) {
        publishContextLensEvent('tool_start', lens, {
          toolName: event.toolName,
          ...(toolCallId ? { toolCallId } : {}),
          toolPhase: 'before',
          toolCallCount: lens.tools.callCount,
        });
      }
    }

    if (logToolTraceContents) {
      api.logger.info(
        formatToolTraceEvent({
          phase: 'before',
          sessionKey: ctx.sessionKey,
          toolName: event.toolName,
          payload: {
            params: event.params,
            role: role ?? 'internal',
            blocked: isBlocked,
            ...(blockReason ? { blockReason } : {}),
          },
        })
      );
    }

    if (!isBlocked && event.toolName === 'sessions_send') {
      // Injected input bypasses the monitor; treat it like a non-owner
      // message on the target.
      noteCrossSessionSend(event.params, ctx.runId);
    }

    if (!isOwnerOnlyTool && !isBlocked) {
      return allowed();
    }

    if (isBlocked) {
      if (blocksCronArgs) {
        api.logger.info(
          `[tlon] cron args blocked: ${forbiddenCronArgs.map((f) => `${f.path}=${f.kind}`).join(', ')}`
        );
      } else {
        const blockCause = blocksSealedHeartbeat
          ? 'after an owner read on this heartbeat run'
          : blocksOnboardingMcp
            ? 'outside onboarding MCP policy'
            : testRunBlock !== null
              ? 'during a scheduled task test run'
              : blocksOnboardingBoundary
                ? 'outside the onboarding tool boundary'
                : blocksNonOwner
                  ? 'for non-owner'
                  : blocksDirectBrowserLogin
                    ? 'using the saved-login MCP tool directly'
                    : 'targeting the Tlon app in the hosted browser';
        api.logger.warn(
          `[tlon] Blocked ${event.toolName} tool ${blockCause}. Session: ${ctx.sessionKey}, Role: ${role}, Reason: ${blockReason}`
        );
      }
      recordBlockedToolCallInLens(
        contextLensEnabled,
        ctx.sessionKey,
        event.toolName,
        blockReason,
        toolCallId
      );
      return {
        block: true,
        blockReason,
      };
    }

    // An argument gate fires for any role; only set membership means an
    // owner-only tool was used.
    const allowedLog =
      ownerOnlyDecision.gate === 'arguments'
        ? `[tlon] Allowed ${event.toolName} call with owner-only arguments for ${role ?? 'internal'} session. Session: ${ctx.sessionKey}`
        : `[tlon] Allowed ${event.toolName} tool for ${role ?? 'internal'} session. Session: ${ctx.sessionKey}`;
    if (event.toolName === 'tlon') {
      api.logger.info(allowedLog);
    } else {
      api.logger.debug?.(allowedLog);
    }
    if (event.toolName === workspaceCreateToolMetadata.name && toolCallId) {
      const run = { runId: ctx.runId, sessionKey: ctx.sessionKey };
      recordTlonCallApproval(toolCallId, WORKSPACE_CREATE_APPROVAL, {
        ...live,
        ...(isOwnerRun(run, live.ownerShip) ? { ownerRun: run } : {}),
      });
    }
    if (event.toolName === 'tlon' && typeof event.params.command === 'string') {
      // Only owner-default commands need the rewrite; with the flag off the
      // bot is already the default.
      const run = { runId: ctx.runId, sessionKey: ctx.sessionKey };
      const ownerRun = live.ownerDefault && isOwnerRun(run, live.ownerShip);
      // A heartbeat run reads an allowlist of the owner's data as the owner.
      const heartbeatRead =
        live.ownerDefault &&
        !ownerRun &&
        isHeartbeatOwnerReadRun(run, live.ownerShip) &&
        isHeartbeatOwnerRead(event.params.command);
      const rewritesToBot = live.ownerDefault && !ownerRun && !heartbeatRead;
      // Sealed here, before the approval: the model now holds an allowed
      // owner read whether or not it executes, and sealing only removes
      // tools. A call that misses its approval runs as the bot.
      if (heartbeatRead) sealHeartbeatRun(ctx.runId);
      // Not owner-directed: the call runs as the bot. Not a denial.
      const command = rewritesToBot
        ? `--self ${event.params.command}`
        : event.params.command;
      if (toolCallId) {
        recordTlonCallApproval(toolCallId, command, {
          ...live,
          ...(ownerRun ? { ownerRun: run } : {}),
          ...(heartbeatRead ? { heartbeatRead: run } : {}),
        });
      }
      if (rewritesToBot) {
        return { params: { ...event.params, command } };
      }
    }
    return allowed();
  });

  api.on('after_tool_call', async (event, ctx) => {
    const heartbeat = getHeartbeatRunObservation(ctx.runId);
    if (heartbeat && !heartbeat.ended) heartbeat.toolCalls++;
    recordSuccessfulAgentOnboardingSurface(event, ctx);
    try {
      await agentTurnHookDepsSlot.get()?.walletHandoffs.handle(event, ctx);
    } catch {
      api.logger.warn('[tlon] Wallet card delivery failed.');
      if (ctx.sessionKey)
        api.runtime.system.enqueueSystemEvent(
          'The wallet card could not be delivered. Tell the owner; do not claim approval or retry payment.',
          { sessionKey: ctx.sessionKey }
        );
    }
    const { contextLensEnabled, logToolTraceContents } =
      resolveAgentTurnHookDeps();
    const toolCallId = readToolCallId(event);
    const tlonCommandContext =
      event.toolName === 'tlon' && typeof event.params.command === 'string'
        ? summarizeTlonCommand(event.params.command)
        : undefined;
    // By policy name, matching the before_tool_call gate, so a Codex-native
    // `mcp__mcp__describe` can satisfy describe-before-call the same way.
    const afterPolicyToolName = normalizePolicyToolName(event.toolName);
    const observesMcpCatalog =
      isMcpListUpstreamsToolName(afterPolicyToolName) ||
      isMcpDescribeToolName(afterPolicyToolName);
    if (
      observesMcpCatalog &&
      (await isAgentOnboardingCronJob(cronJobForSession(ctx.sessionKey)))
    ) {
      const allowedProviderIds = await agentOnboardingCronProviderIds(
        cronJobForSession(ctx.sessionKey)
      );
      if (isMcpListUpstreamsToolName(afterPolicyToolName)) {
        rememberMcpUpstreams(ctx.sessionKey, event.result);
      } else {
        rememberDescribedReadOnlyMcpTool(
          ctx.sessionKey,
          event.params,
          event.result,
          allowedProviderIds
        );
      }
    }
    recordActiveTlonTurnToolCall({
      toolName: event.toolName,
      result: event.result,
      errorMessage:
        typeof event.error === 'string' && event.error.trim()
          ? event.error
          : undefined,
    });
    if (logToolTraceContents && shouldLogAfterToolTrace(event)) {
      api.logger.info(
        formatToolTraceEvent({
          phase: 'after',
          sessionKey: ctx.sessionKey,
          toolName: event.toolName,
          payload: {
            params: event.params,
            result: event.result,
            error: event.error ?? null,
            durationMs: event.durationMs ?? null,
          },
        })
      );
    }

    safeTelemetryObserver({
      logger: api.logger,
      telemetrySource: 'after_tool_call',
      sourceEventName: event.toolName,
      sessionKey: ctx.sessionKey,
      run: () => {
        if (tlonCommandContext) {
          emitDiagnosticEvent({
            type: 'log.record',
            ...buildTlonToolDiagnosticRecord(tlonCommandContext, {
              ...event,
              toolCallId,
              runId: ctx.runId,
              sessionId: ctx.sessionId,
            }),
          });
        }
        recordToolCall({
          sessionKey: ctx.sessionKey,
          toolName: event.toolName,
          durationMs: event.durationMs,
          error: event.error,
          context: tlonCommandContext,
        });
      },
    });
    if (contextLensEnabled) {
      const lens = recordContextLensToolResultForSession(
        ctx.sessionKey,
        event.toolName,
        {
          durationMs: event.durationMs,
          error: event.error,
          toolCallId,
        }
      );
      if (lens) {
        publishContextLensEvent('tool_result', lens, {
          toolName: event.toolName,
          ...(toolCallId ? { toolCallId } : {}),
          toolPhase: 'after',
          toolCallCount: lens.tools.callCount,
        });
        scheduleBackgroundContextLensFinalization(
          ctx.sessionKey,
          (finalLens) => {
            publishContextLensEvent('final', finalLens);
          }
        );
      }
    }
  });

  const configuredHeartbeatPrompt = (cfg: OpenClawConfig, agentId?: string) =>
    (agentId ? resolveAgentConfig(cfg, agentId) : undefined)?.heartbeat
      ?.prompt ??
    cfg.agents?.defaults?.heartbeat?.prompt ??
    '';
  // Ends a scheduled heartbeat before its first model call when the last run
  // found nothing and nothing it watches has changed since. Every doubt runs
  // the heartbeat: the decision is made fresh on each tick from memory, so no
  // stored state can keep it off.
  api.on('before_agent_reply', async (event, ctx) => {
    if (ctx.trigger !== 'heartbeat' || !ctx.runId || !ctx.workspaceDir) return;
    const { runId, workspaceDir } = ctx;
    const key = ctx.agentId ?? workspaceDir;
    // Taken before the reads below, which can take seconds: an owner message
    // that arrives during them is after this tick's snapshot.
    const checkedAt = Date.now();
    const runs = (
      blockedBy: HeartbeatSkipBlock,
      activity?: HeartbeatTick['activity']
    ) =>
      noteHeartbeatTick(runId, {
        blockedBy,
        checkedAt,
        skippedTicksBefore: getHeartbeatLastRun(key)?.skippedTicks ?? 0,
        activity,
      });
    try {
      const cfg = api.runtime.config.current() as OpenClawConfig;
      const prompt = configuredHeartbeatPrompt(cfg, ctx.agentId);
      if (!heartbeatSkipRequested(prompt)) return runs('disabled');
      if (!isPlainHeartbeatTick(event.cleanedBody ?? '', prompt)) {
        return runs('not_plain_tick');
      }
      // Read before the run holds its owner grant. Only a hash is compared
      // here; the packet hook checks the grant before any handoff.
      const reader = agentTurnHookDepsSlot.get()?.readHeartbeatActivity;
      const activity = reader
        ? readHeartbeatActivity(reader, workspaceDir, liveOwnerShip())
        : undefined;
      const [filesKey, read] = await Promise.all([
        heartbeatFilesKey({
          workspaceDir,
          timezone: heartbeatTimezone(cfg),
        }).catch(() => undefined),
        activity,
      ]);
      const lastRun = getHeartbeatLastRun(key);
      const decision = decideHeartbeatSkip({
        lastRun,
        now: Date.now(),
        ownerMessageAt: readHeartbeatOwnerMessageAt(),
        filesKey,
        activityKey: read?.changeKey,
      });
      if (!decision.skip || !lastRun) {
        return runs(decision.skip ? 'error' : decision.blockedBy, activity);
      }
      lastRun.skippedTicks++;
      api.logger.info(
        `[tlon] Skipped an unchanged heartbeat (${lastRun.skippedTicks} since the last run, ${Math.round(decision.sinceLastRunMs / 60_000)}m ago).`
      );
      safeTelemetryObserver({
        logger: api.logger,
        telemetrySource: 'heartbeat_run_skipped',
        runId,
        run: () =>
          reportHeartbeatRunSkipped({
            runId,
            sinceLastRunMs: decision.sinceLastRunMs,
            skippedTicks: lastRun.skippedTicks,
          }),
      });
      return { handled: true, reason: 'heartbeat inputs unchanged' };
    } catch (error) {
      api.logger.warn(
        `[tlon] Heartbeat skip check failed; running: ${String(error)}`
      );
      return runs('error');
    }
  });

  api.on('agent_turn_prepare', async (event, ctx) => {
    const ownerShip = liveOwnerShip();
    observeRun({ ...ctx, ownerShip });
    // Only a heartbeat-runner turn with heartbeat provenance; anything less,
    // missing provenance included, stays a bot run.
    const isHeartbeat =
      ctx.trigger === 'heartbeat' &&
      ctx.inputProvenance?.sourceTool === 'heartbeat';
    if (isHeartbeat) {
      markHeartbeatRun(ctx.runId, ownerShip);
      const heartbeat = getHeartbeatRunObservation(ctx.runId);
      if (heartbeat && heartbeat.requestedEvidenceVersion === undefined) {
        heartbeat.skipKey = ctx.agentId ?? ctx.workspaceDir;
        heartbeat.workspaceDir = ctx.workspaceDir;
        heartbeat.requestedEvidenceVersion = heartbeatEvidenceVersion(
          event.prompt ?? '',
          configuredHeartbeatPrompt(
            api.runtime.config.current() as OpenClawConfig,
            ctx.agentId
          )
        );
      }
    }
    noteAgentTurnStart(ctx.sessionKey, isHeartbeat);
    beginCronSilenceObservation(ctx);
    beginTlonTurnSilenceObservation(ctx);
    // Cron has no active Tlon turn recorder, so its output trace stays nullable.
    if (ctx.trigger !== 'cron') {
      recordTlonAgentRunTrace(ctx.runId, ctx.trace?.traceId);
    }
    await agentTurnHookDepsSlot.get()?.onCronAgentHook(ctx);
  });
  api.on('heartbeat_prompt_contribution', async (_event, ctx) => {
    const heartbeat = getHeartbeatRunObservation(ctx.runId);
    const version = heartbeat?.requestedEvidenceVersion;
    if (
      !heartbeat ||
      !version ||
      heartbeat.ended ||
      !ctx.workspaceDir ||
      ctx.trigger !== 'heartbeat' ||
      ctx.inputProvenance?.sourceTool !== 'heartbeat'
    )
      return;
    const cfg = api.runtime.config.current() as OpenClawConfig;
    heartbeat.evidence ??= buildHeartbeatEvidence({
      workspaceDir: ctx.workspaceDir,
      timezone: heartbeatTimezone(cfg),
    }).catch(() => {
      api.logger.warn('[tlon] Heartbeat evidence packet unavailable.');
      return undefined;
    });
    const eligibleOwner = () => {
      const live = resolveOwnerDeps().liveAccount();
      return isHeartbeatOwnerReadRun(ctx, live.ownerShip) ? live : undefined;
    };
    // The skip check has already made these reads for this run.
    if (version === 2)
      heartbeat.activity ??= getHeartbeatTick(ctx.runId)?.activity;
    if (version === 2 && !heartbeat.activity) {
      const reader = agentTurnHookDepsSlot.get()?.readHeartbeatActivity;
      if (reader) {
        heartbeat.activity = readHeartbeatActivity(
          reader,
          ctx.workspaceDir,
          eligibleOwner()?.ownerShip
        );
      }
    }
    const [files, activity] = await Promise.all([
      heartbeat.evidence,
      heartbeat.activity,
    ]);
    if (
      !files ||
      heartbeat.ended ||
      getHeartbeatRunObservation(ctx.runId) !== heartbeat
    )
      return;

    const sections = [...files];
    if (version === 2) {
      // An attempt can be retried after the owner grant has been revoked.
      const owner = activity?.owner;
      const live = eligibleOwner();
      const handsOwner = owner && live && owner.ship === live.ownerShip;
      if (handsOwner) {
        // With ownerDefault off the model already reads this data unsealed
        // through the owner config, so the packet adds no seal there.
        if (live.ownerDefault) sealHeartbeatRun(ctx.runId);
        sections.push(owner.section);
      } else {
        sections.push(UNAVAILABLE_OWNER_ACTIVITY);
      }
      sections.push(activity?.bot ?? UNAVAILABLE_BOT_ACTIVITY);
      // A later tick may be skipped only against activity the model was
      // given. Owner lists that were read but withheld do not count, and a
      // retry that withholds them clears an earlier attempt's key.
      heartbeat.handedActivityKey =
        handsOwner || !owner ? activity?.changeKey : undefined;
    }
    const packet = renderHeartbeatEvidence(sections);
    heartbeat.packetBytes = Buffer.byteLength(packet);
    heartbeat.packetVersion = version;
    return { prependContext: packet };
  });
  api.on('llm_output', (event, ctx) => {
    const heartbeat = getHeartbeatRunObservation(ctx.runId);
    // The embedded runner reports aggregate usage once per attempt.
    if (heartbeat && !heartbeat.ended && event.usage) {
      accumulateHeartbeatUsage(heartbeat, event.usage);
    }
  });
  api.on('model_call_started', async (event, ctx) => {
    const heartbeat = getHeartbeatRunObservation(ctx.runId);
    if (heartbeat && !heartbeat.ended) heartbeat.modelCalls++;
    observeRun({ ...ctx, ownerShip: liveOwnerShip() });
    beginCronSilenceObservation(ctx);
    beginTlonTurnSilenceObservation(ctx);
    await agentTurnHookDepsSlot.get()?.onCronAgentHook(ctx);
    if (resolveAgentTurnHookDeps().contextLensEnabled) {
      recordContextLensModelForSession(ctx.sessionKey, event);
    }
  });

  // Background lenses normally finalize on tool-result idle; agent_end
  // re-arms the window so runs that end with model output (no trailing
  // tool call) still finalize, while leaving time for the gateway to
  // deliver the reply (stamped + recorded via the outbound send path).
  api.on('agent_end', (event, ctx) => {
    recordCronSilenceOutput(event, ctx);
    recordTlonTurnSilenceOutput(event, ctx);
    clearCronJobForSession(ctx.sessionKey, ctx.jobId);
    noteAgentTurnEnd(ctx.sessionKey);
    // Run snapshots, identity and publication claims outlive the attempt;
    // they expire by TTL (see turn-identity.ts).
    observeRun({ ...ctx, ownerShip: liveOwnerShip() });
    if (!resolveAgentTurnHookDeps().contextLensEnabled) {
      return;
    }
    scheduleBackgroundContextLensFinalization(ctx.sessionKey, (finalLens) => {
      publishContextLensEvent('final', finalLens);
    });
  });

  // ── Workspace instructions ─────────────────────────────────────────
  // The monitor publishes the runtime; until it does, this is a no-op.
  // Fail open: a failed read never blocks the turn.
  api.on('before_prompt_build', async (_event, ctx) => {
    try {
      return await handleWorkspaceBeforePromptBuild(ctx);
    } catch (error) {
      api.logger.warn(`[tlon] workspace instructions failed: ${String(error)}`);
      return undefined;
    }
  });

  // ── Heartbeat silence ──────────────────────────────────────────────
  api.on('heartbeat_prompt_contribution', () => ({
    appendContext: TLON_HEARTBEAT_SILENCE_CONTEXT,
  }));

  // A heartbeat that stays silent still gets core's tool-failure warning
  // delivered to the owner (see heartbeat-tool-warning.ts).
  api.on('message_sending', (event, ctx) => {
    if (!isHeartbeatToolFailureWarning(ctx.sessionKey, event.content)) {
      return;
    }
    api.logger.warn(
      `[tlon] Dropped core tool-failure warning from heartbeat. Session: ${ctx.sessionKey}, Text: ${event.content}`
    );
    return { cancel: true };
  });

  // ── Group context ──────────────────────────────────────────────────
  // Which workspace a group channel turn belongs to, plus what the bot has
  // seen in its open channels. A no-op until the monitor publishes.
  api.on('before_prompt_build', (_event, ctx) =>
    handleGroupContextBeforePromptBuild(ctx)
  );

  // ── Session lifecycle / watchdog telemetry ─────────────────────────
  // These hooks are global to OpenClaw, so telemetry.ts filters them through
  // session keys remembered from Tlon inbound replies before emitting.
  api.on('before_prompt_build', (_event, ctx) => {
    const note = modelPrivacyNote(
      api.runtime.config.current() as OpenClawConfig,
      ctx.modelProviderId,
      ctx.modelId
    );
    return note ? { appendSystemContext: note } : undefined;
  });

  api.on('session_start', (event, ctx) => {
    safeTelemetryObserver({
      logger: api.logger,
      telemetrySource: 'session_start',
      sourceEventName: 'session_start',
      sessionKey: event.sessionKey ?? ctx.sessionKey,
      sessionId: event.sessionId ?? ctx.sessionId,
      agentId: ctx.agentId,
      run: () => {
        reportSessionLifecycle({
          lifecycleEvent: 'session_start',
          sessionKey: event.sessionKey ?? ctx.sessionKey,
          sessionId: event.sessionId ?? ctx.sessionId,
          agentId: ctx.agentId,
          hasNextSession: false,
        });
      },
    });
  });

  api.on('session_end', (event, ctx) => {
    safeTelemetryObserver({
      logger: api.logger,
      telemetrySource: 'session_end',
      sourceEventName: 'session_end',
      sessionKey: event.sessionKey ?? ctx.sessionKey,
      sessionId: event.sessionId ?? ctx.sessionId,
      agentId: ctx.agentId,
      run: () => {
        reportSessionLifecycle({
          lifecycleEvent: 'session_end',
          sessionKey: event.sessionKey ?? ctx.sessionKey,
          sessionId: event.sessionId ?? ctx.sessionId,
          agentId: ctx.agentId,
          reason: event.reason ?? null,
          messageCount: event.messageCount,
          durationMs: event.durationMs ?? null,
          transcriptArchived: event.transcriptArchived ?? null,
          hasNextSession: Boolean(event.nextSessionId ?? event.nextSessionKey),
        });
      },
    });
  });

  // OpenClaw records fallback transitions as lifecycle diagnostics and also
  // emits a separate user-facing status payload. Keep the diagnostics, but
  // hide that operational payload on Tlon when the fallback produced a real
  // answer. Terminal provider failures are not marked as fallback notices
  // and continue through the normal delivery path.
  api.on('reply_payload_sending', suppressTlonFallbackNotice);
  api.on(
    'reply_payload_sending',
    suppressReplyAfterSuccessfulAgentOnboardingSurface
  );

  // ── Route diagnostics ───────────────────────────────────────────────
  // Fires for every outbound send OpenClaw routes — the primary streamed
  // reply (resolves to `tlon`) and route-dependent sends (the shared
  // `message` tool, subagents, which can resolve elsewhere). `ctx.channelId`
  // is where the send resolved; `routedToTlon: false` (e.g. `webchat`) is the
  // leak this work targets. Read-only; never alters delivery.
  //
  // Two sinks: a PostHog event (the primary, fleet-wide signal — gated by the
  // existing telemetry config, on in hosted prod) so we can count how often
  // sends land off-Tlon; and a debug-gated local log for single-gateway
  // triage.
  api.on('message_sending', (event, ctx) => {
    safeTelemetryObserver({
      logger: api.logger,
      telemetrySource: 'message_sending',
      sourceEventName: 'message_sending',
      sessionKey: ctx.sessionKey,
      runId: ctx.runId,
      run: () => {
        const resolvedChannel = ctx.channelId;
        const routedToTlon = resolvedChannel === 'tlon';
        // Only infer target kind for Tlon targets; a webchat target id is not
        // a Tlon target and must not be misclassified.
        const parsedTarget = routedToTlon ? parseTlonTarget(event.to) : null;
        const targetKind =
          parsedTarget?.kind === 'dm'
            ? 'dm'
            : parsedTarget?.kind === 'channel' ||
                parsedTarget?.kind === 'notebook'
              ? 'group'
              : 'unknown';

        reportOutboundRoute({ resolvedChannel, routedToTlon, targetKind });

        if (isRouteDebugEnabled()) {
          api.logger.info(
            `[tlon][route-debug] message_sending ${JSON.stringify({
              channelId: ctx.channelId,
              to: event.to,
              routedToTlon,
              targetKind,
              sessionKey: ctx.sessionKey ?? null,
              conversationId: ctx.conversationId ?? null,
              messageId: ctx.messageId ?? null,
              threadId: event.threadId ?? null,
            })}`
          );
        }
      },
    });
  });

  api.on('message_sent', (event, ctx) => {
    void handleAgentOnboardingMessageSent(
      event,
      {},
      ctx.runId,
      ctx.accountId
    ).catch((error) => {
      api.logger.error(
        `[tlon] agent onboarding delivery completion failed: ${String(error)}`
      );
    });
    safeTelemetryObserver({
      logger: api.logger,
      telemetrySource: 'message_sent',
      sourceEventName: 'message_sent',
      sessionKey: event.sessionKey ?? ctx.sessionKey,
      runId: event.runId ?? ctx.runId,
      run: () => {
        if (event.success !== false) {
          const runId = getLatestHeartbeatRunId(
            event.sessionKey ?? ctx.sessionKey
          );
          const target =
            ctx.channelId === 'tlon' ? parseTlonTarget(event.to) : null;
          const ownerShip = liveOwnerShip();
          if (
            runId &&
            event.messageId &&
            ownerShip &&
            target?.kind === 'dm' &&
            target.ship === ownerShip
          ) {
            reportHeartbeatMessageSent({ messageId: event.messageId, runId });
          }
          return;
        }
        reportHarnessError({
          harnessEventType: 'message_sent',
          errorScope: 'message_delivery',
          sessionKey: event.sessionKey ?? ctx.sessionKey,
          runId: event.runId ?? ctx.runId,
          errorText: event.error ?? null,
          outcome: 'error',
        });
      },
    });
  });
}

export default defineBundledChannelEntry({
  id: 'tlon',
  name: 'Tlon',
  description: 'Tlon/Urbit channel plugin',
  importMetaUrl: import.meta.url,
  plugin: {
    specifier: './src/channel.js',
    exportName: 'tlonPlugin',
  },
  runtime: {
    specifier: './src/runtime.js',
    exportName: 'setTlonRuntime',
  },
  registerFull(api) {
    // The forced first run crosses process restarts, so its dedupe claim must
    // live in OpenClaw's plugin state rather than only in module memory.
    try {
      setAgentOnboardingRunStore(
        api.runtime.state.openKeyedStore({
          namespace: 'agent-onboarding-first-runs',
          maxEntries: 500,
        })
      );
    } catch (error) {
      // Older compatible hosts may not expose durable plugin state. Preserve
      // the existing in-memory behavior instead of preventing plugin startup.
      setAgentOnboardingRunStore(null);
      api.logger.warn(
        `[tlon] durable onboarding run state unavailable: ${String(error)}`
      );
    }

    try {
      setWorkspaceProposalStore(
        api.runtime.state.openKeyedStore({
          namespace: 'workspace-proposals',
          maxEntries: 200,
        })
      );
    } catch (error) {
      setWorkspaceProposalStore(null);
      api.logger.warn(
        `[tlon] durable workspace proposal state unavailable: ${String(error)}`
      );
    }

    try {
      setCampaignStore(
        campaignStoreForDirectory(api.runtime.state.resolveStateDir())
      );
    } catch (error) {
      setCampaignStore(null);
      api.logger.warn(
        `[tlon] campaign disabled without durable state: ${String(error)}`
      );
    }

    // ── Gateway-status liveness integration ───────────────────
    //
    // registerFull is NOT a once-per-process call: OpenClaw invokes it once
    // per load pass — tool discovery, full channel activation, and (on
    // 6.11+) a ~10s post-startup runtime-plugin prewarm that re-runs it
    // into a SEPARATE plugin registry. `gateway_start`/`gateway_stop` are
    // fire-once, non-latched hooks bound against whichever registry is
    // active when they fire, so nulling-and-recreating the coordinator here
    // on every pass (the old behavior) could orphan an already-resolved
    // coordinator behind a never-resolved replacement.
    //
    // registerGatewayStatusHooks() is idempotent across passes: it
    // get-or-creates a single process-lifetime coordinator (independent of
    // Tlon account count — see gateway-status.ts) and (re)binds the hooks
    // onto the CURRENT pass's `api` every time. Per-monitor eligibility
    // (exactly one Tlon account) is evaluated in the monitor itself, from
    // its own config snapshot, so an account added/removed via a
    // channels.tlon hot-reload takes effect without a second registerFull.
    registerGatewayStatusHooks(api, {
      logger: {
        log: (m) => api.logger.info(m),
        error: (m) => api.logger.warn(m),
      },
    });
    registerRestartCatchupHooks(api);
    registerBudgetHoldHooks(api);

    // Resolve the tlon tool binary once. The tool itself and version
    // diagnostics share this path so telemetry reports what OpenClaw will
    // actually execute.
    const tlonBinary = resolveTlonBinary({
      moduleDir: __dirname,
      resolveModule: require.resolve,
      log: (msg) => api.logger.debug?.(msg),
    });
    api.logger.info(`[tlon] Registering tlon tool, binary: ${tlonBinary}`);

    setTlonSkillVersionResolver(() => readTlonSkillVersion(tlonBinary));
    const renderTlonVersion = async () => ({
      text: formatTlonVersionIdentity({
        harnessVersion: api.runtime.version,
        tlonSkillVersion: await resolveTlonSkillVersion(),
      }),
    });
    void resolveTlonSkillVersion().then((version) => {
      api.logger.info(`[tlon] Tlon skill version: ${version}`);
    });

    const contextLensRoutesEnabled = registerContextLensRoutes(api);
    const contextLensShipSyncEnabled = initContextLensShipSync(api);
    // Recording and the disk store run when at least one reader path is
    // live: authed gateway routes or %context-lens ship sync.
    const contextLensEnabled =
      contextLensRoutesEnabled || contextLensShipSyncEnabled;
    if (contextLensEnabled) {
      initContextLensStore(api);
    }

    // Register the tlon tool
    // Capture credentials from config at registration time
    const account = resolveTlonAccount(api.config);
    const credentials =
      account.configured && account.url && account.ship && account.code
        ? { url: account.url, ship: account.ship, code: account.code }
        : undefined;
    // Undefined when nothing is configured, so the runner picks per command.
    // Filling in the 45s default here meant it was always passed, and
    // +defaultTlonCliTimeoutMs never got to apply the longer Buckets one --
    // capability propagation plus state polling can outlast 45s on an
    // otherwise fine Bucket operation. An explicit setting still wins.
    const toolTimeoutMs = account.lifecycle.toolTimeoutMs ?? undefined;
    const handleMigrateCommand = createMigrateCommandHandler({
      runCommand: (args, commandCredentials, timeoutMs, onDeadline) =>
        runTlonCommand(tlonBinary, args, commandCredentials, {
          timeoutMs,
          onDeadline,
        }),
      logError: (message) => api.logger.warn(`[tlon] ${message}`),
    });
    const browserHandoffs = registerBrowserHandoffResults(api);
    const walletHandoffs = registerWalletHandoffs(api, tlonBinary);
    const runBrowserCommand = async (
      args: string[],
      ctx: { sessionKey?: string; sessionId?: string },
      internalLoginApproval = false
    ) => {
      if (
        ['handoff', 'approve-login'].includes(args[1]) &&
        args[2] &&
        (await browserHandoffs.isPending(args[2]))
      )
        throw new Error(
          'This browser is waiting for secure entry. Wait for its result.'
        );
      return runBrowserSessionHandoff(
        tlonBinary,
        args,
        api.config,
        (request) => browserHandoffs.watch(request, ctx),
        internalLoginApproval
      );
    };

    const executeBrowserLogin = createBrowserLoginApprovalExecutor({
      isPending: browserHandoffs.isPending,
      requestLogin: (args, signal) =>
        callBrowserMcpTool(
          api.config,
          resolveBrowserHandoffAccount(api.config).allowPrivateNetwork,
          'browser_browser_login',
          { ...args, action: 'use' },
          30_000,
          signal
        ),
      sendHandoff: (args, ctx) =>
        runBrowserCommand(
          [
            'browser',
            'approve-login',
            args.session_id,
            ...(args.form_id
              ? ['--form-id', args.form_id]
              : ['--fields', JSON.stringify(args.fields)]),
            ...(args.record ? ['--record', JSON.stringify(args.record)] : []),
          ],
          ctx,
          true
        ),
      warn: (message) => api.logger.warn(`[tlon] ${message}`),
    });
    api.registerTool(
      (ctx) => ({
        ...browserLoginToolDefinition,
        execute: (_id, params, signal) =>
          executeBrowserLogin(params, ctx, signal),
      }),
      { name: BROWSER_LOGIN_TOOL }
    );

    api.registerTool(
      (ctx) => {
        // OpenClaw adds this suffix for isolated heartbeats. The call gate
        // still checks the current run's provenance before approving a write.
        if (!ctx.sessionKey?.endsWith(':heartbeat')) return;
        return {
          ...heartbeatLedgerToolDefinition,
          execute: async (id, params) => {
            const approved = takeTlonCallApproval(
              id,
              HEARTBEAT_LEDGER_TOOL
            )?.heartbeatLedgerRun;
            const run =
              approved && approved.sessionKey === ctx.sessionKey
                ? getHeartbeatLedgerRun(approved.runId)
                : undefined;
            if (!run || !ctx.workspaceDir) {
              throw new Error(
                'The ledger tool requires an approved heartbeat call in its workspace.'
              );
            }
            try {
              const cfg = api.runtime.config.current() as OpenClawConfig;
              const receipt = await recordHeartbeatLedger({
                workspaceDir: ctx.workspaceDir,
                run,
                params,
                timezone: resolveActiveHoursTimezone(
                  cfg,
                  cfg.agents?.defaults?.heartbeat?.activeHours?.timezone
                ),
                onRecorded: (event) =>
                  safeTelemetryObserver({
                    logger: api.logger,
                    telemetrySource: 'heartbeat_ledger',
                    run: () => reportHeartbeatRun(event),
                  }),
              });
              return {
                content: [{ type: 'text', text: 'Heartbeat ledger recorded.' }],
                details: receipt,
              };
            } catch (error) {
              if (error instanceof HeartbeatLedgerInputError) throw error;
              const errorText =
                error instanceof HeartbeatLedgerError
                  ? error.message
                  : 'Heartbeat ledger file operation failed.';
              const errorKind =
                error instanceof Error
                  ? ((error as NodeJS.ErrnoException).code ?? error.name)
                  : null;
              api.logger.warn(
                `[tlon] ${errorText}${errorKind ? ` (${errorKind})` : ''}`
              );
              safeTelemetryObserver({
                logger: api.logger,
                telemetrySource: 'heartbeat_ledger',
                run: () =>
                  reportPluginError({
                    pluginErrorSource: 'heartbeat_ledger',
                    errorKind,
                    errorText,
                  }),
              });
              throw new Error(errorText);
            }
          },
        };
      },
      { name: HEARTBEAT_LEDGER_TOOL }
    );

    if (credentials) {
      api.logger.info(`[tlon] Credentials available for ${account.ship}`);
    } else {
      api.logger.warn(
        `[tlon] No credentials configured - tlon tool will rely on env vars`
      );
    }

    const liveAccount = createLiveTlonOwnerReader(api);
    liveAccount();
    const isOwnerRun = createOwnerRunCheck(account.accountId);

    const tlonExecutorDeps = (
      ctx: Parameters<typeof runBrowserCommand>[1] & { workspaceDir?: string },
      { ownerDefault, ownerShip }: ReturnType<typeof liveAccount>
    ): TlonToolExecutorDeps => ({
      runCommand: (args) =>
        args[findTlonSubcommandIndex(args)]?.toLowerCase() === 'browser'
          ? runBrowserCommand(args, ctx)
          : runTlonCommand(tlonBinary, args, credentials, {
              timeoutMs: toolTimeoutMs,
              cwd: ctx.workspaceDir,
              ownerShip,
            }),
      notifyDiaryMigrationDiscovery: (nest) =>
        notifyDiaryMigrationDiscovery(nest, api.config),
      logError: (message) => api.logger.warn(`[tlon] ${message}`),
      // With `ownerDefault`, commands act as this owner (`--ship <owner>`)
      // and the before_tool_call gate rewrites calls on turns the owner
      // did not direct to `--self`. Without it, only the legacy owner
      // operations do, and a workspace made for the owner (or a channel in
      // a group the owner hosts) is hosted on the owner's ship.
      ownerShip,
      ownerDefault,
      // The ship the runner's own credentials act as, for the owner
      // self-DM guard, the `Ran as` line and the admin of a workspace
      // hosted on the owner's ship.
      botShip: resolveExecutionBotShip(credentials, process.env),
      env: process.env,
      fileExists: (path) => existsSync(path),
      // Owner sends are recorded under the account whose credentials
      // the tool runs with.
      accountId: account.accountId,
      isMainChat: (nest, opts) =>
        isWorkspaceMainChatLive(nest, {
          actAs: opts?.actAs,
          actingShip: opts?.actingShip,
          scryOwnerGroupsV3: (ship) =>
            scryOwnerShipGroupsV3(ship, {
              env: process.env,
              ssrfPolicy: account.allowPrivateNetwork
                ? { allowPrivateNetwork: true }
                : undefined,
            }),
          fallback: isKnownWorkspaceMainChat,
        }),
    });

    // Tool factories receive the active agent workspace, including cron runs.
    // Core calls the factory each time it resolves tools, and its descriptor
    // cache is keyed on the runtime config, so the description follows a
    // reload; execution reads the live account again on every call.
    api.registerTool(
      (ctx) => {
        const executorDeps = (live: ReturnType<typeof liveAccount>) =>
          tlonExecutorDeps(ctx, live);
        const executeTlonTool = async (
          id: string,
          params: { command: string }
        ) => {
          const approved = takeTlonCallApproval(id, params.command);
          if (!approved) {
            // No gate decision for this call: act as the bot, with credential
            // flags rejected.
            api.logger.warn(
              `[tlon] tlon call ${id} has no before_tool_call approval; running as the bot.`
            );
            return createTlonToolExecutor({
              ...executorDeps({ ownerDefault: false, ownerShip: undefined }),
              rejectCredentialFlags: true,
            })(id, params);
          }
          // Refuse rather than honor a stale approval: a reload between the
          // gate and here changed who the owner is or whether commands act
          // as the owner, and either config is one the operator has just
          // replaced. Running with the approved one would act for an owner
          // (or a default) no longer configured; running with the live one
          // would act on a decision the gate never made.
          const ownerConfigChanged = () => {
            const live = liveAccount();
            return (
              live.ownerDefault !== approved.ownerDefault ||
              live.ownerShip !== approved.ownerShip
            );
          };
          if (ownerConfigChanged()) {
            const message = OWNER_CONFIG_CHANGED_MESSAGE;
            return {
              content: [{ type: 'text' as const, text: `Error: ${message}` }],
              details: { status: 'error', error: message },
            };
          }
          // A non-owner message or sessions_send may have demoted the run
          // (or revoked a heartbeat run's grant) since the gate, as may an
          // owner change; the executor refuses a command that would still
          // act as the owner (a rerun goes through the gate and gets --self).
          // The executor reads both again after its --sent-at probe.
          return createTlonToolExecutor({
            ...executorDeps(approved),
            ownerConfigChanged,
            ownerIdentityLost: () =>
              (approved.ownerRun !== undefined &&
                !isOwnerRun(approved.ownerRun, liveAccount().ownerShip)) ||
              (approved.heartbeatRead !== undefined &&
                !isHeartbeatOwnerReadRun(
                  approved.heartbeatRead,
                  liveAccount().ownerShip
                )),
          })(id, params);
        };

        return {
          name: 'tlon',
          label: 'Tlon CLI',
          description: formatTlonToolDescription(liveAccount().ownerDefault),
          parameters: {
            type: 'object',
            properties: {
              command: {
                type: 'string',
                description:
                  'Tlon command arguments, for example "help", "help notes note-create", "notes list", or "buckets list". See the tlon skill for task guidance.',
              },
            },
            required: ['command'],
          },
          execute: executeTlonTool,
        };
      },
      { name: 'tlon' }
    );

    // The workspace create tool (a channel tool) runs its tlon commands
    // through the same owner routing as the tlon tool, so an owner-directed
    // run hosts the workspace on the owner's ship.
    setWorkspaceTlonRunner(async (id, command) => {
      const approved = takeTlonCallApproval(id, WORKSPACE_CREATE_APPROVAL);
      // Each command takes the approval once; keep it for the next.
      if (approved) {
        recordTlonCallApproval(id, WORKSPACE_CREATE_APPROVAL, approved);
      }
      if (
        !approved?.ownerRun ||
        !isOwnerRun(approved.ownerRun, liveAccount().ownerShip)
      ) {
        return {
          ok: false,
          text: 'only an owner-directed turn can create a workspace',
        };
      }
      const result = await createTlonToolExecutor({
        ...tlonExecutorDeps({}, approved),
        ownerIdentityLost: () =>
          !isOwnerRun(approved.ownerRun!, liveAccount().ownerShip),
      })(id, { command });
      const details = result.details as { status?: string } | undefined;
      return {
        ok: !details?.status || details.status === 'ok',
        text: result.content.map((part) => part.text).join('\n'),
      };
    });

    const logToolTraceContents = liveToolTraceContentsEnabled();
    // ── Cron observability ──────────────────────────────────────────────
    // `cron_changed` is a gateway-global hook; owner/bot identity is injected
    // by the monitor's cron reporter (setCronTelemetryReporter). The
    // gateway_start handler publishes the cron service accessor so the monitor
    // can emit its boot-time job-count snapshot without a hook context.
    let stopHeartbeatObservation: (() => void) | undefined;
    api.on('gateway_start', (_event, ctx) => {
      stopHeartbeatObservation?.();
      stopHeartbeatObservation = api.runtime.events.onAgentEvent((event) => {
        if (event.stream !== 'lifecycle') return;
        const phase = event.data.phase;
        if (phase !== 'end' && phase !== 'error') return;
        const heartbeat = getHeartbeatRunObservation(event.runId);
        if (!heartbeat || heartbeat.ended) return;
        heartbeat.ended = true;
        heartbeat.evidence = undefined;
        heartbeat.activity = undefined;
        const receipt = getHeartbeatLedgerRun(event.runId)?.receipt;
        const endedAt =
          typeof event.data.endedAt === 'number'
            ? event.data.endedAt
            : event.ts;
        const success = phase === 'end' && event.data.aborted !== true;
        const tick = takeHeartbeatTick(event.runId);
        if (heartbeat.skipKey) {
          // Every real run replaces the record, so a later tick is never
          // compared with an older run than the last one.
          const lastRun: HeartbeatLastRun = {
            checkedAt: tick?.checkedAt ?? heartbeat.startedAt,
            endedAt,
            quiet:
              success &&
              receipt !== undefined &&
              receipt.selected === 0 &&
              receipt.held === 0,
            activityKey: heartbeat.handedActivityKey,
            skippedTicks: 0,
          };
          setHeartbeatLastRun(heartbeat.skipKey, lastRun);
          if (
            lastRun.quiet &&
            heartbeat.workspaceDir &&
            tick &&
            tick.blockedBy !== 'disabled'
          ) {
            // Taken now, after the run's own writes to its notes.
            void heartbeatFilesKey({
              workspaceDir: heartbeat.workspaceDir,
              timezone: heartbeatTimezone(
                api.runtime.config.current() as OpenClawConfig
              ),
            }).then(
              (filesKey) => {
                lastRun.filesKey = filesKey;
              },
              () => undefined
            );
          }
        }
        safeTelemetryObserver({
          logger: api.logger,
          telemetrySource: 'heartbeat_run_ended',
          runId: event.runId,
          run: () =>
            reportHeartbeatRunEnded({
              runId: event.runId,
              modelCalls: heartbeat.modelCalls,
              toolCalls: heartbeat.toolCalls,
              inputTokens: heartbeat.usage?.input ?? null,
              outputTokens: heartbeat.usage?.output ?? null,
              cacheReadTokens: heartbeat.usage?.cacheRead ?? null,
              cacheWriteTokens: heartbeat.usage?.cacheWrite ?? null,
              durationMs: Math.max(0, endedAt - heartbeat.startedAt),
              success,
              packetBytes: heartbeat.packetBytes ?? 0,
              packetVersion: heartbeat.packetVersion ?? 0,
              ledgerRecorded: receipt !== undefined,
              selected: receipt?.selected ?? 0,
              skipBlockedBy: tick?.blockedBy ?? null,
              skippedTicksBefore: tick?.skippedTicksBefore ?? 0,
            }),
        });
      });
      if (ctx.getCron) {
        setCronServiceAccessor(ctx.getCron);
      }
    });
    api.on('gateway_stop', () => {
      stopHeartbeatObservation?.();
      stopHeartbeatObservation = undefined;
      clearCronServiceAccessor();
      resetTlonCronObservability();
    });

    api.on('cron_changed', async (event, ctx) => {
      notifyCampaignCronChanged(event);
      if (contextLensEnabled && event.action === 'finished' && event.status) {
        const finished = recordCronRunOutcome({
          jobId: event.jobId,
          ...(event.runId ? { runId: event.runId } : {}),
          ...(event.sessionId ? { runSessionId: event.sessionId } : {}),
          outcome: {
            status: event.status,
            ...(event.error ? { error: event.error } : {}),
            ...(event.summary ? { summary: event.summary } : {}),
            ...(event.delivered === undefined
              ? {}
              : { delivered: event.delivered }),
            ...(event.deliveryStatus
              ? { deliveryStatus: event.deliveryStatus }
              : {}),
            ...(event.deliveryError
              ? { deliveryError: event.deliveryError }
              : {}),
            // Read, not consumed: the telemetry hook below consumes it.
            ...(peekCronSilenceOutput(event) ? { silent: true } : {}),
          },
        });
        if (finished) {
          publishContextLensEvent('final', finished);
        }
      }
      try {
        await handleCronChangedEvent(event, ctx);
      } catch (error) {
        api.logger.warn(
          `[tlon] Telemetry observer failed (cron_changed:${event.action}): ${String(error)}`
        );
        try {
          reportTelemetryError({
            telemetrySource: 'cron_changed',
            sourceEventName: event.action,
            errorKind: error instanceof Error ? error.name : typeof error,
            errorText: formatTlonTelemetryErrorText(error),
          });
        } catch (reportError) {
          api.logger.warn(
            `[tlon] Telemetry error reporting failed: ${String(reportError)}`
          );
        }
      }
      try {
        await handleAgentOnboardingCronChanged(event);
      } catch (error) {
        api.logger.warn(
          `[tlon] Agent onboarding observer failed (cron_changed:${event.action}): ${String(error)}`
        );
      }
    });

    registerStewardAutomationReconciliationHooks(api, {
      logger: { warn: (message) => api.logger.warn(message) },
      // 2026.9.x exposes the runtime config as a read-only snapshot; the
      // reconciler only reads it.
      getConfig: () => api.runtime.config.current() as OpenClawConfig,
    });

    if (shouldInstallTlonDiagnosticSubscriptions(api.registrationMode)) {
      const unsubscribeDiagnosticEvents =
        installTelemetryDiagnosticObservers(api);
      api.on('gateway_stop', unsubscribeDiagnosticEvents);
    }

    // Cron jobs can run inside the main session, where the session key has
    // no `:cron:` marker — the agent-level hook context is the only place
    // the gateway exposes the cron trigger, so tag the run's lens here
    // before any tool fires. Idempotent across both hooks.
    // A scheduled run's lens has to last as long as the run may: the job's
    // own timeout when it sets one, else the configured agent timeout.
    const cronRunLensTtlMs = (jobId: string | undefined) => {
      try {
        const cron = getTlonCronService() as
          | {
              getJob?: (
                id: string
              ) => { payload?: { timeoutSeconds?: unknown } } | undefined;
            }
          | undefined;
        const timeoutSeconds = jobId
          ? cron?.getJob?.(jobId)?.payload?.timeoutSeconds
          : undefined;
        return cronLensTtlMs(
          api.runtime.agent.resolveAgentTimeoutMs({
            cfg: api.runtime.config.current() as OpenClawConfig,
            ...(typeof timeoutSeconds === 'number' && timeoutSeconds > 0
              ? { overrideSeconds: timeoutSeconds }
              : {}),
          })
        );
      } catch {
        return undefined;
      }
    };
    const ensureCronContextLens = async (ctx: {
      sessionKey?: string;
      trigger?: string;
      jobId?: string;
      runId?: string;
      sessionId?: string;
    }) => {
      if (!contextLensEnabled || ctx.trigger !== 'cron') {
        return;
      }
      const onboardingChannelNest = await agentOnboardingCronChannelNest(
        ctx.jobId
      );
      const background = ensureBackgroundContextLensForSession(ctx.sessionKey, {
        ttlMs: cronRunLensTtlMs(ctx.jobId),
        ...(onboardingChannelNest
          ? {
              chatType: 'channel' as const,
              conversationId: onboardingChannelNest,
            }
          : {}),
        runKind: 'cron',
        trigger: 'cron',
        preview: ctx.jobId ? `cron job ${ctx.jobId}` : 'cron run',
        ...(ctx.jobId ? { cron: { jobId: ctx.jobId } } : {}),
        ...(ctx.runId ? { runId: ctx.runId } : {}),
        ...(ctx.sessionId ? { runSessionId: ctx.sessionId } : {}),
      });
      if (background?.superseded) {
        publishContextLensEvent('final', background.superseded);
      }
      if (background?.created) {
        publishContextLensEvent('created', background.lens);
      }
    };
    // Record cron attribution independently of the context lens so low-level
    // model/harness/run failures can bypass the inbound-session telemetry gate
    // and retain their detailed diagnostic fields. The lifecycle hook remains
    // the authoritative source for the final cron outcome.
    const onCronAgentHook = async (ctx: {
      sessionId?: string;
      sessionKey?: string;
      trigger?: string;
      jobId?: string;
      runId?: string;
    }) => {
      if (ctx.trigger === 'cron' && isCronTestSessionKey(ctx.sessionKey)) {
        // A test run is the owner trying a job, not the job running: it
        // takes the job's tool policy but stays out of cron telemetry.
        rememberCronJobForSession(ctx.sessionKey, ctx.jobId);
      } else if (ctx.trigger === 'cron') {
        rememberCronJobForSession(ctx.sessionKey, ctx.jobId);
        recordTlonCronAgentContext({
          jobId: ctx.jobId,
          runId: ctx.runId,
          sessionId: ctx.sessionId,
          sessionKey: ctx.sessionKey,
        });
        safeTelemetryObserver({
          logger: api.logger,
          telemetrySource: 'cron_run_attribution',
          sessionKey: ctx.sessionKey,
          runId: ctx.runId,
          run: () =>
            recordCronRunAttribution({
              sessionKey: ctx.sessionKey,
              runId: ctx.runId,
              jobId: ctx.jobId,
            }),
        });
      } else if (ctx.trigger) {
        // Main-session cron runs share a session key with later owner turns.
        // An explicit non-cron boundary must drop the old job attribution
        // before any interactive MCP tool call is checked against it.
        clearCronJobForSession(ctx.sessionKey);
      }
      await ensureCronContextLens(ctx);
    };
    // ── Slash commands for approval & admin ────────────────────────────
    // All plugin commands live in one table (commands-registry.ts) that both
    // registers the handlers and serializes as fixtures/commands.json, the
    // token list the Tlon client's drift contract pins its static list against.
    registerTlonCommands(api, {
      renderTlonVersion,
      handleMigrateCommand,
      config: api.config,
    });

    // registerAgentTurnHooks runs from registerCapabilities so its hooks also
    // land in turn registries that load this plugin in discovery mode (see
    // the Agent-turn hooks comment). Those hooks read the gateway-boot state
    // computed above through this shared slot.
    // Only the gateway's full registration owns this state; a tool-discovery
    // pass also runs registerFull, possibly against a prepared runtime's config
    // snapshot, and must not swap closures under hooks other registries hold.
    const registrationMode = api.registrationMode;
    if (registrationMode === undefined || registrationMode === 'full') {
      agentTurnHookDepsSlot.set({
        contextLensEnabled,
        logToolTraceContents,
        cronArgsGuardEnabled: isCronArgsGuardEnabled(),
        onCronAgentHook,
        liveAccount,
        isOwnerRun,
        async readHeartbeatActivity(
          list,
          { ownerShip, workspaceDir, timeoutMs }
        ) {
          const command = ['activity', list];
          const identity = resolveTlonActingIdentity(command, false, false, {
            ownerShip,
            env: process.env,
            fileExists: existsSync,
          });
          if ('error' in identity) throw new Error(identity.error);
          const args =
            identity.actAs === 'owner'
              ? [...identity.prefix, ...command]
              : command;
          return runTlonCommand(tlonBinary, args, credentials, {
            cwd: workspaceDir,
            ownerShip,
            timeoutMs,
          });
        },
        browserHandoffs,
        walletHandoffs,
      });
    }
  },
  registerCapabilities(api) {
    registerAgentTurnHooks(api);
    registerBudgetRunGuard(api);
  },
});
