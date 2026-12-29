import UIKit

/// A row's boxes, laid out the way Yoga lays out the React row it replaces
/// (Scroller's ScrollerItem, ChatMessage, ChannelDivider, CodeBlock,
/// PostErrorMessage): positions are kept unrounded and relative to the parent,
/// and only rounded to the pixel grid when the row is placed, as Yoga's
/// roundLayoutResultsToPixelGrid does. The height is exact, so the list never
/// guesses a row's height and corrects it later.
/// How a tap target looks while held, and how far around it a touch counts.
struct TapStyle {
    enum Press {
        case none
        /// Pressable's pressStyle (0.5) or a Button's (0.7).
        case opacity(CGFloat)
        /// A background drawn behind it while held.
        case fill(UIColor, radius: CGFloat)
    }

    var press: Press = .opacity(0.5)
    /// hitSlop: extra room around the frame that still counts as a touch.
    var slop: UIEdgeInsets = .zero
}

final class RowNode {
    enum Content {
        case none
        case text(RNText, inset: CGPoint = .zero)
        case box(fill: UIColor?, radius: CGFloat, border: UIColor? = nil, borderWidth: CGFloat = 0, clips: Bool = false)
        case bottomBorder(UIColor)
        case avatar(authorId: String, radius: CGFloat, small: Bool = false)
        /// Shown as layers under the row's drawing, as expo-image shows them.
        case image(src: String, radius: CGFloat, cover: Bool = false)
        /// Waveform candles, in the node's own unrounded coordinates (a Skia
        /// canvas draws them, not Yoga); those before `played` in its colour.
        case candles([CGRect], UIColor, played: CGFloat = 0, playedColor: UIColor = .clear)
        /// A border drawn inside the frame, as a View's borderWidth is.
        case ring(UIColor, width: CGFloat, radius: CGFloat)
        case icon(MessageIcon, UIColor)
        /// A view that scrolls sideways over `contentWidth`; its children are
        /// placed in it.
        case scroller(contentWidth: CGFloat)
        /// A 1pt line along the top, as a View's borderTopWidth draws it.
        case topBorder(UIColor)
        /// A sigil, from its SVG, centred in the frame as SigilAvatar centres it.
        case sigil(String)
        /// LoadingSpinner (tamagui's Spinner, small): the system's activity
        /// indicator, shown as a view in MessageListCell, centred in the frame.
        case spinner
        /// What an Image's `fallback` shows: its subtree is drawn only once
        /// the image at this source has failed to load.
        case fallback(String)
        /// Space kept for React content the list hosts here, by its key.
        case hosted(String)
        /// Clear at the top to this colour at the bottom, over content that is
        /// cut off there.
        case fade(UIColor)
        /// Draws nothing: names its frame for accessibility, as a React
        /// view's testID does (ChatMessageDeliveryStatus).
        case marker(String)
        /// Something to tap, named by `id`; its subtree is drawn at `opacity`
        /// as one group, as a View's opacity composites it.
        case tap(String, opacity: CGFloat, style: TapStyle = TapStyle())
    }

    var x: CGFloat
    var y: CGFloat
    var width: CGFloat
    var height: CGFloat
    let content: Content
    var children: [RowNode]

    /// Rounded to the pixel grid as a Text is, though it is not one: a box
    /// standing for a text's frame.
    var roundsAsText = false

    var isText: Bool {
        if roundsAsText { return true }
        if case .text = content { return true }
        return false
    }

    init(
        x: CGFloat = 0,
        y: CGFloat = 0,
        width: CGFloat,
        height: CGFloat,
        content: Content = .none,
        children: [RowNode] = []
    ) {
        self.x = x
        self.y = y
        self.width = width
        self.height = height
        self.content = content
        self.children = children
    }
}

/// A measured row: its unrounded height, and the boxes to round once the row's
/// place in the list is known.
struct MessageRowLayout {
    let height: CGFloat
    let root: RowNode
    /// The message's own box, below any divider: what a highlight fills.
    var messageFrame: CGRect?
    /// Where hosted blocks go, in the row, by key.
    var hostedY: [String: CGFloat] = [:]
}

/// One thing to draw, at its rounded frame in the row's coordinates.
struct RowDrawItem {
    let frame: CGRect
    let content: RowNode.Content
    let clip: RowClip?
    /// Which of the row's scrollers this is drawn in, if any.
    var scroller: Int?
    /// The tap target this belongs to, drawn as one group at its opacity.
    var group: Int?
    var groupOpacity: CGFloat = 1
    /// Drawn only once this image source has failed to load.
    var unlessLoaded: String?
}

/// What a box with `overflow: hidden` clips its children to: its inside, with
/// its corners rounded by its radius less its border.
struct RowClip {
    let rect: CGRect
    let radius: CGFloat

    var path: CGPath {
        circularRoundedRect(rect, radius: radius)
    }

    /// This box's clip inside another's. One that is cut off by the outer box
    /// loses its corners, as it no longer ends at them.
    func inside(_ outer: RowClip?) -> RowClip {
        // Pixel-rounded edges that meet can differ in their last digits.
        guard let outer, !outer.rect.insetBy(dx: -0.01, dy: -0.01).contains(rect) else { return self }
        let shared = rect.intersection(outer.rect)
        return RowClip(rect: shared.isNull ? .zero : shared, radius: 0)
    }
}

final class MessageRowMeasurer {
    var theme = MessageListTheme() {
        didSet { forgetAll() }
    }

    var style: MessageListStyle? {
        didSet { forgetAll() }
    }

    private struct CacheEntry {
        let hash: String
        let width: CGFloat
        let layout: MessageRowLayout
    }

    private var cache: [String: CacheEntry] = [:]
    let scale = UIScreen.main.scale

    var images: MessageImageFacts?
    /// The window's size: an image may take up to a share of its height.
    var windowSize: CGSize = UIScreen.main.bounds.size {
        didSet {
            if windowSize != oldValue { forgetAll() }
        }
    }

    /// Counts the times measured rows were thrown away, so rows a copy
    /// measured from an earlier state are not kept.
    private var generation = 0
    /// The generation of the measurer this was copied from.
    private var copiedAt = -1

    private func forgetAll() {
        cache.removeAll()
        generation += 1
    }

    /// Rows laid out with a guessed image size, by image source.
    private var rowsAwaitingImage: [String: Set<String>] = [:]
    /// The heights of rows' React content.
    private var slotHeights: [String: CGFloat] = [:]

    /// Lays out again a row whose React content resized; false when its
    /// height is unchanged.
    func setSlotHeight(_ height: CGFloat, for key: String) -> Bool {
        guard slotHeights[key] != height else { return false }
        slotHeights[key] = height
        cache.removeValue(forKey: key)
        generation += 1
        return true
    }

    /// The heights of hosted blocks, by key, and the rows showing them.
    private var hostedHeights: [String: CGFloat] = [:]
    private var rowsWithHosted: [String: String] = [:]

    /// Lays out again the row showing a hosted block that resized; false when
    /// its height is unchanged.
    func setHostedHeight(_ height: CGFloat, for key: String) -> Bool {
        guard hostedHeights[key] != height else { return false }
        hostedHeights[key] = height
        if let row = rowsWithHosted[key] {
            cache.removeValue(forKey: row)
        }
        generation += 1
        return true
    }

    /// Rows showing an image, by source: laid out again if it fails to load
    /// or loads after failing.
    private var rowsWithImage: [String: Set<String>] = [:]

    /// The voice memo being played or last played, drawn with its progress.
    private(set) var voiceMemo: VoiceMemoPlayback?
    /// Voice memos whose transcription "See more" has opened, by source.
    private var expandedTranscriptions: Set<String> = []
    /// Rows showing a voice memo, by source.
    private var rowsWithVoiceMemo: [String: Set<String>] = [:]

    /// Lays out again the rows showing the memo that was playing and the one
    /// now playing.
    func setVoiceMemo(_ playback: VoiceMemoPlayback?) {
        guard playback != voiceMemo else { return }
        for src in Set([voiceMemo?.src, playback?.src].compactMap { $0 }) {
            forgetVoiceMemoRows(src)
        }
        voiceMemo = playback
        generation += 1
    }

    /// Shows a voice memo's whole transcription, as "See more" does.
    func expandTranscription(_ src: String) {
        guard expandedTranscriptions.insert(src).inserted else { return }
        forgetVoiceMemoRows(src)
        generation += 1
    }

    private func forgetVoiceMemoRows(_ src: String) {
        for key in rowsWithVoiceMemo[src] ?? [] {
            cache.removeValue(forKey: key)
        }
    }
    private var measuringKey = ""

    /// Lays out again the rows that guessed this image's size.
    func imageSizeArrived(_ src: String) {
        for key in rowsAwaitingImage.removeValue(forKey: src) ?? [] {
            cache.removeValue(forKey: key)
        }
        generation += 1
    }

    /// Lays out again the rows showing an image that failed to load, which
    /// its fallback sizes, or that loaded after failing.
    func imageFallbackChanged(_ src: String) {
        rowsAwaitingImage.removeValue(forKey: src)
        for key in rowsWithImage.removeValue(forKey: src) ?? [] {
            cache.removeValue(forKey: key)
        }
        generation += 1
    }

    /// The rows not yet measured at this width.
    func unmeasured(_ rows: [MessageRow], width: CGFloat) -> [MessageRow] {
        rows.filter { row in
            guard let entry = cache[row.key] else { return true }
            return entry.hash != row.hash || entry.width != width
        }
    }

    /// A measurer to lay out rows on another thread, from this one's state
    /// as it is now. Made on the main thread; it shares nothing this one
    /// changes.
    func copy() -> MessageRowMeasurer {
        let copy = MessageRowMeasurer()
        copy.theme = theme
        copy.style = style
        copy.windowSize = windowSize
        copy.slotHeights = slotHeights
        copy.hostedHeights = hostedHeights
        copy.voiceMemo = voiceMemo
        copy.expandedTranscriptions = expandedTranscriptions
        copy.images = images?.frozen()
        copy.copiedAt = generation
        return copy
    }

    /// Keeps the rows a copy measured, unless something they were measured
    /// from has changed since it was made. False when they are thrown away.
    @discardableResult
    func adopt(_ copy: MessageRowMeasurer) -> Bool {
        guard copy.copiedAt == generation else { return false }
        cache.merge(copy.cache) { _, measured in measured }
        rowsWithImage.merge(copy.rowsWithImage) { $0.union($1) }
        rowsWithVoiceMemo.merge(copy.rowsWithVoiceMemo) { $0.union($1) }
        rowsWithHosted.merge(copy.rowsWithHosted) { $1 }
        rowsAwaitingImage.merge(copy.rowsAwaitingImage) { $0.union($1) }
        // Asking the store notes the size as wanted, so it reports the image
        // when it loads; one that loaded since the copy was made lays its
        // rows out again now.
        for src in copy.rowsAwaitingImage.keys where images?.pixelSize(src) != nil {
            imageSizeArrived(src)
        }
        return true
    }

    func layout(for row: MessageRow, width: CGFloat) -> MessageRowLayout {
        if let entry = cache[row.key], entry.hash == row.hash, entry.width == width {
            return entry.layout
        }
        measuringKey = row.key
        let layout = measure(row, width: width)
        cache[row.key] = CacheEntry(hash: row.hash, width: width, layout: layout)
        return layout
    }

    func retainOnly(_ keys: Set<String>) {
        if cache.count > keys.count * 2 + 200 {
            cache = cache.filter { keys.contains($0.key) }
            rowsWithImage = rowsWithImage.compactMapValues { rows in
                let kept = rows.intersection(keys)
                return kept.isEmpty ? nil : kept
            }
            rowsWithVoiceMemo = rowsWithVoiceMemo.compactMapValues { rows in
                let kept = rows.intersection(keys)
                return kept.isEmpty ? nil : kept
            }
        }
    }

    // MARK: - Building the boxes

    private func measure(_ row: MessageRow, width listWidth: CGFloat) -> MessageRowLayout {
        guard let style else {
            return MessageRowLayout(height: 0, root: RowNode(width: listWidth, height: 0))
        }
        if row.hosted == true {
            let height = slotHeights[row.key] ?? 0
            return MessageRowLayout(height: height, root: RowNode(width: listWidth, height: height))
        }
        let space = style.space
        // The list's content has $m of padding on each side.
        let width = max(0, listWidth - space.m * 2)
        var children: [RowNode] = []
        var y: CGFloat = 0

        func stack(_ node: RowNode) {
            node.y = y
            y += node.height
            children.append(node)
        }

        if row.startsBlock {
            stack(RowNode(width: width, height: space.m))
        }
        if let label = row.unreadDivider ?? row.dayDivider {
            stack(divider(label, isUnread: row.unreadDivider != nil, width: width, style: style))
            stack(RowNode(width: width, height: space.m))
        }
        var messageFrame: CGRect?
        if let notice = row.notice {
            stack(self.notice(notice, width: width, style: style))
        } else {
            let message = message(row, width: width, style: style)
            messageFrame = CGRect(x: space.m, y: y, width: width, height: message.height)
            stack(message)
        }

        let root = RowNode(x: space.m, width: width, height: y, children: children)
        var layout = MessageRowLayout(height: y, root: root, messageFrame: messageFrame)
        func findHosted(_ node: RowNode, top: CGFloat) {
            let y = top + node.y
            if case let .hosted(key) = node.content {
                layout.hostedY[key] = y
            }
            node.children.forEach { findHosted($0, top: y) }
        }
        findHosted(root, top: 0)
        return layout
    }

    /// ChannelDivider: a centred pill in a row with $l above and below.
    private func divider(_ label: String, isUnread: Bool, width: CGFloat, style: MessageListStyle) -> RowNode {
        let space = style.space
        let textStyle = style.labelM
        let text = RNText(
            NSAttributedString(
                string: label,
                attributes: textStyle.attributes(color: isUnread ? theme.background : theme.secondaryText)
            ),
            maxWidth: max(0, width - space.m * 2),
            scale: scale
        )
        let pillWidth = text.size.width + space.m * 2
        let pillHeight = space.s * 2 + trimmedHeight(text, textStyle)
        let pill = RowNode(
            x: (width - pillWidth) / 2,
            y: space.l,
            width: pillWidth,
            height: pillHeight,
            content: .box(fill: isUnread ? theme.positiveActionText : theme.border, radius: style.radius.xxl),
            children: [trimmed(text, style: textStyle, x: space.m, y: space.s)]
        )
        return RowNode(width: width, height: space.l * 2 + pillHeight, children: [pill])
    }

    /// StaticChatMessage: the author row, then the content indented by $4xl.
    private func message(_ row: MessageRow, width: CGFloat, style: MessageListStyle) -> RowNode {
        let space = style.space
        cardIndex = 0
        var children: [RowNode] = []
        var y: CGFloat = 0
        if let author = row.author {
            let authorRow = authorRow(
                author,
                authorId: row.authorId,
                deliveryFailed: row.summary?.failed != nil,
                width: width,
                style: style
            )
            children.append(authorRow)
            y = authorRow.height
        }
        let contentWidth = width - space.xxxxl
        var blocks: [RowNode] = []
        var blockY: CGFloat = 0
        for block in row.blocks {
            let node = self.block(block, width: contentWidth, style: style)
            node.y = blockY
            blockY += node.height
            blocks.append(node)
        }
        children.append(RowNode(
            y: y,
            width: width,
            height: blockY,
            children: [RowNode(x: space.xxxxl, width: contentWidth, height: blockY, children: blocks)]
        ))
        y += blockY
        if let reactions = row.reactions, !reactions.isEmpty {
            let node = reactionsRow(reactions, width: width, style: style)
            node.y = y
            y += node.height
            children.append(node)
        }
        if let summary = row.summary {
            let node = summaryRow(summary, width: width, style: style)
            node.y = y
            y += node.height
            children.append(node)
        }
        if let feedback = row.feedback {
            let node = feedbackRow(feedback, style: style)
            node.y = y
            y += node.height
            children.append(node)
        }
        if let delivery = row.delivery {
            // Absolutely placed at the top right, over everything else.
            children.append(deliveryStatus(delivery, width: width, style: style))
        }
        return RowNode(width: width, height: y, children: children)
    }

    /// BotFeedbackRow, standalone on mobile: under everything else, $4xl in,
    /// 24pt buttons $s apart with $m below; a vote sits on a green square.
    private func feedbackRow(_ feedback: MessageRow.Feedback, style: MessageListStyle) -> RowNode {
        let space = style.space
        var buttons: [RowNode] = []
        if feedback.lens {
            buttons.append(RowNode(
                width: 24,
                height: 24,
                content: .tap("row:feedback:lens", opacity: 1, style: feedbackTap(selected: false, style: style)),
                children: [RowNode(x: 2, y: 2, width: 20, height: 20, content: .icon(.named("InfoCircle"), theme.tertiaryText))]
            ))
        }
        if feedback.rate {
            for (rating, icon) in [("up", "ThumbsUp"), ("down", "ThumbsDown")] {
                let selected = feedback.rating == rating
                buttons.append(RowNode(
                    width: 24,
                    height: 24,
                    content: .tap("row:feedback:\(rating)", opacity: 1, style: feedbackTap(selected: selected, style: style)),
                    children: [RowNode(
                        width: 24,
                        height: 24,
                        content: .box(fill: selected ? theme.positiveBackground : nil, radius: style.radius.xs),
                        children: [RowNode(
                            x: 3,
                            y: 3,
                            width: 18,
                            height: 18,
                            content: .icon(.named(icon), selected ? theme.positiveActionText : theme.tertiaryText)
                        )]
                    )]
                ))
            }
        }
        var x = space.xxxxl
        for button in buttons {
            button.x = x
            x += button.width + space.s
        }
        return RowNode(width: x, height: (buttons.isEmpty ? 0 : 24) + space.m, children: buttons)
    }

    /// The feedback buttons' pressStyle (a fill, not Pressable's fade) and
    /// their 6pt hitSlop.
    private func feedbackTap(selected: Bool, style: MessageListStyle) -> TapStyle {
        TapStyle(
            press: .fill(selected ? theme.positiveBorder : theme.activeBorder, radius: style.radius.xs),
            slop: UIEdgeInsets(top: 6, left: 6, bottom: 6, right: 6)
        )
    }

    /// ReactionsDisplay: wrapping chips of emoji and count, under the content.
    private func reactionsRow(_ reactions: [MessageRow.Reaction], width: CGFloat, style: MessageListStyle) -> RowNode {
        let space = style.space
        let available = width - space.xxxxl
        let chipHeight = style.reactionHeight
        let innerHeight = chipHeight - space.xs * 2
        var chips: [RowNode] = []
        var x: CGFloat = 0
        var y: CGFloat = 0
        var rowWidth: CGFloat = 0
        for reaction in reactions {
            let emojiParagraph = NSMutableParagraphStyle()
            emojiParagraph.minimumLineHeight = style.emojiLineHeight
            emojiParagraph.maximumLineHeight = style.emojiLineHeight
            let emoji = RNText(
                NSAttributedString(string: reaction.emoji, attributes: [
                    .font: RNFont.font(family: nil, size: style.emojiFontSize, weight: .regular, italic: false),
                    .foregroundColor: theme.primaryText,
                    .kern: 0,
                    .paragraphStyle: emojiParagraph,
                ]),
                maxWidth: available,
                scale: scale
            )
            var chipChildren = [RowNode(
                x: space.s,
                y: space.xs + (innerHeight - emoji.size.height) / 2,
                width: emoji.size.width,
                height: emoji.size.height,
                content: .text(emoji)
            )]
            var chipWidth = space.s + emoji.size.width + space.s
            if reaction.count > 0 {
                let count = RNText(
                    NSAttributedString(string: "\(reaction.count)", attributes: style.labelM.attributes(color: theme.primaryText)),
                    maxWidth: available,
                    scale: scale
                )
                chipChildren.append(trimmed(
                    count,
                    style: style.labelM,
                    x: chipWidth,
                    y: space.xs + (innerHeight - trimmedHeight(count, style.labelM)) / 2
                ))
                chipWidth += count.size.width + space.s
            }
            if x > 0, x + chipWidth > available {
                x = 0
                y += chipHeight + space.xs
            }
            chips.append(RowNode(
                x: x,
                y: y,
                width: chipWidth,
                height: chipHeight,
                content: .tap("row:reaction:\(reaction.value)", opacity: 1),
                children: [RowNode(
                    width: chipWidth,
                    height: chipHeight,
                    content: .box(
                        fill: reaction.mine == true ? theme.positiveBackground : theme.secondaryBackground,
                        radius: style.radius.m
                    ),
                    children: chipChildren
                )]
            ))
            rowWidth = max(rowWidth, x + chipWidth)
            x += chipWidth + space.xs
        }
        let chipsHeight = y + chipHeight
        let wrap = RowNode(x: space.xxxxl, width: rowWidth, height: chipsHeight, children: chips)
        return RowNode(width: width, height: chipsHeight + space.l, children: [wrap])
    }

    /// ChatMessageReplySummary: a failed send, who replied, how many and when,
    /// and "Edited", in a line under the content.
    private func summaryRow(_ summary: MessageRow.Summary, width: CGFloat, style: MessageListStyle) -> RowNode {
        let space = style.space
        let available = width - space.xxxxl
        var items: [RowNode] = []
        func label(_ string: String, color: UIColor, paddingTop: CGFloat = 0) -> RowNode {
            let text = RNText(
                NSAttributedString(string: string, attributes: style.labelM.attributes(color: color)),
                maxWidth: available,
                maxLines: 1,
                scale: scale
            )
            let height = paddingTop + trimmedHeight(text, style.labelM)
            return RowNode(
                width: text.size.width,
                height: height,
                children: [trimmed(text, style: style.labelM, x: 0, y: paddingTop)]
            )
        }
        if let failed = summary.failed {
            let text = label(failed, color: theme.negativeActionText)
            let icon = style.iconSize
            let height = max(icon, text.height)
            text.x = icon + space.xs
            text.y = (height - text.height) / 2
            items.append(RowNode(
                width: icon + space.xs + text.width,
                height: height,
                content: .tap("row:retry:", opacity: 1),
                children: [
                    RowNode(y: (height - icon) / 2, width: icon, height: icon, content: .icon(.redo, theme.negativeActionText)),
                    text,
                ]
            ))
        }
        if let replies = summary.replies {
            // AvatarPreviewStack: 2pt background-coloured rings that overlap
            // by $m, with their -2pt margins taken off every side.
            let avatar = style.smallAvatarSize
            let ring: CGFloat = 2
            let frame = avatar + ring * 2
            var stack: [RowNode] = []
            var x: CGFloat = 0
            for (index, contactId) in replies.contactIds.enumerated() {
                stack.append(RowNode(
                    x: x - ring,
                    y: -ring,
                    width: frame,
                    height: frame,
                    content: .ring(theme.background, width: ring, radius: style.radius.xxs),
                    children: [RowNode(
                        x: ring,
                        y: ring,
                        width: avatar,
                        height: avatar,
                        content: .avatar(authorId: contactId, radius: style.radius.xxs, small: true)
                    )]
                ))
                let isLast = index == replies.contactIds.count - 1
                x += frame - ring + (isLast ? 0 : -space.m)
            }
            items.append(RowNode(width: x, height: frame - ring * 2, children: stack))
            // Unread replies: the count in $positiveActionText when they
            // notify, else $tertiaryText, and an UnreadDot after it.
            let countColor = switch replies.unread {
            case "notify": theme.positiveActionText
            case "quiet": theme.tertiaryText
            default: theme.primaryText
            }
            items.append(label(replies.label, color: countColor))
            if let unread = replies.unread {
                let dot = style.unreadDotSize
                items.append(RowNode(
                    width: dot,
                    height: dot,
                    content: .marker("ThreadUnreadDot"),
                    children: [RowNode(
                        width: dot,
                        height: dot,
                        content: .box(
                            fill: unread == "notify" ? theme.positiveActionText : theme.neutralUnreadDot,
                            radius: dot / 2
                        )
                    )]
                ))
            }
            items.append(label(replies.time, color: theme.tertiaryText, paddingTop: 1))
        }
        if summary.edited == true {
            items.append(label("Edited", color: theme.tertiaryText, paddingTop: 1))
        }
        let height = items.map(\.height).max() ?? 0
        var x: CGFloat = 0
        for item in items {
            item.x = x
            item.y = (height - item.height) / 2
            x += item.width + space.m
        }
        // The whole line opens the thread when it shows replies.
        let line = RowNode(
            x: space.xxxxl,
            width: max(0, x - space.m),
            height: height,
            content: summary.replies != nil ? .tap("row:replies:", opacity: 1) : .none,
            children: items
        )
        return RowNode(width: width, height: height + space.l, children: [line])
    }

    /// ChatMessageDeliveryStatus: two chevrons at the message's top right,
    /// pale until the ship has the message.
    private func deliveryStatus(_ status: String, width: CGFloat, style: MessageListStyle) -> RowNode {
        let size = style.avatarSize
        let chevron = style.smallAvatarSize
        let first = status == "enqueued" ? theme.tertiaryText : theme.primaryText
        let second = status == "pending" || status == "enqueued" ? theme.tertiaryText : theme.primaryText
        return RowNode(
            x: width - style.space.l - size,
            y: style.space.m,
            width: size,
            height: size,
            content: .marker("ChatMessageDeliveryStatus"),
            children: [
                RowNode(x: 2, y: 4, width: chevron, height: chevron, content: .icon(.chevronRight, first)),
                RowNode(x: 8, y: 4, width: chevron, height: chevron, content: .icon(.chevronRight, second)),
            ]
        )
    }

    /// ChatAuthorRow: the avatar, then the name and the time, centred on it.
    private func authorRow(
        _ author: MessageRow.Author,
        authorId: String,
        deliveryFailed: Bool,
        width: CGFloat,
        style: MessageListStyle
    ) -> RowNode {
        let space = style.space
        let avatarSize = style.avatarSize
        let innerX = space.l + avatarSize + space.l
        let innerWidth = max(0, width - innerX - space.l)

        // The name gives way to the time and the edited label: 55% at most.
        let name = RNText(
            NSAttributedString(string: author.name, attributes: style.label2xl.attributes(color: theme.primaryText)),
            maxWidth: author.edited == true ? innerWidth * 0.55 : innerWidth,
            maxLines: 1,
            scale: scale
        )
        let nameHeight = trimmedHeight(name, style.label2xl)
        var innerHeight = nameHeight
        var timeWrap: RowNode?
        if !author.time.isEmpty {
            let time = RNText(
                NSAttributedString(string: author.time, attributes: style.labelM.attributes(color: theme.secondaryText)),
                maxWidth: innerWidth,
                maxLines: 1,
                scale: scale
            )
            // SentTimeText has $xs of padding above it.
            let wrapHeight = space.xs + trimmedHeight(time, style.labelM)
            timeWrap = RowNode(
                x: name.size.width + space.l,
                width: time.size.width,
                height: wrapHeight,
                children: [trimmed(time, style: style.labelM, x: 0, y: space.xs)]
            )
            innerHeight = max(innerHeight, wrapHeight)
        }
        // BotBadge: a micro Badge, a warning while the bot is offline.
        var badge: RowNode?
        if let bot = author.bot {
            let text = RNText(
                NSAttributedString(
                    string: bot.text,
                    attributes: style.badgeText.attributes(color: bot.offline ? theme.orange : theme.secondaryText)
                ),
                maxWidth: innerWidth,
                maxLines: 1,
                scale: scale
            )
            badge = RowNode(
                x: (timeWrap.map { $0.x + $0.width } ?? name.size.width) + space.l,
                width: text.size.width + space.m * 2,
                height: text.size.height + space.xxs * 2,
                content: .box(fill: bot.offline ? theme.orangeSoft : theme.secondaryBackground, radius: style.radius.xl),
                children: [RowNode(
                    x: space.m,
                    y: space.xxs,
                    width: text.size.width,
                    height: text.size.height,
                    content: .text(text)
                )]
            )
            innerHeight = max(innerHeight, badge!.height)
        }
        var editedWrap: RowNode?
        if author.edited == true {
            let edited = RNText(
                NSAttributedString(string: "Edited", attributes: style.labelM.attributes(color: theme.secondaryText)),
                maxWidth: innerWidth,
                maxLines: 1,
                scale: scale
            )
            let wrapHeight = space.xs + trimmedHeight(edited, style.labelM)
            editedWrap = RowNode(
                x: ((badge ?? timeWrap).map { $0.x + $0.width } ?? name.size.width) + space.l,
                width: edited.size.width,
                height: wrapHeight,
                children: [trimmed(edited, style: style.labelM, x: 0, y: space.xs)]
            )
            innerHeight = max(innerHeight, wrapHeight)
        }
        var innerChildren = [trimmed(name, style: style.label2xl, x: 0, y: (innerHeight - nameHeight) / 2)]
        for wrap in [timeWrap, badge, editedWrap].compactMap({ $0 }) {
            wrap.y = (innerHeight - wrap.height) / 2
            innerChildren.append(wrap)
        }

        let lineHeight = max(avatarSize, innerHeight)
        // The avatar and the name open the author's profile (AuthorRow).
        let profile = TapStyle(press: .none)
        let avatar = RowNode(
            x: space.l,
            y: space.l + (lineHeight - avatarSize) / 2,
            width: avatarSize,
            height: avatarSize,
            content: .tap("row:author:\(authorId)", opacity: 1, style: profile),
            children: [RowNode(
                width: avatarSize,
                height: avatarSize,
                content: .avatar(authorId: authorId, radius: style.radius.xs)
            )]
        )
        if !deliveryFailed {
            let name = innerChildren[0]
            innerChildren[0] = RowNode(
                x: name.x,
                y: name.y,
                width: name.width,
                height: name.height,
                content: .tap("row:author:\(authorId)", opacity: 1, style: profile),
                children: [name]
            )
            // Placed where the name was, rounded as its Text is.
            innerChildren[0].roundsAsText = true
            name.x = 0
            name.y = 0
        }
        let inner = RowNode(
            x: innerX,
            y: space.l + (lineHeight - innerHeight) / 2,
            width: innerWidth,
            height: innerHeight,
            children: innerChildren
        )
        return RowNode(width: width, height: space.l + lineHeight + space.xxs, children: [avatar, inner])
    }

    /// A content block in its wrapper: $l (or `padding`) above, below and on
    /// the right; the caller places its left edge.
    private func block(_ block: MessageRow.Block, width: CGFloat, style: MessageListStyle, padding: CGFloat? = nil) -> RowNode {
        let space = style.space
        let pad = padding ?? space.l
        let innerWidth = max(0, width - pad)
        let content: RowNode
        switch block.type {
        case "text":
            let text = RNText(attributedText(block.runs ?? [], style: style), maxWidth: innerWidth, scale: scale)
            content = trimmed(text, style: style.body, x: 0, y: pad)
            // Stretched across the column, as a Text in a View is.
            content.width = innerWidth
            return RowNode(
                width: width,
                height: pad * 2 + trimmedHeight(text, style.body),
                children: [content]
            )
        case "header":
            // HeaderText: bold at the level's size, with the font's own line
            // height and no trimming.
            let size: CGFloat = [24, 20, 16, 14, 12, 10][max(0, min(5, (block.level ?? 1) - 1))]
            let text = RNText(
                attributedText(block.runs ?? [], style: style, base: .header(size: size)),
                maxWidth: innerWidth,
                scale: scale
            )
            content = RowNode(y: pad, width: innerWidth, height: text.size.height, content: .text(text))
            return RowNode(width: width, height: pad * 2 + text.size.height, children: [content])
        case "blockquote":
            // BlockquoteBlock: a 2pt border just left of a $l indent, the quote
            // in $tertiaryText.
            let text = RNText(
                attributedText(block.runs ?? [], style: style, base: .body(color: theme.tertiaryText)),
                maxWidth: max(0, innerWidth - space.l),
                scale: scale
            )
            let height = trimmedHeight(text, style.body)
            let quote = trimmed(text, style: style.body, x: space.l, y: 0)
            quote.width = max(0, innerWidth - space.l)
            content = RowNode(
                y: pad,
                width: innerWidth,
                height: height,
                children: [
                    RowNode(x: -2, width: 2, height: height, content: .box(fill: theme.border, radius: 1)),
                    quote,
                ]
            )
            return RowNode(width: width, height: pad * 2 + height, children: [content])
        case "list":
            content = block.list.map { listNode($0, width: innerWidth, indentChildren: false, style: style) }
                ?? placeholder("List", width: innerWidth, style: style)
        case "rule":
            content = RowNode(width: innerWidth, height: 1, content: .bottomBorder(theme.border))
        case "bigEmoji":
            let text = RNText(
                NSAttributedString(string: block.text ?? "", attributes: style.emojiL.attributes(color: theme.primaryText)),
                maxWidth: innerWidth,
                scale: scale
            )
            content = trimmed(text, style: style.emojiL, x: 0, y: 0)
            content.width = innerWidth
            content.y = pad - style.emojiL.trimTop
            return RowNode(
                width: width,
                height: pad * 2 + trimmedHeight(text, style.emojiL),
                children: [content]
            )
        case "image":
            content = imageNode(block, columnWidth: innerWidth, style: style)
        case "link":
            content = linkCard(block, width: min(innerWidth, style.refMaxWidth), style: style)
        case "file":
            content = fileCard(block, width: min(innerWidth, style.refMaxWidth), style: style)
        case "voicememo":
            content = voiceMemo(block, width: min(innerWidth, style.refMaxWidth), style: style)
        case "video":
            content = video(block, columnWidth: innerWidth, style: style)
        case "code":
            content = codeBlock(
                block.runs ?? [],
                index: block.index,
                copied: block.copied == true,
                width: min(innerWidth, style.refMaxWidth),
                style: style
            )
        case "reference":
            content = reference(block, width: min(innerWidth, style.refMaxWidth), style: style)
        case "table":
            content = table(block, width: innerWidth, style: style)
        case "card":
            // The a2ui wrapper has no padding below (ChatContentRenderer), and
            // A2UIBlock is at most 560 wide with $s between its parts.
            let card = cardBlock(block, width: min(innerWidth, 560), style: style)
            cardIndex += 1
            card.y = pad
            return RowNode(width: width, height: pad + card.height, children: [card])
        case "space":
            return RowNode(width: width, height: space.l)
        case "hosted":
            // In BlockRenderer's wrapper, as the React block is: $l above and
            // below, its own height between, measured where it is hosted.
            let key = block.key ?? ""
            rowsWithHosted[key] = measuringKey
            let height = hostedHeights[key] ?? 0
            return RowNode(
                width: width,
                height: pad * 2 + height,
                children: [RowNode(y: pad, width: innerWidth, height: height, content: .hosted(key))]
            )
        case "empty":
            content = RowNode(width: innerWidth, height: 0)
        default:
            content = placeholder(block.label ?? "", width: min(innerWidth, style.refMaxWidth), style: style)
        }
        content.y = pad
        if let press = block.press {
            // Its Pressable: media fades to half, a card (Reference.Frame) to 0.8.
            let fade: CGFloat = block.type == "image" || block.type == "video" ? 0.5 : 0.8
            let target = RowNode(
                x: content.x,
                y: content.y,
                width: content.width,
                height: content.height,
                content: .tap("row:open:\(press)", opacity: 1, style: TapStyle(press: .opacity(fade))),
                children: [content]
            )
            content.x = 0
            content.y = 0
            return RowNode(width: width, height: pad * 2 + target.height, children: [target])
        }
        return RowNode(width: width, height: pad * 2 + content.height, children: [content])
    }

    /// ImageBlock in a conversation: as wide as the column but no wider than
    /// the image's own pixels, at its ratio (4:3 until an image with no stated
    /// size loads), narrowed when it would be taller than the window's cap
    /// (imageSizing.ts).
    private func imageNode(_ block: MessageRow.Block, columnWidth: CGFloat, style: MessageListStyle) -> RowNode {
        let src = block.src ?? ""
        let failed = images?.hasFailed(src) == true
        rowsWithImage[src, default: []].insert(measuringKey)
        let pixels = failed ? statedPixels(block) : imagePixels(block)
        let aspect = pixels.map { $0.width / $0.height } ?? 4 / 3
        var width = min(columnWidth, pixels?.width ?? columnWidth)
        let maxHeight = windowSize.height * style.imageMaxWindowHeightFraction
        let capped = pixels.map { maxHeight > 0 && min(windowSize.width, $0.width) / aspect > maxHeight } ?? false
        if capped, let pixels {
            width = min(columnWidth, maxHeight * aspect, pixels.width)
        }
        // A failed image keeps its box only when capped, and otherwise takes
        // the fallback's 200pt height. The fallback is at least 200pt wide and
        // is clipped to the image's width.
        let height = failed && !capped ? 200 : width / aspect
        let fallbackWidth = max(200, width)
        return RowNode(
            width: width,
            height: height,
            children: [
                RowNode(width: width, height: height, content: .image(src: src, radius: style.radius.s)),
                RowNode(
                    width: width,
                    height: height,
                    content: .fallback(src),
                    children: [RowNode(
                        width: width,
                        height: height,
                        content: .box(fill: nil, radius: style.radius.s, clips: true),
                        children: [imageFallback(width: fallbackWidth, height: height, style: style)]
                    )]
                ),
            ]
        )
    }

    /// The size the post gives an image, if it gives one.
    private func statedPixels(_ block: MessageRow.Block) -> CGSize? {
        guard let width = block.width, let height = block.height, width > 0, height > 0 else { return nil }
        return CGSize(width: width, height: height)
    }

    /// Image's DefaultImageFallback, shown once the image fails to load: a
    /// $secondaryBackground box with the placeholder icon over a label.
    private func imageFallback(width: CGFloat, height: CGFloat, style: MessageListStyle) -> RowNode {
        let label = RNText(
            NSAttributedString(
                string: "Unable to load image",
                attributes: style.sizableText.attributes(color: theme.tertiaryText)
            ),
            maxWidth: width,
            scale: scale
        )
        // Icon at its default size: a 24pt glyph in a 32pt frame.
        let frame: CGFloat = 32
        let icon: CGFloat = 24
        let total = frame + label.size.height
        let top = (height - total) / 2
        return RowNode(
            width: width,
            height: height,
            content: .box(fill: theme.secondaryBackground, radius: style.radius.m),
            children: [
                RowNode(
                    x: (width - icon) / 2,
                    y: top + (frame - icon) / 2,
                    width: icon,
                    height: icon,
                    content: .icon(.placeholder, theme.tertiaryText)
                ),
                RowNode(
                    x: (width - label.size.width) / 2,
                    y: top + frame,
                    width: label.size.width,
                    height: label.size.height,
                    content: .text(label)
                ),
            ]
        )
    }

    /// An image's size in pixels: as the post gives it, else as loaded. While
    /// neither is known the row is noted, to be measured again once it is.
    private func imagePixels(_ block: MessageRow.Block) -> CGSize? {
        let src = block.src ?? ""
        if let width = block.width, let height = block.height, width > 0, height > 0 {
            return CGSize(width: width, height: height)
        }
        if let loaded = images?.pixelSize(src) {
            return loaded
        }
        rowsAwaitingImage[src, default: []].insert(measuringKey)
        return nil
    }

    /// ListNode: the level's own line, then a row per item: its marker, $m,
    /// and the item's own level. Untrimmed body text throughout.
    private func listNode(
        _ list: MessageRow.List,
        width: CGFloat,
        indentChildren: Bool,
        style: MessageListStyle
    ) -> RowNode {
        let space = style.space
        var children: [RowNode] = []
        var y: CGFloat = 0
        if let runs = list.runs {
            let text = RNText(attributedText(runs, style: style), maxWidth: width, scale: scale)
            children.append(RowNode(width: width, height: text.size.height, content: .text(text)))
            y = text.size.height
        }
        for item in list.items {
            let indent = indentChildren ? space.xl : 0
            var rowChildren: [RowNode] = []
            var x = indent
            var height: CGFloat = 0
            if let marker = item.marker {
                let text = RNText(
                    NSAttributedString(string: marker, attributes: style.body.attributes(color: theme.primaryText)),
                    maxWidth: width,
                    scale: scale
                )
                rowChildren.append(RowNode(x: x, width: text.size.width, height: text.size.height, content: .text(text)))
                x += text.size.width + space.m
                height = text.size.height
            }
            let sublist = listNode(
                item.list,
                width: max(0, width - x),
                indentChildren: item.marker == nil,
                style: style
            )
            sublist.x = x
            rowChildren.append(sublist)
            height = max(height, sublist.height)
            children.append(RowNode(y: y, width: width, height: height, children: rowChildren))
            y += height
        }
        return RowNode(width: width, height: y, children: children)
    }

    /// CodeBlock: a bordered frame with a "Code" / "Copy" header, and the code
    /// below it, unwrapped.
    /// CodeBlock: "Code" and Copy (which reads "Copied" for a moment after),
    /// then the code, scrolling sideways when it is wider than the block.
    private func codeBlock(
        _ runs: [MessageRow.Run],
        index: Int?,
        copied: Bool,
        width: CGFloat,
        style: MessageListStyle
    ) -> RowNode {
        let space = style.space
        let border: CGFloat = 1
        let innerWidth = width - border * 2
        let titleAttributes = style.labelM.attributes(color: theme.tertiaryText)
        let title = RNText(NSAttributedString(string: "Code", attributes: titleAttributes), maxWidth: innerWidth, scale: scale)
        let copy = RNText(
            NSAttributedString(string: copied ? "Copied" : "Copy", attributes: titleAttributes),
            maxWidth: innerWidth,
            scale: scale
        )
        let copyText = trimmed(copy, style: style.labelM, x: 0, y: 0)
        // Reference.TitleText's onPress: no press style of its own.
        let copyNode = RowNode(
            x: innerWidth - space.l - copy.size.width,
            y: space.l,
            width: copy.size.width,
            height: titleHeightOf(copy, style),
            content: index.map { .tap("row:copy:\($0)", opacity: 1, style: TapStyle(press: .none)) } ?? .none,
            children: [copyText]
        )
        let titleHeight = trimmedHeight(title, style.labelM)
        let headerHeight = space.l * 2 + titleHeight + border
        let header = RowNode(
            x: border,
            y: border,
            width: innerWidth,
            height: headerHeight,
            content: .bottomBorder(theme.border),
            children: [
                RowNode(
                    x: space.l,
                    y: space.l,
                    width: title.size.width,
                    height: titleHeight,
                    children: [trimmed(title, style: style.labelM, x: 0, y: 0)]
                ),
                copyNode,
            ]
        )

        let code = NSMutableAttributedString()
        for run in runs {
            let color = run.color.flatMap { UIColor(cssString: $0) } ?? theme.primaryText
            code.append(NSAttributedString(
                string: run.text,
                attributes: style.monoM.attributes(
                    color: color,
                    weight: run.bold == true ? .bold : nil,
                    italic: run.italic == true
                )
            ))
        }
        // In a horizontal scroll view, so measured without a width limit, and
        // drawn inside the Text's own $l padding.
        let codeText = RNText(code, maxWidth: .greatestFiniteMagnitude, scale: scale)
        let codeTextHeight = codeText.size.height + space.l * 2
        let codeHeight = codeTextHeight - style.monoM.trimTop - style.monoM.trimBottom
        let codeWidth = codeText.size.width + space.l * 2
        let body = RowNode(
            x: border,
            y: border + headerHeight,
            width: innerWidth,
            height: codeHeight,
            content: codeWidth > innerWidth ? .scroller(contentWidth: codeWidth) : .none,
            children: [
                RowNode(
                    y: -style.monoM.trimTop,
                    width: codeWidth,
                    height: codeTextHeight,
                    content: .text(codeText, inset: CGPoint(x: space.l, y: space.l))
                ),
            ]
        )
        return RowNode(
            width: width,
            height: border + headerHeight + codeHeight + border,
            content: .box(
                fill: theme.secondaryBackground,
                radius: style.radius.s,
                border: theme.border,
                borderWidth: border,
                clips: true
            ),
            children: [header, body]
        )
    }

    /// Reference.Frame with its header: an icon and a title on the left, the
    /// action arrow on the right, a border under it; then the body.
    private func referenceFrame(
        width: CGFloat,
        icon: MessageIcon?,
        title: String,
        action: Bool,
        trailingIcon: MessageIcon? = nil,
        centered: Bool = false,
        style: MessageListStyle,
        body: (_ innerWidth: CGFloat) -> RowNode
    ) -> RowNode {
        let space = style.space
        let border: CGFloat = 1
        let innerWidth = width - border * 2
        let iconSize = style.iconSize
        // ReferenceActionIcon: 15pt, with -1pt margins above and below.
        let actionSize: CGFloat = 15
        let titleX = icon == nil ? 0 : iconSize + space.s
        let trailingWidth = action ? actionSize : (trailingIcon == nil ? 0 : iconSize)
        let titleWidth = innerWidth - 2 * space.l - titleX - trailingWidth
        let titleText = RNText(
            NSAttributedString(string: title, attributes: style.labelM.attributes(color: theme.tertiaryText)),
            maxWidth: max(1, titleWidth),
            maxLines: 1,
            scale: scale
        )
        let titleHeight = max(icon == nil ? 0 : iconSize, trimmedHeight(titleText, style.labelM))
        let contentHeight = max(
            titleHeight,
            action ? actionSize - 2 : 0,
            trailingIcon == nil ? 0 : iconSize
        )
        // The title row is stretched to the header's height unless the header
        // centres its children (VoiceMemoBlock's does).
        let rowHeight = centered ? titleHeight : contentHeight
        var titleChildren: [RowNode] = []
        if let icon {
            titleChildren.append(RowNode(
                y: (rowHeight - iconSize) / 2,
                width: iconSize,
                height: iconSize,
                content: .icon(icon, theme.tertiaryText)
            ))
        }
        titleChildren.append(trimmed(
            titleText,
            style: style.labelM,
            x: titleX,
            y: (rowHeight - trimmedHeight(titleText, style.labelM)) / 2
        ))
        var headerChildren = [RowNode(
            x: space.l,
            y: space.l + (contentHeight - rowHeight) / 2,
            width: titleX + titleText.size.width,
            height: rowHeight,
            children: titleChildren
        )]
        if let trailingIcon {
            headerChildren.append(RowNode(
                x: innerWidth - space.l - iconSize,
                y: space.l + (contentHeight - iconSize) / 2,
                width: iconSize,
                height: iconSize,
                content: .icon(trailingIcon, theme.primaryText)
            ))
        }
        if action {
            headerChildren.append(RowNode(
                x: innerWidth - space.l - actionSize,
                y: space.l - 1,
                width: actionSize,
                height: actionSize,
                content: .icon(.arrowRef, theme.tertiaryText)
            ))
        }
        let headerHeight = space.l * 2 + contentHeight + border
        let header = RowNode(
            x: border,
            y: border,
            width: innerWidth,
            height: headerHeight,
            content: .bottomBorder(theme.border),
            children: headerChildren
        )
        let bodyNode = body(innerWidth)
        bodyNode.x = border
        bodyNode.y = border + headerHeight
        return RowNode(
            width: width,
            height: border + headerHeight + bodyNode.height + border,
            content: .box(
                fill: theme.secondaryBackground,
                radius: style.radius.s,
                border: theme.border,
                borderWidth: border,
                clips: true
            ),
            children: [header, bodyNode]
        )
    }

    // MARK: Bot cards

    /// A2UIBlock: the card, then "Retry setup" when provisioning failed.
    /// The card being laid out in the current row, counted from 0; taps name it.
    private var cardIndex = 0

    private func cardBlock(_ block: MessageRow.Block, width: CGFloat, style: MessageListStyle) -> RowNode {
        var children: [RowNode] = []
        var y: CGFloat = 0
        if let node = block.node {
            // A cardless control keeps its space above, as in a column.
            let card = cardNode(node, width: width, stretch: true)
            card.y = node.marginTop ?? 0
            children.append(card)
            y = card.y + card.height
        }
        if let retry = block.retry {
            let note = placeholder("Setup couldn’t start. You can try again.", width: width, style: style)
            note.y = y + style.space.s + style.space.m
            children.append(note)
            let button = cardButton(retry.button, width: width, stretch: false)
            button.y = note.y + note.height + style.space.s
            children.append(button)
            y = button.y + button.height
        }
        return RowNode(width: width, height: y, children: children)
    }

    private func cardColor(_ value: String?) -> UIColor {
        value.flatMap { UIColor(cssString: $0) } ?? .clear
    }

    private func cardText(_ text: MessageRow.CardText, maxWidth: CGFloat) -> RNText {
        let attributes = NSMutableAttributedString(
            string: text.text,
            attributes: text.style.attributes(color: cardColor(text.color))
        )
        let range = NSRange(location: 0, length: attributes.length)
        attributes.enumerateAttribute(.paragraphStyle, in: range) { value, subrange, _ in
            let paragraph = (value as? NSParagraphStyle)?.mutableCopy() as? NSMutableParagraphStyle
                ?? NSMutableParagraphStyle()
            if text.align == "center" {
                paragraph.alignment = .center
            }
            if text.pushOut == true {
                paragraph.lineBreakStrategy = .pushOut
            }
            attributes.addAttribute(.paragraphStyle, value: paragraph, range: subrange)
        }
        return RNText(attributes, maxWidth: max(0, maxWidth), maxLines: text.maxLines ?? 0, scale: scale)
    }

    /// A text node `width` wide when stretched, else as wide as its text.
    private func cardTextNode(_ text: MessageRow.CardText, width: CGFloat, stretch: Bool) -> RowNode {
        let measured = cardText(text, maxWidth: width)
        let nodeWidth = stretch ? width : measured.size.width
        // Laid out again at the node's width, as React Native draws it.
        let drawn = nodeWidth == width ? measured : cardText(text, maxWidth: nodeWidth)
        // Untrimmed (as card text is) it is the text node itself, so it rounds
        // to the pixel grid as a Text does.
        if text.style.trimTop == 0, text.style.trimBottom == 0 {
            return RowNode(width: nodeWidth, height: measured.size.height, content: .text(drawn))
        }
        let height = measured.size.height - text.style.trimTop - text.style.trimBottom
        return RowNode(
            width: nodeWidth,
            height: height,
            children: [RowNode(y: -text.style.trimTop, width: nodeWidth, height: measured.size.height, content: .text(drawn))]
        )
    }

    /// Lays out one node of a card. `stretch` gives it all of `width`, as a
    /// column's `stretch` does; otherwise it takes what it needs of it.
    private func cardNode(_ node: MessageRow.CardNode, width: CGFloat, stretch: Bool) -> RowNode {
        switch node.kind {
        case "text":
            return cardTextNode(node.text!, width: width, stretch: stretch)
        case "status":
            return cardTextNode(node.text!, width: width, stretch: false)
        case "kicker":
            return cardKicker(node, width: width, stretch: stretch)
        case "result":
            return cardResult(node, width: width)
        case "row":
            return cardRow(node, width: width, stretch: stretch)
        case "column":
            return cardColumn(node, width: width, stretch: stretch)
        case "card":
            return cardSurface(node, width: width)
        case "divider":
            return RowNode(width: width, height: 1, content: .box(fill: cardColor(node.color), radius: 0))
        case "link":
            return cardLink(node, width: width, stretch: stretch)
        case "button":
            return cardButton(node, width: width, stretch: stretch)
        case "entity":
            return cardEntity(node, width: width)
        case "listItem":
            return cardListItem(node, width: width)
        case "choice":
            return cardChoice(node, width: width)
        case "smallChoice":
            return cardSmallChoice(node, width: width)
        case "mcpConnect":
            let border: CGFloat = 1
            var rows = (node.rows ?? []).map { menuRow($0, width: width - border * 2) }
            if node.loading == true {
                // A 52pt row with the spinner in its middle, while services load.
                let row = width - border * 2
                rows.append(RowNode(
                    width: row,
                    height: 52,
                    children: [RowNode(x: (row - 20) / 2, y: 16, width: 20, height: 20, content: .spinner)]
                ))
            }
            return optionCard(node, rows: rows, minHeight: node.minHeight ?? 0, buttons: node.buttons ?? [], width: width)
        default:
            return RowNode(width: width, height: 0)
        }
    }

    /// The kicker line: icon, $1.5 gap, the kind of card, and its status.
    private func cardKicker(_ node: MessageRow.CardNode, width: CGFloat, stretch: Bool) -> RowNode {
        let gap: CGFloat = 6
        let iconSize: CGFloat = 14
        var x: CGFloat = 0
        var parts: [RowNode] = []
        if let icon = node.icon {
            parts.append(RowNode(width: iconSize, height: iconSize, content: .icon(.named(icon.name), cardColor(icon.color))))
            x = iconSize + gap
        }
        let status = node.status.map { cardTextNode($0, width: max(0, width - x), stretch: false) }
        let statusWidth = status.map { $0.width + gap } ?? 0
        let label = cardTextNode(node.text!, width: max(0, width - x - statusWidth), stretch: status != nil)
        label.x = x
        parts.append(label)
        if let status {
            status.x = x + label.width + gap
            parts.append(status)
        }
        let height = parts.map(\.height).max() ?? 0
        for part in parts {
            part.y = (height - part.height) / 2
        }
        let contentWidth = (parts.last.map { $0.x + $0.width }) ?? 0
        return RowNode(width: stretch ? width : contentWidth, height: height, children: parts)
    }

    /// A2UIResultLine: a check and the answer on the answer's tint.
    private func cardResult(_ node: MessageRow.CardNode, width: CGFloat) -> RowNode {
        let iconSize: CGFloat = 18
        let paddingX: CGFloat = 14
        let paddingY: CGFloat = 12
        let gap: CGFloat = 10
        let label = cardTextNode(node.text!, width: max(0, width - paddingX * 2 - iconSize - gap), stretch: true)
        let height = max(iconSize, label.height)
        let icon = RowNode(
            x: paddingX,
            y: paddingY + (height - iconSize) / 2,
            width: iconSize,
            height: iconSize,
            content: .icon(.named("Checkmark"), cardColor(node.iconColor))
        )
        label.x = paddingX + iconSize + gap
        label.y = paddingY + (height - label.height) / 2
        return RowNode(
            width: width,
            height: paddingY * 2 + height,
            content: .box(fill: cardColor(node.background), radius: 12),
            children: [icon, label]
        )
    }

    /// A card's surface: a hairline edge, its padding, and its content.
    private func cardSurface(_ node: MessageRow.CardNode, width: CGFloat) -> RowNode {
        let border: CGFloat = 1
        let paddingX = node.paddingX ?? 0
        let paddingTop = node.paddingTop ?? 0
        let paddingBottom = node.paddingBottom ?? 0
        let innerWidth = max(0, width - border * 2 - paddingX * 2)
        var children: [RowNode] = []
        var contentHeight: CGFloat = 0
        if let child = node.child {
            let content = cardNode(child, width: innerWidth, stretch: true)
            content.x = border + paddingX
            content.y = border + paddingTop
            contentHeight = content.height
            children.append(content)
        }
        return RowNode(
            width: width,
            height: border * 2 + paddingTop + contentHeight + paddingBottom,
            content: .box(
                fill: cardColor(node.background),
                radius: node.radius ?? 0,
                border: cardColor(node.border),
                borderWidth: border,
                clips: true
            ),
            children: children
        )
    }

    /// A column: children top to bottom, each after its own space above,
    /// stretched across unless the column aligns them.
    private func cardColumn(_ node: MessageRow.CardNode, width availableWidth: CGFloat, stretch: Bool) -> RowNode {
        let align = node.alignItems ?? "stretch"
        // Sized to its content, a column is as wide as its widest child,
        // and stretches the others to that width.
        let width = stretch ? availableWidth : min(
            availableWidth,
            (node.children ?? []).map { child in
                cardNode(child, width: max(0, availableWidth - (child.marginLeft ?? 0)), stretch: false).width
                    + (child.marginLeft ?? 0)
            }.max() ?? 0
        )
        var children: [RowNode] = []
        var y: CGFloat = 0
        var widest: CGFloat = 0
        for child in node.children ?? [] {
            let marginLeft = child.marginLeft ?? 0
            var available = max(0, width - marginLeft)
            var x = marginLeft
            if let footer = child.footerLine {
                available = width + footer.inset * 2
                x = -footer.inset
            }
            let selfAlign = child.alignSelf ?? align
            let stretchChild = selfAlign == "stretch" || child.fullWidth == true
                || (selfAlign == align && align == "stretch" && child.kind != "button")
            let laid = cardNode(child, width: available, stretch: stretchChild)
            switch selfAlign {
            case "center": x += (available - laid.width) / 2
            case "flex-end": x += available - laid.width
            default: break
            }
            y += child.marginTop ?? 0
            // A list item runs out into its card's padding.
            laid.x = child.kind == "listItem" ? -(child.inset ?? 0) : x
            laid.y = y
            y += laid.height
            widest = max(widest, laid.width + max(0, marginLeft))
            children.append(laid)
        }
        return RowNode(width: stretch ? width : min(width, max(widest, width)), height: y, children: children)
    }

    /// A row: children side by side, `gap` apart, wrapping when allowed.
    /// Buttons sharing a row take equal widths, or 40% each two to a line.
    private func cardRow(_ node: MessageRow.CardNode, width: CGFloat, stretch: Bool) -> RowNode {
        let gap = node.gap ?? 0
        let footer = node.footerLine
        let paddingX = footer?.inset ?? 0
        // A footer line's 1pt top border sits above its padding.
        let paddingTop = footer.map { $0.paddingTop + 1 } ?? 0
        let rowWidth = stretch || node.fullWidth == true ? width : width
        let innerWidth = max(0, rowWidth - paddingX * 2)
        let items = node.children ?? []
        let equalShare = items.contains { $0.fill == "row" }
        let paired = items.contains { $0.fill == "pair" }

        // Each child's width on the line.
        var laid: [RowNode] = []
        // A flexed button starts from its padding and border (Yoga's floor
        // for a zero flex basis) and grows by an equal share of what is left.
        let floor = { (item: MessageRow.CardNode) in
            (item.paddingX ?? 0) * 2 + (item.borderWidth ?? 0) * 2
        }
        if equalShare {
            let bases = items.map(floor)
            let free = innerWidth - gap * CGFloat(max(0, items.count - 1)) - bases.reduce(0, +)
            let share = max(0, free / CGFloat(max(1, items.count)))
            laid = zip(items, bases).map { cardNode($0, width: $1 + share, stretch: true) }
        } else if paired {
            // Two to a line, from a 40% basis, growing to fill the line.
            laid = stride(from: 0, to: items.count, by: 2).flatMap { start -> [RowNode] in
                let line = Array(items[start ..< min(start + 2, items.count)])
                let bases = line.map { max(innerWidth * 0.4, floor($0)) }
                let free = innerWidth - gap * CGFloat(line.count - 1) - bases.reduce(0, +)
                let share = max(0, free / CGFloat(line.count))
                return zip(line, bases).map { cardNode($0, width: $1 + share, stretch: true) }
            }
        } else {
            // Children without a weight take what they need; weighted ones
            // share what is left.
            let fixed = items.map { $0.flex == nil ? cardNode($0, width: innerWidth, stretch: false) : nil }
            let used = fixed.compactMap { $0?.width }.reduce(0, +) + gap * CGFloat(max(0, items.count - 1))
            let weights = items.compactMap(\.flex).reduce(0, +)
            let remaining = max(0, innerWidth - used)
            laid = items.enumerated().map { index, item in
                if let node = fixed[index] { return node }
                return cardNode(item, width: weights > 0 ? remaining * (item.flex ?? 0) / weights : 0, stretch: true)
            }
        }

        // Lines.
        let wraps = node.wrap ?? true
        var lines: [[RowNode]] = [[]]
        var lineWidth: CGFloat = 0
        for child in laid {
            let needed = (lines[lines.count - 1].isEmpty ? 0 : gap) + child.width
            if wraps, !lines[lines.count - 1].isEmpty, lineWidth + needed > innerWidth + 0.01 {
                lines.append([])
                lineWidth = 0
            }
            lineWidth += lines[lines.count - 1].isEmpty ? child.width : needed
            lines[lines.count - 1].append(child)
        }

        let align = node.alignItems ?? "center"
        let justify = node.justifyContent ?? "flex-start"
        var y = paddingTop
        var widest: CGFloat = 0
        for (index, line) in lines.enumerated() {
            if index > 0 { y += gap }
            let height = line.map(\.height).max() ?? 0
            let contentWidth = line.map(\.width).reduce(0, +) + gap * CGFloat(max(0, line.count - 1))
            let free = max(0, innerWidth - contentWidth)
            var x = paddingX
            var spacing = gap
            switch justify {
            case "center": x += free / 2
            case "flex-end": x += free
            case "space-between": if line.count > 1 { spacing += free / CGFloat(line.count - 1) }
            case "space-around":
                let around = free / CGFloat(max(1, line.count))
                x += around / 2
                spacing += around
            default: break
            }
            for child in line {
                child.x = x
                switch align {
                case "center": child.y = y + (height - child.height) / 2
                case "flex-end": child.y = y + height - child.height
                default: child.y = y
                }
                x += child.width + spacing
            }
            widest = max(widest, contentWidth)
            y += height
        }
        let children = lines.flatMap { $0 }
        let height = y
        var content: RowNode.Content = .none
        if let footer {
            content = .topBorder(cardColor(footer.border))
        }
        let ownWidth = stretch || node.fullWidth == true || footer != nil ? rowWidth : min(rowWidth, widest + paddingX * 2)
        return RowNode(width: ownWidth, height: height, content: content, children: children)
    }

    /// A Choice: several options as rows in one bordered card, or one option
    /// as a card of its own.
    private func cardChoice(_ node: MessageRow.CardNode, width: CGFloat) -> RowNode {
        let options = node.options ?? []
        if node.grouped == true {
            let border: CGFloat = 1
            var y = border
            var rows: [RowNode] = []
            for option in options {
                let row = choiceRow(option, compact: node.compact == true, dividerColor: node.border, width: width - border * 2)
                row.x = border
                row.y = y
                y += row.height
                rows.append(row)
            }
            return RowNode(
                width: width,
                height: y + border,
                content: .box(fill: cardColor(node.background), radius: 20, border: cardColor(node.border), borderWidth: border, clips: true),
                children: rows
            )
        }
        var y: CGFloat = 0
        var rows: [RowNode] = []
        for option in options {
            let row = choiceRow(option, compact: node.compact == true, dividerColor: node.border, width: width)
            row.y = y
            y += row.height
            rows.append(row)
        }
        return RowNode(width: width, height: y, children: rows)
    }

    /// One option: SmallChoiceRow (a mark, the label, 44pt at least) or the
    /// rich row (an icon tile, the label over its description, a check).
    private func choiceRow(
        _ option: MessageRow.ChoiceOption,
        compact: Bool,
        dividerColor: String?,
        width: CGFloat
    ) -> RowNode {
        let paddingX: CGFloat = 20
        let paddingY: CGFloat = compact ? 8 : 12
        let gap: CGFloat = 12
        let border = option.cardBorder?.width ?? 0
        let divider: CGFloat = option.divider ? 1 : 0
        let leading: CGFloat = option.mark != nil || option.plus != nil ? 20 : (option.icon != nil ? 32 : 0)
        let trailing: CGFloat = option.check != nil ? 16 : 0
        let textWidth = max(0, width - border * 2 - paddingX * 2
            - (leading > 0 ? leading + gap : 0) - (trailing > 0 ? trailing + gap : 0))
        let label = cardTextNode(option.label, width: textWidth, stretch: true)
        var texts = [label]
        if let description = option.description {
            let line = cardTextNode(description, width: textWidth, stretch: true)
            line.y = label.height
            texts.append(line)
        }
        let textHeight = texts.map { $0.y + $0.height }.max() ?? 0
        let contentHeight = max(leading, trailing, textHeight)
        let height = max(44, border * 2 + paddingY * 2 + contentHeight + divider)
        let content = height - border * 2 - paddingY * 2 - divider
        let top = border + paddingY
        var children: [RowNode] = []
        var x = border + paddingX
        if let mark = option.mark {
            var check: [RowNode] = []
            if mark.selected {
                check.append(RowNode(x: 4, y: 4, width: 12, height: 12, content: .icon(.named("Checkmark"), cardColor(mark.check))))
            }
            children.append(RowNode(
                x: x,
                y: top + (content - 20) / 2,
                width: 20,
                height: 20,
                content: .box(fill: cardColor(mark.fill), radius: mark.radius, border: cardColor(mark.border), borderWidth: 1.5),
                children: check
            ))
            x += 20 + gap
        } else if let plus = option.plus {
            children.append(RowNode(
                x: x + 2,
                y: top + (content - 20) / 2 + 2,
                width: 16,
                height: 16,
                content: .icon(.named("Add"), cardColor(plus))
            ))
            x += 20 + gap
        } else if let icon = option.icon {
            children.append(RowNode(
                x: x,
                y: top + (content - 32) / 2,
                width: 32,
                height: 32,
                content: .box(fill: cardColor(icon.background), radius: 9),
                children: [RowNode(x: 7, y: 7, width: 18, height: 18, content: .icon(.named(icon.name), cardColor(icon.color)))]
            ))
            x += 32 + gap
        }
        if compact {
            // A compact row's label is the row's own child (A2UIMenuRow),
            // rounded as a Text is; a rich row's sits in a column.
            label.x = x
            label.y = top + (content - textHeight) / 2
            children.append(label)
        } else {
            children.append(RowNode(x: x, y: top + (content - textHeight) / 2, width: textWidth, height: textHeight, children: texts))
        }
        if let check = option.check {
            children.append(RowNode(
                x: x + textWidth + gap,
                y: top + (content - 16) / 2,
                width: 16,
                height: 16,
                content: .icon(.named("Checkmark"), cardColor(check))
            ))
        }
        if divider > 0 {
            children.insert(RowNode(y: height - 1, width: width, height: 1, content: .box(fill: cardColor(dividerColor), radius: 0)), at: 0)
        }
        let frame = RowNode(
            width: width,
            height: height,
            content: .box(
                fill: cardColor(option.background),
                radius: option.cardBorder != nil ? 20 : 0,
                border: option.cardBorder.map { cardColor($0.color) },
                borderWidth: border
            ),
            children: children
        )
        return RowNode(
            width: width,
            height: height,
            content: .tap(
                "\(cardIndex):\(option.tap)",
                opacity: option.opacity,
                style: TapStyle(press: option.disabled ? .none : .opacity(0.5))
            ),
            children: [frame]
        )
    }

    /// An icon list item (A2UIMenuRow): out to its card's edges, a 36pt tile,
    /// 12pt, then the label (and subtitle); at least 52pt, a hairline under
    /// it inside that height, and over the first of a list.
    private func cardListItem(_ node: MessageRow.CardNode, width: CGFloat) -> RowNode {
        let inset = node.inset ?? 0
        let rowWidth = width + inset * 2
        let tile: CGFloat = 36
        let gap: CGFloat = 12
        let paddingY: CGFloat = 12
        let topBorder: CGFloat = node.first == true ? 1 : 0
        let textWidth = max(0, rowWidth - inset * 2 - tile - gap)
        let label = cardTextNode(node.text!, width: textWidth, stretch: true)
        var texts = [label]
        if let subtitle = node.subtitle {
            let line = cardTextNode(subtitle, width: textWidth, stretch: true)
            line.y = label.height
            texts.append(line)
        }
        let textHeight = texts.map { $0.y + $0.height }.max() ?? 0
        let rowHeight = max(52, paddingY * 2 + max(tile, textHeight) + 1)
        let content = rowHeight - paddingY * 2 - 1
        let icon = RowNode(
            x: inset,
            y: paddingY + (content - tile) / 2,
            width: tile,
            height: tile,
            content: .box(fill: cardColor(node.iconBackground), radius: 10),
            children: [RowNode(x: 9, y: 9, width: 18, height: 18, content: .icon(.named(node.icon?.name ?? ""), cardColor(node.icon?.color)))]
        )
        let column = RowNode(
            x: inset + tile + gap,
            y: paddingY + (content - textHeight) / 2,
            width: textWidth,
            height: textHeight,
            children: texts
        )
        let row = RowNode(
            y: topBorder,
            width: rowWidth,
            height: rowHeight,
            content: .box(fill: cardColor(node.background), radius: 0),
            children: [
                RowNode(y: rowHeight - 1, width: rowWidth, height: 1, content: .box(fill: cardColor(node.border), radius: 0)),
                icon,
                column,
            ]
        )
        return RowNode(
            width: rowWidth,
            height: topBorder + rowHeight,
            content: topBorder > 0 ? .topBorder(cardColor(node.border)) : .none,
            children: [row]
        )
    }

    /// A2UIEntityRow: avatar, 10pt, then the name over the handle; centred
    /// on the avatar, or at its top when compact (the handle may wrap).
    private func cardEntity(_ node: MessageRow.CardNode, width: CGFloat) -> RowNode {
        let gap: CGFloat = 10
        let avatar = node.avatar!
        let size = avatar.size
        let textWidth = max(0, width - size - gap)
        let name = cardTextNode(node.name!, width: textWidth, stretch: true)
        let handle = cardTextNode(node.handle!, width: textWidth, stretch: true)
        handle.y = name.height
        let textHeight = name.height + handle.height
        let height = max(size, textHeight)
        let centred = node.compact != true
        var avatarChildren: [RowNode] = []
        if let image = avatar.image {
            avatarChildren.append(RowNode(width: size, height: size, content: .image(src: image, radius: avatar.radius, cover: true)))
        } else if let sigil = avatar.sigil {
            avatarChildren.append(RowNode(width: size, height: size, content: .sigil(sigil)))
        } else if let letter = avatar.letter {
            let text = cardText(letter, maxWidth: size)
            avatarChildren.append(RowNode(
                x: (size - text.size.width) / 2,
                y: (size - text.size.height) / 2,
                width: text.size.width,
                height: text.size.height,
                content: .text(text)
            ))
        }
        let avatarNode = RowNode(
            y: centred ? (height - size) / 2 : 0,
            width: size,
            height: size,
            content: .box(fill: cardColor(avatar.background), radius: avatar.radius, clips: true),
            children: avatarChildren
        )
        let column = RowNode(
            x: size + gap,
            y: centred ? (height - textHeight) / 2 : 0,
            width: textWidth,
            height: textHeight,
            children: [name, handle]
        )
        return RowNode(width: width, height: height, children: [avatarNode, column])
    }

    /// A borderless button on its own: the label and, for navigation, a
    /// chevron, 4pt apart.
    private func cardLink(_ node: MessageRow.CardNode, width: CGFloat, stretch: Bool) -> RowNode {
        let chevron: CGFloat = 12
        let gap: CGFloat = 4
        let reserved = node.chevron == true ? chevron + gap : 0
        let label = cardTextNode(node.text!, width: max(0, width - reserved), stretch: false)
        var children = [label]
        var contentWidth = label.width
        if node.chevron == true {
            let height = max(chevron, label.height)
            label.y = (height - label.height) / 2
            children.append(RowNode(
                x: label.width + gap,
                y: (height - chevron) / 2,
                width: chevron,
                height: chevron,
                content: .icon(.named("ChevronRight"), cardColor(node.text?.color))
            ))
            contentWidth += reserved
        }
        let height = children.map { $0.y + $0.height }.max() ?? 0
        return RowNode(
            width: stretch ? width : contentWidth,
            height: height,
            // A Pressable one line tall, with a 44pt touch area.
            content: .tap(
                "\(cardIndex):button:\(node.id ?? "")",
                opacity: node.opacity ?? 1,
                style: TapStyle(
                    press: node.disabled == true ? .none : .opacity(0.5),
                    slop: UIEdgeInsets(top: 13, left: 8, bottom: 13, right: 8)
                )
            ),
            children: children
        )
    }

    /// Button.Frame at A2UI's sizes: the label centred on one line.
    private func cardButton(_ node: MessageRow.CardNode, width: CGFloat, stretch: Bool) -> RowNode {
        let border = node.borderWidth ?? 0
        let paddingX = node.paddingX ?? 16
        let height = node.height ?? 44
        let text = node.text!
        let maxLabel = max(0, width - border * 2 - paddingX * 2)
        let measured = cardText(text, maxWidth: maxLabel)
        let frameWidth = stretch ? width : min(width, measured.size.width + paddingX * 2 + border * 2)
        let labelWidth = min(measured.size.width, max(0, frameWidth - border * 2 - paddingX * 2))
        let drawn = labelWidth == measured.size.width ? measured : cardText(text, maxWidth: labelWidth)
        // Button.Frame's medium padding ($xl) leaves `room` for the label. A
        // label taller than that has its frame clamped to it (trim margins
        // aside) and its glyphs clipped by the frame, as Yoga and RN's text
        // view do in the 36pt buttons inside a card.
        let paddingY: CGFloat = 16
        let room = height - border * 2 - paddingY * 2
        let trims = text.style.trimTop + text.style.trimBottom
        let frameHeight = min(drawn.size.height, room + trims)
        let label = RowNode(
            x: (frameWidth - labelWidth) / 2,
            y: border + paddingY + (room - (frameHeight - trims)) / 2 - text.style.trimTop,
            width: labelWidth,
            height: frameHeight,
            content: .box(fill: nil, radius: 0, clips: true),
            children: [RowNode(width: labelWidth, height: drawn.size.height, content: .text(drawn))]
        )
        label.roundsAsText = true
        // A2UICardButton's `loading`: the spinner in place of the label.
        let inside = node.loading == true
            ? [RowNode(x: (frameWidth - 20) / 2, y: (height - 20) / 2, width: 20, height: 20, content: .spinner)]
            : [label]
        let frame = RowNode(
            width: frameWidth,
            height: height,
            content: .box(
                fill: node.background.map { cardColor($0) },
                radius: node.radius ?? 12,
                border: node.border.map { cardColor($0) },
                borderWidth: border
            ),
            children: inside
        )
        return RowNode(
            width: frameWidth,
            height: height,
            content: .tap(
                "\(cardIndex):\(node.tap ?? "button:\(node.id ?? "")")",
                opacity: node.opacity ?? 1,
                style: TapStyle(press: node.disabled == true ? .none : .opacity(0.7))
            ),
            children: [frame]
        )
    }

    /// SmallChoiceControl: its rows and submit button in an option card.
    private func cardSmallChoice(_ node: MessageRow.CardNode, width: CGFloat) -> RowNode {
        let rows = (node.options ?? []).map {
            choiceRow($0, compact: true, dividerColor: node.border, width: width - 2)
        }
        return optionCard(node, rows: rows, minHeight: 0, buttons: node.submit.map { [$0] } ?? [], width: width)
    }

    /// A2UIOptionCard: rows inside a 1pt border, then any buttons stacked 8pt
    /// apart in a footer under a hairline, 16pt above them and 20pt around.
    private func optionCard(
        _ node: MessageRow.CardNode,
        rows: [RowNode],
        minHeight: CGFloat,
        buttons: [MessageRow.CardNode],
        width: CGFloat
    ) -> RowNode {
        let border: CGFloat = 1
        let inner = width - border * 2
        var y = border
        var children: [RowNode] = []
        for row in rows {
            row.x = border
            row.y = y
            y += row.height
            children.append(row)
        }
        y = max(y, border + minHeight)
        if !buttons.isEmpty {
            let padding: CGFloat = 20
            children.append(RowNode(x: border, y: y, width: inner, height: 1, content: .box(fill: cardColor(node.border), radius: 0)))
            y += 1 + 16
            for (index, submit) in buttons.enumerated() {
                let button = cardButton(submit, width: inner - padding * 2, stretch: true)
                button.x = border + padding
                button.y = y + (index > 0 ? 8 : 0)
                y = button.y + button.height
                children.append(button)
            }
            y += padding
        }
        return RowNode(
            width: width,
            height: y + border,
            content: .box(fill: cardColor(node.background), radius: 20, border: cardColor(node.border), borderWidth: border, clips: true),
            children: children
        )
    }

    /// A2UIMenuRow: 20pt in from each side, what comes before the label, 12pt,
    /// the label (over its subtitle), 12pt, what comes after; centred in at
    /// least its minimum height, with any hairline inside that height.
    private func menuRow(_ row: MessageRow.MenuRow, width: CGFloat) -> RowNode {
        let paddingX: CGFloat = 20
        let gap: CGFloat = 12
        let divider: CGFloat = row.divider != nil ? 1 : 0
        var leading: RowNode?
        if let logo = row.logo {
            // McpProviderLogo, compact: a 32pt tile, the logo filling it; its
            // fallback a 20pt bundled logo or the first letter, centred.
            var fallback: [RowNode] = []
            if let svg = logo.svg {
                fallback.append(RowNode(x: 6, y: 6, width: 20, height: 20, content: .icon(.logo(svg), theme.primaryText)))
            } else if let image = logo.image, logo.url == nil {
                fallback.append(RowNode(x: 6, y: 6, width: 20, height: 20, content: .image(src: image, radius: 0)))
            } else if let letter = logo.letter {
                let text = cardTextNode(letter, width: 30, stretch: false)
                text.x = (32 - text.width) / 2
                text.y = (32 - text.height) / 2
                fallback.append(text)
            }
            var inside: [RowNode] = []
            if let url = logo.url {
                inside.append(RowNode(width: 32, height: 32, content: .image(src: url, radius: logo.radius)))
                inside.append(RowNode(width: 32, height: 32, content: .fallback(url), children: fallback))
            } else {
                inside = fallback
            }
            leading = RowNode(
                width: 32,
                height: 32,
                content: .box(fill: cardColor(logo.background), radius: logo.radius, border: cardColor(logo.border), borderWidth: 1, clips: true),
                children: inside
            )
        } else if let mark = row.mark {
            leading = markNode(mark)
        }
        var trailing: RowNode?
        if let mark = row.mark, row.logo != nil {
            trailing = markNode(mark)
        } else if let pill = row.pill {
            // ConnectPill: 5pt above and below its label, 12pt beside it.
            let text = cardTextNode(pill.text, width: width, stretch: false)
            text.x = 12
            text.y = 5
            trailing = RowNode(
                width: text.width + 24,
                height: text.height + 10,
                content: .box(fill: cardColor(pill.background), radius: (text.height + 10) / 2),
                children: [text]
            )
        } else if let chevron = row.chevron {
            trailing = RowNode(width: 16, height: 16, content: .icon(.named("ChevronRight"), cardColor(chevron)))
        }
        let leadingWidth = leading.map { $0.width + gap } ?? 0
        let trailingWidth = trailing.map { $0.width + gap } ?? 0
        let textWidth = max(0, width - paddingX * 2 - leadingWidth - trailingWidth)
        let label = cardTextNode(row.label, width: textWidth, stretch: true)
        var text = label
        if let subtitle = row.subtitle {
            // With a subtitle, the label and subtitle sit in a column.
            let line = cardTextNode(subtitle, width: textWidth, stretch: true)
            line.y = label.height
            text = RowNode(width: textWidth, height: label.height + line.height, children: [label, line])
        }
        let contentHeight = max(leading?.height ?? 0, text.height, trailing?.height ?? 0)
        let height = max(row.minHeight, row.paddingY * 2 + contentHeight + divider)
        let content = height - row.paddingY * 2 - divider
        var x = paddingX
        var children: [RowNode] = []
        if let divider = row.divider {
            children.append(RowNode(y: height - 1, width: width, height: 1, content: .box(fill: cardColor(divider), radius: 0)))
        }
        for part in [leading, text, trailing].compactMap({ $0 }) {
            part.x = x
            part.y = row.paddingY + (content - part.height) / 2
            x += part.width + gap
            children.append(part)
        }
        let frame = RowNode(width: width, height: height, content: .box(fill: cardColor(row.background), radius: 0), children: children)
        return RowNode(
            width: width,
            height: height,
            // A disabled row is the dimmed one, and does not answer presses.
            content: .tap(
                "\(cardIndex):\(row.tap)",
                opacity: row.opacity,
                style: TapStyle(press: row.opacity < 1 ? .none : .opacity(0.5))
            ),
            children: [frame]
        )
    }

    /// A2UIChoiceIndicator: a 20pt circle or rounded square, ticked when on.
    private func markNode(_ mark: MessageRow.ChoiceOption.Mark) -> RowNode {
        var check: [RowNode] = []
        if mark.selected {
            check.append(RowNode(x: 4, y: 4, width: 12, height: 12, content: .icon(.named("Checkmark"), cardColor(mark.check))))
        }
        return RowNode(
            width: 20,
            height: 20,
            content: .box(fill: cardColor(mark.fill), radius: mark.radius, border: cardColor(mark.border), borderWidth: 1.5),
            children: check
        )
    }

    /// TableBlock: columns as wide as their widest cell, up to 280pt; at least
    /// as wide as the message, scrolling sideways when wider. Cells have $xl
    /// above and below and $l on the right, and $l on the left after the
    /// first column; a border under every row but the last.
    private func table(_ block: MessageRow.Block, width: CGFloat, style: MessageListStyle) -> RowNode {
        let space = style.space
        let maxColumnWidth: CGFloat = 280
        let rows = block.cells ?? []
        let columns = rows.map(\.count).max() ?? 0
        let alignments: [NSTextAlignment] = (0 ..< columns).map { column in
            let align = block.align ?? []
            switch column < align.count ? align[column] : nil {
            case "left": return .left
            case "center": return .center
            case "right": return .right
            default: return .natural
            }
        }
        func padLeft(_ column: Int) -> CGFloat {
            column == 0 ? 0 : space.l
        }
        func cellText(_ row: Int, _ column: Int) -> NSAttributedString {
            let runs = column < rows[row].count ? rows[row][column] : []
            let color = row == 0 ? theme.tertiaryText : theme.primaryText
            return attributedText(runs, style: style, base: .label(style.labelM, color: color))
        }
        // Each cell measured within the cap, as TableBlock measures them.
        var columnWidths = [CGFloat](repeating: 0, count: columns)
        for row in rows.indices {
            for column in 0 ..< columns {
                let pad = padLeft(column) + space.l
                let text = RNText(cellText(row, column), maxWidth: maxColumnWidth - pad, scale: scale)
                columnWidths[column] = max(columnWidths[column], min(pad + text.size.width, maxColumnWidth))
            }
        }
        let tableWidth = max(columnWidths.reduce(0, +), width)
        var rowNodes: [RowNode] = []
        var y: CGFloat = 0
        for row in rows.indices {
            var cells: [RowNode] = []
            var x: CGFloat = 0
            var cellHeight: CGFloat = 0
            for column in 0 ..< columns {
                let innerWidth = max(0, columnWidths[column] - padLeft(column) - space.l)
                // Laid out again at the cell's width, as React Native draws it,
                // so the column's alignment applies.
                let text = RNText(
                    aligned(cellText(row, column), alignments[column]),
                    maxWidth: innerWidth,
                    scale: scale
                )
                let node = trimmed(text, style: style.labelM, x: x + padLeft(column), y: space.xl)
                node.width = innerWidth
                cells.append(node)
                cellHeight = max(cellHeight, space.xl * 2 + trimmedHeight(text, style.labelM))
                x += columnWidths[column]
            }
            let border: CGFloat = row < rows.count - 1 ? 1 : 0
            rowNodes.append(RowNode(
                y: y,
                width: tableWidth,
                height: cellHeight + border,
                content: border > 0 ? .bottomBorder(theme.border) : .none,
                children: cells
            ))
            y += cellHeight + border
        }
        return RowNode(width: width, height: y, content: .scroller(contentWidth: tableWidth), children: rowNodes)
    }

    private func aligned(_ text: NSAttributedString, _ alignment: NSTextAlignment) -> NSAttributedString {
        let result = NSMutableAttributedString(attributedString: text)
        result.enumerateAttribute(.paragraphStyle, in: NSRange(location: 0, length: result.length)) { value, range, _ in
            let paragraph = (value as? NSParagraphStyle)?.mutableCopy() as? NSMutableParagraphStyle ?? NSMutableParagraphStyle()
            paragraph.alignment = alignment
            result.addAttribute(.paragraphStyle, value: paragraph, range: range)
        }
        return result
    }

    /// ContentReference: the kind of thing referred to in the header, what it
    /// resolved to, then any skeleton. With no header, a lone skeleton.
    private func reference(_ block: MessageRow.Block, width: CGFloat, style: MessageListStyle) -> RowNode {
        guard let header = block.header else {
            return block.skeleton.map { referenceSkeleton($0, width: width, style: style) }
                ?? RowNode(width: width, height: 0)
        }
        return referenceFrame(
            width: width,
            icon: MessageIcon(referenceIcon: header.icon),
            title: header.label,
            action: true,
            style: style
        ) { innerWidth in
            var children: [RowNode] = []
            var y: CGFloat = 0
            if let content = block.content {
                let node: RowNode = switch content.kind {
                case "post": self.referencedPost(content, width: innerWidth, style: style)
                case "listItem": self.listItem(content, width: innerWidth, style: style)
                case "gallery": self.galleryContent(content.blocks ?? [], width: innerWidth, style: style)
                default: self.notebookContent(content, width: innerWidth, style: style)
                }
                y += node.height
                children.append(node)
            }
            if let skeleton = block.skeleton {
                let node = self.referenceSkeleton(skeleton, width: innerWidth, style: style)
                node.y = y
                y += node.height
                children.append(node)
            }
            return RowNode(width: innerWidth, height: y, children: children)
        }
    }

    /// ChatReferenceContent: PostReferenceAuthor ($l around it, $2xs below),
    /// then the post's blocks.
    private func referencedPost(_ content: MessageRow.ReferenceContent, width: CGFloat, style: MessageListStyle) -> RowNode {
        let space = style.space
        let author = referenceAuthor(content, width: width - space.l * 2, style: style)
        author.x = space.l
        author.y = space.l
        let blocks = contentBlocks(content.blocks ?? [], width: width, style: style)
        blocks.y = space.l + author.height + space.xxs
        return RowNode(width: width, height: blocks.y + blocks.height, children: [author, blocks])
    }

    /// PostReferenceAuthor: the author's small avatar and name, $m apart.
    private func referenceAuthor(_ content: MessageRow.ReferenceContent, width: CGFloat, style: MessageListStyle) -> RowNode {
        let space = style.space
        let avatarSize = style.smallAvatarSize
        let name = RNText(
            NSAttributedString(string: content.author ?? "", attributes: style.labelM.attributes(color: theme.tertiaryText)),
            maxWidth: max(0, width - avatarSize - space.m),
            maxLines: 1,
            scale: scale
        )
        let nameHeight = trimmedHeight(name, style.labelM)
        let height = max(avatarSize, nameHeight)
        return RowNode(
            width: width,
            height: height,
            children: [
                RowNode(
                    y: (height - avatarSize) / 2,
                    width: avatarSize,
                    height: avatarSize,
                    content: .avatar(authorId: content.authorId ?? "", radius: style.radius.xxs, small: true)
                ),
                trimmed(name, style: style.labelM, x: avatarSize + space.m, y: (height - nameHeight) / 2),
            ]
        )
    }

    /// Blocks inside a reference, with the default renderer's wrapper: $l on
    /// all four sides.
    private func contentBlocks(_ blocks: [MessageRow.Block], width: CGFloat, style: MessageListStyle) -> RowNode {
        let space = style.space
        var children: [RowNode] = []
        var y: CGFloat = 0
        for block in blocks {
            let node: RowNode
            if block.type == "image" {
                // ImageBlock inside a reference, in the default wrapper.
                let image = referenceImage(block, width: width - space.l * 2, radius: style.radius.s)
                image.x = space.l
                image.y = space.l
                node = RowNode(width: width, height: image.height + space.l * 2, children: [image])
            } else {
                node = self.block(block, width: width - space.l, style: style)
                node.x = space.l
            }
            children.append(RowNode(y: y, width: width, height: node.height, children: [node]))
            y += node.height
        }
        return RowNode(width: width, height: y, children: children)
    }

    /// GalleryContentRenderer, large and embedded: images edge to edge, other
    /// blocks with $2xl around them.
    private func galleryContent(_ blocks: [MessageRow.Block], width: CGFloat, style: MessageListStyle) -> RowNode {
        let pad: CGFloat = 24
        var children: [RowNode] = []
        var y: CGFloat = 0
        for block in blocks {
            let node: RowNode
            switch block.type {
            case "image":
                node = referenceImage(block, width: width, radius: 0)
            case "empty":
                node = RowNode(width: width, height: 0)
            default:
                node = self.block(block, width: width - pad, style: style, padding: pad)
                node.x = pad
            }
            children.append(RowNode(y: y, width: width, height: node.height, children: [node]))
            y += node.height
        }
        return RowNode(width: width, height: y, children: children)
    }

    /// ImageBlock inside a reference: as wide as the column but no wider than
    /// the image's pixels, at its ratio; past 250pt tall it is 250pt and as
    /// narrow as the ratio makes it, at the left.
    private func referenceImage(_ block: MessageRow.Block, width columnWidth: CGFloat, radius: CGFloat) -> RowNode {
        let src = block.src ?? ""
        let pixels = imagePixels(block)
        let aspect = pixels.map { $0.width / $0.height } ?? 4 / 3
        var width = min(columnWidth, pixels?.width ?? columnWidth)
        var height = width / aspect
        if height > 250 {
            height = 250
            width = height * aspect
        }
        return RowNode(width: width, height: height, content: .image(src: src, radius: radius))
    }

    /// NoteReferenceContent and NotesSaidReferenceContent: $l around, $m
    /// between the title, the author's line, and six lines of text or the
    /// note's snippet (no taller than 200pt, faded out where it is cut).
    private func notebookContent(_ content: MessageRow.ReferenceContent, width: CGFloat, style: MessageListStyle) -> RowNode {
        let space = style.space
        let innerWidth = width - space.l * 2
        // Texts sit straight in the column, as in the React tree, so they
        // round to the pixel grid as its do.
        var children: [RowNode] = []
        var y = space.l
        func place(_ node: RowNode, height: CGFloat) {
            if children.isEmpty == false { y += space.m }
            node.x += space.l
            node.y += y
            y += height
            children.append(node)
        }
        func text(_ string: String, _ textStyle: MessageListStyle.TextStyle, color: UIColor, maxLines: Int = 0) {
            let text = RNText(
                NSAttributedString(string: string, attributes: textStyle.attributes(color: color)),
                maxWidth: innerWidth,
                maxLines: maxLines,
                scale: scale
            )
            let node = trimmed(text, style: textStyle, x: 0, y: 0)
            node.width = innerWidth
            place(node, height: trimmedHeight(text, textStyle))
        }
        if let title = content.title {
            text(title, style.label3xl, color: theme.primaryText)
        }
        let author = referenceAuthor(content, width: innerWidth, style: style)
        place(author, height: author.height)
        if let body = content.text {
            text(body, style.body, color: theme.primaryText, maxLines: 6)
        } else if let blocks = content.blocks {
            // Out to the card's edges, so the blocks' own $l lines their text up
            // with the title.
            let node = contentBlocks(blocks, width: width, style: style)
            let height = min(node.height, 200)
            var children = [node]
            if node.height > height {
                let fadeHeight: CGFloat = 48
                children.append(RowNode(
                    y: height - fadeHeight,
                    width: width,
                    height: fadeHeight,
                    content: .fade(theme.secondaryBackground)
                ))
            }
            place(
                RowNode(x: -space.l, width: width, height: height, content: .box(fill: nil, radius: 0, clips: true), children: children),
                height: height
            )
        }
        return RowNode(width: width, height: y + space.l, children: children)
    }

    /// A workspace or channel as ListItem draws it in a reference: $l around,
    /// the 48pt icon, $m, then the title and subtitle spaced around its height.
    private func listItem(_ content: MessageRow.ReferenceContent, width: CGFloat, style: MessageListStyle) -> RowNode {
        let space = style.space
        let iconSize: CGFloat = 48
        let mainX = space.l + iconSize + space.m
        let mainWidth = max(0, width - mainX - space.l)
        let title = RNText(
            NSAttributedString(string: content.title ?? "", attributes: style.labelL.attributes(color: theme.primaryText)),
            maxWidth: mainWidth,
            maxLines: 1,
            scale: scale
        )
        // ListItemTitle has 1pt of padding under it.
        var texts = [(title, style.labelL, CGFloat(1))]
        if let subtitle = content.subtitle {
            let text = RNText(
                NSAttributedString(string: subtitle, attributes: style.labelM.attributes(color: theme.tertiaryText)),
                maxWidth: mainWidth,
                maxLines: 1,
                scale: scale
            )
            texts.append((text, style.labelM, 0))
        }
        // justifyContent space-around, in a column as tall as the icon.
        let heights = texts.map { trimmedHeight($0.0, $0.1) + $0.2 }
        let gap = (iconSize - heights.reduce(0, +)) / CGFloat(texts.count)
        var y = gap / 2
        var mainChildren: [RowNode] = []
        for (index, (text, textStyle, _)) in texts.enumerated() {
            let node = trimmed(text, style: textStyle, x: 0, y: y)
            node.width = mainWidth
            mainChildren.append(node)
            y += heights[index] + gap
        }
        var children: [RowNode] = []
        if let icon = content.icon {
            children.append(groupIcon(icon, size: iconSize, style: style))
        }
        children.append(RowNode(x: mainX, y: space.l, width: mainWidth, height: iconSize, children: mainChildren))
        return RowNode(width: width, height: space.l * 2 + iconSize, children: children)
    }

    /// GroupAvatar and ChannelAvatar: the fallback, under the image if there
    /// is one (hidden if it fails to load).
    private func groupIcon(_ icon: MessageRow.GroupIcon, size: CGFloat, style: MessageListStyle) -> RowNode {
        let space = style.space
        let radius = style.radius.s
        let fallback = icon.fallback
        var children: [RowNode] = []
        let fill: UIColor
        if fallback.kind == "faces" {
            // FacePile's grid: up to four 16pt faces, two a row, $xs apart,
            // centred on the secondary background.
            fill = theme.secondaryBackground
            let ids = Array((fallback.contactIds ?? []).prefix(4))
            let face = style.smallAvatarSize
            let rows = stride(from: 0, to: ids.count, by: 2).map { Array(ids[$0 ..< min($0 + 2, ids.count)]) }
            let gridWidth = rows.map { CGFloat($0.count) * face + CGFloat($0.count - 1) * space.xs }.max() ?? 0
            let gridHeight = CGFloat(rows.count) * face + CGFloat(max(0, rows.count - 1)) * space.xs
            var faces: [RowNode] = []
            for (rowIndex, row) in rows.enumerated() {
                for (column, id) in row.enumerated() {
                    faces.append(RowNode(
                        x: CGFloat(column) * (face + space.xs),
                        y: CGFloat(rowIndex) * (face + space.xs),
                        width: face,
                        height: face,
                        content: .avatar(authorId: id, radius: style.radius.xxs, small: true)
                    ))
                }
            }
            children.append(RowNode(
                x: (size - gridWidth) / 2,
                y: (size - gridHeight) / 2,
                width: gridWidth,
                height: gridHeight,
                children: faces
            ))
        } else {
            // TextAvatar: the first letter at 16pt, centred.
            fill = fallback.background.flatMap { UIColor(cssString: $0) } ?? theme.secondaryBackground
            let color = fallback.color.flatMap { UIColor(cssString: $0) } ?? theme.primaryText
            let text = RNText(
                NSAttributedString(string: fallback.text ?? "", attributes: [
                    .font: RNFont.font(family: nil, size: 16, weight: .regular, italic: false),
                    .foregroundColor: color,
                ]),
                maxWidth: size,
                scale: scale
            )
            children.append(RowNode(
                x: (size - text.size.width) / 2,
                y: (size - text.size.height) / 2,
                width: text.size.width,
                height: text.size.height,
                content: .text(text)
            ))
        }
        if let image = icon.image {
            children.append(RowNode(width: size, height: size, content: .image(src: image, radius: radius, cover: true)))
        }
        return RowNode(
            x: space.l,
            y: space.l,
            width: size,
            height: size,
            content: .box(fill: fill, radius: radius, clips: true),
            children: children
        )
    }

    /// ReferenceSkeleton: its own bordered frame, the message centred in it,
    /// under the placeholder icon when it is an error.
    private func referenceSkeleton(_ skeleton: MessageRow.ReferenceSkeleton, width: CGFloat, style: MessageListStyle) -> RowNode {
        let space = style.space
        let border: CGFloat = 1
        let innerWidth = width - border * 2
        let text = RNText(
            NSAttributedString(string: skeleton.message, attributes: style.labelM.attributes(color: theme.tertiaryText)),
            maxWidth: max(0, innerWidth - space.l * 2),
            scale: scale
        )
        let textHeight = trimmedHeight(text, style.labelM)
        var columnChildren: [RowNode] = []
        var columnHeight = textHeight
        var columnWidth = text.size.width
        if skeleton.error == true {
            // customSize [24, 17]: the square icon fits the box's height.
            let iconWidth: CGFloat = 24
            let iconHeight: CGFloat = 17
            columnWidth = max(columnWidth, iconWidth)
            columnChildren.append(RowNode(
                x: (columnWidth - iconWidth) / 2,
                width: iconWidth,
                height: iconWidth,
                children: [RowNode(
                    x: (iconWidth - iconHeight) / 2,
                    y: (iconWidth - iconHeight) / 2,
                    width: iconHeight,
                    height: iconHeight,
                    content: .icon(.placeholder, theme.tertiaryText)
                )]
            ))
            columnHeight += iconWidth + space.l
        }
        columnChildren.append(trimmed(
            text,
            style: style.labelM,
            x: (columnWidth - text.size.width) / 2,
            y: columnHeight - textHeight
        ))
        let column = RowNode(
            x: border + space.l + (innerWidth - space.l * 2 - columnWidth) / 2,
            y: border + space.l,
            width: columnWidth,
            height: columnHeight,
            children: columnChildren
        )
        return RowNode(
            width: width,
            height: border * 2 + space.l * 2 + columnHeight,
            content: .box(
                fill: theme.secondaryBackground,
                radius: style.radius.s,
                border: theme.border,
                borderWidth: border,
                clips: true
            ),
            children: [column]
        )
    }

    /// LinkBlock: the domain in the header; the picture at 2:1, then the site,
    /// the title on one line and the description.
    private func linkCard(_ block: MessageRow.Block, width: CGFloat, style: MessageListStyle) -> RowNode {
        let space = style.space
        guard block.valid == true else {
            return referenceFrame(width: width, icon: .link, title: "Invalid URL", action: false, style: style) { inner in
                let text = RNText(
                    NSAttributedString(
                        string: block.domain ?? "",
                        attributes: style.labelM.attributes(color: self.theme.secondaryText)
                    ),
                    maxWidth: inner - space.xl * 2,
                    scale: self.scale
                )
                return RowNode(
                    width: inner,
                    height: space.xl * 2 + self.trimmedHeight(text, style.labelM),
                    children: [self.trimmed(text, style: style.labelM, x: space.xl, y: space.xl)]
                )
            }
        }
        return referenceFrame(width: width, icon: .link, title: block.domain ?? "", action: false, style: style) { inner in
            var children: [RowNode] = []
            var y: CGFloat = 0
            if let image = block.image {
                let height = inner / 2
                children.append(RowNode(width: inner, height: height, content: .image(src: image, radius: 0, cover: true)))
                y = height
            }
            let textWidth = inner - space.xl * 2
            // The site name is a Text with only a weight: React Native's default
            // 14pt, the font's own line height, untrimmed.
            let site = RNText(
                NSAttributedString(string: block.siteName ?? "", attributes: [
                    .font: RNFont.font(family: nil, size: 14, weight: .medium, italic: false),
                    .foregroundColor: self.theme.secondaryText,
                ]),
                maxWidth: textWidth,
                scale: self.scale
            )
            let title = RNText(
                NSAttributedString(
                    string: block.title ?? "",
                    attributes: style.labelM.attributes(color: self.theme.primaryText)
                ),
                maxWidth: textWidth,
                maxLines: 1,
                scale: self.scale
            )
            var details = [
                RowNode(width: textWidth, height: site.size.height, content: .text(site)),
                self.trimmed(title, style: style.labelM, x: 0, y: site.size.height + space.s),
            ]
            details[1].width = textWidth
            var detailsHeight = site.size.height + space.s + self.trimmedHeight(title, style.labelM)
            if let description = block.description {
                let text = RNText(
                    NSAttributedString(
                        string: description,
                        attributes: style.labelS.attributes(color: self.theme.secondaryText)
                    ),
                    maxWidth: textWidth,
                    scale: self.scale
                )
                let node = self.trimmed(text, style: style.labelS, x: 0, y: detailsHeight + space.xl)
                node.width = textWidth
                details.append(node)
                detailsHeight += space.xl + self.trimmedHeight(text, style.labelS)
            }
            children.append(RowNode(
                x: space.xl,
                y: y + space.xl,
                width: textWidth,
                height: detailsHeight,
                children: details
            ))
            return RowNode(width: inner, height: y + space.xl * 2 + detailsHeight, children: children)
        }
    }

    /// FileUploadPreview: the file icon with its extension, then the name on
    /// one line and the size.
    private func fileCard(_ block: MessageRow.Block, width: CGFloat, style: MessageListStyle) -> RowNode {
        let space = style.space
        return referenceFrame(width: width, icon: .channelNote, title: "File Upload", action: true, style: style) { inner in
            // FilePreview at size m.
            let iconSize: CGFloat = 47
            var iconChildren: [RowNode] = []
            if let uri = style.fileIconUri {
                iconChildren.append(RowNode(
                    width: iconSize,
                    height: iconSize,
                    content: .image(src: uri, radius: 0)
                ))
            }
            if let ext = block.ext {
                let label = RNText(
                    NSAttributedString(string: ext, attributes: [
                        .font: RNFont.font(family: nil, size: 10, weight: .medium, italic: false),
                        .foregroundColor: self.theme.tertiaryText,
                        .kern: -0.5,
                    ]),
                    maxWidth: iconSize,
                    scale: self.scale
                )
                iconChildren.append(RowNode(
                    x: (iconSize - label.size.width) / 2,
                    y: iconSize - 8 - label.size.height,
                    width: label.size.width,
                    height: label.size.height,
                    content: .text(label)
                ))
            }
            let textX = iconSize + space.m
            let textWidth = max(0, inner - space.l * 2 - textX)
            let name = RNText(
                NSAttributedString(
                    string: block.name ?? "",
                    attributes: style.labelXl.attributes(color: self.theme.primaryText)
                ),
                maxWidth: textWidth,
                maxLines: 1,
                truncation: .byTruncatingMiddle,
                scale: self.scale
            )
            var texts = [self.trimmed(name, style: style.labelXl, x: 0, y: 0)]
            texts[0].width = textWidth
            var textsHeight = self.trimmedHeight(name, style.labelXl)
            if let size = block.size {
                let text = RNText(
                    NSAttributedString(string: size, attributes: style.labelM.attributes(color: self.theme.secondaryText)),
                    maxWidth: textWidth,
                    scale: self.scale
                )
                let node = self.trimmed(text, style: style.labelM, x: 0, y: textsHeight + space.xl)
                node.width = textWidth
                texts.append(node)
                textsHeight += space.xl + self.trimmedHeight(text, style.labelM)
            }
            let rowHeight = max(iconSize, textsHeight)
            let row = RowNode(
                x: space.l,
                y: space.l,
                width: inner - space.l * 2,
                height: rowHeight,
                children: [
                    RowNode(width: iconSize, height: iconSize, children: iconChildren),
                    // Centred in the row, as the YStack's justifyContent puts it.
                    RowNode(
                        x: textX,
                        y: (rowHeight - textsHeight) / 2,
                        width: textWidth,
                        height: textsHeight,
                        children: texts
                    ),
                ]
            )
            return RowNode(width: inner, height: space.l * 2 + rowHeight, children: [row])
        }
    }

    /// VoiceMemoBlock: the play button (stop while playing, a spinner while
    /// loading), the waveform filled as far as it has played, the duration or
    /// the time played, and the transcription on one line with "See more".
    private func voiceMemo(_ block: MessageRow.Block, width: CGFloat, style: MessageListStyle) -> RowNode {
        let space = style.space
        let src = block.src ?? ""
        if !src.isEmpty {
            rowsWithVoiceMemo[src, default: []].insert(measuringKey)
        }
        let playback = voiceMemo.flatMap { $0.src == src ? $0 : nil }
        let expanded = expandedTranscriptions.contains(src)
        return referenceFrame(
            width: width,
            icon: nil,
            title: "Voice Memo",
            action: false,
            trailingIcon: .wave,
            centered: true,
            style: style
        ) { inner in
            let contentWidth = inner - space.l * 2
            // The play button: $4xl square on $background, Icon at its default
            // size ($3xl frame, $2xl icon), or ActivityIndicator while loading.
            let button = style.space.xxxxl
            let iconFrame: CGFloat = 32
            let iconSize: CGFloat = 24
            let glyph: RowNode
            switch playback?.status {
            case "loading":
                glyph = RowNode(x: (button - 20) / 2, y: (button - 20) / 2, width: 20, height: 20, content: .spinner)
            default:
                glyph = RowNode(
                    x: (button - iconFrame) / 2 + (iconFrame - iconSize) / 2,
                    y: (button - iconFrame) / 2 + (iconFrame - iconSize) / 2,
                    width: iconSize,
                    height: iconSize,
                    content: .icon(playback?.status == "playing" ? .stop : .play, self.theme.primaryText)
                )
            }
            var playerChildren = [RowNode(
                width: button,
                height: button,
                content: .tap("row:voicememo:\(src)", opacity: 1, style: TapStyle(press: .opacity(0.5))),
                children: [RowNode(
                    width: button,
                    height: button,
                    content: .box(fill: self.theme.background, radius: 8),
                    children: [glyph]
                )]
            )]
            let waveX = button + space.xl
            let lineWidth = contentWidth - waveX
            var waveWidth = lineWidth
            let waveHeight: CGFloat = 22
            var durationNode: RowNode?
            if let duration = block.duration {
                let text = RNText(
                    NSAttributedString(
                        string: playback?.time ?? duration,
                        attributes: style.labelS.attributes(color: self.theme.secondaryText)
                    ),
                    maxWidth: lineWidth,
                    scale: self.scale
                )
                waveWidth = lineWidth - 9 - text.size.width
                durationNode = self.trimmed(
                    text,
                    style: style.labelS,
                    x: waveWidth + 9,
                    y: (waveHeight - self.trimmedHeight(text, style.labelS)) / 2
                )
            }
            let candles = self.candles(block.waveform ?? [], width: waveWidth, height: waveHeight)
            // Tapping or dragging along it seeks, 12pt above and below too.
            var lineChildren = [RowNode(
                width: waveWidth,
                height: waveHeight,
                content: .tap("row:seek:\(block.seconds ?? 0)\u{1f}\(src)", opacity: 1, style: TapStyle(
                    press: .none,
                    slop: UIEdgeInsets(top: 12, left: 0, bottom: 12, right: 0)
                )),
                children: [RowNode(
                    width: waveWidth,
                    height: waveHeight,
                    content: .candles(
                        candles,
                        self.theme.tertiaryText,
                        played: (playback?.played ?? 0) * CGFloat(candles.count),
                        playedColor: self.theme.primaryText
                    )
                )]
            )]
            if let durationNode { lineChildren.append(durationNode) }
            playerChildren.append(RowNode(
                x: waveX,
                y: (button - waveHeight) / 2,
                width: lineWidth,
                height: waveHeight,
                children: lineChildren
            ))
            var children = [RowNode(x: space.l, y: space.l, width: contentWidth, height: button, children: playerChildren)]
            var height = space.l + button
            if let transcription = block.transcription {
                let attributes = style.labelM.attributes(color: self.theme.primaryText)
                if expanded {
                    let text = RNText(
                        NSAttributedString(string: transcription, attributes: attributes),
                        maxWidth: contentWidth,
                        scale: self.scale
                    )
                    let lineHeight = ceil((text.size.height - style.labelM.trimTop) * self.scale) / self.scale
                    children.append(RowNode(
                        x: space.l,
                        y: height + space.l,
                        width: contentWidth,
                        height: lineHeight,
                        children: [self.trimmed(text, style: style.labelM, x: 0, y: 0)]
                    ))
                    height += space.l + lineHeight
                } else {
                    let more = RNText(
                        NSAttributedString(string: "See more", attributes: style.labelM.attributes(color: self.theme.tertiaryText)),
                        maxWidth: contentWidth,
                        scale: self.scale
                    )
                    let textWidth = contentWidth - space.s - more.size.width
                    let text = RNText(
                        NSAttributedString(string: transcription, attributes: attributes),
                        maxWidth: textWidth,
                        maxLines: 1,
                        scale: self.scale
                    )
                    let first = self.trimmed(text, style: style.labelM, x: 0, y: 0)
                    first.width = textWidth
                    let moreNode = self.trimmed(more, style: style.labelM, x: 0, y: 0)
                    // Aligned on their baselines, which for two lines of the same
                    // style puts both at the top, the row keeping the space below.
                    // Measured from the React layout: the row's height is the
                    // text's without its top trim, rounded up to the pixel.
                    let lineHeight = ceil((text.size.height - style.labelM.trimTop) * self.scale) / self.scale
                    children.append(RowNode(
                        x: space.l,
                        y: height + space.l,
                        width: contentWidth,
                        height: lineHeight,
                        children: [first, RowNode(
                            x: textWidth + space.s,
                            y: 0,
                            width: moreNode.width,
                            height: moreNode.height,
                            content: .tap("row:more:\(src)", opacity: 1, style: TapStyle(press: .opacity(0.5))),
                            children: [moreNode]
                        )]
                    ))
                    height += space.l + lineHeight
                }
            }
            return RowNode(width: inner, height: height + space.l, children: children)
        }
    }

    /// Waveform's candles: 3pt wide, 1pt apart, as many as fit, centred
    /// vertically and at least 5pt tall; short memos are padded out.
    private func candles(_ values: [CGFloat], width: CGFloat, height: CGFloat) -> [CGRect] {
        let candleWidth: CGFloat = 3
        let step = candleWidth + 1
        let count = Int(floor(width / step))
        var shown: [CGFloat?] = values
        if values.count < count {
            shown += [CGFloat?](repeating: nil, count: count - values.count)
        } else if values.count > count, count > 0 {
            // simplifyWaveform: averages over equal buckets.
            let bucket = CGFloat(values.count) / CGFloat(count)
            shown = (0 ..< count).map { index in
                let start = Int(floor(CGFloat(index) * bucket))
                let end = Int(floor(CGFloat(index + 1) * bucket))
                let slice = values[start ..< max(start + 1, end)]
                return slice.reduce(0, +) / CGFloat(slice.count)
            }
        }
        let maximum = values.max() ?? 0
        return shown.enumerated().map { index, value in
            let ratio = value.map { maximum == 0 ? 1 : $0 / maximum } ?? 0
            let candleHeight = max(5, height * ratio)
            return CGRect(x: CGFloat(index) * step, y: (height - candleHeight) / 2, width: candleWidth, height: candleHeight)
        }
    }

    /// VideoPreview: the poster at the video's ratio (square when unknown), no
    /// wider than the video, with a play badge and the duration over it.
    private func video(_ block: MessageRow.Block, columnWidth: CGFloat, style: MessageListStyle) -> RowNode {
        let space = style.space
        let known = (block.width ?? 0) > 0 && (block.height ?? 0) > 0
        let aspect = known ? block.width! / block.height! : 1
        let width = known ? min(columnWidth, block.width!) : columnWidth
        let height = width / aspect
        let scrim = UIColor(cssString: style.mediaScrim) ?? UIColor(white: 0, alpha: 0.5)
        var children: [RowNode] = []
        if let poster = block.poster {
            children.append(RowNode(width: width, height: height, content: .image(src: poster, radius: style.radius.m)))
        }
        let badge = space.xxxxl
        let playSize = style.avatarSize
        children.append(RowNode(
            x: (width - badge) / 2,
            y: (height - badge) / 2,
            width: badge,
            height: badge,
            content: .box(fill: scrim, radius: badge / 2),
            children: [RowNode(
                x: (badge - playSize) / 2,
                y: (badge - playSize) / 2,
                width: playSize,
                height: playSize,
                content: .icon(.play, .white)
            )]
        ))
        if let duration = block.duration {
            // A Text with only a size and a weight: untrimmed.
            let text = RNText(
                NSAttributedString(string: duration, attributes: [
                    .font: RNFont.font(family: nil, size: 14, weight: .medium, italic: false),
                    .foregroundColor: UIColor.white,
                ]),
                maxWidth: width,
                scale: scale
            )
            let badgeWidth = text.size.width + space.s * 2
            let badgeHeight = text.size.height + space.xxs * 2
            children.append(RowNode(
                x: width - 8 - badgeWidth,
                y: height - 8 - badgeHeight,
                width: badgeWidth,
                height: badgeHeight,
                content: .box(fill: scrim, radius: style.radius.s),
                children: [RowNode(x: space.s, y: space.xxs, width: text.size.width, height: text.size.height, content: .text(text))]
            ))
        }
        return RowNode(
            width: width,
            height: height,
            content: block.poster == nil ? .box(fill: theme.secondaryBackground, radius: style.radius.m) : .none,
            children: children
        )
    }

    /// Blocks the list does not draw yet.
    private func placeholder(_ label: String, width: CGFloat, style: MessageListStyle) -> RowNode {
        let space = style.space
        let text = RNText(
            NSAttributedString(string: label, attributes: style.labelM.attributes(color: theme.tertiaryText)),
            maxWidth: max(0, width - space.l * 2),
            maxLines: 1,
            scale: scale
        )
        return RowNode(
            width: width,
            height: space.l * 2 + trimmedHeight(text, style.labelM),
            content: .box(fill: theme.secondaryBackground, radius: style.radius.s, border: theme.border, borderWidth: 1),
            children: [trimmed(text, style: style.labelM, x: space.l, y: space.l)]
        )
    }

    /// PostErrorMessage, in place of a deleted, hidden or blocked message:
    /// the icon and the label, then any button, centred with $xl above and below.
    private func notice(_ notice: MessageRow.Notice, width: CGFloat, style: MessageListStyle) -> RowNode {
        let space = style.space
        let icon = style.iconSize
        let text = RNText(
            NSAttributedString(string: notice.label, attributes: style.labelM.attributes(color: theme.tertiaryText)),
            maxWidth: width,
            scale: scale
        )
        let textHeight = trimmedHeight(text, style.labelM)
        let groupHeight = max(icon, textHeight)
        let group = RowNode(
            width: icon + space.s + text.size.width,
            height: groupHeight,
            children: [
                // The XStack stretches its children: the label sits at its top.
                RowNode(width: icon, height: icon, content: .icon(.placeholder, theme.tertiaryText)),
                trimmed(text, style: style.labelM, x: icon + space.s, y: 0),
            ]
        )
        var items = [group]
        if let action = notice.action {
            var attributes = style.labelM.attributes(color: theme.primaryText)
            attributes[.underlineStyle] = NSUnderlineStyle.single.rawValue
            let label = RNText(NSAttributedString(string: action, attributes: attributes), maxWidth: width, scale: scale)
            let labelHeight = trimmedHeight(label, style.labelM)
            let buttonHeight = style.buttonHeight
            items.append(RowNode(
                width: space.xs * 2 + label.size.width,
                height: buttonHeight,
                content: .tap("row:reveal:", opacity: 1, style: TapStyle(press: .opacity(0.7))),
                children: [trimmed(
                    label,
                    style: style.labelM,
                    x: space.xs,
                    y: space.xs + (buttonHeight - space.xs * 2 - labelHeight) / 2
                )]
            ))
        }
        let height = items.map(\.height).max() ?? 0
        let totalWidth = items.map(\.width).reduce(0, +) + space.s * CGFloat(items.count - 1)
        var x = (width - totalWidth) / 2
        for item in items {
            item.x = x
            item.y = space.xl + (height - item.height) / 2
            x += item.width + space.s
        }
        return RowNode(width: width, height: space.xl * 2 + height, children: items)
    }

    // MARK: - Text

    /// A text node with Text's `trimmed` margins: its box starts `y` down, and
    /// the text sits `trimTop` above that.
    private func trimmed(_ text: RNText, style: MessageListStyle.TextStyle, x: CGFloat, y: CGFloat) -> RowNode {
        RowNode(x: x, y: y - style.trimTop, width: text.size.width, height: text.size.height, content: .text(text))
    }

    private func titleHeightOf(_ text: RNText, _ style: MessageListStyle) -> CGFloat {
        trimmedHeight(text, style.labelM)
    }

    private func trimmedHeight(_ text: RNText, _ style: MessageListStyle.TextStyle) -> CGFloat {
        text.size.height - style.trimTop - style.trimBottom
    }

    /// InlineRenderer's styles: bold, italic, strikethrough, CodeText, links
    /// and MentionText.
    private enum TextBase {
        case body(color: UIColor?)
        case header(size: CGFloat)
        case label(MessageListStyle.TextStyle, color: UIColor)
    }

    private func attributedText(
        _ runs: [MessageRow.Run],
        style: MessageListStyle,
        base: TextBase = .body(color: nil)
    ) -> NSAttributedString {
        let result = NSMutableAttributedString()
        for run in runs {
            var attributes: [NSAttributedString.Key: Any]
            if run.code == true {
                attributes = style.monoM.attributes(color: theme.primaryText)
                attributes[.backgroundColor] = theme.secondaryBackground
            } else {
                switch base {
                case let .body(color):
                    attributes = style.body.attributes(
                        color: run.quiet == true ? theme.tertiaryText : color ?? theme.primaryText,
                        weight: run.bold == true ? .bold : nil,
                        italic: run.italic == true
                    )
                case let .label(textStyle, color):
                    attributes = textStyle.attributes(
                        color: run.quiet == true ? theme.tertiaryText : color,
                        weight: run.bold == true ? .bold : nil,
                        italic: run.italic == true
                    )
                case let .header(size):
                    // Only a size, a weight and a colour: no line height or
                    // letter spacing.
                    attributes = [
                        .font: RNFont.font(family: nil, size: size, weight: .bold, italic: run.italic == true),
                        .foregroundColor: run.quiet == true ? theme.tertiaryText : theme.primaryText,
                    ]
                }
            }
            if run.strike == true {
                attributes[.strikethroughStyle] = NSUnderlineStyle.single.rawValue
            }
            if let link = run.link {
                attributes[.underlineStyle] = NSUnderlineStyle.single.rawValue
                attributes[.tlonPress] = "url\u{1F}\(link)"
            }
            if let mention = run.mention {
                attributes[.foregroundColor] = theme.positiveActionText
                attributes[.backgroundColor] = theme.positiveBackground
                attributes[.tlonPress] = run.groupMention == true
                    ? "groupmention\u{1F}\(mention)"
                    : "mention\u{1F}\(mention)"
            }
            result.append(NSAttributedString(string: run.text, attributes: attributes))
        }
        return result
    }
}

// MARK: - Rounding

extension MessageRowLayout {
    /// Rounds the boxes for a row whose unrounded top sits `offset` below the
    /// rounded top it is drawn at, as Yoga's roundLayoutResultsToPixelGrid
    /// does: each position is rounded relative to its parent (down, for text),
    /// and each size from its unrounded absolute edges.
    func drawItems(offset: CGFloat, scale: CGFloat) -> [RowDrawItem] {
        var items: [RowDrawItem] = []
        let origin = CGPoint(x: PixelGrid.round(root.x, scale: scale, text: false), y: 0)
        for child in root.children {
            emit(
                child,
                parentUnrounded: CGPoint(x: root.x, y: offset),
                parentRounded: origin,
                clip: nil,
                scroller: nil,
                scale: scale,
                into: &items
            )
        }
        return items
    }

    private func emit(
        _ node: RowNode,
        parentUnrounded: CGPoint,
        parentRounded: CGPoint,
        clip: RowClip?,
        scroller: Int?,
        group: (id: Int, opacity: CGFloat)? = nil,
        unlessLoaded: String? = nil,
        scale: CGFloat,
        into items: inout [RowDrawItem]
    ) {
        let text = node.isText
        let unrounded = CGPoint(x: parentUnrounded.x + node.x, y: parentUnrounded.y + node.y)
        let origin = CGPoint(
            x: parentRounded.x + PixelGrid.round(node.x, scale: scale, text: text),
            y: parentRounded.y + PixelGrid.round(node.y, scale: scale, text: text)
        )
        let size = CGSize(
            width: PixelGrid.roundSize(start: unrounded.x, length: node.width, scale: scale, text: text),
            height: PixelGrid.roundSize(start: unrounded.y, length: node.height, scale: scale, text: text)
        )
        let frame = CGRect(origin: origin, size: size)
        var childClip = clip
        var childGroup = group
        var childUnlessLoaded = unlessLoaded
        func item(_ content: RowNode.Content) -> RowDrawItem {
            var item = RowDrawItem(frame: frame, content: content, clip: clip, scroller: scroller)
            item.group = group?.id
            item.groupOpacity = group?.opacity ?? 1
            item.unlessLoaded = unlessLoaded
            return item
        }
        switch node.content {
        case .none:
            break
        case let .fallback(src):
            childUnlessLoaded = src
        case .scroller:
            // Its children are placed in the scroller, from its content's
            // origin, and drawn there.
            let index = items.filter(\.isScroller).count
            items.append(RowDrawItem(frame: frame, content: node.content, clip: clip, scroller: scroller))
            for child in node.children {
                emit(child, parentUnrounded: unrounded, parentRounded: .zero, clip: nil, scroller: index, scale: scale, into: &items)
            }
            return
        case let .tap(_, opacity, _):
            childGroup = (items.filter(\.isTap).count, opacity)
            var tap = item(node.content)
            tap.group = childGroup?.id
            tap.groupOpacity = opacity
            items.append(tap)
        case let .box(_, radius, _, borderWidth, clips):
            items.append(item(node.content))
            if clips {
                childClip = RowClip(
                    rect: frame.insetBy(dx: borderWidth, dy: borderWidth),
                    radius: max(0, radius - borderWidth)
                ).inside(clip)
            }
        default:
            items.append(item(node.content))
        }
        for child in node.children {
            emit(
                child,
                parentUnrounded: unrounded,
                parentRounded: origin,
                clip: childClip,
                scroller: scroller,
                group: childGroup,
                unlessLoaded: childUnlessLoaded,
                scale: scale,
                into: &items
            )
        }
    }
}

enum PixelGrid {
    /// Yoga's roundValueToPixelGrid.
    static func round(_ value: CGFloat, scale: CGFloat, forceCeil: Bool = false, forceFloor: Bool = false) -> CGFloat {
        var scaled = Double(value * scale)
        var fraction = scaled.truncatingRemainder(dividingBy: 1)
        if fraction < 0 { fraction += 1 }
        if abs(fraction) < 0.0001 {
            scaled -= fraction
        } else if abs(fraction - 1) < 0.0001 {
            scaled = scaled - fraction + 1
        } else if forceCeil {
            scaled = scaled - fraction + 1
        } else if forceFloor {
            scaled -= fraction
        } else {
            scaled = scaled - fraction + (fraction > 0.5 || abs(fraction - 0.5) < 0.0001 ? 1 : 0)
        }
        return CGFloat(scaled) / scale
    }

    /// Positions: text rounds down, everything else to the nearest pixel.
    static func round(_ value: CGFloat, scale: CGFloat, text: Bool) -> CGFloat {
        round(value, scale: scale, forceFloor: text)
    }

    /// Sizes, from the unrounded absolute edges, as Yoga sets them.
    static func roundSize(start: CGFloat, length: CGFloat, scale: CGFloat, text: Bool) -> CGFloat {
        let scaledLength = Double(length * scale)
        let fractional = abs(scaledLength.rounded() - scaledLength) >= 0.0001
        let end = round(start + length, scale: scale, forceCeil: text && fractional, forceFloor: text && !fractional)
        return end - round(start, scale: scale, forceFloor: text)
    }
}

// MARK: - Drawing

/// Draws a row's items. One draw call per row keeps scrolling cheap.
final class MessageRowView: UIView {
    var items: [RowDrawItem] = [] {
        didSet {
            drawsAvatars = items.contains { if case .avatar = $0.content { return true } else { return false } }
            drawsFallbacks = items.contains { $0.unlessLoaded != nil }
            setNeedsDisplay()
        }
    }

    private(set) var drawsAvatars = false
    private(set) var drawsFallbacks = false

    /// The held tap target's group and how it looks while held.
    var pressed: (group: Int, press: TapStyle.Press)? {
        didSet { setNeedsDisplay() }
    }

    weak var avatars: MessageAvatarStore?
    /// For drawing fallbacks once their image has failed.
    weak var images: MessageImageStore?

    override init(frame: CGRect) {
        super.init(frame: frame)
        isOpaque = true
        contentMode = .redraw
    }

    @available(*, unavailable)
    required init?(coder _: NSCoder) {
        fatalError("init(coder:) has not been implemented")
    }

    override func draw(_ rect: CGRect) {
        guard let context = UIGraphicsGetCurrentContext() else { return }
        var openGroup: Int?
        for item in items {
            if item.group != openGroup {
                if openGroup != nil {
                    context.endTransparencyLayer()
                    context.restoreGState()
                    openGroup = nil
                }
                var alpha = item.groupOpacity
                if let pressed, pressed.group == item.group, case let .opacity(value) = pressed.press {
                    alpha *= value
                }
                if let group = item.group, alpha < 1 {
                    context.saveGState()
                    context.setAlpha(alpha)
                    context.beginTransparencyLayer(auxiliaryInfo: nil)
                    openGroup = group
                }
            }
            guard item.frame.intersects(rect) else { continue }
            if let src = item.unlessLoaded, images?.hasFailed(src) != true { continue }
            context.saveGState()
            if let clip = item.clip {
                context.addPath(clip.path)
                context.clip()
            }
            draw(item, in: context)
            context.restoreGState()
        }
        if openGroup != nil {
            context.endTransparencyLayer()
            context.restoreGState()
        }
    }

    private func draw(_ item: RowDrawItem, in context: CGContext) {
        let frame = item.frame
        switch item.content {
        case .none:
            break
        case let .text(text, inset):
            text.draw(at: CGPoint(x: frame.minX + inset.x, y: frame.minY + inset.y))
        case let .box(fill, radius, border, borderWidth, _):
            // As a CALayer draws its background and border inside its bounds.
            if let fill {
                context.addPath(circularRoundedRect(frame, radius: radius))
                context.setFillColor(fill.cgColor)
                context.fillPath()
            }
            if let border, borderWidth > 0 {
                // A border is a whole number of pixels: 1.5pt is 5px at 3x.
                let scale = UIScreen.main.scale
                let width = (borderWidth * scale).rounded() / scale
                let inset = frame.insetBy(dx: width / 2, dy: width / 2)
                context.addPath(circularRoundedRect(inset, radius: max(0, radius - width / 2)))
                context.setLineWidth(width)
                context.setStrokeColor(border.cgColor)
                context.strokePath()
            }
        case let .bottomBorder(color):
            context.setFillColor(color.cgColor)
            context.fill(CGRect(x: frame.minX, y: frame.maxY - 1, width: frame.width, height: 1))
        case let .avatar(authorId, radius, small):
            guard let look = avatars?.look(for: authorId, small: small) else { break }
            drawAvatar(look, in: frame, radius: radius, context: context)
        case let .ring(color, width, radius):
            let inset = frame.insetBy(dx: width / 2, dy: width / 2)
            context.addPath(circularRoundedRect(inset, radius: max(0, radius - width / 2)))
            context.setLineWidth(width)
            context.setStrokeColor(color.cgColor)
            context.strokePath()
        case .tap:
            // A pressStyle background, under what the target draws.
            if let pressed, pressed.group == item.group, case let .fill(color, radius) = pressed.press {
                context.addPath(circularRoundedRect(frame, radius: radius))
                context.setFillColor(color.cgColor)
                context.fillPath()
            }
        case .image, .scroller, .spinner, .fallback, .hosted, .marker:
            // Views in MessageListCell, or only a marker for its subtree.
            break
        case let .fade(color):
            let colors = [color.withAlphaComponent(0).cgColor, color.cgColor] as CFArray
            guard let gradient = CGGradient(colorsSpace: nil, colors: colors, locations: nil) else { break }
            context.clip(to: frame)
            context.drawLinearGradient(
                gradient,
                start: CGPoint(x: frame.midX, y: frame.minY),
                end: CGPoint(x: frame.midX, y: frame.maxY),
                options: []
            )
        case let .topBorder(color):
            context.setFillColor(color.cgColor)
            context.fill(CGRect(x: frame.minX, y: frame.minY, width: frame.width, height: 1))
        case let .sigil(svg):
            guard let image = MessageRowView.sigil(svg) else { break }
            let scale = UIScreen.main.scale
            image.draw(at: CGPoint(
                x: frame.minX + PixelGrid.round((frame.width - image.size.width) / 2, scale: scale, text: false),
                y: frame.minY + PixelGrid.round((frame.height - image.size.height) / 2, scale: scale, text: false)
            ))
        case let .candles(rects, color, played, playedColor):
            for (fill, range) in [(playedColor, rects.indices.filter { CGFloat($0) < played }),
                                  (color, rects.indices.filter { CGFloat($0) >= played })]
                where !range.isEmpty
            {
                context.setFillColor(fill.cgColor)
                for index in range {
                    let candle = rects[index].offsetBy(dx: frame.minX, dy: frame.minY)
                    context.addPath(circularRoundedRect(candle, radius: candle.width / 2))
                }
                context.fillPath()
            }
        case let .icon(icon, color):
            icon.draw(in: frame, color: color, context: context)
        }
    }

    private static var sigils: [String: UIImage] = [:]

    /// A sigil SVG rendered once, for the avatars cards draw themselves.
    static func sigil(_ svg: String) -> UIImage? {
        if let image = sigils[svg] { return image }
        let image = SigilSVG.render(svg, scale: UIScreen.main.scale)
        sigils[svg] = image
        return image
    }

    private func drawAvatar(_ look: MessageAvatarStore.Look, in frame: CGRect, radius: CGFloat, context: CGContext) {
        context.addPath(circularRoundedRect(frame, radius: radius))
        context.clip()
        if let background = look.background {
            context.setFillColor(background.cgColor)
            context.fill(frame)
        }
        if let image = look.image {
            // expo-image's `contentFit="cover"`.
            let ratio = max(frame.width / image.size.width, frame.height / image.size.height)
            let size = CGSize(width: image.size.width * ratio, height: image.size.height * ratio)
            image.draw(in: CGRect(
                x: frame.midX - size.width / 2,
                y: frame.midY - size.height / 2,
                width: size.width,
                height: size.height
            ))
        } else if let sigil = look.sigil {
            // Centred, as the avatar frame centres the sigil's view.
            let scale = UIScreen.main.scale
            sigil.draw(at: CGPoint(
                x: frame.minX + PixelGrid.round((frame.width - sigil.size.width) / 2, scale: scale, text: false),
                y: frame.minY + PixelGrid.round((frame.height - sigil.size.height) / 2, scale: scale, text: false)
            ))
        }
    }
}

/// Icons from packages/ui/src/assets/icons, drawn from their 24×24 SVGs with
/// the stroke colour Icon gives them.
enum MessageIcon: Equatable {
    case placeholder
    case chevronRight
    case redo
    case link
    case channelNote
    case arrowRef
    case play
    case stop
    case wave
    case channelTalk
    case channelGalleries
    case channelNotebooks
    case discover
    case face
    case bulletin
    case folder
    /// An icon from MessageIconShapes, by its Icon name.
    case named(String)
    /// A bundled service logo, in its own colours, by provider id.
    case logo(String)

    /// The icons a reference's header names (NativeReferenceIcon).
    init(referenceIcon name: String) {
        switch name {
        case "gallery": self = .channelGalleries
        case "notebook": self = .channelNotebooks
        case "group": self = .discover
        case "face": self = .face
        case "bulletin": self = .bulletin
        case "folder": self = .folder
        default: self = .channelTalk
        }
    }

    func draw(in frame: CGRect, color: UIColor, context: CGContext) {
        if case let .named(name) = self {
            MessageIconShapes.all[name]?.draw(in: frame, color: color, context: context)
            return
        }
        if case let .logo(id) = self {
            MessageIconShapes.logos[id]?.draw(in: frame, color: color, context: context)
            return
        }
        // Wave.svg is drawn on a 14pt grid, the others on 24pt.
        let unit = frame.width / (self == .wave ? 14 : 24)
        let point = { (x: CGFloat, y: CGFloat) in CGPoint(x: frame.minX + x * unit, y: frame.minY + y * unit) }
        let path = CGMutablePath()
        // Shapes the SVG fills rather than strokes.
        let fills = CGMutablePath()
        var fillRule: CGPathFillRule = .winding
        let transform = CGAffineTransform(translationX: frame.minX, y: frame.minY).scaledBy(x: unit, y: unit)
        // Path data in the icon's 24×24 space.
        let svg = { (data: String) in
            let local = CGMutablePath()
            SigilSVG.addPathData(data, to: local)
            path.addPath(local, transform: transform)
        }
        let svgFill = { (data: String) in
            let local = CGMutablePath()
            SigilSVG.addPathData(data, to: local)
            fills.addPath(local, transform: transform)
        }
        var lineWidth: CGFloat = 1.6
        var lineJoin: CGLineJoin = .round
        var filled = false
        switch self {
        case .named, .logo:
            return
        case .placeholder:
            path.addPath(circularRoundedRect(
                CGRect(x: frame.minX + 2.8 * unit, y: frame.minY + 2.8 * unit, width: 18.4 * unit, height: 18.4 * unit),
                radius: 3.2 * unit
            ))
            for corner in [(16.0, 8.0), (8.0, 8.0), (8.0, 16.0), (16.0, 16.0)] {
                path.move(to: point(12, 12))
                path.addLine(to: point(corner.0, corner.1))
            }
        case .chevronRight:
            path.move(to: point(9, 5))
            path.addLine(to: point(16, 12))
            path.addLine(to: point(9, 19))
        case .link:
            svg(
                "M11 5V5C13.2091 2.79086 16.7909 2.79086 19 5V5C21.2091 7.20914 21.2091 10.7909 19 13V13"
                    + "M13 19V19C10.7909 21.2091 7.20914 21.2091 5 19V19C2.79086 16.7909 2.79086 13.2091 5 11V11"
                    + "M14 10L9.5 14.5"
            )
        case .channelNote:
            svg(
                "M9.68701 3.44437C10.0996 3.03179 10.6592 2.8 11.2426 2.8H12H17C18.215 2.8 19.2 3.78497 19.2 5"
                    + "V19C19.2 20.215 18.215 21.2 17 21.2H7C5.78497 21.2 4.8 20.215 4.8 19V10V9.24264"
                    + "C4.8 8.65916 5.03179 8.09959 5.44437 7.68701L9.68701 3.44437Z"
            )
            lineJoin = .miter
        case .play:
            svg("M8 7L17 12L8 17V7Z")
            filled = true
        case .stop:
            // Stop.svg: filled only, no stroke.
            svgFill("M7 9C7 7.89543 7.89543 7 9 7H15C16.1046 7 17 7.89543 17 9V15C17 16.1046 16.1046 17 15 17H9C7.89543 17 7 16.1046 7 15V9Z")
        case .wave:
            svg("M0.6 5.475V7.725M3.6 0.6V12.6M6.6 4.35V8.85M9.6 2.1V11.1M12.6 5.1V8.1")
            lineWidth = 1.2
        case .arrowRef:
            svg("M20 4H8M20 4V16M20 4L4 20")
            lineWidth = 2.2
        case .redo:
            path.move(to: point(20, 10))
            path.addLine(to: point(15, 5))
            path.move(to: point(20, 10))
            path.addLine(to: point(15, 15))
            path.move(to: point(20, 10))
            path.addLine(to: point(8.5, 10))
            path.addCurve(to: point(4, 14.5), control1: point(6.01472, 10), control2: point(4, 12.0147))
            path.addCurve(to: point(8.5, 19), control1: point(4, 16.9853), control2: point(6.01472, 19))
            path.addLine(to: point(10.5, 19))
        case .channelTalk:
            svgFill(
                "M12.9363 18.9622L12.8715 18.1649C12.7458 18.1751 12.6244 18.2149 12.5171 18.2809L12.9363 18.9622Z"
                    + "M8.97581 18.5847L9.74503 18.8044C9.86622 18.3803 9.62118 17.938 9.19728 17.8159L8.97581 18.5847Z"
                    + "M8 22L7.23078 21.7802C7.1401 22.0976 7.25365 22.4381 7.51667 22.6375C7.77968 22.8369 8.13817 22.8543 8.41928 22.6813L8 22Z"
                    + "M20.2 11C20.2 15.041 17.0867 17.8219 12.8715 18.1649L13.0012 19.7596C17.8471 19.3653 21.8 16.0609 21.8 11H20.2Z"
                    + "M12 3.8C16.6509 3.8 20.2 6.69471 20.2 11H21.8C21.8 5.58508 17.2902 2.2 12 2.2V3.8Z"
                    + "M3.8 11C3.8 6.69471 7.3491 3.8 12 3.8V2.2C6.70977 2.2 2.2 5.58508 2.2 11H3.8Z"
                    + "M9.19728 17.8159C6.00302 16.8957 3.8 14.4131 3.8 11H2.2C2.2 15.2324 4.98274 18.2668 8.75434 19.3534L9.19728 17.8159Z"
                    + "M8.76922 22.2198L9.74503 18.8044L8.2066 18.3649L7.23078 21.7802L8.76922 22.2198Z"
                    + "M12.5171 18.2809L7.58072 21.3187L8.41928 22.6813L13.3556 19.6436L12.5171 18.2809Z"
            )
        case .channelGalleries:
            svgFill(
                "M7.0164 15H5C3.34315 15 2 13.6569 2 12V5C2 3.34315 3.34315 2 5 2H12C13.6569 2 15 3.34315 15 5V7.0164"
                    + "C18.909 7.27369 22 10.5259 22 14.5C22 18.6421 18.6421 22 14.5 22C10.5259 22 7.27369 18.909 7.0164 15Z"
                    + "M13.4 7.0801V7.0164V5C13.4 4.2268 12.7732 3.6 12 3.6H5C4.2268 3.6 3.6 4.2268 3.6 5V12"
                    + "C3.6 12.7732 4.2268 13.4 5 13.4H7.0164H7.0801C7.55947 10.1384 10.1384 7.55947 13.4 7.0801Z"
                    + "M20.4 14.5C20.4 17.7585 17.7585 20.4 14.5 20.4C11.2415 20.4 8.6 17.7585 8.6 14.5"
                    + "C8.6 11.2415 11.2415 8.6 14.5 8.6C17.7552 8.6 20.3947 11.2363 20.4 14.4903"
                    + "C20.4 14.4935 20.4 14.4968 20.4 14.5Z"
            )
            fillRule = .evenOdd
        case .channelNotebooks:
            path.addPath(circularRoundedRect(
                CGRect(x: frame.minX + 4.8 * unit, y: frame.minY + 2.8 * unit, width: 15.4 * unit, height: 18.4 * unit),
                radius: 2.2 * unit
            ))
            for y in [7.0, 12.0, 17.0] {
                path.move(to: point(3, y))
                path.addLine(to: point(7, y))
            }
        case .face:
            svg("M16 10V7M8 10V7M16 16.0002C14 18 10 18 8 16")
        case .folder:
            svg(
                "M3 6C3 4.89543 3.89543 4 5 4H7.72987C8.22555 4 8.70357 4.18407 9.07124 4.51651L9.92876 5.29189"
                    + "C10.2964 5.62433 10.7744 5.8084 11.2701 5.8084H19C20.1046 5.8084 21 6.70383 21 7.8084V8V18"
                    + "C21 19.1046 20.1046 20 19 20H12H5C3.89543 20 3 19.1046 3 18V8V6Z"
                    + "M5.77222 9.12042L18.5107 9.12042"
            )
            lineJoin = .miter
        case .bulletin:
            svg(
                "M12 3.13928H5C3.89543 3.13928 3 4.03471 3 5.13928V7.56964V18.8607C3 19.9653 3.89543 20.8607 5 20.8607"
                    + "H12H19C20.1046 20.8607 21 19.9653 21 18.8607V7.56964V5.13928C21 4.03471 20.1046 3.13928 19 3.13928H12Z"
                    + "M6.8021 16.9651L17.4423 16.993"
            )
            // The SVG strokes the inner rectangle at twice the width inside a
            // mask of itself: a border of the usual width, inside it.
            path.addPath(circularRoundedRect(
                CGRect(x: frame.minX + 6.8 * unit, y: frame.minY + 6.8 * unit, width: 10.4 * unit, height: 6.4 * unit),
                radius: 0.2 * unit
            ))
            lineJoin = .miter
        case .discover:
            path.addEllipse(in: CGRect(x: frame.minX + 3 * unit, y: frame.minY + 3 * unit, width: 18 * unit, height: 18 * unit))
            svgFill(
                "M15.971 7.61739C16.2388 7.45671 16.5433 7.76119 16.3826 8.02899L13.2886 13.1857"
                    + "C13.2633 13.2279 13.2279 13.2633 13.1857 13.2886L8.02899 16.3826"
                    + "C7.76119 16.5433 7.45671 16.2388 7.61739 15.971L10.7114 10.8143"
                    + "C10.7367 10.7721 10.7721 10.7367 10.8143 10.7114L15.971 7.61739Z"
            )
            fillRule = .evenOdd
        }
        if !fills.isEmpty {
            context.addPath(fills)
            context.setFillColor(color.cgColor)
            context.fillPath(using: fillRule)
        }
        if filled {
            context.addPath(path)
            context.setFillColor(color.cgColor)
            context.fillPath()
        }
        guard !path.isEmpty else { return }
        context.saveGState()
        context.setStrokeColor(color.cgColor)
        context.setLineWidth(lineWidth * unit)
        context.setLineCap(.round)
        context.setLineJoin(lineJoin)
        if !filled {
            // react-native-svg strokes a path with no fill inside a clip to
            // its own stroked outline (RNSVGRenderable's renderLayerTo), which
            // applies the edges' antialiasing twice: its strokes look thinner.
            context.addPath(path)
            context.replacePathWithStrokedPath()
            context.clip()
        }
        context.addPath(path)
        context.strokePath()
        context.restoreGState()
    }
}

/// A rectangle with circular corners, as a CALayer's default `cornerCurve`
/// and SVG's `rx` draw them, with the radius clamped to half the shorter side.
/// (UIBezierPath's rounded rectangles use continuous corners instead.)
func circularRoundedRect(_ rect: CGRect, radius: CGFloat) -> CGPath {
    let radius = max(0, min(radius, rect.width / 2, rect.height / 2))
    return CGPath(roundedRect: rect, cornerWidth: radius, cornerHeight: radius, transform: nil)
}

/// How one shape of an SVG icon is painted.
struct MessageIconPaint {
    let fill: Bool
    let evenOdd: Bool
    let stroke: Bool
    let strokeWidth: CGFloat
    let cap: CGLineCap
    let join: CGLineJoin
    /// A logo's own colour, used in place of the icon's.
    var color: CGColor?
}

/// One element of an SVG icon, in its viewBox's units.
enum MessageIconShape {
    case path(String, MessageIconPaint)
    case circle(cx: CGFloat, cy: CGFloat, r: CGFloat, MessageIconPaint)
    case rect(x: CGFloat, y: CGFloat, width: CGFloat, height: CGFloat, radius: CGFloat, MessageIconPaint)
    /// An element with `transform="translate(dx, dy)"`.
    indirect case translated(dx: CGFloat, dy: CGFloat, MessageIconShape)

    /// Its outline in viewBox units, and how it is painted.
    var outline: (path: CGPath, paint: MessageIconPaint) {
        let path = CGMutablePath()
        switch self {
        case let .path(data, paint):
            SigilSVG.addPathData(data, to: path)
            return (path, paint)
        case let .circle(cx, cy, r, paint):
            path.addEllipse(in: CGRect(x: cx - r, y: cy - r, width: r * 2, height: r * 2))
            return (path, paint)
        case let .rect(x, y, width, height, radius, paint):
            path.addPath(circularRoundedRect(CGRect(x: x, y: y, width: width, height: height), radius: radius))
            return (path, paint)
        case let .translated(dx, dy, shape):
            let (inner, paint) = shape.outline
            path.addPath(inner, transform: CGAffineTransform(translationX: dx, y: dy))
            return (path, paint)
        }
    }
}

/// An SVG icon (MessageIconShapes), drawn as react-native-svg draws it: each
/// element filled, then stroked, a stroke-only element inside a clip to its
/// own stroked outline; the viewBox fitted and centred in the frame.
struct MessageIconDrawing {
    /// The viewBox's width, and its height when that differs.
    let size: CGFloat
    var height: CGFloat?
    let shapes: [MessageIconShape]

    func draw(in frame: CGRect, color: UIColor, context: CGContext) {
        let width = size
        let height = height ?? size
        let unit = min(frame.width / width, frame.height / height)
        let transform = CGAffineTransform(
            translationX: frame.midX - width * unit / 2,
            y: frame.midY - height * unit / 2
        ).scaledBy(x: unit, y: unit)
        for shape in shapes {
            let (local, paint) = shape.outline
            let path = CGMutablePath()
            path.addPath(local, transform: transform)
            if paint.fill {
                context.addPath(path)
                context.setFillColor(paint.color ?? color.cgColor)
                context.fillPath(using: paint.evenOdd ? .evenOdd : .winding)
            }
            guard paint.stroke else { continue }
            context.saveGState()
            context.setStrokeColor(color.cgColor)
            context.setLineWidth(paint.strokeWidth * unit)
            context.setLineCap(paint.cap)
            context.setLineJoin(paint.join)
            if !paint.fill {
                context.addPath(path)
                context.replacePathWithStrokedPath()
                context.clip()
            }
            context.addPath(path)
            context.strokePath()
            context.restoreGState()
        }
    }
}
