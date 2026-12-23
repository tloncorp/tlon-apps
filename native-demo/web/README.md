# Messenger on a headless fake planet

The optional `%messenger` desk serves a production Tlon Web build from Clay
through Eyre. It fills in the two scripts normally supplied by the app host,
`/session.js` and `/apps/groups/desk.js`. The existing Groups bindings under
`/apps/groups/~/` continue to handle their more specific paths.

Use this only on the isolated demo planet without Docket. A regular Tlon
installation already has a web app host. No browser proxy, static file
server or Node process is needed after the Vite build.

## Package

From the checkout root, after building the production app in
`apps/tlon-web/dist` and fetching Harness dependencies, run

```sh
python3 native-demo/web/test_prepare.py
python3 native-demo/web/prepare.py
```

An explicit build directory may be supplied as the first argument.
The script uses Python's standard library and the pinned base marks and
libraries in `packages/harness/desk-deps`. It copies the frontend bytes to
`native-demo/web/desk-out/web` under content hashes. The generated Hoon
manifest maps only approved build paths to those files. Source maps and hidden
files are excluded. A new inline script must be reviewed
before its hash is allowed in the content security policy.

## Install or update

In the existing isolated demo container run

```sh
bash /repo/native-demo/ship.sh messenger
```

Then sign in through Eyre at `/~/login` on the fake planet and open
`/apps/groups/`. A refresh of a DM or thread should load Messenger.
The HTML and service worker revalidate on each load. Browser cache storage
can retain a previous app shell until the old worker releases its tabs.

The host serves the Vite worker, SQLite Wasm and assets with their original
bytes and proper MIME types. It requires an authenticated Eyre session for
each request and returns a login redirect for unauthenticated app navigation.
Eyre sends the watch and request under a guest identity before sign-in. The
host checks for a single matching listener and serves the app only for an
authenticated local owner. The session script returns 401 to guests. The
installer checks each response, including the encoded workspace return path.
CSP limits JavaScript to same-origin assets and the exact service worker
registration in the build. External requests by the web app are restricted
for this local demo. Inference goes through the planet's Harness.
