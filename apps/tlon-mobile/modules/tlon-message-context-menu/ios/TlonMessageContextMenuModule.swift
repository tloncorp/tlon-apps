import ExpoModulesCore

public class TlonMessageContextMenuModule: Module {
    public func definition() -> ModuleDefinition {
        Name("TlonMessageContextMenu")

        View(TlonMessageContextMenuView.self) {
            Events("onSelect")

            Prop("actions") { (view, actions: [TlonMessageMenuAction]) in
                view.actions = actions
            }

            Prop("reactions") { (view, reactions: [TlonMessageMenuReaction]) in
                view.reactions = reactions
            }

            Prop("moreReactionsToken") { (view, token: String?) in
                view.moreReactionsToken = token
            }

            Prop("presentationKey") { (view, key: String) in
                view.presentationKey = key
            }

            Prop("alignment") { (view, alignment: String?) in
                view.alignment = alignment == "trailing" ? .trailing : .leading
            }

            Prop("previewBackgroundColor") { (view, color: UIColor?) in
                view.previewBackgroundColor = color ?? .secondarySystemBackground
            }

            Prop("menuBackgroundColor") { (view, color: UIColor?) in
                view.menuColors.background = color ?? .secondarySystemBackground
            }

            Prop("menuForegroundColor") { (view, color: UIColor?) in
                view.menuColors.foreground = color ?? .label
            }

            Prop("menuDestructiveColor") { (view, color: UIColor?) in
                view.menuColors.destructive = color ?? .systemRed
            }
        }
    }
}

// Public, with the presentation view, so the native message list can show
// the same menu from its own rows.
public struct TlonMessageMenuAction: Record {
    public init() {}
    @Field public var id: String = ""
    @Field public var title: String = ""
    @Field public var systemImage: String? = nil
    @Field public var destructive: Bool = false
    @Field public var token: String = ""
}

public struct TlonMessageMenuReaction: Record {
    public init() {}
    @Field public var value: String = ""
    @Field public var selected: Bool = false
    @Field public var token: String = ""
}

public struct TlonMessageMenuColors {
    public var background: UIColor = .secondarySystemBackground
    public var foreground: UIColor = .label
    public var destructive: UIColor = .systemRed

    public init() {}

    public init(background: UIColor, foreground: UIColor, destructive: UIColor) {
        self.background = background
        self.foreground = foreground
        self.destructive = destructive
    }

    // Derived from the foreground so they stay visible on any theme's surface.
    var separator: UIColor { foreground.withAlphaComponent(0.14) }
    var highlight: UIColor { foreground.withAlphaComponent(0.12) }
    var selection: UIColor { foreground.withAlphaComponent(0.14) }
}

public enum TlonMessageMenuAlignment {
    case leading
    case trailing
}

public enum TlonMessageMenuSelection {
    case action(id: String, token: String)
    case reaction(value: String, token: String)
    case moreReactions(token: String)

    public var eventPayload: [String: String] {
        switch self {
        case let .action(id, token):
            ["kind": "action", "value": id, "token": token]
        case let .reaction(value, token):
            ["kind": "reaction", "value": value, "token": token]
        case let .moreReactions(token):
            ["kind": "moreReactions", "value": "", "token": token]
        }
    }
}
