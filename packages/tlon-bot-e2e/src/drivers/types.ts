import type {
  FakeModelClient,
  ModelAuxiliaryCallKind,
  ReceivedCall,
  ScriptOptions,
  Step,
} from '../fake-model/index.js';

export type DriverName = 'harness' | 'hermes' | 'openclaw';

export type RuntimeCapability =
  | 'cron'
  | 'image_search'
  | 'upload_storage'
  | 'media_blob'
  | 'external_credentials';

export interface RuntimeCapabilityPartition {
  key: string;
  capabilities: readonly RuntimeCapability[];
}

export interface ShipEndpoint {
  ship: string;
  code: string;
  containerUrl: string;
  hostUrl: string;
  hostPort: number;
}

export interface RuntimeEndpoints {
  fakeModel: {
    containerBaseUrl: string;
    containerOpenAiBaseUrl: string;
    hostBaseUrl: string;
    hostOpenAiBaseUrl: string;
    hostPort: number;
  };
  ships: {
    zod: ShipEndpoint;
    ten: ShipEndpoint;
    mug: ShipEndpoint;
  };
  gateway?: {
    hostBaseUrl: string;
    hostPort: number;
  };
}

export interface RuntimeSeed {
  driverName: DriverName;
  repoRoot: string;
  runId: string;
  endpoints: RuntimeEndpoints;
  capabilityPartition?: RuntimeCapabilityPartition;
  /** Driver-defined stack flavour, e.g. a dedicated stack for one scenario. */
  variant?: string;
}

export interface DriverServices {
  /** Absent when the bot runs on the bot ship rather than in a container. */
  bot?: string;
  ships: string;
  fakeModel: string;
  logServices: string[];
}

export interface DriverRuntimeSpec {
  packageDir: string;
  composeProjectName: string;
  composeFiles: string[];
  services: DriverServices;
  composeEnv: Record<string, string>;
  testEnv: Record<string, string>;
}

export interface RuntimeTestMetadata {
  tlonMaxConsecutiveBotResponses?: string;
}

export interface RuntimeContext extends RuntimeSeed, DriverRuntimeSpec {
  fakeModel: FakeModelClient;
  testMetadata?: RuntimeTestMetadata;
}

export interface ComposeServiceState {
  name: string;
  service: string;
  state: string;
  status: string;
}

export interface ExecResult {
  stdout: string;
  stderr: string;
  exitCode: number;
}

export interface ComposeHandle {
  ctx: RuntimeContext;
  projectName: string;
  composeFiles: string[];
  env: Record<string, string>;

  build(services?: string[]): Promise<void>;
  up(services?: string[], opts?: { timeoutMs?: number }): Promise<void>;
  ps(opts?: { timeoutMs?: number }): Promise<ComposeServiceState[]>;
  logs(
    services?: string[],
    opts?: { tail?: number; timeoutMs?: number; allowFailure?: boolean }
  ): Promise<string>;
  exec(
    service: string,
    args: string[],
    opts?: { env?: Record<string, string>; cwd?: string }
  ): Promise<ExecResult>;
  down(opts?: {
    volumes?: boolean;
    allowFailure?: boolean;
    verify?: boolean;
    timeoutMs?: number;
  }): Promise<void>;
}

export interface BotDriver {
  name: DriverName;
  packageDir(seed: RuntimeSeed): string;
  resolveRuntime(seed: RuntimeSeed): DriverRuntimeSpec;
  beforeComposeBuild?(ctx: RuntimeContext): Promise<void>;
  beforeComposeUp?(ctx: RuntimeContext, compose: ComposeHandle): Promise<void>;
  waitReady(ctx: RuntimeContext, compose: ComposeHandle): Promise<void>;
  assertRuntimeConfig?(
    ctx: RuntimeContext,
    compose: ComposeHandle
  ): Promise<void>;
  collectDiagnostics?(
    ctx: RuntimeContext,
    compose: ComposeHandle
  ): Promise<string>;
  afterComposeDown?(ctx: RuntimeContext): Promise<void>;
  /**
   * Extra env for scenario processes that is only knowable once the stack is
   * ready (e.g. facts read from the built image). Merged over testEnv.
   */
  resolveTestEnv?(
    ctx: RuntimeContext,
    compose: ComposeHandle
  ): Promise<Record<string, string>>;
  /**
   * True for background model calls the bot makes on its own schedule (e.g.
   * OpenClaw heartbeat polls) that negative "no model call" assertions should
   * ignore. Omitting it means the driver has no benign background calls.
   */
  isBenignModelCall?(call: ReceivedCall): boolean;
  /**
   * Log substrings that prove an SSE stream fault occurred, used by the
   * sse-resume scenario to confirm the disconnect was observed before it
   * reconnects the network. Driver-specific because the two adapters log
   * differently (and OpenClaw only surfaces a silent hang via its watchdog).
   * The wait resolves when any marker appears in the bot logs.
   */
  streamFaultLogMarkers: readonly string[];
  /**
   * Lets `ship` DM the bot until the returned function runs. Without it, the
   * scenarios grant access through the dmAllowlist entry in the bot's
   * %settings.
   */
  allowDmSender?(
    ctx: RuntimeContext,
    ship: string
  ): Promise<() => Promise<void>>;
  /**
   * Lets every member of the channel's group address the bot there with a
   * mention until the returned function runs. Without it, the scenarios open
   * the channel through the channelRules entry in the bot's %settings.
   */
  openChannelToMembers?(
    ctx: RuntimeContext,
    channelId: string
  ): Promise<() => Promise<void>>;
  /**
   * Makes the owner need a mention in the channel until the returned function
   * runs. Without it, the scenarios turn owner-listen off through the
   * ownerListenEnabled entry in the bot's %settings.
   */
  requireOwnerMention?(
    ctx: RuntimeContext,
    channelId: string
  ): Promise<() => Promise<void>>;
  /**
   * Scheduled-job bookkeeping for a runtime without a bot container. Without
   * it, the cron scenarios run the runtime's commands in the bot container.
   */
  cronJobs?: CronJobStore;
  model: ModelScriptAdapter;
}

export interface CronJobSnapshot {
  id: string;
  /** What the job is listed under; see CronJobStore.listingName. */
  name: string;
  /**
   * The job has run for the last time and its work has settled, but the
   * runtime keeps it listed until it is cleared.
   */
  finished?: boolean;
}

export interface CronJobStore {
  list(ctx: RuntimeContext, timeoutMs: number): Promise<CronJobSnapshot[]>;
  /** The name createCronJob's job is listed under. */
  listingName(args: CreateCronJobArgs): string;
  /** Stops future runs, waits for in-flight work to settle, and removes it. */
  remove(ctx: RuntimeContext, id: string, deadlineAtMs: number): Promise<void>;
}

export interface SendMessageArgs {
  target: string;
  message: string;
}

export interface CreateCronJobArgs {
  /**
   * Unique per scenario; used for ID lookup and pre-ID teardown fallback
   * unless the driver's CronJobStore lists jobs under something else.
   */
  name: string;
  /** Must embed the fired-turn [tlon-test:KEY] tag. */
  firedPrompt: string;
  /** Visible confirmation reply to the owner. */
  finalText: string;
}

export interface ModelScript {
  steps: Step[];
  options?: ScriptOptions;
  expectations?: ModelScriptExpectations;
}

export interface ModelScriptExpectations {
  advertisedTools?: {
    include?: string[];
    exclude?: string[];
    exact?: string[];
  };
  expectedCallCount?: number;
  expectedCallSequence?: Array<{
    kind: 'model_request' | 'tool_call' | 'final_model_text';
    toolName?: string;
  }>;
  toolLoopResult?: boolean;
  /** Text the toolLoopResult tool-result message must contain. */
  toolResultIncludes?: string;
  streamedToolLoop?: boolean;
  /**
   * The driver has observable tool side effects, but the fake-model received
   * calls do not expose an OpenAI-format tool-result transcript for assertion.
   */
  toolEffectOnly?: boolean;
  allowUnclassifiedExtraCallsForDriverQuirk?: {
    reason: string;
  };
}

/**
 * A member other than the owner asks the bot to schedule a job: the model
 * calls the runtime's scheduling tool, then replies with finalText.
 */
export interface NonOwnerScheduleAttempt {
  steps: Step[];
  options?: ScriptOptions;
  toolName: string;
  /**
   * 'hidden': the tool is not offered to the member, and the call is answered
   * as an unknown or ungranted tool. 'refused': the call is answered with an
   * owner-only refusal; whether the tool is offered is not checked.
   */
  refusal: 'hidden' | 'refused';
  /** Text the refused call's tool result contains. */
  refusalText: string;
}

/** How far ahead nonOwnerScheduleAttempt schedules its job. */
export const NON_OWNER_SCHEDULE_AT_OFFSET_MS = 3_600_000;

export type { ModelAuxiliaryCallKind };

export interface ModelScriptAdapter {
  /**
   * Prefix for a tlon command that must act as the bot. OpenClaw runs tlon
   * commands as the owner unless they carry `--self`; Hermes runs them as the
   * bot already.
   */
  botSelfPrefix: string;
  replyText(text: string): ModelScript;
  replyTexts(texts: string[]): ModelScript;
  sendMessage(args: SendMessageArgs): ModelScript;
  readOrAdmin(command: string, finalText?: string): ModelScript;
  imageSearch(query: string): ModelScript;
  /** Owner-initiated cron job creation via the runtime's cron tool. */
  createCronJob(args: CreateCronJobArgs): ModelScript;
  /**
   * The createCronJob call made by a member other than the owner, scheduled
   * NON_OWNER_SCHEDULE_AT_OFFSET_MS ahead so a job created by mistake is
   * still listed afterward.
   */
  nonOwnerScheduleAttempt(args: CreateCronJobArgs): NonOwnerScheduleAttempt;
  /**
   * Text reply without baseline advertised-tools expectations. Used when the
   * runtime's advertised tool set differs from the baseline partition.
   */
  looseReplyText(text: string): ModelScript;
}
