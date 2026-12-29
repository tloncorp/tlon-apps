import { logger } from './postActions/logger';
import { Session, getSession, subscribeToSession } from './session';

type OperationMetadata = Record<string, unknown> & {
  channelId?: string;
};

interface QueuedOperation {
  action: () => Promise<unknown>;
  resolve: (result: unknown) => void;
  reject: (err: unknown) => void;
  metadata?: OperationMetadata;
  enqueuedAt: number;
}

interface QueueLane {
  pending: QueuedOperation[];
  isProcessing: boolean;
  loggedOfflineBlock: boolean;
}

const DEFAULT_QUEUE_KEY = '__default__';

export class SessionActionQueue {
  connected: boolean = true;

  private lanes = new Map<string, QueueLane>();

  constructor() {
    this.setConnectedFromSession(getSession());
    subscribeToSession((session) => {
      this.setConnectedFromSession(session);
      this.flushPending();
    });
  }

  setConnectedFromSession(session: Session | null) {
    this.connected =
      session?.channelStatus === 'active' ||
      session?.channelStatus === 'reconnected';
    if (this.connected) {
      for (const lane of this.lanes.values()) {
        lane.loggedOfflineBlock = false;
      }
    }
  }

  private getOrCreateLane(key: string): QueueLane {
    let lane = this.lanes.get(key);
    if (!lane) {
      lane = { pending: [], isProcessing: false, loggedOfflineBlock: false };
      this.lanes.set(key, lane);
    }
    return lane;
  }

  add<T>(action: () => Promise<T>, metadata?: OperationMetadata) {
    const key =
      typeof metadata?.channelId === 'string' && metadata.channelId.length > 0
        ? metadata.channelId
        : DEFAULT_QUEUE_KEY;

    return new Promise<T>((resolve, reject) => {
      const operation: QueuedOperation = {
        enqueuedAt: Date.now(),
        action: action as () => Promise<unknown>,
        resolve: (result: unknown) => resolve(result as T),
        reject,
        metadata,
      };
      const lane = this.getOrCreateLane(key);
      lane.pending.push(operation);
      if (lane.pending.length === 1 && !lane.isProcessing) {
        queueMicrotask(() => this.flushLane(key));
      }
    });
  }

  flushPending() {
    for (const key of Array.from(this.lanes.keys())) {
      void this.flushLane(key);
    }
  }

  private async flushLane(key: string) {
    const lane = this.lanes.get(key);
    if (!lane || lane.isProcessing) {
      return;
    }

    try {
      lane.isProcessing = true;

      while (lane.pending.length > 0) {
        if (!this.connected) {
          logger.log('not connected, quitting queue processing');
          if (!lane.loggedOfflineBlock) {
            lane.loggedOfflineBlock = true;
            this.trackQueueEvent('blocked_offline', lane, lane.pending[0]);
          }
          return;
        }

        const operation = lane.pending.shift();
        if (operation) {
          const promise = operation.action();

          // Awaiting per lane keeps actions within one channel/DM strictly FIFO
          // without letting a slow or offline host block unrelated conversations.
          try {
            operation.resolve(await promise);
          } catch (e) {
            this.trackQueueEvent('failed', lane, operation, {
              errorType: e instanceof Error ? e.name : typeof e,
              errorMessage: e instanceof Error ? e.message : String(e),
            });
            operation.reject(e);
          }
        }
      }
    } finally {
      lane.isProcessing = false;
      if (lane.pending.length === 0) {
        this.lanes.delete(key);
      }
    }
  }

  private trackQueueEvent(
    phase: string,
    lane: QueueLane,
    operation?: QueuedOperation,
    extra?: OperationMetadata
  ) {
    const session = getSession();
    logger.trackEvent('Session Action Queue Debug', {
      phase,
      queueDepth: lane.pending.length,
      connected: this.connected,
      channelStatus: session?.channelStatus ?? null,
      queuedMs: operation ? Date.now() - operation.enqueuedAt : undefined,
      ...operation?.metadata,
      ...extra,
    });
  }
}

export const sessionActionQueue = new SessionActionQueue();
