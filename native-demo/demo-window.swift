// LaunchServices cannot distinguish two Chrome instances by bundle ID.
// The launcher has already checked the private profile's lock and argv.
import AppKit
import CoreGraphics

guard CommandLine.arguments.count == 3,
      let pid = pid_t(CommandLine.arguments[1]), pid > 1,
      let app = NSRunningApplication(processIdentifier: pid),
      app.bundleIdentifier == "com.google.Chrome",
      !app.isTerminated else { exit(2) }

// Chrome stays alive on macOS after its last window closes. Count normal
// windows including minimized ones. Never read window titles or contents.
guard let windows = CGWindowListCopyWindowInfo(
    [.optionAll, .excludeDesktopElements], kCGNullWindowID
) as? [[String: Any]] else { exit(3) }
let present = windows.contains { row in
    guard row[kCGWindowOwnerPID as String] as? Int32 == pid,
          row[kCGWindowLayer as String] as? Int == 0,
          let rect = row[kCGWindowBounds as String] as? [String: Any],
          let w = rect["Width"] as? Double, let h = rect["Height"] as? Double
    else { return false }
    return w > 240 && h > 160
}
if present && CommandLine.arguments[2] == "focus" {
    guard app.activate(options: [.activateAllWindows]) else { exit(4) }
}
print(present ? "present" : "absent")
