import ExpoModulesCore

public class TlonMessageListModule: Module {
    public func definition() -> ModuleDefinition {
        Name("TlonMessageList")

        View(TlonMessageListView.self) {
            Events(
                "onStartReached",
                "onEndReached",
                "onVisibleRowsChange",
                "onPressRow",
                "onLayoutReport"
            )

            // Rows arrive as one JSON string: decoding it is far cheaper than
            // converting thousands of nested records field by field.
            Prop("rowsJson") { (view, json: String) in
                view.setRowsJson(json)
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

            AsyncFunction("scrollToEnd") { (view: TlonMessageListView, animated: Bool) in
                view.scrollToEnd(animated: animated)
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
    @Field var text: UIColor? = nil
    @Field var secondaryText: UIColor? = nil
    @Field var border: UIColor? = nil
    @Field var positive: UIColor? = nil
    @Field var positiveText: UIColor? = nil
    @Field var link: UIColor? = nil
    @Field var secondaryBackground: UIColor? = nil
}

struct MessageListAnchorRecord: Record {
    @Field var key: String = ""
    @Field var position: String = "top"
}

struct MessageListAnchor: Equatable {
    let key: String
    let centered: Bool
}
