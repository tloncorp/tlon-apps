# Sato for desktop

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

The title bar holds the main tabs, search, New, invites, settings and profile.
Toggle the sidebar with the button beside Home. Click the shortcut in
the search box or press Command-K on macOS or Ctrl-K on Windows and Linux to
jump to a workspace, channel or DM. Narrow windows use the mobile navigation.

## Test and build

After changing the iOS `sato-flower.svg`, run `pnpm --filter tlon-desktop icons`
to regenerate the desktop icons with Tauri.

```sh
pnpm --filter tlon-desktop test:rust
node --test apps/tlon-desktop/scripts/release.test.mjs
pnpm --filter tlon-web test run src/desktop.test.ts src/components/DesktopWindow.test.ts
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

## App updates

Use **Updates** in the macOS menu bar to check for updates or choose a track.
On Windows and Linux, click the down arrow in a circle next to the window
controls. The choice applies to all ships for this OS user and survives restarts.

- **Stable** (default) offers only stable releases.
- **Testing (previews)** also offers prereleases. Switch back to Stable to
  stop getting previews. If your build is ahead, the app waits for the next
  newer stable release without downgrading.

The app checks GitHub Releases shortly after startup, every six hours and
when you change tracks. It downloads new versions in the background and
installs the latest one when you quit, so the next launch is up to date. To
get it sooner, choose **Restart to Update** in the Updates menu. The app
checks the update's signature and version after the download and again before
installing. If an install fails, the next launch says so. Checks run in the
native shell, even before sign-in.
Development mode, unpackaged Linux binaries and Mac binaries outside an
`.app` bundle skip updates. Install the first updater-enabled build manually.

## Releases

Desktop releases follow the same path as the web app's ring deploys.

| Track | When it ships | Example tag | Feeds advanced if newer |
| --- | --- | --- | --- |
| Testing | Each merge to `develop` that can change the app ([`desktop-testing.yml`](../../.github/workflows/desktop-testing.yml)) | `desktop-v0.3.1-testing.1` | Testing |
| Stable | By hand ([`desktop-release.yml`](../../.github/workflows/desktop-release.yml)) | `desktop-v0.3.1` | Stable and Testing |

If several merges land during a testing build, only the newest is built next.

To ship a stable release, pick a testing release that works, then run
**Release Desktop (stable)** from `develop` with its tag. The workflow rebuilds
that commit under the stable version: `desktop-v0.3.1-testing.12` ships as
`0.3.1`. Later merges start at `0.3.2-testing.1`.

The workflows choose the version and create the tag, so patch releases need no
version commit. For a minor or major release, raise the version in
`package.json` and `src-tauri/Cargo.toml` and update `src-tauri/Cargo.lock`
with Cargo.

Both call the [desktop workflow](../../.github/workflows/desktop.yml), which
publishes a universal macOS DMG, a Windows x64 NSIS installer and a Linux x64
AppImage together on
[GitHub Releases](https://github.com/tloncorp/tlon-apps/releases).

The workflow verifies the signed Mac app archive, NSIS installer and AppImage
before publishing. Each versioned release includes a Tauri `latest.json`
manifest pointing at those assets. Two persistent prereleases, `desktop-stable`
and `desktop-testing`, host the current manifest for each track. Keep those
assets mutable. The first release for each track creates its feed. Desktop
releases leave the repository's global latest release unchanged.

Set the encrypted Tauri signing key and password in the GitHub Actions
secrets `TAURI_SIGNING_PRIVATE_KEY` and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`.
Keep a secure backup of both. Installed clients trust the public key in
`src-tauri/tauri.conf.json`. Losing the signing key requires a manual
reinstall. To roll back a bad release, ship the fix under a higher version.

For macOS signing and notarization, the workflow uses `APPLE_CERTIFICATE_BASE64`
(a Developer ID Application certificate and private key exported as a base64
encoded P12), `APPLE_CERTIFICATE_PASSWORD`, `APPLE_ID`, `APPLE_ID_PASSWORD`
(an app-specific password) and `APPLE_TEAM_ID` from GitHub Actions secrets.
