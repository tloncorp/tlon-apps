#!/bin/bash
# Run the native Hoon tests on a fake ~zod and summarize. Exits non-zero if anything
# fails. Logs are kept in .test-run/hoon/logs. scripts/test-js.sh runs the rest.
#
#   scripts/test-hoon.sh            every test, on a fresh ship that is then removed
#   scripts/test-hoon.sh PATTERN    tests whose name matches this regex, for example
#                                   harness-context. The ship stays running between
#                                   runs, and gets the working tree each time.
#   scripts/test-hoon.sh --stop     stop the ships left running and remove them
#   scripts/test-hoon.sh --list     print the tests a run would take, without ships
#
# TEST_SHARD=I/N, without a PATTERN, runs or lists the Ith of N parts of the full
# run, as CI does.

shard=$TEST_SHARD
if [ -n "$shard" ]
then
  if ! [[ $shard =~ ^([1-9][0-9]*)/([1-9][0-9]*)$ ]] || [ "${BASH_REMATCH[1]}" -gt "${BASH_REMATCH[2]}" ]
  then
    echo "TEST_SHARD must be I/N, with I from 1 to N, not $shard"
    exit 1
  fi
  shard_index=${BASH_REMATCH[1]} shard_count=${BASH_REMATCH[2]}
  if [ -n "$1" ] && [ "$1" != "--stop" ] && [ "$1" != "--list" ]
  then
    echo "TEST_SHARD runs part of the full run on a fresh ship; it takes no PATTERN"
    exit 1
  fi
fi

# Deal the heavy integration files round-robin across shards (sorted bytewise so
# every machine deals them alike). Only files that define test- arms are run;
# helper/benchmark cores like harness-memory-benchmark.hoon have none and would
# report 0 ok on their own. When sharded across N >= 2 shards, shard 1 also runs
# the fast unit suites (native-harness and native-mcp).
function integration_files
{
  grep -lE '^\+\+  test-' desk/tests-integration/*.hoon | LC_ALL=C sort
}

function in_shard
{
  if [ -z "$shard" ] || [ "$shard_count" -eq 1 ]
  then
    return 0
  elif [ "$1" != "integration" ]
  then
    [ "$shard_index" -eq 1 ]
  else
    [ -n "$integration_order" ] || integration_order=$(integration_files)
    position=$(grep -nxF "$2" <<<"$integration_order" | cut -d: -f1)
    [ $(( (position - 1) % shard_count + 1 )) -eq "$shard_index" ]
  fi
}

if [ "$1" == "--list" ]
then
  cd "$(dirname "$0")/.." || exit 1
  if [ -z "$shard" ] || [ "$shard_count" -eq 1 ]
  then
    echo "unit native-harness"
    echo "mcp native-mcp"
    echo "integration native-integration"
  else
    in_shard unit native-harness && echo "unit native-harness"
    in_shard mcp native-mcp && echo "mcp native-mcp"
    for file in $(integration_files)
    do
      name=$(basename "$file" .hoon)
      in_shard integration "$file" && echo "integration $name"
    done
  fi
  exit 0
fi

suite=hoon
tools="just jq yq rsync python3"
source "$(dirname "$0")/test-lib.sh" "$1"

# Run a directory or single file of native tests on a ship, as the repository's
# scripts/backend/run-tests.sh does.
# click joins the thread's lines into one, so they must end in a two-space gap.
function native
{
  ship=$1
  desk=$2
  tests=$3
  label=$4
  log=$logs/$label.log
  before=$(ship_log $ship | wc -l)

  result_line=$( scripts/ship-click -t 1800 -i - -kp "$ship" <<EOF
=/  m  (strand ,vase)  
;<  =bowl  bind:m  get-bowl  
=/  tests=path  
  [(scot %p our.bowl) %$desk (scot %da now.bowl) $tests ~]  
;<  =thread-result  bind:m  
  (await-thread %test !>(\`tests))  
?:  ?=(%| -.thread-result)  
  %-  (slog %thread-fail p.thread-result)  
  (pure:m !>(|))  
=+  !<(ok=? p.thread-result)  
(pure:m !>(ok))  
EOF
  )
  result_code=`echo $result_line | sed 's/\[0 %avow 0 %noun \(.*\)\]/\1/'`

  # Give the ship a moment to finish printing.
  case $tests in
    *" "*) sleep 1 ;;
    *) sleep 2 ;;
  esac
  ship_log $ship | tail -n +$((before+1)) > "$log"
  ok=$(grep -c '^OK ' "$log")
  failed=$(grep -c '^FAILED ' "$log")
  crashed=$(grep -c '^CRASHED ' "$log")

  if [[ $result_code == "0" && $ok -gt 0 ]]
  then
    result "$label" "pass ($ok)"
  else
    result "$label" "FAILED ($ok ok, $failed failed, $crashed crashed)"
    grep -E '^(FAILED|CRASHED) ' "$log" | sed -E 's/^(FAILED|CRASHED) +/    /' | tee -a "$results"
  fi
}

# Is anything left that needs a ship?
ship_tests=$( { ls desk/tests desk/tests-integration mcp/desk/tests; echo native-harness native-mcp native-integration; } | sed 's/\.hoon$//' )
if [ -n "$pattern" ] && ! grep -qE "$pattern" <<<"$ship_tests"
then
  ship_tests=
fi

if [ -n "$ship_tests" ]
then
  needs_ship zod 9190 zod || exit 1
  [ -z "$pattern" ] || deploy zod

  if [ -z "$pattern" ]
  then
    if [ -z "$shard" ] || [ "$shard_count" -eq 1 ]
    then
      echo "Native tests"
      native zod harness %tests native-harness
      native zod mcp %tests native-mcp
      echo "Integration tests"
      native zod harness %tests-integration native-integration
    else
      if in_shard unit native-harness
      then
        echo "Native tests"
        native zod harness %tests native-harness
        native zod mcp %tests native-mcp
      fi
      echo "Integration tests (shard $shard)"
      for file in $(integration_files)
      do
        name=$(basename "$file" .hoon)
        in_shard integration "$file" && native zod harness "%tests-integration %$name" "integration-$name"
      done
    fi
  else
    echo "Native tests"
    for file in desk/tests/*.hoon
    do
      name=$(basename "$file" .hoon)
      matches "$name" && native zod harness "%tests %$name" "native-$name"
    done
    for file in $(integration_files)
    do
      name=$(basename "$file" .hoon)
      matches "$name" && native zod harness "%tests-integration %$name" "integration-$name"
    done
    matches native-harness && native zod harness %tests native-harness
    matches native-integration && native zod harness %tests-integration native-integration
    matches native-mcp && native zod mcp %tests native-mcp
  fi
fi

summarize
