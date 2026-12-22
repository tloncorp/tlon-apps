package io.tlon.messagelist

import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record

/**
 * The iOS module's interface, as far as Android goes: drawing the rows,
 * scrolling and holding the reader's place. The app's chats don't use it yet
 * (isNativeMessageListAvailable).
 */
class TlonMessageListModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("TlonMessageList")

    View(TlonMessageListView::class) {
      Events(
        "onStartReached",
        "onEndReached",
        "onVisibleRowsChange",
        "onLayoutReport"
      )

      Prop("rowsJson") { view: TlonMessageListView, json: String ->
        view.setRowsJson(json)
      }

      Prop("avatarsJson") { view: TlonMessageListView, json: String ->
        view.setAvatarsJson(json)
      }

      Prop("highlightKeys") { view: TlonMessageListView, keys: List<String> ->
        view.setHighlightKeys(keys)
      }

      Prop("styleJson") { view: TlonMessageListView, json: String ->
        view.setStyleJson(json)
      }

      Prop("theme") { view: TlonMessageListView, theme: Map<String, String> ->
        view.setTheme(theme)
      }

      Prop("topInset") { view: TlonMessageListView, inset: Float ->
        view.topInset = inset
      }

      Prop("bottomInset") { view: TlonMessageListView, inset: Float ->
        view.bottomInset = inset
      }

      Prop("scrollEnabled") { view: TlonMessageListView, enabled: Boolean ->
        view.scrollEnabled = enabled
      }

      Prop("followsEnd") { view: TlonMessageListView, follows: Boolean ->
        view.followsEnd = follows
      }

      Prop("fontScale") { view: TlonMessageListView, scale: Float ->
        view.fontScale = scale
      }

      Prop("initialAnchor") { view: TlonMessageListView, anchor: MessageListAnchorRecord? ->
        view.initialAnchor = anchor?.let { MessageListAnchor(it.key, it.position == "center") }
      }

      // Props land one at a time; rows, insets and the opening anchor are
      // applied together once they all have.
      OnViewDidUpdateProps { view: TlonMessageListView ->
        view.commitProps()
      }

      AsyncFunction("scrollToEnd") { view: TlonMessageListView, animated: Boolean ->
        view.scrollToEnd(animated)
      }.runOnQueue(Queues.MAIN)

      AsyncFunction("scrollToKey") { view: TlonMessageListView, key: String, position: String, animated: Boolean ->
        view.scrollToKey(key, position == "center", animated)
      }.runOnQueue(Queues.MAIN)
    }
  }
}

class MessageListAnchorRecord : Record {
  @Field
  val key: String = ""

  @Field
  val position: String = "top"
}

data class MessageListAnchor(val key: String, val centered: Boolean)
