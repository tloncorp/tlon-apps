package io.tlon.messagelist

import android.view.View
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record

/**
 * The iOS module's interface, but for the message menu: on Android a held
 * message opens the app's own overlay. The app's chats don't use it yet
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
        "onLayoutReport",
        "onPressRow",
        "onPressCard",
        "onPressControl",
        "onLongPressRow",
        "onScrubVoiceMemo"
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

      Prop("keyboardOpenedOffset") { view: TlonMessageListView, offset: Float? ->
        view.keyboardOpenedOffset = offset
      }

      Prop("rowTapsHandled") { view: TlonMessageListView, handled: Boolean ->
        view.rowTapsHandled = handled
      }

      Prop("arrivals") { view: TlonMessageListView, arrivals: List<MessageListArrivalRecord> ->
        view.arrivals = arrivals.associate { it.key to (it.delay.toLong() to it.duration.toLong()) }
      }

      Prop("voiceMemo") { view: TlonMessageListView, memo: MessageListVoiceMemoRecord? ->
        view.setVoiceMemo(memo?.let { VoiceMemoPlayback(it.src, it.status, it.played, it.time) })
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

      AsyncFunction("jumpToNewest") { view: TlonMessageListView ->
        view.jumpToNewest()
      }.runOnQueue(Queues.MAIN)

      AsyncFunction("holdForSend") { view: TlonMessageListView, hold: Boolean ->
        view.holdForSend(hold)
      }.runOnQueue(Queues.MAIN)

      // The React content the list places in its rows. React counts these
      // alone as its children, not the views the list is made of.
      GroupView<TlonMessageListView> {
        AddChildView { list: TlonMessageListView, child: View, index -> list.addReactChild(child, index) }
        GetChildCount { list -> list.reactChildCount }
        GetChildViewAt { list, index -> list.reactChildAt(index) }
        RemoveChildViewAt { list, index -> list.removeReactChildAt(index) }
        RemoveChildView { list, child: View -> list.removeReactChild(child) }
      }
    }
  }
}

class MessageListArrivalRecord : Record {
  @Field
  val key: String = ""

  @Field
  val delay: Double = 0.0

  @Field
  val duration: Double = 0.0
}

class MessageListVoiceMemoRecord : Record {
  @Field
  val src: String = ""

  @Field
  val status: String? = null

  @Field
  val played: Double = 0.0

  @Field
  val time: String? = null
}

class MessageListAnchorRecord : Record {
  @Field
  val key: String = ""

  @Field
  val position: String = "top"
}

data class MessageListAnchor(val key: String, val centered: Boolean)
