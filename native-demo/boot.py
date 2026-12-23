#!/usr/bin/env python3
"""Install the native lab on a new fake pier, or safely reopen this lab."""

from __future__ import annotations

import argparse
import json
import os
import subprocess
import sys
from http.client import HTTPConnection
from pathlib import Path
from urllib.parse import parse_qs, urlsplit


def verify_web(planet):
    """Guest profile and sign-in checks. Never put a cookie on the guest requests."""
    from planet import OWNER, PORT

    deep_link = f"/apps/groups/group/{OWNER}%2Fmy-desk/channel/chat%2F{OWNER}%2Fproject-log"
    for path in ("/session.js", "/apps/groups/settings/bots", deep_link):
        client = HTTPConnection("127.0.0.1", int(PORT), timeout=20)
        try:
            client.request("GET", path, headers={"Accept": "text/html"})
            reply = client.getresponse()
            if reply.read():
                raise RuntimeError("Unexpected guest response body")
            if path == "/session.js":
                if reply.status != 401:
                    raise RuntimeError("Session script must require an owner login")
                continue
            location = urlsplit(reply.getheader("location", ""))
            if (
                reply.status != 302 or location.netloc or location.scheme
                or location.path != "/~/login" or location.fragment
                or parse_qs(location.query) != {"redirect": [path]}
            ):
                raise RuntimeError("Signed-out navigation must keep the local return address")
        finally:
            client.close()
    if OWNER.encode() not in planet.request("/session.js"):
        raise RuntimeError("Missing authenticated planet identity")
    if b"/apps/groups/assets/" not in planet.request(deep_link):
        raise RuntimeError("Eyre did not return the Messenger app")
    print("Guest login redirects, protected session script and authenticated navigation verified.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument(
        "--rehearse",
        action="store_true",
        help="test a clean install without credentials in a temporary RAM-backed container",
    )
    mode.add_argument(
        "--rehearse-activity",
        action="store_true",
        help="also exercise Thinking, Context Lens and isolation with a scripted local provider (needs Go)",
    )
    mode.add_argument(
        "--resume-install",
        action="store_true",
        help="retry an interrupted desk install from the same directory, without reseeding",
    )
    args = parser.parse_args()
    args.rehearse = args.rehearse or args.rehearse_activity
    os.umask(0o077)
    os.environ["TLON_NATIVE_REHEARSAL"] = "1" if args.rehearse else "0"
    from fixture import seed, verify
    from planet import BASE, CONTAINER, PORT, Planet, isolated, local_docker, until
    from restart import ready

    local_docker()
    root = Path(__file__).resolve().parent.parent
    image = "harness-review-7342-fake:af29488dea"
    volume = CONTAINER + "-pier"

    def docker(*parts, capture=False):
        result = subprocess.run(
            ["docker", *parts], stdout=subprocess.PIPE if capture else None, check=True, text=True
        )
        if capture:
            return result.stdout.strip()

    def validate():
        isolated()
        paths = json.loads(
            docker("inspect", "--format", "{{json .Mounts}}", CONTAINER, capture=True)
        )
        if not any(
            row["Destination"] == "/repo"
            and not row["RW"]
            and row["Source"]
            in (str(root), "/host_mnt" + str(root), "/run/desktop/mnt/host" + str(root))
            for row in paths
        ):
            raise RuntimeError("Refusing an install from a different directory.")
        if not args.rehearse and not any(
            row["Destination"] == "/piers" and row.get("Name") == volume for row in paths
        ):
            raise RuntimeError("Wrong volume for the native lab.")

    def ship(*parts):
        docker("exec", "-i", CONTAINER, "bash", "/repo/native-demo/ship.sh", *parts)

    def install():
        validate()
        for phase in ("groups", "harness", "messenger"):
            ship(phase)
        for agent in (
            "vouch",
            "steward",
            "contacts",
            "chat",
            "harness",
            "harness-tlon",
            "messenger",
        ):
            ship("agent", agent)
        planet = Planet()
        verify_web(planet)
        if not args.resume_install:
            seed(planet)
            verify(planet)

    if (
        CONTAINER
        in docker("container", "ls", "-a", "--format", "{{.Names}}", capture=True).splitlines()
    ):
        if args.rehearse:
            raise RuntimeError("A rehearsal already exists. Leaving it untouched.")
        validate()
        if (
            docker("inspect", "--format", "{{.State.Status}}", CONTAINER, capture=True)
            == "exited"
        ):
            docker("start", CONTAINER)
        until(ready, "Eyre", 180)
        if args.resume_install:
            install()
        else:
            ship("agent", "harness-tlon")
        print("Existing lab", BASE + "/apps/groups/settings/bots")
        return
    if args.resume_install:
        raise RuntimeError("Cannot resume a missing lab.")
    for relative in [
        "desk-out",
        "packages/harness/desk-out",
        "packages/harness/mcp/desk-out",
        "native-demo/web/desk-out",
    ]:
        if not (root / relative / "desk.bill").is_file():
            raise RuntimeError(
                "Missing assembled desk " + relative + ". See native-demo/README.md."
            )
    if subprocess.run(
        ["docker", "image", "inspect", image],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    ).returncode:
        image = "tlon-native-lab:vere-4.6"
        docker("build", "-t", image, str(root / "scripts/backend/container"))
    if args.rehearse:
        storage = ["--rm", "--mount", "type=tmpfs,destination=/piers,tmpfs-size=1800000000"]
    else:
        if volume in docker("volume", "ls", "--format", "{{.Name}}", capture=True).splitlines():
            raise RuntimeError("A previous pier already exists. Leaving it untouched.")
        docker("volume", "create", "--label", "purpose=tlon-native-lab", volume)
        storage = ["--mount", "type=volume,source=" + volume + ",target=/piers"]
    container_id = docker(
        "run",
        "-d",
        "--name",
        CONTAINER,
        "--label",
        "purpose=tlon-native-lab",
        "--memory=3400m",
        "--publish",
        "127.0.0.1:" + PORT + ":8080",
        *storage,
        "--mount",
        "type=bind,source=" + str(root) + ",target=/repo,readonly",
        image,
        "sampel-sampel",
        capture=True,
    )
    try:
        install()
        if args.rehearse:
            for check in ("workspace-probe.py", "scheduler-probe.py"):
                subprocess.run(
                    [sys.executable, "-B", str(root / "native-demo" / check)], check=True
                )
            if args.rehearse_activity:
                subprocess.run(
                    [sys.executable, "-B", str(root / "native-demo/activity-probe.py")], check=True
                )
            for name in (
                "harness-fleet", "harness-rooms", "harness-virtual-sources", "harness-tlon-virtual",
                "harness-fleet-models", "harness-fleet-connect", "harness-oauth",
            ):
                docker(
                    "exec", "-i", container_id, "bash", "/repo/native-demo/test-native.sh", name
                )
            print("Clean install, demo data, DM receipts and native suites passed.")
        else:
            print("New lab installed at", BASE + "/apps/groups/settings/bots")
            print(
                "Choose a bot, then open Default model → Provider to connect an account."
            )
    finally:
        if args.rehearse:
            # Only the ID created in this process. No volume or prior lab is selected.
            docker("stop", "--timeout=-1", container_id)


if __name__ == "__main__":
    main()
