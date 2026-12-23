#!/usr/bin/env python3
"""One-shot acceptance client. No polling loop serves bots or generates replies."""

from __future__ import annotations

import argparse
import json
import os
import re
import subprocess
import time
import uuid
from http.cookiejar import CookieJar
from urllib import error, parse, request

REHEARSAL = os.environ.get("TLON_NATIVE_REHEARSAL") == "1"
CONTAINER = "tlon-native-1217-check" if REHEARSAL else "tlon-native-1217"
OWNER = "~sampel-sampel"
PORT = "18867" if REHEARSAL else "18861"
BASE = "http://127.0.0.1:" + PORT
MODEL = "gpt-6.3-astra"
GROUP = OWNER + "/my-desk"
NEST = "chat/" + OWNER + "/project-log"
PERSONAS = {
    "Scout": "You are Scout, a research assistant. Give a concise direct answer, then include evidence when helpful. Identify unknowns. Never invent a source.",
    "Quill": "You are Quill, a writing partner. Write precise, usable copy in natural English. Answer factual questions directly and concisely.",
}
PROJECT = "The Lantern pilot begins on May 14 with 36 independent studios. Jules leads the Thursday onboarding walkthrough. The sign on the studio door says Moss Finch."


def author_ship(value):
    return value if isinstance(value, str) else value["ship"]


def inline_text(node):
    if isinstance(node, str):
        return node
    if isinstance(node, list):
        return "".join(map(inline_text, node))
    if isinstance(node, dict):
        if "break" in node:
            return "\n"
        return "".join(inline_text(x) for x in node.values())
    return ""


def now():
    return time.time_ns() // 1000000


def message_id(sent):
    moment = format((sent << 64) // 1000 + 170141184475152167957503069145530368000, ",d").replace(
        ",", "."
    )
    return OWNER + "/" + moment


def until(fn, goal, timeout=22):
    end = time.monotonic() + timeout
    while True:
        value = fn()
        if value:
            return value
        if time.monotonic() > end:
            raise TimeoutError("Timed out waiting for " + goal)
        time.sleep(0.3)


def local_docker():
    if os.environ.get("DOCKER_HOST") and not os.environ.get("DOCKER_CONTEXT"):
        host = os.environ["DOCKER_HOST"]
    else:
        host = subprocess.check_output(
            ["docker", "context", "inspect", "--format", "{{.Endpoints.docker.Host}}"], text=True
        ).strip()
    if not host.startswith("unix://"):
        raise RuntimeError("The native lab requires a local Docker socket.")


def isolated():
    local_docker()
    template = '{{index .Config.Labels "purpose"}}|{{.Config.Cmd}}|{{(index (index .HostConfig.PortBindings "8080/tcp") 0).HostIp}}|{{(index (index .HostConfig.PortBindings "8080/tcp") 0).HostPort}}'
    value = subprocess.check_output(["docker", "inspect", "-f", template, CONTAINER], text=True)
    if value.strip() != "tlon-native-lab|[sampel-sampel]|127.0.0.1|" + PORT:
        raise RuntimeError("Only the loopback native lab may run these checks.")


class LocalOnly(request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


class Planet:
    def __init__(self):
        isolated()
        self.jar = CookieJar()
        self.http = request.build_opener(
            request.ProxyHandler({}), request.HTTPCookieProcessor(self.jar), LocalOnly()
        )
        code = subprocess.check_output(
            ["docker", "exec", "-i", CONTAINER, "bash", "/repo/native-demo/ship.sh", "login"],
            stderr=subprocess.DEVNULL,
            timeout=60,
            text=True,
        ).strip()
        if not re.fullmatch("[a-z-]+", code):
            raise ValueError("Isolated ship login unavailable")
        data = parse.urlencode({"password": code}).encode()
        try:
            self.http.open(BASE + "/~/login", data, timeout=30).close()
        except error.HTTPError as e:
            if e.code not in (302, 303, 307):
                raise
        if not any(c.name == "urbauth-" + OWNER for c in self.jar):
            raise RuntimeError("Expected an authenticated isolated planet")
        self.connection = "/~/channel/lab-" + uuid.uuid4().hex
        self.seq = 0

    def request(self, path, data=None, method="GET", optional=False):
        if not path.startswith("/") or path.startswith("//"):
            raise ValueError("relative planet path required")
        q = request.Request(
            BASE + path,
            method=method,
            data=None if data is None else json.dumps(data).encode(),
            headers={"content-type": "application/json"},
        )
        try:
            with self.http.open(q, timeout=60) as response:
                return response.read()
        except error.HTTPError as e:
            if optional and e.code == 404:
                return b"null"
            raise

    def get(self, path, optional=False):
        return json.loads(
            self.request("/~/scry/" + path + ".json?_=" + str(now()), optional=optional)
        )

    def poke(self, app, mark, payload):
        self.seq += 1
        self.request(
            self.connection,
            [dict(id=self.seq, action="poke", ship=OWNER[1:], app=app, mark=mark, json=payload)],
            "PUT",
        )

    def roster(self):
        return self.get("steward/v1/roster")["init"] or {}

    def fleet(self):
        fleet = self.get("harness/v1/bots")
        assert fleet["owner"] == OWNER
        return fleet

    def edit(self, op, bot=None, **fields):
        data = dict(op=op, **fields)
        if bot:
            data["bot"] = bot
        self.poke("harness", "harness-fleet-1", data)

    def ensure(self, nickname, persona=None):
        def find():
            return next(
                (
                    m
                    for m, b in self.roster().items()
                    if b["nickname"] == nickname and b["harness"] == "harness"
                ),
                None,
            )

        moon = find()
        if not moon:
            self.poke(
                "steward",
                "steward-roster-action-1",
                dict(
                    mint=dict(
                        nickname=nickname,
                        persona=persona or PERSONAS[nickname],
                        avatar=None,
                        model=MODEL,
                        harness="harness",
                    )
                ),
            )
            moon = until(find, "mint " + nickname)
        return until(lambda: self.bot(moon), "Harness state for " + nickname)["id"]

    def bot(self, moon):
        return next((b for b in self.fleet()["bots"] if b["id"] == moon), None)

    def moon(self, nickname):
        return next(b["id"] for b in self.fleet()["bots"] if b["nickname"] == nickname)

    def verify(self, moon):
        bot = self.roster().get(moon)
        if not bot or bot.get("harness") != "harness":
            raise RuntimeError("A local Steward moon is required")

    def contact(self, moon):
        return self.get("contacts/v1/contact/" + moon, True)

    def runs(self, moon):
        return self.get("harness/v1/bots/" + moon + "/runs")

    def inbox(self, moon, vouched=False):
        path = (
            "chat/v4/vouched/" + moon + "/dm/" + OWNER if vouched else "chat/v4/dm/" + moon
        ) + "/writs/newest/64/light"
        got = self.get(path, True) or {}
        result = []
        for key, writ in (got.get("writs") or {}).items():
            essay = writ["essay"]
            author = essay["author"]
            text = "\n".join(map(inline_text, essay["content"]))
            result.append(
                dict(
                    id=writ["seal"].get("id", key),
                    seq=writ["seal"].get("seq"),
                    at=essay["sent"],
                    author=author_ship(author),
                    text=text,
                )
            )
        return sorted(result, key=lambda r: r["seq"])

    def send(self, moon, text):
        self.verify(moon)
        sent = now()
        essay = dict(
            content=[dict(inline=[text])],
            author=OWNER,
            sent=sent,
            kind="/chat",
            meta=None,
            blob=None,
        )
        diff = dict(id=message_id(sent), delta=dict(add=dict(essay=essay, time=None)))
        self.poke("chat", "chat-dm-action-2", dict(ship=moon, diff=diff))
        return sent

    def thread(self, moon, parent, text):
        self.verify(moon)
        when = now()
        essay = dict(content=[dict(inline=[text])], author=OWNER, sent=when, blob=None)
        add = {"reply-essay": essay, "time": None}
        delta = dict(reply=dict(id=message_id(when), meta=None, delta=dict(add=add)))
        self.poke("chat", "chat-dm-action-2", dict(ship=moon, diff=dict(id=parent, delta=delta)))

        def answer():
            writ = self.get("chat/v4/dm/" + moon + "/writs/writ/id/" + parent)
            for reply in (writ["seal"]["replies"] or {}).values():
                response = reply["reply-essay"]
                if (
                    response["sent"] >= when
                    and author_ship(response["author"]) == moon
                    and reply["seal"]["parent-id"] == parent
                ):
                    return inline_text(response["content"])

        return until(answer, "threaded reply in the same DM", 110)

    def reply(self, moon, after, timeout=125):
        # The Docker and host clocks can differ by a few milliseconds. Chat
        # assigns each writ a sequence in this DM. Use the request's actual
        # identity and position instead of testing the wall time of the reply.
        request_id = message_id(after)

        def answered():
            items = self.inbox(moon)
            seq = next((m["seq"] for m in items if m["id"] == request_id), None)
            if seq is None:
                return None
            return next((m for m in items if m["author"] == moon and m["seq"] > seq), None)

        return until(answered, "DM from " + moon, timeout)

    def ask(self, moon, prompt):
        return self.reply(moon, self.send(moon, prompt))["text"]

    def ensure_project(self):
        def group():
            return (self.get("groups/v2/groups") or {}).get(GROUP)

        desk = group()
        if not desk:
            self.request(
                "/spider/groups/group-create-thread/group-create-1/group-ui-2.json",
                dict(groupId=GROUP, meta=dict(title="My desk"), guestList=[], channels=[]),
                "POST",
            )
            desk = until(group, "owner-only group")
        if desk["admissions"]["privacy"] != "secret" or list(desk["seats"]) != [OWNER]:
            raise RuntimeError("Test project must be private and have only the fake owner")
        if NEST not in desk["channels"]:
            self.poke(
                "channels",
                "channel-action-2",
                dict(
                    create=dict(
                        kind="chat",
                        name="project-log",
                        group=GROUP,
                        title="Project log",
                        description="Private pilot updates.",
                        meta=None,
                        readers=[],
                        writers=[],
                    )
                ),
            )
            until(lambda: NEST in group()["channels"], "project channel")

        def posts():
            return self.get("channels/v5/" + NEST + "/posts/newest/12/post", True)

        page = until(posts, "project log history")
        if not page.get("posts"):
            essay = dict(
                content=[dict(inline=[PROJECT])],
                author=OWNER,
                sent=now(),
                kind="/chat",
                meta=None,
                blob=None,
            )
            self.poke(
                "channels",
                "channel-action-1",
                dict(channel=dict(nest=NEST, action=dict(post=dict(add=essay)))),
            )
            until(lambda: posts()["posts"], "project post")
        return NEST


if __name__ == "__main__":
    args = argparse.ArgumentParser()
    args.add_argument(
        "action", choices=["setup", "status", "web", "project", "dm", "read", "contacts"]
    )
    args.add_argument("values", nargs="*")
    opts = args.parse_args()
    p = Planet()
    if opts.action == "setup":
        for nick in PERSONAS:
            print(nick, p.ensure(nick), flush=True)
    if opts.action == "status":
        print("roster", [(moon, b["nickname"]) for moon, b in p.roster().items()])
        f = p.fleet()
        print(
            "native bots",
            [(b["id"], b["nickname"], b["model"], b["sessions"]) for b in f["bots"]],
        )
        print("global keys", [e["name"] for e in f["global"]])
        print("sources", f["sources"])
    if opts.action == "web":
        doc = p.request("/apps/groups/")
        print("Eyre", len(doc), "bytes", b"/apps/groups/assets/" in doc)
        print("Session", OWNER.encode()[1:] in p.request("/session.js"))
    if opts.action == "project":
        print(p.ensure_project())
    if opts.action == "dm":
        print(p.ask(p.moon(opts.values[0]), " ".join(opts.values[1:])))
    if opts.action == "read":
        moon = p.moon(opts.values[0])
        for source in [False, True]:
            print("vouched" if source else "inbox", p.inbox(moon, source)[-4:])
    if opts.action == "contacts":
        print([(b["id"], p.contact(b["id"])) for b in p.fleet()["bots"]])
