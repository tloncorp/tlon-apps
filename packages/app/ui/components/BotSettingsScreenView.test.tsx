import React from 'react';
import { type ReactTestRenderer, act, create } from 'react-test-renderer';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import type { McpProviderRow } from '../../lib/mcpProviders';
import { BotSettingsScreenView } from './BotSettingsScreenView';
import {
  SettingsListScreenView,
  type SettingsSectionModel,
} from './SettingsList';

vi.mock('@tloncorp/ui', () => ({
  triggerHaptic: vi.fn(),
  ConfirmDialog: 'ConfirmDialog',
}));
vi.mock('./McpProviderLogo', () => ({ McpProviderLogo: 'McpProviderLogo' }));
vi.mock('./SettingsList', () => ({
  SettingsListScreenView: 'SettingsListScreenView',
}));

const providers: McpProviderRow[] = [
  { id: 'github', displayName: 'GitHub', status: 'connected' },
  { id: 'google-drive', displayName: 'Google Drive', status: 'not-connected' },
  { id: 'google-calendar', displayName: 'Calendar', status: 'expired' },
  { id: 'airtable', displayName: 'Airtable', status: 'not-connected' },
];

let tree: ReactTestRenderer;
const connect = vi.fn();

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  connect.mockClear();
});
afterEach(() => {
  act(() => tree.unmount());
  vi.unstubAllGlobals();
});

function screen(rows: McpProviderRow[]) {
  return (
    <BotSettingsScreenView
      available
      busyProviderId={null}
      initialLoading={false}
      onBackPressed={vi.fn()}
      onConnectProvider={connect}
      onDisconnectProvider={vi.fn()}
      onRefresh={vi.fn()}
      providers={rows}
      refreshing={false}
      showUnavailableNotice={false}
    />
  );
}

function render(rows = providers) {
  act(() => {
    tree = create(screen(rows));
  });
}

function sections(): SettingsSectionModel[] {
  return tree.root.findByType(SettingsListScreenView).props.sections;
}

const rows = (key: string) => sections().find((s) => s.key === key)!.rows;
const filter = (query: string) =>
  act(() => rows('search')[0].textField!.onChangeText(query));

it('filters only available services by partial name or provider ID, preserving order and actions', () => {
  render();
  expect(sections().map((s) => s.key)).toEqual([
    'connected',
    'search',
    'available',
  ]);
  filter(' GooGLe ');
  expect(rows('connected').map((row) => row.title)).toEqual(['GitHub']);
  expect(rows('available').map((row) => row.title)).toEqual([
    'Google Drive',
    'Calendar',
  ]);
  filter('DRIv');
  expect(rows('available').map((row) => row.title)).toEqual(['Google Drive']);
  expect(connect).not.toHaveBeenCalled();
  rows('available')[0].onPress?.();
  expect(connect).toHaveBeenCalledWith('google-drive');
});

it('keeps the filter editable with no matches and restores every option on clear', () => {
  render();
  filter('github');
  expect(rows('available')).toEqual([
    { key: 'no-matches', title: 'No matching services' },
  ]);
  filter('');
  expect(rows('available').map((row) => row.key)).toEqual([
    'google-drive',
    'google-calendar',
    'airtable',
  ]);
});

it('keeps the query when a matching service becomes connected', () => {
  render();
  filter('google');
  const updated = providers.map((provider) =>
    provider.id === 'google-drive'
      ? { ...provider, status: 'connected' as const }
      : provider
  );
  act(() => {
    tree.update(screen(updated));
  });
  expect(rows('search')[0].textField?.value).toBe('google');
  expect(rows('connected').map((row) => row.title)).toEqual([
    'GitHub',
    'Google Drive',
  ]);
  expect(rows('available').map((row) => row.title)).toEqual(['Calendar']);
});

it('omits search when there is nothing to connect', () => {
  render([providers[0]]);
  expect(sections().map((s) => s.key)).toEqual(['connected']);
});
