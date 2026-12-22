package io.tlon.messagelist

import org.json.JSONObject
import kotlin.math.max
import kotlin.math.min

// Bot cards, from NativeCardNode's description (nativeCards.ts). Ported from
// ios/MessageRowLayout.swift; keep the two alike.

private fun color(value: String?): Int = value?.let(::cssColor) ?: 0

private fun box(fill: Int, radius: Double, border: Int? = null, borderWidth: Double = 0.0, clips: Boolean = false) =
  Content.Box(fill, radius, border, borderWidth, clips)

private fun icon(name: String, color: String?, size: Double, x: Double = 0.0, y: Double = 0.0) =
  RowNode(size, size, x, y, Content.Icon(name, color(color)))

/** A hairline across a card, as a filled box. */
private fun hairline(color: String?, width: Double, y: Double = 0.0, x: Double = 0.0) =
  RowNode(width, 1.0, x, y, box(color(color), 0.0))

private fun pressed(opacity: Float, disabled: Boolean, slopX: Double = 0.0, slopY: Double = 0.0) =
  TapStyle(if (disabled) null else opacity, slopX = slopX, slopY = slopY)

/** A2UIBlock: the card, then "Retry setup" when provisioning failed. */
internal fun RowLayout.cardBlock(block: JSONObject, width: Double): RowNode {
  val children = mutableListOf<RowNode>()
  var y = 0.0
  block.optJSONObject("node")?.let { node ->
    // A cardless control keeps its space above, as in a column.
    val card = cardNode(node, width, stretch = true)
    card.y = node.number("marginTop") ?: 0.0
    children += card
    y = card.y + card.height
  }
  block.optJSONObject("retry")?.let { retry ->
    val note = placeholder("Setup couldn’t start. You can try again.", width)
    note.y = y + space.s + space.m
    children += note
    val button = cardButton(retry.getJSONObject("button"), width, stretch = false)
    button.y = note.y + note.height + space.s
    children += button
    y = button.y + button.height
  }
  return RowNode(width, y, children = children)
}

private class CardText(json: JSONObject) {
  val text: String = json.getString("text")
  val style = TextStyle(json.getJSONObject("style"))
  val look = TextLook(style, color(json.getString("color")))
  val align = if (json.text("align") == "center") TextAlign.CENTER else TextAlign.START
  val maxLines = json.optInt("maxLines", 0)

  /** A2UI_TEXT_BREAKING: lines evened out, where iOS pushes words out. */
  val balanced = json.flag("pushOut")
}

private fun RowLayout.lay(text: CardText, maxWidth: Double, stretch: Boolean = false) = texts.lay(
  text.text,
  text.look,
  max(0.0, maxWidth),
  text.maxLines,
  align = text.align,
  // Only centred text needs its column's width to be placed in it.
  stretch = stretch && text.align == TextAlign.CENTER,
  balanced = text.balanced
)

/** A text node `width` wide when stretched, else as wide as its text. */
private fun RowLayout.cardTextNode(json: JSONObject, width: Double, stretch: Boolean): RowNode {
  val text = CardText(json)
  val laid = lay(text, width, stretch)
  val nodeWidth = if (stretch) width else laid.width
  // Untrimmed (as card text is) it is the text node itself, so it rounds to
  // the pixel grid as a Text does.
  if (text.style.trimTop == 0.0 && text.style.trimBottom == 0.0) {
    return RowNode(nodeWidth, laid.height, content = Content.Text(laid))
  }
  return RowNode(
    nodeWidth,
    trimmedHeight(laid, text.style),
    children = listOf(trimmed(laid, text.style, 0.0, 0.0, nodeWidth))
  )
}

/**
 * Lays out one node of a card. `stretch` gives it all of `width`, as a
 * column's `stretch` does; otherwise it takes what it needs of it.
 */
private fun RowLayout.cardNode(node: JSONObject, width: Double, stretch: Boolean): RowNode =
  when (node.getString("kind")) {
    "text" -> cardTextNode(node.getJSONObject("text"), width, stretch)
    "status" -> cardTextNode(node.getJSONObject("text"), width, stretch = false)
    "kicker" -> cardKicker(node, width, stretch)
    "result" -> cardResult(node, width)
    "row" -> cardRow(node, width, stretch)
    "column" -> cardColumn(node, width, stretch)
    "card" -> cardSurface(node, width)
    "divider" -> hairline(node.text("color"), width)
    "link" -> cardLink(node, width, stretch)
    "button" -> cardButton(node, width, stretch)
    "entity" -> cardEntity(node, width)
    "listItem" -> cardListItem(node, width)
    "choice" -> cardChoice(node, width)
    // SmallChoiceControl: its rows and submit button in an option card.
    "smallChoice" -> optionCard(
      node,
      node.objects("options").map { choiceRow(it, compact = true, node.text("border"), width - 2) },
      0.0,
      listOfNotNull(node.optJSONObject("submit")),
      width
    )
    "mcpConnect" -> {
      val inner = width - 2
      val rows = node.objects("rows").map { menuRow(it, inner) }.toMutableList()
      if (node.flag("loading")) {
        // A 52dp row with the spinner in its middle, while services load.
        rows += RowNode(
          inner,
          52.0,
          children = listOf(RowNode(20.0, 20.0, (inner - 20) / 2, 16.0, Content.Spinner))
        )
      }
      optionCard(node, rows, node.number("minHeight") ?: 0.0, node.objects("buttons"), width)
    }
    else -> RowNode(width, 0.0)
  }

/** The kicker line: icon, $1.5 gap, the kind of card, and its status. */
private fun RowLayout.cardKicker(node: JSONObject, width: Double, stretch: Boolean): RowNode {
  val gap = 6.0
  val iconSize = 14.0
  val parts = mutableListOf<RowNode>()
  var x = 0.0
  node.optJSONObject("icon")?.let {
    parts += icon(it.getString("name"), it.text("color"), iconSize)
    x = iconSize + gap
  }
  val status = node.optJSONObject("status")?.let { cardTextNode(it, max(0.0, width - x), stretch = false) }
  val statusWidth = status?.let { it.width + gap } ?: 0.0
  val label = cardTextNode(node.getJSONObject("text"), max(0.0, width - x - statusWidth), stretch = status != null)
  label.x = x
  parts += label
  if (status != null) {
    status.x = x + label.width + gap
    parts += status
  }
  val height = parts.maxOf { it.height }
  for (part in parts) part.y = (height - part.height) / 2
  val contentWidth = parts.last().let { it.x + it.width }
  return RowNode(if (stretch) width else contentWidth, height, children = parts)
}

/** A2UIResultLine: a check and the answer on the answer's tint. */
private fun RowLayout.cardResult(node: JSONObject, width: Double): RowNode {
  val iconSize = 18.0
  val paddingX = 14.0
  val paddingY = 12.0
  val gap = 10.0
  val label = cardTextNode(
    node.getJSONObject("text"),
    max(0.0, width - paddingX * 2 - iconSize - gap),
    stretch = true
  )
  val height = max(iconSize, label.height)
  label.x = paddingX + iconSize + gap
  label.y = paddingY + (height - label.height) / 2
  return RowNode(
    width,
    paddingY * 2 + height,
    content = box(color(node.text("background")), 12.0),
    children = listOf(
      icon("Checkmark", node.text("iconColor"), iconSize, paddingX, paddingY + (height - iconSize) / 2),
      label
    )
  )
}

/** A card's surface: a hairline edge, its padding, and its content. */
private fun RowLayout.cardSurface(node: JSONObject, width: Double): RowNode {
  val border = 1.0
  val paddingX = node.number("paddingX") ?: 0.0
  val paddingTop = node.number("paddingTop") ?: 0.0
  val paddingBottom = node.number("paddingBottom") ?: 0.0
  val content = node.optJSONObject("child")?.let {
    cardNode(it, max(0.0, width - border * 2 - paddingX * 2), stretch = true)
  }
  content?.x = border + paddingX
  content?.y = border + paddingTop
  return RowNode(
    width,
    border * 2 + paddingTop + (content?.height ?: 0.0) + paddingBottom,
    content = box(
      color(node.text("background")),
      node.number("radius") ?: 0.0,
      color(node.text("border")),
      border,
      clips = true
    ),
    children = listOfNotNull(content)
  )
}

/**
 * A column: children top to bottom, each after its own space above, stretched
 * across unless the column aligns them.
 */
private fun RowLayout.cardColumn(node: JSONObject, availableWidth: Double, stretch: Boolean): RowNode {
  val align = node.text("alignItems") ?: "stretch"
  val items = node.objects("children")
  // Sized to its content, a column is as wide as its widest child, and
  // stretches the others to that width.
  val width = if (stretch) {
    availableWidth
  } else {
    min(
      availableWidth,
      items.maxOfOrNull { child ->
        val marginLeft = child.number("marginLeft") ?: 0.0
        cardNode(child, max(0.0, availableWidth - marginLeft), stretch = false).width + marginLeft
      } ?: 0.0
    )
  }
  val children = mutableListOf<RowNode>()
  var y = 0.0
  for (child in items) {
    val marginLeft = child.number("marginLeft") ?: 0.0
    var available = max(0.0, width - marginLeft)
    var x = marginLeft
    child.optJSONObject("footerLine")?.let { footer ->
      val inset = footer.getDouble("inset")
      available = width + inset * 2
      x = -inset
    }
    val kind = child.getString("kind")
    val selfAlign = child.text("alignSelf") ?: align
    val stretchChild = selfAlign == "stretch" || child.flag("fullWidth") ||
      (selfAlign == align && align == "stretch" && kind != "button")
    val laid = cardNode(child, available, stretchChild)
    when (selfAlign) {
      "center" -> x += (available - laid.width) / 2
      "flex-end" -> x += available - laid.width
    }
    y += child.number("marginTop") ?: 0.0
    // A list item runs out into its card's padding.
    laid.x = if (kind == "listItem") -(child.number("inset") ?: 0.0) else x
    laid.y = y
    y += laid.height
    children += laid
  }
  return RowNode(width, y, children = children)
}

/**
 * A row: children side by side, `gap` apart, wrapping when allowed. Buttons
 * sharing a row take equal widths, or 40% each two to a line.
 */
private fun RowLayout.cardRow(node: JSONObject, width: Double, stretch: Boolean): RowNode {
  val gap = node.number("gap") ?: 0.0
  val footer = node.optJSONObject("footerLine")
  val paddingX = footer?.getDouble("inset") ?: 0.0
  val innerWidth = max(0.0, width - paddingX * 2)
  val items = node.objects("children")

  // A flexed button starts from its padding and border (Yoga's floor for a
  // zero flex basis) and grows by an equal share of what is left.
  fun floor(item: JSONObject) = ((item.number("paddingX") ?: 0.0) + (item.number("borderWidth") ?: 0.0)) * 2
  fun share(line: List<JSONObject>, bases: List<Double>): List<RowNode> {
    val free = innerWidth - gap * (line.size - 1) - bases.sum()
    val each = max(0.0, free / line.size)
    return line.zip(bases) { item, base -> cardNode(item, base + each, stretch = true) }
  }
  val laid = when {
    items.any { it.text("fill") == "row" } -> share(items, items.map(::floor))
    // Two to a line, from a 40% basis, growing to fill the line.
    items.any { it.text("fill") == "pair" } -> items.chunked(2).flatMap { line ->
      share(line, line.map { max(innerWidth * 0.4, floor(it)) })
    }
    else -> {
      // Children without a weight take what they need; weighted ones share
      // what is left.
      val fixed = items.map { if (it.isNull("flex")) cardNode(it, innerWidth, stretch = false) else null }
      val used = fixed.sumOf { it?.width ?: 0.0 } + gap * max(0, items.size - 1)
      val weights = items.sumOf { it.number("flex") ?: 0.0 }
      val remaining = max(0.0, innerWidth - used)
      items.mapIndexed { index, item ->
        fixed[index] ?: cardNode(
          item,
          if (weights > 0) remaining * item.getDouble("flex") / weights else 0.0,
          stretch = true
        )
      }
    }
  }

  val wraps = node.isNull("wrap") || node.getBoolean("wrap")
  val lines = mutableListOf(mutableListOf<RowNode>())
  var lineWidth = 0.0
  for (child in laid) {
    val needed = (if (lines.last().isEmpty()) 0.0 else gap) + child.width
    if (wraps && lines.last().isNotEmpty() && lineWidth + needed > innerWidth + 0.01) {
      lines += mutableListOf<RowNode>()
      lineWidth = child.width
    } else {
      lineWidth += needed
    }
    lines.last() += child
  }

  val align = node.text("alignItems") ?: "center"
  // A footer line's 1dp top border sits above its padding.
  var y = footer?.let { it.getDouble("paddingTop") + 1 } ?: 0.0
  var widest = 0.0
  for ((index, line) in lines.withIndex()) {
    if (index > 0) y += gap
    val height = line.maxOfOrNull { it.height } ?: 0.0
    val contentWidth = line.sumOf { it.width } + gap * max(0, line.size - 1)
    val free = max(0.0, innerWidth - contentWidth)
    var x = paddingX
    var spacing = gap
    when (node.text("justifyContent")) {
      "center" -> x += free / 2
      "flex-end" -> x += free
      "space-between" -> if (line.size > 1) spacing += free / (line.size - 1)
      "space-around" -> {
        val around = free / max(1, line.size)
        x += around / 2
        spacing += around
      }
    }
    for (child in line) {
      child.x = x
      child.y = when (align) {
        "center" -> y + (height - child.height) / 2
        "flex-end" -> y + height - child.height
        else -> y
      }
      x += child.width + spacing
    }
    widest = max(widest, contentWidth)
    y += height
  }
  val fills = stretch || node.flag("fullWidth") || footer != null
  return RowNode(
    if (fills) width else min(width, widest),
    y,
    content = footer?.let { Content.Line(color(it.text("border")), atTop = true) },
    children = lines.flatten()
  )
}

/**
 * A Choice: several options as rows in one bordered card, or one option as a
 * card of its own.
 */
private fun RowLayout.cardChoice(node: JSONObject, width: Double): RowNode {
  val options = node.objects("options")
  val compact = node.flag("compact")
  if (!node.flag("grouped")) {
    return stacked(options.map { choiceRow(it, compact, node.text("border"), width) }, width)
  }
  val rows = stacked(options.map { choiceRow(it, compact, node.text("border"), width - 2) }, width - 2)
  rows.x = 1.0
  rows.y = 1.0
  return RowNode(
    width,
    rows.height + 2,
    content = box(color(node.text("background")), 20.0, color(node.text("border")), 1.0, clips = true),
    children = listOf(rows)
  )
}

/** A label over a line under it, each filling the width. */
private fun RowLayout.labelled(label: JSONObject, line: JSONObject?, width: Double) = stacked(
  listOfNotNull(label, line).map { cardTextNode(it, width, stretch = true) },
  width
)

/**
 * One option: SmallChoiceRow (a mark, the label, 44dp at least) or the rich
 * row (an icon tile, the label over its description, a check).
 */
private fun RowLayout.choiceRow(
  option: JSONObject,
  compact: Boolean,
  dividerColor: String?,
  width: Double
): RowNode {
  val paddingX = 20.0
  val paddingY = if (compact) 8.0 else 12.0
  val gap = 12.0
  val cardBorder = option.optJSONObject("cardBorder")
  val border = cardBorder?.getDouble("width") ?: 0.0
  val divider = if (option.flag("divider")) 1.0 else 0.0
  val mark = option.optJSONObject("mark")
  val plus = option.text("plus")
  val tile = option.optJSONObject("icon")
  val check = option.text("check")
  val leading = if (mark != null || plus != null) 20.0 else if (tile != null) 32.0 else 0.0
  val trailing = if (check != null) 16.0 else 0.0
  val textWidth = max(
    0.0,
    width - border * 2 - paddingX * 2 -
      (if (leading > 0) leading + gap else 0.0) -
      (if (trailing > 0) trailing + gap else 0.0)
  )
  val text = labelled(option.getJSONObject("label"), option.optJSONObject("description"), textWidth)
  val height = max(44.0, border * 2 + paddingY * 2 + maxOf(leading, trailing, text.height) + divider)
  val top = border + paddingY

  /** Where something this tall sits, centred in the row's content. */
  fun centred(size: Double) = top + (height - border * 2 - paddingY * 2 - divider - size) / 2
  val children = mutableListOf<RowNode>()
  if (divider > 0) children += hairline(dividerColor, width, height - 1)
  var x = border + paddingX
  when {
    mark != null -> children += markNode(mark).also {
      it.x = x
      it.y = centred(20.0)
    }
    plus != null -> children += icon("Add", plus, 16.0, x + 2, centred(16.0))
    tile != null -> children += RowNode(
      32.0,
      32.0,
      x,
      centred(32.0),
      box(color(tile.text("background")), 9.0),
      listOf(icon(tile.getString("name"), tile.text("color"), 18.0, 7.0, 7.0))
    )
  }
  if (leading > 0) x += leading + gap
  // A compact row's label is the row's own child (A2UIMenuRow), rounded as a
  // Text is; a rich row's sits in a column.
  children += (if (compact) text.children[0] else text).also {
    it.x = x
    it.y = centred(text.height)
  }
  if (check != null) children += icon("Checkmark", check, 16.0, x + textWidth + gap, centred(16.0))
  val frame = RowNode(
    width,
    height,
    content = box(
      color(option.text("background")),
      if (cardBorder != null) 20.0 else 0.0,
      cardBorder?.let { color(it.text("color")) },
      border
    ),
    children = children
  )
  return RowNode(
    width,
    height,
    content = Content.Tap(
      "$cardIndex:${option.getString("tap")}",
      option.getDouble("opacity"),
      pressed(0.5f, option.flag("disabled"))
    ),
    children = listOf(frame)
  )
}

/**
 * An icon list item (A2UIMenuRow): out to its card's edges, a 36dp tile, 12dp,
 * then the label (and subtitle); at least 52dp, a hairline under it inside
 * that height, and over the first of a list.
 */
private fun RowLayout.cardListItem(node: JSONObject, width: Double): RowNode {
  val inset = node.number("inset") ?: 0.0
  val rowWidth = width + inset * 2
  val tile = 36.0
  val gap = 12.0
  val paddingY = 12.0
  val border = node.text("border")
  val topBorder = if (node.flag("first")) 1.0 else 0.0
  val text = labelled(node.getJSONObject("text"), node.optJSONObject("subtitle"), max(0.0, width - tile - gap))
  val rowHeight = max(52.0, paddingY * 2 + max(tile, text.height) + 1)
  val contentHeight = rowHeight - paddingY * 2 - 1
  text.x = inset + tile + gap
  text.y = paddingY + (contentHeight - text.height) / 2
  val image = node.optJSONObject("icon")
  val row = RowNode(
    rowWidth,
    rowHeight,
    y = topBorder,
    content = box(color(node.text("background")), 0.0),
    children = listOf(
      hairline(border, rowWidth, rowHeight - 1),
      RowNode(
        tile,
        tile,
        inset,
        paddingY + (contentHeight - tile) / 2,
        box(color(node.text("iconBackground")), 10.0),
        listOf(icon(image?.text("name") ?: "", image?.text("color"), 18.0, 9.0, 9.0))
      ),
      text
    )
  )
  return RowNode(
    rowWidth,
    topBorder + rowHeight,
    content = if (topBorder > 0) Content.Line(color(border), atTop = true) else null,
    children = listOf(row)
  )
}

/**
 * A2UIEntityRow: avatar, 10dp, then the name over the handle; centred on the
 * avatar, or at its top when compact (the handle may wrap).
 */
private fun RowLayout.cardEntity(node: JSONObject, width: Double): RowNode {
  val gap = 10.0
  val avatar = node.getJSONObject("avatar")
  val size = avatar.getDouble("size")
  val radius = avatar.getDouble("radius")
  val text = labelled(node.getJSONObject("name"), node.getJSONObject("handle"), max(0.0, width - size - gap))
  val height = max(size, text.height)
  val centred = !node.flag("compact")
  val image = avatar.text("image")
  val sigil = avatar.text("sigil")
  val inside = when {
    image != null -> RowNode(size, size, content = Content.Image(image, radius, cover = true))
    sigil != null -> RowNode(size, size, content = Content.Sigil(sigil))
    else -> avatar.optJSONObject("letter")?.let {
      val letter = lay(CardText(it), size)
      RowNode(
        letter.width,
        letter.height,
        (size - letter.width) / 2,
        (size - letter.height) / 2,
        Content.Text(letter)
      )
    }
  }
  val avatarNode = RowNode(
    size,
    size,
    y = if (centred) (height - size) / 2 else 0.0,
    content = box(color(avatar.text("background")), radius, clips = true),
    children = listOfNotNull(inside)
  )
  text.x = size + gap
  text.y = if (centred) (height - text.height) / 2 else 0.0
  return RowNode(width, height, children = listOf(avatarNode, text))
}

/**
 * A borderless button on its own: the label and, for navigation, a chevron,
 * 4dp apart.
 */
private fun RowLayout.cardLink(node: JSONObject, width: Double, stretch: Boolean): RowNode {
  val chevron = 12.0
  val gap = 4.0
  val hasChevron = node.flag("chevron")
  val reserved = if (hasChevron) chevron + gap else 0.0
  val text = node.getJSONObject("text")
  val label = cardTextNode(text, max(0.0, width - reserved), stretch = false)
  val height = if (hasChevron) max(chevron, label.height) else label.height
  label.y = (height - label.height) / 2
  val children = mutableListOf(label)
  if (hasChevron) {
    children += icon("ChevronRight", text.text("color"), chevron, label.width + gap, (height - chevron) / 2)
  }
  return RowNode(
    if (stretch) width else label.width + reserved,
    height,
    // A Pressable one line tall, with a 44dp touch area.
    content = Content.Tap(
      "$cardIndex:button:${node.text("id") ?: ""}",
      node.number("opacity") ?: 1.0,
      pressed(0.5f, node.flag("disabled"), slopX = 8.0, slopY = 13.0)
    ),
    children = children
  )
}

/** Button.Frame at A2UI's sizes: the label centred on one line. */
private fun RowLayout.cardButton(node: JSONObject, width: Double, stretch: Boolean): RowNode {
  val border = node.number("borderWidth") ?: 0.0
  val paddingX = node.number("paddingX") ?: 16.0
  val height = node.number("height") ?: 44.0
  val text = CardText(node.getJSONObject("text"))
  val label = lay(text, width - border * 2 - paddingX * 2)
  val frameWidth = if (stretch) width else min(width, label.width + paddingX * 2 + border * 2)
  // Button.Frame's medium padding ($xl) leaves `room` for the label. A label
  // taller than that has its frame clamped to it (trim margins aside) and its
  // glyphs clipped by the frame, as Yoga and a text view do in the 36dp
  // buttons inside a card.
  val paddingY = 16.0
  val room = height - border * 2 - paddingY * 2
  val trims = text.style.trimTop + text.style.trimBottom
  val labelHeight = min(label.height, room + trims)
  // A2UICardButton's `loading`: the spinner in place of the label.
  val inside = if (node.flag("loading")) {
    RowNode(20.0, 20.0, (frameWidth - 20) / 2, (height - 20) / 2, Content.Spinner)
  } else {
    RowNode(
      label.width,
      labelHeight,
      (frameWidth - label.width) / 2,
      border + paddingY + (room - (labelHeight - trims)) / 2 - text.style.trimTop,
      Content.Box(null, 0.0, clips = true),
      listOf(RowNode(label.width, label.height, content = Content.Text(label))),
      roundsAsText = true
    )
  }
  val frame = RowNode(
    frameWidth,
    height,
    content = Content.Box(
      node.text("background")?.let { color(it) },
      node.number("radius") ?: 12.0,
      node.text("border")?.let { color(it) },
      border
    ),
    children = listOf(inside)
  )
  return RowNode(
    frameWidth,
    height,
    content = Content.Tap(
      "$cardIndex:${node.text("tap") ?: "button:${node.text("id") ?: ""}"}",
      node.number("opacity") ?: 1.0,
      pressed(0.7f, node.flag("disabled"))
    ),
    children = listOf(frame)
  )
}

/**
 * A2UIOptionCard: rows inside a 1dp border, then any buttons stacked 8dp apart
 * in a footer under a hairline, 16dp above them and 20dp around.
 */
private fun RowLayout.optionCard(
  node: JSONObject,
  rows: List<RowNode>,
  minHeight: Double,
  buttons: List<JSONObject>,
  width: Double
): RowNode {
  val border = 1.0
  val inner = width - border * 2
  val list = stacked(rows, inner)
  list.x = border
  list.y = border
  val children = mutableListOf(list)
  var y = border + max(list.height, minHeight)
  if (buttons.isNotEmpty()) {
    val padding = 20.0
    children += hairline(node.text("border"), inner, y, border)
    y += 1 + 16
    for ((index, submit) in buttons.withIndex()) {
      val button = cardButton(submit, inner - padding * 2, stretch = true)
      button.x = border + padding
      button.y = y + if (index > 0) 8.0 else 0.0
      y = button.y + button.height
      children += button
    }
    y += padding
  }
  return RowNode(
    width,
    y + border,
    content = box(color(node.text("background")), 20.0, color(node.text("border")), border, clips = true),
    children = children
  )
}

/**
 * McpProviderLogo, compact: a 32dp tile, the logo filling it; its fallback a
 * 20dp bundled logo or the first letter, centred.
 */
private fun RowLayout.logoNode(logo: JSONObject): RowNode {
  val radius = logo.getDouble("radius")
  val url = logo.text("url")
  val svg = logo.text("svg")
  val image = logo.text("image")
  val letter = logo.optJSONObject("letter")
  val fallback = when {
    svg != null -> RowNode(20.0, 20.0, 6.0, 6.0, Content.Icon("logo:$svg", null))
    image != null && url == null -> RowNode(20.0, 20.0, 6.0, 6.0, Content.Image(image, 0.0))
    letter != null -> cardTextNode(letter, 30.0, stretch = false).also {
      it.x = (32 - it.width) / 2
      it.y = (32 - it.height) / 2
    }
    else -> null
  }
  val inside = if (url == null) {
    listOfNotNull(fallback)
  } else {
    listOf(
      RowNode(32.0, 32.0, content = Content.Image(url, radius)),
      RowNode(32.0, 32.0, content = Content.Fallback(url), children = listOfNotNull(fallback))
    )
  }
  return RowNode(
    32.0,
    32.0,
    content = box(color(logo.text("background")), radius, color(logo.text("border")), 1.0, clips = true),
    children = inside
  )
}

/**
 * A2UIMenuRow: 20dp in from each side, what comes before the label, 12dp, the
 * label (over its subtitle), 12dp, what comes after; centred in at least its
 * minimum height, with any hairline inside that height.
 */
private fun RowLayout.menuRow(row: JSONObject, width: Double): RowNode {
  val paddingX = 20.0
  val gap = 12.0
  val paddingY = row.getDouble("paddingY")
  val opacity = row.getDouble("opacity")
  val divider = row.text("divider")
  val dividerHeight = if (divider != null) 1.0 else 0.0
  val logo = row.optJSONObject("logo")
  val mark = row.optJSONObject("mark")
  val pill = row.optJSONObject("pill")
  val chevron = row.text("chevron")
  val leading = if (logo != null) logoNode(logo) else mark?.let(::markNode)
  val trailing = when {
    mark != null && logo != null -> markNode(mark)
    pill != null -> {
      // ConnectPill: 5dp above and below its label, 12dp beside it.
      val text = cardTextNode(pill.getJSONObject("text"), width, stretch = false)
      text.x = 12.0
      text.y = 5.0
      RowNode(
        text.width + 24,
        text.height + 10,
        content = box(color(pill.text("background")), (text.height + 10) / 2),
        children = listOf(text)
      )
    }
    chevron != null -> icon("ChevronRight", chevron, 16.0)
    else -> null
  }
  val textWidth = max(
    0.0,
    width - paddingX * 2 - (leading?.let { it.width + gap } ?: 0.0) - (trailing?.let { it.width + gap } ?: 0.0)
  )
  val subtitle = row.optJSONObject("subtitle")
  val lines = labelled(row.getJSONObject("label"), subtitle, textWidth)
  // With a subtitle, the label and subtitle sit in a column.
  val text = if (subtitle == null) lines.children[0] else lines
  val parts = listOfNotNull(leading, text, trailing)
  val height = max(row.getDouble("minHeight"), paddingY * 2 + parts.maxOf { it.height } + dividerHeight)
  val contentHeight = height - paddingY * 2 - dividerHeight
  var x = paddingX
  for (part in parts) {
    part.x = x
    part.y = paddingY + (contentHeight - part.height) / 2
    x += part.width + gap
  }
  val frame = RowNode(
    width,
    height,
    content = box(color(row.text("background")), 0.0),
    children = listOfNotNull(divider?.let { hairline(it, width, height - 1) }) + parts
  )
  return RowNode(
    width,
    height,
    // A disabled row is the dimmed one, and does not answer presses.
    content = Content.Tap("$cardIndex:${row.getString("tap")}", opacity, pressed(0.5f, opacity < 1)),
    children = listOf(frame)
  )
}

/** A2UIChoiceIndicator: a 20dp circle or rounded square, ticked when on. */
private fun markNode(mark: JSONObject) = RowNode(
  20.0,
  20.0,
  content = box(color(mark.text("fill")), mark.getDouble("radius"), color(mark.text("border")), 1.5),
  children = if (mark.flag("selected")) listOf(icon("Checkmark", mark.text("check"), 12.0, 4.0, 4.0)) else emptyList()
)

/**
 * TableBlock: columns as wide as their widest cell, up to 280dp; at least as
 * wide as the message, scrolling sideways when wider. Cells have $xl above and
 * below and $l on the right, and $l on the left after the first column; a
 * border under every row but the last.
 */
internal fun RowLayout.table(block: JSONObject, width: Double): RowNode {
  val maxColumnWidth = 280.0
  val cells = block.optJSONArray("cells")
  val rows = List(cells?.length() ?: 0) { row ->
    val line = cells!!.getJSONArray(row)
    List(line.length()) { line.getJSONArray(it).objects() }
  }
  val columns = rows.maxOfOrNull { it.size } ?: 0
  val align = block.optJSONArray("align")?.texts() ?: emptyList()
  fun padLeft(column: Int) = if (column == 0) 0.0 else space.l
  val looks = rows.mapIndexed { row, line ->
    val color = if (row == 0) theme.tertiaryText else theme.primaryText
    List(columns) { looks(line.getOrNull(it) ?: emptyList(), style.labelM, color) }
  }
  // Each cell measured within the cap, as TableBlock measures them.
  val columnWidths = List(columns) { column ->
    val pad = padLeft(column) + space.l
    looks.maxOf { min(pad + texts.lay(it[column], maxColumnWidth - pad).width, maxColumnWidth) }
  }
  val tableWidth = max(columnWidths.sum(), width)
  val rowNodes = looks.mapIndexed { row, line ->
    var x = 0.0
    var cellHeight = 0.0
    val nodes = line.mapIndexed { column, runs ->
      val innerWidth = max(0.0, columnWidths[column] - padLeft(column) - space.l)
      val textAlign = when (align.getOrNull(column)) {
        "center" -> TextAlign.CENTER
        "right" -> TextAlign.RIGHT
        else -> TextAlign.START
      }
      val text = texts.lay(runs, innerWidth, textAlign, stretch = textAlign != TextAlign.START)
      cellHeight = max(cellHeight, space.xl * 2 + trimmedHeight(text, style.labelM))
      val node = trimmed(text, style.labelM, x + padLeft(column), space.xl, innerWidth)
      x += columnWidths[column]
      node
    }
    val isLast = row == looks.lastIndex
    RowNode(
      tableWidth,
      cellHeight + if (isLast) 0.0 else 1.0,
      content = if (isLast) null else Content.Line(theme.border),
      children = nodes
    )
  }
  val body = stacked(rowNodes, tableWidth)
  return RowNode(width, body.height, content = Content.Scroller(tableWidth), children = rowNodes)
}
