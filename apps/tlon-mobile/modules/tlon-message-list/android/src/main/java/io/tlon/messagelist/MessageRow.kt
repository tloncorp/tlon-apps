package io.tlon.messagelist

import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.Typeface
import android.text.Layout
import android.text.Spannable
import android.text.SpannableString
import android.text.SpannableStringBuilder
import android.text.Spanned
import android.text.StaticLayout
import android.text.TextPaint
import android.text.TextUtils
import android.text.style.ForegroundColorSpan
import android.text.style.LineHeightSpan
import android.text.style.StrikethroughSpan
import android.text.style.StyleSpan
import android.text.style.TypefaceSpan
import android.view.View
import org.json.JSONArray
import org.json.JSONObject
import kotlin.math.ceil
import kotlin.math.floor
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

/** A measured row: its exact height and everything it draws, in pixels. */
class MessageRow(val key: String, val height: Int, val text: String, val items: List<Item>) {
  sealed interface Item {
    fun draw(canvas: Canvas)
  }

  class Text(private val layout: Layout, private val x: Float, private val y: Float) : Item {
    override fun draw(canvas: Canvas) {
      canvas.save()
      canvas.translate(x, y)
      layout.draw(canvas)
      canvas.restore()
    }
  }

  class Box(private val rect: RectF, private val radius: Float, color: Int) : Item {
    private val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply { this.color = color }

    override fun draw(canvas: Canvas) = canvas.drawRoundRect(rect, radius, radius, paint)
  }
}

/** Draws one row, at the height it was measured to. */
class MessageRowView(context: Context) : View(context) {
  var row: MessageRow? = null
    set(value) {
      if (field === value) return
      field = value
      contentDescription = value?.text
      // The list keeps a view's measured size unless it is told otherwise.
      forceLayout()
      invalidate()
    }

  override fun onMeasure(widthMeasureSpec: Int, heightMeasureSpec: Int) {
    setMeasuredDimension(MeasureSpec.getSize(widthMeasureSpec), row?.height ?: 0)
  }

  override fun onDraw(canvas: Canvas) {
    row?.items?.forEach { it.draw(canvas) }
  }
}

/**
 * Turns rows, as nativeRowsJson writes them, into measured ones at one width,
 * style and theme. It holds nothing that changes, so a page of rows can be
 * measured off the main thread.
 */
class MessageRowMeasurer(
  private val width: Int,
  private val style: JSONObject,
  private val theme: Map<String, Int>,
  private val density: Float,
  private val fontScale: Float
) {
  private class TextStyle(
    val paint: TextPaint,
    val lineHeight: Int,
    val trimTop: Float,
    val trimBottom: Float
  )

  private val body = textStyle("body", "primaryText")
  private val name = textStyle("label2xl", "primaryText")
  private val label = textStyle("labelM", "secondaryText")
  private val mono = textStyle("monoM", "primaryText")

  private fun color(name: String) = theme[name] ?: Color.TRANSPARENT

  private fun space(name: String) = px(style.getJSONObject("space").getDouble(name))

  private fun px(dp: Double) = (dp * density).toFloat()

  private fun textStyle(name: String, color: String): TextStyle {
    val json = style.getJSONObject(name)
    val scaled = density * fontScale
    val size = ceil(json.getDouble("fontSize") * scaled).toFloat()
    val family = if (json.isNull("fontFamily")) null else json.getString("fontFamily")
    val paint = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
      textSize = size
      typeface = Typeface.create(
        if (family == "monospace") Typeface.MONOSPACE else Typeface.DEFAULT,
        json.optString("fontWeight", "400").toIntOrNull() ?: 400,
        false
      )
      letterSpacing = (json.getDouble("letterSpacing") * scaled / size).toFloat()
      this.color = this@MessageRowMeasurer.color(color)
    }
    return TextStyle(
      paint,
      ceil(json.getDouble("lineHeight") * scaled).toInt(),
      px(json.getDouble("trimTop")),
      px(json.getDouble("trimBottom"))
    )
  }

  private class Laid(val layout: Layout, val style: TextStyle) {
    val height get() = layout.height - style.trimTop - style.trimBottom
    val lineWidth get() = if (layout.lineCount == 0) 0f else layout.getLineWidth(0)
  }

  /** As React Native lays a Text out: its line heights, breaks and padding. */
  private fun lay(text: CharSequence, style: TextStyle, width: Float, maxLines: Int = Int.MAX_VALUE): Laid {
    val spannable = SpannableString.valueOf(text)
    spannable.setSpan(LineHeight(style.lineHeight), 0, spannable.length, Spanned.SPAN_INCLUSIVE_INCLUSIVE)
    val layout = StaticLayout.Builder
      .obtain(spannable, 0, spannable.length, TextPaint(style.paint), max(0, floor(width).toInt()))
      .setIncludePad(true)
      .setBreakStrategy(Layout.BREAK_STRATEGY_HIGH_QUALITY)
      .setHyphenationFrequency(Layout.HYPHENATION_FREQUENCY_NONE)
      .setUseLineSpacingFromFallbacks(true)
      .setMaxLines(maxLines)
      .setEllipsize(if (maxLines == Int.MAX_VALUE) null else TextUtils.TruncateAt.END)
      .build()
    return Laid(layout, style)
  }

  fun measure(json: String): MessageRow {
    val row = JSONObject(json)
    val items = mutableListOf<MessageRow.Item>()
    val description = StringBuilder()
    val m = space("m")
    val l = space("l")
    // The list's content has $m of padding on each side.
    val rowWidth = max(0f, width - m * 2)
    var y = 0f

    fun add(laid: Laid, x: Float, top: Float) {
      items += MessageRow.Text(laid.layout, x, (top - laid.style.trimTop).roundToInt().toFloat())
      if (description.isNotEmpty()) description.append('\n')
      description.append(laid.layout.text)
    }

    if (row.optBoolean("startsBlock")) y += m

    val unread = row.textOrNull("unreadDivider")
    (unread ?: row.textOrNull("dayDivider"))?.let { divider ->
      // ChannelDivider: a centred pill with $l above and below.
      val text = SpannableString(divider)
      if (unread != null) {
        text.setSpan(ForegroundColorSpan(color("background")), 0, text.length, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
      }
      val laid = lay(text, label, rowWidth - m * 2, maxLines = 1)
      val pillWidth = laid.lineWidth + m * 2
      val pillHeight = space("s") * 2 + laid.height
      val x = m + (rowWidth - pillWidth) / 2
      items += MessageRow.Box(
        RectF(x, y + l, x + pillWidth, y + l + pillHeight),
        px(style.getJSONObject("radius").getDouble("xxl")),
        color(if (unread != null) "positiveActionText" else "border")
      )
      add(laid, x + m, y + l + space("s"))
      y += l * 2 + pillHeight + m
    }

    row.optJSONObject("author")?.let { author ->
      // ChatAuthorRow: the avatar, then the name and the time beside it.
      val avatar = px(style.getDouble("avatarSize"))
      val textX = m + l + avatar + l
      val textWidth = max(0f, m + rowWidth - l - textX)
      val nameText = lay(author.getString("name"), name, textWidth, maxLines = 1)
      val line = max(avatar, nameText.height)
      items += MessageRow.Box(
        RectF(m + l, y + l, m + l + avatar, y + l + avatar),
        px(style.getJSONObject("radius").getDouble("xs")),
        color("secondaryBackground")
      )
      add(nameText, textX, y + l + (line - nameText.height) / 2)
      // Never shortened: after a long name it runs on into the margin.
      val timeText = lay(author.getString("time"), label, textWidth, maxLines = 1)
      add(timeText, textX + nameText.lineWidth + l, y + l + (line - timeText.height + space("xs")) / 2)
      y += l + line + space("xxs")
    }

    val contentX = m + space("xxxxl")
    val contentWidth = max(0f, m + rowWidth - contentX - l)
    val notice = row.optJSONObject("notice")
    if (notice != null) {
      val laid = lay(notice.getString("label"), label, contentWidth)
      add(laid, contentX, y + l)
      y += l * 2 + laid.height
    }
    val blocks = row.optJSONArray("blocks") ?: JSONArray()
    for (index in 0 until blocks.length()) {
      val block = blocks.getJSONObject(index)
      val runs = block.optJSONArray("runs")
      when {
        block.getString("type") == "code" && runs != null -> {
          val laid = lay(runs.joined(), mono, contentWidth - l * 2)
          val height = laid.height + l * 2
          items += box(contentX, y + l, contentWidth, height)
          add(laid, contentX + l, y + l * 2)
          y += l * 2 + height
        }
        runs != null -> {
          val laid = lay(styled(runs), body, contentWidth)
          add(laid, contentX, y + l)
          y += l * 2 + laid.height
        }
        // Everything else keeps a box in its place for now.
        else -> {
          val height = boxHeight(block, contentWidth)
          items += box(contentX, y + l, contentWidth, height)
          y += l * 2 + height
        }
      }
    }
    return MessageRow(row.getString("key"), y.roundToInt(), description.toString(), items)
  }

  private fun box(x: Float, y: Float, width: Float, height: Float) = MessageRow.Box(
    RectF(x, y, x + width, y + height),
    px(style.getJSONObject("radius").getDouble("s")),
    color("secondaryBackground")
  )

  private fun boxHeight(block: JSONObject, width: Float): Float {
    val w = block.optDouble("width", 0.0)
    val h = block.optDouble("height", 0.0)
    return if (w > 0 && h > 0) min(width * (h / w).toFloat(), px(400.0)) else px(72.0)
  }

  private fun styled(runs: JSONArray): CharSequence {
    val text = SpannableStringBuilder()
    for (index in 0 until runs.length()) {
      val run = runs.getJSONObject(index)
      val start = text.length
      text.append(run.getString("text"))
      fun span(what: Any) = text.setSpan(what, start, text.length, Spannable.SPAN_EXCLUSIVE_EXCLUSIVE)
      if (run.optBoolean("bold")) span(StyleSpan(Typeface.BOLD))
      if (run.optBoolean("italic")) span(StyleSpan(Typeface.ITALIC))
      if (run.optBoolean("strike")) span(StrikethroughSpan())
      if (run.optBoolean("code")) span(TypefaceSpan("monospace"))
      if (run.has("link") || run.has("mention")) span(ForegroundColorSpan(color("positiveActionText")))
    }
    return text
  }

  private fun JSONArray.joined() =
    (0 until length()).joinToString("") { getJSONObject(it).getString("text") }

  private fun JSONObject.textOrNull(name: String) =
    if (isNull(name)) null else getString(name)

  /** React Native's CustomLineHeightSpan, which is internal to it. */
  private class LineHeight(private val height: Int) : LineHeightSpan {
    override fun chooseHeight(
      text: CharSequence,
      start: Int,
      end: Int,
      spanstartv: Int,
      v: Int,
      fm: Paint.FontMetricsInt
    ) {
      val leading = height - (fm.descent - fm.ascent)
      fm.ascent -= ceil(leading / 2f).toInt()
      fm.descent += floor(leading / 2f).toInt()
      if (start == 0) fm.top = fm.ascent
      if (end == text.length) fm.bottom = fm.descent
    }
  }
}
