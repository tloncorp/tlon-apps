#!/bin/bash
# Run the same XCTest cases on macOS or Linux without installing CocoaPods.
set -euo pipefail
mobile_dir="$(cd "$(dirname "$0")/.." && pwd)"
build_dir="$(mktemp -d "${TMPDIR:-/tmp}/tlon-ship-profiles.XXXXXX")"
trap 'rm -rf "$build_dir"' EXIT
mkdir "$build_dir/Tests"
cp "$mobile_dir"/ios/ShipProfiles/Ship{Directory,ProfileStore,AlertSummary}.swift \
   "$mobile_dir"/ios/LandscapeTests/ShipDirectoryTests.swift "$build_dir/Tests/"
cat > "$build_dir/Package.swift" <<'SWIFT'
// swift-tools-version: 5.8
import PackageDescription
let package = Package(name: "ShipProfiles", platforms: [.macOS(.v13)], targets: [
    .testTarget(name: "ShipProfileTests", path: "Tests")
])
SWIFT
swift test --package-path "$build_dir"
