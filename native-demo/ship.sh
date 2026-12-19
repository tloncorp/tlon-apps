#!/bin/bash
set -eo pipefail
pier=/piers/sampel-sampel
pier_dir="$pier"
container=tlon-native-1217
http_port=8080
click="/repo/packages/harness/scripts/click -b urbit"
in_ship=""
source /repo/packages/harness/scripts/setup-lib.sh
await_ship() {
 for i in {1..90}; do if curl --silent --max-time 3 --output /dev/null http://127.0.0.1:8080/~/login; then return 0; fi; sleep 1; done; return 1
}
case "$1" in
groups)
  await_ship
  if ! test -d "$pier/groups"; then mount_desk groups; fi
  for i in {1..20};do if test -d "$pier/groups";then break;fi;sleep 1;done
  test -d "$pier/groups"
  # The mount acknowledgement precedes completion of the initial file
  # export. Wait for a stable tree before overlaying the updated desk.
  before=""
  for i in {1..40}; do
    count=$(find "$pier/groups" -type f | wc -l)
    if test "$count" -gt 100 && test "$count" = "$before"; then break; fi
    before="$count"
    sleep 1
  done
  echo "Committing Groups to the demo planet"
  sync_desk groups /repo/desk-out || { sleep 3; sync_desk groups /repo/desk-out; }
  echo "Groups committed"
  agent_running vouch && echo "Vouch is running"
  ;;
messenger)
  await_ship
  if agent_running messenger; then sync_desk messenger /repo/native-demo/web/desk-out; else setup_desk messenger /repo/native-demo/web/desk-out messenger; fi
  agent_running messenger && echo "Messenger is running"
  ;;
harness)
  await_ship
  if ! agent_running oauth; then setup_desk mcp /repo/packages/harness/mcp/desk-out oauth; fi
  if ! agent_running harness; then setup_desk harness /repo/packages/harness/desk-out harness-tlon; else sync_desk harness /repo/packages/harness/desk-out; fi
  agent_running harness && echo "Native Harness is running"
  ;;
login) login_code "$pier";;
agent) agent_running "$2" && echo "$2 active";;
*) echo "Unknown step"; exit 2;;
esac
