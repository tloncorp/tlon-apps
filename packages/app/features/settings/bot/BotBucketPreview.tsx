import type { BucketsEntry, VirtualBot, VirtualBotEdit } from '@tloncorp/api';
import { ConfirmDialog, useToast } from '@tloncorp/ui';
import { useLayoutEffect, useRef, useState } from 'react';

import { useLiveBucket } from '../../buckets/useLiveBucket';
import {
  canPreviewFromText,
  readPreviewText,
} from '../../../ui/components/BucketsChannel/BucketFileViewer.shared';

const limit = 32768;
type ReadyFile = Extract<BucketsEntry, { kind: 'file' }>;

function ready(entry?: BucketsEntry): entry is ReadyFile {
  return (
    entry?.kind === 'file' &&
    entry.file.status === 'ready' &&
    entry.file.size > 0 &&
    entry.file.size <= limit &&
    canPreviewFromText({
      name: entry.name,
      mimeType: entry.file.mime,
      size: entry.file.size,
    })
  );
}

type Props = {
  bot: VirtualBot;
  source: string;
  close: () => void;
  send: (edit: VirtualBotEdit) => void;
};

export function BotBucketPreview({ bot, source, close, send }: Props) {
  const [, host, name, id] = source.split('/');
  const bucket = useLiveBucket({ host, name });
  const entry = bucket.entries.find(
    (row) => String(row.id) === id?.replaceAll('.', '')
  );
  const file = ready(entry) ? entry : undefined;
  if (bucket.loading) return null;
  // Change of subject, bot or permission invalidates any outstanding
  // confirmation, download and native alert callback synchronously.
  const allowed = bot.tools.includes('projects') && bot.grants.includes(source);
  const key = JSON.stringify([
    source,
    bot.id,
    allowed,
    file?.name,
    file?.updatedAt,
    file?.file.objectKey,
  ]);
  return (
    <ShareQuestion
      key={key}
      {...{ bot, source, close, send }}
      file={allowed ? file : undefined}
      readGrant={bucket.readGrant}
    />
  );
}

async function readApproved(
  file: ReadyFile,
  readGrant: (id: number) => Promise<{ readUrl: string }>,
  signal: AbortSignal
) {
  const { readUrl } = await readGrant(file.id);
  if (signal.aborted) throw new Error('Cancelled');
  if (!readUrl.startsWith('https://'))
    throw new Error('Secure source required');
  const response = await fetch(readUrl, {
    credentials: 'omit',
    signal,
  });
  if (!response.ok) throw new Error('Read failed');
  const body = await readPreviewText(response, { limit });
  if (signal.aborted) throw new Error('Cancelled');
  if (
    !body ||
    body.includes('\u0000') ||
    new TextEncoder().encode(body).length !== file.file.size
  ) {
    throw new Error('Unsupported file');
  }
  return body;
}

function ShareQuestion({
  bot,
  source,
  close,
  send,
  file,
  readGrant,
}: Props & {
  file?: ReadyFile;
  readGrant: (id: number) => Promise<{ readUrl: string }>;
}) {
  const showToast = useToast();
  const [reading, setReading] = useState(false);
  const pending = useRef<AbortController | null>(null);
  const live = useRef(false);
  useLayoutEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
      pending.current?.abort();
      pending.current = null;
    };
  }, []);

  // Native alerts report closure before confirmation. Web dialogs
  // report it after. Let both callbacks settle before handling cancel.
  const dismiss = () =>
    queueMicrotask(() => {
      if (live.current && !pending.current) close();
    });

  async function confirm() {
    if (!live.current || pending.current) return;
    if (!file) return close();
    const controller = new AbortController();
    pending.current = controller;
    setReading(true);
    // Resolve the same file as the Tlon viewer. The capability stays in the
    // existing reader and the expiring URL never enters settings or a poke.
    try {
      const body = await readApproved(file, readGrant, controller.signal);
      if (controller.signal.aborted) return;
      send({
        op: 'preview',
        bot: bot.id,
        name: source,
        label: file.name,
        updated: String(file.updatedAt),
        body,
      });
      close();
    } catch {
      if (controller.signal.aborted) return;
      showToast({
        message:
          'Couldn’t open this text file. Check its size, encoding and access.',
        duration: 5000,
      });
      close();
    }
  }

  if (reading) return null;
  return (
    <ConfirmDialog
      open
      onOpenChange={(open) => {
        if (!open) dismiss();
      }}
      title={
        !file
          ? 'Preview unavailable'
          : `Share ${file?.name} with ${bot.nickname}?`
      }
      description={
        !file
          ? 'Choose a ready text file of up to 32 KB. Other files share metadata only.'
          : `This saves the text of this version on your planet for ${bot.nickname}. Relevant excerpts can go to the model in your private DM. Turn off this file’s access to revoke it.`
      }
      confirmText={!file ? 'Close' : 'Share and chat'}
      cancelText="Cancel"
      onConfirm={() => void confirm()}
    />
  );
}
