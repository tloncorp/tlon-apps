#!/bin/bash
# Pass an Xcode destination to run the same cases on an iPhone simulator.
# The temporary Swift package needs neither CocoaPods nor a signed app.
set -euo pipefail
if (( $# > 1 )); then
  echo "Usage: $0 [xcodebuild-destination]" >&2
  exit 2
fi
mobile_dir="$(cd "$(dirname "$0")/.." && pwd)"
temp_dir="$(mktemp -d "${TMPDIR:-/tmp}/tlon-ship-profiles.XXXXXX")"
trap 'rm -rf "$temp_dir"' EXIT
build_dir="$temp_dir/ShipProfiles"
mkdir -p "$build_dir/Tests"
cp "$mobile_dir"/ios/ShipProfiles/Ship{Directory,ProfileStore,AlertSummary}.swift \
   "$mobile_dir"/ios/LandscapeTests/ShipDirectoryTests.swift "$build_dir/Tests/"
cat > "$build_dir/Package.swift" <<'SWIFT'
// swift-tools-version: 5.8
import PackageDescription
let package = Package(name: "ShipProfiles", platforms: [.macOS(.v13), .iOS(.v16)], targets: [
    .testTarget(name: "ShipProfileTests", path: "Tests")
])
SWIFT
if (( $# == 0 )); then
  swift test --package-path "$build_dir"
else
  (cd "$build_dir" && xcodebuild test -scheme ShipProfiles-Package \
    -destination "$1" -parallel-testing-enabled NO)
fi
