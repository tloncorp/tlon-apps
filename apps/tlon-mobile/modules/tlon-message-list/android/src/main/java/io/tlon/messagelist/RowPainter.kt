package io.tlon.messagelist

import android.graphics.Bitmap
import android.graphics.BitmapShader
import android.graphics.Canvas
import android.graphics.LinearGradient
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF
import android.graphics.Shader
import android.graphics.drawable.Drawable
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

/** An image a view draws: a bitmap, or a drawable that plays. */
internal class Shown(val found: FoundPicture) {
  val picture = found.picture
  val player: Drawable? = picture.player()
}

/** Draws rows' items. Main thread only. */
internal class RowPainter(val density: Double, private val avatars: MessageAvatars) {
  /** What an image shows while it loads. */
  var placeholderColor = 0

  private val fill = Paint(Paint.ANTI_ALIAS_FLAG)
  private val stroke = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE }
  private val image = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG)
  private val rect = RectF()
  private val matrix = Matrix()

  private fun px(dp: Double) = (dp * density).toFloat()

  /** A control's background while it is held. */
  fun pressedFill(canvas: Canvas, item: DrawItem, color: Int) =
    box(canvas, item.frame, color, px((item.content as Content.Tap).style.pressRadius))

  fun box(canvas: Canvas, frame: RectF, color: Int, radius: Float) {
    fill.color = color
    round(canvas, frame, radius, fill)
  }

  private fun round(canvas: Canvas, frame: RectF, radius: Float, paint: Paint) {
    val corner = min(radius, min(frame.width(), frame.height()) / 2)
    if (corner > 0) canvas.drawRoundRect(frame, corner, corner, paint) else canvas.drawRect(frame, paint)
  }

  /** A border inside a frame. */
  private fun border(canvas: Canvas, frame: RectF, color: Int, width: Double, radius: Double) {
    val pixels = borderPixels(width, density)
    if (pixels == 0f) return
    rect.set(frame)
    rect.inset(pixels / 2, pixels / 2)
    stroke.color = color
    stroke.strokeWidth = pixels
    round(canvas, rect, max(0f, px(radius) - pixels / 2), stroke)
  }

  fun draw(canvas: Canvas, item: DrawItem, shown: (ImageRequest) -> Shown?, hasFailed: (String) -> Boolean) {
    val frame = item.frame
    when (val content = item.content) {
      is Content.Text -> {
        val inset = px(content.inset)
        canvas.save()
        canvas.translate(frame.left + inset, frame.top + inset)
        content.text.layout.draw(canvas)
        canvas.restore()
      }
      is Content.Box -> {
        content.fill?.let { box(canvas, frame, it, px(content.radius)) }
        content.border?.let { border(canvas, frame, it, content.borderWidth, content.radius) }
      }
      is Content.Line -> {
        val height = borderPixels(1.0, density)
        fill.color = content.color
        if (content.atTop) {
          canvas.drawRect(frame.left, frame.top, frame.right, frame.top + height, fill)
        } else {
          canvas.drawRect(frame.left, frame.bottom - height, frame.right, frame.bottom, fill)
        }
      }
      is Content.Avatar -> avatar(canvas, content, frame, shown, hasFailed)
      is Content.Image -> {
        val request = item.image ?: return
        val picture = shown(request)
        if (picture != null) {
          picture(canvas, picture, frame, px(content.radius), content.cover)
        } else if (!hasFailed(content.src)) {
          box(canvas, frame, placeholderColor, px(content.radius))
        }
      }
      is Content.Candles -> {
        content.rects.forEachIndexed { index, candle ->
          fill.color = if (index < content.played) content.playedColor else content.color
          val scale = density.toFloat()
          rect.set(candle.left * scale, candle.top * scale, candle.right * scale, candle.bottom * scale)
          rect.offset(frame.left, frame.top)
          round(canvas, rect, rect.width() / 2, fill)
        }
      }
      is Content.Ring -> border(canvas, frame, content.color, content.width, content.radius)
      is Content.Icon ->
        MessageDrawings.icon(content.name, content.color, frame.width().toInt(), frame.height().toInt())
          ?.let { icon(canvas, it, frame, content.color) }
      is Content.Sigil -> sigil(canvas, content.svg, frame)
      is Content.Fade -> {
        fill.shader = LinearGradient(
          0f,
          frame.top,
          0f,
          frame.bottom,
          content.color and 0xFFFFFF,
          content.color,
          Shader.TileMode.CLAMP
        )
        fill.color = content.color
        canvas.drawRect(frame, fill)
        fill.shader = null
      }
      // Views, or only a frame for what is in it.
      is Content.Scroller, Content.Spinner, is Content.Hosted, is Content.Marker, is Content.Fallback,
      is Content.Tap -> Unit
    }
  }

  private fun icon(canvas: Canvas, bitmap: Bitmap, frame: RectF, color: Int?) {
    image.alpha = color?.ushr(24) ?: 255
    canvas.drawBitmap(bitmap, frame.left, frame.top, image)
    image.alpha = 255
  }

  /** Centred, as the avatar frame centres the sigil's view. */
  private fun sigil(canvas: Canvas, svg: String, frame: RectF) {
    val bitmap = MessageDrawings.sigil(svg, density) ?: return
    canvas.drawBitmap(
      bitmap,
      frame.left + ((frame.width() - bitmap.width) / 2).roundToInt(),
      frame.top + ((frame.height() - bitmap.height) / 2).roundToInt(),
      null
    )
  }

  /** The image an avatar shows, if its author has one that can load. */
  fun avatarImage(content: Content.Avatar, frame: RectF): ImageRequest? {
    val src = avatars[content.authorId]?.image ?: return null
    return ImageRequest(src, frame.width().toInt(), frame.height().toInt(), cover = true, still = true)
  }

  /** The author's image, a plain box while it loads, else the sigil on its colour. */
  private fun avatar(
    canvas: Canvas,
    content: Content.Avatar,
    frame: RectF,
    shown: (ImageRequest) -> Shown?,
    hasFailed: (String) -> Boolean
  ) {
    val avatar = avatars[content.authorId] ?: return
    val radius = px(content.radius)
    val request = avatarImage(content, frame)
    if (request != null) {
      shown(request)?.let { return picture(canvas, it, frame, radius, cover = true) }
      if (!hasFailed(request.src)) return box(canvas, frame, placeholderColor, radius)
    }
    box(canvas, frame, avatar.background, radius)
    avatar.sigil(content.small)?.let { svg ->
      clipped(canvas, frame, radius) { sigil(canvas, svg, frame) }
    }
  }

  private fun picture(canvas: Canvas, shown: Shown, frame: RectF, radius: Float, cover: Boolean) {
    val bitmap = shown.picture.bitmap
    val width = bitmap?.width ?: shown.player?.intrinsicWidth ?: return
    val height = bitmap?.height ?: shown.player?.intrinsicHeight ?: return
    if (width <= 0 || height <= 0) return
    val across = frame.width() / width
    val down = frame.height() / height
    // A pixel's rounding is no reason to leave a line beside an image.
    val nearlyFills = max(across, down) / min(across, down) < 1.02f
    val scale = if (cover || nearlyFills) max(across, down) else min(across, down)
    val left = frame.centerX() - width * scale / 2
    val top = frame.centerY() - height * scale / 2
    // The image's own box, or the frame it covers.
    val shape = RectF(left, top, left + width * scale, top + height * scale)
    shape.intersect(frame)
    if (bitmap != null) {
      matrix.setScale(scale, scale)
      matrix.postTranslate(left, top)
      image.shader = BitmapShader(bitmap, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP).apply {
        setLocalMatrix(matrix)
      }
      round(canvas, shape, radius, image)
      image.shader = null
      return
    }
    val player = shown.player ?: return
    clipped(canvas, shape, radius) {
      player.setBounds(
        left.roundToInt(),
        top.roundToInt(),
        (left + width * scale).roundToInt(),
        (top + height * scale).roundToInt()
      )
      player.draw(canvas)
    }
  }

  inline fun clipped(canvas: Canvas, frame: RectF, radius: Float, draw: () -> Unit) {
    canvas.save()
    clip(canvas, frame, radius)
    draw()
    canvas.restore()
  }

  fun clip(canvas: Canvas, frame: RectF, radius: Float) {
    if (radius > 0) {
      canvas.clipPath(Path().apply { addRoundRect(frame, radius, radius, Path.Direction.CW) })
    } else {
      canvas.clipRect(frame)
    }
  }
}
