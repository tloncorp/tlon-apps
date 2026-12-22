package io.tlon.messagelist

import android.graphics.RectF
import org.json.JSONArray
import org.json.JSONObject
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

/** A measured row: its exact height and everything it draws, in pixels. */
internal class MessageRow(
  val key: String,
  val height: Int,
  val text: String,
  val items: List<DrawItem>,
  /** The images it draws, besides authors' avatars. */
  val images: List<ImageRequest>,
  /** The message's own box, below any divider: what a highlight fills. */
  val messageFrame: RectF?,
  /** The images it shows, and which had failed when it was measured. */
  private val sources: Set<String>,
  private val failed: Set<String>,
  /** Images whose own size it had to guess. */
  private val guessed: Set<String>,
  /** The hosted React views it keeps space for, by testID, and their heights in pixels. */
  private val hosted: Map<String, Int>,
  private val voiceMemos: Map<String, VoiceMemoState>,
  /** Holding it opens no menu. */
  val noMenu: Boolean
) {
  /** Whether what it was measured with has since changed. */
  fun isStale(facts: RowFacts) =
    guessed.any { facts.size(it) != null } ||
      sources.any { facts.hasFailed(it) != it in failed } ||
      hosted.any { facts.hostedHeight(it.key) != it.value } ||
      voiceMemos.any { facts.voiceMemo(it.key) != it.value }
}

/**
 * Turns rows, as nativeRowsJson writes them, into measured ones at one width,
 * style and theme. It holds nothing that changes, so a page of rows can be
 * measured off the main thread.
 */
internal class MessageRowMeasurer(
  val width: Int,
  val style: RowStyle,
  val theme: RowTheme,
  val facts: RowFacts,
  val density: Double,
  /** The window's size in dp: an image may take up to a share of its height. */
  val windowWidth: Double,
  val windowHeight: Double,
  fontScale: Double
) {
  val texts = TextMeasurer(density, fontScale)
  private val rounding = RowRounding(density)

  fun measure(json: String): MessageRow {
    val row = JSONObject(json)
    val layout = RowLayout(this)
    val (root, message) = if (row.flag("hosted")) layout.hostedRow(row) else layout.row(row)
    val items = rounding.items(root)
    drawAhead(items)
    val frame = message?.let {
      RectF(
        (it.x * density).roundToInt().toFloat(),
        (it.y * density).roundToInt().toFloat(),
        ((it.x + it.width) * density).roundToInt().toFloat(),
        ((it.y + it.height) * density).roundToInt().toFloat()
      )
    }
    return MessageRow(
      row.getString("key"),
      (root.height * density).roundToInt(),
      description(items),
      items,
      items.mapNotNull { it.image },
      frame,
      layout.sources,
      layout.sources.filterTo(mutableSetOf()) { facts.hasFailed(it) },
      layout.guessed,
      layout.hosted,
      layout.voiceMemos,
      row.flag("noMenu") || row.flag("hosted")
    )
  }

  /** Icons and sigils, so that drawing the row finds them made. */
  private fun drawAhead(items: List<DrawItem>) {
    for (item in items) {
      when (val content = item.content) {
        is Content.Icon -> MessageDrawings.icon(
          content.name,
          content.color,
          item.frame.width().toInt(),
          item.frame.height().toInt()
        )
        is Content.Sigil -> MessageDrawings.sigil(content.svg, density)
        else -> Unit
      }
    }
  }

  private fun description(items: List<DrawItem>): String = buildList {
    fun add(items: List<DrawItem>) {
      for (item in items) {
        if (item.unlessLoaded != null) continue
        (item.content as? Content.Text)?.let { add(it.text.layout.text) }
        add(item.children)
      }
    }
    add(items)
  }.joinToString("\n")
}

/**
 * Lays out one row the way Yoga lays out the React row it replaces
 * (Scroller's ScrollerItem, ChatMessage, ChannelDivider, CodeBlock,
 * PostErrorMessage), with an exact height, so the list never guesses a row's
 * height and corrects it later. Ported from ios/MessageRowLayout.swift; keep
 * the two alike.
 */
internal class RowLayout(private val measurer: MessageRowMeasurer) {
  val style = measurer.style
  val theme = measurer.theme
  val images: ImageFacts = measurer.facts
  val space = style.space
  val radius = style.radius
  val texts = measurer.texts

  /** The images the row shows, and those whose size it had to guess. */
  val sources = mutableSetOf<String>()
  val guessed = mutableSetOf<String>()

  /** The hosted views and voice memos it was laid out with. */
  val hosted = mutableMapOf<String, Int>()
  val voiceMemos = mutableMapOf<String, VoiceMemoState>()

  /** Which of the row's bot cards is being laid out, from 0; taps name it. */
  var cardIndex = 0

  /** A row React draws whole: the list keeps its height free. */
  fun hostedRow(row: JSONObject): Pair<RowNode, RowNode?> {
    val view = hostedView(ROW_PREFIX + row.getString("key"), measurer.width / measurer.density)
    return RowNode(view.width, view.height, children = listOf(view)) to null
  }

  private fun hostedView(id: String, width: Double): RowNode {
    val height = hosted.getOrPut(id) { measurer.facts.hostedHeight(id) }
    return RowNode(width, height / measurer.density, content = Content.Hosted(id))
  }

  fun voiceMemoState(src: String) = voiceMemos.getOrPut(src) { measurer.facts.voiceMemo(src) }

  /** The row's boxes, and the message's frame in it. */
  fun row(row: JSONObject): Pair<RowNode, RowNode?> {
    val listWidth = measurer.width / measurer.density
    // The list's content has $m of padding on each side.
    val width = max(0.0, listWidth - space.m * 2)
    val children = mutableListOf<RowNode>()
    var y = 0.0
    if (row.flag("startsBlock")) y += space.m
    val unread = row.text("unreadDivider")
    (unread ?: row.text("dayDivider"))?.let { label ->
      val node = divider(label, unread != null, width)
      node.y = y
      children += node
      y += node.height + space.m
    }
    val notice = row.optJSONObject("notice")
    val message = if (notice != null) notice(notice, width) else message(row, width)
    message.y = y
    children += message
    y += message.height
    return RowNode(width, y, x = space.m, children = children) to
      if (notice != null) null else RowNode(message.width, message.height, space.m, message.y)
  }

  /** ChannelDivider: a centred pill in a row with $l above and below. */
  private fun divider(label: String, isUnread: Boolean, width: Double): RowNode {
    val color = if (isUnread) theme.background else theme.secondaryText
    val text = texts.lay(label, TextLook(style.labelM, color), max(0.0, width - space.m * 2))
    val pillWidth = text.width + space.m * 2
    val pillHeight = space.s * 2 + trimmedHeight(text, style.labelM)
    val pill = RowNode(
      pillWidth,
      pillHeight,
      x = (width - pillWidth) / 2,
      y = space.l,
      content = Content.Box(if (isUnread) theme.positiveActionText else theme.border, radius.xxl),
      children = listOf(trimmed(text, style.labelM, space.m, space.s))
    )
    return RowNode(width, space.l * 2 + pillHeight, children = listOf(pill))
  }

  /** StaticChatMessage: the author row, then the content indented by $4xl. */
  private fun message(row: JSONObject, width: Double): RowNode {
    val children = mutableListOf<RowNode>()
    var y = 0.0
    fun stack(node: RowNode) {
      node.y = y
      y += node.height
      children += node
    }
    val summary = row.optJSONObject("summary")
    row.optJSONObject("author")?.let { author ->
      stack(authorRow(author, row.getString("authorId"), summary?.text("failed") != null, width))
    }
    val contentWidth = width - space.xxxxl
    val blocks = stacked(row.objects("blocks").map { block(it, contentWidth) }, contentWidth)
    blocks.x = space.xxxxl
    stack(RowNode(width, blocks.height, children = listOf(blocks)))
    row.objects("reactions").takeIf { it.isNotEmpty() }?.let { stack(reactionsRow(it, width)) }
    summary?.let { stack(summaryRow(it, width)) }
    row.optJSONObject("feedback")?.let { stack(feedbackRow(it)) }
    // Absolutely placed at the top right, over everything else.
    row.text("delivery")?.let { children += deliveryStatus(it, width) }
    return RowNode(width, y, children = children)
  }

  /** Nodes one under another. */
  fun stacked(nodes: List<RowNode>, width: Double): RowNode {
    var y = 0.0
    for (node in nodes) {
      node.y = y
      y += node.height
    }
    return RowNode(width, y, children = nodes)
  }

  /**
   * BotFeedbackRow, standalone on mobile: under everything else, $4xl in,
   * 24dp buttons $s apart with $m below; a vote sits on a green square.
   */
  private fun feedbackRow(feedback: JSONObject): RowNode {
    val buttons = mutableListOf<RowNode>()
    if (feedback.flag("lens")) {
      buttons += RowNode(
        24.0,
        24.0,
        content = Content.Tap("row:feedback:lens", style = feedbackTap(false)),
        children = listOf(RowNode(20.0, 20.0, 2.0, 2.0, Content.Icon("InfoCircle", theme.tertiaryText)))
      )
    }
    if (feedback.flag("rate")) {
      for ((rating, icon) in listOf("up" to "ThumbsUp", "down" to "ThumbsDown")) {
        val selected = feedback.text("rating") == rating
        buttons += RowNode(
          24.0,
          24.0,
          content = Content.Tap("row:feedback:$rating", style = feedbackTap(selected)),
          children = listOf(
            RowNode(
              24.0,
              24.0,
              content = Content.Box(if (selected) theme.positiveBackground else null, radius.xs),
              children = listOf(
                RowNode(
                  18.0,
                  18.0,
                  3.0,
                  3.0,
                  Content.Icon(icon, if (selected) theme.positiveActionText else theme.tertiaryText)
                )
              )
            )
          )
        )
      }
    }
    var x = space.xxxxl
    for (button in buttons) {
      button.x = x
      x += button.width + space.s
    }
    return RowNode(x, (if (buttons.isEmpty()) 0.0 else 24.0) + space.m, children = buttons)
  }

  /** The feedback buttons' pressStyle (a fill, not Pressable's fade) and hitSlop. */
  private fun feedbackTap(selected: Boolean) = TapStyle(
    pressOpacity = null,
    pressFill = if (selected) theme.positiveBorder else theme.activeBorder,
    pressRadius = radius.xs,
    slopX = 6.0,
    slopY = 6.0
  )

  /** ReactionsDisplay: wrapping chips of emoji and count, under the content. */
  private fun reactionsRow(reactions: List<JSONObject>, width: Double): RowNode {
    val available = width - space.xxxxl
    val chipHeight = style.reactionHeight
    val innerHeight = chipHeight - space.xs * 2
    val chips = mutableListOf<RowNode>()
    var x = 0.0
    var y = 0.0
    var rowWidth = 0.0
    for (reaction in reactions) {
      val emoji = texts.lay(
        reaction.getString("emoji"),
        TextLook(style.reactionEmoji, theme.primaryText),
        available
      )
      val inside = mutableListOf(
        RowNode(
          emoji.width,
          emoji.height,
          space.s,
          space.xs + (innerHeight - emoji.height) / 2,
          Content.Text(emoji)
        )
      )
      var chipWidth = space.s + emoji.width + space.s
      val count = reaction.getInt("count")
      if (count > 0) {
        val text = texts.lay("$count", TextLook(style.labelM, theme.primaryText), available)
        inside += trimmed(
          text,
          style.labelM,
          chipWidth,
          space.xs + (innerHeight - trimmedHeight(text, style.labelM)) / 2
        )
        chipWidth += text.width + space.s
      }
      if (x > 0 && x + chipWidth > available) {
        x = 0.0
        y += chipHeight + space.xs
      }
      chips += RowNode(
        chipWidth,
        chipHeight,
        x,
        y,
        Content.Tap("row:reaction:${reaction.getString("value")}"),
        listOf(
          RowNode(
            chipWidth,
            chipHeight,
            content = Content.Box(
              if (reaction.flag("mine")) theme.positiveBackground else theme.secondaryBackground,
              radius.m
            ),
            children = inside
          )
        )
      )
      rowWidth = max(rowWidth, x + chipWidth)
      x += chipWidth + space.xs
    }
    val chipsHeight = y + chipHeight
    return RowNode(
      width,
      chipsHeight + space.l,
      children = listOf(RowNode(rowWidth, chipsHeight, x = space.xxxxl, children = chips))
    )
  }

  /**
   * ChatMessageReplySummary: a failed send, who replied, how many and when,
   * and "Edited", in a line under the content.
   */
  private fun summaryRow(summary: JSONObject, width: Double): RowNode {
    val available = width - space.xxxxl
    val items = mutableListOf<RowNode>()
    fun label(string: String, color: Int, paddingTop: Double = 0.0): RowNode {
      val text = texts.lay(string, TextLook(style.labelM, color), available, maxLines = 1)
      return RowNode(
        text.width,
        paddingTop + trimmedHeight(text, style.labelM),
        children = listOf(trimmed(text, style.labelM, 0.0, paddingTop))
      )
    }
    summary.text("failed")?.let { failed ->
      val text = label(failed, theme.negativeActionText)
      val icon = style.iconSize
      val height = max(icon, text.height)
      text.x = icon + space.xs
      text.y = (height - text.height) / 2
      items += RowNode(
        icon + space.xs + text.width,
        height,
        content = Content.Tap("row:retry:"),
        children = listOf(
          RowNode(icon, icon, 0.0, (height - icon) / 2, Content.Icon("Redo", theme.negativeActionText)),
          text
        )
      )
    }
    val replies = summary.optJSONObject("replies")
    if (replies != null) {
      // AvatarPreviewStack: 2dp background-coloured rings that overlap by $m,
      // with their -2dp margins taken off every side.
      val avatar = style.smallAvatarSize
      val ring = 2.0
      val frame = avatar + ring * 2
      val stack = mutableListOf<RowNode>()
      var x = 0.0
      val contactIds = replies.getJSONArray("contactIds").texts().filterNotNull()
      for ((index, contactId) in contactIds.withIndex()) {
        stack += RowNode(
          frame,
          frame,
          x - ring,
          -ring,
          Content.Ring(theme.background, ring, radius.xxs),
          listOf(RowNode(avatar, avatar, ring, ring, Content.Avatar(contactId, radius.xxs, small = true)))
        )
        x += frame - ring + if (index == contactIds.lastIndex) 0.0 else -space.m
      }
      items += RowNode(x, frame - ring * 2, children = stack)
      // Unread replies: the count in $positiveActionText when they notify,
      // else $tertiaryText, and an UnreadDot after it.
      val unread = replies.text("unread")
      items += label(
        replies.getString("label"),
        when (unread) {
          "notify" -> theme.positiveActionText
          "quiet" -> theme.tertiaryText
          else -> theme.primaryText
        }
      )
      if (unread != null) {
        val dot = style.unreadDotSize
        val color = if (unread == "notify") theme.positiveActionText else theme.neutralUnreadDot
        items += RowNode(dot, dot, content = Content.Box(color, dot / 2))
      }
      items += label(replies.getString("time"), theme.tertiaryText, paddingTop = 1.0)
    }
    if (summary.flag("edited")) items += label("Edited", theme.tertiaryText, paddingTop = 1.0)
    val height = items.maxOfOrNull { it.height } ?: 0.0
    var x = 0.0
    for (item in items) {
      item.x = x
      item.y = (height - item.height) / 2
      x += item.width + space.m
    }
    // The whole line opens the thread when it shows replies.
    val line = RowNode(
      max(0.0, x - space.m),
      height,
      x = space.xxxxl,
      content = if (replies != null) Content.Tap("row:replies:") else null,
      children = items
    )
    return RowNode(width, height + space.l, children = listOf(line))
  }

  /**
   * ChatMessageDeliveryStatus: two chevrons at the message's top right, pale
   * until the ship has the message.
   */
  private fun deliveryStatus(status: String, width: Double): RowNode {
    val size = style.avatarSize
    val chevron = style.smallAvatarSize
    val first = if (status == "enqueued") theme.tertiaryText else theme.primaryText
    val second = if (status == "pending" || status == "enqueued") theme.tertiaryText else theme.primaryText
    return RowNode(
      size,
      size,
      x = width - space.l - size,
      y = space.m,
      children = listOf(
        RowNode(chevron, chevron, 2.0, 4.0, Content.Icon("ChevronRight", first)),
        RowNode(chevron, chevron, 8.0, 4.0, Content.Icon("ChevronRight", second))
      )
    )
  }

  /** ChatAuthorRow: the avatar, then the name and the time, centred on it. */
  private fun authorRow(author: JSONObject, authorId: String, deliveryFailed: Boolean, width: Double): RowNode {
    val avatarSize = style.avatarSize
    val innerX = space.l + avatarSize + space.l
    val innerWidth = max(0.0, width - innerX - space.l)
    val edited = author.flag("edited")

    // The name gives way to the time and the edited label: 55% at most.
    val name = texts.lay(
      author.getString("name"),
      TextLook(style.label2xl, theme.primaryText),
      if (edited) innerWidth * 0.55 else innerWidth,
      maxLines = 1
    )
    val nameHeight = trimmedHeight(name, style.label2xl)
    var end = name.width
    val wraps = mutableListOf<RowNode>()

    /** A label with $xs of padding above it, as SentTimeText has. */
    fun label(string: String) {
      val text = texts.lay(string, TextLook(style.labelM, theme.secondaryText), innerWidth, maxLines = 1)
      wraps += RowNode(
        text.width,
        space.xs + trimmedHeight(text, style.labelM),
        x = end + space.l,
        children = listOf(trimmed(text, style.labelM, 0.0, space.xs))
      )
      end += space.l + text.width
    }
    author.getString("time").takeIf { it.isNotEmpty() }?.let { label(it) }
    // BotBadge: a micro Badge, a warning while the bot is offline.
    author.optJSONObject("bot")?.let { bot ->
      val offline = bot.flag("offline")
      val text = texts.lay(
        bot.getString("text"),
        TextLook(style.badgeText, if (offline) theme.orange else theme.secondaryText),
        innerWidth,
        maxLines = 1
      )
      wraps += RowNode(
        text.width + space.m * 2,
        text.height + space.xxs * 2,
        x = end + space.l,
        content = Content.Box(if (offline) theme.orangeSoft else theme.secondaryBackground, radius.xl),
        children = listOf(RowNode(text.width, text.height, space.m, space.xxs, Content.Text(text)))
      )
      end += space.l + text.width + space.m * 2
    }
    if (edited) label("Edited")

    val innerHeight = max(nameHeight, wraps.maxOfOrNull { it.height } ?: 0.0)
    for (wrap in wraps) wrap.y = (innerHeight - wrap.height) / 2
    val lineHeight = max(avatarSize, innerHeight)
    // The avatar and the name open the author's profile (AuthorRow).
    val profile = Content.Tap("row:author:$authorId", style = TapStyle(pressOpacity = null))
    val avatar = RowNode(
      avatarSize,
      avatarSize,
      space.l,
      space.l + (lineHeight - avatarSize) / 2,
      profile,
      listOf(RowNode(avatarSize, avatarSize, content = Content.Avatar(authorId, radius.xs)))
    )
    val nameText = trimmed(name, style.label2xl, 0.0, (innerHeight - nameHeight) / 2)
    val nameNode = if (deliveryFailed) {
      nameText
    } else {
      // Placed where the name was, rounded as its Text is.
      RowNode(
        nameText.width,
        nameText.height,
        nameText.x,
        nameText.y,
        profile,
        listOf(RowNode(nameText.width, nameText.height, content = nameText.content)),
        roundsAsText = true
      )
    }
    val inner = RowNode(
      innerWidth,
      innerHeight,
      innerX,
      space.l + (lineHeight - innerHeight) / 2,
      children = listOf(nameNode) + wraps
    )
    return RowNode(width, space.l + lineHeight + space.xxs, children = listOf(avatar, inner))
  }

  /**
   * A content block in its wrapper: $l (or `pad`) above, below and on the
   * right; the caller places its left edge.
   */
  fun block(block: JSONObject, width: Double, pad: Double = space.l): RowNode {
    val innerWidth = max(0.0, width - pad)
    val cardWidth = min(innerWidth, style.refMaxWidth)

    /** A block of text, stretched across the column, as a Text in a View is. */
    fun text(text: RowText, textStyle: TextStyle) = RowNode(
      width,
      pad * 2 + trimmedHeight(text, textStyle),
      children = listOf(trimmed(text, textStyle, 0.0, pad, innerWidth))
    )
    val runs = block.objects("runs")
    val type = block.getString("type")
    val content = when (type) {
      "text" -> return text(texts.lay(looks(runs), innerWidth), style.body)
      // HeaderText: bold at the level's size, with the font's own line height
      // and no trimming.
      "header" -> {
        val size = HEADER_SIZES[(block.optInt("level", 1) - 1).coerceIn(0, 5)]
        return text(texts.lay(looks(runs, TextStyle(size, weight = 700)), innerWidth), TextStyle(size))
      }
      "bigEmoji" -> return text(
        texts.lay(block.text("text") ?: "", TextLook(style.emojiL, theme.primaryText), innerWidth),
        style.emojiL
      )
      "blockquote" -> {
        // BlockquoteBlock: a 2dp border just left of a $l indent, the quote in
        // $tertiaryText.
        val quoteWidth = max(0.0, innerWidth - space.l)
        val text = texts.lay(looks(runs, color = theme.tertiaryText), quoteWidth)
        val height = trimmedHeight(text, style.body)
        RowNode(
          innerWidth,
          height,
          children = listOf(
            RowNode(2.0, height, x = -2.0, content = Content.Box(theme.border, 1.0)),
            trimmed(text, style.body, space.l, 0.0, quoteWidth)
          )
        )
      }
      "list" -> listNode(block.getJSONObject("list"), innerWidth, indentChildren = false)
      "rule" -> RowNode(innerWidth, 1.0, content = Content.Line(theme.border))
      "image" -> imageNode(block, innerWidth)
      "link" -> linkCard(block, cardWidth)
      "file" -> fileCard(block, cardWidth)
      "voicememo" -> voiceMemo(block, cardWidth)
      "video" -> video(block, innerWidth)
      "code" -> codeBlock(
        runs,
        if (block.isNull("index")) null else block.getInt("index"),
        block.flag("copied"),
        cardWidth
      )
      "reference" -> reference(block, cardWidth)
      "table" -> table(block, innerWidth)
      "card" -> {
        // The a2ui wrapper has no padding below (ChatContentRenderer), and
        // A2UIBlock is at most 560 wide.
        val card = cardBlock(block, min(innerWidth, 560.0))
        cardIndex += 1
        card.y = pad
        return RowNode(width, pad + card.height, children = listOf(card))
      }
      "space" -> return RowNode(width, space.l)
      // In BlockRenderer's wrapper, as the React block is: $l above and below,
      // its own height between.
      "hosted" -> hostedView(BLOCK_PREFIX + (block.text("key") ?: ""), innerWidth)
      "empty" -> RowNode(innerWidth, 0.0)
      else -> placeholder(block.text("label") ?: "", cardWidth)
    }
    val press = block.text("press")
    if (press == null) {
      content.y = pad
      return RowNode(width, pad * 2 + content.height, children = listOf(content))
    }
    // Its Pressable: media fades to half, a card (Reference.Frame) to 0.8.
    val fade = if (type == "image" || type == "video") 0.5f else 0.8f
    val target = RowNode(
      content.width,
      content.height,
      y = pad,
      content = Content.Tap("row:open:$press", style = TapStyle(fade)),
      children = listOf(content)
    )
    return RowNode(width, pad * 2 + target.height, children = listOf(target))
  }

  /**
   * ImageBlock in a conversation: as wide as the column but no wider than the
   * image's own pixels, at its ratio (4:3 until an image with no stated size
   * loads), narrowed when it would be taller than the window's cap
   * (imageSizing.ts).
   */
  private fun imageNode(block: JSONObject, columnWidth: Double): RowNode {
    val src = block.text("src") ?: ""
    sources += src
    val failed = images.hasFailed(src)
    val pixels = if (failed) statedPixels(block) else imagePixels(block)
    val aspect = pixels?.let { (width, height) -> width / height } ?: (4.0 / 3)
    val maxHeight = measurer.windowHeight * style.imageMaxWindowHeightFraction
    val capped = pixels != null && maxHeight > 0 && min(measurer.windowWidth, pixels.first) / aspect > maxHeight
    val width = if (capped) {
      minOf(columnWidth, maxHeight * aspect, pixels!!.first)
    } else {
      min(columnWidth, pixels?.first ?: columnWidth)
    }
    // A failed image keeps its box only when capped, and otherwise takes the
    // fallback's 200dp height. The fallback is at least 200dp wide and is
    // clipped to the image's width.
    val height = if (failed && !capped) 200.0 else width / aspect
    return RowNode(
      width,
      height,
      children = listOf(
        RowNode(
          width,
          height,
          content = Content.Image(src, radius.s, fitWidth = columnWidth, fitHeight = maxHeight.takeIf { it > 0 })
        ),
        RowNode(
          width,
          height,
          content = Content.Fallback(src),
          children = listOf(
            RowNode(
              width,
              height,
              content = Content.Box(null, radius.s, clips = true),
              children = listOf(imageFallback(max(200.0, width), height))
            )
          )
        )
      )
    )
  }

  /** The size the post gives an image, if it gives one. */
  fun statedPixels(block: JSONObject): Pair<Double, Double>? {
    val width = block.number("width") ?: 0.0
    val height = block.number("height") ?: 0.0
    return if (width > 0 && height > 0) width to height else null
  }

  /**
   * An image's size in pixels: as the post gives it, else as loaded. While
   * neither is known the row notes it, to be measured again once it is.
   */
  fun imagePixels(block: JSONObject): Pair<Double, Double>? {
    statedPixels(block)?.let { return it }
    val src = block.text("src") ?: ""
    images.size(src)?.let { return it.width.toDouble() to it.height.toDouble() }
    guessed += src
    return null
  }

  /**
   * Image's DefaultImageFallback, shown once the image fails to load: a
   * $secondaryBackground box with the placeholder icon over a label.
   */
  fun imageFallback(width: Double, height: Double): RowNode {
    val label = texts.lay("Unable to load image", TextLook(style.sizableText, theme.tertiaryText), width)
    // Icon at its default size: a 24dp glyph in a 32dp frame.
    val frame = 32.0
    val icon = 24.0
    val top = (height - frame - label.height) / 2
    return RowNode(
      width,
      height,
      content = Content.Box(theme.secondaryBackground, radius.m),
      children = listOf(
        RowNode(
          icon,
          icon,
          (width - icon) / 2,
          top + (frame - icon) / 2,
          Content.Icon("Placeholder", theme.tertiaryText)
        ),
        RowNode(label.width, label.height, (width - label.width) / 2, top + frame, Content.Text(label))
      )
    )
  }

  /**
   * ListNode: the level's own line, then a row per item: its marker, $m, and
   * the item's own level. Untrimmed body text throughout.
   */
  private fun listNode(list: JSONObject, width: Double, indentChildren: Boolean): RowNode {
    val children = mutableListOf<RowNode>()
    var y = 0.0
    if (!list.isNull("runs")) {
      val text = texts.lay(looks(list.objects("runs")), width)
      children += RowNode(width, text.height, content = Content.Text(text))
      y = text.height
    }
    for (item in list.objects("items")) {
      var x = if (indentChildren) space.xl else 0.0
      val inside = mutableListOf<RowNode>()
      var height = 0.0
      val marker = item.text("marker")
      if (marker != null) {
        val text = texts.lay(marker, TextLook(style.body, theme.primaryText), width)
        inside += RowNode(text.width, text.height, x = x, content = Content.Text(text))
        x += text.width + space.m
        height = text.height
      }
      val sublist = listNode(item.getJSONObject("list"), max(0.0, width - x), indentChildren = marker == null)
      sublist.x = x
      inside += sublist
      height = max(height, sublist.height)
      children += RowNode(width, height, y = y, children = inside)
      y += height
    }
    return RowNode(width, y, children = children)
  }

  /**
   * CodeBlock: "Code" and Copy (which reads "Copied" for a moment after),
   * then the code, scrolling sideways when it is wider than the block.
   */
  private fun codeBlock(runs: List<JSONObject>, index: Int?, copied: Boolean, width: Double): RowNode {
    val border = 1.0
    val innerWidth = width - border * 2
    val look = TextLook(style.labelM, theme.tertiaryText)
    val title = texts.lay("Code", look, innerWidth)
    val copy = texts.lay(if (copied) "Copied" else "Copy", look, innerWidth)
    val titleHeight = trimmedHeight(title, style.labelM)
    val headerHeight = space.l * 2 + titleHeight + border
    val header = RowNode(
      innerWidth,
      headerHeight,
      border,
      border,
      Content.Line(theme.border),
      listOf(
        RowNode(
          title.width,
          titleHeight,
          space.l,
          space.l,
          children = listOf(trimmed(title, style.labelM, 0.0, 0.0))
        ),
        // Reference.TitleText's onPress: no press style of its own.
        RowNode(
          copy.width,
          trimmedHeight(copy, style.labelM),
          innerWidth - space.l - copy.width,
          space.l,
          index?.let { Content.Tap("row:copy:$it", style = TapStyle(pressOpacity = null)) },
          listOf(trimmed(copy, style.labelM, 0.0, 0.0))
        )
      )
    )
    val code = texts.lay(
      runs.map { run ->
        run.getString("text") to TextLook(
          style.monoM,
          run.text("color")?.let(::cssColor) ?: theme.primaryText,
          bold = run.flag("bold"),
          italic = run.flag("italic")
        )
      },
      // In a horizontal scroll view, so measured without a width limit, and
      // drawn inside the Text's own $l padding.
      maxWidth = null
    )
    val codeTextHeight = code.height + space.l * 2
    val codeHeight = codeTextHeight - style.monoM.trimTop - style.monoM.trimBottom
    val codeWidth = code.width + space.l * 2
    val body = RowNode(
      innerWidth,
      codeHeight,
      border,
      border + headerHeight,
      if (codeWidth > innerWidth) Content.Scroller(codeWidth) else null,
      listOf(
        RowNode(
          codeWidth,
          codeTextHeight,
          y = -style.monoM.trimTop,
          content = Content.Text(code, inset = space.l)
        )
      )
    )
    return frame(width, border + headerHeight + codeHeight + border, listOf(header, body))
  }

  /** Reference.Frame: a bordered card that clips what is in it. */
  private fun frame(width: Double, height: Double, children: List<RowNode>) = RowNode(
    width,
    height,
    content = Content.Box(theme.secondaryBackground, radius.s, theme.border, 1.0, clips = true),
    children = children
  )

  /**
   * Reference.Frame with its header: an icon and a title on the left, the
   * action arrow on the right, a border under it; then the body.
   */
  fun referenceFrame(
    width: Double,
    icon: String?,
    title: String,
    action: Boolean,
    trailingIcon: String? = null,
    centered: Boolean = false,
    body: (innerWidth: Double) -> RowNode
  ): RowNode {
    val border = 1.0
    val innerWidth = width - border * 2
    val text = texts.lay(title, TextLook(style.labelM, theme.tertiaryText), innerWidth, maxLines = 1)
    val textHeight = trimmedHeight(text, style.labelM)
    val iconSize = style.iconSize
    val titleHeight = max(if (icon == null) 0.0 else iconSize, textHeight)
    // ReferenceActionIcon: 15dp, with -1dp margins above and below.
    val actionSize = 15.0
    val contentHeight = maxOf(
      titleHeight,
      if (action) actionSize - 2 else 0.0,
      if (trailingIcon == null) 0.0 else iconSize
    )
    // The title row is stretched to the header's height unless the header
    // centres its children (VoiceMemoBlock's does).
    val rowHeight = if (centered) titleHeight else contentHeight
    val titleChildren = mutableListOf<RowNode>()
    var titleX = 0.0
    if (icon != null) {
      titleChildren += RowNode(
        iconSize,
        iconSize,
        0.0,
        (rowHeight - iconSize) / 2,
        Content.Icon(icon, theme.tertiaryText)
      )
      titleX = iconSize + space.s
    }
    titleChildren += trimmed(text, style.labelM, titleX, (rowHeight - textHeight) / 2)
    val headerChildren = mutableListOf(
      RowNode(
        titleX + text.width,
        rowHeight,
        space.l,
        space.l + (contentHeight - rowHeight) / 2,
        children = titleChildren
      )
    )
    if (trailingIcon != null) {
      headerChildren += RowNode(
        iconSize,
        iconSize,
        innerWidth - space.l - iconSize,
        space.l + (contentHeight - iconSize) / 2,
        Content.Icon(trailingIcon, theme.primaryText)
      )
    }
    if (action) {
      headerChildren += RowNode(
        actionSize,
        actionSize,
        innerWidth - space.l - actionSize,
        space.l - 1,
        Content.Icon("ArrowRef", theme.tertiaryText)
      )
    }
    val headerHeight = space.l * 2 + contentHeight + border
    val header = RowNode(innerWidth, headerHeight, border, border, Content.Line(theme.border), headerChildren)
    val bodyNode = body(innerWidth)
    bodyNode.x = border
    bodyNode.y = border + headerHeight
    return frame(width, border + headerHeight + bodyNode.height + border, listOf(header, bodyNode))
  }

  /** A block that isn't drawn yet, by its label. */
  fun placeholder(label: String, width: Double): RowNode {
    val text = texts.lay(
      label,
      TextLook(style.labelM, theme.tertiaryText),
      max(0.0, width - space.l * 2),
      maxLines = 1
    )
    return RowNode(
      width,
      space.l * 2 + trimmedHeight(text, style.labelM),
      content = Content.Box(theme.secondaryBackground, radius.s, theme.border, 1.0),
      children = listOf(trimmed(text, style.labelM, space.l, space.l))
    )
  }

  /**
   * PostErrorMessage, in place of a deleted, hidden or blocked message: the
   * icon and the label, then any button, centred with $xl above and below.
   */
  private fun notice(notice: JSONObject, width: Double): RowNode {
    val icon = style.iconSize
    val text = texts.lay(notice.getString("label"), TextLook(style.labelM, theme.tertiaryText), width)
    val items = mutableListOf(
      RowNode(
        icon + space.s + text.width,
        max(icon, trimmedHeight(text, style.labelM)),
        children = listOf(
          // The XStack stretches its children: the label sits at its top.
          RowNode(icon, icon, content = Content.Icon("Placeholder", theme.tertiaryText)),
          trimmed(text, style.labelM, icon + space.s, 0.0)
        )
      )
    )
    notice.text("action")?.let { action ->
      val label = texts.lay(action, TextLook(style.labelM, theme.primaryText, underline = true), width)
      val buttonHeight = style.buttonHeight
      items += RowNode(
        space.xs * 2 + label.width,
        buttonHeight,
        content = Content.Tap("row:reveal:", style = TapStyle(0.7f)),
        children = listOf(
          trimmed(
            label,
            style.labelM,
            space.xs,
            space.xs + (buttonHeight - space.xs * 2 - trimmedHeight(label, style.labelM)) / 2
          )
        )
      )
    }
    val height = items.maxOf { it.height }
    var x = (width - items.sumOf { it.width } - space.s * (items.size - 1)) / 2
    for (item in items) {
      item.x = x
      item.y = space.xl + (height - item.height) / 2
      x += item.width + space.s
    }
    return RowNode(width, space.xl * 2 + height, children = items)
  }

  /**
   * A text node with Text's `trimmed` margins: its box starts `y` down, and
   * the text sits `trimTop` above that.
   */
  fun trimmed(text: RowText, style: TextStyle, x: Double, y: Double, width: Double = text.width) =
    RowNode(width, text.height, x, y - style.trimTop, Content.Text(text))

  fun trimmedHeight(text: RowText, style: TextStyle) = text.height - style.trimTop - style.trimBottom

  /**
   * InlineRenderer's styles: bold, italic, strikethrough, CodeText, links and
   * MentionText, over a base style and colour.
   */
  fun looks(
    runs: List<JSONObject>,
    base: TextStyle = style.body,
    color: Int = theme.primaryText
  ): List<Pair<String, TextLook>> = runs.map { run ->
    val isCode = run.flag("code")
    val isMention = run.text("mention") != null
    run.getString("text") to TextLook(
      if (isCode) style.monoM else base,
      when {
        isMention -> theme.positiveActionText
        isCode -> theme.primaryText
        run.flag("quiet") -> theme.tertiaryText
        else -> color
      },
      bold = run.flag("bold") && !isCode,
      italic = run.flag("italic") && !isCode,
      background = when {
        isMention -> theme.positiveBackground
        isCode -> theme.secondaryBackground
        else -> 0
      },
      underline = run.text("link") != null,
      strike = run.flag("strike"),
      press = run.text("mention")?.let { (if (run.flag("groupMention")) "groupmention" else "mention") + "\u001f$it" }
        ?: run.text("link")?.let { "url\u001f$it" }
    )
  }

  companion object {
    /** The testIDs of hosted React views (NativeMessageList.native.tsx), before their keys. */
    const val ROW_PREFIX = "NativeMessageListRow:"
    const val BLOCK_PREFIX = "NativeMessageListBlock:"
    private val HEADER_SIZES = doubleArrayOf(24.0, 20.0, 16.0, 14.0, 12.0, 10.0)
  }
}
