package io.tlon.messagelist

import android.animation.ValueAnimator
import android.content.Context
import android.graphics.Color
import android.os.SystemClock
import android.util.Log
import android.view.Choreographer
import android.view.MotionEvent
import android.view.SoundEffectConstants
import android.view.View
import android.view.ViewGroup
import android.view.ViewTreeObserver
import android.view.animation.AccelerateInterpolator
import android.view.inputmethod.InputMethodManager
import android.widget.EditText
import android.widget.OverScroller
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsAnimationCompat
import androidx.core.view.WindowInsetsCompat
import androidx.recyclerview.widget.DiffUtil
import androidx.recyclerview.widget.LinearLayoutManager
import androidx.recyclerview.widget.RecyclerView
import com.facebook.react.uimanager.events.NativeGestureUtil
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.viewevent.EventDispatcher
import expo.modules.kotlin.views.ExpoView
import org.json.JSONObject
import java.util.WeakHashMap
import java.util.concurrent.Executors
import kotlin.math.abs
import kotlin.math.exp
import kotlin.math.floor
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
  private val onPressRow by EventDispatcher()
  private val onPressCard by EventDispatcher()
  private val onPressControl by EventDispatcher()
  private val onLongPressRow by EventDispatcher()
  private val onScrubVoiceMemo by EventDispatcher()

  var topInset = 0f
  var bottomInset = 0f
  var scrollEnabled = true
  var fontScale = 1f
  var initialAnchor: MessageListAnchor? = null

  /** A tap on a message does something, so it does not also put the keyboard away. */
  var rowTapsHandled = false

  /** Rows to fade in when they first appear, by key: their delay and duration. */
  var arrivals: Map<String, Pair<Long, Long>> = emptyMap()
    set(value) {
      field = value
      waitingArrivals = value.toMutableMap()
    }
  private var waitingArrivals = mutableMapOf<String, Pair<Long, Long>>()

  /**
   * What the composer keeps below itself with the keyboard up, in dp, so the
   * list rises as far as the composer does; the system bar's height without it.
   */
  var keyboardOpenedOffset: Float? = null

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
  private val facts = ListFacts(pictures)

  /** What React draws in the list, in its order, and where each sits. */
  private val reactChildren = mutableListOf<Pair<View, HostedSlot>>()

  /** The hosted rows and blocks among them, by testID. */
  private val hosted = mutableMapOf<String, HostedSlot>()

  /** The footer's place, drawn after the last row. */
  private val footer = HostedSlot(context) { slotsChanged = true }
  private var footerHeight = 0

  /** A React view has come, gone or resized since the rows were last laid out. */
  private var slotsChanged = false

  /**
   * The screen is on its way out. React takes its views away at once, while
   * the screen still shows, so the rows they were in have to stay as they are.
   */
  private var isScreenClosing = false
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

  /** Space above the rows, below the header: a conversation shorter than the screen sits against the composer. */
  private var topPad = 0

  /** Room to scroll past the end, so rows can stay where they are while it moves up. */
  private var endPad = 0

  /** How far the keyboard lifts the end, and its full height while it moves. */
  private var keyboardLift = 0
  private var keyboardHeight = 0
  private var isKeyboardMoving = false

  /** From a send until its message lands, the composer shrinking moves nothing. */
  private var sendHold = false
  private var sendStartKey: String? = null
  private var releaseOnArrival = false

  /** A jump to the newest messages, which are still to load. */
  private var jump: Jump? = null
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
            gestures.cancel()
            // keyboardDismissMode "on-drag".
            dismissKeyboard()
          }
          RecyclerView.SCROLL_STATE_IDLE -> {
            flingEnd = null
            followHeldEnd()
            settle()
          }
        }
        scrollStateChanged()
      }
    })
    ViewCompat.setOnApplyWindowInsetsListener(this) { _, insets ->
      updateSafeArea(insets)
      insets
    }
    ViewCompat.setWindowInsetsAnimationCallback(this, KeyboardMotion())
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
    if (measured.any { it.value.isStale(facts) }) update("images") {}
    for (view in rowViews.keys) view.imageChanged(src)
  }

  internal fun setVoiceMemo(playback: VoiceMemoPlayback?) {
    facts.playback = playback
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
      facts,
      density.toDouble(),
      metrics.widthPixels / density.toDouble(),
      metrics.heightPixels / density.toDouble(),
      fontScale.toDouble()
    ).also { measurer = it }
  }

  fun commitProps() {
    // The rows on screen are on their way out: show the next ones after.
    if (jump?.isLeaving == true) return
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
    if (from === measurer) measured = measured + ahead.filterValues { !it.isStale(facts) }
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
    gestures.cancel()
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
    if (!isKeyboardMoving) moveKeyboard(insets)
    if (bottom == safeAreaBottom) return
    safeAreaBottom = bottom
    if (height > 0) update("safeArea") {}
  }

  /** Lifts the end as far as a keyboard this high lifts the composer. */
  private fun moveKeyboard(insets: WindowInsetsCompat) {
    val keyboard = insets.getInsets(WindowInsetsCompat.Type.ime()).bottom
    val full = max(keyboard, keyboardHeight)
    val opened = keyboardOpenedOffset?.let { (it * density).roundToInt() }
      ?: insets.getInsets(WindowInsetsCompat.Type.systemBars()).bottom
    val lift = if (full == 0) 0 else (keyboard.toDouble() * max(0, full - opened) / full).roundToInt()
    if (lift == keyboardLift) return
    if (height > 0) update("keyboard") { keyboardLift = lift } else keyboardLift = lift
  }

  /** Follows the keyboard frame by frame as it opens and closes. */
  private inner class KeyboardMotion : WindowInsetsAnimationCompat.Callback(DISPATCH_MODE_CONTINUE_ON_SUBTREE) {
    private fun isKeyboard(animation: WindowInsetsAnimationCompat) =
      animation.typeMask and WindowInsetsCompat.Type.ime() != 0

    // The insets it will end with arrive between this and the first frame.
    override fun onPrepare(animation: WindowInsetsAnimationCompat) {
      if (isKeyboard(animation)) isKeyboardMoving = true
    }

    override fun onStart(
      animation: WindowInsetsAnimationCompat,
      bounds: WindowInsetsAnimationCompat.BoundsCompat
    ): WindowInsetsAnimationCompat.BoundsCompat {
      if (isKeyboard(animation)) keyboardHeight = bounds.upperBound.bottom
      return bounds
    }

    override fun onProgress(
      insets: WindowInsetsCompat,
      runningAnimations: List<WindowInsetsAnimationCompat>
    ): WindowInsetsCompat {
      if (runningAnimations.any(::isKeyboard)) moveKeyboard(insets)
      return insets
    }

    override fun onEnd(animation: WindowInsetsAnimationCompat) {
      if (!isKeyboard(animation)) return
      isKeyboardMoving = false
      keyboardHeight = 0
      ViewCompat.getRootWindowInsets(this@TlonMessageListView)?.let(::moveKeyboard)
    }
  }

  /** As React Native's own blur: the input gives up focus and the keyboard closes. */
  private fun dismissKeyboard() {
    val focused = rootView.findFocus() as? EditText ?: return
    focused.clearFocus()
    context.getSystemService(InputMethodManager::class.java).hideSoftInputFromWindow(focused.windowToken, 0)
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
  private val composerSpace get() = (bottomInset * density).roundToInt() + safeAreaBottom + keyboardLift

  /**
   * The space between the header and the composer as the rows were last laid
   * out. Insets and sizes change before `update` runs, and whether the reader
   * was at the end is a question about the space they were reading in.
   */
  private var visibleHeight = 0
  private val contentHeight get() = tops.last() + footerHeight

  // Offsets are into the content: 0 has the space above it right under the header.
  private val maxOffset get() = max(0, topPad + contentHeight + endPad - visibleHeight)

  /** Where the list rests at its end. */
  private val endOffset get() = max(0, topPad + contentHeight - visibleHeight)

  /** `topPad` at rest. */
  private val restingTopPad get() = max(0, visibleHeight - contentHeight)
  private val offset: Int
    get() {
      val child = layoutManager.getChildAt(0) ?: return 0
      val index = layoutManager.getPosition(child)
      return if (index < tops.size) tops[index] + recycler.paddingTop - child.top else 0
    }
  private val isAtEnd get() = offset >= maxOffset - END_SLOP
  private val isUserScrolling get() = recycler.scrollState != RecyclerView.SCROLL_STATE_IDLE

  /** The first row whose bottom is below `y` in the content. */
  private fun firstIndexBelow(y: Int): Int {
    val found = tops.binarySearch(y)
    val index = if (found >= 0) found else -found - 2
    return index.coerceIn(0, max(0, rows.size - 1))
  }

  private class Anchor(
    val isEnd: Boolean,
    /** Rows on screen and their tops; the first that survives a change is held in place. */
    val rows: List<Pair<String, Int>>
  )

  private fun captureAnchor(rowsChange: Boolean): Anchor {
    val current = offset
    val first = firstIndexBelow(current - topPad)
    val shown = (first until min(rows.size, first + 12)).map { rows[it].key to recycler.paddingTop + tops[it] - current }
    // The list growing as the composer shrinks moves nothing on screen.
    if (sendHold && !rowsChange) return Anchor(false, shown)
    if (isAtEnd || spring.isFollowingEnd) {
      if (isUserScrolling) {
        // Never move what is under a finger or carried by momentum.
        if (shownFollowsEnd && endHeldAt == null) endHeldAt = rows.last().key
      } else if (!spring.isRunning && (shownFollowsEnd || !rowsChange)) {
        return Anchor(true, shown)
      }
    }
    return Anchor(false, shown)
  }

  /** Applies a change and puts back the reader's place in the same pass. */
  private fun update(reason: String, change: () -> Unit) {
    val started = System.nanoTime()
    val rowsChange = reason == "rows"
    val anchor = if (hasPlaced && rows.isNotEmpty()) captureAnchor(rowsChange) else null
    val newestBefore = rows.lastOrNull()?.key
    val keysBefore = indexByKey
    val offsetBefore = offset
    isUpdating = true
    change()
    slotsChanged = false
    footerHeight = footer.contentHeight
    for ((id, slot) in hosted) facts.setHostedHeight(id, slot.contentHeight)
    val measurer = currentMeasurer()
    if (measurer == null) {
      isUpdating = false
      return
    }
    showRows(lines.map { line -> measured[line]?.takeIf { !it.isStale(facts) } ?: measurer.measure(line) })
    visibleHeight = max(0, height - headerSpace - composerSpace)

    var shift: Int? = null
    var anchorKey: String? = null
    var follows = false
    val placed = placedAnchor
    val opened = if (isOpening && !rowsChange) placed?.let { indexByKey[it.key] } else null
    val held = anchor?.rows?.firstOrNull { it.first in indexByKey }
    // How far below the header the content would start with the held row where it was.
    val heldTop = held?.let { (key, top) -> top - headerSpace - tops[indexByKey.getValue(key)] }
    topPad = restingTopPad
    endPad = 0
    val wasAtEnd = anchor?.isEnd == true || spring.isFollowingEnd
    when {
      rows.isEmpty() -> applyPadding()
      !hasPlaced -> {
        applyPadding()
        placeInitially()
      }
      opened != null && placed != null -> {
        applyPadding()
        moveTo(offsetToShow(opened, placed.centered))
        anchorKey = placed.key
        shift = 0
      }
      held != null && rowsChange && wasAtEnd && !sendHold && fillsScreen(keysBefore, indexByKey.getValue(held.first)) -> {
        // Easing past them would show nothing but rows still fading in.
        spring.stop()
        waitingArrivals.clear()
        applyPadding()
        moveTo(maxOffset)
        shift = 0
      }
      anchor != null && anchor.isEnd -> {
        val before = newestBefore?.let { indexByKey[it] }
        shift = 0
        if (heldTop != null && rowsChange && before != null && before < rows.size - 1 && ValueAnimator.areAnimatorsEnabled()) {
          // A row arrived at the end: hold the rows where they are and ease on
          // to the new end.
          stay(heldTop)
          follows = true
          anchorKey = newestBefore
        } else {
          applyPadding()
          moveTo(maxOffset)
        }
      }
      heldTop != null && (sendHold || spring.isFollowingEnd) -> {
        stay(heldTop)
        anchorKey = held.first
        shift = 0
      }
      heldTop != null -> {
        applyPadding()
        val wanted = topPad - heldTop
        val target = wanted.coerceIn(0, maxOffset)
        moveTo(target)
        anchorKey = held.first
        shift = wanted - target
      }
      else -> {
        applyPadding()
        moveTo(offsetBefore.coerceIn(0, maxOffset))
      }
    }
    layOutRecycler()
    flingEnd = flingEnd?.let { it + offset - offsetBefore }
    if (rowsChange) shownFollowsEnd = followsEnd
    isUpdating = false
    if (follows) spring.followEnd()
    if (releaseOnArrival && rows.lastOrNull()?.key != sendStartKey) releaseSendHold()
    report(reason, anchorKey, shift, (System.nanoTime() - started) / 1e6)
    showJumpArrival()
    scrollStateChanged()
  }

  /** Whether the rows that arrived from `start` on, but for the last, are more than a screen: messages missed while away. */
  private fun fillsScreen(before: Map<String, Int>, start: Int): Boolean {
    val arrived = (start until rows.size).filter { rows[it].key !in before }
    return arrived.isNotEmpty() && tops[arrived.last()] - tops[arrived.first()] > visibleHeight
  }

  private fun applyPadding() = recycler.setPadding(0, headerSpace + topPad, 0, composerSpace + endPad)

  /**
   * Keeps the content starting `top` below the header, even where the list
   * could not rest: past its end, or with a short conversation above the
   * composer. The space kept above and below leaves room to ease from there to
   * the end.
   */
  private fun stay(top: Int) {
    topPad = max(topPad, top)
    val target = topPad - top
    endPad = max(0, visibleHeight + target - topPad - contentHeight)
    applyPadding()
    moveTo(target)
  }

  /** Gives up the space `stay` kept once the list no longer needs it, or eases to where it won't. */
  private fun settle() {
    if (sendHold || spring.isRunning || isUpdating || isUserScrolling || !hasPlaced) return
    if (topPad == restingTopPad && endPad == 0) return
    val rested = offset - topPad + restingTopPad
    if (rested in 0..max(0, contentHeight - visibleHeight)) update("settle") {} else spring.followEnd()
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
    val index = firstIndexBelow(target - topPad)
    layoutManager.scrollToPositionWithOffset(index, tops[index] - target)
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
    recycler.alpha = if (jump == null) 1f else 0f
  }

  private fun offsetToShow(index: Int, centered: Boolean): Int {
    val top = topPad + tops[index]
    val target = if (centered) top - (visibleHeight - rows[index].height) / 2 else top
    return target.coerceIn(0, maxOffset)
  }

  private fun followHeldEnd() {
    val index = endHeldAt?.let { indexByKey[it] }
    endHeldAt = null
    if (index == null || isUpdating) return
    val heldEnd = max(0, topPad + tops[index + 1] + footerHeight - visibleHeight)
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
      recycler.scrollBy(0, endOffset - offset)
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

  /**
   * Begins or ends a send's hold. Ending it eases to the end, once the sent
   * message is there.
   */
  fun holdForSend(hold: Boolean) {
    if (hold == sendHold) return
    if (hold) {
      sendHold = true
      sendStartKey = rows.lastOrNull()?.key
      releaseOnArrival = false
      return
    }
    if (rows.lastOrNull()?.key != sendStartKey) return releaseSendHold()
    releaseOnArrival = true
    postDelayed({ if (releaseOnArrival) releaseSendHold() }, 1000)
  }

  private fun releaseSendHold() {
    releaseOnArrival = false
    sendHold = false
    if (!hasPlaced || isUserScrolling) return
    if (ValueAnimator.areAnimatorsEnabled()) {
      spring.followEnd()
    } else {
      recycler.scrollBy(0, endOffset - offset)
      settle()
    }
  }

  private class Jump(val newestKey: String?, val distance: Float) {
    var isLeaving = true
  }

  /**
   * The newest messages, not loaded yet, are about to replace these: the rows
   * leave upwards, and the newest rise in once they land. Without any within a
   * few seconds the rows come back where they were.
   */
  fun jumpToNewest() {
    if (jump != null || !hasPlaced) return scrollToEnd(true)
    spring.stop()
    recycler.stopScroll()
    val animates = ValueAnimator.areAnimatorsEnabled()
    val started = Jump(rows.lastOrNull()?.key, if (animates) min(height * 0.3f, 240 * density) else 0f)
    jump = started
    recycler.animate().translationY(-started.distance).alpha(0f).setStartDelay(0).setDuration(LEAVE_MS)
      .setInterpolator(AccelerateInterpolator()).withLayer()
    postDelayed({
      if (jump === started) {
        started.isLeaving = false
        commitProps()
      }
    }, LEAVE_MS)
    postDelayed({
      if (jump === started) {
        jump = null
        recycler.animate().translationY(0f).alpha(if (hasPlaced) 1f else 0f).setDuration(RISE_MS)
      }
    }, 4000)
  }

  /** Newer rows have landed and been placed: show the end, rising into place. */
  private fun showJumpArrival() {
    val pending = jump ?: return
    if (pending.isLeaving || !hasPlaced || rows.lastOrNull()?.key == pending.newestKey) return
    jump = null
    isOpening = false
    recycler.scrollBy(0, endOffset - offset)
    recycler.translationY = pending.distance
    recycler.alpha = 0f
    recycler.animate().translationY(0f).alpha(1f).setStartDelay(0).setDuration(RISE_MS)
      .setInterpolator { 1 - (1 + 8 * it) * exp(-8 * it) }.withLayer()
  }

  // React content: the footer, whole rows (activity), and blocks inside a
  // message, told apart by testID. Each sits in its row and scrolls with it.

  val reactChildCount get() = reactChildren.size

  fun reactChildAt(index: Int): View? = reactChildren.getOrNull(index)?.first

  fun addReactChild(child: View, index: Int) {
    val id = child.tag as? String ?: ""
    val isRowContent = id.startsWith(RowLayout.ROW_PREFIX) || id.startsWith(RowLayout.BLOCK_PREFIX)
    val slot = if (isRowContent) HostedSlot(context) { slotsChanged = true } else footer
    slot.host(child)
    reactChildren.add(index, child to slot)
    if (isRowContent) {
      hosted[id] = slot
      for (view in rowViews.keys) view.hostedChanged()
    }
    slotsChanged = true
    invalidate()
  }

  fun removeReactChild(child: View) {
    val index = reactChildren.indexOfFirst { it.first === child }
    if (index >= 0) removeReactChildAt(index)
  }

  fun removeReactChildAt(index: Int) {
    val (_, slot) = reactChildren.removeAt(index)
    slot.release()
    if (isScreenClosing) return
    if (slot !== footer) {
      val id = hosted.entries.find { it.value === slot }?.key
      if (id != null) {
        hosted.remove(id)
        facts.forgetHosted(id)
      }
      for (view in rowViews.keys) view.hostedChanged()
    }
    slotsChanged = true
    invalidate()
  }

  /**
   * React sizes its views one at a time; the rows are laid out for all of them
   * together, before the frame that shows them.
   */
  private val slotPlacer = ViewTreeObserver.OnPreDrawListener {
    if (slotsChanged) {
      slotsChanged = false
      val changed = footer.contentHeight != footerHeight ||
        hosted.any { (id, slot) -> facts.hostedHeight(id) != slot.contentHeight }
      if (changed) update("slots") {}
    }
    true
  }

  // Touches

  private val gestureTarget =
    object : RowGestures.Target {
      override val handlesRowTaps get() = rowTapsHandled

      override fun rowAt(x: Float, y: Float) = recycler.findChildViewUnder(x, y) as? MessageRowView

      override fun postDelayed(action: Runnable, delay: Long) = this@TlonMessageListView.postDelayed(action, delay)

      override fun removeCallbacks(action: Runnable) = this@TlonMessageListView.removeCallbacks(action)

      override fun onTap(row: MessageRowView?, target: String?, x: Float, y: Float) = tapped(row, target, x)

      override fun onHold(row: MessageRowView, target: String?): Boolean {
        val held = row.row?.takeIf { !it.noMenu } ?: return false
        val kind = if (target?.startsWith("row:reaction:") == true) "reactions" else "menu"
        onLongPressRow(mapOf("key" to held.key, "kind" to kind))
        return true
      }

      override fun onScrub(row: MessageRowView, phase: String, target: DrawItem, x: Float) {
        if (phase == "begin") parent?.requestDisallowInterceptTouchEvent(true)
        onScrubVoiceMemo(
          mapOf(
            "key" to (row.row?.key ?: return),
            "phase" to phase,
            "fraction" to waveformFraction(x, target.frame.width()),
            "id" to (target.content as Content.Tap).id.removePrefix(RowGestures.SEEK)
          )
        )
      }
    }

  private val gestures = RowGestures(context, gestureTarget)

  private fun tapped(view: MessageRowView?, target: String?, x: Float) {
    val row = view?.row
    if (row != null && target != null && press(view, row, target, x)) {
      playSoundEffect(SoundEffectConstants.CLICK)
      return
    }
    if (row == null || !rowTapsHandled) {
      dismissKeyboard()
      if (row == null) return
    } else {
      playSoundEffect(SoundEffectConstants.CLICK)
    }
    onPressRow(mapOf("key" to row.key))
  }

  /**
   * Runs a control. `target` is "<card>:<control>:<id>", as the row's layout
   * names its targets, or "row:<control>:<id>" for the message's own.
   */
  private fun press(view: MessageRowView, row: MessageRow, target: String, x: Float): Boolean {
    val (place, control, id) = target.split(":", limit = 3).takeIf { it.size == 3 } ?: return false
    if (place != "row") {
      val card = place.toIntOrNull() ?: return false
      onPressCard(mapOf("key" to row.key, "card" to card, "control" to control, "id" to id))
      return true
    }
    if (control == "more") {
      // "See more" is the row's own state, as VoiceMemoTranscription's is.
      facts.expandTranscription(id)
      update("images") {}
      return true
    }
    val tap = row.items.find { (it.content as? Content.Tap)?.id == target }
    val payload = mutableMapOf<String, Any>("key" to row.key, "control" to control, "id" to id)
    if (control == "seek" && tap != null) {
      payload["id"] = "${waveformFraction(x - view.left - tap.frame.left, tap.frame.width())}\u001f$id"
    }
    // Where the image or video is, in the list's coordinates: the media viewer
    // grows from there.
    if (control == "open" && tap != null) {
      payload["frame"] = mapOf(
        "x" to (view.left + tap.frame.left) / density,
        "y" to (view.top + tap.frame.top) / density,
        "width" to tap.frame.width() / density,
        "height" to tap.frame.height() / density
      )
    }
    onPressControl(payload)
    return true
  }

  /**
   * Where along a waveform `x` falls, from 0 to 1. Only whole candles are
   * drawn, and the last ends one gap short: as VoiceMemoBlock maps a touch.
   */
  private fun waveformFraction(x: Float, width: Float): Float {
    val step = 4 * density
    val extent = floor(width / step) * step - density
    return if (extent > 0) (x / extent).coerceIn(0f, 1f) else 0f
  }

  // Events

  /** Asks for images up to a screen away, so they are there when their row is. */
  private fun prepareImages(offset: Int) {
    val near = firstIndexBelow(offset - topPad - height)..firstIndexBelow(offset - topPad + height * 2)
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
      "firstKey" to rows[firstIndexBelow(current - topPad)].key,
      "lastKey" to rows[firstIndexBelow(current - topPad + visibleHeight - 1)].key,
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

  // react-native-screens calls these on every view of a closing screen, before
  // React removes any, so that they go on being drawn until it has left.

  override fun startViewTransition(view: View) {
    super.startViewTransition(view)
    isScreenClosing = true
  }

  override fun endViewTransition(view: View) {
    super.endViewTransition(view)
    isScreenClosing = false
  }

  override fun onAttachedToWindow() {
    super.onAttachedToWindow()
    viewTreeObserver.addOnPreDrawListener(slotPlacer)
    // A list made while the keyboard is up starts above it.
    ViewCompat.getRootWindowInsets(this)?.let(::moveKeyboard)
  }

  override fun onDetachedFromWindow() {
    super.onDetachedFromWindow()
    viewTreeObserver.removeOnPreDrawListener(slotPlacer)
    spring.stop()
    gestures.cancel()
  }

  /** The rows, then the footer. */
  private inner class RowAdapter : RecyclerView.Adapter<RecyclerView.ViewHolder>() {
    override fun getItemCount() = rows.size + 1

    override fun getItemViewType(position: Int) = if (position < rows.size) ROW else FOOTER

    override fun onCreateViewHolder(parent: ViewGroup, viewType: Int): RecyclerView.ViewHolder {
      if (viewType == FOOTER) return FooterHolder(FooterFrame())
      val view = MessageRowView(parent.context, painter, pictures, hosted, gestureTarget)
      rowViews[view] = Unit
      view.layoutParams =
        RecyclerView.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT)
      return RowHolder(view)
    }

    override fun onBindViewHolder(holder: RecyclerView.ViewHolder, position: Int) {
      if (holder !is RowHolder) return (holder.itemView as FooterFrame).claim()
      val row = rows[position]
      val view = holder.view
      if (view.row?.key != row.key) view.endFade()
      view.row = row
      view.reclaimHosted()
      view.highlight = highlight(row)
      waitingArrivals.remove(row.key)?.let { (delay, duration) -> view.fadeIn(delay, duration) }
    }
  }

  /** The footer's item, as high as what React draws in it. */
  private inner class FooterFrame : ViewGroup(context) {
    init {
      layoutParams = RecyclerView.LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.WRAP_CONTENT)
    }

    fun claim() {
      if (footer.parent === this) return
      footer.leave()
      addView(footer)
    }

    override fun onMeasure(widthMeasureSpec: Int, heightMeasureSpec: Int) =
      setMeasuredDimension(MeasureSpec.getSize(widthMeasureSpec), footerHeight)

    override fun onLayout(changed: Boolean, l: Int, t: Int, r: Int, b: Int) {
      footer.measure(
        MeasureSpec.makeMeasureSpec(r - l, MeasureSpec.EXACTLY),
        MeasureSpec.makeMeasureSpec(b - t, MeasureSpec.EXACTLY)
      )
      footer.layout(0, 0, r - l, b - t)
    }
  }

  private class FooterHolder(view: View) : RecyclerView.ViewHolder(view)

  private class RowHolder(val view: MessageRowView) : RecyclerView.ViewHolder(view)

  /** Knows where a fling will end, so pages load before it gets there. */
  private inner class MessageRecyclerView(context: Context) : RecyclerView(context) {
    private val projection = OverScroller(context)

    private var hasTold = false
    private var hasTakenTouch = false

    override fun dispatchTouchEvent(event: MotionEvent): Boolean {
      val isNew = event.actionMasked == MotionEvent.ACTION_DOWN
      if (isNew) {
        hasTold = false
        hasTakenTouch = false
      }
      if (hasTakenTouch) {
        gestures.onTouch(event, false)
        return true
      }
      if (gestures.onTouch(event, isUserScrolling)) {
        // A hold or a scrub has it from here; to the list, it ends.
        hasTakenTouch = true
        val end = MotionEvent.obtain(event).apply { action = MotionEvent.ACTION_CANCEL }
        super.dispatchTouchEvent(end)
        end.recycle()
        tellReact(event)
        return true
      }
      val handled = super.dispatchTouchEvent(event)
      if (scrollState == SCROLL_STATE_DRAGGING) tellReact(event)
      val isOver = event.actionMasked == MotionEvent.ACTION_UP || event.actionMasked == MotionEvent.ACTION_CANCEL
      if (isOver && hasTold) NativeGestureUtil.notifyNativeGestureEnded(this, event)
      return handled
    }

    /** Ends a press on React content that has turned into something else, as ScrollView does. */
    private fun tellReact(event: MotionEvent) {
      if (hasTold) return
      hasTold = true
      NativeGestureUtil.notifyNativeGestureStarted(this, event)
    }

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
      run(toEnd = true) { endOffset }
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
        settle()
        scrollStateChanged()
      } else {
        Choreographer.getInstance().postFrameCallback(this)
      }
    }
  }

  private companion object {
    const val END_SLOP = 2
    const val OMEGA = 22.0
    const val ROW = 0
    const val FOOTER = 1
    const val LEAVE_MS = 160L
    const val RISE_MS = 450L

    /** Fewer new rows than this are measured in the update itself, so a message shows at once. */
    const val ROWS_TO_MEASURE_AHEAD = 4
    val measureQueue = Executors.newSingleThreadExecutor()
  }
}
