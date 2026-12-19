#!/usr/bin/env python3
"""Test a quiet restart of the local, non-removable demo volume."""

from __future__ import annotations

import argparse
import hashlib
import json
import subprocess
from urllib import request

from acceptance import record, require
from planet import BASE, CONTAINER, Planet, isolated, until


def snapshot(p):
    f = p.fleet()
    return {
        "owner": f["owner"],
        "global": f["global"],
        "forgotten": f["forgotten"],
        "roster": p.roster(),
        "bots": {b["id"]: b for b in f["bots"]},
        "inboxes": {b["id"]: p.inbox(b["id"]) for b in f["bots"]},
        "contacts": {b["id"]: p.contact(b["id"]) for b in f["bots"]},
    }


def ready():
    try:
        with request.build_opener(request.ProxyHandler({})).open(
            BASE + "/~/login", timeout=3
        ) as r:
            return r.status == 200
    except OSError:
        return False


def digest(obj):
    return hashlib.sha256(json.dumps(obj, sort_keys=True).encode()).hexdigest()


def run(*, state_only=False):
    isolated()
    inspect = [
        "docker",
        "inspect",
        "-f",
        '{{.HostConfig.AutoRemove}}|{{range .Mounts}}{{if eq .Destination "/piers"}}{{.Name}}{{end}}{{end}}',
        CONTAINER,
    ]
    value = subprocess.check_output(inspect, text=True).strip()
    require(value == "false|tlon-native-1217-pier", "expected isolated, persistent volume")
    p = Planet()
    before = snapshot(p)
    require(before["global"] and len(before["bots"]) >= 2, "expected the multi-agent fixture")
    for moon, b in before["bots"].items():
        report = p.runs(moon)
        require(
            not report["active"] and not report["queued"],
            "wait for all turns and approvals to finish",
        )
        require(
            all(task["state"] != "active" for task in b["tasks"]), "wait for active schedules"
        )
    record(
        "idle persistent lab before restart", bots=len(before["bots"]), snapshot=digest(before)
    )
    # No force-kill deadline. The volume and all other containers stay intact.
    subprocess.run(
        ["docker", "stop", "--timeout=-1", CONTAINER], stdout=subprocess.DEVNULL, check=True
    )
    subprocess.run(["docker", "start", CONTAINER], stdout=subprocess.DEVNULL, check=True)
    until(ready, "Eyre after restarting the lab", 160)
    p = Planet()
    after = snapshot(p)
    require(
        before == after,
        "state changed after reload: " + ", ".join(k for k in before if before[k] != after[k]),
    )
    require(b"/apps/groups/assets/" in p.request("/apps/groups/"), "Messenger route")
    record(
        "recovered identities, contacts, settings, memories, file heads, schedules and DM transcripts without replay",
        snapshot=digest(after),
        checked=list(after),
        bots=len(after["bots"]),
    )
    if state_only:
        return
    q = p.moon("Quill")
    answer = p.ask(q, "What pilot report format do I prefer? Give only the two words.")
    require("copper triangle" in answer.lower(), "live provider and memory after restart")
    record("vouched DM and native subscription worked after restart", moon=q, answer=answer)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--state-only", action="store_true",
        help="compare durable state and Messenger without sending a live provider request",
    )
    run(state_only=parser.parse_args().state_only)
