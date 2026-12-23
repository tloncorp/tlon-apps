#!/usr/bin/env python3
"""Seed an empty native lab once. With --verify, make read-only checks."""

from __future__ import annotations

import argparse
import json

from planet import GROUP, NEST, OWNER, PERSONAS, PROJECT, Planet, until

BOOKS = "/notes/~/v1/notebooks"
BUCKET = "buckets/" + OWNER + "/studio-files"
NOTE = "The mascot for the Cedar River team is a violet puffin. Our Wednesday gathering starts at 7:25pm."


def handbook(p):
    books = [
        b
        for b in json.loads(p.request(BOOKS))
        if b["notebook"]["title"] == "Pilot handbook"
        and b["host"] == OWNER
        and b["notebook"]["createdBy"] == OWNER
        and b["visibility"] == "private"
    ]
    if len(books) != 1:
        raise RuntimeError("Expected exactly one private Pilot handbook on the fake planet.")
    flag = OWNER + "/" + books[0]["flagName"]
    return BOOKS + "/" + flag + "/notes", books[0]["notebook"]["rootFolderId"], "notes/" + flag


def river(p):
    path, _, source = handbook(p)
    entry = next(
        (
            row
            for row in json.loads(p.request(path))
            if row["bodyMd"] == NOTE
            and row["title"] == "River team"
            and row["createdBy"] == OWNER
        ),
        None,
    )
    if entry:
        return source + "/" + str(entry["id"])


def seed(p):
    # Never grant access to pre-existing materials on a second invocation.
    f = p.fleet()
    if any(
        [
            p.roster(),
            f["bots"],
            f["global"],
            f["forgotten"],
            f["sources"],
            GROUP in (p.get("groups/v2/groups") or {}),
            json.loads(p.request(BOOKS)),
        ]
    ):
        raise RuntimeError("Seeding requires a fresh lab. Use --verify on the existing demo.")
    p.ensure_project()
    p.poke(
        "buckets",
        "buckets-action-1",
        dict(
            type="create",
            name="studio-files",
            title="Studio files",
            group=dict(host=OWNER, name="my-desk"),
            readers=[],
            writers=[],
            requestId="0v1.01abc",
        ),
    )
    until(lambda: BUCKET in [r["id"] for r in p.fleet()["sources"]], "empty Studio files Bucket")
    p.request(BOOKS, dict(title="Pilot handbook"), "POST")
    path, folder, _ = handbook(p)
    p.request(path, dict(folder=folder, title="River team", body=NOTE), "POST")
    note = until(lambda: river(p), "River team note")
    for name in PERSONAS:
        moon = p.ensure(name)
        for key in [NEST, note] if name == "Quill" else [NEST]:
            p.edit("grant", moon, name=key, enabled=True)
            until(lambda: key in p.bot(moon)["grants"], "fixture grant")
    scout = p.moon("Scout")
    # The owner writes these in Messenger. The instruction handler runs on
    # the planet and needs no model or subscription for either operation.
    p.ask(
        scout,
        "Remember this for all my bots: pilot-format: My preferred pilot report format is copper triangle.",
    )
    p.ask(
        scout, "Remember this just for you: sketchbook: My sketchbook codename is Willow Orbit."
    )


def verify(p):
    f = p.fleet()
    note = river(p)
    group = p.get("groups/v2/groups")[GROUP]
    # A verified project can include the owner's own joined Harness moons.
    # Seeding still requires the original owner-only project.
    roster = p.roster()
    local = {
        bot["id"] for bot in f["bots"]
        if roster.get(bot["id"], {}).get("harness") == "harness"
    }
    if not (
        group["admissions"]["privacy"] == "secret"
        and OWNER in group["seats"]
        and set(group["seats"]) <= {OWNER, *local}
        and set(group["admissions"]["invited"]) <= local
        and set(group["admissions"]["pending"]) <= local
        and NEST in group["channels"]
        and BUCKET in group["channels"]
        and note
    ):
        raise RuntimeError("The private project fixture is missing or changed")
    page = p.get("channels/v5/" + NEST + "/posts/newest/12/post")
    if PROJECT not in json.dumps(page):
        raise RuntimeError("Expected the original Project log post")
    if not any("copper triangle" in item["body"] for item in f["global"]):
        raise RuntimeError("Missing synthetic owner default")
    for name in PERSONAS:
        moon = p.moon(name)
        b = p.bot(moon)
        if not (
            p.contact(moon)["nickname"]["value"] == name
            and NEST in b["grants"]
            and (note in b["grants"]) == (name == "Quill")
            and any("Willow Orbit" in item["body"] for item in b["memory"]) == (name == "Scout")
            and not p.runs(moon)["storesProviderKeys"]
        ):
            raise RuntimeError("Check the settings of " + name)
        print(name, moon, "contact, context and memory verified")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--verify", action="store_true", help="inspect an existing fixture without modifying it"
    )
    opts = parser.parse_args()
    planet = Planet()
    if not opts.verify:
        seed(planet)
    verify(planet)
