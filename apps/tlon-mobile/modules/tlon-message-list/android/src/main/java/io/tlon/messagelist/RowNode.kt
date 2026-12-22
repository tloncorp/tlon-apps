package io.tlon.messagelist

import android.graphics.RectF
import kotlin.math.abs
import kotlin.math.ceil
import kotlin.math.max
import kotlin.math.roundToInt

/** How a tap target looks while held, and how far around it a touch counts, in dp. */
internal class TapStyle(
  /** What it fades to while held (Pressable's pressStyle); null when it doesn't. */
  val pressOpacity: Float? = 0.5f,
  /** A background drawn behind it while held. */
  val pressFill: Int? = null,
  val pressRadius: Double = 0.0,
  /** hitSlop: extra room around the frame that still counts as a touch. */
  val slopX: Double = 0.0,
  val slopY: Double = 0.0
)

/** What a box draws. Lengths are in dp. */
internal sealed interface Content {
  class Text(val text: RowText, val inset: Double = 0.0) : Content

  class Box(
    val fill: Int?,
    val radius: Double,
    val border: Int? = null,
    val borderWidth: Double = 0.0,
    val clips: Boolean = false
  ) : Content

  /** A 1dp border along the bottom or the top. */
  class Line(val color: Int, val atTop: Boolean = false) : Content

  class Avatar(val authorId: String, val radius: Double, val small: Boolean = false) : Content

  /**
   * An image, decoded to fit `fitWidth` by `fitHeight` when given: the most
   * room it can have, so it is the same picture before and after its own size
   * is known.
   */
  class Image(
    val src: String,
    val radius: Double,
    val cover: Boolean = false,
    val fitWidth: Double? = null,
    val fitHeight: Double? = null
  ) : Content

  /** A waveform, in the node's own unrounded coordinates. */
  class Candles(val rects: List<RectF>, val color: Int, val played: Double, val playedColor: Int) : Content

  /** A border drawn inside the frame. */
  class Ring(val color: Int, val width: Double, val radius: Double) : Content

  /** An icon from MessageIconFiles; no colour draws it in its own. */
  class Icon(val name: String, val color: Int?) : Content

  class Sigil(val svg: String) : Content

  /** A view that scrolls sideways over `contentWidth`; its children are placed in it. */
  class Scroller(val contentWidth: Double) : Content

  object Spinner : Content

  /** Space for the React view with this testID, which is placed over it. */
  class Hosted(val id: String) : Content

  /** Draws nothing: names what is inside it with a React test id. */
  class Marker(val id: String) : Content

  /** Its subtree is drawn only once the image at `src` has failed to load. */
  class Fallback(val src: String) : Content

  /** Clear at the top to this colour at the bottom, over content cut off there. */
  class Fade(val color: Int) : Content

  /** Something to tap; its subtree is drawn at `opacity` as one group. */
  class Tap(val id: String, val opacity: Double = 1.0, val style: TapStyle = TapStyle()) : Content
}

/**
 * A row's boxes, laid out the way Yoga lays out the React row: positions are
 * kept unrounded, in dp and relative to the parent, and rounded to pixels only
 * once the row is whole.
 */
internal class RowNode(
  var width: Double,
  val height: Double,
  var x: Double = 0.0,
  var y: Double = 0.0,
  val content: Content? = null,
  val children: List<RowNode> = emptyList(),
  /** Rounded as a Text is: a box standing for a text's frame. */
  val roundsAsText: Boolean = false
) {
  val isText get() = roundsAsText || content is Content.Text
}

/** What a box with `overflow: hidden` clips its children to, in pixels. */
internal class Clip(val rect: RectF, val radius: Float) {
  /** Cut off by the outer box, it loses its corners, as it no longer ends at them. */
  fun inside(outer: Clip?): Clip {
    if (outer == null || outer.rect.contains(rect)) return this
    val shared = RectF(rect)
    return Clip(if (shared.intersect(outer.rect)) shared else RectF(), 0f)
  }
}

/** The tap target something belongs to, drawn as one group. */
internal class TapGroup(val tap: Content.Tap)

/** One thing to draw, at its frame in the row, in pixels. */
internal class DrawItem(
  val frame: RectF,
  val content: Content,
  val clip: Clip?,
  val group: TapGroup?,
  /** Drawn only once this image has failed to load. */
  val unlessLoaded: String?,
  /** The picture an image needs. */
  val image: ImageRequest? = null,
  /** What a scroller scrolls, from its own origin. */
  val children: List<DrawItem> = emptyList()
)

/** Rounds the boxes to pixels as Yoga's roundLayoutResultsToPixelGrid does. */
internal class RowRounding(private val density: Double) {
  fun items(root: RowNode): List<DrawItem> {
    val items = mutableListOf<DrawItem>()
    val left = round(root.x)
    for (child in root.children) emit(child, root.x, root.y, left, round(root.y), null, null, null, items)
    return items
  }

  private fun emit(
    node: RowNode,
    parentX: Double,
    parentY: Double,
    parentLeft: Double,
    parentTop: Double,
    clip: Clip?,
    group: TapGroup?,
    unlessLoaded: String?,
    items: MutableList<DrawItem>
  ) {
    val text = node.isText
    val x = parentX + node.x
    val y = parentY + node.y
    val left = parentLeft + round(node.x, down = text)
    val top = parentTop + round(node.y, down = text)
    val frame = RectF(
      left.toFloat(),
      top.toFloat(),
      (left + size(x, node.width, text)).toFloat(),
      (top + size(y, node.height, text)).toFloat()
    )
    var childClip = clip
    var childGroup = group
    var childUnlessLoaded = unlessLoaded
    when (val content = node.content) {
      null -> {}
      is Content.Fallback -> childUnlessLoaded = content.src
      is Content.Scroller -> {
        val inside = mutableListOf<DrawItem>()
        for (child in node.children) emit(child, x, y, 0.0, 0.0, null, null, null, inside)
        items += DrawItem(frame, content, clip, group, unlessLoaded, children = inside)
        return
      }
      is Content.Tap -> {
        childGroup = TapGroup(content)
        items += DrawItem(frame, content, clip, childGroup, unlessLoaded)
      }
      is Content.Image -> items += DrawItem(frame, content, clip, group, unlessLoaded, request(content, frame))
      else -> {
        items += DrawItem(frame, content, clip, group, unlessLoaded)
        if (content is Content.Box && content.clips) {
          val border = borderPixels(content.borderWidth, density)
          childClip = Clip(
            RectF(frame).apply { inset(border, border) },
            max(0f, (content.radius * density).toFloat() - border)
          ).inside(clip)
        }
      }
    }
    for (child in node.children) emit(child, x, y, left, top, childClip, childGroup, childUnlessLoaded, items)
  }

  private fun request(image: Content.Image, frame: RectF) = ImageRequest(
    image.src,
    max(1, image.fitWidth?.let { ceil(it * density).toInt() } ?: frame.width().toInt()),
    max(1, image.fitHeight?.let { ceil(it * density).toInt() } ?: frame.height().toInt()),
    image.cover
  )

  /** Yoga's roundValueToPixelGrid, left in pixels. */
  private fun round(value: Double, up: Boolean = false, down: Boolean = false): Double {
    val scaled = value * density
    val fraction = scaled.mod(1.0)
    val floor = scaled - fraction
    return when {
      abs(fraction) < 0.0001 -> floor
      abs(fraction - 1) < 0.0001 -> floor + 1
      up -> floor + 1
      down -> floor
      else -> floor + if (fraction > 0.5 || abs(fraction - 0.5) < 0.0001) 1 else 0
    }
  }

  /** Sizes come from the unrounded absolute edges, as Yoga sets them. */
  private fun size(start: Double, length: Double, text: Boolean): Double {
    val scaled = length * density
    val fractional = abs(Math.rint(scaled) - scaled) >= 0.0001
    return round(start + length, up = text && fractional, down = text && !fractional) - round(start, down = text)
  }
}

/** A border is a whole number of pixels. */
internal fun borderPixels(width: Double, density: Double): Float =
  if (width == 0.0) 0f else max(1, (width * density).roundToInt()).toFloat()
