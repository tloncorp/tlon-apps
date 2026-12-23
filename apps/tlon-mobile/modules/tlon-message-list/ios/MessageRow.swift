import UIKit

// Mirrors NativeMessageRow in messageRows.ts.
struct MessageRow: Decodable {
    struct Author: Decodable {
        struct Bot: Decodable {
            let text: String
            let offline: Bool
        }

        let name: String
        let time: String
        let edited: Bool?
        /// A bot's badge (BotBadge).
        let bot: Bot?
    }

    struct Notice: Decodable {
        let label: String
        let action: String?
    }

    struct Reaction: Decodable {
        /// What a press sends: the stored value, maybe a legacy shortcode.
        let value: String
        /// What is drawn.
        let emoji: String
        let count: Int
        let mine: Bool?
    }

    struct Summary: Decodable {
        struct Replies: Decodable {
            let label: String
            let time: String
            let contactIds: [String]
            /// "notify" or "quiet" while the thread has unread replies.
            let unread: String?
        }

        let replies: Replies?
        let edited: Bool?
        let failed: String?
    }

    struct Run: Decodable {
        let text: String
        let bold: Bool?
        let italic: Bool?
        let strike: Bool?
        let code: Bool?
        let link: String?
        let mention: String?
        /// Syntax colour, for code runs.
        let color: String?
        /// In $tertiaryText.
        let quiet: Bool?
        /// A group mention: pressing it opens the group.
        let groupMention: Bool?
    }

    /// A list level: its own line, then its items.
    final class List: Decodable {
        struct Item: Decodable {
            let marker: String?
            let list: List
        }

        let runs: [Run]?
        let items: [Item]
    }

    struct Block: Decodable {
        let type: String
        let runs: [Run]?
        let label: String?
        let level: Int?
        let text: String?
        let list: List?
        let src: String?
        let width: CGFloat?
        let height: CGFloat?
        // Links.
        let domain: String?
        let valid: Bool?
        /// What a press opens, as "<kind><US><value>" (NativeRowPress).
        let press: String?
        let siteName: String?
        let title: String?
        let description: String?
        let image: String?
        // Files.
        let name: String?
        let size: String?
        let ext: String?
        let uploading: Bool?
        /// A hosted block's key: React draws it, the row keeps its space.
        let key: String?
        // Code: which of the message's code blocks this is, and whether its
        // Copy reads "Copied".
        let index: Int?
        let copied: Bool?
        // Voice memos and videos.
        let duration: String?
        /// A voice memo's length in seconds, where known.
        let seconds: CGFloat?
        let waveform: [CGFloat]?
        let transcription: String?
        let poster: String?
        // Tables: each row's cells, the header first, and each column's
        // alignment.
        let cells: [[[Run]]]?
        let align: [String?]?
        // Bot cards.
        let node: CardNode?
        let retry: CardRetry?
        // References.
        let header: ReferenceHeader?
        let content: ReferenceContent?
        let skeleton: ReferenceSkeleton?
    }

    struct CardRetry: Decodable {
        let pending: Bool
        let button: CardNode
    }

    /// Text in a bot card (NativeCardText): resolved style and colour.
    struct CardText: Decodable {
        let text: String
        let style: MessageListStyle.TextStyle
        let color: String
        let align: String?
        let maxLines: Int?
        let pushOut: Bool?
    }

    /// A bot card's description (NativeCardNode); fields by kind.
    final class CardNode: Decodable {
        struct Icon: Decodable {
            let name: String
            let color: String
        }

        struct FooterLine: Decodable {
            let inset: CGFloat
            let paddingTop: CGFloat
            let border: String
        }

        let kind: String
        let text: CardText?
        let flex: CGFloat?
        let marginTop: CGFloat?
        let marginLeft: CGFloat?
        // Kickers and status.
        let icon: Icon?
        let status: CardText?
        // Result lines, cards and buttons.
        let background: String?
        let iconColor: String?
        // Rows and columns.
        let gap: CGFloat?
        let footerLine: FooterLine?
        let alignItems: String?
        let justifyContent: String?
        let wrap: Bool?
        let fullWidth: Bool?
        let children: [CardNode]?
        // Cards.
        let radius: CGFloat?
        let paddingTop: CGFloat?
        let paddingX: CGFloat?
        let paddingBottom: CGFloat?
        let border: String?
        let child: CardNode?
        // Dividers.
        let color: String?
        // Links and buttons.
        let id: String?
        let chevron: Bool?
        let opacity: CGFloat?
        let disabled: Bool?
        let borderWidth: CGFloat?
        let height: CGFloat?
        let fill: String?
        let alignSelf: String?
        // Choices.
        let grouped: Bool?
        let options: [ChoiceOption]?
        /// A questionnaire's submit button.
        let submit: CardNode?
        // Service menus.
        let rows: [MenuRow]?
        /// A button's action, or the menu's services, still loading.
        let loading: Bool?
        let buttons: [CardNode]?
        let minHeight: CGFloat?
        /// The press a button makes, when not "button:<id>".
        let tap: String?
        // List items.
        let subtitle: CardText?
        let iconBackground: String?
        let inset: CGFloat?
        let first: Bool?
        // Person and group rows.
        let avatar: CardAvatar?
        let name: CardText?
        let handle: CardText?
        let compact: Bool?
        // Parts not drawn natively yet.
        let label: String?
    }

    /// NativeChoiceOption.
    struct ChoiceOption: Decodable {
        struct Icon: Decodable {
            let name: String
            let color: String
            let background: String
        }

        struct Border: Decodable {
            let color: String
            let width: CGFloat
        }

        struct Mark: Decodable {
            let selected: Bool
            let fill: String
            let border: String
            let check: String
            let radius: CGFloat
        }

        let id: String
        let tap: String
        let label: CardText
        let description: CardText?
        let icon: Icon?
        let cardBorder: Border?
        let background: String
        let mark: Mark?
        let plus: String?
        let check: String?
        let divider: Bool
        let opacity: CGFloat
        let disabled: Bool
    }

    /// NativeMenuRow.
    struct MenuRow: Decodable {
        struct Logo: Decodable {
            let url: String?
            let svg: String?
            let image: String?
            let letter: CardText?
            let background: String
            let border: String
            let radius: CGFloat
        }

        struct Pill: Decodable {
            let text: CardText
            let background: String
        }

        let tap: String
        let minHeight: CGFloat
        let paddingY: CGFloat
        let background: String
        let divider: String?
        let opacity: CGFloat
        let logo: Logo?
        let label: CardText
        let subtitle: CardText?
        let mark: ChoiceOption.Mark?
        let pill: Pill?
        let chevron: String?
    }

    /// NativeCardAvatar.
    struct CardAvatar: Decodable {
        let size: CGFloat
        let radius: CGFloat
        let background: String
        let image: String?
        let sigil: String?
        let letter: CardText?
    }

    struct ReferenceHeader: Decodable {
        let label: String
        let icon: String
    }

    /// NativeReferenceSkeleton.
    struct ReferenceSkeleton: Decodable {
        let message: String
        let error: Bool?
    }

    /// What a reference shows under its header (NativeReferenceContent).
    struct ReferenceContent: Decodable {
        let kind: String
        // Posts, notebook posts and notes.
        let authorId: String?
        let author: String?
        let blocks: [Block]?
        let title: String?
        let text: String?
        // List items.
        let icon: GroupIcon?
        let subtitle: String?
    }

    /// NativeGroupIcon.
    struct GroupIcon: Decodable {
        struct Fallback: Decodable {
            let kind: String
            let contactIds: [String]?
            let text: String?
            let background: String?
            let color: String?
        }

        let image: String?
        let fallback: Fallback
    }

    let key: String
    let hash: String
    let authorId: String
    let author: Author?
    let dayDivider: String?
    let unreadDivider: String?
    let startsBlock: Bool
    let notice: Notice?
    /// Holding it opens no menu.
    let noMenu: Bool?
    let blocks: [Block]
    let reactions: [Reaction]?
    let summary: Summary?
    let delivery: String?
    let feedback: Feedback?
    /// Drawn by React (an activity row): the row only keeps its space.
    let hosted: Bool?

    /// NativeFeedback: the controls under a reply from the user's own bot.
    struct Feedback: Decodable {
        let lens: Bool
        let rate: Bool
        let rating: String?
    }
}

/// Decodes the list's rows from JSON, one row to a line, reusing the rows
/// whose line is unchanged: a message, a reaction or an edit changes one row
/// of the hundreds a conversation has loaded.
struct MessageRowDecoder {
    private var rowsByLine: [Data: MessageRow] = [:]

    mutating func decode(_ json: String) throws -> [MessageRow] {
        let decoder = JSONDecoder()
        var rows: [MessageRow] = []
        // Built again each time, so only the latest text is kept.
        var byLine: [Data: MessageRow] = [:]
        for line in Self.lines(of: Data(json.utf8)) {
            let row = try rowsByLine[line] ?? decoder.decode(MessageRow.self, from: line)
            rows.append(row)
            byLine[line] = row
        }
        rowsByLine = byLine
        return rows
    }

    /// With memchr, because Data's own split goes byte by byte and takes as
    /// long as everything else an update of one row does.
    private static func lines(of data: Data) -> [Data] {
        data.withUnsafeBytes { bytes in
            guard let base = bytes.baseAddress else { return [] }
            var lines: [Data] = []
            var start = 0
            while start < bytes.count {
                let lineBreak = memchr(base + start, Int32(UInt8(ascii: "\n")), bytes.count - start)
                let end = lineBreak.map { UnsafeRawPointer($0) - base } ?? bytes.count
                lines.append(data[start..<end])
                start = end + 1
            }
            return lines
        }
    }
}

// Mirrors NativeAvatar in messageRows.ts.
struct MessageAvatar: Decodable, Equatable {
    let background: String
    let sigil: String?
    let smallSigil: String?
    let image: String?
}

/// The type ramp and tokens from the design system, as NativeMessageList.ios.tsx
/// sends them.
struct MessageListStyle: Decodable {
    struct TextStyle: Decodable {
        let fontSize: CGFloat
        let lineHeight: CGFloat
        let letterSpacing: CGFloat
        let fontWeight: String
        let fontFamily: String?
        let trimTop: CGFloat
        let trimBottom: CGFloat
    }

    struct Space: Decodable {
        let xxs: CGFloat
        let xs: CGFloat
        let s: CGFloat
        let m: CGFloat
        let l: CGFloat
        let xl: CGFloat
        let xxxxl: CGFloat
    }

    struct Radius: Decodable {
        let xxs: CGFloat
        let xs: CGFloat
        let s: CGFloat
        let m: CGFloat
        let l: CGFloat
        let xl: CGFloat
        let xxl: CGFloat
    }

    let body: TextStyle
    /// SizableText at its default size (an image's load-failure label).
    let sizableText: TextStyle
    /// A Badge's text (a bot's badge).
    let badgeText: TextStyle
    let unreadDotSize: CGFloat
    let labelS: TextStyle
    let labelM: TextStyle
    let labelL: TextStyle
    let labelXl: TextStyle
    let label2xl: TextStyle
    let label3xl: TextStyle
    let monoM: TextStyle
    let emojiL: TextStyle
    let space: Space
    let radius: Radius
    let avatarSize: CGFloat
    let smallAvatarSize: CGFloat
    let reactionHeight: CGFloat
    let emojiFontSize: CGFloat
    let emojiLineHeight: CGFloat
    let buttonHeight: CGFloat
    let iconSize: CGFloat
    let refMaxWidth: CGFloat
    let imageMaxWindowHeightFraction: CGFloat
    /// FilePreview's file icon.
    let fileIconUri: String?
    /// The $mediaScrim colour, under badges on media.
    let mediaScrim: String
}

/// Colours named as in the Tamagui theme.
struct MessageListTheme {
    var background: UIColor = .systemBackground
    var secondaryBackground: UIColor = .secondarySystemBackground
    var primaryText: UIColor = .label
    var secondaryText: UIColor = .secondaryLabel
    var tertiaryText: UIColor = .tertiaryLabel
    var border: UIColor = .separator
    var positiveActionText: UIColor = .link
    var positiveBackground: UIColor = .secondarySystemBackground
    var negativeActionText: UIColor = .systemRed
    var activeBorder: UIColor = .systemFill
    var positiveBorder: UIColor = .systemFill
    var neutralUnreadDot: UIColor = .tertiaryLabel
    var orange: UIColor = .systemOrange
    var orangeSoft: UIColor = .secondarySystemBackground

    init() {}

    init(_ record: MessageListThemeRecord) {
        if let value = record.background { background = value }
        if let value = record.secondaryBackground { secondaryBackground = value }
        if let value = record.primaryText { primaryText = value }
        if let value = record.secondaryText { secondaryText = value }
        if let value = record.tertiaryText { tertiaryText = value }
        if let value = record.border { border = value }
        if let value = record.positiveActionText { positiveActionText = value }
        if let value = record.positiveBackground { positiveBackground = value }
        if let value = record.negativeActionText { negativeActionText = value }
        if let value = record.activeBorder { activeBorder = value }
        if let value = record.positiveBorder { positiveBorder = value }
        if let value = record.neutralUnreadDot { neutralUnreadDot = value }
        if let value = record.orange { orange = value }
        if let value = record.orangeSoft { orangeSoft = value }
    }
}

extension UIColor {
    /// Parses the colour strings JS sends: `#rgb`, `#rrggbb`, `#rrggbbaa`,
    /// `rgb()`/`rgba()`, `hsl()`/`hsla()`, `black` and `white`.
    convenience init?(cssString value: String) {
        let string = value.trimmingCharacters(in: .whitespaces).lowercased()
        if string.hasPrefix("#") {
            var hex = String(string.dropFirst())
            if hex.count == 3 {
                hex = hex.map { "\($0)\($0)" }.joined()
            }
            guard hex.count == 6 || hex.count == 8, let number = UInt64(hex, radix: 16) else { return nil }
            let hasAlpha = hex.count == 8
            let r = CGFloat((number >> (hasAlpha ? 24 : 16)) & 0xFF) / 255
            let g = CGFloat((number >> (hasAlpha ? 16 : 8)) & 0xFF) / 255
            let b = CGFloat((number >> (hasAlpha ? 8 : 0)) & 0xFF) / 255
            let a = hasAlpha ? CGFloat(number & 0xFF) / 255 : 1
            self.init(red: r, green: g, blue: b, alpha: a)
            return
        }
        guard let open = string.firstIndex(of: "("), string.hasSuffix(")") else {
            switch string {
            case "black": self.init(white: 0, alpha: 1)
            case "white": self.init(white: 1, alpha: 1)
            default: return nil
            }
            return
        }
        let name = string[..<open]
        let parts = string[string.index(after: open) ..< string.index(before: string.endIndex)]
            .split(whereSeparator: { $0 == "," || $0 == " " || $0 == "/" })
            .map { $0.trimmingCharacters(in: .whitespaces) }
            .filter { !$0.isEmpty }
        func number(_ index: Int, scale: CGFloat) -> CGFloat? {
            guard index < parts.count else { return nil }
            let part = parts[index]
            if part.hasSuffix("%") {
                return Double(part.dropLast()).map { CGFloat($0) / 100 }
            }
            return Double(part).map { CGFloat($0) / scale }
        }
        let alpha = number(3, scale: 1) ?? 1
        if name.hasPrefix("rgb") {
            guard let r = number(0, scale: 255), let g = number(1, scale: 255), let b = number(2, scale: 255) else {
                return nil
            }
            self.init(red: r, green: g, blue: b, alpha: alpha)
        } else if name.hasPrefix("hsl") {
            guard let h = number(0, scale: 360), let s = number(1, scale: 100), let l = number(2, scale: 100) else {
                return nil
            }
            // HSL to RGB, as CSS defines it.
            let c = (1 - abs(2 * l - 1)) * s
            let hp = (h * 6).truncatingRemainder(dividingBy: 6)
            let x = c * (1 - abs(hp.truncatingRemainder(dividingBy: 2) - 1))
            let (r1, g1, b1): (CGFloat, CGFloat, CGFloat)
            switch hp {
            case 0 ..< 1: (r1, g1, b1) = (c, x, 0)
            case 1 ..< 2: (r1, g1, b1) = (x, c, 0)
            case 2 ..< 3: (r1, g1, b1) = (0, c, x)
            case 3 ..< 4: (r1, g1, b1) = (0, x, c)
            case 4 ..< 5: (r1, g1, b1) = (x, 0, c)
            default: (r1, g1, b1) = (c, 0, x)
            }
            let m = l - c / 2
            self.init(red: r1 + m, green: g1 + m, blue: b1 + m, alpha: alpha)
        } else {
            return nil
        }
    }
}

/// How the voice memo being played is going (NativeVoiceMemoPlayback).
struct VoiceMemoPlayback: Equatable {
    let src: String
    /// "playing", "paused", "loading", or nil before it has loaded.
    let status: String?
    /// How much has played, from 0 to 1.
    let played: CGFloat
    /// The time played so far, shown in place of the length once loaded.
    let time: String?
}
