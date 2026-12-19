#!/usr/bin/env python3
"""Ask the fifth virtual moon a first-turn question, then retire only our temporary fixtures."""

from __future__ import annotations

import uuid

from acceptance import includes, record, require
from planet import Planet, until


def run():
    p = Planet()
    before = p.fleet()
    require(2 <= len(before["bots"]) < 5, "start from the Scout / Quill demo")
    require(
        any("copper triangle" in f["body"] for f in before["global"]), "need the pilot preference"
    )
    created = {}
    try:
        for number in range(len(before["bots"]) + 1, 6):
            name = "Desk" + str(number) + uuid.uuid4().hex[:6]
            require(all(b["nickname"] != name for b in p.roster().values()), "name collision")
            moon = p.ensure(
                name, "Answer the owner concisely with the known facts. Do not guess."
            )
            created[moon] = name
        fleet = p.fleet()
        fifth = list(created)[-1]
        data = p.bot(fifth)
        require(
            len(fleet["bots"]) == 5
            and not data["sessions"]
            and not data["memory"]
            and not data["grants"],
            "newly provisioned fifth bot should be empty",
        )
        require(not p.runs(fifth)["storesProviderKeys"], "provider secrets in engine")
        record(
            "five concurrent identities in one Harness, fifth bot empty",
            identities=[b["id"] for b in fleet["bots"]],
            fifth=fifth,
        )
        answer = p.ask(
            fifth,
            "What format is my standard pilot report? What is my private sketchbook codename? Who leads the Lantern walkthrough? Use only known facts. Answer UNKNOWN for each missing value.",
        )
        require(
            includes(answer, "Copper triangle")
            and "unknown" in answer.lower()
            and all(not includes(answer, x) for x in ("Willow Orbit", "Jules", "Moss Finch")),
            "unexpected first reply " + answer,
        )
        record(
            "fifth bot inherited the pilot preference on its first DM and lacked Scout and project data",
            moon=fifth,
            reply=answer,
        )
    finally:
        for m, n in created.items():
            if p.roster().get(m, {}).get("nickname") == n:
                p.poke("steward", "steward-roster-action-1", dict(retire=dict(ship=m)))
                until(lambda: not p.bot(m) and m not in p.roster(), "test retirement")
                if p.inbox(m):
                    p.poke("chat", "chat-dm-archive", m)
        require(p.fleet()["global"] == before["global"], "owner facts changed")
        require(
            {b["id"] for b in p.fleet()["bots"]} == {b["id"] for b in before["bots"]},
            "roster changed",
        )
        record(
            "all temporary moons retired with global facts and starting roster unchanged",
            retired=list(created),
        )


if __name__ == "__main__":
    run()
