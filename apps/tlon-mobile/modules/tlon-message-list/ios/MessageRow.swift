import UIKit

// Mirrors NativeMessageRow in messageRows.ts.
struct MessageRow: Decodable {
    struct Author: Decodable {
        let name: String
        let time: String
    }

    struct Run: Decodable {
        let text: String
        let bold: Bool?
        let italic: Bool?
        let strike: Bool?
        let code: Bool?
        let link: String?
        let mention: String?
    }

    struct Block: Decodable {
        let type: String
        let runs: [Run]?
        let text: String?
        let label: String?
    }

    let key: String
    let hash: String
    let authorId: String
    let author: Author?
    let dayDivider: String?
    let unreadDivider: String?
    let startsBlock: Bool
    let blocks: [Block]
}

struct MessageListTheme {
    var background: UIColor = .systemBackground
    var text: UIColor = .label
    var secondaryText: UIColor = .secondaryLabel
    var border: UIColor = .separator
    var positive: UIColor = .systemGreen
    var positiveText: UIColor = .systemBackground
    var link: UIColor = .link
    var secondaryBackground: UIColor = .secondarySystemBackground

    init() {}

    init(_ record: MessageListThemeRecord) {
        if let value = record.background { background = value }
        if let value = record.text { text = value }
        if let value = record.secondaryText { secondaryText = value }
        if let value = record.border { border = value }
        if let value = record.positive { positive = value }
        if let value = record.positiveText { positiveText = value }
        if let value = record.link { link = value }
        if let value = record.secondaryBackground { secondaryBackground = value }
    }
}
