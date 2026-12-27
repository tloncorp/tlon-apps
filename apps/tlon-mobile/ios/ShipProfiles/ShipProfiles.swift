import Foundation
import React
import UIKit
import UserNotifications

@objc(ShipProfiles)
final class ShipProfiles: NSObject {
    private static let loader = ShipProfileStore.Loader(open: ShipKeychain.open)
    private static var store: ShipProfileStore? { loader.load() }
    private let activation = ShipProfiles.store?.activation
    @MainActor private static var cover: UIWindow?
    @MainActor private var pendingSelection: ShipProfileStore.Activation?

    private var state: ShipDirectory? {
        guard let activation else { return nil }
        return Self.store?.read(activation)
    }

    private static var now: Int64 { Int64(Date().timeIntervalSince1970 * 1000) }

    @objc func getProfileId() -> String { activation?.id ?? "locked" }

    @objc func retryUnlock() {
        // JS chooses its database and storage prefix once per host.
        guard activation == nil, Self.store != nil else { return }
        DispatchQueue.main.async {
            RCTTriggerReloadCommandListeners("Reopen saved ships after unlock")
        }
    }

    @objc func getSession() -> String { state?.selected?.session ?? "" }

    @objc func getSnapshot() -> String {
        guard let activation, let snapshot = try? state?.snapshot(switched: activation.switched) else {
            return #"{"active":"locked","profiles":[],"separateAlerts":true}"#
        }
        return snapshot
    }

    @objc func setSession(_ session: String) -> NSNumber {
        guard let activation, let store = Self.store else { return false }
        if session == state?.selected?.session { return true }
        do {
            try store.update(activation) { try $0.save(session, now: Self.now) }
            return true
        } catch {
            return false
        }
    }

    @objc(refreshCookie:url:cookie:)
    func refreshCookie(ship: String, url: String, cookie: String) -> NSNumber {
        guard let activation, let store = Self.store else { return false }
        do {
            try store.update(activation) { try $0.refresh(ship: ship, url: url, cookie: cookie) }
            return true
        } catch {
            return false
        }
    }

    @objc func cookieForURL(_ address: String) -> String {
        guard let activation, let url = URL(string: address) else { return "" }
        return Self.store?.cookie(activation, for: url) ?? ""
    }

    @objc(select:adding:remove:dark:resolver:rejecter:)
    func select(target: String, adding: String?, remove: Bool, dark: Bool,
                resolver resolve: @escaping RCTPromiseResolveBlock,
                rejecter reject: @escaping RCTPromiseRejectBlock) {
        DispatchQueue.main.async {
            guard let store = Self.store, let activation = self.activation,
                  let old = store.read(activation),
                  let scene = UIApplication.shared.connectedScenes.compactMap({ $0 as? UIWindowScene })
                    .first(where: { $0.activationState == .foregroundActive || $0.activationState == .foregroundInactive })
            else {
                reject("E_SELECT", "Reopen the app to switch ships.", nil)
                return
            }
            do {
                try store.update(activation) {
                    try $0.select(target: target, adding: adding, remove: remove, now: Self.now)
                }
            } catch {
                reject("E_SELECT", "Could not save the selected ship. Reopen the list and try again.", nil)
                return
            }

            let center = UNUserNotificationCenter.current()
            if !old.separateAlerts {
                center.removeAllPendingNotificationRequests()
                center.removeAllDeliveredNotifications()
                center.setBadgeCount(0, withCompletionHandler: nil)
                try? ChangesLoader.setLastSyncTimestamp(nil)
            }
            let ids = [activation.id, store.activation.id].map { "ship-activity." + $0 }
            center.removeDeliveredNotifications(withIdentifiers: ids)
            center.removePendingNotificationRequests(withIdentifiers: ids)

            // This window survives the teardown of the old Fabric surface and
            // its presented Modal. Only the replacement host can dismiss it.
            let window = UIWindow(windowScene: scene)
            window.overrideUserInterfaceStyle = dark ? .dark : .light
            window.windowLevel = .alert + 1
            let root = UIViewController()
            root.view.backgroundColor = .systemBackground
            let spinner = UIActivityIndicatorView(style: .large)
            spinner.center = root.view.center
            spinner.autoresizingMask = [.flexibleTopMargin, .flexibleBottomMargin, .flexibleLeftMargin, .flexibleRightMargin]
            spinner.accessibilityLabel = "Switching ships"
            root.view.addSubview(spinner)
            spinner.startAnimating()
            window.rootViewController = root
            Self.cover = window
            window.isHidden = false
            self.pendingSelection = store.activation
            resolve(nil)
        }
    }

    // Only the runtime that committed this exact transition can reload it.
    @objc func reloadAfterSelection() {
        DispatchQueue.main.async {
            guard let pending = self.pendingSelection, pending === Self.store?.activation else { return }
            self.pendingSelection = nil
            RCTTriggerReloadCommandListeners("Switch ship")
        }
    }

    @objc func finishSwitch() {
        guard let store = Self.store, let activation else { return }
        DispatchQueue.main.async {
            guard store.activation === activation else { return }
            Self.cover?.isHidden = true
            Self.cover = nil
        }
        guard state?.retired.isEmpty == false,
              let library = try? FileManager.default.url(for: .libraryDirectory, in: .userDomainMask,
                                                         appropriateFor: nil, create: false) else { return }
        try? store.cleanRetiredDatabases(activation, in: library)
    }

    @objc func notePushRegistration() {
        guard let activation else { return }
        try? Self.store?.update(activation) { $0.noteRegistration() }
    }

    @objc(checkActivity:allowedPath:resolver:rejecter:)
    func checkActivity(notifiedPath: String, allowedPath: String,
                       resolver resolve: @escaping RCTPromiseResolveBlock,
                       rejecter _: @escaping RCTPromiseRejectBlock) {
        guard let store = Self.store, let activation else {
            resolve(nil)
            return
        }
        Task {
            await ShipActivityChecker.shared.check(store: store, activation: activation,
                                                   notifiedPath: notifiedPath, allowedPath: allowedPath)
            resolve(nil)
        }
    }
}
