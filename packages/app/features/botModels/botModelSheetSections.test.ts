import { describe, expect, it, vi } from 'vitest';

import type {
  SettingsRowModel,
  SettingsSectionModel,
} from '../../ui/components/SettingsList';
import {
  type BotModelCatalog,
  type BotModelProvider,
  type CatalogFailure,
  buildBotModelSheetSections,
  failureLine,
  partialListingLine,
} from './botModelSheetSections';

const A = { provider: 'openrouter', model: 'vendor/model-a' };
const B = { provider: 'openrouter', model: 'vendor/model-b' };
const C = { provider: 'anthropic', model: 'prime-c' };

const openRouter: BotModelProvider = {
  id: 'openrouter',
  label: 'OpenRouter',
  models: [
    {
      id: A.model,
      name: 'Model A',
      pricing: { prompt: '0.000001', completion: '0.000002' },
    },
    { id: B.model, name: 'Model B' },
  ],
  loading: false,
  failure: null,
};
const anthropic: BotModelProvider = {
  id: 'anthropic',
  label: 'Anthropic',
  models: [{ id: C.model, name: 'Prime C' }],
  loading: false,
  failure: null,
};

const offer = (
  providers: BotModelProvider[] = [openRouter, anthropic],
  zdr = false,
  failure: CatalogFailure | null = null
): BotModelCatalog => ({ kind: 'offer', zdr, providers, failure });

function sections({
  pinned = null as typeof A | null,
  pinnedLabel = undefined as string | undefined,
  defaultLabel = 'Prime Default',
  defaultProvider = 'anthropic',
  catalog = offer(),
  hosted = true,
  custom = false,
  recommendedRank = new Map<string, number>(),
  zdrPrices = new Map<string, number>(),
  changing = null as string | null,
  status = null as string | null,
  search = '',
  onSelect = vi.fn(),
  openBotSettings = vi.fn(),
} = {}) {
  return buildBotModelSheetSections({
    pinned,
    pinnedLabel,
    defaultLabel,
    defaultProvider,
    catalog,
    hosted,
    custom,
    recommendedRank,
    zdrPrices,
    search,
    expandedProviders: new Set(),
    changing,
    status,
    onSelect,
    onExpand: vi.fn(),
    botSettings: { onPress: openBotSettings, external: false },
  });
}

const rows = (built: SettingsSectionModel[]) =>
  built.flatMap((section) => section.rows);
const row = (built: SettingsSectionModel[], key: string) =>
  rows(built).find((candidate) => candidate.key === key) as SettingsRowModel;
const titles = (built: SettingsSectionModel[]) =>
  rows(built).map((candidate) => candidate.title);
// A press as the list draws it: a disabled row has none.
const press = (candidate: SettingsRowModel) => {
  if (!candidate.disabled) candidate.onPress?.();
};
const checked = (built: SettingsSectionModel[]) =>
  rows(built)
    .filter((candidate) => candidate.selected)
    .map((candidate) => candidate.key);

describe('buildBotModelSheetSections', () => {
  it('lists the default first, then each provider’s models in the bot’s order', () => {
    const built = sections();
    expect(built.map((section) => section.title)).toEqual([
      undefined,
      'OpenRouter',
      'Anthropic',
    ]);
    expect(titles(built)).toEqual([
      'Use bot default',
      'Model A',
      'Model B',
      'Prime C',
    ]);
    expect(row(built, 'default').subtitle).toBe('Prime Default');
  });

  it('prices a model from the bot’s entry', () => {
    expect(row(sections(), `openrouter:${A.model}`).subtitle).toBe(
      `${A.model} · ~$1.2 / 1m`
    );
    expect(row(sections(), `openrouter:${B.model}`).subtitle).toBe(B.model);
  });

  it('ranks by Hosting’s recommendations when they are cached, and keeps the bot’s order without them', () => {
    const ranked = sections({ recommendedRank: new Map([[B.model, 0]]) });
    expect(titles(ranked).slice(1, 3)).toEqual(['Model B', 'Model A']);
    expect(row(ranked, `openrouter:${B.model}`).value).toBe('Recommended');
    expect(row(sections(), `openrouter:${B.model}`).value).toBeUndefined();
  });

  it('shows the loading line while the providers are read', () => {
    expect(titles(sections({ catalog: { kind: 'loading' } }))).toEqual([
      'Use bot default',
      'Loading models…',
    ]);
  });

  it('gives a failed read the bot’s text and a Retry row', () => {
    const onRetry = vi.fn();
    const built = sections({
      catalog: { kind: 'failed', message: 'The bot is busy.', onRetry },
    });
    expect(titles(built)).toEqual([
      'Use bot default',
      'The bot is busy.',
      'Retry',
    ]);
    row(built, 'failed:retry').onPress!();
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('keeps a cached list in view beside a failed refresh of the offer', () => {
    const onRetry = vi.fn();
    const built = sections({
      catalog: offer([openRouter], false, {
        message: "Couldn't load your models. Try again in a moment.",
        onRetry,
      }),
    });
    expect(titles(built)).toEqual([
      'Use bot default',
      "Couldn't load your models. Try again in a moment.",
      'Retry',
      'Model A',
      'Model B',
    ]);
    row(built, 'failed:retry').onPress!();
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('links a hosted bot with nothing to list to bot settings', () => {
    const openBotSettings = vi.fn();
    const built = sections({ catalog: offer([]), openBotSettings });
    expect(titles(built)).toEqual([
      'Use bot default',
      'Add a provider key in bot settings to use other models.',
    ]);
    row(built, 'none').onPress!();
    expect(openBotSettings).toHaveBeenCalledTimes(1);
  });

  it('tells a self-run bot with nothing to list to connect a provider', () => {
    const built = sections({ catalog: offer([]), hosted: false });
    expect(titles(built)).toEqual([
      'Use bot default',
      'Connect a provider on your bot to use other models.',
    ]);
    expect(row(built, 'none').onPress).toBeUndefined();
  });

  it('names OpenRouter when zero data retention leaves nothing to list', () => {
    expect(titles(sections({ catalog: offer([], true) }))[1]).toBe(
      'Zero data retention is on, and only OpenRouter models support it. To use other models, add an OpenRouter key in bot settings, or send /zdr off to turn it off for this chat. If it stays on, the bot default requires it, and changing that in bot settings affects other chats too.'
    );
    expect(
      titles(sections({ catalog: offer([], true), hosted: false }))[1]
    ).toBe(
      'Zero data retention is on, and only OpenRouter models support it. To use other models, connect OpenRouter on your bot, or send /zdr off to turn it off for this chat. If it stays on, the bot default requires it, and changing that on your bot affects other chats too.'
    );
    expect(
      row(sections({ catalog: offer([], true) }), 'none').onPress
    ).toBeDefined();
  });

  it('points a custom endpoint to /model, alone or under its list', () => {
    expect(titles(sections({ catalog: offer([]), custom: true }))).toEqual([
      'Use bot default',
      'To use another model, send /model in this chat.',
    ]);
    expect(titles(sections({ custom: true })).at(-1)).toBe(
      'To use another model, send /model in this chat.'
    );
  });

  it('says once that only eligible models are listed under zero data retention, priced only from Hosting', () => {
    const zdr = offer([{ ...openRouter }], true);
    const built = sections({ catalog: zdr });
    expect(titles(built)).toEqual([
      'Use bot default',
      'Zero data retention is on, so only models that support it are listed. Send /zdr off to turn it off for this chat. If it stays on, the bot default requires it, and changing that in bot settings affects other chats too.',
      'Model A',
      'Model B',
    ]);
    expect(titles(sections({ catalog: zdr, hosted: false }))[1]).toBe(
      'Zero data retention is on, so only models that support it are listed. Send /zdr off to turn it off for this chat. If it stays on, the bot default requires it, and changing that on your bot affects other chats too.'
    );
    expect(row(built, `openrouter:${A.model}`).subtitle).toBe(A.model);
    expect(row(built, `openrouter:${A.model}`).value).toBe('ZDR');

    const priced = sections({
      catalog: zdr,
      zdrPrices: new Map([[A.model, 0.5]]),
    });
    expect(row(priced, `openrouter:${A.model}`).subtitle).toBe(
      `${A.model} · from $0.50 / 1m`
    );
  });

  it('says how to see the rest of a cut listing', () => {
    const built = sections({
      catalog: offer([
        { ...openRouter, note: partialListingLine('openrouter') },
        anthropic,
      ]),
    });
    expect(built[1].footer).toBe(
      'Showing the first 1,024. Send /models openrouter all in the chat for the rest.'
    );
    expect(built[2].footer).toBeUndefined();
  });

  it('lists a working provider beside a failed one, which offers Retry', () => {
    const onRetry = vi.fn();
    const built = sections({
      catalog: offer([
        openRouter,
        {
          ...anthropic,
          models: [],
          failure: { message: 'No key for anthropic.', onRetry },
        },
      ]),
    });
    expect(titles(built)).toEqual([
      'Use bot default',
      'Model A',
      'Model B',
      'No key for anthropic.',
      'Retry',
    ]);
    expect(built.at(-1)!.title).toBe('Anthropic');
    row(built, 'anthropic:failed:retry').onPress!();
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('keeps a provider’s cached models in view beside its failed refresh', () => {
    const built = sections({
      catalog: offer([
        {
          ...openRouter,
          failure: { message: 'Not now.', onRetry: vi.fn() },
        },
        anthropic,
      ]),
    });
    expect(titles(built)).toEqual([
      'Use bot default',
      'Model A',
      'Model B',
      'Not now.',
      'Retry',
      'Prime C',
    ]);
  });

  it('still shows a failed provider while a search is typed', () => {
    const built = sections({
      search: 'prime',
      catalog: offer([
        {
          ...openRouter,
          models: [],
          failure: { message: 'No key for openrouter.', onRetry: vi.fn() },
        },
        anthropic,
      ]),
    });
    expect(titles(built)).toEqual([
      'Use bot default',
      'No key for openrouter.',
      'Retry',
      'Prime C',
    ]);
    expect(
      titles(
        sections({
          search: 'nothing matches',
          catalog: offer([
            {
              ...anthropic,
              models: [],
              failure: { message: 'Refused.', onRetry: vi.fn() },
            },
            openRouter,
          ]),
        })
      )
    ).toEqual(['Use bot default', 'Refused.', 'Retry', 'No models found.']);
  });

  it('draws instructions and the bot’s reasons in full', () => {
    const failure = { message: 'A long reason.', onRetry: vi.fn() };
    const built = [
      ...sections({ catalog: offer([], true) }),
      ...sections({ catalog: offer([], true), hosted: false }),
      ...sections({ catalog: offer([openRouter], true) }),
      ...sections({ catalog: { kind: 'failed', ...failure } }),
      ...sections({
        catalog: offer([{ ...anthropic, models: [], failure }]),
      }),
      ...sections({ status: "Couldn't reach your bot." }),
    ];
    const prose = rows(built).filter(
      (candidate) =>
        candidate.title.startsWith('Zero data retention is on') ||
        candidate.title === 'A long reason.' ||
        candidate.title === "Couldn't reach your bot."
    );
    expect(prose).toHaveLength(6);
    expect(prose.every((candidate) => candidate.expanded === true)).toBe(true);
  });

  it('shows a provider still being read as loading beside the others', () => {
    const built = sections({
      catalog: offer([openRouter, { ...anthropic, models: [], loading: true }]),
    });
    expect(titles(built).at(-1)).toBe('Loading models…');
  });

  it('checks the default alone for a conversation that follows it', () => {
    const built = sections();
    expect(checked(built)).toEqual(['default']);
    expect(row(built, 'default').disabled).toBe(true);
  });

  it('checks the pinned model alone, which cannot be picked again', () => {
    const built = sections({ pinned: A });
    expect(checked(built)).toEqual([`openrouter:${A.model}`]);
    expect(row(built, `openrouter:${A.model}`).disabled).toBe(true);
    expect(row(built, 'default').disabled).toBe(false);
  });

  it('draws an inherited default the listing leaves out only under the default row, where nothing picks it', () => {
    const onSelect = vi.fn();
    const gpt = { provider: 'openai', model: 'gpt-4.1' };
    const built = sections({
      defaultLabel: 'text-embedding-3-small',
      catalog: offer([
        {
          id: 'openai',
          label: 'OpenAI',
          models: [{ id: gpt.model, name: 'GPT-4.1' }],
          loading: false,
          failure: null,
        },
      ]),
      onSelect,
    });
    expect(row(built, 'default')).toMatchObject({
      subtitle: 'text-embedding-3-small',
      selected: true,
    });
    expect(checked(built)).toEqual(['default']);
    expect(
      rows(built).filter(
        (candidate) =>
          candidate.key.includes('text-embedding-3-small') ||
          candidate.title.includes('text-embedding-3-small')
      )
    ).toEqual([]);
    rows(built).forEach(press);
    expect(onSelect.mock.calls).toEqual([[gpt, `openai:${gpt.model}`]]);
  });

  it('keeps a listed default an ordinary row, so the conversation can be pinned to it', () => {
    const onSelect = vi.fn();
    const built = sections({ defaultLabel: 'Model A', onSelect });
    const listed = row(built, `openrouter:${A.model}`);
    expect(listed.selected).toBeFalsy();
    expect(listed.disabled).toBeFalsy();
    press(listed);
    expect(onSelect.mock.calls).toEqual([[A, `openrouter:${A.model}`]]);
  });

  describe('under zero data retention', () => {
    const zdrOffer = offer([openRouter], true);

    it('disables “Use bot default” for a pinned conversation whose default is not on OpenRouter, and says why', () => {
      const onSelect = vi.fn();
      const built = sections({ pinned: A, catalog: zdrOffer, onSelect });
      const own = row(built, 'default');
      expect(own).toMatchObject({
        subtitle: 'Not available with zero data retention.',
        disabled: true,
        selected: false,
      });
      expect(own.fullContrast).toBeFalsy();
      press(own);
      expect(onSelect).not.toHaveBeenCalled();
    });

    it.each(['openrouter', 'basic'])(
      'keeps “Use bot default” for a %s default',
      (defaultProvider) => {
        const onSelect = vi.fn();
        const built = sections({
          pinned: A,
          defaultProvider,
          catalog: zdrOffer,
          onSelect,
        });
        expect(row(built, 'default')).toMatchObject({
          subtitle: 'Prime Default',
          disabled: false,
        });
        press(row(built, 'default'));
        expect(onSelect.mock.calls).toEqual([[null, 'default']]);
      }
    );

    it('checks the default as before for a conversation that follows it', () => {
      const built = sections({ catalog: zdrOffer });
      expect(row(built, 'default')).toMatchObject({
        subtitle: 'Prime Default',
        selected: true,
        disabled: true,
        fullContrast: true,
      });
    });
  });

  it('keeps “Use bot default” for a pinned conversation without zero data retention, whatever the default', () => {
    const onSelect = vi.fn();
    const built = sections({ pinned: A, onSelect });
    expect(row(built, 'default')).toMatchObject({
      subtitle: 'Prime Default',
      disabled: false,
    });
    press(row(built, 'default'));
    expect(onSelect.mock.calls).toEqual([[null, 'default']]);
  });

  it('draws the checked row at full contrast, and no other', () => {
    const contrast = (built: SettingsSectionModel[]) =>
      rows(built)
        .filter((candidate) => candidate.fullContrast)
        .map((candidate) => candidate.key);
    expect(contrast(sections())).toEqual(['default']);
    expect(contrast(sections({ pinned: A }))).toEqual([
      `openrouter:${A.model}`,
    ]);
    // While a change is out the others dim; the current choice does not.
    const changing = sections({ pinned: A, changing: `anthropic:${C.model}` });
    expect(contrast(changing)).toEqual([`openrouter:${A.model}`]);
  });

  describe('a pinned model', () => {
    const top = (built: SettingsSectionModel[]) =>
      built.find((section) => section.key === 'default')!.rows;

    it('sits under the default, as its provider lists it, and not again there', () => {
      const built = sections({ pinned: A });
      expect(top(built).map((candidate) => candidate.title)).toEqual([
        'Use bot default',
        'Model A',
      ]);
      const listedRow = row(sections(), `openrouter:${A.model}`);
      expect(top(built)[1]).toMatchObject({
        key: `openrouter:${A.model}`,
        title: listedRow.title,
        subtitle: listedRow.subtitle,
        selected: true,
      });
      expect(titles(built)).toEqual([
        'Use bot default',
        'Model A',
        'Model B',
        'Prime C',
      ]);
      expect(
        rows(built).filter((candidate) => candidate.title === 'Model A')
      ).toHaveLength(1);
    });

    it('keeps its zero data retention tag', () => {
      const built = sections({ pinned: A, catalog: offer([openRouter], true) });
      expect(top(built)[1].value).toBe('ZDR');
    });

    it('is named by its label and provider when no listing has it', () => {
      const typed = { provider: 'xai', model: 'grok-typed' };
      for (const catalog of [
        offer(),
        { kind: 'loading' } as const,
        { kind: 'failed', message: 'No.', onRetry: vi.fn() } as const,
      ]) {
        const built = sections({
          pinned: typed,
          pinnedLabel: 'grok-typed',
          catalog,
        });
        expect(top(built)[1]).toMatchObject({
          key: 'xai:grok-typed',
          title: 'grok-typed',
          subtitle: 'xAI (Grok)',
          selected: true,
          disabled: true,
        });
        expect(checked(built)).toEqual(['xai:grok-typed']);
      }
    });

    it('is a search result like the others while a search is typed', () => {
      // Matching only it: it shows, checked, and nothing says none were found.
      const only = sections({ pinned: A, search: 'model a' });
      expect(titles(only)).toEqual(['Use bot default', 'Model A']);
      expect(checked(only)).toEqual([`openrouter:${A.model}`]);

      // Matching others but not it: it is hidden; nothing need be checked.
      const others = sections({ pinned: A, search: 'prime' });
      expect(titles(others)).toEqual(['Use bot default', 'Prime C']);
      expect(checked(others)).toEqual([]);

      // Matching it and others: it stays on top, not again below.
      expect(titles(sections({ pinned: A, search: 'model' }))).toEqual([
        'Use bot default',
        'Model A',
        'Model B',
      ]);
    });

    it('says no models were found exactly when neither it nor any other matches', () => {
      expect(titles(sections({ pinned: A, search: 'nothing' }))).toEqual([
        'Use bot default',
        'No models found.',
      ]);
      const alone = offer([{ ...anthropic }]);
      expect(
        titles(sections({ pinned: C, catalog: alone, search: 'nothing' }))
      ).toEqual(['Use bot default', 'No models found.']);
      expect(
        titles(sections({ pinned: C, catalog: alone, search: 'prime' }))
      ).toEqual(['Use bot default', 'Prime C']);
    });

    it('matches one no listing has by its label, id and provider', () => {
      const typed = { provider: 'xai', model: 'grok-typed' };
      const search = (query: string) =>
        titles(
          sections({ pinned: typed, pinnedLabel: 'Grok Typed', search: query })
        );
      expect(search('grok')).toEqual(['Use bot default', 'Grok Typed']);
      expect(search('xai')).toEqual(['Use bot default', 'Grok Typed']);
      expect(search('nothing')).toEqual([
        'Use bot default',
        'No models found.',
      ]);
    });

    it('keeps a cut listing’s line in a search that finds only it', () => {
      const cut = offer([
        { ...openRouter, note: partialListingLine('openrouter') },
        anthropic,
      ]);
      const built = sections({ pinned: A, catalog: cut, search: 'model a' });
      expect(titles(built)).toEqual(['Use bot default', 'Model A']);
      expect(built.map((section) => section.footer).filter(Boolean)).toEqual([
        partialListingLine('openrouter'),
      ]);
      // With others found too, the line stays under its provider.
      const both = sections({ pinned: A, catalog: cut, search: 'model' });
      expect(both[1]).toMatchObject({
        title: 'OpenRouter',
        footer: partialListingLine('openrouter'),
      });
    });

    it('leaves the rest of a long list collapsed behind See all', () => {
      const many = Array.from({ length: 8 }, (_, index) => ({
        id: `vendor/m${index}`,
        name: `M${index}`,
      }));
      const built = sections({
        pinned: { provider: 'openrouter', model: 'vendor/m6' },
        catalog: offer([{ ...openRouter, models: many }]),
      });
      expect(top(built)[1].title).toBe('M6');
      expect(titles(built).slice(2)).toEqual([
        'M0',
        'M1',
        'M2',
        'M3',
        'M4',
        'See all 7 models',
      ]);
    });

    it('takes its provider’s place when it is all that provider lists', () => {
      const built = sections({ pinned: C });
      expect(built.map((section) => section.title)).toEqual([
        undefined,
        'OpenRouter',
      ]);
      expect(top(built)[1]).toMatchObject({
        title: 'Prime C',
        subtitle: C.model,
      });
    });

    it('keeps its provider’s failure and cut-listing line', () => {
      const built = sections({
        pinned: A,
        catalog: offer([
          {
            ...openRouter,
            note: partialListingLine('openrouter'),
            failure: { message: 'Not now.', onRetry: vi.fn() },
          },
        ]),
      });
      expect(titles(built)).toEqual([
        'Use bot default',
        'Model A',
        'Model B',
        'Not now.',
        'Retry',
      ]);
      expect(built[1].footer).toBe(partialListingLine('openrouter'));
    });
  });

  it('sends the row’s choice, and null for the default', () => {
    const onSelect = vi.fn();
    const built = sections({ pinned: A, onSelect });
    row(built, 'default').onPress!();
    row(built, `anthropic:${C.model}`).onPress!();
    expect(onSelect.mock.calls).toEqual([
      [null, 'default'],
      [C, `anthropic:${C.model}`],
    ]);
  });

  it('marks the tapped row and disables every row while a change is out', () => {
    const built = sections({ pinned: A, changing: `anthropic:${C.model}` });
    expect(row(built, `anthropic:${C.model}`).title).toBe('Changing…');
    expect(
      rows(built)
        .filter((candidate) => candidate.onPress)
        .every((candidate) => candidate.disabled)
    ).toBe(true);
  });

  it('shows why the last change failed above the list', () => {
    const built = sections({ status: "Couldn't reach your bot." });
    expect(titles(built)[0]).toBe("Couldn't reach your bot.");
  });
});

describe('failureLine', () => {
  const error = (errorType: string, message = '') =>
    ({ type: 'error', errorType, message }) as never;
  const thrown = (reason: string) => ({ reason, reported: false }) as never;

  it.each([
    [error('refused', 'That model needs a key.'), 'That model needs a key.'],
    [error('invalid', 'Too long.'), 'Too long.'],
    [error('refused'), 'Your bot refused the change.'],
    [error('invalid'), 'Your bot refused the change.'],
    [error('harness-offline'), "Your bot isn't running right now."],
    [
      error('unsupported'),
      "Your bot didn't accept the change. It may need an update.",
    ],
    [
      error('expired'),
      "Couldn't confirm the model change. Check the model shown here in a moment.",
    ],
    [
      thrown('timeout'),
      "Couldn't confirm the model change. Check the model shown here in a moment.",
    ],
    [
      thrown('lost'),
      "Couldn't confirm the model change. Check the model shown here in a moment.",
    ],
    [thrown('nack'), "Couldn't reach your bot."],
  ])('%#: %s', (failure, line) => {
    expect(failureLine(failure)).toBe(line);
  });
});
