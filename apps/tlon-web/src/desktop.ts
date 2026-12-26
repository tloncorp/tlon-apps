import { Channel, invoke } from '@tauri-apps/api/core';

export type DesktopAccount = {
  ship: string;
  shipUrl: string;
};

export const restoreSession = () =>
  invoke<DesktopAccount | null>('restore_session');

export const loginToShip = (shipUrl: string, accessCode: string) =>
  invoke<DesktopAccount>('login', { shipUrl, accessCode });

// Use the same fetch contract for JSON, jammed nouns and the open Eyre
// channel. The native side owns the cookie and checks each request's origin.
export const desktopFetch: typeof fetch = async (input, init) => {
  const request = new Request(input, init);
  const { url, method, headers, signal } = request;
  const body = request.body ? await request.text() : null;
  signal.throwIfAborted();
  return new Promise<Response>((resolve, reject) => {
    let controller: ReadableStreamDefaultController<Uint8Array> | undefined;
    let finished = false;
    const finish = () => {
      finished = true;
      signal.removeEventListener('abort', abort);
    };
    const fail = (error: unknown) => {
      if (finished) return;
      finish();
      controller?.error(error);
      reject(error);
    };
    const cancel = () => invoke<void>('cancel_request', { id: events.id });
    const abort = () => {
      fail(signal.reason);
      void cancel().catch((error) =>
        console.error('Failed to abort ship request', error)
      );
    };

    const events = new Channel<ResponseInit | ArrayBuffer | null>((message) => {
      if (finished) return;
      if (message === null) {
        finish();
        controller?.close();
      } else if (message instanceof ArrayBuffer) {
        controller?.enqueue(new Uint8Array(message));
      } else {
        const noBody =
          method === 'HEAD' || [204, 205, 304].includes(message.status!);
        const stream = noBody
          ? null
          : new ReadableStream<Uint8Array>({
              start(c) {
                controller = c;
              },
              cancel() {
                finish();
                return cancel();
              },
            });
        resolve(new Response(stream, message));
      }
    });

    signal.addEventListener('abort', abort, { once: true });
    invoke('ship_request', {
      request: { url, method, headers: Object.fromEntries(headers), body },
      events,
    }).catch((error) => fail(new TypeError(String(error))));
  });
};
