package io.tlon.messagelist

import android.graphics.Color
import android.graphics.RectF
import android.text.TextUtils
import org.json.JSONObject
import kotlin.math.floor
import kotlin.math.max
import kotlin.math.min

// References, links, files, voice memos and videos. Ported from
// ios/MessageRowLayout.swift; keep the two alike.

/** The icons a reference's header names (NativeReferenceIcon). */
private fun referenceIcon(name: String) = when (name) {
  "gallery" -> "ChannelGalleries"
  "notebook" -> "ChannelNotebooks"
  "group" -> "Discover"
  "face" -> "Face"
  "bulletin" -> "Bulletin"
  "folder" -> "Folder"
  else -> "ChannelTalk"
}

/**
 * ContentReference: the kind of thing referred to in the header, what it
 * resolved to, then any skeleton. With no header, a lone skeleton.
 */
internal fun RowLayout.reference(block: JSONObject, width: Double): RowNode {
  val skeleton = block.optJSONObject("skeleton")
  val header = block.optJSONObject("header")
    ?: return skeleton?.let { referenceSkeleton(it, width) } ?: RowNode(width, 0.0)
  return referenceFrame(
    width,
    referenceIcon(header.getString("icon")),
    header.getString("label"),
    action = true
  ) { inner ->
    val content = block.optJSONObject("content")?.let {
      when (it.getString("kind")) {
        "post" -> referencedPost(it, inner)
        "listItem" -> listItem(it, inner)
        "gallery" -> galleryContent(it.objects("blocks"), inner)
        else -> notebookContent(it, inner)
      }
    }
    stacked(listOfNotNull(content, skeleton?.let { referenceSkeleton(it, inner) }), inner)
  }
}

/**
 * ChatReferenceContent: PostReferenceAuthor ($l around it, $2xs below), then
 * the post's blocks.
 */
private fun RowLayout.referencedPost(content: JSONObject, width: Double): RowNode {
  val author = referenceAuthor(content, width - space.l * 2)
  author.x = space.l
  author.y = space.l
  val blocks = contentBlocks(content.objects("blocks"), width)
  blocks.y = space.l + author.height + space.xxs
  return RowNode(width, blocks.y + blocks.height, children = listOf(author, blocks))
}

/** PostReferenceAuthor: the author's small avatar and name, $m apart. */
private fun RowLayout.referenceAuthor(content: JSONObject, width: Double): RowNode {
  val avatarSize = style.smallAvatarSize
  val name = texts.lay(
    content.text("author") ?: "",
    TextLook(style.labelM, theme.tertiaryText),
    max(0.0, width - avatarSize - space.m),
    maxLines = 1
  )
  val nameHeight = trimmedHeight(name, style.labelM)
  val height = max(avatarSize, nameHeight)
  return RowNode(
    width,
    height,
    children = listOf(
      RowNode(
        avatarSize,
        avatarSize,
        y = (height - avatarSize) / 2,
        content = Content.Avatar(content.text("authorId") ?: "", radius.xxs, small = true)
      ),
      trimmed(name, style.labelM, avatarSize + space.m, (height - nameHeight) / 2)
    )
  )
}

/** Blocks inside a reference, with the default renderer's wrapper: $l on all sides. */
private fun RowLayout.contentBlocks(blocks: List<JSONObject>, width: Double) = stacked(
  blocks.map { block ->
    val node = if (block.getString("type") == "image") {
      // ImageBlock inside a reference, in the default wrapper.
      val image = referenceImage(block, width - space.l * 2, radius.s)
      image.x = space.l
      image.y = space.l
      RowNode(width, image.height + space.l * 2, children = listOf(image))
    } else {
      block(block, width - space.l).also { it.x = space.l }
    }
    RowNode(width, node.height, children = listOf(node))
  },
  width
)

/**
 * GalleryContentRenderer, large and embedded: images edge to edge, other
 * blocks with $2xl around them.
 */
private fun RowLayout.galleryContent(blocks: List<JSONObject>, width: Double): RowNode {
  val pad = 24.0
  return stacked(
    blocks.map { block ->
      val node = when (block.getString("type")) {
        "image" -> referenceImage(block, width, 0.0)
        "empty" -> RowNode(width, 0.0)
        else -> block(block, width - pad, pad).also { it.x = pad }
      }
      RowNode(width, node.height, children = listOf(node))
    },
    width
  )
}

/**
 * ImageBlock inside a reference: as wide as the column but no wider than the
 * image's pixels, at its ratio; past 250dp tall it is 250dp and as narrow as
 * the ratio makes it, at the left.
 */
private fun RowLayout.referenceImage(block: JSONObject, columnWidth: Double, radius: Double): RowNode {
  val pixels = imagePixels(block)
  val aspect = pixels?.let { (width, height) -> width / height } ?: (4.0 / 3)
  val fullWidth = min(columnWidth, pixels?.first ?: columnWidth)
  val height = min(250.0, fullWidth / aspect)
  return RowNode(
    if (fullWidth / aspect > 250) height * aspect else fullWidth,
    height,
    content = Content.Image(block.text("src") ?: "", radius, fitWidth = columnWidth, fitHeight = 250.0)
  )
}

/**
 * NoteReferenceContent and NotesSaidReferenceContent: $l around, $m between
 * the title, the author's line, and six lines of text or the note's snippet
 * (no taller than 200dp, faded out where it is cut).
 */
private fun RowLayout.notebookContent(content: JSONObject, width: Double): RowNode {
  val innerWidth = width - space.l * 2
  // Texts sit straight in the column, as in the React tree, so they round to
  // the pixel grid as its do.
  val children = mutableListOf<RowNode>()
  var y = space.l
  fun place(node: RowNode, height: Double) {
    if (children.isNotEmpty()) y += space.m
    node.x += space.l
    node.y += y
    y += height
    children += node
  }
  fun place(string: String, textStyle: TextStyle, maxLines: Int = 0) {
    val text = texts.lay(string, TextLook(textStyle, theme.primaryText), innerWidth, maxLines)
    place(trimmed(text, textStyle, 0.0, 0.0, innerWidth), trimmedHeight(text, textStyle))
  }
  content.text("title")?.let { place(it, style.label3xl) }
  val author = referenceAuthor(content, innerWidth)
  place(author, author.height)
  val body = content.text("text")
  if (body != null) {
    place(body, style.body, maxLines = 6)
  } else if (!content.isNull("blocks")) {
    // Out to the card's edges, so the blocks' own $l lines their text up with
    // the title.
    val node = contentBlocks(content.objects("blocks"), width)
    val height = min(node.height, 200.0)
    val fadeHeight = 48.0
    val fade = RowNode(
      width,
      fadeHeight,
      y = height - fadeHeight,
      content = Content.Fade(theme.secondaryBackground)
    )
    place(
      RowNode(
        width,
        height,
        x = -space.l,
        content = Content.Box(null, 0.0, clips = true),
        children = if (node.height > height) listOf(node, fade) else listOf(node)
      ),
      height
    )
  }
  return RowNode(width, y + space.l, children = children)
}

/**
 * A workspace or channel as ListItem draws it in a reference: $l around, the
 * 48dp icon, $m, then the title and subtitle spaced around its height.
 */
private fun RowLayout.listItem(content: JSONObject, width: Double): RowNode {
  val iconSize = 48.0
  val mainX = space.l + iconSize + space.m
  val mainWidth = max(0.0, width - mainX - space.l)
  fun line(string: String, textStyle: TextStyle, color: Int, paddingBottom: Double): RowNode {
    val text = texts.lay(string, TextLook(textStyle, color), mainWidth, maxLines = 1)
    val node = trimmed(text, textStyle, 0.0, 0.0, mainWidth)
    return RowNode(mainWidth, trimmedHeight(text, textStyle) + paddingBottom, children = listOf(node))
  }
  val lines = listOfNotNull(
    // ListItemTitle has 1dp of padding under it.
    line(content.text("title") ?: "", style.labelL, theme.primaryText, 1.0),
    content.text("subtitle")?.let { line(it, style.labelM, theme.tertiaryText, 0.0) }
  )
  // justifyContent space-around, in a column as tall as the icon.
  val gap = (iconSize - lines.sumOf { it.height }) / lines.size
  var y = gap / 2
  // The texts themselves, placed where their lines sit, round as Texts do.
  val main = lines.map { line ->
    val text = line.children[0]
    text.y += y
    y += line.height + gap
    text
  }
  return RowNode(
    width,
    space.l * 2 + iconSize,
    children = listOfNotNull(
      content.optJSONObject("icon")?.let { groupIcon(it, iconSize) },
      RowNode(mainWidth, iconSize, mainX, space.l, children = main)
    )
  )
}

/**
 * GroupAvatar and ChannelAvatar: the fallback, under the image if there is one
 * (hidden if it fails to load).
 */
private fun RowLayout.groupIcon(icon: JSONObject, size: Double): RowNode {
  val fallback = icon.getJSONObject("fallback")
  val fill: Int
  val inside: RowNode
  if (fallback.getString("kind") == "faces") {
    // FacePile's grid: up to four 16dp faces, two a row, $xs apart, centred on
    // the secondary background.
    fill = theme.secondaryBackground
    val face = style.smallAvatarSize
    val ids = fallback.optJSONArray("contactIds")?.texts()?.filterNotNull() ?: emptyList()
    val rows = ids.take(4).chunked(2)
    fun length(count: Int) = if (count == 0) 0.0 else count * face + (count - 1) * space.xs
    val gridWidth = length(rows.maxOfOrNull { it.size } ?: 0)
    val gridHeight = length(rows.size)
    inside = RowNode(
      gridWidth,
      gridHeight,
      (size - gridWidth) / 2,
      (size - gridHeight) / 2,
      children = rows.flatMapIndexed { row, line ->
        line.mapIndexed { column, id ->
          RowNode(
            face,
            face,
            column * (face + space.xs),
            row * (face + space.xs),
            Content.Avatar(id, radius.xxs, small = true)
          )
        }
      }
    )
  } else {
    // TextAvatar: the first letter at 16dp, centred.
    fill = fallback.text("background")?.let(::cssColor) ?: theme.secondaryBackground
    val color = fallback.text("color")?.let(::cssColor) ?: theme.primaryText
    val text = texts.lay(fallback.text("text") ?: "", TextLook(TextStyle(16.0), color), size)
    inside = RowNode(
      text.width,
      text.height,
      (size - text.width) / 2,
      (size - text.height) / 2,
      Content.Text(text)
    )
  }
  val image = icon.text("image")?.let {
    RowNode(size, size, content = Content.Image(it, radius.s, cover = true))
  }
  return RowNode(
    size,
    size,
    space.l,
    space.l,
    Content.Box(fill, radius.s, clips = true),
    listOfNotNull(inside, image)
  )
}

/**
 * ReferenceSkeleton: its own bordered frame, the message centred in it, under
 * the placeholder icon when it is an error.
 */
private fun RowLayout.referenceSkeleton(skeleton: JSONObject, width: Double): RowNode {
  val border = 1.0
  val textWidth = max(0.0, width - border * 2 - space.l * 2)
  val text = texts.lay(skeleton.getString("message"), TextLook(style.labelM, theme.tertiaryText), textWidth)
  // customSize [24, 17]: the square icon fits the box's height.
  val iconSize = 24.0
  val glyph = 17.0
  val isError = skeleton.flag("error")
  val columnWidth = if (isError) max(text.width, iconSize) else text.width
  val children = mutableListOf<RowNode>()
  var columnHeight = 0.0
  if (isError) {
    children += RowNode(
      iconSize,
      iconSize,
      (columnWidth - iconSize) / 2,
      children = listOf(
        RowNode(
          glyph,
          glyph,
          (iconSize - glyph) / 2,
          (iconSize - glyph) / 2,
          Content.Icon("Placeholder", theme.tertiaryText)
        )
      )
    )
    columnHeight += iconSize + space.l
  }
  children += trimmed(text, style.labelM, (columnWidth - text.width) / 2, columnHeight)
  columnHeight += trimmedHeight(text, style.labelM)
  return RowNode(
    width,
    border * 2 + space.l * 2 + columnHeight,
    content = Content.Box(theme.secondaryBackground, radius.s, theme.border, border, clips = true),
    children = listOf(
      RowNode(
        columnWidth,
        columnHeight,
        border + space.l + (textWidth - columnWidth) / 2,
        border + space.l,
        children = children
      )
    )
  )
}

/**
 * LinkBlock: the domain in the header; the picture at 2:1, then the site, the
 * title on one line and the description.
 */
internal fun RowLayout.linkCard(block: JSONObject, width: Double): RowNode {
  val domain = block.text("domain") ?: ""
  if (!block.flag("valid")) {
    return referenceFrame(width, "Link", "Invalid URL", action = false) { inner ->
      val text = texts.lay(domain, TextLook(style.labelM, theme.secondaryText), inner - space.xl * 2)
      RowNode(
        inner,
        space.xl * 2 + trimmedHeight(text, style.labelM),
        children = listOf(trimmed(text, style.labelM, space.xl, space.xl))
      )
    }
  }
  return referenceFrame(width, "Link", domain, action = false) { inner ->
    val image = block.text("image")?.let {
      RowNode(inner, inner / 2, content = Content.Image(it, 0.0, cover = true))
    }
    val textWidth = inner - space.xl * 2
    val children = mutableListOf<RowNode>()
    // The site name is a Text with only a weight: React Native's default 14dp,
    // the font's own line height, untrimmed.
    val site = texts.lay(
      block.text("siteName") ?: "",
      TextLook(TextStyle(14.0, weight = 500), theme.secondaryText),
      textWidth
    )
    children += RowNode(textWidth, site.height, content = Content.Text(site))
    var y = site.height + space.s
    val title = texts.lay(
      block.text("title") ?: "",
      TextLook(style.labelM, theme.primaryText),
      textWidth,
      maxLines = 1
    )
    children += trimmed(title, style.labelM, 0.0, y, textWidth)
    y += trimmedHeight(title, style.labelM)
    block.text("description")?.let {
      val text = texts.lay(it, TextLook(style.labelS, theme.secondaryText), textWidth)
      y += space.xl
      children += trimmed(text, style.labelS, 0.0, y, textWidth)
      y += trimmedHeight(text, style.labelS)
    }
    val top = image?.height ?: 0.0
    RowNode(
      inner,
      top + space.xl * 2 + y,
      children = listOfNotNull(image, RowNode(textWidth, y, space.xl, top + space.xl, children = children))
    )
  }
}

/**
 * FileUploadPreview: the file icon with its extension, then the name on one
 * line and the size.
 */
internal fun RowLayout.fileCard(block: JSONObject, width: Double) =
  referenceFrame(width, "ChannelNote", "File Upload", action = true) { inner ->
    // FilePreview at size m.
    val iconSize = 47.0
    val picture = style.fileIconUri?.let { RowNode(iconSize, iconSize, content = Content.Image(it, 0.0)) }
    val extension = block.text("ext")?.let {
      val label = texts.lay(
        it,
        TextLook(TextStyle(10.0, letterSpacing = -0.5, weight = 500), theme.tertiaryText),
        iconSize
      )
      RowNode(
        label.width,
        label.height,
        (iconSize - label.width) / 2,
        iconSize - 8 - label.height,
        Content.Text(label)
      )
    }
    val textX = iconSize + space.m
    val textWidth = max(0.0, inner - space.l * 2 - textX)
    val name = texts.lay(
      block.text("name") ?: "",
      TextLook(style.labelXl, theme.primaryText),
      textWidth,
      maxLines = 1,
      ellipsize = TextUtils.TruncateAt.MIDDLE
    )
    val lines = mutableListOf(trimmed(name, style.labelXl, 0.0, 0.0, textWidth))
    var textHeight = trimmedHeight(name, style.labelXl)
    block.text("size")?.let {
      val text = texts.lay(it, TextLook(style.labelM, theme.secondaryText), textWidth)
      textHeight += space.xl
      lines += trimmed(text, style.labelM, 0.0, textHeight, textWidth)
      textHeight += trimmedHeight(text, style.labelM)
    }
    val rowHeight = max(iconSize, textHeight)
    val row = RowNode(
      inner - space.l * 2,
      rowHeight,
      space.l,
      space.l,
      children = listOf(
        RowNode(iconSize, iconSize, children = listOfNotNull(picture, extension)),
        // Centred in the row, as the YStack's justifyContent puts it.
        RowNode(textWidth, textHeight, textX, (rowHeight - textHeight) / 2, children = lines)
      )
    )
    RowNode(inner, space.l * 2 + rowHeight, children = listOf(row))
  }

/**
 * VoiceMemoBlock: the play button, the waveform, the duration, and the
 * transcription on one line with "See more".
 */
internal fun RowLayout.voiceMemo(block: JSONObject, width: Double): RowNode {
  val src = block.text("src") ?: ""
  val (playback, expanded) = voiceMemoState(src)
  return referenceFrame(
    width,
    null,
    "Voice Memo",
    action = false,
    trailingIcon = "Wave",
    centered = true
  ) { inner ->
    val contentWidth = inner - space.l * 2
    // The play button: $4xl square on $background, its icon 24dp, or a
    // spinner while it loads.
    val button = space.xxxxl
    val isLoading = playback?.status == "loading"
    val iconSize = if (isLoading) 20.0 else 24.0
    val play = RowNode(
      button,
      button,
      content = Content.Tap("row:voicememo:$src"),
      children = listOf(
        RowNode(
          button,
          button,
          content = Content.Box(theme.background, 8.0),
          children = listOf(
            RowNode(
              iconSize,
              iconSize,
              (button - iconSize) / 2,
              (button - iconSize) / 2,
              if (isLoading) {
                Content.Spinner
              } else {
                Content.Icon(if (playback?.status == "playing") "Stop" else "Play", theme.primaryText)
              }
            )
          )
        )
      )
    )
    val waveX = button + space.xl
    val lineWidth = contentWidth - waveX
    var waveWidth = lineWidth
    val waveHeight = 22.0
    val duration = block.text("duration")?.let {
      val text = texts.lay(playback?.time ?: it, TextLook(style.labelS, theme.secondaryText), lineWidth)
      waveWidth = lineWidth - 9 - text.width
      trimmed(text, style.labelS, waveWidth + 9, (waveHeight - trimmedHeight(text, style.labelS)) / 2)
    }
    val rects = candles(block.optJSONArray("waveform")?.numbers() ?: emptyList(), waveWidth, waveHeight)
    val candles = RowNode(
      waveWidth,
      waveHeight,
      // Tapping or dragging along it seeks, 12dp above and below too.
      content = Content.Tap(
        "row:seek:${block.number("seconds") ?: 0.0}\u001f$src",
        style = TapStyle(pressOpacity = null, slopY = 12.0)
      ),
      children = listOf(
        RowNode(
          waveWidth,
          waveHeight,
          content = Content.Candles(
            rects,
            theme.tertiaryText,
            played = (playback?.played ?: 0.0) * rects.size,
            playedColor = theme.primaryText
          )
        )
      )
    )
    val wave = RowNode(
      lineWidth,
      waveHeight,
      waveX,
      (button - waveHeight) / 2,
      children = listOfNotNull(candles, duration)
    )
    val children = mutableListOf(RowNode(contentWidth, button, space.l, space.l, children = listOf(play, wave)))
    var height = space.l + button
    val transcription = block.text("transcription")
    if (transcription != null && expanded) {
      val text = texts.lay(transcription, TextLook(style.labelM, theme.primaryText), contentWidth)
      val lineHeight = text.height - style.labelM.trimTop
      children += RowNode(
        contentWidth,
        lineHeight,
        space.l,
        height + space.l,
        children = listOf(trimmed(text, style.labelM, 0.0, 0.0))
      )
      height += space.l + lineHeight
    } else if (transcription != null) {
      val more = texts.lay("See more", TextLook(style.labelM, theme.tertiaryText), contentWidth)
      val textWidth = contentWidth - space.s - more.width
      val text = texts.lay(transcription, TextLook(style.labelM, theme.primaryText), textWidth, maxLines = 1)
      // Aligned on their baselines, which for two lines of the same style puts
      // both at the top, the row keeping the space below: the text's height
      // without its top trim.
      val lineHeight = text.height - style.labelM.trimTop
      children += RowNode(
        contentWidth,
        lineHeight,
        space.l,
        height + space.l,
        children = listOf(
          trimmed(text, style.labelM, 0.0, 0.0, textWidth),
          RowNode(
            more.width,
            more.height,
            textWidth + space.s,
            content = Content.Tap("row:more:$src"),
            children = listOf(trimmed(more, style.labelM, 0.0, 0.0))
          )
        )
      )
      height += space.l + lineHeight
    }
    RowNode(inner, height + space.l, children = children)
  }
}

/**
 * Waveform's candles: 3dp wide, 1dp apart, as many as fit, centred vertically
 * and at least 5dp tall; short memos are padded out.
 */
private fun candles(values: List<Double>, width: Double, height: Double): List<RectF> {
  val candleWidth = 3.0
  val step = candleWidth + 1
  val count = floor(width / step).toInt()
  val shown = if (values.size > count && count > 0) {
    // simplifyWaveform: averages over equal buckets.
    val bucket = values.size.toDouble() / count
    List(count) { index ->
      val start = floor(index * bucket).toInt()
      val end = floor((index + 1) * bucket).toInt()
      values.subList(start, max(start + 1, end)).average()
    }
  } else {
    values + List(max(0, count - values.size)) { null }
  }
  val maximum = values.maxOrNull() ?: 0.0
  return shown.mapIndexed { index, value ->
    val ratio = if (value == null) 0.0 else if (maximum == 0.0) 1.0 else value / maximum
    val candleHeight = max(5.0, height * ratio)
    val top = (height - candleHeight) / 2
    RectF(
      (index * step).toFloat(),
      top.toFloat(),
      (index * step + candleWidth).toFloat(),
      (top + candleHeight).toFloat()
    )
  }
}

/**
 * VideoPreview: the poster at the video's ratio (square when unknown), no wider
 * than the video, with a play badge and the duration over it.
 */
internal fun RowLayout.video(block: JSONObject, columnWidth: Double): RowNode {
  val pixels = statedPixels(block)
  val width = min(columnWidth, pixels?.first ?: columnWidth)
  val height = pixels?.let { width * it.second / it.first } ?: width
  val poster = block.text("poster")
  val badge = space.xxxxl
  val playSize = style.avatarSize
  val play = RowNode(
    badge,
    badge,
    (width - badge) / 2,
    (height - badge) / 2,
    Content.Box(style.mediaScrim, badge / 2),
    listOf(
      RowNode(
        playSize,
        playSize,
        (badge - playSize) / 2,
        (badge - playSize) / 2,
        Content.Icon("Play", Color.WHITE)
      )
    )
  )
  val duration = block.text("duration")?.let {
    // A Text with only a size and a weight: untrimmed.
    val text = texts.lay(it, TextLook(TextStyle(14.0, weight = 500), Color.WHITE), width)
    val badgeWidth = text.width + space.s * 2
    val badgeHeight = text.height + space.xxs * 2
    RowNode(
      badgeWidth,
      badgeHeight,
      width - 8 - badgeWidth,
      height - 8 - badgeHeight,
      Content.Box(style.mediaScrim, radius.s),
      listOf(RowNode(text.width, text.height, space.s, space.xxs, Content.Text(text)))
    )
  }
  return RowNode(
    width,
    height,
    content = if (poster == null) Content.Box(theme.secondaryBackground, radius.m) else null,
    children = listOfNotNull(
      poster?.let { RowNode(width, height, content = Content.Image(it, radius.m)) },
      play,
      duration
    )
  )
}
