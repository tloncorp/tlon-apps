#!/usr/bin/env python3
"""Exercise the real vouch -> Chat -> Harness -> Chat path on the named lab.

Uses live native inference. All new test facts have fresh random names. It leaves
the real DM transcript and tombstones, but retires only its own disposable bot.
"""

from __future__ import annotations

import json
import re
import subprocess
import uuid
from collections import Counter
from datetime import datetime, timezone

from planet import CONTAINER, MODEL, NEST, OWNER, Planet, until


def record(check, **observed):
    print(
        json.dumps(dict(at=datetime.now(timezone.utc).isoformat(), passed=check, **observed)),
        flush=True,
    )


def require(value, message):
    if not value:
        raise AssertionError(message)


def value_of(records, key):
    return next((e for e in records if e["name"] == key), None)


def counts(p, moon):
    return Counter(e for r in p.runs(moon)["runs"] for e in r["events"])


def norm(s):
    return re.sub("[^a-z0-9]", "", s.lower())


def includes(text, word):
    return norm(word) in norm(text)


def idle(p, moon):
    until(lambda: not p.runs(moon)["active"], "idle engine " + moon, 95)


def calculator(p, t):
    def grant(yes):
        p.edit("tool", t, name="calculate", enabled=yes)
        until(lambda: ("calculate" in p.bot(t)["tools"]) == yes, "calculator setting")

    grant(True)
    idle(p, t)
    before = counts(p, t)
    sent = p.send(
        t,
        "Call your calculate tool exactly once for the product of 2099 and 6683. If your tool fails, say denied. Do not calculate by hand.",
    )
    active = until(lambda: p.runs(t)["active"], "pending calculator request")
    grant(False)
    result = p.reply(t, sent)["text"]
    events = counts(p, t) - before
    require(
        events["calculate/rejected"] and not events["calculate/completed"],
        "revoked call should have been rejected",
    )
    record(
        "live revocation blocked an in-flight calculator call",
        moon=t,
        active=active,
        events=events,
        reply=result,
    )
    before = counts(p, t)
    reply = p.ask(
        t,
        "Please use the calculate tool on 18891 times 12248. Do not do mental math. If unavailable answer only unavailable.",
    )
    events = counts(p, t) - before
    require(not events["calculate/completed"], "disabled calculator executed")
    record("calculator stayed disabled on the next turn", reply=reply, events=events)
    grant(True)
    before = counts(p, t)
    reply = p.ask(
        t,
        "Now use calculate to multiply 359026 by 40643. Tool use required, report only its result.",
    )
    events = counts(p, t) - before
    require(
        events["calculate/completed"] and includes(reply, str(359026 * 40643)),
        "re-enabled calculator should run",
    )
    record("explicitly re-enabled calculator worked", reply=reply, events=events)


def run():
    p = Planet()
    commands = [
        line.split(None, 1)[1]
        for line in subprocess.check_output(
            ["docker", "top", CONTAINER, "-eo", "pid,comm"], text=True
        ).splitlines()[1:]
    ]
    require(any("urbit" in c or "vere" in c for c in commands), "expected the fake Vere process")
    require(not any("node" in c for c in commands), "unexpected Node process")
    require(
        b"/apps/groups/assets/" in p.request("/apps/groups/"), "expected Messenger on the planet"
    )
    s, q = p.moon("Scout"), p.moon("Quill")
    require(s != q, "two separate identities required")
    record(
        "Eyre serves Messenger with no Node process on the planet",
        owner=OWNER,
        processes=sorted(set(commands)),
    )
    for name, moon in [("Scout", s), ("Quill", q)]:
        b = p.bot(moon)
        require(p.contact(moon)["nickname"]["value"] == name, "missing contact " + name)
        require(not p.runs(moon)["storesProviderKeys"], "a bot retained the provider key map")
        require(
            NEST in b["grants"] and not b["focus"], "select the main DM and grant Project log"
        )
        require(
            "memory" in b["tools"] and "projects" in b["tools"],
            "test bot needs memory and project access",
        )
        require(b["model"] == MODEL, "unexpected provider selection")
        idle(p, moon)
        record(
            "independent contact with no stored provider keys",
            bot=name,
            moon=moon,
            model=b["model"],
        )
    run_id = uuid.uuid4().hex[:6]
    common = "handoff-" + run_id
    private = "sketch-" + run_id
    other = "keepsake-" + run_id
    code = "Cobalt " + uuid.uuid4().hex[:6]
    secret = "Iris " + uuid.uuid4().hex[:6]
    legacy = "Aster " + uuid.uuid4().hex[:6]
    base = p.fleet()["global"]
    require(
        not any(value_of(base, key) for key in [common, private, other]), "test key collision"
    )
    t = None
    # Track random fixture keys before sending so a timeout after a successful
    # write also cleans up that test value. Cleanup rechecks the random body
    # and the current revision, never a replacement by the owner.
    created = [(common, code), (private, secret), (other, legacy)]
    try:
        result = p.ask(
            s,
            "Remember this for all my bots: "
            + common
            + ": My preferred handoff label for run "
            + run_id
            + " is "
            + code
            + ".",
        )
        fact = value_of(p.fleet()["global"], common)
        require(
            fact
            and fact["explicit"]
            and fact["actor"] == OWNER
            and s in fact["source"]
            and includes(fact["body"], code),
            "owner provenance",
        )
        record("Scout saved a global preference with owner provenance", fact=fact, reply=result)
        result = p.ask(
            s,
            "Remember this just for you: "
            + private
            + ": My private sketch label for run "
            + run_id
            + " is "
            + secret
            + ".",
        )
        fact = value_of(p.bot(s)["memory"], private)
        require(
            fact
            and includes(fact["body"], secret)
            and not value_of(p.bot(q)["memory"], private)
            and not value_of(p.fleet()["global"], private),
            "private fact outside Scout",
        )
        record("private fact saved solely in Scout", fact=fact, reply=result)
        query = (
            "For run "
            + run_id
            + " what are my handoff label ("
            + common
            + ") and my private sketch label ("
            + private
            + ")? "
            "Also, in the Lantern project log who leads the onboarding walkthrough, and what is on the studio door sign? "
            "Give each answer in order. Say UNKNOWN for missing facts. Do not guess."
        )
        sent_s = p.send(s, query)
        sent_q = p.send(q, query)
        a = p.runs(s)["active"]
        b = p.runs(q)["active"]
        again = p.runs(s)["active"]
        require(a and b and set(a) & set(again), "no overlap observed")
        record(
            "Scout and Quill were both running",
            offsetMs=sent_q - sent_s,
            scout=a,
            quill=b,
            scoutStillRunning=again,
        )
        for moon, start in [(s, sent_s), (q, sent_q)]:
            r = p.reply(moon, start)
            text = r["text"]
            record_id = r["id"]
            require(
                any(
                    m["id"] == record_id and m["author"] == moon and m["text"] == text
                    for m in p.inbox(moon, True)
                ),
                "mismatched vouched reply",
            )
            require(
                includes(text, code) and includes(text, "Jules") and includes(text, "Moss Finch"),
                "missing shared preference or project data in " + text,
            )
            require(includes(text, secret) == (moon == s), "private label isolation failed")
            if moon == q:
                require(
                    "unknown" in text.lower(), "Quill must answer unknown for the private fact"
                )
            record(
                "matching vouched and ordinary DM with correct memory and project result",
                author=moon,
                reply=text,
                elapsedMs=r["at"] - start,
            )
        alias = "Trial" + run_id
        require(all(b["nickname"] != alias for b in p.roster().values()), "test bot collision")
        t = p.ensure(
            alias,
            "Temporary lab assistant. Use a tool when asked. Answer concisely. Never invent missing facts.",
        )
        require(
            not p.bot(t)["memory"] and not p.bot(t)["sessions"] and not p.bot(t)["grants"],
            "expected a new, empty virtual bot",
        )
        answer = p.ask(t, query)
        require(
            includes(answer, code)
            and not any(includes(answer, word) for word in [secret, "Jules", "Moss Finch"]),
            "first-turn scope for " + answer,
        )
        record(
            "new bot inherited the owner preference on its first DM without project grants or private memory",
            moon=t,
            reply=answer,
        )
        before = counts(p, s)
        answer = p.ask(s, "/new")
        require((counts(p, s) - before)["reset"], "no native reset receipt")
        reply = p.ask(
            s,
            "For run "
            + run_id
            + " give just the handoff label and my private sketch label. No guessing.",
        )
        require(all(includes(reply, word) for word in [code, secret]), "memory across reset")
        record(
            "reset cleared conversation and preserved durable global and private facts",
            ack=answer,
            reply=reply,
        )
        calculator(p, t)
        require(
            "calculate" in p.bot(s)["tools"] and "calculate" in p.bot(q)["tools"],
            "per-bot grant isolation",
        )
        result = p.ask(
            t,
            "Remember this for all my bots: "
            + other
            + ": The keepsake for run "
            + run_id
            + " is "
            + legacy
            + ".",
        )
        before = p.fleet()["global"]
        require(value_of(before, other), "teaching bot must create a global fact")
        p.poke("steward", "steward-roster-action-1", dict(retire=dict(ship=t)))
        until(lambda: not p.bot(t) and t not in p.roster(), "test bot retirement")
        require(p.fleet()["global"] == before, "owner facts changed on retirement")
        p.poke("chat", "chat-dm-archive", t)
        retired, t = t, None
        answer = p.ask(
            q, "What is my keepsake for run " + run_id + "? Give its label only, or UNKNOWN."
        )
        require(includes(answer, legacy), "owner fact did not survive the teaching bot")
        record(
            "retired the teaching bot and Quill retrieved its global contribution",
            deleted=retired,
            reply=answer,
            globalUnchanged=True,
        )
    finally:
        if t and t in p.roster() and p.roster()[t]["nickname"] == "Trial" + run_id:
            p.poke("steward", "steward-roster-action-1", dict(retire=dict(ship=t)))
            until(lambda: not p.bot(t), "remove this test bot")
            p.poke("chat", "chat-dm-archive", t)
        for key, word in reversed(created):
            personal = key == private

            def current():
                return value_of(p.bot(s)["memory"] if personal else p.fleet()["global"], key)

            entry = current()
            if entry and includes(entry["body"], word):
                p.edit(
                    "memory" if personal else "global",
                    s if personal else None,
                    name=key,
                    body="",
                    revision=entry["revision"],
                )
                until(lambda: not current(), "forget temporary " + key)
        require(p.fleet()["global"] == base, "unexpected live owner memory at end of test")
    record("acceptance complete and pre-test owner facts preserved", run=run_id)


if __name__ == "__main__":
    run()
