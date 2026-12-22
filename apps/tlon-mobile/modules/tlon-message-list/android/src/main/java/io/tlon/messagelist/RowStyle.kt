package io.tlon.messagelist

import org.json.JSONObject

/** The type ramp and tokens from the design system, as NativeMessageList sends them. */
internal class RowStyle(json: JSONObject) {
  class Space(json: JSONObject) {
    val xxs = json.getDouble("xxs")
    val xs = json.getDouble("xs")
    val s = json.getDouble("s")
    val m = json.getDouble("m")
    val l = json.getDouble("l")
    val xl = json.getDouble("xl")
    val xxxxl = json.getDouble("xxxxl")
  }

  class Radius(json: JSONObject) {
    val xxs = json.getDouble("xxs")
    val xs = json.getDouble("xs")
    val s = json.getDouble("s")
    val m = json.getDouble("m")
    val l = json.getDouble("l")
    val xl = json.getDouble("xl")
    val xxl = json.getDouble("xxl")
  }

  val body = TextStyle(json.getJSONObject("body"))

  /** SizableText at its default size (an image's load-failure label). */
  val sizableText = TextStyle(json.getJSONObject("sizableText"))

  /** A Badge's text (a bot's badge). */
  val badgeText = TextStyle(json.getJSONObject("badgeText"))
  val labelS = TextStyle(json.getJSONObject("labelS"))
  val labelM = TextStyle(json.getJSONObject("labelM"))
  val labelL = TextStyle(json.getJSONObject("labelL"))
  val labelXl = TextStyle(json.getJSONObject("labelXl"))
  val label2xl = TextStyle(json.getJSONObject("label2xl"))
  val label3xl = TextStyle(json.getJSONObject("label3xl"))
  val monoM = TextStyle(json.getJSONObject("monoM"))
  val emojiL = TextStyle(json.getJSONObject("emojiL"))
  val reactionEmoji = TextStyle(json.getDouble("emojiFontSize"), json.getDouble("emojiLineHeight"))
  val space = Space(json.getJSONObject("space"))
  val radius = Radius(json.getJSONObject("radius"))
  val unreadDotSize = json.getDouble("unreadDotSize")
  val avatarSize = json.getDouble("avatarSize")
  val smallAvatarSize = json.getDouble("smallAvatarSize")
  val reactionHeight = json.getDouble("reactionHeight")
  val buttonHeight = json.getDouble("buttonHeight")
  val iconSize = json.getDouble("iconSize")
  val refMaxWidth = json.getDouble("refMaxWidth")
  val imageMaxWindowHeightFraction = json.getDouble("imageMaxWindowHeightFraction")

  /** FilePreview's file icon. */
  val fileIconUri = json.text("fileIconUri")

  /** Under badges on media. */
  val mediaScrim = cssColor(json.getString("mediaScrim")) ?: 0
}

/** Colours named as in the Tamagui theme. */
internal class RowTheme(colors: Map<String, Int>) {
  val background: Int by colors
  val secondaryBackground: Int by colors
  val primaryText: Int by colors
  val secondaryText: Int by colors
  val tertiaryText: Int by colors
  val border: Int by colors
  val positiveActionText: Int by colors
  val positiveBackground: Int by colors
  val negativeActionText: Int by colors
  val activeBorder: Int by colors
  val positiveBorder: Int by colors
  val neutralUnreadDot: Int by colors
  val orange: Int by colors
  val orangeSoft: Int by colors
}
