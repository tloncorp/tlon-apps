#!/bin/bash
# Authenticate only in the official client, in its own local profile.
set -euo pipefail
umask 077
export PATH="/opt/homebrew/opt/node@24/bin:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin"
unset TLON_NATIVE_REHEARSAL
cd "$(dirname "$0")"
python3 -B -c 'from planet import isolated; isolated()'
if ! python3 -B claude_provider.py status; then
  (
    profile="$HOME/Library/Application Support/Tlon Virtual Bot Demo/Claude Code"
    mkdir -p "$profile" "$profile/empty"
    test ! -L "$profile" && test ! -L "$profile/empty"
    cd "$profile/empty"
    echo "Sign in with your Claude subscription in the browser. Enter any authorization code only here."
    /usr/bin/env -i HOME="$HOME" USER="$USER" LOGNAME="$USER" TERM="${TERM:-xterm-256color}" LANG="en_US.UTF-8" TMPDIR="${TMPDIR:-/tmp}" PATH="$PATH" CLAUDE_CONFIG_DIR="$profile" CLAUDE_CODE_SAFE_MODE=1 claude auth login --claudeai
  )
fi
python3 -B claude_provider.py start
echo "Choose Claude in My bots → Default model."
