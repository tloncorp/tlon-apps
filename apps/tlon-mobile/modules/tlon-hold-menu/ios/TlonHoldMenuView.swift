import ExpoModulesCore
import UIKit

// The system context menu on whatever React Native draws inside: a hold lifts
// the view and opens the menu beside it, in Liquid Glass where iOS has it.
final class TlonHoldMenuView: ExpoView, UIContextMenuInteractionDelegate {
    let onSelect = EventDispatcher()

    var items: [TlonHoldMenuItem] = []
    var previewCornerRadius: CGFloat = 12

    // Picked while the menu is still on screen; reported once it has gone, so
    // whatever the item opens isn't presented under a closing menu.
    private var pendingKey: String?

    required init(appContext: AppContext? = nil) {
        super.init(appContext: appContext)
        addInteraction(UIContextMenuInteraction(delegate: self))
    }

    func contextMenuInteraction(
        _: UIContextMenuInteraction,
        configurationForMenuAtLocation _: CGPoint
    ) -> UIContextMenuConfiguration? {
        guard !items.isEmpty else { return nil }
        let items = items
        return UIContextMenuConfiguration(identifier: nil, previewProvider: nil) { [weak self] _ in
            UIMenu(children: items.map { item in
                UIAction(
                    title: item.title,
                    image: item.systemImage.flatMap { UIImage(systemName: $0) },
                    attributes: item.destructive ? .destructive : []
                ) { _ in
                    self?.pendingKey = item.key
                }
            })
        }
    }

    func contextMenuInteraction(
        _: UIContextMenuInteraction,
        previewForHighlightingMenuWithConfiguration _: UIContextMenuConfiguration
    ) -> UITargetedPreview? {
        let parameters = UIPreviewParameters()
        parameters.visiblePath = UIBezierPath(
            roundedRect: bounds,
            cornerRadius: previewCornerRadius
        )
        return UITargetedPreview(view: self, parameters: parameters)
    }

    func contextMenuInteraction(
        _: UIContextMenuInteraction,
        willEndFor _: UIContextMenuConfiguration,
        animator: UIContextMenuInteractionAnimating?
    ) {
        let report = { [weak self] in
            guard let self, let key = pendingKey else { return }
            pendingKey = nil
            onSelect(["key": key])
        }
        if let animator {
            animator.addCompletion(report)
        } else {
            report()
        }
    }
}
