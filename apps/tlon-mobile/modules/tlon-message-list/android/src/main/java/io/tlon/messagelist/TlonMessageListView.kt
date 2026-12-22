package io.tlon.messagelist

import android.animation.ValueAnimator
import android.content.Context
import android.graphics.Color
import android.os.SystemClock
import android.util.Log
import android.view.Choreographer
import android.view.ViewGroup
import android.widget.OverScroller
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.recyclerview.widget.DiffUtil
import androidx.recyclerview.widget.LinearLayoutManager
import androidx.recyclerview.widget.RecyclerView
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.viewevent.EventDispatcher
import expo.modules.kotlin.views.ExpoView
import org.json.JSONObject
import java.util.WeakHashMap
import java.util.concurrent.Executors
import kotlin.math.abs
import kotlin.math.exp
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

internal const val LOG_TAG = "TlonMessageList"

/**
 * A conversation list drawn natively. As on iOS, it keeps the reader's place
 * itself: every change to the rows or the insets is applied together with the
 * scroll position that holds the same message at the same spot on screen, in
 * one pass on the main thread, so nothing moves unless the reader moves it.
 *
 * Every row's height is measured before the row is shown, so positions are
 * exact sums rather than the estimates RecyclerView would make.
 */
class TlonMessageListView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
  override val shouldUseAndroidLayout = true

  private val onStartReached by EventDispatcher()
  private val onEndReached by EventDispatcher()
  private val onVisibleRowsChange by EventDispatcher()
  private val onLayoutReport by EventDispatcher()

  var topInset = 0f
  var bottomInset = 0f
  var scrollEnabled = true
  var fontScale = 1f
  var initialAnchor: MessageListAnchor? = null

  /**
   * Whether the last row is the conversation's newest. While it is not, a page
   * landing below it is more to read, not a message to follow.
   */
  var followsEnd = true

  /** `followsEnd` as it was for the rows now shown: the last page of newer rows turns it on. */
  private var shownFollowsEnd = true

  private val density = resources.displayMetrics.density
  private val layoutManager = object : LinearLayoutManager(context) {
    override fun canScrollVertically() = scrollEnabled && super.canScrollVertically()
  }
  private val rowAdapter = RowAdapter()
  private val recycler = MessageRecyclerView(context)
  private val spring = ScrollSpring()

  private val pictures = MessagePictures(context)
  private val avatars = MessageAvatars(density.toDouble())
  private val painter = RowPainter(density.toDouble(), avatars)

  /** Every row view there is, shown or waiting to be shown again as it is. */
  private val rowViews = WeakHashMap<MessageRowView, Unit>()

  private var style: RowStyle? = null
  private var theme: RowTheme? = null

  /** When each highlighted row's highlight began, by key. */
  private var highlights: Map<String, Long> = emptyMap()

  /** The rows whose images have been asked for, as they near the screen. */
  private var preparedRows = IntRange.EMPTY
  private var measurer: MessageRowMeasurer? = null

  /** Rows as they came, each one line of JSON. */
  private var lines: List<String> = emptyList()
  private var pendingLines: List<String>? = null

  /** Rows with several new ones among them, measured off the main thread first. */
  private var linesBeingMeasured: List<String>? = null
  private var isMeasuringAhead = false

  /** The rows now shown, by their JSON: an unchanged line is not measured again. */
  private var measured: Map<String, MessageRow> = emptyMap()
  private var rows: List<MessageRow> = emptyList()

  /** Each row's top in the content, then the content's height. */
  private var tops = intArrayOf(0)
  private var indexByKey: Map<String, Int> = emptyMap()

  private var hasPlaced = false
  private var placedAnchor: MessageListAnchor? = null

  /** The reader has not moved the list since it opened, so a resize opens it again. */
  private var isOpening = false
  private var safeAreaBottom = 0
  private var isUpdating = false
  private var startReachedRowCount = -1
  private var endReachedRowCount = -1
  private var lastVisible: Map<String, Any>? = null

  /**
   * The newest row when others landed below it while the reader was scrolling
   * at the end. They were left where they were; once they let go there, the
   * list goes on to the new end.
   */
  private var endHeldAt: String? = null

  /** How far the fling in progress has still to go. */
  private var flingEnd: Int? = null

  init {
    pictures.onChange = ::imageChanged
    recycler.layoutManager = layoutManager
    recycler.adapter = rowAdapter
    recycler.itemAnimator = null
    recycler.clipToPadding = false
    recycler.setHasFixedSize(true)
    // Hidden until it has been placed where it opens.
    recycler.alpha = 0f
    addView(recycler)
    recycler.addOnScrollListener(object : RecyclerView.OnScrollListener() {
      override fun onScrolled(recyclerView: RecyclerView, dx: Int, dy: Int) = scrollStateChanged()

      override fun onScrollStateChanged(recyclerView: RecyclerView, newState: Int) {
        when (newState) {
          RecyclerView.SCROLL_STATE_DRAGGING -> {
            isOpening = false
            flingEnd = null
            spring.stop()
          }
          RecyclerView.SCROLL_STATE_IDLE -> {
            flingEnd = null
            followHeldEnd()
          }
        }
        scrollStateChanged()
      }
    })
    ViewCompat.setOnApplyWindowInsetsListener(this) { _, insets ->
      updateSafeArea(insets)
      insets
    }
  }

  // Props

  fun setRowsJson(json: String) {
    pendingLines = if (json.isEmpty()) emptyList() else json.split('\n')
  }

  fun setStyleJson(json: String) {
    style = RowStyle(JSONObject(json))
    measurer = null
  }

  fun setTheme(colors: Map<String, String>) {
    val theme = RowTheme(
      colors.mapValues { (name, value) ->
        cssColor(value) ?: Color.TRANSPARENT.also { Log.e(LOG_TAG, "Unreadable colour for $name: $value") }
      }
    )
    this.theme = theme
    painter.placeholderColor = theme.secondaryBackground
    recycler.setBackgroundColor(theme.background)
    measurer = null
  }

  fun setAvatarsJson(json: String) {
    if (avatars.setJson(json)) for (view in rowViews.keys) view.avatarsChanged()
  }

  /** A row that becomes highlighted starts its highlight then, whether or not it is on screen. */
  fun setHighlightKeys(keys: List<String>) {
    val now = SystemClock.uptimeMillis()
    highlights = keys.associateWith { highlights[it] ?: now }
    for (view in rowViews.keys) view.highlight = view.row?.let { highlight(it) }
  }

  private fun highlight(row: MessageRow): RowHighlight? {
    val start = highlights[row.key] ?: return null
    val color = theme?.positiveBackground ?: return null
    return RowHighlight(start, color, ((style?.radius?.m ?: 0.0) * density).toFloat())
  }

  /**
   * An image has loaded or failed. Rows it changes the size of are measured
   * again, holding the reader's place; the rest only draw it.
   */
  private fun imageChanged(src: String) {
    val fresh = measured.filterValues { !it.isStale(pictures) }
    if (fresh.size < measured.size) {
      measured = fresh
      update("images") {}
    }
    for (view in rowViews.keys) view.imageChanged(src)
  }

  private var measurerWidth = -1
  private var measurerFontScale = -1f

  /** The measurer for the current width and style; null before they are known. */
  private fun currentMeasurer(): MessageRowMeasurer? {
    val style = style ?: return null
    val theme = theme ?: return null
    if (width == 0) return null
    measurer?.let { if (measurerWidth == width && measurerFontScale == fontScale) return it }
    measurerWidth = width
    measurerFontScale = fontScale
    measured = emptyMap()
    val metrics = resources.displayMetrics
    return MessageRowMeasurer(
      width,
      style,
      theme,
      pictures,
      density.toDouble(),
      metrics.widthPixels / density.toDouble(),
      metrics.heightPixels / density.toDouble(),
      fontScale.toDouble()
    ).also { measurer = it }
  }

  fun commitProps() {
    val next = pendingLines
    pendingLines = null
    if (next != null && measureAhead(next)) return
    val newLines = next ?: takeLinesBeingMeasured()
    update(if (newLines != null) "rows" else "props") {
      if (newLines != null) lines = newLines
      // Without an anchor any more (the reader asked for the newest messages),
      // the list opens again at its end.
      if (hasPlaced && initialAnchor != placedAnchor) resetPlacement()
    }
  }

  private fun takeLinesBeingMeasured() = linesBeingMeasured.also { linesBeingMeasured = null }

  /**
   * Measures a page of new rows on a background thread, then shows them, so a
   * page landing mid-scroll costs the main thread only the update. False when
   * they should be measured and shown now instead.
   */
  private fun measureAhead(newLines: List<String>): Boolean {
    if (isMeasuringAhead) {
      linesBeingMeasured = newLines
      return true
    }
    val current = measurer
    if (!hasPlaced || current == null || currentMeasurer() !== current || initialAnchor != placedAnchor) return false
    val unmeasured = newLines.filter { it !in measured }
    if (unmeasured.size < ROWS_TO_MEASURE_AHEAD) return false
    linesBeingMeasured = newLines
    isMeasuringAhead = true
    measureQueue.execute {
      val ahead = unmeasured.associateWith { current.measure(it) }
      post { finishMeasuringAhead(current, ahead) }
    }
    return true
  }

  private fun finishMeasuringAhead(from: MessageRowMeasurer, ahead: Map<String, MessageRow>) {
    isMeasuringAhead = false
    // An image may have arrived since its row was measured.
    if (from === measurer) measured = measured + ahead.filterValues { !it.isStale(pictures) }
    val newLines = takeLinesBeingMeasured() ?: return
    if (from === measurer && measureAhead(newLines)) return
    update("rows") { lines = newLines }
  }

  /** Shows rows still being measured, before a command that may be about them. */
  private fun showRowsBeingMeasured() {
    val newLines = takeLinesBeingMeasured() ?: return
    update("rows") { lines = newLines }
  }

  private fun resetPlacement() {
    spring.stop()
    recycler.stopScroll()
    hasPlaced = false
    isOpening = false
    endHeldAt = null
    recycler.alpha = 0f
    startReachedRowCount = -1
    endReachedRowCount = -1
    lastVisible = null
  }

  // Layout

  override fun onMeasure(widthMeasureSpec: Int, heightMeasureSpec: Int) {
    setMeasuredDimension(MeasureSpec.getSize(widthMeasureSpec), MeasureSpec.getSize(heightMeasureSpec))
  }

  override fun onLayout(changed: Boolean, l: Int, t: Int, r: Int, b: Int) {
    if (recycler.width != width || recycler.height != height) {
      ViewCompat.getRootWindowInsets(this)?.let { safeAreaBottom = safeAreaBottom(it) }
      update("resize") {}
    } else if (recycler.isLayoutRequested) {
      layOutRecycler()
    }
  }

  private fun updateSafeArea(insets: WindowInsetsCompat) {
    val bottom = safeAreaBottom(insets)
    if (bottom == safeAreaBottom) return
    safeAreaBottom = bottom
    if (height > 0) update("safeArea") {}
  }

  /** How far the system's bottom bar reaches over this view. */
  private fun safeAreaBottom(insets: WindowInsetsCompat): Int {
    val bar = insets.getInsets(WindowInsetsCompat.Type.systemBars()).bottom
    val position = IntArray(2)
    getLocationInWindow(position)
    return max(0, bar - (rootView.height - position[1] - height))
  }

  /** Lays the rows out now rather than on the next frame, which would show the old ones first. */
  private fun layOutRecycler() {
    recycler.measure(
      MeasureSpec.makeMeasureSpec(width, MeasureSpec.EXACTLY),
      MeasureSpec.makeMeasureSpec(height, MeasureSpec.EXACTLY)
    )
    recycler.layout(0, 0, width, height)
  }

  private val headerSpace get() = (topInset * density).roundToInt()
  private val composerSpace get() = (bottomInset * density).roundToInt() + safeAreaBottom

  /**
   * The space between the header and the composer as the rows were last laid
   * out. Insets and sizes change before `update` runs, and whether the reader
   * was at the end is a question about the space they were reading in.
   */
  private var visibleHeight = 0
  private val contentHeight get() = tops.last()

  // Offsets are into the content: 0 has the first row right under the header.
  private val maxOffset get() = max(0, contentHeight - visibleHeight)
  private val offset: Int
    get() {
      val child = layoutManager.getChildAt(0) ?: return 0
      val index = layoutManager.getPosition(child)
      return if (index < rows.size) tops[index] + recycler.paddingTop - child.top else 0
    }
  private val isAtEnd get() = offset >= maxOffset - END_SLOP
  private val isUserScrolling get() = recycler.scrollState != RecyclerView.SCROLL_STATE_IDLE

  /** The first row whose bottom is below `y` in the content. */
  private fun firstIndexBelow(y: Int): Int {
    val found = tops.binarySearch(y)
    val index = if (found >= 0) found else -found - 2
    return index.coerceIn(0, max(0, rows.size - 1))
  }

  private sealed interface Anchor {
    object End : Anchor

    /** Rows on screen and their tops; the first that survives a change is held in place. */
    class Rows(val candidates: List<Pair<String, Int>>) : Anchor
  }

  private fun captureAnchor(rowsChange: Boolean): Anchor {
    if (isAtEnd || spring.isFollowingEnd) {
      if (isUserScrolling) {
        // Never move what is under a finger or carried by momentum.
        if (shownFollowsEnd && endHeldAt == null) endHeldAt = rows.last().key
      } else if (!spring.isRunning && (shownFollowsEnd || !rowsChange)) {
        return Anchor.End
      }
    }
    val current = offset
    val first = firstIndexBelow(current)
    return Anchor.Rows(
      (first until min(rows.size, first + 12)).map { rows[it].key to recycler.paddingTop + tops[it] - current }
    )
  }

  /** Applies a change and puts back the reader's place in the same pass. */
  private fun update(reason: String, change: () -> Unit) {
    val started = System.nanoTime()
    val rowsChange = reason == "rows"
    val anchor = if (hasPlaced && rows.isNotEmpty()) captureAnchor(rowsChange) else null
    val newestBefore = rows.lastOrNull()?.key
    val offsetBefore = offset
    isUpdating = true
    change()
    val measurer = currentMeasurer()
    if (measurer == null) {
      isUpdating = false
      return
    }
    showRows(lines.map { measured[it] ?: measurer.measure(it) })
    visibleHeight = max(0, height - headerSpace - composerSpace)
    // A conversation shorter than the screen sits against the composer.
    recycler.setPadding(0, headerSpace + max(0, visibleHeight - contentHeight), 0, composerSpace)

    var shift: Int? = null
    var anchorKey: String? = null
    val placed = placedAnchor
    val opened = if (isOpening && !rowsChange) placed?.let { indexByKey[it.key] } else null
    when {
      rows.isEmpty() -> {}
      !hasPlaced -> placeInitially()
      opened != null && placed != null -> {
        moveTo(offsetToShow(opened, placed.centered))
        anchorKey = placed.key
        shift = 0
      }
      anchor is Anchor.Rows -> {
        val held = hold(anchor.candidates, offsetBefore)
        anchorKey = held?.first
        shift = held?.second
      }
      anchor is Anchor.End -> {
        val before = newestBefore?.let { indexByKey[it] }
        if (rowsChange && before != null && before < rows.size - 1 && ValueAnimator.areAnimatorsEnabled()) {
          // A row arrived at the end: hold the rows where they are and ease on
          // to the new end.
          moveTo((tops[before + 1] - visibleHeight).coerceIn(0, maxOffset))
          spring.followEnd()
          anchorKey = newestBefore
        } else {
          moveTo(maxOffset)
        }
        shift = 0
      }
    }
    layOutRecycler()
    flingEnd = flingEnd?.let { it + offset - offsetBefore }
    if (rowsChange) shownFollowsEnd = followsEnd
    isUpdating = false
    report(reason, anchorKey, shift, (System.nanoTime() - started) / 1e6)
    scrollStateChanged()
  }

  private fun showRows(next: List<MessageRow>) {
    measured = lines.zip(next).toMap()
    val previous = rows
    if (previous.size == next.size && previous.indices.all { previous[it] === next[it] }) return
    // Rows with nothing in common with the last are another conversation:
    // open it afresh rather than hold the old place.
    if (hasPlaced && previous.isNotEmpty() && next.isNotEmpty() && next.none { it.key in indexByKey }) {
      resetPlacement()
    }
    // Rows that stay keep their views and drawing.
    val difference = DiffUtil.calculateDiff(
      object : DiffUtil.Callback() {
        override fun getOldListSize() = previous.size
        override fun getNewListSize() = next.size
        override fun areItemsTheSame(old: Int, new: Int) = previous[old].key == next[new].key
        override fun areContentsTheSame(old: Int, new: Int) = previous[old] === next[new]
      },
      false
    )
    rows = next
    indexByKey = next.withIndex().associate { (index, row) -> row.key to index }
    tops = IntArray(next.size + 1).also { tops ->
      next.forEachIndexed { index, row -> tops[index + 1] = tops[index] + row.height }
    }
    difference.dispatchUpdatesTo(rowAdapter)
    preparedRows = IntRange.EMPTY
  }

  /** Scrolls on the next layout, leaving a fling in progress to carry on from there. */
  private fun moveTo(target: Int) {
    val index = firstIndexBelow(target)
    layoutManager.scrollToPositionWithOffset(index, tops[index] - target)
  }

  /** Holds the first of the rows still there; answers it and how far it had to move. */
  private fun hold(candidates: List<Pair<String, Int>>, offsetBefore: Int): Pair<String, Int>? {
    for ((key, top) in candidates) {
      val index = indexByKey[key] ?: continue
      val wanted = recycler.paddingTop + tops[index] - top
      val target = wanted.coerceIn(0, maxOffset)
      moveTo(target)
      return key to wanted - target
    }
    moveTo(offsetBefore.coerceIn(0, maxOffset))
    return null
  }

  private fun placeInitially() {
    val anchor = initialAnchor
    if (anchor == null) {
      moveTo(maxOffset)
    } else {
      // Wait for the rows that contain the post the chat opens on.
      moveTo(offsetToShow(indexByKey[anchor.key] ?: return, anchor.centered))
    }
    hasPlaced = true
    placedAnchor = anchor
    isOpening = true
    recycler.alpha = 1f
  }

  private fun offsetToShow(index: Int, centered: Boolean): Int {
    val target = if (centered) tops[index] - (visibleHeight - rows[index].height) / 2 else tops[index]
    return target.coerceIn(0, maxOffset)
  }

  private fun followHeldEnd() {
    val index = endHeldAt?.let { indexByKey[it] }
    endHeldAt = null
    if (index == null || isUpdating) return
    val heldEnd = max(0, tops[index + 1] - visibleHeight)
    if (abs(offset - heldEnd) <= END_SLOP && heldEnd < maxOffset) spring.followEnd()
  }

  // Commands

  fun scrollToEnd(animated: Boolean) {
    showRowsBeingMeasured()
    if (rows.isEmpty()) return
    isOpening = false
    recycler.stopScroll()
    if (animated && ValueAnimator.areAnimatorsEnabled()) {
      spring.followEnd()
    } else {
      spring.stop()
      recycler.scrollBy(0, maxOffset - offset)
    }
  }

  fun scrollToKey(key: String, centered: Boolean, animated: Boolean): Boolean {
    showRowsBeingMeasured()
    val index = indexByKey[key] ?: return false
    isOpening = false
    recycler.stopScroll()
    if (animated && ValueAnimator.areAnimatorsEnabled()) {
      spring.run(toEnd = false) { indexByKey[key]?.let { offsetToShow(it, centered) } }
    } else {
      spring.stop()
      recycler.scrollBy(0, offsetToShow(index, centered) - offset)
    }
    return true
  }

  // Events

  /** Asks for images up to a screen away, so they are there when their row is. */
  private fun prepareImages(offset: Int) {
    val near = firstIndexBelow(offset - height)..firstIndexBelow(offset + height * 2)
    if (near == preparedRows) return
    for (index in near) {
      if (index !in preparedRows) for (request in rows[index].images) pictures.picture(request)
    }
    preparedRows = near
  }

  private fun scrollStateChanged() {
    if (!hasPlaced || isUpdating || rows.isEmpty()) return
    val current = offset
    prepareImages(current)
    val threshold = height * 3 / 2
    val resting = flingEnd ?: current
    if (min(current, resting) < threshold && startReachedRowCount != rows.size) {
      startReachedRowCount = rows.size
      onStartReached(emptyMap())
    }
    if (maxOffset - max(current, resting) < threshold && endReachedRowCount != rows.size) {
      endReachedRowCount = rows.size
      onEndReached(emptyMap())
    }
    val visible = mapOf(
      "firstKey" to rows[firstIndexBelow(current)].key,
      "lastKey" to rows[firstIndexBelow(current + visibleHeight - 1)].key,
      "isAtEnd" to (isAtEnd || spring.isFollowingEnd),
      "isNearEnd" to (spring.isFollowingEnd || maxOffset - current <= visibleHeight)
    )
    if (visible != lastVisible) {
      lastVisible = visible
      onVisibleRowsChange(visible)
    }
  }

  private fun report(reason: String, anchorKey: String?, shift: Int?, milliseconds: Double) {
    val payload = mutableMapOf<String, Any>(
      "reason" to reason,
      "rows" to rows.size,
      "placed" to hasPlaced,
      "atEnd" to isAtEnd,
      "contentHeight" to contentHeight / density
    )
    anchorKey?.let { payload["anchorKey"] = it }
    shift?.let { payload["shift"] = it / density }
    if (Log.isLoggable(LOG_TAG, Log.DEBUG)) {
      Log.d(LOG_TAG, "$reason rows=${rows.size} shift=$shift ms=%.1f state=${recycler.scrollState}".format(milliseconds))
    }
    onLayoutReport(payload)
  }

  override fun onDetachedFromWindow() {
    super.onDetachedFromWindow()
    spring.stop()
  }

  private inner class RowAdapter : RecyclerView.Adapter<RowHolder>() {
    override fun getItemCount() = rows.size

    override fun onCreateViewHolder(parent: ViewGroup, viewType: Int): RowHolder {
      val view = MessageRowView(parent.context, painter, pictures)
      rowViews[view] = Unit
      view.layoutParams =
        RecyclerView.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT)
      return RowHolder(view)
    }

    override fun onBindViewHolder(holder: RowHolder, position: Int) {
      val row = rows[position]
      holder.view.row = row
      holder.view.highlight = highlight(row)
    }
  }

  private class RowHolder(val view: MessageRowView) : RecyclerView.ViewHolder(view)

  /** Knows where a fling will end, so pages load before it gets there. */
  private inner class MessageRecyclerView(context: Context) : RecyclerView(context) {
    private val projection = OverScroller(context)

    override fun fling(velocityX: Int, velocityY: Int): Boolean {
      val limited = velocityY.coerceIn(-maxFlingVelocity, maxFlingVelocity)
      projection.fling(0, 0, 0, limited, 0, 0, Int.MIN_VALUE, Int.MAX_VALUE)
      flingEnd = offset + projection.finalY
      return super.fling(velocityX, velocityY)
    }
  }

  /**
   * A critically damped spring toward a target read each frame, stepped by its
   * exact solution, as on iOS. Rows that land or resize on the way move the
   * target with them instead of stopping the scroll short.
   */
  private inner class ScrollSpring : Choreographer.FrameCallback {
    private var target: (() -> Int?)? = null
    private var velocity = 0.0
    private var lastFrame = 0L

    val isRunning get() = target != null
    var isFollowingEnd = false
      private set

    fun followEnd() {
      isOpening = false
      endHeldAt = null
      run(toEnd = true) { maxOffset }
    }

    fun run(toEnd: Boolean, target: () -> Int?) {
      val wasRunning = isRunning
      this.target = target
      isFollowingEnd = toEnd
      if (wasRunning) return
      velocity = 0.0
      lastFrame = 0
      Choreographer.getInstance().postFrameCallback(this)
    }

    fun stop() {
      if (!isRunning) return
      target = null
      isFollowingEnd = false
      Choreographer.getInstance().removeFrameCallback(this)
    }

    override fun doFrame(frameTimeNanos: Long) {
      val goal = target?.invoke()
      if (goal == null) {
        stop()
        return
      }
      val dt = if (lastFrame == 0L) 1.0 / 120 else min((frameTimeNanos - lastFrame) / 1e9, 1.0 / 30)
      lastFrame = frameTimeNanos
      val current = offset
      val distance = (current - goal).toDouble()
      val decay = exp(-OMEGA * dt)
      val remaining = (distance + (velocity + OMEGA * distance) * dt) * decay
      velocity = (velocity - OMEGA * (velocity + OMEGA * distance) * dt) * decay
      var next = (goal + remaining).roundToInt()
      // A step under a pixel would be rounded away and leave the list short of
      // its goal: the last stretch goes a pixel a frame.
      if (next == current && current != goal) next += if (goal > current) 1 else -1
      recycler.scrollBy(0, next - current)
      val stuck = offset == current && next != current
      if (stuck || (offset == goal && abs(velocity) < 10 * density)) {
        stop()
        scrollStateChanged()
      } else {
        Choreographer.getInstance().postFrameCallback(this)
      }
    }
  }

  private companion object {
    const val END_SLOP = 2
    const val OMEGA = 22.0

    /** Fewer new rows than this are measured in the update itself, so a message shows at once. */
    const val ROWS_TO_MEASURE_AHEAD = 4
    val measureQueue = Executors.newSingleThreadExecutor()
  }
}
