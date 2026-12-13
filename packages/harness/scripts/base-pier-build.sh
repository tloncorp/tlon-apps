#!/bin/bash
# Build a cached base pier for SHIP in /base-piers/SHIP with %mcp installed and
# running, then stop the ship cleanly and publish it atomically. Safe to call
# concurrently for the same ship: a per-ship lock serializes the first build and
# later callers return once .ready exists.
#
#   base-pier-build.sh SHIP

set -eo pipefail

ship=${1#\~}
[[ $ship =~ ^[a-z-]+$ ]] || { echo "'$1' is not a ship name such as ~zod" >&2; exit 2; }

ready="/base-piers/$ship/.ready"
[ -f "$ready" ] && exit 0

mkdir -p /base-piers
chmod 1777 /base-piers

exec 9>"/base-piers/.lock-$ship"
flock 9

[ -f "$ready" ] && exit 0

rm -rf /base-piers/.tmp-"$ship"-*
tmp_dir="/base-piers/.tmp-$ship-$$"
mkdir -p "$tmp_dir"
pier="$tmp_dir/$ship"
pier_dir="$pier"
http_port=8080
container="base-pier-$ship"
click="/repo/packages/harness/scripts/click -b urbit"
in_ship=""

urbit_pid=
function stop_builder
{
  if [ -n "$urbit_pid" ] && kill -0 "$urbit_pid" 2>/dev/null
  then
    kill -TERM "$urbit_pid" 2>/dev/null || true
    for _ in $(seq 1 60)
    do
      kill -0 "$urbit_pid" 2>/dev/null || break
      sleep 1
    done
    if kill -0 "$urbit_pid" 2>/dev/null
    then
      kill -KILL "$urbit_pid" 2>/dev/null || true
      wait "$urbit_pid" 2>/dev/null || true
    fi
  fi
}

function clean_failed
{
  stop_builder
  rm -rf "$tmp_dir"
}
trap clean_failed EXIT

function await_ship
{
  until wget -q -O /dev/null "http://127.0.0.1:$2/~/login" 2>/dev/null
  do
    if ! kill -0 "$urbit_pid" 2>/dev/null
    then
      echo "~$1 exited during base-pier build" >&2
      return 1
    fi
    sleep 1
  done
}

source /repo/packages/harness/scripts/setup-lib.sh

echo "Building cached base pier for ~$ship..."
urbit -F "$ship" -B "$URBIT_PILL" -c "$pier" -t --http-port "$http_port" --loom 33 \
  > "/base-piers/.build-$ship.log" 2>&1 < /dev/null &
urbit_pid=$!

await_ship "$ship" "$http_port"
setup_desk mcp /repo/packages/harness/mcp/desk-out oauth

stop_builder
urbit_pid=
rm -f "$pier/.urb/conn.sock"
date -u +%Y-%m-%dT%H:%M:%SZ > "$pier/.ready"
chmod -R a+rX "$pier"

rm -rf "/base-piers/$ship"
mv "$pier" "/base-piers/$ship"
rmdir "$tmp_dir" 2>/dev/null || rm -rf "$tmp_dir"
trap - EXIT
echo "Cached base pier ready for ~$ship"
