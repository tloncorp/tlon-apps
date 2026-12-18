import { WebSocketFactory } from './types';

export class WsUnsupportedError extends Error {}

/** Owns reconnects, but never resends commands already handed to a socket. */
export class WsChannel {
  private socket?: WebSocket;
  private stopped = false;
  private everOpened = false;
  private failures = 0;
  private timer?: ReturnType<typeof setTimeout>;
  private watchdog?: ReturnType<typeof setTimeout>;
  private waiting: {
    resolve: () => void;
    reject: (error: Error) => void;
  }[] = [];

  constructor(
    private options: {
      url: string;
      factory: WebSocketFactory;
      lastEventId: () => number;
      onOpen: (reconnect: boolean) => void;
      onMessage: (data: string) => void;
      onReconnect: (error: Error) => void;
    }
  ) {}

  ready(): Promise<void> {
    if (this.stopped) return Promise.reject(new Error('WebSocket closed'));
    if (this.socket?.readyState === 1) return Promise.resolve();
    if (this.waiting.length >= 1024)
      return Promise.reject(new Error('WebSocket queue full'));
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.waiting = this.waiting.filter((item) => item !== waiter);
        reject(new Error('Timed out waiting for WebSocket'));
      }, 25000);
      const waiter = {
        resolve: () => {
          clearTimeout(timer);
          resolve();
        },
        reject: (error: Error) => {
          clearTimeout(timer);
          reject(error);
        },
      };
      this.waiting.push(waiter);
      if (!this.socket && !this.timer) this.connect();
    });
  }

  get isOpen() {
    return this.socket?.readyState === 1;
  }

  send(payload: string) {
    if (!this.isOpen) throw new Error('WebSocket disconnected before send');
    this.socket!.send(payload);
  }

  close() {
    this.stopped = true;
    clearTimeout(this.timer);
    clearTimeout(this.watchdog);
    this.detach();
    this.waiting
      .splice(0)
      .forEach(({ reject }) => reject(new Error('WebSocket closed')));
  }

  private detach() {
    if (!this.socket) return;
    this.socket.onopen =
      this.socket.onmessage =
      this.socket.onclose =
      this.socket.onerror =
        null;
    this.socket.close();
    this.socket = undefined;
  }

  private connect() {
    let socket: WebSocket;
    try {
      const url = new URL(
        this.options.url,
        typeof location === 'undefined' ? undefined : location.href
      );
      url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
      // Even an idle channel must resume rather than silently create a replacement.
      if (this.everOpened) {
        url.searchParams.set('reconnect', 'true');
        if (this.options.lastEventId() >= 0)
          url.searchParams.set(
            'last-event-id',
            String(this.options.lastEventId())
          );
      }
      socket = this.options.factory(url.href);
      this.socket = socket;
    } catch (error) {
      this.failed(error instanceof Error ? error : new Error(String(error)));
      return;
    }
    this.watchdog = setTimeout(
      () => this.failed(new Error('WebSocket handshake timed out')),
      10000
    );
    socket.onopen = () => {
      const reconnect = this.everOpened;
      this.everOpened = true;
      this.failures = 0;
      this.armWatchdog();
      this.options.onOpen(reconnect);
      this.waiting.splice(0).forEach(({ resolve }) => resolve());
    };
    socket.onmessage = (event) => {
      this.armWatchdog();
      this.options.onMessage(event.data);
    };
    socket.onerror = () =>
      this.failed(new Error('WebSocket connection failed'));
    socket.onclose = () => this.failed(new Error('WebSocket disconnected'));
  }

  private armWatchdog() {
    clearTimeout(this.watchdog);
    this.watchdog = setTimeout(
      () => this.failed(new Error('WebSocket heartbeat timed out')),
      35000
    );
  }

  private failed(error: Error) {
    clearTimeout(this.watchdog);
    this.detach();
    if (this.stopped) return;
    if (!this.everOpened) {
      this.stopped = true;
      this.waiting
        .splice(0)
        .forEach(({ reject }) => reject(new WsUnsupportedError(error.message)));
      return;
    }
    this.options.onReconnect(error);
    this.timer = setTimeout(
      () => {
        this.timer = undefined;
        this.connect();
      },
      Math.min(5000, 2 ** this.failures++ * 750)
    );
  }
}
