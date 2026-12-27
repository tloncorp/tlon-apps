import Foundation

/// A notification UID doesn't identify its recipient. Publish a one-way
/// marker before allowing a different identity to sign in. The extension
/// only needs this bit, never the directory or another ship's credentials.
enum ShipAlertRouting {
    private static var marker: URL? {
        guard let group = Bundle.main.object(forInfoDictionaryKey: "TlonDefaultAppGroup") as? String
        else { return nil }
        return FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: group)?
            .appendingPathComponent("separate-ship-alerts")
    }

    static var separate: Bool {
        guard let marker else { return true }
        do {
            _ = try marker.resourceValues(forKeys: [.isRegularFileKey])
            return true
        } catch let error as CocoaError where error.code == .fileReadNoSuchFile || error.code == .fileNoSuchFile {
            return false
        } catch {
            return true
        }
    }

    static func separatePermanently() throws {
        guard let marker else { throw CocoaError(.fileWriteNoPermission) }
        try Data().write(to: marker, options: [.atomic, .noFileProtection])
    }
}
