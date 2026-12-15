import ExpoModulesCore

public class TlonMessageListModule: Module {
    public func definition() -> ModuleDefinition {
        Name("TlonMessageList")

        // From the start, so a list made while the keyboard is up (a chat's
        // first message, sent from an empty chat) knows it is there.
        OnCreate {
            KeyboardFrame.start()
        }

        // Diagnostics: watch what the list shows frame by frame, then read
        // what moved and which frames came late, as JSON.
        AsyncFunction("startProbe") {
            MessageListProbe.start()
        }.runOnQueue(.main)

        AsyncFunction("stopProbe") { () -> String in
            MessageListProbe.stop()
        }.runOnQueue(.main)

        View(TlonMessageListView.self) {
            Events(
                "onStartReached",
                "onEndReached",
                "onVisibleRowsChange",
                "onPressRow",
                "onPressCard",
                "onPressControl",
                "onLongPressRow",
                "onMenuSelect",
                "onScrubVoiceMemo",
                "onLayoutReport"
            )

            // Rows arrive as one JSON string: decoding it is far cheaper than
            // converting thousands of nested records field by field.
            Prop("rowsJson") { (view, json: String) in
                view.setRowsJson(json)
            }

            Prop("avatarsJson") { (view, json: String) in
                view.setAvatarsJson(json)
            }

            // The type ramp and tokens, from the design system.
            Prop("styleJson") { (view, json: String) in
                view.setStyleJson(json)
            }

            Prop("theme") { (view, theme: MessageListThemeRecord) in
                view.theme = MessageListTheme(theme)
            }

            Prop("topInset") { (view, inset: Double) in
                view.topInset = CGFloat(inset)
            }

            Prop("bottomInset") { (view, inset: Double) in
                view.bottomInset = CGFloat(inset)
            }

            Prop("scrollEnabled") { (view, enabled: Bool) in
                view.setScrollEnabled(enabled)
            }

            Prop("rowTapsHandled") { (view, handled: Bool) in
                view.rowTapsHandled = handled
            }

            Prop("followsEnd") { (view, follows: Bool) in
                view.followsEnd = follows
            }

            Prop("fontScale") { (view, scale: Double) in
                view.fontScale = CGFloat(scale)
            }

            Prop("arrivals") { (view, arrivals: [MessageListArrivalRecord]) in
                view.arrivals = Dictionary(
                    arrivals.map { ($0.key, (delay: $0.delay / 1000, duration: $0.duration / 1000)) },
                    uniquingKeysWith: { first, _ in first }
                )
            }

            Prop("highlightKeys") { (view, keys: [String]) in
                view.setHighlightKeys(keys)
            }

            Prop("keyboardOpenedOffset") { (view, offset: Double?) in
                view.keyboardOpenedOffset = offset.map { CGFloat($0) }
            }

            Prop("voiceMemo") { (view, memo: MessageListVoiceMemoRecord?) in
                view.voiceMemo = memo.map {
                    VoiceMemoPlayback(src: $0.src, status: $0.status, played: CGFloat($0.played), time: $0.time)
                }
            }

            Prop("initialAnchor") { (view, anchor: MessageListAnchorRecord?) in
                view.initialAnchor = anchor.map {
                    MessageListAnchor(key: $0.key, centered: $0.position == "center")
                }
            }

            // Props land one at a time; rows, insets and the opening anchor are
            // applied together once they all have.
            OnViewDidUpdateProps { (view: TlonMessageListView) in
                view.commitProps()
            }

            // The held row's menu, built in JS; false when the row was let go.
            AsyncFunction("presentMenu") {
                (view: TlonMessageListView, key: String, menu: MessageListMenuRecord) -> Bool in
                view.menu.present(key: key, menu: menu)
            }.runOnQueue(.main)

            AsyncFunction("scrollToEnd") { (view: TlonMessageListView, animated: Bool) in
                view.scrollToEnd(animated: animated)
            }.runOnQueue(.main)

            // The newest messages are about to replace these: they leave
            // upwards and the newest rise in once they land.
            AsyncFunction("jumpToNewest") { (view: TlonMessageListView) in
                view.jumpToNewest()
            }.runOnQueue(.main)

            // A send from the composer: hold the rows still while it shrinks,
            // until the sent message lands (useComposerSendTransition).
            AsyncFunction("holdForSend") { (view: TlonMessageListView, hold: Bool) in
                view.holdForSend(hold)
            }.runOnQueue(.main)

            AsyncFunction("scrollToKey") {
                (view: TlonMessageListView, key: String, position: String, animated: Bool) -> Bool in
                view.scrollToKey(key, centered: position == "center", animated: animated)
            }.runOnQueue(.main)

            // Diagnostics: scrolls at a steady speed (points per second, negative
            // towards older messages) and resolves with frame timing.
            AsyncFunction("runScrollBenchmark") {
                (view: TlonMessageListView, speed: Double, durationMs: Double, promise: Promise) in
                view.runScrollBenchmark(speed: CGFloat(speed), duration: durationMs / 1000) {
                    promise.resolve($0)
                }
            }.runOnQueue(.main)
        }
    }
}

struct MessageListThemeRecord: Record {
    @Field var background: UIColor? = nil
    @Field var secondaryBackground: UIColor? = nil
    @Field var primaryText: UIColor? = nil
    @Field var secondaryText: UIColor? = nil
    @Field var tertiaryText: UIColor? = nil
    @Field var border: UIColor? = nil
    @Field var positiveActionText: UIColor? = nil
    @Field var positiveBackground: UIColor? = nil
    @Field var negativeActionText: UIColor? = nil
    @Field var activeBorder: UIColor? = nil
    @Field var positiveBorder: UIColor? = nil
    @Field var neutralUnreadDot: UIColor? = nil
    @Field var orange: UIColor? = nil
    @Field var orangeSoft: UIColor? = nil
}

/// A row's fade-in when it arrives, in milliseconds.
struct MessageListArrivalRecord: Record {
    @Field var key: String = ""
    @Field var delay: Double = 0
    @Field var duration: Double = 0
}

struct MessageListVoiceMemoRecord: Record {
    @Field var src: String = ""
    @Field var status: String?
    @Field var played: Double = 0
    @Field var time: String?
}

struct MessageListAnchorRecord: Record {
    @Field var key: String = ""
    @Field var position: String = "top"
}

struct MessageListAnchor: Equatable {
    let key: String
    let centered: Bool
}
