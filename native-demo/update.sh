#!/bin/bash
set -eo pipefail
umask 077
cd "$(dirname "$0")"
unset TLON_NATIVE_REHEARSAL
python3 -B -c 'from planet import isolated; isolated()'
cd ../packages/harness
mkdir -p desk-deps/sur/steward desk-out/sur/steward
cp ../../desk/sur/steward/roster.hoon desk-deps/sur/steward/
# During development allow targeted compilation of independent modules.
if test "$#" -gt 0; then
  cp desk-deps/sur/steward/roster.hoon desk-out/sur/steward/
  for file in "$@"; do
    [[ "$file" != /* && "$file" != *..* && -f "desk/$file" ]] || exit 2
    mkdir -p "desk-out/$(dirname "$file")"
    cp "desk/$file" "desk-out/$file"
  done
else
  rsync -aL --exclude=.DS_Store --exclude=tests-integration desk-deps/ desk-out/
  rsync -aL --exclude=.DS_Store --exclude=tests-integration desk/ desk-out/
fi
docker exec -i tlon-native-1217 bash /repo/native-demo/ship.sh harness
