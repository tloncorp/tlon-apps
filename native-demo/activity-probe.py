#!/usr/bin/env python3
"""Deterministic inference fixture. Only boot.py's RAM-backed, account-free ship.

The responder gets the actual request after all Harness policy checks. Use
events to hold concurrent turns open while inspecting the same projections
that drive Messenger. Neither model text nor a real account is needed.
"""
from __future__ import annotations

import json
from pathlib import Path
from queue import Queue
import re
import subprocess
import tempfile
import threading
import uuid

from acceptance import counts, value_of
from planet import BASE, CONTAINER, NEST, OWNER, REHEARSAL, Planet, author_ship, now, until
import claude_provider as transport


class Call:
    """One expected turn, with an optional tool request on its first step."""

    def __init__(self, bot, tool=None):
        self.bot = bot
        self.answer = "Ready " + uuid.uuid4().hex[:10]
        self.tool = tool
        self.release = threading.Event()
        self.requests = []

    def respond(self, payload):
        self.requests.append(payload)
        if not self.release.wait(timeout=60):
            raise TimeoutError("No release signal from the test")
        if self.tool and len(self.requests) == 1:
            name, args = self.tool
            # A deliberately unadvertised call exercises the execution check.
            return transport.completion(
                json.dumps(dict(tlon_tool=name, arguments=args)), {name}
            )
        return transport.completion(self.answer, set())

    def check(self, include=(), exclude=()):
        assert self.requests
        text = json.dumps(self.requests[0]).casefold()
        assert all(word.casefold() in text for word in include), "missing expected context"
        assert all(word.casefold() not in text for word in exclude), "private or stale context"


def configure(p, bot):
    b = p.bot(bot)
    assert b["provider"] != transport.SLOT and not p.runs(bot)["storesProviderKeys"]
    p.edit("route", bot, provider=transport.SLOT, body="claude-sonnet",
           revision=b["modelRevision"], zdr=False)
    until(lambda: p.bot(bot)["provider"] == transport.SLOT, "local model selection")


def create_chat(p, bots):
    name = "activity-" + uuid.uuid4().hex[:8]
    group = OWNER + "/" + name
    chat = "chat/" + group

    def room():
        return p.get("groups/v2/groups").get(group)

    p.request(
        "/spider/groups/group-create-thread/group-create-1/group-ui-2.json",
        dict(groupId=group, meta=dict(title="Activity test"), guestList=[], channels=[]),
        "POST",
    )
    assert until(room, "team chat")["admissions"]["privacy"] == "secret"
    channel = dict(kind="chat", name=name, group=group, title="Planning",
                   description="Isolated verification", meta=None, readers=[], writers=[])
    p.poke("channels", "channel-action-2", dict(create=channel))
    until(lambda: chat in room()["channels"], "new channel")
    invite = {"flag": group, "ships": bots, "a-invite": {"token": None, "note": None}}
    p.poke("groups", "group-action-5", dict(invite=invite))

    def joined():
        members = room()["seats"]
        return set(members) == {OWNER, *bots} and all(
            members[b]["joined"] and any(
                c["id"] == chat and not c["guests"] and c["mode"] != "off"
                for c in p.bot(b)["coordination"]["channels"]
            ) for b in bots
        )

    until(joined, "owner-invited seats", 40)
    return chat


def computing(p, chat):
    item = p.get("presence/v1/init")["init"].get(chat, {})
    working = item.get("computing", {})
    for status in working.values():
        display = json.loads(status["display"]["blob"])
        assert set(display) <= {"protocol", "thinking", "toolCalls", "threads"}
        assert display["thinking"]
    return set(working)


def concurrent(p, planned, bots, chat=None):
    planned.clear()
    planned.update({bot: Call(bot) for bot in bots})
    marker = "Plan " + uuid.uuid4().hex[:10]
    sent = {}
    if chat:
        essay = dict(content=[dict(inline=[dict(sect=None), " " + marker])],
                     author=OWNER, sent=now(), kind="/chat", meta=None, blob=None)
        p.poke("channels", "channel-action-1",
               dict(channel=dict(nest=chat, action=dict(post=dict(add=essay)))))
    else:
        for bot in bots:
            sent[bot] = p.send(bot, marker)

    def live(bot):
        scope = chat or "dm/" + bot
        return next((r for r in p.get("harness/v1/bots/recent/" + scope + "/all")
                     if r["botShip"] == bot and marker in r["preview"]), None)

    def active():
        if chat:
            return computing(p, "/channel/" + chat)
        active_bots = set()
        for bot in bots:
            row = computing(p, "/dm/" + bot)
            assert row <= {bot}
            active_bots.update(row)
        return active_bots

    def record(row, bot):
        key = row["lensId"].removeprefix("virtual-")
        return p.get("harness/v1/bots/" + bot + "/activity/" + key, True)

    pending = set(bots)
    # The local relay can run three CLI processes. Further calls wait there
    # while all accepted turns remain visible in Harness and Presence.
    until(lambda: sum(bool(c.requests) for c in planned.values()) == min(3, len(bots)),
          "concurrent provider calls", 45)
    until(lambda: active() == pending, "correct Thinking actors", 20)
    runs = {bot: live(bot) for bot in bots}
    for bot, row in runs.items():
        assert row and row["status"] == "running" and row["conversation"] == (chat or bot)
        route = {"provider": transport.SLOT, "model": "claude-sonnet"}
        assert row["botRoute"] == record(row, bot)["lens"]["botRoute"] == route
        assert all(not record(row, other) for other in bots if other != bot)
        if chat:
            assert not computing(p, "/dm/" + bot)
    while pending:
        bot = until(lambda: next((b for b in bots if b in pending and planned[b].requests),
                                 None), "next provider call", 28)
        call = planned[bot]
        if chat:
            call.check([marker], ["copper triangle", "Willow Orbit", "Moss Finch"])
        call.release.set()
        pending.remove(bot)

        def done():
            row = live(bot)
            if not row or row["status"] != "completed":
                return False
            assert runs[bot]["lensId"] == row["lensId"]
            lens = record(row, bot)["lens"]
            assert lens["botRoute"] == row["botRoute"] == runs[bot]["botRoute"]
            return lens["reply"] == call.answer and len(lens["outputs"]) == 1

        until(done, "exact Lens response and receipt", 28)
        until(lambda: active() == pending, "only remaining responders")
        if chat:
            posts = p.get("channels/v5/" + chat + "/posts/newest/20/post")["posts"]
            matching = [v["essay"] for v in posts.values() if call.answer in str(v["essay"])]
            assert len(matching) == 1 and author_ship(matching[0]["author"]) == bot
        else:
            assert p.reply(bot, sent[bot])["text"] == call.answer
        assert len(call.requests) == 1
    print("Verified", len(bots), "concurrent bots, scoped presence and Lens in",
          "a private workspace." if chat else "independent DMs.")


def check_delegation(p, planned, bot):
    marker = "Report " + uuid.uuid4().hex[:10]
    question = "Research " + uuid.uuid4().hex[:10]
    child = Call(bot)

    class Parent(Call):
        def respond(self, payload):
            last = payload["messages"][-1]
            if last["role"] == "user" and marker in str(last["content"]):
                return child.respond(payload)
            return super().respond(payload)

    planned.clear()
    task = dict(prompt=marker, system="Return the report.")
    parent = planned[bot] = Parent(bot, ("run_subagent", task))
    parent.release.set()
    before = p.send(bot, question)
    recent = "harness/v1/bots/recent/dm/" + bot + "/all"

    def find():
        rows = [row for row in p.get(recent) if question in row["preview"]]
        assert len(rows) == 1 and rows[0]["botShip"] == bot
        return rows[0]

    try:
        until(lambda: child.requests, "delegated call", 45)
        row = find()
        assert row["status"] == "running"
        key = row["lensId"].removeprefix("virtual-")

        def lens():
            return p.get("harness/v1/bots/" + bot + "/activity/" + key)["lens"]

        assert lens()["status"] == "tool_running"
        assert "run_subagent" in lens()["tools"]["called"]

        def working():
            here = p.get("presence/v1/init")["init"]
            active = {scope: entry["computing"][bot] for scope, entry in here.items()
                      if bot in entry.get("computing", {})}
            assert marker not in str(active) and question not in str(active)
            assert set(active) <= {"/dm/" + bot}
            return active.get("/dm/" + bot, {}).get("display", {}).get("text")

        until(lambda: working() == "Working with a subagent", "DM activity", 20)
    finally:
        child.release.set()

    assert p.reply(bot, before, 45)["text"] == parent.answer
    until(lambda: not working(), "finished DM")
    until(lambda: lens().get("delivery", {}).get("status") == "delivered", "receipt")
    assert len(child.requests) == 1 and len(parent.requests) == 2
    assert child.answer in str(parent.requests[-1]["messages"][-1])
    assert len(lens()["outputs"]) == 1 and lens()["reply"] == parent.answer
    assert find()["status"] == "completed" and find()["lensId"] == row["lensId"]
    print("Verified a delegated task stayed with its parent bot, DM and Lens entry.")


def check_owner(p, planned, scout, quill):
    def request(bot, tool=None):
        call = planned[bot] = Call(bot, tool)
        call.release.set()
        assert p.ask(bot, "Check my report " + uuid.uuid4().hex[:8]) == call.answer
        if not tool:
            assert len(call.requests) == 1
            return call
        assert len(call.requests) == 2
        return str([row["content"] for row in call.requests[-1]["messages"]
                    if row["role"] == "tool"][-1])

    roster = set(p.roster())
    before = p.fleet()["global"]
    p.ask(scout, "Remember this for all my bots: shipping: Pine 521.")
    p.ask(scout, "Remember this just for you: choice: River 227.")
    item = value_of(p.fleet()["global"], "shipping")
    assert item["actor"] == OWNER and scout in item["source"] and item["explicit"]
    request(quill).check(["Pine 521"], ["River 227"])
    p.ask(scout, "Remember this for all my bots: shipping: Maple 318.")
    request(quill).check(["Maple 318"], ["River 227", "Pine 521"])
    request(scout).check(["Maple 318", "River 227"], ["Pine 521"])
    bot = p.ensure("Reed", "Give short answers.")
    assert bot not in roster and not any(
        p.bot(bot)[x] for x in ("memory", "sessions", "grants")
    )
    configure(p, bot)
    request(bot).check(["Maple 318"], ["Willow Orbit", "River 227", "Pine 521", "Moss Finch"])
    p.ask(bot, "Remember this just for you: shipping: Cedar 879.")
    p.ask(bot, "/new")
    request(bot).check(["Cedar 879"], ["River 227", "Pine 521"])
    for actor in (scout, quill):
        assert NEST in p.bot(actor)["grants"]
        result = request(actor, ("search_project", dict(query="Lantern")))
        assert "Moss Finch" in result and "Jules" in result
    calc = ("calculate", dict(operation="product", values=[263, 759]))
    p.edit("tool", bot, name="calculate", enabled=False)
    until(lambda: "calculate" not in p.bot(bot)["tools"], "revocation")
    prior = counts(p, bot)
    assert str(263 * 759) not in request(bot, calc)
    events = counts(p, bot) - prior
    assert events["calculate/rejected"] == 1 and not events["calculate/completed"]
    assert str(263 * 759) in request(scout, calc)
    p.ask(bot, "Remember this for all my bots: release: Spruce 219.")
    kept = p.fleet()["global"]
    assert value_of(kept, "release")
    assert p.roster()[bot]["nickname"] == "Reed" and bot not in roster
    p.poke("steward", "steward-roster-action-1", dict(retire=dict(ship=bot)))
    until(lambda: not p.bot(bot) and bot not in p.roster(), "temporary bot retirement")
    assert set(p.roster()) == roster and p.fleet()["global"] == kept
    request(quill).check(["Spruce 219", "Maple 318"], ["Cedar 879", "River 227", "Pine 521"])
    p.ask(scout, "Forget this for all my bots: shipping")
    p.ask(quill, "Forget this for all my bots: release")
    p.ask(scout, "Forget this just for you: choice")
    assert p.fleet()["global"] == before
    request(quill).check([], ["Spruce 219", "Maple 318", "Pine 521", "River 227", "Cedar 879"])
    print("Verified owner defaults, private overrides, corrections, reset, project access,",
          "tool enforcement, retirement and forgetting.")


def check_projects(p, planned, lead, peer):
    """Owner reviews on a test ship. Local commands never create fake model runs."""
    before = p.fleet()["global"]

    def message(bot, prompt):
        reply = p.reply(bot, p.send(bot, prompt), 60)
        writ = p.get("chat/v4/dm/" + bot + "/writs/writ/id/" + reply["id"])
        assert author_ship(writ["essay"]["author"]) == bot
        blob = writ["essay"].get("blob") or []
        return reply["text"], json.loads(blob) if isinstance(blob, str) else blob

    def command(bot, text, controls=False):
        reply, entries = message(bot, text)
        types = [v["type"] for v in entries]
        assert "tlon-context-lens" not in types
        if controls:
            assert types == ["a2ui"]
        return reply

    def request(bot, action, params, card=False):
        supplied = ("workspace", {"action": action, "args": params})
        call = planned[bot] = Call(bot, supplied)
        call.release.set()
        reply, entries = message(bot, "Review my project " + uuid.uuid4().hex[:8])
        assert reply == call.answer and len(call.requests) == 2
        assert any(t["function"]["name"] == "workspace" for t in call.requests[0]["tools"])
        refs = [row for row in entries if row["type"] == "tlon-context-lens"]
        assert len(refs) == 1 and refs[0]["botShip"] == bot
        assert any(x["type"] == "a2ui" for x in entries) == card
        if card:
            assert "/work result " in str(entries) and "/work confirm " not in str(entries)
        key = refs[0]["lensId"].removeprefix("virtual-")
        def projection(actor):
            return p.get("harness/v1/bots/" + actor + "/activity/" + key, True)
        assert not projection(peer if bot == lead else lead)
        lens = projection(bot)["lens"]
        assert "workspace" in lens["tools"]["called"]
        assert lens["triggerDetails"]["conversationId"] == bot
        return [m["content"] for m in call.requests[-1]["messages"] if m["role"] == "tool"][-1]

    def menu(bot):
        items = p.get("steward/v1/commands").get(bot) or []
        assert all(item["ownerOnly"] and item["description"] for item in items)
        return [item["name"] for item in items]

    def listed(bot):
        names = menu(bot)
        assert names and len(names) == len(set(names))
        help_text = command(bot, "/help")
        assert re.findall(r"(?m)^/([a-z-]+)\b", help_text) == names
        return names

    def grant(bot, enabled):
        p.edit("tool", bot, name="work", enabled=enabled)
        until(lambda: ("work" in p.bot(bot)["tools"]) == enabled, "project permission")
        until(lambda: ("work" in menu(bot)) == enabled, "project command")

    assert all("work" not in p.bot(b)["tools"] for b in (lead, peer))
    assert "enabled" in command(lead, "/work")
    other = listed(peer)
    assert "work" not in other and "work" not in listed(lead)
    grant(lead, True)
    assert "work" in listed(lead) and menu(peer) == other
    grant(peer, True)
    print("Verified owner-only DM command menus and per-bot permission changes.")
    assert "Private projects" in command(lead, "/work", True)
    assert "Field visit" in command(lead, '/work project-create {"id":"field","title":"Field visit"}')
    assert "Bring maps" in command(lead, "/work task-new Bring maps")
    assert "Bring maps" in command(lead, "/work tasks", True)
    assert "Field visit" in request(lead, "projects", {})
    assert not json.loads(request(peer, "projects", {}))["items"]
    content = dict(id="memo", project="field", title="Route", body="Cobalt")
    draft = json.loads(request(lead, "artifact-create", content))
    assert draft["proposal"]["status"] == "pending"
    assert "error" in request(peer, "artifact", dict(id="memo"))
    accept = dict(id="memo", accept=True)
    assert "error" in request(lead, "review", accept)
    assert "error" in request(lead, "publish", dict(id="memo"))
    decision = json.loads(request(lead, "manage", dict(action="review", args=accept), True))
    assert "Review" in command(lead, decision["confirm"])
    preview = command(lead, decision["inspect"], True)
    assert "Cobalt" in preview and decision["confirm"] in preview
    assert "error" in command(peer, decision["confirm"])
    assert "Saved the draft" in command(lead, decision["confirm"], True)
    assert "settled" in command(lead, decision["confirm"])
    assert "New session" in command(lead, "/new")
    assert "Cobalt" in command(lead, "/work artifact memo", True)
    assert "v1" in command(lead, "/work revisions memo", True)
    assert "Bring maps" in command(lead, "/work tasks", True)
    assert "Cobalt" not in command(peer, "/work artifact memo")
    for b in (lead, peer):
        grant(b, False)
    assert "Cobalt" not in command(lead, "/work artifact memo")
    assert p.fleet()["global"] == before
    print("Verified private project scope, reviews, document history, Lens and permission removal.")


def main():
    if not (__debug__ and REHEARSAL and BASE == "http://127.0.0.1:18867"
            and CONTAINER == "tlon-native-1217-check"):
        raise RuntimeError("Use boot.py --rehearse-activity on a disposable planet.")
    p = Planet()
    if any(x["connected"] for x in p.fleet()["providers"]):
        raise RuntimeError("An account is connected. This fixture must start empty.")
    temp = subprocess.check_output(
        ["docker", "inspect", "--format",
         '{{range .Mounts}}{{if eq .Destination "/piers"}}{{.Type}}{{end}}{{end}}',
         CONTAINER], text=True
    ).strip()
    if temp != "tmpfs":
        raise RuntimeError("Expected a disposable pier.")
    bots = [p.moon(n) for n in ("Scout", "Quill", "Jim")]
    planned = {}
    ready = Queue()

    def scripted(data):
        system = data["messages"][0]["content"]
        match = re.match(r"Your Urbit ship is (~[a-z-]+)", str(system))
        if not match or match[1] not in planned:
            raise RuntimeError("Unexpected model request")
        return planned[match[1]].respond(data)

    def server():
        try:
            transport.serve(scripted, on_ready=ready.put)
        except Exception as exc:
            ready.put(exc)
            raise

    with tempfile.TemporaryDirectory(prefix="tlon-activity-") as scratch:
        transport.RUNTIME = Path(scratch)
        listener = threading.Thread(target=server, daemon=True)
        listener.start()
        handle = ready.get(timeout=150)
        if isinstance(handle, Exception):
            raise handle
        try:
            p.edit("connect", provider=transport.SLOT, id="bot-" + str(uuid.uuid4()),
                   secret=transport.pairing_key())
            until(lambda: any(v["id"] == transport.SLOT and v["connected"]
                              for v in p.fleet()["providers"]), "test connection", 40)
            for b in bots:
                configure(p, b)
            concurrent(p, planned, bots[:2])
            concurrent(p, planned, bots, create_chat(p, bots))
            extra = [p.ensure(n, "Report the result.") for n in ("Rowan", "Laurel")]
            for b in extra:
                configure(p, b)
            team = bots + extra
            concurrent(p, planned, team, create_chat(p, team))
            # A second Rowan is distinct even with the same normalized name.
            # The seventh request only starts on the third wave of workers.
            more = [p.ensure(n, "Report the result.") for n in ("rowan", "Ridge")]
            for b in more:
                configure(p, b)
            seven = team + more
            assert len(set(seven)) == 7
            concurrent(p, planned, seven, create_chat(p, seven))
            check_delegation(p, planned, bots[0])
            check_owner(p, planned, *bots[:2])
            check_projects(p, planned, *extra)
        finally:
            for call in planned.values():
                call.release.set()
            handle.stdin.close()
            listener.join(timeout=20)
            if listener.is_alive() or handle.returncode:
                raise RuntimeError("The temporary responder did not exit cleanly.")


if __name__ == "__main__":
    main()
