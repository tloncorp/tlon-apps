#!/bin/bash
set -euo pipefail
umask 077
unset TLON_NATIVE_REHEARSAL
cd "$(dirname "$0")"
export PATH="/opt/homebrew/opt/node@24/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"
export PYTHONDONTWRITEBYTECODE=1
python3 -c 'from planet import isolated; isolated()'
if [[ "$(docker inspect --format '{{.State.Status}}' tlon-native-1217)" == exited ]]; then
  docker start tlon-native-1217 >/dev/null
fi
python3 -c "from restart import ready; from planet import until; until(ready,'isolated local planet',120)"
if test -f ../../runtime/claude-loopback.key; then
  python3 -B claude_provider.py resume || echo "Claude Code is offline. Reopen Connect-Claude.command to reconnect."
fi
exec python3 -B - "$@" <<'PY'
import fcntl
import os
import subprocess
import sys
from pathlib import Path

runtime = Path.cwd().parent.parent / "runtime"
runtime.mkdir(mode=0o700, exist_ok=True)
if runtime.is_symlink() or runtime.stat().st_uid != os.getuid() or runtime.stat().st_mode & 0o077:
    raise SystemExit("Use a private demo folder.")
with (runtime / "messenger-launch.lock").open("a") as lock:
    fcntl.flock(lock, fcntl.LOCK_EX)
    sys.exit(subprocess.call(["node", "open-messenger.mjs", *sys.argv[1:]]))
PY
