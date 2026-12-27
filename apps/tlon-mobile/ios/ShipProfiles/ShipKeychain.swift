import Foundation
import Security

/// This item belongs only to the application. Existing scoped Hosting
/// credentials remain in SecureStore. No extension needs a new entitlement.
enum ShipKeychain {
    private static let query: [String: Any] = [
        kSecClass as String: kSecClassGenericPassword,
        kSecAttrService as String: (Bundle.main.bundleIdentifier ?? "io.tlon.groups") + ".ship-profiles",
        kSecAttrAccount as String: "directory-v1"
    ]

    private static func check(_ status: OSStatus) throws {
        guard status == errSecSuccess else { throw NSError(domain: NSOSStatusErrorDomain, code: Int(status)) }
    }

    static func open() throws -> ShipProfileStore {
        // The Keychain can outlive uninstall. Keep an installation marker in
        // the app sandbox and never revive credentials from a previous install.
        let directory = try FileManager.default.url(for: .applicationSupportDirectory,
                                                      in: .userDomainMask, appropriateFor: nil, create: true)
        var marker = directory.appendingPathComponent("ship-installation")
        do {
            _ = try Data(contentsOf: marker)
        } catch let error as CocoaError where error.code == .fileReadNoSuchFile {
            let status = SecItemDelete(query as CFDictionary)
            if status != errSecItemNotFound { try check(status) }
            try Data().write(to: marker, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
            var attributes = URLResourceValues()
            attributes.isExcludedFromBackup = true
            try marker.setResourceValues(attributes)
        }

        var request = query
        request[kSecReturnData as String] = true
        var result: CFTypeRef?
        let status = SecItemCopyMatching(request as CFDictionary, &result)
        var state = ShipDirectory()
        if status != errSecItemNotFound {
            try check(status)
            guard let data = result as? Data else { throw CocoaError(.fileReadCorruptFile) }
            state = try JSONDecoder().decode(ShipDirectory.self, from: data)
        }
        var separated = state.separateAlerts
        if separated { try ShipAlertRouting.separatePermanently() }
        if separated || state.selected != nil { ShipCookies.updateExtension(state) }
        return ShipProfileStore(state) { next in
            let transition = next.separateAlerts && !separated
            if transition { try ShipAlertRouting.separatePermanently() }
            try save(next)
            if transition || !next.separateAlerts { ShipCookies.updateExtension(next) }
            separated = next.separateAlerts
        }
    }

    private static func save(_ state: ShipDirectory) throws {
        let data = try JSONEncoder().encode(state)
        let changes = [kSecValueData as String: data]
        let status = SecItemUpdate(query as CFDictionary, changes as CFDictionary)
        if status == errSecItemNotFound {
            var item = query
            item[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
            item[kSecValueData as String] = data
            try check(SecItemAdd(item as CFDictionary, nil))
        } else {
            try check(status)
        }
    }
}
