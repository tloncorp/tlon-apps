#!/usr/bin/env python3
"""Check alarm replacement on the disposable, credential-free rehearsal only."""

from datetime import datetime, timedelta, timezone

from planet import BASE, CONTAINER, REHEARSAL, Planet, until


def main():
    if not (__debug__ and REHEARSAL and CONTAINER == "tlon-native-1217-check"
            and BASE == "http://127.0.0.1:18867"):
        raise RuntimeError("Only boot.py --rehearse can run this probe.")
    p = Planet()
    if any(row["connected"] for row in p.fleet()["providers"]):
        raise RuntimeError("Expected a rehearsal with no connected services.")
    if any(b["nickname"] == "Clock" for b in p.fleet()["bots"]):
        raise RuntimeError("Expected a clean fixture.")
    before = p.fleet()["global"]
    scout = p.moon("Scout")
    bot = p.ensure("Clock", "Check the schedule.")
    saved = p.runs(scout)["nextScheduleWake"]

    def task(key):
        return next((x for x in p.bot(bot)["tasks"] if x["id"] == key), None)

    def check(key=None):
        expected = task(key)["next"] if key else None
        assert p.runs(bot)["nextScheduleWake"] == expected
        assert p.runs(scout)["nextScheduleWake"] == saved

    def schedule(key, minutes):
        time = datetime.now(timezone.utc) + timedelta(minutes=minutes)
        spec = dict(
            prompt="Check the rehearsal schedule.",
            schedule=f"{time.minute} {time.hour} * * *",
            timezone="UTC",
            runs="1",
            deliveryMode="none",
        )
        old = task(key)
        if old:
            p.edit("reschedule", bot, name=key, timing=spec, revision=old["revision"])
        else:
            p.edit("schedule", bot, name=key, timing=spec)
        until(lambda: task(key) and task(key)["schedule"] == spec["schedule"], "saved task")

    def change(key, action, status):
        rev = task(key)["revision"]
        p.edit(action, bot, name=key, revision=rev)
        if status:
            until(lambda: task(key)["state"] == status, action)
        else:
            until(lambda: task(key) is None, action)

    later, first = "0v1", "0v2"
    schedule(later, 55)
    check(later)
    schedule(first, 30)
    check(first)
    change(first, "pause", "paused")
    check(later)
    change(first, "resume", "active")
    check(first)
    schedule(later, 15)
    check(later)
    for key in (later, first):
        change(key, "cancel", "cancelled")
        change(key, "clear", None)
        check(first if key == later else None)

    assert p.fleet()["global"] == before
    print("Verified the earliest alarm, edits, removal and separation from Scout.")


if __name__ == "__main__":
    main()
