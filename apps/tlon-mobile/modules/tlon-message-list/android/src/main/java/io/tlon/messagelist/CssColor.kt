package io.tlon.messagelist

import android.graphics.Color
import kotlin.math.abs
import kotlin.math.roundToInt

/**
 * Parses the colour strings JS sends: `#rgb`, `#rrggbb`, `#rrggbbaa`,
 * `rgb()`/`rgba()`, `hsl()`/`hsla()` and names. Null when it can't be read.
 */
internal fun cssColor(value: String): Int? {
  val string = value.trim().lowercase()
  if (string.startsWith("#")) {
    val digits = string.drop(1)
    val hex = if (digits.length <= 4) digits.map { "$it$it" }.joinToString("") else digits
    val number = hex.toLongOrNull(16) ?: return null
    return when (hex.length) {
      6 -> (number or 0xFF000000).toInt()
      // CSS has the alpha last, Android first.
      8 -> ((number and 0xFF shl 24) or (number shr 8)).toInt()
      else -> null
    }
  }
  val open = string.indexOf('(')
  if (open < 0 || !string.endsWith(")")) {
    return if (string == "transparent") Color.TRANSPARENT else runCatching { Color.parseColor(string) }.getOrNull()
  }
  val parts = string.substring(open + 1, string.length - 1).split(',', ' ', '/').filter { it.isNotEmpty() }

  /** A part from 0 to 1: a percentage, or a number out of `scale`. */
  fun part(index: Int, scale: Double): Double? {
    val part = parts.getOrNull(index) ?: return null
    return if (part.endsWith("%")) part.dropLast(1).toDoubleOrNull()?.div(100) else part.toDoubleOrNull()?.div(scale)
  }

  fun byte(value: Double) = (value * 255).roundToInt().coerceIn(0, 255)
  val alpha = byte(part(3, 1.0) ?: 1.0)
  return when {
    string.startsWith("rgb") -> Color.argb(
      alpha,
      byte(part(0, 255.0) ?: return null),
      byte(part(1, 255.0) ?: return null),
      byte(part(2, 255.0) ?: return null)
    )
    string.startsWith("hsl") -> {
      val hue = (part(0, 360.0) ?: return null) * 6
      val saturation = part(1, 100.0) ?: return null
      val lightness = part(2, 100.0) ?: return null
      val chroma = (1 - abs(2 * lightness - 1)) * saturation
      val second = chroma * (1 - abs(hue % 2 - 1))
      val (red, green, blue) = when (hue.toInt() % 6) {
        0 -> Triple(chroma, second, 0.0)
        1 -> Triple(second, chroma, 0.0)
        2 -> Triple(0.0, chroma, second)
        3 -> Triple(0.0, second, chroma)
        4 -> Triple(second, 0.0, chroma)
        else -> Triple(chroma, 0.0, second)
      }
      val base = lightness - chroma / 2
      Color.argb(alpha, byte(red + base), byte(green + base), byte(blue + base))
    }
    else -> null
  }
}
