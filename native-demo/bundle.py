#!/usr/bin/env python3
"""Make a reloadable lab from assembled desks. Never export a pier or a profile."""

from __future__ import annotations

import argparse
from hashlib import sha256
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parent.parent
DESKS = (
    "desk-out",
    "packages/harness/desk-out",
    "packages/harness/mcp/desk-out",
    "native-demo/web/desk-out",
)
ALLOWED = {
    ".hoon",
    ".md",
    ".txt",
    ".kelvin",
    ".bill",
    ".docket-0",
    ".svg",
    ".release",
    ".jam",
    ".ship",
    ".webasset",
    ".css",
    ".json",
    ".js",
    ".html",
}
SCRIPTS = """
LICENSE.md
scripts/backend/container/Dockerfile
scripts/backend/container/entrypoint.sh
packages/harness/docs-refs/virtual-bots.md
packages/harness/scripts/setup-lib.sh
packages/harness/scripts/click
packages/harness/scripts/click-format
packages/harness/scripts/harness/provider.sh
packages/harness/scripts/harness/acp-call.sh
native-demo/README.md
native-demo/workspace-probe.py
native-demo/scheduler-probe.py
native-demo/activity-probe.py
native-demo/workspaces-check.mjs
native-demo/roll-call.mjs
native-demo/Open-Native-Tlon.command
native-demo/Connect-Claude.command
native-demo/claude-loopback.go
native-demo/claude-loopback_test.go
native-demo/claude_provider.py
native-demo/test_claude_provider.py
native-demo/boot.py
native-demo/fixture.py
native-demo/ship.sh
native-demo/test-native.sh
native-demo/subscribe.sh
native-demo/browser-lab.mjs
native-demo/open-messenger.mjs
native-demo/launch-window.mjs
native-demo/launch-window.test.mjs
native-demo/demo-window.swift
native-demo/messenger-check.mjs
native-demo/live-ui.mjs
native-demo/planet.py
native-demo/acceptance.py
native-demo/restart.py
native-demo/fifth.py
native-demo/isolation.py
""".split()


def files():
    for relative in SCRIPTS:
        yield ROOT / relative
    for desk in DESKS:
        folder = ROOT / desk
        if not (folder / "desk.bill").is_file():
            raise RuntimeError("Assemble " + desk + " first.")
        for path in sorted(folder.rglob("*")):
            if path.is_symlink() or any(
                part.startswith(".") for part in path.relative_to(folder).parts
            ):
                raise RuntimeError(f"Unexpected entry {path}")
            if path.is_dir():
                continue
            if not path.is_file() or path.suffix not in ALLOWED:
                raise RuntimeError(f"Unexpected file {path}")
            yield path


def bundle(dest):
    inputs = []
    for path in files():
        if path.resolve() != path:
            raise RuntimeError(f"Unexpected linked path {path}")
        data = path.read_bytes()
        if path.name == "harness.hoon" and b"127.0.0.1:12911" in data:
            raise RuntimeError("This is a test desk. Assemble from clean sources.")
        if path.suffix == ".webasset" and path.stem != "x" + sha256(data).hexdigest():
            raise RuntimeError(f"Rebuild the modified app asset {path}")
        info = ZipInfo("src/" + path.relative_to(ROOT).as_posix())
        info.create_system = 3
        info.external_attr = (0o100755 if path.stat().st_mode & 0o111 else 0o100644) << 16
        info.compress_type = ZIP_DEFLATED
        inputs.append((info, data))
    with ZipFile(dest, "x") as out:
        for info, data in inputs:
            out.writestr(info, data)
    with ZipFile(dest) as result:
        if result.testzip() or len(result.namelist()) != len(inputs):
            raise RuntimeError("Archive verification failed.")
    print(sha256(dest.read_bytes()).hexdigest(), dest.name, sep="  ")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    bundle(parser.parse_args().output)
