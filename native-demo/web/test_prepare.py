import base64
import hashlib
import tempfile
import unittest
from pathlib import Path

from prepare import policy, prepare


class PackageTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.out = Path(tmp.name) / "desk"
        self.dist = Path(tmp.name) / "dist"
        (self.dist / "assets/@vendor").mkdir(parents=True)
        (self.dist / "index.html").write_bytes(
            b'<script src="/apps/groups/assets/@vendor/demo-abcd0123.js"></script>'
            b'<script src="/apps/groups/desk.js"></script><script src="/session.js"></script>'
        )
        self.script = self.dist / "assets/@vendor/demo-abcd0123.js"
        self.script.write_bytes(b"/*demo*/")
        self.wasm = self.dist / "assets/sqlite.wasm"
        self.wasm.write_bytes(b"\x00asm\x01\x00\x00\x00")

    def asset(self, file):
        digest = hashlib.sha256(file.read_bytes()).hexdigest()
        return self.out / "web" / f"x{digest}.webasset"

    def test_preserves_binary_nested_names_and_mime(self):
        (self.dist / "app.js.map").write_bytes(b"source map")
        (self.dist / ".env").write_bytes(b"not part of the build")
        self.assertEqual(prepare(self.dist, self.out), 3)
        self.assertEqual(self.asset(self.wasm).read_bytes(), self.wasm.read_bytes())
        index = (self.out / "lib/messenger-assets.hoon").read_text()
        self.assertIn("'/apps/groups/assets/@vendor/demo-abcd0123.js'", index)
        self.assertIn("'text/javascript; charset=utf-8' &", index)
        self.assertIn("'application/wasm' |", index)
        self.assertEqual(len(list((self.out / "web").iterdir())), 3)

    def test_update_replaces_only_generated_assets(self):
        prepare(self.dist, self.out)
        old = self.asset(self.script)
        unchanged = self.asset(self.wasm)
        other = old.parent / "unrelated.webasset"
        other.write_bytes(b"preserve")
        self.script.write_bytes(b"/*new*/")
        prepare(self.dist, self.out)
        self.assertFalse(old.exists())
        self.assertEqual(unchanged.read_bytes(), self.wasm.read_bytes())
        self.assertEqual(other.read_bytes(), b"preserve")

    def test_rejects_symlinks_or_unrelated_destinations(self):
        with self.assertRaises(ValueError):
            prepare(self.dist, self.dist)
        self.out.mkdir()
        with self.assertRaises(ValueError):
            prepare(self.dist, self.out)
        (self.dist / "unsafe.js").symlink_to(self.script)
        with self.assertRaises(ValueError):
            prepare(self.dist, self.out.parent / "other")

    def test_only_service_worker_registration_is_hashed(self):
        script = b"navigator.serviceWorker.register('/apps/groups/sw-1.js')"
        result = policy(b'<script id="vite-plugin-pwa:inline-sw">' + script + b"</script>")
        digest = base64.b64encode(hashlib.sha256(script).digest()).decode()
        self.assertIn(f"'sha256-{digest}'", result)
        self.assertIn("'wasm-unsafe-eval'", result)
        self.assertNotIn("'unsafe-inline'", result.split("script-src ")[1].split(";")[0])
        with self.assertRaises(ValueError):
            policy(b"<script>unexpected()</script>")


if __name__ == "__main__":
    unittest.main()
