#!/bin/bash
# Run inside the isolated native demo container, after syncing the Harness desk.
set -euo pipefail
desk=harness
suite="$1"
case "$1" in
  chat|presence|vouch|contacts|steward|steward-commands|steward-prompts|steward-models|buckets|groups|groups-server|groups-ui|channels) desk=groups; tree="%tests %app %$1" ;;
  native-harness) tree="%tests" ;;
  native-mcp) desk=mcp; tree="%tests" ;;
  native-integration)
    [[ -d /repo/packages/harness/desk-out/tests-integration ]] || exit 2
    tree="%tests-integration" ;;
  integration-harness-*)
    suite="${suite#integration-}"
    [[ "$suite" =~ ^harness-[a-z0-9-]+$ && -f "/repo/packages/harness/desk-out/tests-integration/$suite.hoon" ]] || exit 2
    tree="%tests-integration %$suite" ;;
  harness-*)
    [[ "$suite" =~ ^harness-[a-z0-9-]+$ && -f "/repo/packages/harness/desk-out/tests/$suite.hoon" ]] || exit 2
    tree="%tests %$suite" ;;
  *) echo 'Expected a named lab suite' >&2; exit 2;;
esac
result=$(sed -e "s/%harness /%$desk /" -e "s/%tests %harness-tlon-virtual/$tree/" -e 's/$/  /' <<'HOON' | /repo/packages/harness/scripts/click -t 1800 -b urbit -i - -kp /piers/sampel-sampel
=/  m  (strand ,vase)
;<  =bowl  bind:m  get-bowl
?>  =(~sampel-sampel our.bowl)
=/  tests=path
  [(scot %p our.bowl) %harness (scot %da now.bowl) %tests %harness-tlon-virtual ~]
;<  =thread-result  bind:m  (await-thread %test !>(`tests))
?:  ?=(%| -.thread-result)
  %-  (slog %thread-fail p.thread-result)
  (pure:m !>(|))
=+  !<(ok=? p.thread-result)
(pure:m !>(ok))
HOON
)
printf '%s\n' "$result"
[[ "$result" == *"[0 %avow 0 %noun 0]"* ]]
