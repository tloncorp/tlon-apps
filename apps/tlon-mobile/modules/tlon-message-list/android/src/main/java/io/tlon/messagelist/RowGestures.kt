package io.tlon.messagelist

import android.content.Context
import android.view.MotionEvent
import android.view.ViewConfiguration
import kotlin.math.abs

/**
 * Taps, holds and waveform drags on the rows. It watches the touches the list
 * gets, so scrolling, and code that scrolls sideways, work as they would
 * without it.
 */
internal class RowGestures(context: Context, private val list: Target) {
  interface Target {
    /** Whether a tap on a row, away from its controls, does something. */
    val handlesRowTaps: Boolean

    /** The row view at a point in the list. */
    fun rowAt(x: Float, y: Float): MessageRowView?

    fun postDelayed(action: Runnable, delay: Long): Boolean

    fun removeCallbacks(action: Runnable): Boolean

    fun onTap(row: MessageRowView?, target: String?, x: Float, y: Float)

    /** False when holding this row does nothing. */
    fun onHold(row: MessageRowView, target: String?): Boolean

    /** A drag along the waveform `target` names; `x` is from its left edge. */
    fun onScrub(row: MessageRowView, phase: String, target: DrawItem, x: Float)
  }

  private val slop = ViewConfiguration.get(context).scaledTouchSlop
  private var row: MessageRowView? = null
  private var isTracking = false
  private var startX = 0f
  private var startY = 0f

  /** The control under the finger when it came down, for its pressed look or a scrub. */
  private var control: DrawItem? = null
  private var target: String? = null
  private var scrubbed: DrawItem? = null

  private val showPress = Runnable { row?.pressed = control?.group }
  private val hold = Runnable {
    val row = row ?: return@Runnable
    if (list.onHold(row, target)) {
      cancel()
      takesTouch = true
    }
  }

  /** The rest of this touch belongs here: the list is to forget it. */
  private var takesTouch = false

  /**
   * Handles a touch before the list does. True once the touch is no longer
   * the list's.
   */
  fun onTouch(event: MotionEvent, isListMoving: Boolean): Boolean {
    when (event.actionMasked) {
      MotionEvent.ACTION_DOWN -> down(event, isListMoving)
      MotionEvent.ACTION_POINTER_DOWN -> if (scrubbed == null) cancel()
      MotionEvent.ACTION_MOVE -> move(event)
      MotionEvent.ACTION_UP -> {
        scrub("end", event.x)
        if (isTracking) up(event)
        cancel()
      }
      MotionEvent.ACTION_CANCEL -> {
        scrub("end", event.x)
        cancel()
      }
    }
    return takesTouch
  }

  private fun down(event: MotionEvent, isListMoving: Boolean) {
    cancel()
    takesTouch = false
    // A touch while the list is moving only stops it.
    if (isListMoving) return
    val touched = list.rowAt(event.x, event.y)
    if (touched != null) {
      // React views in the row take their own touches.
      if (touched.isOnHosted(event.y - touched.top)) return
      target = touched.tapTarget(event.x - touched.left, event.y - touched.top)
      control = touched.control(event.x - touched.left, event.y - touched.top)
    }
    row = touched
    isTracking = true
    startX = event.x
    startY = event.y
    if (control != null) list.postDelayed(showPress, ViewConfiguration.getTapTimeout().toLong())
    if (touched != null) list.postDelayed(hold, HOLD_MS)
  }

  private fun move(event: MotionEvent) {
    if (scrubbed != null) return scrub("move", event.x)
    if (!isTracking) return
    val across = abs(event.x - startX)
    val down = abs(event.y - startY)
    if (across <= slop && down <= slop) {
      val row = row ?: return
      if (row.control(event.x - row.left, event.y - row.top)?.group !== control?.group) row.pressed = null
      return
    }
    // Sideways drags only: others scroll the list.
    val waveform = control?.takeIf { across > down && (it.content as Content.Tap).id.startsWith(SEEK) }
    val touched = row
    cancel()
    if (waveform != null && touched != null) {
      row = touched
      scrubbed = waveform
      takesTouch = true
      scrub("begin", event.x)
    }
  }

  private fun scrub(phase: String, x: Float) {
    val waveform = scrubbed ?: return
    val row = row ?: return
    list.onScrub(row, phase, waveform, x - row.left - waveform.frame.left)
    if (phase == "end") scrubbed = null
  }

  private fun up(event: MotionEvent) {
    val row = row
    // The target is looked up again: the finger may have left it.
    val released = row?.tapTarget(event.x - row.left, event.y - row.top)
    val group = control?.group
    if (row != null && released != null && released == target && group != null) {
      // Shown for a moment, however quick the tap.
      row.pressed = group
      this.row = null
      list.postDelayed({ if (row.pressed === group) row.pressed = null }, PRESSED_MS)
    }
    list.onTap(row, released, event.x, event.y)
  }

  /** The list has started to scroll, or the touch has ended. */
  fun cancel() {
    if (scrubbed != null) return
    list.removeCallbacks(showPress)
    list.removeCallbacks(hold)
    row?.pressed = null
    row = null
    control = null
    target = null
    isTracking = false
  }

  companion object {
    const val SEEK = "row:seek:"

    /** Pressable's own delay before a press is a long one. */
    private const val HOLD_MS = 500L
    private val PRESSED_MS = ViewConfiguration.getPressedStateDuration().toLong()
  }
}

/** The innermost tap target holding a point, then any whose hitSlop reaches it. */
internal fun List<DrawItem>.control(x: Float, y: Float, density: Double, withSlop: Boolean = true): DrawItem? {
  val taps = asReversed().filter { it.content is Content.Tap }
  taps.find { it.frame.contains(x, y) }?.let { return it }
  if (!withSlop) return null
  return taps.find {
    val style = (it.content as Content.Tap).style
    val across = (style.slopX * density).toFloat()
    val down = (style.slopY * density).toFloat()
    x >= it.frame.left - across && x < it.frame.right + across && y >= it.frame.top - down && y < it.frame.bottom + down
  }
}

/** What a link or mention in the text at a point opens. */
internal fun List<DrawItem>.link(x: Float, y: Float, density: Double): String? {
  for (item in asReversed()) {
    val content = item.content as? Content.Text ?: continue
    if (!item.frame.contains(x, y)) continue
    val inset = (content.inset * density).toFloat()
    content.text.press(x - item.frame.left - inset, y - item.frame.top - inset)?.let { return "row:open:$it" }
  }
  return null
}
