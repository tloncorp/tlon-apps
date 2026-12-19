import * as api from '@tloncorp/api';
import { useState } from 'react';

import { SettingsListScreenView } from '../../../ui/components/SettingsList';
import { RecurringTaskEditorView } from '../../../ui/components/RecurringTasks';
import {
  cronExpressionFor,
  newTaskDraft,
  parseEditableSchedule,
} from '../../../ui/components/automationTaskDraft';

import { taskDestination, taskDestinations } from './planetBotSources';

export function PlanetBotTaskEditor({
  bot,
  botLabel,
  owner,
  sources,
  pick,
  task,
  busy,
  close,
  save,
}: {
  bot: api.VirtualBot;
  botLabel: string;
  owner: string;
  sources: api.VirtualBots['sources'];
  pick?: boolean;
  task?: api.VirtualBotTask;
  busy: boolean;
  close: () => void;
  save: (edit: api.VirtualBotEdit) => void;
}) {
  // Freeze the target, revision, clock and request id with the open draft.
  // A provider refresh or uncertain acknowledgement must not create a
  // second task or change the meaning of "9 am".
  const [workspace, setWorkspace] = useState(task?.workspace);
  const [query, setQuery] = useState('');
  const [name] = useState(() => task?.id ?? api.newAutomationRequestId());
  const [timezone] = useState(
    () =>
      task?.timezone ||
      bot.timezone ||
      Intl.DateTimeFormat().resolvedOptions().timeZone ||
      'UTC'
  );
  const [draft, setDraft] = useState(() => {
    const initial = newTaskDraft(owner);
    if (!task) return initial;
    return {
      ...initial,
      prompt: task.label,
      schedule: parseEditableSchedule({
        kind: 'cron',
        expr: task.schedule,
        tz: timezone,
      }),
    };
  });
  const prompt = draft.prompt.trim();
  const schedule = draft.schedule
    ? cronExpressionFor(draft.schedule)
    : task?.schedule;
  const deliveryMode = task?.deliveryMode ?? 'announce';
  const live = bot.tasks.find((item) => item.id === name);
  const slots = (bot.coordination?.channels ?? []).filter((slot) =>
    bot.taskChannels?.includes(slot.id)
  );
  const stale =
    (!!task &&
      (!live ||
        live.revision !== task.revision ||
        live.workspace?.id !== workspace?.id ||
        live.workspace?.threadId !== workspace?.threadId ||
        live.workspace?.since !== workspace?.since)) ||
    (!task && !!live) ||
    (!!workspace &&
      !slots.some(
        (slot) => slot.id === workspace.id && slot.since === workspace.since
      ));
  if (pick && !workspace) {
    const options = taskDestinations(sources, slots, query);
    return (
      <SettingsListScreenView
        title={`${botLabel} · Choose a chat`}
        onBackPressed={close}
        showsBackOnWideWindows
        maxWidth={600}
        search={{
          value: query,
          onChangeText: setQuery,
          placeholder: 'Find a chat or paste a message link',
          testID: 'BotTaskDestination',
        }}
        sections={[
          {
            key: 'destinations',
            title: options.length ? 'Deliver to' : 'No eligible chats',
            footer:
              'Only joined chats are listed. Paste a link to a message posted since this bot joined to reply in its thread.',
            rows: options.map(({ id, since, threadId, title, subtitle }) => ({
              key: 'to-' + id,
              title,
              subtitle,
              testID: `BotTaskTo:${id}`,
              disabled: busy,
              onPress: () =>
                setWorkspace({ id, since, ...(threadId ? { threadId } : {}) }),
            })),
          },
        ]}
      />
    );
  }
  const locked =
    !bot.taskControls || !bot.tools.includes('schedule') || !!stale;
  const disabled =
    locked ||
    !prompt ||
    !schedule ||
    draft.schedule?.days.length === 0 ||
    (!!task &&
      (!task.revision ||
        (task.label === prompt && task.schedule === schedule)));

  return (
    <RecurringTaskEditorView
      title={task ? 'Edit task' : 'New task'}
      botLabel={botLabel}
      draft={draft}
      onChange={setDraft}
      onBack={() => {
        if (busy) return;
        if (pick && !task) {
          setWorkspace(undefined);
          // A new audience always starts from an empty draft.
          setDraft(newTaskDraft(owner));
        } else close();
      }}
      disabled={busy || locked}
      showName={false}
      notice={
        stale
          ? 'This task changed. Reopen it to see the latest version.'
          : locked
            ? 'Scheduling is off for this bot.'
            : workspace
              ? deliveryMode === 'none'
                ? 'This runs quietly. Only enter information that is safe to share with the chat.'
                : `Everyone in this chat can read the result. ${botLabel} can use these instructions and enabled public tools.`
              : undefined
      }
      scheduleLabel={task?.schedule}
      timezone={timezone}
      destinationLabel={
        workspace
          ? taskDestination(sources, workspace)
          : deliveryMode === 'none'
            ? 'Quiet run · errors only'
            : task?.thread
              ? 'Original DM thread'
              : `DM with ${botLabel}`
      }
      save={{
        label: task ? 'Save' : 'Create',
        busy,
        disabled,
        onPress: () => {
          if (!schedule || disabled || busy || (pick && !workspace)) return;
          const args = {
            bot: bot.id,
            name,
            ...(workspace ? { workspace } : {}),
            timing: { schedule, timezone, prompt, deliveryMode },
          };
          if (task) {
            if (task.revision)
              save({ op: 'reschedule', ...args, revision: task.revision });
          } else {
            save({ op: 'schedule', ...args });
          }
        },
      }}
    />
  );
}
