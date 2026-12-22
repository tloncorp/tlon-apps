package io.tlon.messagelist

import java.util.concurrent.ConcurrentHashMap

/** How the voice memo being played is going (NativeVoiceMemoPlayback). */
internal data class VoiceMemoPlayback(
  val src: String,
  /** "playing", "paused", "loading", or null before it has loaded. */
  val status: String?,
  /** How much has played, from 0 to 1. */
  val played: Double,
  /** The time played so far, shown in place of the length once loaded. */
  val time: String?
)

/** What a voice memo's row shows besides what the message says. */
internal data class VoiceMemoState(val playback: VoiceMemoPlayback?, val expanded: Boolean)

/** What rows are measured with that can change under them. Read from the measuring thread too. */
internal interface RowFacts : ImageFacts {
  /** The height in pixels of a hosted React view, by its testID; 0 until it is there. */
  fun hostedHeight(id: String): Int

  fun voiceMemo(src: String): VoiceMemoState
}

internal class ListFacts(pictures: MessagePictures) : RowFacts, ImageFacts by pictures {
  private val hostedHeights = ConcurrentHashMap<String, Int>()
  private val expanded = ConcurrentHashMap.newKeySet<String>()

  @Volatile
  var playback: VoiceMemoPlayback? = null

  override fun hostedHeight(id: String) = hostedHeights[id] ?: 0

  /** False when it already had that height. */
  fun setHostedHeight(id: String, height: Int) = (hostedHeights.put(id, height) ?: 0) != height

  fun forgetHosted(id: String) = (hostedHeights.remove(id) ?: 0) != 0

  override fun voiceMemo(src: String) = VoiceMemoState(playback?.takeIf { it.src == src }, src in expanded)

  /** "See more": the transcription is shown whole from now on. */
  fun expandTranscription(src: String) {
    expanded.add(src)
  }
}
