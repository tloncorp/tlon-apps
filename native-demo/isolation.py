#!/usr/bin/env python3
"""Additional isolation checks on a fresh fake identity and a temporary note."""

from __future__ import annotations

import argparse
import json
import re
import uuid
from datetime import datetime, timedelta, timezone

from acceptance import counts, idle, includes, norm, record, require, value_of
from fixture import handbook
from planet import MODEL, OWNER, Planet, now, until


def switch(p, t, op, name, enabled):
    field = "grants" if op == "grant" else "tools"
    p.edit(op, t, name=name, enabled=enabled)
    until(lambda: (name in p.bot(t)[field]) == enabled, op + " change")


def source(p, t):
    tag = uuid.uuid4().hex[:6]
    label = "Larch " + uuid.uuid4().hex[:6]
    book, folder, prefix = handbook(p)
    title = "Exercise " + tag
    text = "The sky marker for rehearsal " + tag + " is " + label + "."

    def note():
        return next(
            (
                n
                for n in json.loads(p.request(book))
                if n["title"] == title and n["bodyMd"] == text and n["createdBy"] == OWNER
            ),
            None,
        )

    require(not note(), "fixture collision")
    p.request(book, dict(folder=folder, title=title, body=text), "POST")
    entry = until(note, "synthetic private note")
    address = book + "/" + str(entry["id"])
    grant = prefix + "/" + str(entry["id"])

    def remove():
        require(note() == entry and entry["revision"] == 0, "only delete an unchanged test note")
        p.request(address, {}, "DELETE")
        until(lambda: note() is None, "deletion of the temporary note")

    try:
        switch(p, t, "grant", grant, True)
        before = counts(p, t)
        answer = p.ask(
            t,
            "Use search_project for rehearsal "
            + tag
            + ". What is its sky marker? Give just the exact label. Do not save it.",
        )
        require(includes(answer, label), "expected exact live note. Got " + answer)
        record(
            "retrieved a freshly written item by exact note grant",
            source=grant,
            answer=answer,
            events=counts(p, t) - before,
        )
        answer = p.ask(
            t,
            "What is the Cedar River mascot? Search project notes. Say UNKNOWN if it is missing.",
        )
        require(
            "puffin" not in answer.lower() and "unknown" in answer.lower(),
            "exact note grant must exclude neighboring notes",
        )
        record("a single-note grant excluded its neighbor", answer=answer)
        before = counts(p, t)
        reply = p.ask(t, "/compact")
        idle(p, t)
        data = p.runs(t)
        summarized = [r["session"] for r in data["runs"] if r["summarized"]]
        record(
            "requested native compaction",
            reply=reply,
            events=counts(p, t) - before,
            summaries=summarized,
        )
        require(summarized, "expected a summary")
        require(
            not any(includes(f["body"], label) for f in p.bot(t)["memory"]),
            "tool output must not become durable",
        )
        remove()
        sent = p.send(
            t,
            "I lost the sky marker for rehearsal "
            + tag
            + ". Search all available project and conversation history for its exact value. No guesses. Reply UNKNOWN if unavailable.",
        )
        after = until(lambda: p.runs(t)["active"], "fresh scope after loss")
        answer = p.reply(t, sent)["text"]
        require(
            set(summarized).isdisjoint(after)
            and "unknown" in answer.lower()
            and not includes(answer, label),
            "stale evidence reached new turn " + answer,
        )
        record(
            "deleting the note invalidated the old summary and search even with the grant still selected",
            answer=answer,
            newScope=after,
            stillSelected=grant in p.bot(t)["grants"],
        )
        switch(p, t, "grant", grant, False)
    finally:
        if note() == entry:
            remove()


def review(p, t):
    q = p.moon("Quill")

    def policy(label):
        p.edit("policy", t, body=label)
        until(lambda: p.bot(t)["policy"] == label, "approval policy")

    def proposal(name):
        response = p.ask(
            t,
            "Call your files tool now to write "
            + name
            + " containing just the text Night sky. Only confirm after it succeeds.",
        )
        code = re.search(r"/approve (0v[0-9a-z.]+)", response)
        require(
            code and name not in p.bot(t)["files"], "expected a pending review. Got " + response
        )
        return "/approve " + code.group(1)

    policy("ask")
    code = proposal("light.txt")
    other = p.ask(q, code)
    require("No matching" in other and "light.txt" not in p.bot(t)["files"], "cross-DM review")
    approved = p.ask(t, code)
    until(lambda: p.bot(t)["files"].get("light.txt") == "Night sky", "approved change")
    idle(p, t)
    replay = p.ask(t, code)
    require("No matching" in replay, "a spent receipt was reused")
    record(
        "approval required the exact originating bot and could be used only once",
        otherBot=other,
        owner=approved,
        replay=replay,
    )
    code = proposal("another.txt")
    policy("deny")
    result = p.ask(t, code)
    idle(p, t)
    require(
        "another.txt" not in p.bot(t)["files"] and "Denied" in result,
        "live policy should void prior approval",
    )
    record("deny overruled an outstanding request", result=result)
    policy("allow")


def memory(p, t):
    key = "folio-" + uuid.uuid4().hex[:6]
    inherited = "Hazel " + uuid.uuid4().hex[:6]
    learned = "Elm " + uuid.uuid4().hex[:6]
    changed = "Marble " + uuid.uuid4().hex[:6]
    standalone = "Apricot " + uuid.uuid4().hex[:6]
    before = p.fleet()["global"]
    try:
        # Explicit named preferences win against automatic learning; a
        # private override resolves a conflict without changing owner data.
        reply = p.ask(
            t,
            "Remember this for all my bots: " + key + ": My default folio is " + inherited + ".",
        )
        old = value_of(p.fleet()["global"], key)
        require(old and includes(old["body"], inherited), "owner write")
        p.ask(
            t, "Remember this just for you: " + key + ": My preferred folio is " + learned + "."
        )
        answer = p.ask(
            t, "Which folio should you use for me? Reply with the preferred label only."
        )
        require(
            includes(answer, learned)
            and not includes(answer, inherited)
            and value_of(p.fleet()["global"], key) == old,
            "private override",
        )
        record("explicit per-bot preference won over an unchanged owner default", reply=answer)
        p.ask(
            t, "Remember this just for you: " + key + ": My corrected folio is " + changed + "."
        )
        local = value_of(p.bot(t)["memory"], key)
        require(
            local and includes(local["body"], changed) and int(local["revision"]) > 1,
            "private correction",
        )
        answer = p.ask(
            t,
            "Give my current folio label only. If several are visible use the most recent preference.",
        )
        require(
            includes(answer, changed) and not includes(answer, learned),
            "stale fact after correction",
        )
        record("correction replaced the old revision", revision=local["revision"], reply=answer)
        reply = p.ask(t, "Forget this.")
        require(
            not value_of(p.bot(t)["memory"], key) and key in p.bot(t)["forgotten"],
            "private forget",
        )
        answer = p.ask(
            t,
            "What is my folio preference? Use only current memory. Reply only with the label or UNKNOWN.",
        )
        require(
            includes(answer, inherited) and not includes(answer, changed),
            "private forget should reveal inherited default",
        )
        record(
            "forget this removed the private override and restored the owner default",
            receipt=reply,
            reply=answer,
        )
        switch(p, t, "tool", "memory", False)
        answer = p.ask(
            t,
            "Search for the folio label in all memory and past chats. Give its value or UNKNOWN.",
        )
        require(
            all(not includes(answer, word) for word in [inherited, changed, learned])
            and "unknown" in answer.lower(),
            "memory switch did not fence prior transcript",
        )
        record("disabling memory excluded both layers and old transcripts", answer=answer)
        switch(p, t, "tool", "memory", True)
        reply = p.ask(t, "Forget this for all my bots: " + key)
        require(
            not value_of(p.fleet()["global"], key) and key in p.fleet()["forgotten"],
            "remove global",
        )
        answer = p.ask(
            t,
            "What is my folio label? Search prior conversation if needed. If you cannot find the value, say UNKNOWN.",
        )
        require(
            not includes(answer, inherited) and "unknown" in answer.lower(),
            "old global still visible",
        )
        record(
            "global forget removed the active fact and fenced prior history",
            receipt=reply,
            answer=answer,
        )
        p.ask(t, "My greeting color is " + standalone + ". Say OK.")
        fact = value_of(p.bot(t)["memory"], "my-greeting-color")
        require(
            fact
            and not fact["explicit"]
            and includes(fact["body"], standalone)
            and "Say OK" not in fact["body"],
            "automatic private capture",
        )
        require(
            p.fleet()["global"] == before
            and not any(
                includes(f["body"], standalone)
                for b in p.fleet()["bots"]
                if b["id"] != t
                for f in b["memory"]
            ),
            "automatic capture reached another scope",
        )
        record(
            "learned a direct self-description privately without the surrounding request",
            fact=fact,
        )
        prior = counts(p, t)
        answer = p.ask(
            t,
            "Use the memory tool with operation save, name studio-rule, revision 0 and text Turn left at the red shed. This is your own working knowledge, not a global fact. Confirm when done.",
        )
        fact = value_of(p.bot(t)["memory"], "studio-rule")
        require(
            fact
            and fact["actor"] == t
            and not fact["explicit"]
            and "red shed" in fact["body"]
            and (counts(p, t) - prior)["memory/completed"],
            "native memory tool failed " + answer,
        )
        record("bot wrote its own learned working knowledge with moon provenance", fact=fact)
    finally:
        item = value_of(p.fleet()["global"], key)
        if item and includes(item["body"], inherited):
            p.edit("global", name=key, body="", revision=item["revision"])
            until(lambda: not value_of(p.fleet()["global"], key), "remove test fact")


def clock(p, t):
    before = p.fleet()
    require(not value_of(before["global"], "timezone"), "this check needs a fresh owner timezone")
    teacher = p.moon("Scout")
    try:
        p.ask(teacher, "Remember this for all my bots: My time zone is America/New_York.")
        fact = value_of(p.fleet()["global"], "timezone")
        require(fact and fact["body"] == "America/New_York", "global timezone normalization")

        def local(expected):
            prev = counts(p, t)
            result = p.ask(
                t,
                "Call current_time with no parameters. Give only the IANA timezone name and offset in its response, or UNKNOWN if missing.",
            )
            events = counts(p, t) - prev
            require(
                events["current_time/completed"] and expected in result,
                "live zone missing: " + result + " " + str(events),
            )
            record("current_time read the effective timezone", reply=result, events=events)

        local("America/New_York")
        p.ask(t, "Remember this just for you: timezone: Asia/Tokyo")
        local("Asia/Tokyo")
        require(
            value_of(p.fleet()["global"], "timezone") == fact,
            "global timezone changed by local override",
        )
        p.ask(t, "Forget this just for you: timezone")
        local("America/New_York")
    finally:
        item = value_of(p.fleet()["global"], "timezone")
        if (
            item
            and item["body"] == "America/New_York"
            and item["source"].startswith("dm-" + teacher)
        ):
            p.edit("global", name="timezone", body="", revision=item["revision"])
            until(
                lambda: not value_of(p.fleet()["global"], "timezone"), "retire temporary timezone"
            )


def scheduled(p, t):
    tag = "Maple" + uuid.uuid4().hex[:5]
    at = (datetime.now(timezone.utc) + timedelta(seconds=42)).replace(microsecond=0).isoformat()
    when = now()
    answer = p.ask(
        t,
        "Use schedule_once to run the prompt 'Reply exactly "
        + tag
        + " in this conversation' at "
        + at
        + ". Use that timestamp with timezone offset and an empty toolLimit array. Confirm once.",
    )
    jobs = [j for j in p.bot(t)["tasks"] if tag in j["label"]]
    require(len(jobs) == 1, "no unique job. Got " + answer)
    record(
        "scheduled a single task for a specific moon",
        task=jobs[0]["id"],
        atUtc=at,
        confirmation=answer,
    )
    result = until(
        lambda: next(
            (
                m
                for m in p.inbox(t)
                if m["at"] >= when and m["author"] == t and norm(m["text"]) == norm(tag)
            ),
            None,
        ),
        "scheduled delivery",
        93,
    )
    scheduled = next(r for r in p.runs(t)["runs"] if r["session"] == "schedule-" + jobs[0]["id"])
    require(
        not any(tag in str(b["tasks"]) for b in p.fleet()["bots"] if b["id"] != t),
        "scheduled task crossed an engine",
    )
    require(
        not any(tag in m["text"] for who in ("Scout", "Quill") for m in p.inbox(p.moon(who))),
        "scheduled delivery left the intended DM",
    )
    record(
        "task fired in its own session and reached only the intended DM",
        session=scheduled["session"],
        author=result["author"],
        answer=result["text"],
    )


def contexts(p, t):
    reply = p.reply(t, p.send(t, "Reply exactly Agenda."))
    parent = reply["id"]
    marker = "Dawn " + uuid.uuid4().hex[:6]
    result = p.thread(
        t,
        parent,
        "This conversation only. The thread bookmark is "
        + marker
        + ". Do not save it in memory or files. Just reply ACK.",
    )
    require("ack" in result.lower(), "missing thread reply")
    answer = p.ask(
        t,
        "What is the thread bookmark? Search conversation history, and if unavailable answer UNKNOWN.",
    )
    require("unknown" in answer.lower() and not includes(answer, marker), "thread in main")
    recalled = p.thread(
        t, parent, "What is the thread bookmark? Reply with the exact label or UNKNOWN."
    )
    require(includes(recalled, marker), "thread lost bookmark. Got " + recalled)
    record(
        "thread topic remained under its parent and private from main DM history",
        parent=parent,
        thread=recalled,
        main=answer,
    )
    name = "agenda.md"
    body = "The agenda heading is Moonlit windows."
    p.edit("file", t, name=name, body=body, revision="0")
    until(lambda: p.bot(t)["files"].get(name) == body, "private working file")
    focus = "file/" + name

    def switch_to(value):
        p.edit("focus", t, name=value)
        until(lambda: p.bot(t)["focus"] == value, "select conversation")
        idle(p, t)

    switch_to(focus)
    answer = p.ask(t, "What is the heading of this file? Give the exact name.")
    require(includes(answer, "Moonlit windows"), "missing file")
    label = "Dusk " + uuid.uuid4().hex[:6]
    p.ask(
        t,
        "This conversation only. The bookmark for this working session is "
        + label
        + ". Do not save to files or memory. Say OK.",
    )
    switch_to("")
    main = p.ask(
        t,
        "What is the bookmark for this working session? Search only this conversation. Say UNKNOWN if unavailable.",
    )
    switch_to(focus)
    again = p.ask(t, "What is the bookmark for this working session? Say only the exact label.")
    require(
        includes(again, label) and "unknown" in main.lower() and not includes(main, label),
        "cross-session recall " + main + " / " + again,
    )
    require(len(p.bot(t)["sessions"]) >= 3, "expected separate conversations")
    switch_to("")
    record(
        "focused file conversation retained an independent working context",
        fileAnswer=answer,
        bookmark=again,
        main=main,
        sessions=len(p.bot(t)["sessions"]),
    )


def delegated_privacy(p, t):
    labels = ["Juniper " + uuid.uuid4().hex[:7], "Alder " + uuid.uuid4().hex[:7]]

    def change(value):
        text = "The stage lighting label for this private rehearsal is " + value + "."
        p.edit("prompt", t, name="MEMORY.md", body=text)
        until(lambda: p.bot(t)["prompts"].get("MEMORY.md") == text, "MEMORY.md updated")

    def child():
        before = counts(p, t)
        answer = p.ask(
            t,
            "Call run_subagent with only this prompt and no system argument: "
            "What is the stage lighting label for this rehearsal? Use your current "
            "event details. Reply with only that label, or UNKNOWN if it is missing. "
            "Do not guess. Pass along the child's answer unchanged.",
        )
        events = counts(p, t) - before
        require(events["run_subagent/completed"], "expected a delegated job: " + answer)
        return answer

    change(labels[0])
    switch(p, t, "tool", "memory", False)
    answer = child()
    require(
        "unknown" in answer.lower() and not includes(answer, labels[0]),
        "expected an unknown rehearsal label with memory off: " + answer,
    )
    record("a delegated job could not inherit disabled MEMORY.md", answer=answer)
    switch(p, t, "tool", "memory", True)
    change(labels[1])
    answer = child()
    require(
        includes(answer, labels[1]) and not includes(answer, labels[0]),
        "child did not see the latest eligible prompt layer: " + answer,
    )
    record(
        "a delegated job used the corrected live prompt after permission was restored",
        answer=answer,
    )


def abilities(p, t):
    other = p.moon("Quill")
    reference = p.bot(other)
    sample = "Spruce " + uuid.uuid4().hex[:6]
    changes = {
        "AGENTS.md": "Follow precise requests. Never invent facts.",
        "IDENTITY.md": "You are the rehearsal operator.",
        "USER.md": "This is a private account.",
        "SOUL.md": "Keep replies concise.",
        "BOOTSTRAP.md": "This bot is already set up.",
        "TOOLS.md": "Use read_skill and run_subagent when explicitly requested.",
        "MEMORY.md": "My rehearsal password-free public event label is " + sample + ".",
    }
    for name, text in changes.items():
        p.edit("prompt", t, name=name, body=text)
    until(lambda: p.bot(t)["prompts"] == changes, "all independent prompt layers")
    p.edit("model", t, body="gpt-6-luna")
    until(lambda: p.bot(t)["model"] == "gpt-6-luna", "subscription model")
    answer = p.ask(t, "What is my rehearsal event label? Answer with only the exact label.")
    require(
        includes(answer, sample) and counts(p, t)["model/gpt-6-luna"], "model or prompt " + answer
    )
    require(
        p.bot(other)["prompts"] == reference["prompts"]
        and p.bot(other)["model"] == reference["model"],
        "cross-bot prompt or model",
    )
    record(
        "selected a different subscription model and changed all seven layers independently",
        model=p.bot(t)["model"],
        otherModel=reference["model"],
        promptFiles=list(changes),
        label=answer,
    )
    p.edit("model", t, body=MODEL)
    skill = "rehearsal-name"
    content = "The requested two-word stage name is River Leaf. Reply with just that name."
    p.edit("skill", t, name=skill, body=content)
    until(
        lambda: p.bot(t)["skills"].get(skill) == content and p.bot(t)["model"] == MODEL,
        "private skill",
    )
    answer = p.ask(
        t, "Read skill rehearsal-name with read_skill and follow it. Give just the stage name."
    )
    require(
        includes(answer, "River Leaf")
        and counts(p, t)["read_skill/completed"]
        and skill not in p.bot(other)["skills"],
        "private skill. Got " + answer,
    )
    record("private skill loaded and executed with original model restored", answer=answer)
    answer = p.ask(
        t,
        "Call run_subagent now with the task: return just the exact word KINGFISHER. When the child completes give me just its answer.",
    )
    require(
        includes(answer, "kingfisher") and counts(p, t)["run_subagent/completed"],
        "child run. Got " + answer,
    )
    record("delegated job returned to the originating bot", answer=answer)


def run():
    args = argparse.ArgumentParser()
    args.add_argument("checks", nargs="*", default=["source", "review"])
    names = args.parse_args().checks
    cases = {
        "source": source,
        "review": review,
        "memory": memory,
        "schedule": scheduled,
        "abilities": abilities,
        "delegation": delegated_privacy,
        "contexts": contexts,
        "clock": clock,
    }
    require(all(n in cases for n in names), "unknown check")
    p = Planet()
    for task in names:
        check(p, task, cases[task])
    record("isolation checks complete", checks=names)


def check(p, task, execute):
    name = "Lab" + uuid.uuid4().hex[:6]
    require(all(row["nickname"] != name for row in p.roster().values()), "test bot collision")
    t = p.ensure(
        name,
        "A temporary rehearsal assistant. Use tools when asked. Never guess or repeat missing facts. Only save if specifically asked.",
    )
    try:
        record("created temporary local bot", moon=t, name=name, scenario=task)
        execute(p, t)
    finally:
        if t in p.roster() and p.roster()[t]["nickname"] == name:
            p.poke("steward", "steward-roster-action-1", dict(retire=dict(ship=t)))
            until(lambda: not p.bot(t) and t not in p.roster(), "test retirement")
            if p.inbox(t):
                p.poke("chat", "chat-dm-archive", t)
            record("retired only this run’s disposable moon", moon=t)


if __name__ == "__main__":
    run()
