import type { BotFileHead, BotFileRevision } from '@tloncorp/api';
import { loadBotFileRevision } from '@tloncorp/shared/store';
import { useState } from 'react';

import type { SettingsSectionModel } from '../../../ui/components/SettingsList';
import { formatBotTimestamp } from './planetBotSources';

type Options = {
  owner: string;
  bot?: string;
  head?: BotFileHead;
  busy: boolean;
  stage: (text: string) => void;
  dirty: boolean;
};

// Older text is a preview. Restoring it stages a new edit and still requires
// Save against the head revision that was current when the file was opened.
export function useBotFileHistory({
  owner,
  bot,
  head,
  busy,
  stage,
  dirty,
}: Options) {
  const [preview, setPreview] = useState<BotFileRevision>();
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const section: SettingsSectionModel = {
    key: 'history',
    title: 'Version history',
    rows: [],
  };
  if (!head || !bot || Number(head.revision) < 1) return null;
  const current = Number(head.revision);
  const shown = Number(preview?.revision ?? current);
  const disabled = busy || loading;
  const read = async (version: number) => {
    if (disabled || version < 1 || version > current) return;
    setFailed(false);
    if (version === current) {
      setPreview(undefined);
      return;
    }
    setLoading(true);
    try {
      const selected = await loadBotFileRevision(
        owner,
        bot,
        head.id,
        String(version)
      );
      setPreview(selected);
    } catch {
      setFailed(true);
    }
    setLoading(false);
  };
  section.rows.push({
    key: 'revision',
    title: `Version ${shown} of ${current}`,
    subtitle: preview
      ? `${preview.author} · ${formatBotTimestamp(preview.at)}`
      : 'Current version',
    testID: 'BotFileVersion',
  });
  if (shown > 1)
    section.rows.push({
      key: 'previous',
      title: 'Previous version',
      action: true,
      disabled,
      onPress: () => void read(shown - 1),
      testID: 'BotFilePrevious',
    });
  if (preview) {
    section.rows.push(
      {
        key: 'next',
        title: 'Next version',
        action: true,
        disabled,
        onPress: () => void read(shown + 1),
        testID: 'BotFileNext',
      },
      {
        key: 'preview',
        title: 'Previous contents',
        disabled: true,
        textField: { value: preview.body, lines: 8, onChangeText: () => {} },
        testID: 'BotFilePreview',
      },
      {
        key: 'restore',
        title: 'Use this version',
        action: true,
        disabled: disabled || dirty,
        onPress: () => {
          stage(preview.body);
          setPreview(undefined);
          setFailed(false);
        },
        testID: 'BotFileRestore',
      }
    );
    section.footer = dirty
      ? 'Save or discard your current changes to restore a version.'
      : 'Use this version to put the text in your editor. Save it as a new version when ready.';
  }
  if (loading) section.footer = 'Loading version…';
  if (failed)
    section.footer =
      'Couldn’t load this version. Reopen the file and try again.';
  return section;
}
