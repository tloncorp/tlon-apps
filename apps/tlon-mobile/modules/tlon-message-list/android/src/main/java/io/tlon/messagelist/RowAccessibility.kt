package io.tlon.messagelist

import android.graphics.Rect
import android.graphics.RectF
import android.os.Bundle
import android.view.MotionEvent
import android.view.View
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityManager
import android.view.accessibility.AccessibilityNodeInfo
import android.view.accessibility.AccessibilityNodeInfo.AccessibilityAction
import android.view.accessibility.AccessibilityNodeProvider
import androidx.core.view.accessibility.AccessibilityNodeInfoCompat

/**
 * What a view draws, for TalkBack and UI tests: its texts, the links in them
 * and its controls, which are only pixels otherwise, with the test ids the
 * React row gives them. ExploreByTouchHelper does this for views without
 * children, which a row can have.
 */
internal class RowAccessibility(
  private val host: View,
  private val density: Double,
  private val hasFailed: (String) -> Boolean,
  private val actions: Actions,
  /** The view that stands for an item, for one that is not drawn. */
  private val viewOf: (DrawItem) -> View? = { null }
) : AccessibilityNodeProvider() {
  interface Actions {
    /** Runs a control, as a tap on it does. */
    fun press(target: String): Boolean

    /** What holding a control does; null when it does nothing. */
    fun holdLabel(target: String): String?

    fun hold(target: String): Boolean
  }

  private class Node(
    val bounds: Rect,
    val parent: Int,
    val testId: String? = null,
    val text: String? = null,
    val label: String? = null,
    /** The tap target, for a control or a link. */
    val target: String? = null,
    val isLink: Boolean = false,
    /** Set where a view goes instead, to keep what is in a row in reading order. */
    val item: DrawItem? = null
  ) {
    val children = mutableListOf<Int>()
  }

  private val manager = host.context.getSystemService(AccessibilityManager::class.java)

  /** What is drawn. A node's id is its place in the list made from it. */
  var items = emptyList<DrawItem>()
    set(value) {
      field = value
      changed()
    }

  private var made: List<Node>? = null
  private val nodes get() = made ?: build().also { made = it }
  private var focused = NONE
  private var hovered = NONE

  /** The drawing has changed, though not what it is drawn from. */
  fun changed() {
    made = null
    focused = NONE
    hovered = NONE
    if (manager.isEnabled) {
      host.parent?.notifySubtreeAccessibilityStateChanged(
        host,
        host,
        AccessibilityEvent.CONTENT_CHANGE_TYPE_SUBTREE
      )
    }
  }

  private fun build(): List<Node> {
    val nodes = mutableListOf<Node>()
    fun add(node: Node): Int {
      nodes += node
      val id = nodes.lastIndex
      if (node.parent != View.NO_ID) nodes[node.parent].children += id
      return id
    }
    val controls = mutableMapOf<TapGroup, Int>()
    for (item in items) {
      if (item.unlessLoaded != null && !hasFailed(item.unlessLoaded)) continue
      val shown = RectF(item.frame)
      if (item.clip != null && !shown.intersect(item.clip.rect)) continue
      val bounds = Rect().also(shown::roundOut)
      when (val content = item.content) {
        // A waveform is scrubbed by touch; its memo's play button stands for it.
        is Content.Tap -> if (item.group != null && !content.id.startsWith(RowGestures.SEEK)) {
          controls[item.group] = add(
            Node(bounds, View.NO_ID, testId(content.id), label = label(content.id), target = content.id)
          )
        }
        is Content.Text -> {
          val control = item.group?.let(controls::get)
          val text = content.text
          val id = add(Node(bounds, control ?: View.NO_ID, text = text.layout.text.toString()))
          if (control == null) {
            val inset = (content.inset * density).toFloat()
            for (link in text.links()) {
              link.bounds.offset(item.frame.left + inset, item.frame.top + inset)
              if (!link.bounds.intersect(shown)) continue
              val area = Rect().also(link.bounds::roundOut)
              add(Node(area, id, text = link.text, target = "row:open:${link.press}", isLink = true))
            }
          }
        }
        is Content.Marker -> add(Node(bounds, View.NO_ID, content.id))
        is Content.Scroller, Content.Spinner, is Content.Hosted -> add(Node(bounds, View.NO_ID, item = item))
        else -> Unit
      }
    }
    return nodes
  }

  override fun createAccessibilityNodeInfo(id: Int): AccessibilityNodeInfo? {
    if (id == HOST_VIEW_ID) {
      val info = AccessibilityNodeInfo.obtain(host)
      host.onInitializeAccessibilityNodeInfo(info)
      nodes.forEachIndexed { child, node ->
        if (node.item != null) {
          viewOf(node.item)?.let { addView(info, it) }
        } else if (node.parent == View.NO_ID) {
          info.addChild(host, child)
        }
      }
      return info
    }
    val node = nodes.getOrNull(id) ?: return null
    val info = AccessibilityNodeInfo.obtain(host, id)
    info.packageName = host.context.packageName
    if (node.parent == View.NO_ID) info.setParent(host) else info.setParent(host, node.parent)
    for (child in node.children) info.addChild(host, child)
    info.isEnabled = true
    info.viewIdResourceName = node.testId
    info.text = node.text
    // A control with text in it is read out as that text.
    if (node.children.isEmpty()) info.contentDescription = node.label
    if (node.target == null) {
      info.className = if (node.text != null) "android.widget.TextView" else "android.view.View"
    } else {
      info.className = "android.widget.Button"
      if (node.isLink) AccessibilityNodeInfoCompat.wrap(info).roleDescription = "Link"
      info.isFocusable = true
      info.isClickable = true
      info.addAction(AccessibilityAction.ACTION_CLICK)
      actions.holdLabel(node.target)?.let {
        info.isLongClickable = true
        info.addAction(AccessibilityAction(AccessibilityNodeInfo.ACTION_LONG_CLICK, it))
      }
    }
    info.isAccessibilityFocused = id == focused
    info.addAction(
      if (id == focused) AccessibilityAction.ACTION_CLEAR_ACCESSIBILITY_FOCUS
      else AccessibilityAction.ACTION_ACCESSIBILITY_FOCUS
    )
    place(info, node.bounds)
    return info
  }

  private fun addView(info: AccessibilityNodeInfo, view: View) {
    if (view.isImportantForAccessibility) return info.addChild(view)
    for (child in ArrayList<View>().also(view::addChildrenForAccessibility)) info.addChild(child)
  }

  private fun place(info: AccessibilityNodeInfo, bounds: Rect) {
    val onScreen = Rect(bounds)
    val visible = Rect()
    info.isVisibleToUser = host.isShown && host.getLocalVisibleRect(visible) && onScreen.intersect(visible)
    val origin = IntArray(2).also(host::getLocationOnScreen)
    onScreen.offset(origin[0], origin[1])
    info.setBoundsInScreen(onScreen)
  }

  override fun findFocus(focus: Int): AccessibilityNodeInfo? =
    if (focus == AccessibilityNodeInfo.FOCUS_ACCESSIBILITY && focused != NONE) {
      createAccessibilityNodeInfo(focused)
    } else {
      null
    }

  override fun performAction(id: Int, action: Int, arguments: Bundle?): Boolean {
    if (id == HOST_VIEW_ID) return host.performAccessibilityAction(action, arguments)
    val node = nodes.getOrNull(id) ?: return false
    return when (action) {
      AccessibilityNodeInfo.ACTION_ACCESSIBILITY_FOCUS -> {
        if (focused == id) return false
        focused = id
        host.invalidate()
        send(id, AccessibilityEvent.TYPE_VIEW_ACCESSIBILITY_FOCUSED)
        true
      }
      AccessibilityNodeInfo.ACTION_CLEAR_ACCESSIBILITY_FOCUS -> {
        if (focused != id) return false
        focused = NONE
        host.invalidate()
        send(id, AccessibilityEvent.TYPE_VIEW_ACCESSIBILITY_FOCUS_CLEARED)
        true
      }
      AccessibilityNodeInfo.ACTION_CLICK -> node.target?.let(actions::press) ?: false
      AccessibilityNodeInfo.ACTION_LONG_CLICK -> node.target?.let(actions::hold) ?: false
      else -> false
    }
  }

  /** Reads out the control or link under a finger exploring the screen. */
  fun hover(event: MotionEvent): Boolean {
    if (!manager.isTouchExplorationEnabled) return false
    val over = if (event.actionMasked == MotionEvent.ACTION_HOVER_EXIT) {
      NONE
    } else {
      nodes.indexOfLast { it.target != null && it.bounds.contains(event.x.toInt(), event.y.toInt()) }
    }
    if (over != hovered) {
      val left = hovered
      hovered = over
      if (over != NONE) send(over, AccessibilityEvent.TYPE_VIEW_HOVER_ENTER)
      if (left != NONE) send(left, AccessibilityEvent.TYPE_VIEW_HOVER_EXIT)
    }
    return over != NONE
  }

  private fun send(id: Int, type: Int) {
    if (!manager.isEnabled) return
    val event = AccessibilityEvent.obtain(type)
    event.packageName = host.context.packageName
    event.className = "android.view.View"
    event.setSource(host, id)
    host.parent?.requestSendAccessibilityEvent(host, event)
  }

  private companion object {
    const val NONE = -1

    /** A label for a control with no text of its own, as the React row's accessibilityLabel gives it. */
    fun label(target: String): String? {
      val (place, control, id) = parts(target) ?: return null
      if (place != "row") return null
      return when (control) {
        "feedback" -> when (id) {
          "up" -> "Rate bot reply positively"
          "down" -> "Rate bot reply negatively"
          "lens" -> "View bot run"
          else -> null
        }
        "author" -> "Profile"
        "copy" -> "Copy"
        "voicememo" -> "Play voice memo"
        "open" -> when (id.substringBefore(SEPARATOR)) {
          "image" -> "Image"
          "video" -> "Video"
          "file" -> "File"
          else -> "Link"
        }
        else -> null
      }
    }

    /** The test id the React row gives a control, if any. */
    fun testId(target: String): String? {
      val (place, control, id) = parts(target) ?: return null
      if (place == "row") {
        return when (control) {
          "reaction" -> "ReactionDisplay"
          "feedback" -> when (id) {
            "up" -> "BotFeedbackUp"
            "down" -> "BotFeedbackDown"
            "lens" -> "ContextLensPostButton"
            else -> null
          }
          else -> null
        }
      }
      // A bot card's control: "<card>:<control>:<id>".
      val fields = id.split(SEPARATOR)
      return when (control) {
        "button" -> id.takeIf { it.isNotEmpty() }?.let { "A2UIButton-$it" }
        "choice" -> fields.getOrNull(1)?.let { "A2UIChoice-$it" }
        "smallChoice" -> when (fields.getOrNull(1)) {
          "option" -> "A2UISmallChoice-${fields.getOrNull(2)}"
          "custom" -> "A2UISmallChoiceCustom"
          "submit" -> "A2UISmallChoiceSubmit"
          else -> null
        }
        "mcp" -> when (fields.getOrNull(1)) {
          "submit" -> "A2UIMcpConnectSubmit"
          "complete" -> "A2UIMcpConnectComplete"
          "toggle", "navigate" ->
            fields.getOrNull(2)?.takeIf { it.isNotEmpty() }?.let { "A2UIMcpConnect-$it" } ?: "A2UIMcpConnectSeeAll"
          else -> null
        }
        "retry" -> "A2UIAutoProvisionRetry"
        else -> null
      }
    }

    fun parts(target: String) = target.split(":", limit = 3).takeIf { it.size == 3 }

    const val SEPARATOR = '\u001f'
  }
}
