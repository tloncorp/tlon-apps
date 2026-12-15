import { SQLocalProcessor } from 'sqlocal';

import { WebDbDriver } from './webDbDriver';

// SQLocal defaults to running :memory: on the UI thread. Keep the same
// in-memory database and snapshot format, but run SQLite and exports here.
const processor = new SQLocalProcessor(new WebDbDriver());

self.onmessage = (event) => processor.postMessage(event);

let changePending = false;
processor.onmessage = (message, transfer) => {
  // SQLite invokes this trigger synchronously for every affected row. One
  // notification per statement is enough to drain the whole change log.
  if (message.type === 'callback' && message.name === 'processChanges') {
    if (changePending) return;
    changePending = true;
    queueMicrotask(() => {
      changePending = false;
      self.postMessage(message);
    });
    return;
  }
  // The memory driver exports a Uint8Array. Transfer its underlying buffer,
  // since a typed array itself isn't transferable.
  if (message.type === 'buffer' && ArrayBuffer.isView(message.buffer)) {
    transfer = [message.buffer.buffer];
  }
  self.postMessage(message, { transfer });
};
