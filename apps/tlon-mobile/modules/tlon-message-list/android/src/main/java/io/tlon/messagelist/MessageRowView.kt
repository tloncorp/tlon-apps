package io.tlon.messagelist

import android.content.Context
import android.content.res.ColorStateList
import android.graphics.Canvas
import android.graphics.drawable.Animatable
import android.graphics.drawable.Drawable
import android.os.Bundle
import android.os.SystemClock
import android.view.MotionEvent
import android.view.View
import android.view.ViewGroup
import android.view.accessibility.AccessibilityNodeInfo
import android.view.accessibility.AccessibilityNodeInfo.AccessibilityAction
import android.view.animation.PathInterpolator
import android.widget.HorizontalScrollView
import android.widget.ProgressBar

/** When a row was highlighted, and how it looks. */
internal class RowHighlight(val start: Long, val color: Int, val radius: Float)

/**
 * Draws one row, at the height it was measured to. Everything is drawn in one
 * pass, in order, but what scrolls sideways, spinners and what React draws,
 * which are views.
 */
internal class MessageRowView(
  context: Context,
  private val painter: RowPainter,
  private val pictures: MessagePictures,
  /** The React views there are, by the id a row keeps their space under. */
  private val hosted: Map<String, HostedSlot>,
  private val gestures: RowGestures.Target
) : ViewGroup(context) {
  private val accessibilityActions = object : RowAccessibility.Actions {
    override fun press(target: String): Boolean {
      gestures.onTap(this@MessageRowView, target, left + width / 2f, top + height / 2f)
      return true
    }

    override fun holdLabel(target: String) = when {
      row?.noMenu != false -> null
      target.startsWith("row:reaction:") -> "View reactions"
      else -> HOLD_LABEL
    }

    override fun hold(target: String) = gestures.onHold(this@MessageRowView, target)
  }
  private val accessibility = RowAccessibility(this, painter.density, pictures::hasFailed, accessibilityActions) { views[it] }

  var row: MessageRow? = null
    set(value) {
      if (field === value) return
      val previous = field
      field = value
      pressed = null
      placeViews(keepingScroll = previous?.key == value?.key)
      if (previous != null && previous.key == value?.key) pictures.replace(previous.images, value.images)
      findPictures()
      accessibility.items = value?.items.orEmpty()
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

  /** The control being held, which its style may dim or fill. */
  var pressed: TapGroup? = null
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

  /** The row's scrollers, spinners and React views, by what they draw. */
  private var views = emptyMap<DrawItem, View>()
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
    if (pictures.hasFailed(src)) accessibility.changed()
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
    val scrolled =
      if (keepingScroll) views.values.filterIsInstance<RowScroller>().map { it.scrollX } else emptyList()
    var scroller = 0
    val next = LinkedHashMap<DrawItem, View>()
    for (item in row?.items.orEmpty()) {
      when (val content = item.content) {
        is Content.Scroller ->
          next[item] = RowScroller(context, painter, item, accessibilityActions).also {
            it.startAt = scrolled.getOrElse(scroller++) { 0 }
          }
        is Content.Spinner -> next[item] = ProgressBar(context, null, android.R.attr.progressBarStyleSmall).apply {
          indeterminateTintList = ColorStateList.valueOf(SPINNER_COLOR)
        }
        is Content.Hosted -> hosted[content.id]?.let { next[item] = it }
        else -> Unit
      }
    }
    // A React view that stays is left in place: taking it out would end a
    // touch on it, or its focus.
    for (index in childCount - 1 downTo 0) {
      if (next.values.none { it === getChildAt(index) }) removeViewAt(index)
    }
    views = next
    addViews()
  }

  private fun addViews() {
    for (view in views.values) {
      if (view.parent === this) continue
      (view as? HostedSlot)?.leave()
      addView(view)
    }
  }

  /** Takes back React views another view of this row has had since. */
  fun reclaimHosted() {
    if (views.values.any { it.parent !== this }) addViews()
  }

  /** A row's React views have come or gone. */
  fun hostedChanged() {
    if (row?.items?.any { it.content is Content.Hosted } == true) placeViews(keepingScroll = true)
  }

  // Touches, in this view's coordinates

  fun isOnHosted(y: Float) =
    views.any { (item, view) -> view is HostedSlot && y >= item.frame.top && y < item.frame.bottom }

  /** The control at a point, counting the room around it that counts as it. */
  fun control(x: Float, y: Float): DrawItem? = row?.items?.control(x, y, painter.density)

  /** What a tap at a point is on: a control, else a link in the text there, else a control close by. */
  fun tapTarget(x: Float, y: Float): String? {
    val items = row?.items ?: return null
    val exact = items.control(x, y, painter.density, withSlop = false)
    if (exact != null) return (exact.content as Content.Tap).id
    items.link(x, y, painter.density)?.let { return it }
    for ((item, view) in views) {
      if (view !is RowScroller || !item.frame.contains(x, y)) continue
      item.children.link(x - item.frame.left + view.scrollX, y - item.frame.top, painter.density)?.let { return it }
    }
    return (control(x, y)?.content as? Content.Tap)?.id
  }

  // For TalkBack and UI tests: a "Post", as the React row is, that holds its
  // texts and controls

  override fun getAccessibilityNodeProvider() = accessibility

  override fun dispatchHoverEvent(event: MotionEvent) = accessibility.hover(event) || super.dispatchHoverEvent(event)

  override fun onInitializeAccessibilityNodeInfo(info: AccessibilityNodeInfo) {
    super.onInitializeAccessibilityNodeInfo(info)
    val row = row ?: return
    if (row.isHosted) return
    info.viewIdResourceName = "Post"
    if (gestures.handlesRowTaps) {
      info.isClickable = true
      info.addAction(AccessibilityAction.ACTION_CLICK)
    }
    if (!row.noMenu) {
      info.isLongClickable = true
      info.addAction(AccessibilityAction(AccessibilityNodeInfo.ACTION_LONG_CLICK, HOLD_LABEL))
    }
  }

  override fun performAccessibilityAction(action: Int, arguments: Bundle?): Boolean = when {
    action == AccessibilityNodeInfo.ACTION_CLICK && gestures.handlesRowTaps -> {
      gestures.onTap(this, null, left + width / 2f, top + height / 2f)
      true
    }
    action == AccessibilityNodeInfo.ACTION_LONG_CLICK -> gestures.onHold(this, null)
    else -> super.performAccessibilityAction(action, arguments)
  }

  /** PostArrival's fade, from transparent, for a row that just arrived. */
  fun fadeIn(delay: Long, duration: Long) {
    alpha = 0f
    animate().alpha(1f).setStartDelay(delay).setDuration(duration).setInterpolator(EASE_IN_OUT).withLayer()
  }

  fun endFade() {
    animate().cancel()
    alpha = 1f
  }

  override fun onMeasure(widthMeasureSpec: Int, heightMeasureSpec: Int) {
    setMeasuredDimension(MeasureSpec.getSize(widthMeasureSpec), row?.height ?: 0)
  }

  override fun onLayout(changed: Boolean, l: Int, t: Int, r: Int, b: Int) {
    for ((item, view) in views) {
      val frame = item.frame
      view.measure(
        MeasureSpec.makeMeasureSpec(frame.width().toInt(), MeasureSpec.EXACTLY),
        MeasureSpec.makeMeasureSpec(frame.height().toInt(), MeasureSpec.EXACTLY)
      )
      // React pads its view to the column itself.
      val left = if (view is HostedSlot) 0 else frame.left.toInt()
      val right = if (view is HostedSlot) width else frame.right.toInt()
      view.layout(left, frame.top.toInt(), right, frame.bottom.toInt())
    }
  }

  override fun dispatchDraw(canvas: Canvas) {
    val row = row ?: return
    drawHighlight(canvas, row)
    var group: TapGroup? = null
    var layer = -1
    for (item in row.items) {
      if (item.group !== group) {
        if (layer >= 0) canvas.restoreToCount(layer)
        layer = -1
        group = item.group
        // Faded as one, as a View's opacity composites what is in it.
        val held = if (group != null && group === pressed) group.tap.style.pressOpacity else null
        val opacity = (group?.tap?.opacity ?: 1.0) * (held ?: 1f)
        if (opacity < 1) {
          layer = canvas.saveLayerAlpha(0f, 0f, width.toFloat(), height.toFloat(), (opacity * 255).toInt())
        }
      }
      val view = views[item]?.takeIf { it.parent === this }
      if (item.unlessLoaded != null && !pictures.hasFailed(item.unlessLoaded)) continue
      val clip = item.clip
      if (clip != null) {
        canvas.save()
        painter.clip(canvas, clip.rect, clip.radius)
      }
      val fill = (item.content as? Content.Tap)?.style?.pressFill
      if (fill != null && item.group === pressed) painter.pressedFill(canvas, item, fill)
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
    // react-native-ease's easeInOut.
    val EASE_IN_OUT = PathInterpolator(0.42f, 0f, 0.58f, 1f)
    const val HOLD_LABEL = "Message actions"
    const val HIGHLIGHT_HOLD_MS = 3000L
    const val HIGHLIGHT_FADE_MS = 2000L

    // LoadingSpinner's $color.gray700.
    const val SPINNER_COLOR = 0xFF999999.toInt()
  }
}

/** Part of a row that scrolls sideways: code, or a table. */
private class RowScroller(
  context: Context,
  painter: RowPainter,
  item: DrawItem,
  actions: RowAccessibility.Actions
) : HorizontalScrollView(context) {
  /** Where it was scrolled to before its row was drawn again. */
  var startAt = 0

  init {
    isHorizontalScrollBarEnabled = false
    addView(object : View(context) {
      private val accessibility = RowAccessibility(this, painter.density, { false }, actions).also {
        it.items = item.children
      }

      override fun getAccessibilityNodeProvider() = accessibility

      override fun dispatchHoverEvent(event: MotionEvent) =
        accessibility.hover(event) || super.dispatchHoverEvent(event)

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
