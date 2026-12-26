# Tlon Messenger for desktop

Tauri 2 runs the [web client](../tlon-web) in the system webview. The Rust app
in `src-tauri/` handles ship requests, session storage, SQLite and notifications.

## Run locally

Use the Node version in [`.nvmrc`](../../.nvmrc), pnpm and stable Rust. Install
[Tauri's platform prerequisites](https://v2.tauri.app/start/prerequisites/).
The web client needs macOS 13.3 or later for WebKit's regular expression support.
On Windows, [configure Git Bash for pnpm](../../DEVELOPMENT.md#windows-development).
On Linux, install D-Bus development headers (`libdbus-1-dev` on Ubuntu) and run
a Secret Service provider such as GNOME Keyring. The AppImage bundles the build
machine's GStreamer plugins for audio and video. On Ubuntu install
`gstreamer1.0-plugins-base`, `gstreamer1.0-plugins-good` and `gstreamer1.0-libav`.

From the repository root, run

```sh
pnpm install --frozen-lockfile
pnpm run build:packages
pnpm run dev:desktop
```

Tauri starts Vite at `http://localhost:1420`. Enter your ship URL and `+code`
in the desktop window. The app saves the session in the system credential store.
Users upgrading from Electron sign in again and sync a fresh local cache.
The old app's data stays in place.

## Test and build

```sh
pnpm --filter tlon-desktop test:rust
pnpm --filter tlon-web test run src/desktop.test.ts
pnpm --filter @tloncorp/app test run desktopDb useDesktopNotifications SettingsScreenView BucketFileViewer
pnpm run build:desktop
```

The build embeds the desktop version of `tlon-web` and writes the installer for
the current OS under `apps/tlon-desktop/src-tauri/target/release/bundle/`.
For a local release build without packaging, run
`pnpm --filter tlon-desktop build --no-bundle` after building the workspace packages.

The browser Playwright suite runs outside Tauri. To check the native integration,
sign in to a development ship in the packaged app, wait for chats to sync and
restart. The same account should open without prompting for a code. In Settings,
cancel **Log out** once, then confirm it and restart. The sign-in form should
appear again. Development and release builds have separate sessions and caches.

## Releases

Keep `package.json` and `src-tauri/Cargo.toml` at the same version and update
`src-tauri/Cargo.lock` with Cargo. Pushing a matching `desktop-v<version>` tag
runs the [desktop workflow](../../.github/workflows/desktop.yml). It publishes
a universal macOS DMG, a Windows x64 NSIS installer and a Linux x64 AppImage
together on [GitHub Releases](https://github.com/tloncorp/tlon-apps/releases).
Install updates manually from there. The Electron updater feed is incompatible
with Tauri, and this build has no Tauri update signing key or feed configured.

For macOS signing and notarization, the workflow uses `APPLE_CERTIFICATE_BASE64`
(a Developer ID Application certificate and private key exported as a base64
encoded P12), `APPLE_CERTIFICATE_PASSWORD`, `APPLE_ID`, `APPLE_ID_PASSWORD`
(an app-specific password) and `APPLE_TEAM_ID` from GitHub Actions secrets.
