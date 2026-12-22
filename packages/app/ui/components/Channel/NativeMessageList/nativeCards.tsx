import {
  type ButtonIntent,
  type ButtonStyle,
  resolveColors,
} from '@tloncorp/ui';
import type * as db from '@tloncorp/shared/db';
import {
  type A2UIBlockData,
  type BlockData,
  convertContent,
} from '@tloncorp/shared/logic';
import {
  type ReactElement,
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Image } from 'react-native';
import { getTokenValue, useTheme, useThemeName } from 'tamagui';
import { useGroupPreview } from '@tloncorp/shared/store';
import type { A2UI } from '@tloncorp/shared/logic';

import { useCalm, useContact } from '../../../contexts/appDataContext';
import { getContrastingColor, getGroupTitle } from '../../../utils';
import { getDefaultInnerSigilSize } from '../../Avatar';
import { CHOICE_ACCENT_COLORS } from '../../PostContent/A2UIBlock';
import { getA2UIEntityAvatarSize } from '../../PostContent/A2UIEntityRow';
import { getBundledMcpLogo } from '../../McpProviderLogo';
import { nativeAvatarBackground, nativeSigil } from './messageRows';

import {
  selectA2UIPostContent,
  useA2UIPostContext,
} from '../../ChatMessage/useA2UIPostContext';
import { getA2UIEntityIndent } from '../../PostContent/A2UIEntityRow';
import {
  A2UI_CARD_PADDING,
  A2UI_CARD_PADDING_TOP,
  A2UI_CARD_RADIUS,
  A2UI_INNER_CARD,
  A2UI_TYPE,
  type A2UICardButtonTone,
  type A2UIResultTone,
  getA2UICardButtonStyle,
} from '../../PostContent/a2uiCardParts';
import type { A2UICardNode } from '../../PostContent/a2uiCardModel';
import {
  usePostContent,
  usePostLastEditContent,
} from '../../PostContent/contentUtils';
import {
  useMcpConnectMenu,
  useMcpProviders,
} from '../../PostContent/McpConnectControl';
import { useA2UICard } from '../../PostContent/useA2UICard';
import type { A2UIActionCompletion } from '../../../contexts/componentsKits';
import {
  SmallChoiceSheet,
  type SmallChoiceProps,
  type SmallChoiceState,
  useSmallChoice,
} from '../../PostContent/useSmallChoice';
import { hasRenderableA2UIStoryFallback } from '../../PostContent/a2uiRenderability';
import {
  type NativeTextStyle,
  type TypeSize,
  nativeTextStyle,
} from './nativeTextStyle';

/** Text in a native card: its string, resolved style and colour. */
export type NativeCardText = {
  text: string;
  style: NativeTextStyle;
  color: string;
  align?: 'center';
  maxLines?: number;
  /** A2UI_TEXT_BREAKING: push-out line breaking on iOS, balanced on Android. */
  pushOut?: true;
};

/**
 * A card's description (A2UICardNode) with every token resolved to the value
 * the React view would draw, for the native list to lay out and draw.
 */
export type NativeCardNode =
  | {
      kind: 'text';
      text: NativeCardText;
      flex?: number;
      marginTop?: number;
      marginLeft?: number;
    }
  | {
      kind: 'kicker';
      text: NativeCardText;
      icon?: { name: string; color: string };
      status?: NativeCardText;
      flex?: number;
      marginTop?: number;
    }
  | { kind: 'status'; text: NativeCardText }
  | {
      kind: 'result';
      text: NativeCardText;
      background: string;
      iconColor: string;
      marginTop?: number;
    }
  | {
      kind: 'row';
      gap: number;
      marginTop?: number;
      marginLeft?: number;
      /** Edge to edge across its inner card, under a hairline. */
      footerLine?: { inset: number; paddingTop: number; border: string };
      alignItems: string;
      justifyContent: string;
      wrap: boolean;
      fullWidth: boolean;
      flex?: number;
      children: NativeCardNode[];
    }
  | {
      kind: 'column';
      alignItems: string;
      justifyContent: string;
      flex?: number;
      marginTop?: number;
      children: NativeCardNode[];
    }
  | {
      kind: 'card';
      radius: number;
      paddingTop: number;
      paddingX: number;
      paddingBottom: number;
      border: string;
      background: string;
      marginTop?: number;
      flex?: number;
      child: NativeCardNode | null;
    }
  | { kind: 'divider'; color: string; marginTop?: number; flex?: number }
  | {
      kind: 'link';
      id: string;
      text: NativeCardText;
      chevron: boolean;
      opacity: number;
      disabled: boolean;
      marginTop?: number;
    }
  | {
      kind: 'button';
      id: string;
      text: NativeCardText;
      background: string | null;
      border: string | null;
      borderWidth: number;
      height: number;
      radius: number;
      paddingX: number;
      /** Shares its row equally, or two to a line. */
      fill: 'row' | 'pair' | null;
      flex?: number;
      alignSelf: string;
      opacity: number;
      disabled: boolean;
      marginTop?: number;
      /** The press it makes, when not its card's button of this id. */
      tap?: string;
      /** Its action is running: a spinner in place of the label. */
      loading?: boolean;
    }
  /** A2UIEntityRow: avatar, name and handle (with any detail). */
  | {
      kind: 'entity';
      avatar: NativeCardAvatar;
      name: NativeCardText;
      handle: NativeCardText;
      compact: boolean;
      marginTop?: number;
    }
  /** An icon list item (A2UIMenuRow), edge to edge in its card. */
  | {
      kind: 'listItem';
      text: NativeCardText;
      subtitle: NativeCardText | null;
      icon: { name: string; color: string };
      iconBackground: string;
      background: string;
      border: string;
      inset: number;
      first: boolean;
      marginTop?: number;
    }
  /**
   * A Choice: rows in one bordered card when there are several, else a card
   * of its own. Compact rows carry a mark; the others an icon tile and a
   * description.
   */
  | {
      kind: 'choice';
      id: string;
      grouped: boolean;
      compact: boolean;
      border: string;
      background: string;
      marginTop?: number;
      options: NativeChoiceOption[];
    }
  /**
   * A compact questionnaire (SmallChoiceControl): marked rows, a row for an
   * answer of one's own, and a footer with its submit button.
   */
  | {
      kind: 'smallChoice';
      border: string;
      background: string;
      marginTop?: number;
      options: NativeChoiceOption[];
      submit: NativeCardNode;
    }
  /**
   * McpConnectMenu: service rows (or a row to see them all) in an option
   * card, with its buttons stacked in the footer.
   */
  | {
      kind: 'mcpConnect';
      border: string;
      background: string;
      marginTop?: number;
      /** Held while the services load, so the card does not jump. */
      minHeight: number;
      /** The services are loading: a spinner in a row of its own. */
      loading: boolean;
      rows: NativeMenuRow[];
      buttons: NativeCardNode[];
    }
  /** A part the native list does not draw yet. */
  | { kind: 'unsupported'; label: string; marginTop?: number };

/**
 * An avatar in a card, resolved: an image, else a sigil on its colour, else
 * a letter on its colour (a group's TextAvatar).
 */
export type NativeCardAvatar = {
  size: number;
  radius: number;
  background: string;
  image: string | null;
  sigil: string | null;
  letter: NativeCardText | null;
};

/** What a person or group row shows, from the hooks A2UIEntityRow uses. */
type EntityLook = {
  name: string;
  background: string;
  image: string | null;
  /** Whose sigil to draw, sized for the row it is in. */
  sigilOf: string | null;
  letter: NativeCardText | null;
};

export type NativeChoiceOption = {
  id: string;
  /** The press it makes, as "<control>:<id>". */
  tap: string;
  label: NativeCardText;
  description: NativeCardText | null;
  icon: { name: string; color: string; background: string } | null;
  /** The row's own border (a single option's card), if any. */
  cardBorder: { color: string; width: number } | null;
  background: string;
  /** A compact row's mark. */
  mark: {
    selected: boolean;
    fill: string;
    border: string;
    check: string;
    /** A circle when one answer is allowed, a rounded square when several. */
    radius: number;
  } | null;
  /** The plus before an empty free-text row, in this colour. */
  plus: string | null;
  /** The check after a selected rich row. */
  check: string | null;
  divider: boolean;
  opacity: number;
  disabled: boolean;
};

/** An A2UIMenuRow: something before the label, the label, something after. */
export type NativeMenuRow = {
  /** The press it makes, as "<control>:<id>". */
  tap: string;
  minHeight: number;
  paddingY: number;
  background: string;
  /** The hairline along its bottom, inside its height. */
  divider: string | null;
  opacity: number;
  logo: {
    url: string | null;
    /** McpProviderLogo's fallback: a bundled SVG (by provider id), a bundled
     * image, else the first letter; drawn when there is no URL or it fails. */
    svg: string | null;
    image: string | null;
    letter: NativeCardText | null;
    background: string;
    border: string;
    radius: number;
  } | null;
  label: NativeCardText;
  subtitle: NativeCardText | null;
  mark: NonNullable<NativeChoiceOption['mark']> | null;
  pill: { text: NativeCardText; background: string } | null;
  chevron: string | null;
};

/** One A2UI block of a post, as the native list draws it. */
export type NativeCard = {
  node: NativeCardNode | null;
  /** Shown under the card when automatic provisioning failed. */
  retry: { pending: boolean; button: NativeCardNode } | null;
};

/** What a post with bot cards shows: its blocks and each card in them. */
export type NativeCardPost = {
  content: BlockData[];
  cards: Map<A2UIBlockData, NativeCard>;
};

export type NativeCardLookup = (post: db.Post) => NativeCardPost | null;

/** A press on a native card's control. */
export type NativeCardPress = {
  postId: string;
  card: number;
  control: 'button' | 'choice' | 'smallChoice' | 'mcp' | 'retry';
  id?: string;
  optionId?: string;
};

type CardHandlers = Pick<
  ReturnType<typeof useA2UICard>,
  'pressButton' | 'pressChoice' | 'retryAutoProvision'
> & {
  smallChoices: Map<string, SmallChoiceHandlers>;
  mcpMenus: Map<string, McpMenuHandlers>;
};

type McpMenuHandlers = Pick<
  ReturnType<typeof useMcpConnectMenu>,
  'toggleProvider' | 'navigate' | 'configure' | 'complete'
>;

/** What a service menu shows, from its state in useMcpConnectMenu. */
type McpMenuView = {
  loading: boolean;
  minHeight: number;
  rows: {
    id: string;
    name: string;
    logoUrl: string | null;
    connected: boolean;
    selected: boolean;
    enabled: boolean;
  }[];
  /** The row to see every service: after the rows, or in place of them. */
  seeAll: { label: string; disabled: boolean } | null;
  buttons: {
    action: 'submit' | 'complete';
    label: string;
    tone: A2UICardButtonTone;
    disabled: boolean;
    loading: boolean;
  }[];
};

type SmallChoiceHandlers = Pick<
  SmallChoiceState,
  'toggle' | 'handleSubmit' | 'openCustomInput'
>;

/** What a questionnaire shows, from its state in useSmallChoice. */
type SmallChoiceView = {
  options: { id: string; label: string; selected: boolean }[];
  custom: { label: string; filled: boolean } | null;
  isSingleSelect: boolean;
  disabled: boolean;
  submitDisabled: boolean;
  submitLabel: string;
};

/**
 * Bot cards for the native list, with the hooks a chat message gives them.
 * Pass `lookupCards` to buildNativeMessageRows, render `controllers` beside
 * the list (each draws nothing), and send the list's card presses to
 * `pressCard`. Posts with cards draw without them until their controller
 * reports, as a chat message does before its group loads.
 */
export function useNativeCards(
  posts: db.Post[],
  /** What each post's actions were answered with, as Scroller gives them. */
  completions?: ReadonlyMap<string, A2UIActionCompletion>
): {
  lookupCards: NativeCardLookup;
  controllers: ReactElement[];
  pressCard: (press: NativeCardPress) => void;
} {
  const [results, setResults] = useState(
    () => new Map<string, NativeCardPost>()
  );
  const handlers = useRef(new Map<string, CardHandlers[]>());

  const cardPosts = useMemo(
    () => posts.filter((post) => mayHaveCards(post)),
    [posts]
  );

  const report = useCallback((postId: string, result: NativeCardPost) => {
    setResults((previous) =>
      previous.get(postId) === result
        ? previous
        : new Map(previous).set(postId, result)
    );
  }, []);

  const register = useCallback(
    (postId: string, index: number, cardHandlers: CardHandlers | null) => {
      const list = handlers.current.get(postId) ?? [];
      if (cardHandlers) {
        list[index] = cardHandlers;
      } else {
        delete list[index];
      }
      handlers.current.set(postId, list);
    },
    []
  );

  const lookupCards = useCallback<NativeCardLookup>(
    (post) => results.get(post.id) ?? null,
    [results]
  );

  const pressCard = useCallback((press: NativeCardPress) => {
    const card = handlers.current.get(press.postId)?.[press.card];
    if (!card) return;
    switch (press.control) {
      case 'button':
        if (press.id) card.pressButton(press.id);
        return;
      case 'choice': {
        // The list names a choice's option as "<choice><US><option>".
        const [choiceId, optionId] = (press.id ?? '').split('\u001f');
        if (choiceId && optionId) {
          card.pressChoice(choiceId, optionId);
        }
        return;
      }
      case 'smallChoice': {
        // "<questionnaire><US><option|custom|submit><US><option id>".
        const [componentId, action, optionId] = (press.id ?? '').split(
          '\u001f'
        );
        const choice = componentId
          ? card.smallChoices.get(componentId)
          : undefined;
        if (!choice) return;
        if (action === 'option' && optionId) choice.toggle(optionId);
        if (action === 'custom') choice.openCustomInput();
        if (action === 'submit') void choice.handleSubmit();
        return;
      }
      case 'mcp': {
        // "<menu><US><toggle|navigate|submit|complete><US><service id>".
        const [componentId, action, providerId] = (press.id ?? '').split(
          '\u001f'
        );
        const menu = componentId ? card.mcpMenus.get(componentId) : undefined;
        if (!menu) return;
        if (action === 'toggle' && providerId) menu.toggleProvider(providerId);
        if (action === 'navigate') menu.navigate(providerId || undefined);
        if (action === 'submit') void menu.configure();
        if (action === 'complete') void menu.complete();
        return;
      }
      case 'retry':
        card.retryAutoProvision();
        return;
    }
  }, []);

  const controllers = useMemo(
    () =>
      cardPosts.map((post) => (
        <PostCardsController
          key={post.id}
          post={post}
          a2uiActionCompletion={completions?.get(post.id)}
          onResult={report}
          register={register}
        />
      )),
    [cardPosts, completions, register, report]
  );

  return { lookupCards, controllers, pressCard };
}

// Cards are in a post's blob; a post without one has none.
function mayHaveCards(post: db.Post) {
  return Boolean(post.blob);
}

const PostCardsController = memo(function PostCardsController({
  post,
  a2uiActionCompletion,
  onResult,
  register,
}: {
  post: db.Post;
  a2uiActionCompletion?: A2UIActionCompletion;
  onResult: (postId: string, result: NativeCardPost) => void;
  register: (
    postId: string,
    index: number,
    handlers: CardHandlers | null
  ) => void;
}) {
  const postContent = usePostContent(post);
  const {
    canRenderA2UI,
    canUseHostedBotControls,
    hasRenderableA2UIContent,
    contentContext,
  } = useA2UIPostContext({ post, postContent, a2uiActionCompletion });
  const lastEditContent = usePostLastEditContent(post);
  const shownContent =
    post.editStatus === 'failed' ? lastEditContent : postContent;
  const blobContent = useMemo(
    () => convertContent(undefined, post.blob ?? undefined),
    [post.blob]
  );
  const content = useMemo(
    () =>
      selectA2UIPostContent(shownContent, {
        blobContent,
        hasBrowserCard: postContent.some(
          (block) => block.type === 'browser-card'
        ),
        canRenderA2UI,
        hasRenderableA2UIContent,
        hasRenderableStoryFallback: hasRenderableA2UIStoryFallback(
          postContent,
          canUseHostedBotControls
        ),
      }),
    [
      blobContent,
      canRenderA2UI,
      canUseHostedBotControls,
      hasRenderableA2UIContent,
      postContent,
      shownContent,
    ]
  );
  const blocks = useMemo(
    () =>
      content.filter((block): block is A2UIBlockData => block.type === 'a2ui'),
    [content]
  );
  const [cards, setCards] = useState<(NativeCard | undefined)[]>([]);
  const setCard = useCallback((index: number, card: NativeCard) => {
    setCards((previous) => {
      if (previous[index] === card) return previous;
      const next = [...previous];
      next[index] = card;
      return next;
    });
  }, []);

  useEffect(() => {
    if (blocks.some((_, index) => !cards[index])) return;
    onResult(post.id, {
      content,
      cards: new Map(blocks.map((block, index) => [block, cards[index]!])),
    });
  }, [blocks, cards, content, onResult, post.id]);

  return (
    <>
      {blocks.map((block, index) => (
        <CardController
          key={index}
          block={block}
          context={contentContext}
          postId={post.id}
          index={index}
          onCard={setCard}
          register={register}
        />
      ))}
    </>
  );
});

function CardController({
  block,
  context,
  postId,
  index,
  onCard,
  register,
}: {
  block: A2UIBlockData;
  context: ReturnType<typeof useA2UIPostContext>['contentContext'];
  postId: string;
  index: number;
  onCard: (index: number, card: NativeCard) => void;
  register: (
    postId: string,
    index: number,
    handlers: CardHandlers | null
  ) => void;
}) {
  const card = useA2UICard(block, context);
  const colors = useCardTokens();
  const entities = useMemo(
    () => (card.node ? collectEntities(card.node) : []),
    [card.node]
  );
  const smallChoiceNodes = useMemo(
    () => (card.node ? collectNodes(card.node, 'smallChoice') : []),
    [card.node]
  );
  const [smallChoices, setSmallChoices] = useState(
    () => new Map<string, SmallChoiceView>()
  );
  const reportSmallChoice = useCallback((id: string, view: SmallChoiceView) => {
    setSmallChoices((previous) => new Map(previous).set(id, view));
  }, []);
  const mcpNodes = useMemo(
    () => (card.node ? collectNodes(card.node, 'mcpConnect') : []),
    [card.node]
  );
  const [mcpMenus, setMcpMenus] = useState(
    () => new Map<string, McpMenuView>()
  );
  const reportMcpMenu = useCallback((id: string, view: McpMenuView) => {
    setMcpMenus((previous) => new Map(previous).set(id, view));
  }, []);
  const [mcpHandlers] = useState(() => new Map<string, McpMenuHandlers>());
  const [smallChoiceHandlers] = useState(
    () => new Map<string, SmallChoiceHandlers>()
  );
  const [looks, setLooks] = useState(() => new Map<string, EntityLook>());
  const reportLook = useCallback((key: string, look: EntityLook) => {
    setLooks((previous) =>
      previous.get(key) === look ? previous : new Map(previous).set(key, look)
    );
  }, []);
  const native = useMemo<NativeCard>(
    () => ({
      node: card.node
        ? toNativeCardNode(card.node, {
            ...colors,
            entities: looks,
            smallChoices,
            mcpMenus,
          })
        : null,
      retry: card.autoProvisionRetry
        ? {
            pending: card.autoProvisionRetry.pending,
            button: retrySetupButton(colors),
          }
        : null,
    }),
    [card.autoProvisionRetry, card.node, colors, looks, mcpMenus, smallChoices]
  );
  // A questionnaire draws from its state, which arrives a render later.
  const ready =
    smallChoiceNodes.every((node) => smallChoices.has(node.component.id)) &&
    mcpNodes.every((node) => mcpMenus.has(node.component.id));
  useEffect(() => {
    if (ready) onCard(index, native);
  }, [index, native, onCard, ready]);
  const { pressButton, pressChoice, retryAutoProvision } = card;
  useEffect(() => {
    register(postId, index, {
      pressButton,
      pressChoice,
      retryAutoProvision,
      smallChoices: smallChoiceHandlers,
      mcpMenus: mcpHandlers,
    });
    return () => register(postId, index, null);
  }, [
    index,
    postId,
    pressButton,
    pressChoice,
    register,
    retryAutoProvision,
    smallChoiceHandlers,
    mcpHandlers,
  ]);
  return (
    <>
      {mcpNodes.map((node) => (
        <McpMenuController
          key={node.component.id}
          node={node}
          selectionsPending={Boolean(card.selectionsPending)}
          surfaceId={card.surfaceId}
          onAction={card.onA2UIAction}
          onView={reportMcpMenu}
          handlers={mcpHandlers}
        />
      ))}
      {smallChoiceNodes.map((node) => (
        <SmallChoiceController
          key={node.component.id}
          node={node}
          onSubmit={card.submitSmallChoice}
          sourcePostId={card.sourcePostId}
          surfaceId={card.surfaceId}
          onView={reportSmallChoice}
          handlers={smallChoiceHandlers}
        />
      ))}
      {entities.map((entity) => (
        <EntityResolver
          key={entityKey(entity)}
          entity={entity}
          onLook={reportLook}
        />
      ))}
    </>
  );
}

/**
 * Keeps a questionnaire's state for the native list: reports what it shows,
 * takes its presses, and opens the sheet for an answer of one's own.
 */
function SmallChoiceController({
  node,
  onSubmit,
  sourcePostId,
  surfaceId,
  onView,
  handlers,
}: {
  node: Extract<A2UICardNode, { kind: 'smallChoice' }>;
  onSubmit: SmallChoiceProps['onSubmit'];
  sourcePostId?: string;
  surfaceId: string;
  onView: (id: string, view: SmallChoiceView) => void;
  handlers: Map<string, SmallChoiceHandlers>;
}) {
  const choice = useSmallChoice({
    component: node.component,
    canSend: node.canSend,
    consumedSelection: node.consumedSelection,
    onSubmit,
    sourcePostId,
    surfaceId,
  });
  const id = node.component.id;
  const view: SmallChoiceView = {
    options: node.component.options.map((option) => ({
      id: option.id,
      label: option.label,
      selected: choice.isOptionSelected(option),
    })),
    custom: choice.hasCustomRow
      ? choice.displayedCustomTopics.length
        ? { label: choice.displayedCustomTopicSummary, filled: true }
        : { label: choice.customChoiceLabel, filled: false }
      : null,
    isSingleSelect: choice.isSingleSelect,
    disabled: choice.disabled,
    submitDisabled: choice.submitDisabled,
    submitLabel: node.component.submitLabel,
  };
  // The hook's values are new every render; report only a change.
  const viewKey = JSON.stringify(view);
  useEffect(() => {
    onView(id, JSON.parse(viewKey));
  }, [id, onView, viewKey]);
  // Presses go to this render's handlers.
  useEffect(() => {
    handlers.set(id, choice);
  });
  useEffect(() => () => void handlers.delete(id), [handlers, id]);
  return <SmallChoiceSheet choice={choice} />;
}

/**
 * Keeps a service menu's state for the native list, as McpConnectControl
 * does: loads the services, reports what it shows and takes its presses.
 */
function McpMenuController({
  node,
  selectionsPending,
  surfaceId,
  onAction,
  onView,
  handlers,
}: {
  node: Extract<A2UICardNode, { kind: 'mcpConnect' }>;
  selectionsPending: boolean;
  surfaceId: string;
  onAction: ReturnType<typeof useA2UICard>['onA2UIAction'];
  onView: (id: string, view: McpMenuView) => void;
  handlers: Map<string, McpMenuHandlers>;
}) {
  const { failed, loading, providersLoaded, providers, refreshProviders } =
    useMcpProviders();
  const menu = useMcpConnectMenu({
    component: node.component,
    selectionsPending,
    surfaceId,
    configuredProviderIds: node.configuredProviderIds,
    completionConsumed: node.completionConsumed,
    completionSelection: node.completionSelection,
    failed,
    loading,
    providersLoaded,
    onConfigure: node.canConfigure ? onAction : undefined,
    onComplete: node.canComplete ? onAction : undefined,
    onNavigate: onAction,
    onRefreshProviders: refreshProviders,
    providers,
  });
  const id = node.component.id;
  const showRows = !menu.loading && !menu.failed && menu.providerRows.length;
  const view: McpMenuView = {
    loading: menu.loading,
    minHeight: menu.loadingMinHeight ?? 0,
    rows: showRows
      ? menu.providerRows.map((row) => ({
          id: row.provider.id,
          name: row.provider.displayName,
          logoUrl: row.provider.logoUrl ?? null,
          connected: row.connected,
          selected: row.selected,
          enabled: row.enabled,
        }))
      : [],
    seeAll: menu.loading
      ? null
      : !showRows
        ? { label: 'See all services', disabled: menu.seeAllDisabled }
        : menu.showSeeAll
          ? { label: node.component.seeAllLabel, disabled: menu.seeAllDisabled }
          : null,
    buttons: [
      ...(menu.showSubmit
        ? [
            {
              action: 'submit' as const,
              label: node.component.submitLabel,
              tone: (menu.showCompletion
                ? 'secondary'
                : 'primary') as A2UICardButtonTone,
              disabled: menu.submitDisabled,
              loading: menu.submitting,
            },
          ]
        : []),
      ...(menu.completionLabel
        ? [
            {
              action: 'complete' as const,
              label: menu.completionLabel,
              tone: 'primary' as A2UICardButtonTone,
              disabled: menu.completionDisabled,
              loading: menu.completionAction.pending,
            },
          ]
        : []),
    ],
  };
  // The hook's values are new every render; report only a change.
  const viewKey = JSON.stringify(view);
  useEffect(() => {
    onView(id, JSON.parse(viewKey));
  }, [id, onView, viewKey]);
  // Presses go to this render's handlers.
  useEffect(() => {
    handlers.set(id, menu);
  });
  useEffect(() => () => void handlers.delete(id), [handlers, id]);
  return null;
}

function collectNodes<K extends A2UICardNode['kind']>(
  node: A2UICardNode,
  kind: K
): Extract<A2UICardNode, { kind: K }>[] {
  const found: Extract<A2UICardNode, { kind: K }>[] = [];
  const visit = (current: A2UICardNode | null) => {
    if (!current) return;
    if (current.kind === kind) {
      found.push(current as Extract<A2UICardNode, { kind: K }>);
    } else if (current.kind === 'row' || current.kind === 'column') {
      current.children.forEach(visit);
    } else if (current.kind === 'card') {
      visit(current.child);
    }
  };
  visit(node);
  return found;
}

function entityKey(entity: A2UI.TextEntity) {
  return `${entity.type}:${entity.id}`;
}

function collectEntities(node: A2UICardNode): A2UI.TextEntity[] {
  const found = new Map<string, A2UI.TextEntity>();
  const visit = (current: A2UICardNode | null) => {
    if (!current) return;
    if (current.kind === 'entity') {
      found.set(entityKey(current.entity), current.entity);
    } else if (current.kind === 'row' || current.kind === 'column') {
      current.children.forEach(visit);
    } else if (current.kind === 'card') {
      visit(current.child);
    }
  };
  visit(node);
  return [...found.values()];
}

// A2UIEntityRow's ShipRow and GroupRow: the name and avatar they would draw.
function EntityResolver({
  entity,
  onLook,
}: {
  entity: A2UI.TextEntity;
  onLook: (key: string, look: EntityLook) => void;
}) {
  return entity.type === 'ship' ? (
    <ShipResolver entity={entity} onLook={onLook} />
  ) : (
    <GroupResolver entity={entity} onLook={onLook} />
  );
}

function ShipResolver({
  entity,
  onLook,
}: {
  entity: A2UI.TextEntity;
  onLook: (key: string, look: EntityLook) => void;
}) {
  const contact = useContact(entity.id);
  const { disableNicknames, disableAvatars } = useCalm();
  const themeName = useThemeName();
  const look = useMemo<EntityLook>(() => {
    const background = nativeAvatarBackground(contact, themeName);
    const image = contact?.avatarImage;
    return {
      name:
        (disableNicknames ? undefined : contact?.nickname) ||
        entity.name ||
        entity.id,
      background,
      image: image && !disableAvatars && !image.endsWith('.svg') ? image : null,
      sigilOf: entity.id,
      letter: null,
    };
  }, [contact, disableAvatars, disableNicknames, entity, themeName]);
  useEffect(() => {
    onLook(entityKey(entity), look);
  }, [entity, look, onLook]);
  return null;
}

function GroupResolver({
  entity,
  onLook,
}: {
  entity: A2UI.TextEntity;
  onLook: (key: string, look: EntityLook) => void;
}) {
  const { data: group } = useGroupPreview(entity.id);
  const { disableNicknames } = useCalm();
  const theme = useTheme();
  const secondaryBackground = theme.secondaryBackground.val;
  const look = useMemo<EntityLook>(() => {
    const title = group?.title || entity.name || entity.id;
    const image = group?.iconImage;
    // GroupAvatar at a small size: its image, else its title's first letter.
    const background = group?.iconImageColor ?? secondaryBackground;
    return {
      name: title,
      background,
      image: image && !image.endsWith('.svg') ? image : null,
      sigilOf: null,
      letter: {
        text:
          (group
            ? getGroupTitle(group, disableNicknames)
            : title)?.[0]?.toUpperCase() ?? 'G',
        style: SYSTEM_16,
        color: getContrastingColor(background),
      },
    };
  }, [disableNicknames, entity, group, secondaryBackground]);
  useEffect(() => {
    onLook(entityKey(entity), look);
  }, [entity, look, onLook]);
  return null;
}

// TextAvatar's letter: the system font at 16, no line height of its own.
const SYSTEM_16: NativeTextStyle = {
  fontSize: 16,
  lineHeight: 0,
  letterSpacing: 0,
  fontWeight: '400',
  fontFamily: null,
  trimTop: 0,
  trimBottom: 0,
};

type CardTokens = {
  color: (token: string) => string;
  entities?: Map<string, EntityLook>;
  smallChoices?: Map<string, SmallChoiceView>;
  mcpMenus?: Map<string, McpMenuView>;
};

function useCardTokens(): Required<Pick<CardTokens, 'color'>> {
  const theme = useTheme();
  return useMemo(
    () => ({
      color: (token: string) => {
        if (!token.startsWith('$')) return token;
        const value = (theme as Record<string, { val: string } | undefined>)[
          token.slice(1)
        ]?.val;
        if (value == null) {
          throw new Error(`No theme colour for ${token}`);
        }
        return value;
      },
    }),
    [theme]
  );
}

// Text's size token, with A2UI_TYPE's overrides; `trimmed={false}` drops the
// size's trim unless the caller trims as ButtonText does.
function cardTextStyle(
  size: TypeSize,
  override: Partial<(typeof A2UI_TYPE)[keyof typeof A2UI_TYPE]> | undefined,
  trimmed = false
): NativeTextStyle {
  const base = nativeTextStyle(size);
  return {
    ...base,
    ...(override?.fontSize != null ? { fontSize: override.fontSize } : null),
    ...(override?.lineHeight != null
      ? { lineHeight: override.lineHeight }
      : null),
    ...(override && 'fontWeight' in override && override.fontWeight
      ? { fontWeight: override.fontWeight }
      : null),
    ...(override &&
    'letterSpacing' in override &&
    override.letterSpacing != null
      ? { letterSpacing: override.letterSpacing }
      : null),
    trimTop: trimmed ? base.trimTop : 0,
    trimBottom: trimmed ? base.trimBottom : 0,
  };
}

// a2uiCardParts' resultColors.
function resultColors(tone: A2UIResultTone | undefined) {
  switch (tone) {
    case 'positive':
      return {
        background: '$positiveBackground',
        foreground: '$positiveActionText',
      };
    case 'destructive':
      return {
        background: '$negativeBackground',
        foreground: '$negativeActionText',
      };
    default:
      return { background: '$secondaryBackground', foreground: '$primaryText' };
  }
}

/** A bundled asset's URI, as an Image would load it. */
function assetUri(source: number | string | null) {
  if (source === null) return null;
  if (typeof source === 'string') return source;
  return Image.resolveAssetSource(source)?.uri ?? null;
}

/**
 * A2UIBlock's "Retry setup": a medium outline secondary Button.Frame. While
 * the retry runs it only stops taking presses, as the frame does.
 */
function retrySetupButton({ color }: CardTokens): NativeCardNode {
  const colors = resolveColors('secondary', 'outline', false);
  return {
    kind: 'button',
    id: '',
    tap: 'retry:',
    text: {
      text: 'Retry setup',
      style: cardTextStyle('$label/l', undefined, true),
      color: color(colors.foreground),
      maxLines: 1,
    },
    background:
      colors.background === 'transparent' ? null : color(colors.background),
    border: colors.border === 'transparent' ? null : color(colors.border),
    borderWidth: 1,
    height: 56,
    radius: 12,
    paddingX: 16,
    fill: null,
    alignSelf: 'flex-start',
    opacity: 1,
    disabled: false,
  };
}

/** An A2UICardButton in a card's footer, filling its width. */
function cardButton(
  { color }: CardTokens,
  label: string,
  tone: A2UICardButtonTone,
  disabled: boolean,
  tap: string,
  loading = false
): NativeCardNode {
  const style = getA2UICardButtonStyle(tone);
  const colors = resolveColors(
    style.intent as ButtonIntent,
    style.fill as ButtonStyle,
    disabled
  );
  // A primary button that can't be used yet sits on the light fill.
  const surface =
    disabled && style.fill === 'solid' ? '$secondaryBackground' : style.surface;
  return {
    kind: 'button',
    id: '',
    tap,
    text: {
      text: label,
      style: cardTextStyle('$label/l', A2UI_TYPE.labelStrong, true),
      color: color(colors.foreground),
      maxLines: 1,
    },
    background: surface
      ? color(surface)
      : colors.background === 'transparent'
        ? null
        : color(colors.background),
    border: surface
      ? color(surface)
      : colors.border === 'transparent'
        ? null
        : color(colors.border),
    borderWidth: style.fill === 'solid' ? 1 : 0,
    height: 44,
    radius: 12,
    paddingX: 16,
    fill: null,
    alignSelf: 'stretch',
    opacity: disabled && style.fill !== 'solid' ? 0.5 : 1,
    disabled,
    loading,
  };
}

/** Resolves a card's description to the values the React view draws. */
export function toNativeCardNode(
  node: A2UICardNode,
  tokens: CardTokens
): NativeCardNode {
  const { color } = tokens;
  const convert = (child: A2UICardNode) => toNativeCardNode(child, tokens);
  const statusText = (label: string, tone: A2UIResultTone | undefined) => ({
    text: label,
    style: cardTextStyle('$label/m', A2UI_TYPE.kicker),
    color: color(tone ? resultColors(tone).foreground : '$secondaryText'),
  });
  switch (node.kind) {
    case 'text':
      return {
        kind: 'text',
        text: {
          text: node.text,
          style: cardTextStyle(node.size, node.textStyle),
          color: color(node.color),
          ...(node.textAlign ? { align: node.textAlign } : null),
          pushOut: true,
        },
        flex: node.flex,
        marginTop: node.marginTop,
        marginLeft: node.alignUnderEntity
          ? getA2UIEntityIndent(node.compactEntity)
          : undefined,
      };
    case 'kicker':
      return {
        kind: 'kicker',
        text: {
          text: node.text,
          style: cardTextStyle('$label/m', A2UI_TYPE.kicker),
          color: color('$secondaryText'),
          pushOut: true,
        },
        icon: node.icon
          ? { name: node.icon, color: color('$secondaryText') }
          : undefined,
        status: node.status
          ? statusText(node.status.label, node.status.tone)
          : undefined,
        flex: node.flex,
        marginTop: node.marginTop,
      };
    case 'status':
      return { kind: 'status', text: statusText(node.label, node.tone) };
    case 'result': {
      const { background, foreground } = resultColors(node.tone);
      return {
        kind: 'result',
        text: {
          text: node.label,
          style: cardTextStyle('$label/l', A2UI_TYPE.label),
          color: color(foreground),
          pushOut: true,
        },
        background: color(background),
        iconColor: color(foreground),
        marginTop: node.marginTop,
      };
    }
    case 'row':
      return {
        kind: 'row',
        gap: node.gap,
        marginTop: node.marginTop,
        marginLeft: node.alignUnderEntity
          ? getA2UIEntityIndent(node.compactEntity)
          : undefined,
        footerLine: node.footerLine
          ? {
              inset: A2UI_INNER_CARD.paddingX,
              paddingTop: 10,
              border: color('$border'),
            }
          : undefined,
        alignItems: node.alignItems,
        justifyContent: node.justifyContent,
        wrap: node.wrap,
        fullWidth: node.fullWidth,
        flex: node.flex,
        children: node.children.map(convert),
      };
    case 'column':
      return {
        kind: 'column',
        alignItems: node.alignItems,
        justifyContent: node.justifyContent,
        flex: node.flex,
        marginTop: node.marginTop,
        children: node.children.map(convert),
      };
    case 'card':
      return {
        kind: 'card',
        radius: node.nested ? A2UI_INNER_CARD.radius : A2UI_CARD_RADIUS,
        paddingTop: node.nested
          ? A2UI_INNER_CARD.paddingY
          : A2UI_CARD_PADDING_TOP,
        paddingX: node.nested ? A2UI_INNER_CARD.paddingX : A2UI_CARD_PADDING,
        paddingBottom: node.nested
          ? A2UI_INNER_CARD.paddingY
          : A2UI_CARD_PADDING,
        border: color('$border'),
        background: color('$background'),
        marginTop: node.marginTop,
        flex: node.flex,
        child: node.child ? convert(node.child) : null,
      };
    case 'divider':
      return {
        kind: 'divider',
        color: color('$border'),
        marginTop: node.marginTop,
        flex: node.flex,
      };
    case 'link':
      return {
        kind: 'link',
        id: node.id,
        text: {
          text: node.label,
          style: cardTextStyle('$label/m', A2UI_TYPE.noteStrong),
          color: color(
            node.destructive ? '$negativeActionText' : '$primaryText'
          ),
        },
        chevron: node.chevron,
        opacity: node.disabled ? 0.5 : 1,
        disabled: node.disabled,
        marginTop: node.marginTop,
      };
    case 'button': {
      const { fill, intent, surface } = node.treatment;
      const colors = resolveColors(
        intent as ButtonIntent,
        fill as ButtonStyle,
        node.disabled
      );
      return {
        kind: 'button',
        id: node.id,
        text: {
          // Button.Text: medium is $label/l, trimmed by its margins; one line.
          text: node.label,
          style: cardTextStyle('$label/l', A2UI_TYPE.labelStrong, true),
          color: color(
            node.destructive ? '$negativeActionText' : colors.foreground
          ),
          maxLines: 1,
        },
        background: surface
          ? color(surface)
          : colors.background === 'transparent'
            ? null
            : color(colors.background),
        border: surface
          ? color(surface)
          : colors.border === 'transparent'
            ? null
            : color(colors.border),
        borderWidth: fill === 'solid' ? 1 : 0,
        height: node.inInnerCard ? 36 : 44,
        radius: node.inInnerCard ? 10 : 12,
        paddingX: node.fillsRow ? 8 : 16,
        fill: node.fillsRow ? (node.pairRow ? 'pair' : 'row') : null,
        flex: node.flex,
        alignSelf: node.alignSelf,
        // `dimmed` follows `disabled`, and a used button is disabled.
        opacity: node.disabled ? 0.5 : 1,
        disabled: node.disabled,
        marginTop: node.marginTop,
      };
    }
    case 'smallChoice': {
      const view = tokens.smallChoices?.get(node.component.id);
      if (!view) {
        return { kind: 'unsupported', label: node.kind };
      }
      const tap = (action: string, optionId = '') =>
        `smallChoice:${node.component.id}\u001f${action}\u001f${optionId}`;
      const markOf = (selected: boolean) => ({
        selected,
        fill: color(selected ? '$primaryText' : '$background'),
        border: color(selected ? '$primaryText' : '$tertiaryText'),
        check: color('$background'),
        radius: view.isSingleSelect ? 10 : 6,
      });
      const rowStyle = (selected: boolean) => ({
        ...cardTextStyle('$label/l', A2UI_TYPE.label),
        ...(selected ? { fontWeight: '500' } : null),
      });
      // SmallChoiceRow, for each answer.
      const options = view.options.map(
        (option, index): NativeChoiceOption => ({
          id: option.id,
          tap: tap('option', option.id),
          label: {
            text: option.label,
            style: rowStyle(option.selected),
            color: color('$primaryText'),
          },
          description: null,
          icon: null,
          cardBorder: null,
          background: color(
            option.selected ? '$secondaryBackground' : '$background'
          ),
          mark: markOf(option.selected),
          plus: null,
          check: null,
          divider: Boolean(view.custom) || index < view.options.length - 1,
          opacity: view.disabled && !option.selected ? 0.5 : 1,
          disabled: view.disabled,
        })
      );
      if (view.custom) {
        const { filled } = view.custom;
        options.push({
          id: '',
          tap: tap('custom'),
          label: {
            text: view.custom.label,
            style: rowStyle(filled),
            color: color(filled ? '$primaryText' : '$secondaryText'),
          },
          description: null,
          icon: null,
          cardBorder: null,
          background: color(filled ? '$secondaryBackground' : '$background'),
          mark: filled ? markOf(true) : null,
          plus: filled ? null : color('$secondaryText'),
          check: null,
          divider: false,
          opacity: view.disabled && !filled ? 0.5 : 1,
          disabled: view.disabled,
        });
      }
      return {
        kind: 'smallChoice',
        border: color('$border'),
        background: color('$background'),
        marginTop: node.marginTop,
        options,
        submit: cardButton(
          tokens,
          view.submitLabel,
          'primary',
          view.submitDisabled,
          tap('submit')
        ),
      };
    }
    case 'mcpConnect': {
      const view = tokens.mcpMenus?.get(node.component.id);
      if (!view) {
        return { kind: 'unsupported', label: node.kind };
      }
      const tap = (action: string, providerId = '') =>
        `mcp:${node.component.id}\u001f${action}\u001f${providerId}`;
      const base = {
        background: color('$background'),
        logo: null,
        subtitle: null,
        mark: null,
        pill: null,
        chevron: null,
      };
      const bundledLogos = view.rows.map((row) => getBundledMcpLogo(row.id));
      const rows: NativeMenuRow[] = view.rows.map((row, index) => ({
        ...base,
        tap: tap(row.connected ? 'toggle' : 'navigate', row.id),
        minHeight: 52,
        paddingY: 6,
        divider:
          index < view.rows.length - 1 || view.seeAll ? color('$border') : null,
        opacity: row.enabled ? 1 : 0.5,
        // McpProviderLogo, compact.
        logo: {
          url: row.logoUrl,
          svg: bundledLogos[index].svg ? row.id : null,
          image: assetUri(bundledLogos[index].image),
          letter:
            bundledLogos[index].svg || bundledLogos[index].image !== null
              ? null
              : {
                  text: row.name.slice(0, 1),
                  style: cardTextStyle('$label/l', undefined),
                  color: color('$secondaryText'),
                },
          background: color('$secondaryBackground'),
          border: color('$border'),
          radius: getTokenValue('$s', 'radius') as number,
        },
        label: {
          text: row.name,
          style: cardTextStyle('$label/l', A2UI_TYPE.label),
          color: color('$primaryText'),
          maxLines: 1,
        },
        subtitle: row.connected
          ? {
              text: 'Connected',
              style: cardTextStyle('$label/s', A2UI_TYPE.note),
              color: color('$secondaryText'),
            }
          : null,
        mark: row.connected
          ? {
              selected: row.selected,
              fill: color(row.selected ? '$primaryText' : '$background'),
              border: color(row.selected ? '$primaryText' : '$tertiaryText'),
              check: color('$background'),
              radius: 6,
            }
          : null,
        // ConnectPill.
        pill: row.connected
          ? null
          : {
              text: {
                text: 'Connect',
                style: cardTextStyle('$label/m', A2UI_TYPE.noteStrong),
                color: color('$primaryText'),
              },
              background: color('$secondaryBackground'),
            },
      }));
      if (view.seeAll) {
        rows.push({
          ...base,
          tap: tap('navigate'),
          minHeight: 52,
          paddingY: 0,
          divider: null,
          opacity: view.seeAll.disabled ? 0.5 : 1,
          label: {
            text: view.seeAll.label,
            style: {
              ...cardTextStyle('$label/l', A2UI_TYPE.label),
              fontWeight: '500',
            },
            color: color('$primaryText'),
          },
          chevron: color('$secondaryText'),
        });
      }
      return {
        kind: 'mcpConnect',
        border: color('$border'),
        background: color('$background'),
        marginTop: node.marginTop,
        minHeight: view.minHeight,
        loading: view.loading,
        rows,
        buttons: view.buttons.map((button) =>
          cardButton(
            tokens,
            button.label,
            button.tone,
            button.disabled,
            tap(button.action),
            button.loading
          )
        ),
      };
    }
    case 'listItem':
      return {
        kind: 'listItem',
        text: {
          text: node.text,
          style: cardTextStyle('$label/l', A2UI_TYPE.label),
          color: color('$primaryText'),
        },
        subtitle: node.detail
          ? {
              text: node.detail,
              style: cardTextStyle('$label/s', A2UI_TYPE.note),
              color: color('$secondaryText'),
            }
          : null,
        icon: { name: node.icon, color: color('$primaryText') },
        iconBackground: color('$secondaryBackground'),
        background: color('$background'),
        border: color('$border'),
        inset: node.inset,
        first: node.first,
        marginTop: node.marginTop,
      };
    case 'choice':
      return {
        kind: 'choice',
        id: node.id,
        grouped: node.grouped,
        compact: node.compact,
        border: color('$border'),
        background: color('$background'),
        marginTop: node.marginTop,
        options: node.options.map((option): NativeChoiceOption => {
          const accent = CHOICE_ACCENT_COLORS[option.accent];
          if (node.compact) {
            // SmallChoiceRow.
            return {
              id: option.id,
              tap: `choice:${node.id}\u001f${option.id}`,
              label: {
                text: option.label,
                style: {
                  ...cardTextStyle('$label/l', A2UI_TYPE.label),
                  ...(option.selected ? { fontWeight: '500' } : null),
                },
                color: color('$primaryText'),
              },
              description: null,
              icon: null,
              cardBorder: null,
              background: color(
                option.selected ? '$secondaryBackground' : '$background'
              ),
              mark: {
                selected: option.selected,
                fill: color(option.selected ? '$primaryText' : '$background'),
                border: color(
                  option.selected ? '$primaryText' : '$tertiaryText'
                ),
                check: color('$background'),
                radius: 10,
              },
              plus: null,
              check: null,
              divider: !option.last,
              opacity: option.disabled && !option.selected ? 0.5 : 1,
              disabled: option.disabled,
            };
          }
          return {
            id: option.id,
            tap: `choice:${node.id}\u001f${option.id}`,
            label: {
              text: option.label,
              style: cardTextStyle('$label/l', A2UI_TYPE.labelStrong),
              color: color('$primaryText'),
              pushOut: true,
            },
            description: option.description
              ? {
                  text: option.description,
                  style: cardTextStyle('$label/m', A2UI_TYPE.note),
                  color: color('$secondaryText'),
                  pushOut: true,
                }
              : null,
            icon: option.icon
              ? {
                  name: option.icon,
                  color: color(String(accent.strong)),
                  background: color(String(accent.soft)),
                }
              : null,
            cardBorder: node.grouped
              ? null
              : {
                  color: color(
                    option.accentedCard ? String(accent.strong) : '$border'
                  ),
                  width: option.accentedCard ? 2 : 1,
                },
            background: color('$background'),
            mark: null,
            plus: null,
            check: option.selected ? color('$primaryText') : null,
            divider: node.grouped && !option.last,
            opacity: option.disabled && !option.selected ? 0.5 : 1,
            disabled: option.disabled,
          };
        }),
      };
    case 'entity': {
      const look = tokens.entities?.get(entityKey(node.entity));
      const size = getTokenValue(
        getA2UIEntityAvatarSize(Boolean(node.compact)),
        'size'
      );
      const background = look?.background ?? color('$secondaryBackground');
      const handle = node.detail
        ? `${node.entity.id} ${node.detail}`
        : node.entity.id;
      return {
        kind: 'entity',
        avatar: {
          size,
          // AvatarFrame's radius at these sizes ($3xl: $xs, $3.5xl: $s).
          radius: getTokenValue(node.compact ? '$xs' : '$s', 'radius'),
          background,
          image: look?.image ?? null,
          sigil: look?.sigilOf
            ? nativeSigil(
                look.sigilOf,
                background,
                getDefaultInnerSigilSize(size)
              )
            : null,
          letter: look?.letter ?? null,
        },
        name: {
          text: look?.name ?? node.entity.name ?? node.entity.id,
          style: cardTextStyle('$label/l', A2UI_TYPE.labelStrong),
          color: color('$primaryText'),
          maxLines: 1,
        },
        handle: {
          text: handle,
          style: cardTextStyle('$label/m', A2UI_TYPE.note),
          color: color('$secondaryText'),
          maxLines: node.detail ? 2 : 1,
        },
        compact: Boolean(node.compact),
        marginTop: node.marginTop,
      };
    }
    default: {
      // Every kind is drawn; a kind added to the model shows up here.
      const unknown: never = node;
      return { kind: 'unsupported', label: String(unknown) };
    }
  }
}
