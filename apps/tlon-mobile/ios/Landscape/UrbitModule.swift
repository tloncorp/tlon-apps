//
//  UrbitModule.swift
//  Landscape
//
//  Created by Alec Ananian on 7/6/23.
//

import Foundation

@objc(UrbitModule)
class UrbitModule: NSObject {
    private static let loginStore = LoginStore()

    @objc(setUrbit:shipUrl:authCookie:)
    func setUrbit(shipName: String, shipUrl: String, authCookie _: String) {
        try? UrbitModule.loginStore.save(Login(shipName: shipName, shipUrl: shipUrl))
        // reset the cached backend capabilities for the new login; JS
        // re-resolves them from the ship's version. avoids using a prior
        // ship's v9/v10 marks.
        UserDefaults.forDefaultAppGroup.removeObject(
            forKey: SettingsStore.activitySupportsReactionsKey
        )
        UserDefaults.forDefaultAppGroup.removeObject(
            forKey: SettingsStore.activitySupportsNotesKey
        )

        Task {
            // Delay this a bit so that js init requests have time to fire
            try? await Task.sleep(for: .seconds(10))
            try? await UrbitAPI.shared.open(for: shipUrl)
            try? await PocketAPI.shared.fetchSettings()
        }
    }

    @objc func clearUrbit() {
        try? UrbitModule.loginStore.delete()
        UserDefaults.forDefaultAppGroup.removeObject(forKey: "latest-notification")
        UserDefaults.forDefaultAppGroup.removeObject(forKey: "latest-badge-count")
        // clear cached backend capabilities so a later login to an older
        // backend doesn't keep fetching newer notification marks (404s)
        UserDefaults.forDefaultAppGroup.removeObject(
            forKey: SettingsStore.activitySupportsReactionsKey
        )
        UserDefaults.forDefaultAppGroup.removeObject(
            forKey: SettingsStore.activitySupportsNotesKey
        )
    }

    // No-op by design: iOS keeps no cookie of its own. PocketAPI reads the
    // app-group HTTPCookieStorage, which AppDelegate keeps in sync with the
    // main app's jar via forwardChanges(to:), so a reauth's cookie reaches the
    // notification extension without help. Implemented so the shared JS call
    // site does not have to branch per platform.
    @objc(setAuthCookie:shipUrl:authCookie:)
    func setAuthCookie(shipName _: String, shipUrl _: String, authCookie _: String) {}

    @objc(setPostHogApiKey:)
    func setPostHogApiKey(apiKey: String) {
        UserDefaults.forDefaultAppGroup.set(apiKey, forKey: "postHogApiKey")
    }

    @objc(setActivitySupportsReactions:)
    func setActivitySupportsReactions(supported: Bool) {
        UserDefaults.forDefaultAppGroup.set(supported, forKey: SettingsStore.activitySupportsReactionsKey)
    }

    @objc(setActivitySupportsNotes:)
    func setActivitySupportsNotes(supported: Bool) {
        UserDefaults.forDefaultAppGroup.set(supported, forKey: SettingsStore.activitySupportsNotesKey)
    }

    @objc(updateBadgeCount:uid:)
    func updateBadgeCount(count: Int, uid: String) {
        Task {
            await NotificationDismissHandler.shared.updateBadgeCountIfNeeded(newCount: count, uid: uid)
        }
    }

    @objc func signalJsReady() {
        // No-op on iOS
    }
}
