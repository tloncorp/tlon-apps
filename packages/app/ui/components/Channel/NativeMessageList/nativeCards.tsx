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
import { useTheme } from 'tamagui';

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
  type A2UIResultTone,
} from '../../PostContent/a2uiCardParts';
import type { A2UICardNode } from '../../PostContent/a2uiCardModel';
import { usePostContent } from '../../PostContent/contentUtils';
import { useA2UICard } from '../../PostContent/useA2UICard';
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
  /** A2UI_TEXT_BREAKING: iOS's push-out line breaking. */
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
    }
  /** A part the native list does not draw yet. */
  | { kind: 'unsupported'; label: string; marginTop?: number };

/** One A2UI block of a post, as the native list draws it. */
export type NativeCard = {
  node: NativeCardNode | null;
  /** Shown under the card when automatic provisioning failed. */
  retry: { pending: boolean } | null;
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
  control: 'button' | 'choice' | 'retry';
  id?: string;
  optionId?: string;
};

type CardHandlers = Pick<
  ReturnType<typeof useA2UICard>,
  'pressButton' | 'pressChoice' | 'retryAutoProvision'
>;

/**
 * Bot cards for the native list, with the hooks a chat message gives them.
 * Pass `lookupCards` to buildNativeMessageRows, render `controllers` beside
 * the list (each draws nothing), and send the list's card presses to
 * `pressCard`. Posts with cards draw without them until their controller
 * reports, as a chat message does before its group loads.
 */
export function useNativeCards(posts: db.Post[]): {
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
      case 'choice':
        if (press.id && press.optionId) {
          card.pressChoice(press.id, press.optionId);
        }
        return;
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
          onResult={report}
          register={register}
        />
      )),
    [cardPosts, register, report]
  );

  return { lookupCards, controllers, pressCard };
}

// Cards are in a post's blob; a post without one has none.
function mayHaveCards(post: db.Post) {
  return Boolean(post.blob);
}

const PostCardsController = memo(function PostCardsController({
  post,
  onResult,
  register,
}: {
  post: db.Post;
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
    canUseAgentProviderControls,
    hasRenderableA2UIContent,
    contentContext,
  } = useA2UIPostContext({ post, postContent });
  const blobContent = useMemo(
    () => convertContent(undefined, post.blob ?? undefined),
    [post.blob]
  );
  const content = useMemo(
    () =>
      selectA2UIPostContent(postContent, {
        blobContent,
        hasBrowserCard: postContent.some(
          (block) => block.type === 'browser-card'
        ),
        canRenderA2UI,
        hasRenderableA2UIContent,
        hasRenderableStoryFallback: hasRenderableA2UIStoryFallback(
          postContent,
          canUseAgentProviderControls
        ),
      }),
    [
      blobContent,
      canRenderA2UI,
      canUseAgentProviderControls,
      hasRenderableA2UIContent,
      postContent,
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
  const resolve = useCardTokens();
  const native = useMemo<NativeCard>(
    () => ({
      node: card.node ? toNativeCardNode(card.node, resolve) : null,
      retry: card.autoProvisionRetry,
    }),
    [card.autoProvisionRetry, card.node, resolve]
  );
  useEffect(() => {
    onCard(index, native);
  }, [index, native, onCard]);
  const { pressButton, pressChoice, retryAutoProvision } = card;
  useEffect(() => {
    register(postId, index, { pressButton, pressChoice, retryAutoProvision });
    return () => register(postId, index, null);
  }, [index, postId, pressButton, pressChoice, register, retryAutoProvision]);
  return null;
}

type CardTokens = {
  color: (token: string) => string;
};

function useCardTokens(): CardTokens {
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
    default:
      return {
        kind: 'unsupported',
        label: node.kind,
        marginTop: 'marginTop' in node ? node.marginTop : undefined,
      };
  }
}
