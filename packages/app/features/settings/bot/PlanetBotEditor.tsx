import type * as api from '@tloncorp/api';
import type { BotSettingsChange } from '@tloncorp/shared/store';
import { ConfirmDialog } from '@tloncorp/ui';
import { useState } from 'react';

import {
  type SettingsRowModel,
  type SettingsSectionModel,
  SettingsListScreenView,
} from '../../../ui/components/SettingsList';
import { planetBotHeading } from './planetBotHeading';
import { type EntryDraft, pageTitles } from './planetBotSections';
import { formatBotTimestamp } from './planetBotSources';
import { useBotFileHistory } from './useBotFileHistory';
import { usePlanetBotModel } from './usePlanetBotModel';

const size = (text: string) => new TextEncoder().encode(text).length;

type Props = {
  draft: EntryDraft;
  data: api.VirtualBots;
  bot?: api.VirtualBot;
  busy: boolean;
  close: () => void;
  save: (change: BotSettingsChange) => void;
};

export function PlanetBotEditor({
  draft,
  data,
  bot,
  busy,
  close,
  save,
}: Props) {
  const [name, setName] = useState(
    draft.kind === 'profile'
      ? draft.nickname
      : 'name' in draft
        ? (draft.name ?? '')
        : ''
  );
  const [avatar, setAvatar] = useState(
    draft.kind === 'profile' ? draft.avatar : ''
  );
  const [bio, setBio] = useState(draft.kind === 'profile' ? draft.bio : '');
  const [body, setBody] = useState('body' in draft ? (draft.body ?? '') : '');
  const picker = usePlanetBotModel(data, draft, busy, bot?.nickname);
  const [confirm, setConfirm] = useState(false);
  const [originalHead] = useState(() =>
    draft.kind === 'file' && draft.name
      ? bot?.fileHeads?.[draft.name]
      : undefined
  );
  const history = useBotFileHistory({
    owner: data.owner,
    bot: bot?.id,
    head: originalHead,
    busy,
    stage: setBody,
    dirty: draft.kind === 'file' && body !== draft.body,
  });
  const sections: SettingsSectionModel[] = [];
  function field(
    key: string,
    title: string,
    input: NonNullable<SettingsRowModel['textField']>,
    footer?: string
  ) {
    sections.push({
      key,
      title,
      footer,
      rows: [
        {
          key,
          title,
          textField: input,
          disabled: busy,
          testID: `BotEditor:${key}`,
        },
      ],
    });
  }

  const id = bot?.id;
  let title: string;
  let valid = true;
  let submit: (() => void) | undefined;
  let remove: (() => void) | undefined;
  const label = name.trim();
  const { model } = picker;

  if (draft.kind === 'create' || draft.kind === 'profile') {
    title = draft.kind === 'create' ? 'Create bot' : 'Edit profile';
    const validName = !!label && size(label) <= 64;
    field(
      'nickname',
      'Name',
      {
        value: name,
        onChangeText: setName,
        placeholder: 'Bot name',
        capitalization: 'words',
      },
      name && !validName ? 'Enter a name of up to 64 bytes.' : undefined
    );
    valid = validName;
    if (draft.kind === 'create') {
      sections.push(...picker.sections);
      valid = valid && picker.valid;
      submit = () =>
        save({
          ...(picker.route ? { route: picker.route } : {}),
          mint: {
            nickname: label,
            harness: 'harness',
            avatar: null,
            model,
            persona: '',
          },
        });
    } else if (id) {
      field(
        'bio',
        'Bio',
        {
          value: bio,
          onChangeText: setBio,
          placeholder: 'What does this bot do?',
          lines: 3,
          capitalization: 'sentences',
        },
        size(bio) > 2048 ? 'Shorten the bio to 2 KB.' : undefined
      );
      const url = avatar.trim();
      const validAvatar =
        url === draft.avatar ||
        !url ||
        (/^(?:https:\/\/|\/apps\/groups\/)\S+$/i.test(url) &&
          !/\.svg(?:$|[?#])/i.test(url));
      field(
        'avatar',
        'Avatar URL',
        { value: avatar, onChangeText: setAvatar, placeholder: 'https://' },
        validAvatar
          ? 'This profile is visible to people who see this contact.'
          : 'Use an HTTPS or local app URL for a PNG or JPEG image.'
      );
      const edits = {
        ...(label !== draft.nickname ? { nickname: label } : {}),
        ...(url !== draft.avatar ? { avatar: url || null } : {}),
        ...(bio !== draft.bio ? { bio: bio || null } : {}),
      };
      valid =
        valid &&
        size(bio) <= 2048 &&
        validAvatar &&
        Object.keys(edits).length > 0;
      submit = () => save({ profile: { ship: id, edits } });
    }
  } else if (draft.kind === 'model') {
    title = 'Default model';
    sections.push(...picker.sections);
    valid = picker.valid;
    if (id)
      submit = () => {
        if (picker.route && draft.revision) {
          save({
            op: 'route',
            bot: id,
            body: model,
            ...picker.route,
            revision: draft.revision,
          });
        } else if (!data.providers) {
          save({ op: 'model', bot: id, body: model });
        }
      };
  } else {
    const { kind, fact } = draft;
    title = pageTitles[kind];
    const isMemory = kind === 'global' || kind === 'memory';
    const limit = isMemory ? 1024 : 32768;
    const original = draft.name;
    const validName = isMemory
      ? /^[a-z0-9_-]{1,64}$/.test(label)
      : !!label && size(label) <= 128;
    const facts = kind === 'global' ? data.global : bot?.memory;
    const forgotten = kind === 'global' ? data.forgotten : bot?.forgotten;
    const revision =
      fact?.revision ??
      (forgotten && Object.hasOwn(forgotten, label) ? forgotten[label] : '0');
    const current = facts?.find((entry) => entry.name === label);
    const document = kind === 'skill' ? bot?.skills : bot?.files;
    const duplicate =
      !original &&
      (isMemory ? !!current : !!document && Object.hasOwn(document, label));
    const changed =
      !!original &&
      (isMemory
        ? current?.revision !== fact?.revision
        : document?.[original] !== draft.body ||
          (kind === 'file' &&
            originalHead?.revision !== bot?.fileHeads?.[original]?.revision));
    if (!original) {
      field(
        'name',
        isMemory ? 'Topic' : 'Name',
        {
          value: name,
          onChangeText: setName,
          placeholder: isMemory
            ? 'timezone'
            : kind === 'file'
              ? 'notes.md'
              : 'summarize',
        },
        duplicate
          ? 'That name is already in use.'
          : isMemory
            ? 'Use up to 64 lowercase letters, digits, hyphens or underscores.'
            : size(label) > 128
              ? 'Shorten the name to 128 bytes.'
              : undefined
      );
    }
    field(
      'body',
      original || (isMemory ? 'Memory' : 'Contents'),
      {
        value: body,
        onChangeText: setBody,
        lines: isMemory ? 5 : 12,
        placeholder: isMemory ? 'What should be remembered?' : 'Write here…',
        capitalization: isMemory ? 'sentences' : 'none',
      },
      changed
        ? 'This entry changed while you were editing. Reopen it to review the latest version.'
        : size(body) > limit
          ? `Shorten this entry to ${limit / 1024} KB.`
          : kind === 'global'
            ? 'Applies to all your bots, including new ones.'
            : `Only for ${bot?.nickname}.`
    );
    if (history && !changed) sections.push(history);
    if (fact) {
      sections.push({
        key: 'provenance',
        title: 'Last updated',
        rows: [
          {
            key: 'source',
            title: fact.source || 'Owner',
            subtitle: formatBotTimestamp(fact.at),
            value: `Rev. ${fact.revision}`,
          },
          ...(fact.actor
            ? [
                {
                  key: 'actor',
                  title: fact.actor,
                  subtitle: fact.explicit
                    ? 'Explicitly saved'
                    : 'Learned automatically',
                },
              ]
            : []),
        ],
      });
    }
    valid =
      validName &&
      !duplicate &&
      !changed &&
      !!body.trim() &&
      size(body) <= limit &&
      body !== draft.body;
    const write = (text: string) => {
      const entry = { name: original ?? label, body: text };
      if (kind === 'global') {
        save({ op: kind, ...entry, revision });
      } else if (id) {
        if (kind === 'memory') {
          save({ op: kind, bot: id, ...entry, revision });
        } else if (kind === 'file' && bot?.fileHeads) {
          save({
            op: 'file',
            bot: id,
            ...entry,
            revision: originalHead?.revision ?? '0',
          });
        } else {
          save({ op: kind, bot: id, ...entry });
        }
      }
    };
    submit = () => write(body);
    if (original && !changed) remove = () => write('');
  }

  if (remove) {
    sections.push({
      key: 'remove',
      rows: [
        {
          key: 'delete',
          title: 'Delete entry',
          destructive: true,
          disabled: busy,
          onPress: () => setConfirm(true),
          testID: 'DeleteBotEntry',
        },
      ],
    });
  }
  return (
    <SettingsListScreenView
      title={
        draft.kind === 'global'
          ? `All bots · ${title}`
          : draft.kind === 'create'
            ? title
            : planetBotHeading(title, bot, data.bots)
      }
      sections={sections}
      maxWidth={600}
      showsBackOnWideWindows
      onBackPressed={() => {
        if (!busy) close();
      }}
      rightActions={[
        {
          id: 'save',
          text: busy ? 'Saving…' : draft.kind === 'create' ? 'Create' : 'Save',
          disabled: busy || !valid || !submit,
          prominent: true,
          onPress: valid && !busy ? submit : undefined,
          testID: 'SaveBotEntry',
        },
      ]}
    >
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title={`Delete “${label}”?`}
        description={
          draft.kind === 'global'
            ? 'All your bots will lose this shared memory.'
            : `This removes the entry from ${bot?.nickname}.`
        }
        confirmText="Delete"
        destructive
        onConfirm={() => {
          if (!busy) remove?.();
        }}
      />
    </SettingsListScreenView>
  );
}
