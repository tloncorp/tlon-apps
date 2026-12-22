package io.tlon.messagelist

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.RectF
import android.util.Log
import com.caverock.androidsvg.SVG
import org.json.JSONObject
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors
import kotlin.math.max
import kotlin.math.roundToInt

/** Icons and sigils, each drawn once from its SVG and kept as a bitmap. */
internal object MessageDrawings {
  private class Drawing(val bitmap: Bitmap?)

  private val drawings = ConcurrentHashMap<String, Drawing>()

  /** An icon at a size in pixels; no colour draws it in its own. */
  fun icon(name: String, color: Int?, width: Int, height: Int): Bitmap? =
    drawings.getOrPut("$name $color $width $height") {
      val file = messageIconFiles[name]
      val svg = if (file == null || color == null) {
        file
      } else {
        // Icon draws every shape in its colour.
        val hex = String.format("#%06x", color and 0xFFFFFF)
        file.replace("#1A1818", hex, ignoreCase = true).replace("currentColor", hex)
      }
      Drawing(svg?.let { draw(it) { max(1, width) to max(1, height) } })
    }.bitmap

  /** A sigil at its own size. */
  fun sigil(svg: String, density: Double): Bitmap? =
    drawings.getOrPut("$density $svg") {
      Drawing(
        draw(svg) { file ->
          (file.documentWidth * density).roundToInt() to (file.documentHeight * density).roundToInt()
        }
      )
    }.bitmap

  private fun draw(svg: String, size: (SVG) -> Pair<Int, Int>): Bitmap? = try {
    val file = SVG.getFromString(svg)
    val (width, height) = size(file)
    if (file.documentViewBox == null) {
      file.setDocumentViewBox(0f, 0f, file.documentWidth, file.documentHeight)
    }
    file.setDocumentWidth("100%")
    file.setDocumentHeight("100%")
    val bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
    file.renderToCanvas(Canvas(bitmap), RectF(0f, 0f, width.toFloat(), height.toFloat()))
    bitmap.prepareToDraw()
    bitmap
  } catch (error: Exception) {
    Log.e(LOG_TAG, "could not draw an SVG", error)
    null
  }
}

/**
 * Authors' avatars as ContactAvatar draws them: the author's image when there
 * is one and it loads, otherwise their sigil on their colour.
 */
internal class MessageAvatars(private val density: Double) {
  // Mirrors NativeAvatar in messageRows.ts.
  class Avatar(json: JSONObject) {
    val background: Int = json.text("background")?.let(::cssColor) ?: Color.BLACK
    val sigil: String? = json.text("sigil")
    val smallSigil: String? = json.text("smallSigil")
    val image: String? = json.text("image")

    fun sigil(small: Boolean) = if (small) smallSigil else sigil
  }

  private var json = ""
  private var avatars = emptyMap<String, Avatar>()

  operator fun get(authorId: String): Avatar? = avatars[authorId]

  /** Whether anything changed. */
  fun setJson(json: String): Boolean {
    if (json == this.json) return false
    this.json = json
    val all = JSONObject(json)
    avatars = all.keys().asSequence().associateWith { Avatar(all.getJSONObject(it)) }
    // Drawn ahead, so that rows scrolling in don't draw them.
    val sigils = avatars.values.flatMap { listOfNotNull(it.sigil, it.smallSigil) }
    drawQueue.execute { for (sigil in sigils) MessageDrawings.sigil(sigil, density) }
    return true
  }

  private companion object {
    val drawQueue = Executors.newSingleThreadExecutor()
  }
}
