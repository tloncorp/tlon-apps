#!/usr/bin/env python3
"""Channel smoke test limited to boot.py's temporary, unsigned-in rehearsal."""
from __future__ import annotations

import time
import uuid

from planet import NEST, OWNER, REHEARSAL, Planet, author_ship, now, until


def run():
    if not REHEARSAL:
        raise RuntimeError("Run boot.py --rehearse to test a fresh, temporary planet.")
    p = Planet()
    scout, quill = (p.moon(name) for name in ("Scout", "Quill"))
    for bot in (scout, quill):
        rules = p.bot(bot)["coordination"]
        if rules["accept"] or rules["create"] or rules["channels"] or rules["project"]:
            raise AssertionError("A new bot must be private by default")
    assert NEST in p.bot(scout)["grants"]
    p.edit(
        "coordination", scout, accept=False, create=True, role="", brief="", project=NEST
    )
    until(lambda: p.bot(scout)["coordination"]["project"] == NEST, "project consent")
    p.edit("grant", scout, name=NEST, enabled=False)
    until(lambda: NEST not in p.bot(scout)["grants"], "withdraw project access")
    p.edit("grant", scout, name=NEST, enabled=True)
    until(lambda: NEST in p.bot(scout)["grants"], "restore project read access")
    assert not p.bot(scout)["coordination"]["project"]
    assert not p.bot(scout)["coordination"]["create"]
    print("Restoring project read access did not reinstate workspace creation.")
    key = "team-" + str(uuid.uuid4())
    group = OWNER + "/" + key
    nest = "chat/" + group
    p.edit("workspace", scout, name=quill, title="Review", body="Review a short draft.", key=key)
    until(
        lambda: any(c["id"] == nest for c in p.bot(quill)["coordination"]["channels"]),
        "both bots in the new chat",
    )
    room = p.get("groups/v2/groups")[group]
    assert list(room["seats"]) == [OWNER]
    assert room["admissions"]["privacy"] == "secret"
    assert not room["admissions"]["invited"]
    assert room["active-channels"] == [nest]
    peers = p.get("harness/v1/bots/participants/" + group)
    assert {c["id"] for c in peers} == {scout, quill}

    def posts():
        rows = p.get("channels/v5/" + nest + "/posts/newest/10/post")["posts"]
        return [row["essay"] for _, row in sorted(rows.items())]

    def recorded():
        return [author_ship(item["author"]) for item in posts()]

    # With no credential, only the assignment is public. The real
    # admission in the bot's owner-only run list proves that it heard it.
    def failed(moon):
        return {
            row["lensId"]
            for row in p.get("harness/v1/bots/" + moon + "/activity")
            if row["status"] == "failed" and row["conversation"] == nest
        }

    def notices(moon):
        return [
            row for row in p.inbox(moon)
            if row["author"] == moon and nest in row["text"] and "authenticate" in row["text"]
        ]

    until(lambda: failed(quill) and notices(quill), "private failure notification", 45)
    assert recorded() == [scout]
    assert not notices(scout)
    assert "Review a short draft" not in notices(quill)[0]["text"]
    essay = dict(
        content=[dict(inline=["@Scout @Quill Please both report in."])],
        author=OWNER, sent=now(), kind="/chat", meta=None, blob=None,
    )
    p.poke("channels", "channel-action-1",
           dict(channel=dict(nest=nest, action=dict(post=dict(add=essay)))))
    until(lambda: len(failed(quill)) == 2 and failed(scout), "both same-tick runs", 25)
    until(lambda: notices(scout), "private Scout failure", 15)
    assert recorded() == [scout, OWNER]
    assert len(notices(scout)) == len(notices(quill)) == 1
    print("Both bots heard the request. Each reported its account problem privately once.")
    p.edit("participate", quill, name=nest, mode="off", guests=False)
    remaining = until(
        lambda: (r if len(r := p.get("harness/v1/bots/participants/" + group)) == 1 else None),
        "Quill removed",
    )
    assert remaining[0]["id"] == scout
    print("Secret room, local participants, both moon identities and revocation verified.")

    # Invite through the same action Messenger uses. Quill's explicit Off
    # must survive joining, and Scout's prior all-messages grant must survive.
    jim = p.ensure("Jim", "You are Jim. Keep replies short.")
    moons = [scout, quill, jim]

    def invite(who):
        p.poke("groups", "group-action-5", {
            "invite": {"flag": group, "ships": who, "a-invite": {"token": None, "note": None}}
        })

    def membership():
        g = p.get("groups/v2/groups")[group]
        return {key for key, row in g["seats"].items() if row["joined"]}

    def speaking():
        return {c["id"]: c["mode"] for c in p.get("harness/v1/bots/participants/" + group)}

    def message(inlines, expected):
        prior = {m: failed(m) for m in moons}
        before = set(p.get("channels/v5/" + nest + "/posts/newest/40/post")["posts"])
        data = dict(essay, sent=now(), content=[dict(inline=inlines)])
        p.poke("channels", "channel-action-1",
               dict(channel=dict(nest=nest, action=dict(post=dict(add=data)))))

        def delta():
            rows = p.get("channels/v5/" + nest + "/posts/newest/40/post")["posts"]
            return [author_ship(v["essay"]["author"]) for k, v in rows.items() if k not in before]

        def heard():
            return {m: len(failed(m) - prior[m]) for m in moons}

        until(lambda: delta() and all(heard()[m] for m in expected), "native mentions", 40)
        time.sleep(1)
        assert delta() == [OWNER]
        assert heard() == {m: int(m in expected) for m in moons}

    invite(moons)
    until(lambda: membership() == {OWNER, *moons}, "three joined seats", 40)
    until(lambda: speaking() == {scout: "all", jim: "mentions"}, "preserved chat modes")
    admissions = p.get("groups/v2/groups")[group]["admissions"]
    assert not admissions["invited"] and not admissions["pending"] and not admissions["tokens"]
    assert not next(r for r in p.bot(jim)["coordination"]["channels"] if r["id"] == nest)["guests"]
    message([{"sect": None}, " Check in."], [scout, jim])
    p.edit("participate", quill, name=nest, mode="mentions", guests=False)
    until(lambda: set(speaking()) == set(moons), "Quill re-enabled")
    message([{"sect": None}, " Hello ", {"ship": jim}, {"sect": None}], moons)
    message([{"sect": None}], moons)
    message([{"ship": quill}, " Just you."], [quill])
    # Unaddressed turns can stay quiet. With no provider, failures on
    # these messages must not post a connection notice to everyone.
    # Test literal mentions separately from optional owner listening.
    for m in moons:
        p.ask(m, "/owner-listen all off")
    message(["@all is literal text"], [scout])
    message([{"sect": "admin"}, " Role only."], [scout])
    assert all(len(notices(m)) == 1 for m in moons)
    p.ask(scout, "/owner-listen all on")
    p.ask(quill, "/owner-listen all on")
    assert "off" in p.ask(jim, "/owner-listen all off")
    assert not p.bot(jim)["coordination"]["ownerListen"]
    assert p.bot(scout)["coordination"]["ownerListen"]
    assert "on" in p.ask(quill, "/owner-listen " + nest + " on")
    assert next(r for r in p.bot(quill)["coordination"]["channels"] if r["id"] == nest)["ownerListen"]
    message([{"sect": None}, " Explicit roll call."], moons)
    print("Owner invites and native All mentions reached each eligible moon exactly once.")

    p.poke("groups", "group-action-5", {
        "group": {"flag": group, "a-group": {"seat": {"ships": [jim], "a-seat": {"del": None}}}}
    })
    until(lambda: jim not in membership() and jim not in speaking(), "Jim removed")
    message([{"sect": None}, " Remaining members?"], [scout, quill])
    print("Removing Jim revoked his channel participation.")


if __name__ == "__main__":
    run()
