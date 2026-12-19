#!/bin/bash
set -eo pipefail
umask 077
cd "$(dirname "$0")"
unset TLON_NATIVE_REHEARSAL
python3 -B -c 'from planet import isolated; isolated()'
cd ../packages/harness
ship=tlon-native-1217
unset HARNESS_OPENAI_AUTH
export CLICK="docker exec -i $ship /repo/packages/harness/scripts/click -b urbit"
exec bash scripts/harness/provider.sh /piers/sampel-sampel chatgpt gpt-6.3-astra
