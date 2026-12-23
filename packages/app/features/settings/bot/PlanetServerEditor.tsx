import { useRef, useState } from 'react';

import {
  type SettingsRowModel,
  type SettingsSectionModel,
  SettingsListScreenView,
} from '../../../ui/components/SettingsList';

function validEndpoint(value: string) {
  try {
    const url = new URL(value);
    return (
      value.startsWith('https://') &&
      !url.username &&
      !url.password &&
      !url.port &&
      !url.hash &&
      !/\s/.test(value) &&
      url.hostname.includes('.') &&
      /[a-z]$/i.test(url.hostname)
    );
  } catch {
    return false;
  }
}

export function PlanetServerEditor({
  add,
  close,
  allBots,
}: {
  add: (
    name: string,
    url: string,
    secret: string
  ) => Promise<string | undefined>;
  close: (permission?: string) => void;
  allBots: boolean;
}) {
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [secret, setSecret] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);
  const saving = useRef(false);
  const valid =
    !!name.trim() && validEndpoint(url.trim()) && !/\s/.test(secret.trim());
  const submit = async () => {
    if (!valid || saving.current) return;
    saving.current = true;
    setPending(true);
    setError(false);
    const token = secret.trim();
    setSecret('');
    try {
      const permission = await add(name.trim(), url.trim(), token);
      close(permission);
    } catch {
      setError(true);
    }
    setPending(false);
    saving.current = false;
  };
  const field = (
    key: string,
    title: string,
    textField: SettingsRowModel['textField'],
    footer?: string
  ): SettingsSectionModel => ({
    key,
    title,
    footer,
    rows: [
      {
        key,
        title,
        textField,
        disabled: pending,
        testID: `ServiceField:${key}`,
      },
    ],
  });
  const sections = [
    field('name', 'Name', {
      value: name,
      onChangeText: setName,
      placeholder: 'Project tracker',
      maxLength: 100,
      capitalization: 'words',
    }),
    field(
      'url',
      'MCP server URL',
      {
        value: url,
        onChangeText: setUrl,
        placeholder: 'https://example.com/mcp',
        maxLength: 2048,
      },
      'Use an HTTPS endpoint you trust. Keep credentials out of the URL.'
    ),
    field(
      'token',
      'Bearer token (optional)',
      {
        value: secret,
        onChangeText: setSecret,
        secure: true,
        placeholder: 'Token',
        maxLength: 8192,
      },
      allBots
        ? 'Your planet keeps the token. All current and future bots can use this server. Choose specific bots and workspaces after adding it.'
        : 'The planet sends this token with requests. Bots receive tool results only. Access starts off for all bots.'
    ),
  ];
  if (error)
    sections.push({
      key: 'error',
      rows: [
        {
          key: 'error',
          title:
            'Couldn’t verify this server. Check your connections before trying again.',
          expanded: true,
        },
      ],
    });
  return (
    <SettingsListScreenView
      title="Add MCP server"
      sections={sections}
      maxWidth={600}
      showsBackOnWideWindows
      onBackPressed={() => {
        if (!pending) close();
      }}
      rightActions={[
        {
          id: 'add',
          text: pending ? 'Adding…' : 'Add',
          disabled: pending || !valid,
          prominent: true,
          onPress: () => void submit(),
          testID: 'SavePlanetServer',
        },
      ]}
    />
  );
}
