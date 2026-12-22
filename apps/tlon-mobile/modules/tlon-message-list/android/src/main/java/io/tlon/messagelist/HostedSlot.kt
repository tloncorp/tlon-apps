package io.tlon.messagelist

import android.content.Context
import android.view.View
import android.view.ViewGroup

/**
 * Where a React view sits inside a row. React sizes the view and lays it out
 * at this one's origin; the row places this one.
 */
internal class HostedSlot(context: Context, private val onResize: () -> Unit) : ViewGroup(context) {
  private var hosted: View? = null
  private val watcher = OnLayoutChangeListener { _, _, top, _, bottom, _, oldTop, _, oldBottom ->
    if (bottom - top != oldBottom - oldTop) onResize()
  }

  val contentHeight get() = hosted?.height ?: 0

  fun host(view: View) {
    hosted = view
    view.addOnLayoutChangeListener(watcher)
    addView(view)
  }

  /** Lets go of the React view, keeping its place. */
  fun release() {
    hosted?.removeOnLayoutChangeListener(watcher)
    hosted = null
    removeAllViews()
  }

  /** Out of whichever row it was in. */
  fun leave() {
    (parent as? ViewGroup)?.removeView(this)
  }

  override fun onMeasure(widthMeasureSpec: Int, heightMeasureSpec: Int) =
    setMeasuredDimension(MeasureSpec.getSize(widthMeasureSpec), MeasureSpec.getSize(heightMeasureSpec))

  override fun onLayout(changed: Boolean, l: Int, t: Int, r: Int, b: Int) = Unit
}
