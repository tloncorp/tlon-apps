package io.tlon.messagelist

import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF
import android.graphics.Typeface
import android.text.Layout
import android.text.SpannableString
import android.text.SpannableStringBuilder
import android.text.Spanned
import android.text.StaticLayout
import android.text.TextDirectionHeuristics
import android.text.TextPaint
import android.text.TextUtils
import android.text.style.LineHeightSpan
import android.text.style.MetricAffectingSpan
import org.json.JSONObject
import kotlin.math.ceil
import kotlin.math.floor
import kotlin.math.max
import kotlin.math.min

/** A text laid out, with its size in dp. */
internal class RowText(val layout: Layout, val width: Double, val height: Double) {
  /** What a link or mention at a point in the text opens, in pixels from its top left. */
  fun press(x: Float, y: Float): String? {
    val text = layout.text as? Spanned ?: return null
    if (y < 0 || y >= layout.height) return null
    val line = layout.getLineForVertical(y.toInt())
    if (x < layout.getLineLeft(line) || x > layout.getLineRight(line)) return null
    // The offset is the nearest gap between characters; the one touched is on
    // either side of it.
    val nearest = layout.getOffsetForHorizontal(line, x)
    val isBefore = (x < layout.getPrimaryHorizontal(nearest)) != layout.isRtlCharAt(nearest)
    val touched = (if (isBefore) nearest - 1 else nearest).coerceIn(layout.getLineStart(line), text.length)
    return text.getSpans(touched, touched + 1, Press::class.java).firstOrNull {
      text.getSpanStart(it) <= touched && touched < text.getSpanEnd(it)
    }?.id
  }

  /** A link or mention: what it opens, and where its first line is, in pixels. */
  class Link(val text: String, val press: String, val bounds: RectF)

  fun links(): List<Link> {
    val text = layout.text as? Spanned ?: return emptyList()
    return text.getSpans(0, text.length, Press::class.java).sortedBy(text::getSpanStart).map { press ->
      val start = text.getSpanStart(press)
      val end = text.getSpanEnd(press)
      val path = Path()
      layout.getSelectionPath(start, min(end, layout.getLineEnd(layout.getLineForOffset(start))), path)
      Link(text.substring(start, end), press.id, RectF().also { path.computeBounds(it, true) })
    }
  }

  /** Marks a run that opens something when tapped. */
  class Press(val id: String)
}

/** One entry of the type ramp (NativeTextStyle), in dp; no line height is the font's own. */
internal class TextStyle(
  val fontSize: Double,
  val lineHeight: Double? = null,
  val letterSpacing: Double = 0.0,
  /** Null for text that names none, which React Native sets a little differently. */
  val weight: Int? = null,
  val monospace: Boolean = false,
  val trimTop: Double = 0.0,
  val trimBottom: Double = 0.0
) {
  constructor(json: JSONObject) : this(
    fontSize = json.getDouble("fontSize"),
    lineHeight = json.getDouble("lineHeight").takeIf { it > 0 },
    letterSpacing = json.getDouble("letterSpacing"),
    weight = json.getString("fontWeight").toIntOrNull() ?: 400,
    monospace = json.text("fontFamily") == "monospace",
    trimTop = json.getDouble("trimTop"),
    trimBottom = json.getDouble("trimBottom")
  )
}

/** How one run of a text is drawn. */
internal class TextLook(
  val style: TextStyle,
  val color: Int,
  val bold: Boolean = false,
  val italic: Boolean = false,
  val background: Int = 0,
  val underline: Boolean = false,
  val strike: Boolean = false,
  /** What tapping it opens: "<kind><US><value>". */
  val press: String? = null
)

internal enum class TextAlign { START, CENTER, RIGHT }

/** Lays text out as React Native's TextLayoutManager does. */
internal class TextMeasurer(private val density: Double, fontScale: Double) {
  private val scaled = density * fontScale

  /** A look's font and colours on a paint. */
  private inner class Dress(look: TextLook) : MetricAffectingSpan() {
    private val size = ceil(look.style.fontSize * scaled).toFloat()
    private val spacing = (look.style.letterSpacing * scaled / size).toFloat()
    private val weight = if (look.bold) 700 else look.style.weight ?: 400
    private val typeface = Typeface.create(
      if (look.style.monospace) Typeface.MONOSPACE else Typeface.DEFAULT,
      weight,
      look.italic
    )

    // React Native turns these on for text that names a font, weight or slant.
    private val exact = look.style.monospace || look.italic || look.bold || look.style.weight != null
    private val look = look

    override fun updateMeasureState(paint: TextPaint) {
      paint.textSize = size
      paint.letterSpacing = spacing
      paint.typeface = typeface
      paint.isSubpixelText = exact
      paint.isLinearText = exact
    }

    override fun updateDrawState(paint: TextPaint) {
      updateMeasureState(paint)
      paint.color = look.color
      paint.bgColor = look.background
      paint.isUnderlineText = look.underline
      paint.isStrikeThruText = look.strike
    }
  }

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

  private fun lineHeight(style: TextStyle) = style.lineHeight?.let { LineHeight(ceil(it * scaled).toInt()) }

  /**
   * Text of one look, at most `maxWidth` wide, or exactly that wide when
   * stretched, as a Text that fills its column is.
   */
  fun lay(
    text: String,
    look: TextLook,
    maxWidth: Double?,
    maxLines: Int = 0,
    ellipsize: TextUtils.TruncateAt = TextUtils.TruncateAt.END,
    align: TextAlign = TextAlign.START,
    stretch: Boolean = false,
    balanced: Boolean = false
  ): RowText {
    val paint = TextPaint(Paint.ANTI_ALIAS_FLAG)
    Dress(look).updateDrawState(paint)
    val spannable = SpannableString(text)
    lineHeight(look.style)?.let { spannable.setSpan(it, 0, text.length, Spanned.SPAN_INCLUSIVE_INCLUSIVE) }
    look.press?.let { spannable.setSpan(RowText.Press(it), 0, text.length, Spanned.SPAN_INCLUSIVE_INCLUSIVE) }
    return lay(spannable, paint, maxWidth, maxLines, ellipsize, align, stretch, balanced)
  }

  /** Text of several looks. */
  fun lay(
    runs: List<Pair<String, TextLook>>,
    maxWidth: Double?,
    align: TextAlign = TextAlign.START,
    stretch: Boolean = false
  ): RowText {
    runs.singleOrNull()?.let { (text, look) -> return lay(text, look, maxWidth, align = align, stretch = stretch) }
    val text = SpannableStringBuilder()
    for ((string, look) in runs) {
      val start = text.length
      text.append(string)
      text.setSpan(Dress(look), start, text.length, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
      lineHeight(look.style)?.let { text.setSpan(it, start, text.length, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE) }
      look.press?.let { text.setSpan(RowText.Press(it), start, text.length, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE) }
    }
    val paint = TextPaint(Paint.ANTI_ALIAS_FLAG)
    runs.firstOrNull()?.let { Dress(it.second).updateMeasureState(paint) }
    return lay(text, paint, maxWidth, 0, TextUtils.TruncateAt.END, align, stretch)
  }

  private fun lay(
    text: CharSequence,
    paint: TextPaint,
    maxWidth: Double?,
    maxLines: Int,
    ellipsize: TextUtils.TruncateAt,
    align: TextAlign,
    stretch: Boolean,
    balanced: Boolean = false
  ): RowText {
    // A width that came from pixels can come back a hair off them.
    val limit = maxWidth?.let {
      max(0, if (stretch) ceil(it * density - 0.001).toInt() else floor(it * density + 0.001).toInt())
    }
    val width = if (stretch && limit != null) {
      limit
    } else {
      min(ceil(Layout.getDesiredWidth(text, paint)).toInt(), limit ?: Int.MAX_VALUE)
    }
    // React Native starts every text at the left, whichever way it reads.
    val isRightToLeft = TextDirectionHeuristics.FIRSTSTRONG_LTR.isRtl(text, 0, text.length)
    val layout = StaticLayout.Builder
      .obtain(text, 0, text.length, paint, width)
      .setAlignment(
        when {
          align == TextAlign.CENTER -> Layout.Alignment.ALIGN_CENTER
          (align == TextAlign.RIGHT) != isRightToLeft -> Layout.Alignment.ALIGN_OPPOSITE
          else -> Layout.Alignment.ALIGN_NORMAL
        }
      )
      .setIncludePad(true)
      .setBreakStrategy(if (balanced) Layout.BREAK_STRATEGY_BALANCED else Layout.BREAK_STRATEGY_HIGH_QUALITY)
      .setHyphenationFrequency(Layout.HYPHENATION_FREQUENCY_NONE)
      .setUseLineSpacingFromFallbacks(true)
      .apply { if (maxLines > 0) setMaxLines(maxLines).setEllipsize(ellipsize) }
      .build()
    val lines = if (maxLines > 0) min(maxLines, layout.lineCount) else layout.lineCount
    return RowText(layout, width / density, layout.getLineBottom(lines - 1) / density)
  }
}
