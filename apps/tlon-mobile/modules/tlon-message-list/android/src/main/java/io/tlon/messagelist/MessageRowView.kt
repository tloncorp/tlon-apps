package io.tlon.messagelist

import android.content.Context
import android.content.res.ColorStateList
import android.graphics.Canvas
import android.graphics.drawable.Animatable
import android.graphics.drawable.Drawable
import android.os.SystemClock
import android.view.View
import android.view.ViewGroup
import android.widget.HorizontalScrollView
import android.widget.ProgressBar

/** When a row was highlighted, and how it looks. */
internal class RowHighlight(val start: Long, val color: Int, val radius: Float)

/**
 * Draws one row, at the height it was measured to. Everything is drawn in one
 * pass, in order, but what scrolls sideways and spinners, which are views.
 */
internal class MessageRowView(
  context: Context,
  private val painter: RowPainter,
  private val pictures: MessagePictures
) : ViewGroup(context) {
  var row: MessageRow? = null
    set(value) {
      if (field === value) return
      val previous = field
      field = value
      contentDescription = value?.text
      placeViews(keepingScroll = previous?.key == value?.key)
      findPictures()
      // The list keeps a view's measured size unless it is told otherwise.
      forceLayout()
      invalidate()
    }

  var highlight: RowHighlight? = null
    set(value) {
      if (field === value) return
      field = value
      invalidate()
    }

  /**
   * The row's images that have loaded. Kept here so that one on screen stays
   * drawn even if the shared store lets it go.
   */
  private var shown = emptyMap<ImageRequest, Shown>()

  /** The row's scrollers and spinners, in the order they are drawn. */
  private var views = emptyList<View>()
  private val showImage = { request: ImageRequest -> shown[request] }
  private val hasFailed = pictures::hasFailed

  private fun requests(): List<ImageRequest> {
    val row = row ?: return emptyList()
    return row.images + row.items.mapNotNull { item ->
      (item.content as? Content.Avatar)?.let { painter.avatarImage(it, item.frame) }
    }
  }

  /** Takes the row's images that are ready and asks for the rest. */
  private fun findPictures() {
    val before = shown
    shown = buildMap {
      for (request in requests()) {
        if (request in this) continue
        val old = before[request]
        if (old?.found?.settled == true) {
          put(request, old)
          continue
        }
        val found = pictures.picture(request)
        // One on screen goes on playing when its row is laid out again.
        val same = before.entries.find { it.key.src == request.src && it.value.picture === found?.picture }?.value
        val ready = same?.takeIf { it.found.settled == found?.settled } ?: found?.let { Shown(it) } ?: old
        if (ready != null) put(request, ready)
      }
    }
    for (old in before.values) if (shown.values.none { it === old }) stop(old)
    for (new in shown.values) if (new.player?.callback !== this) play(new)
  }

  /** An image has loaded or failed. */
  fun imageChanged(src: String) {
    if (requests().none { it.src == src }) return
    findPictures()
    invalidate()
  }

  /** Authors' avatars have changed. */
  fun avatarsChanged() {
    findPictures()
    invalidate()
  }

  private fun play(shown: Shown) {
    val player = shown.player ?: return
    player.callback = this
    if (isAttachedToWindow) (player as? Animatable)?.start()
  }

  private fun stop(shown: Shown) {
    val player = shown.player ?: return
    (player as? Animatable)?.stop()
    player.callback = null
  }

  override fun verifyDrawable(who: Drawable) =
    super.verifyDrawable(who) || shown.values.any { it.player === who }

  // Drawn over the whole frame, so a moving image redraws the row.
  override fun invalidateDrawable(drawable: Drawable) = invalidate()

  override fun onAttachedToWindow() {
    super.onAttachedToWindow()
    for (image in shown.values) (image.player as? Animatable)?.start()
    for (request in requests()) pictures.retry(request)
  }

  override fun onDetachedFromWindow() {
    super.onDetachedFromWindow()
    for (image in shown.values) (image.player as? Animatable)?.stop()
  }

  private fun placeViews(keepingScroll: Boolean) {
    val scrolled = if (keepingScroll) views.filterIsInstance<RowScroller>().map { it.scrollX } else emptyList()
    if (views.isNotEmpty()) removeAllViews()
    val items = row?.items?.filter { it.content is Content.Scroller || it.content is Content.Spinner }
    if (items.isNullOrEmpty()) {
      views = emptyList()
      return
    }
    var scroller = 0
    views = items.map { item ->
      val view = if (item.content is Content.Scroller) {
        RowScroller(context, painter, item).also { it.startAt = scrolled.getOrElse(scroller++) { 0 } }
      } else {
        ProgressBar(context, null, android.R.attr.progressBarStyleSmall).apply {
          indeterminateTintList = ColorStateList.valueOf(SPINNER_COLOR)
        }
      }
      addView(view)
      view
    }
  }

  override fun onMeasure(widthMeasureSpec: Int, heightMeasureSpec: Int) {
    setMeasuredDimension(MeasureSpec.getSize(widthMeasureSpec), row?.height ?: 0)
  }

  override fun onLayout(changed: Boolean, l: Int, t: Int, r: Int, b: Int) {
    var next = 0
    for (item in row?.items ?: return) {
      if (item.content !is Content.Scroller && item.content !is Content.Spinner) continue
      val view = views[next++]
      val frame = item.frame
      view.measure(
        MeasureSpec.makeMeasureSpec(frame.width().toInt(), MeasureSpec.EXACTLY),
        MeasureSpec.makeMeasureSpec(frame.height().toInt(), MeasureSpec.EXACTLY)
      )
      view.layout(frame.left.toInt(), frame.top.toInt(), frame.right.toInt(), frame.bottom.toInt())
    }
  }

  override fun dispatchDraw(canvas: Canvas) {
    val row = row ?: return
    drawHighlight(canvas, row)
    var nextView = 0
    var group: TapGroup? = null
    var layer = -1
    for (item in row.items) {
      if (item.group !== group) {
        if (layer >= 0) canvas.restoreToCount(layer)
        layer = -1
        group = item.group
        // Faded as one, as a View's opacity composites what is in it.
        val opacity = group?.tap?.opacity ?: 1.0
        if (opacity < 1) {
          layer = canvas.saveLayerAlpha(0f, 0f, width.toFloat(), height.toFloat(), (opacity * 255).toInt())
        }
      }
      val view = if (item.content is Content.Scroller || item.content is Content.Spinner) views[nextView++] else null
      if (item.unlessLoaded != null && !pictures.hasFailed(item.unlessLoaded)) continue
      val clip = item.clip
      if (clip != null) {
        canvas.save()
        painter.clip(canvas, clip.rect, clip.radius)
      }
      if (view != null) drawChild(canvas, view, drawingTime) else painter.draw(canvas, item, showImage, hasFailed)
      if (clip != null) canvas.restore()
    }
    if (layer >= 0) canvas.restoreToCount(layer)
  }

  /** ChatMessageHighlight: held for 3s, then faded out over 2s. */
  private fun drawHighlight(canvas: Canvas, row: MessageRow) {
    val highlight = highlight ?: return
    val frame = row.messageFrame ?: return
    val fading = SystemClock.uptimeMillis() - highlight.start - HIGHLIGHT_HOLD_MS
    if (fading >= HIGHLIGHT_FADE_MS) return
    val opacity = 1 - fading.coerceAtLeast(0) / HIGHLIGHT_FADE_MS.toFloat()
    val alpha = ((highlight.color ushr 24) * opacity).toInt()
    painter.box(canvas, frame, (highlight.color and 0xFFFFFF) or (alpha shl 24), highlight.radius)
    if (fading < 0) postInvalidateDelayed(-fading) else postInvalidateOnAnimation()
  }

  private companion object {
    const val HIGHLIGHT_HOLD_MS = 3000L
    const val HIGHLIGHT_FADE_MS = 2000L

    // LoadingSpinner's $color.gray700.
    const val SPINNER_COLOR = 0xFF999999.toInt()
  }
}

/** Part of a row that scrolls sideways: code, or a table. */
private class RowScroller(context: Context, painter: RowPainter, item: DrawItem) : HorizontalScrollView(context) {
  /** Where it was scrolled to before its row was drawn again. */
  var startAt = 0

  init {
    isHorizontalScrollBarEnabled = false
    addView(object : View(context) {
      override fun onMeasure(widthMeasureSpec: Int, heightMeasureSpec: Int) = setMeasuredDimension(
        item.children.maxOfOrNull { it.frame.right.toInt() } ?: 0,
        item.frame.height().toInt()
      )

      override fun onDraw(canvas: Canvas) {
        for (child in item.children) painter.draw(canvas, child, { null }, { false })
      }
    })
  }

  override fun onLayout(changed: Boolean, l: Int, t: Int, r: Int, b: Int) {
    super.onLayout(changed, l, t, r, b)
    if (startAt > 0) scrollTo(startAt, 0)
    startAt = 0
  }
}
