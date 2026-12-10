#!/usr/bin/env bash
# Register Kernel as its own MCP server on a local pier.
set -euo pipefail

[[ $# -eq 1 ]] || { echo "usage: browser.sh PIER < kernel-mcp.json" >&2; exit 2; }
pier=$1
script_dir=$(cd "$(dirname "$0")" && pwd)

entry=$(jq -ce '
  select((.url | type) == "string")
  | {id: "kernel-browser", name: "Kernel Browser", url, headers: (.headers // []), enabled: true}
')
servers=$(printf '{}\n' | "$script_dir/acp-call.sh" "$pier" harness/mcp/servers)
printf '%s\n%s\n' "$servers" "$entry" |
  jq -cs '.[0] as $servers | .[1] as $browser
    | {servers: ([$servers[] | select(.id != $browser.id)] + [$browser])}' |
  "$script_dir/acp-call.sh" "$pier" harness/mcp/configure >/dev/null

echo "Configured the Kernel Browser MCP server."
