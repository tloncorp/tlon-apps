#!/usr/bin/env bash
# Register Document Inspector as an MCP server and install its skill on a local pier.
set -euo pipefail

[[ $# -eq 1 ]] || { echo "usage: doc-inspector.sh PIER < doc-inspector-mcp.json" >&2; exit 2; }
pier=$1
script_dir=$(cd "$(dirname "$0")" && pwd)
skills_dir=$script_dir/../../skills

entry=$(jq -ce '
  select((.url | type) == "string")
  | {id: "doc-inspector", name: "Document Inspector", url, headers: (.headers // []), enabled: true}
')
servers=$(printf '{}\n' | "$script_dir/acp-call.sh" "$pier" harness/mcp/servers)
printf '%s\n%s\n' "$servers" "$entry" |
  jq -cs '.[0] as $servers | .[1] as $inspector
    | {servers: ([$servers[] | select(.id != $inspector.id)] + [$inspector])}' |
  "$script_dir/acp-call.sh" "$pier" harness/mcp/configure >/dev/null

defaults=$(printf '{}\n' | "$script_dir/acp-call.sh" "$pier" harness/defaults)
jq -c '{config: (. + {key: "", tools: ((.tools | map(select(. != {"mcp":"doc-inspector"}))) + [{"mcp":"doc-inspector"}])})}' <<<"$defaults" |
  "$script_dir/acp-call.sh" "$pier" harness/defaults/configure >/dev/null

catalog=$(printf '{}\n' | "$script_dir/acp-call.sh" "$pier" harness/skills)
name=document-inspector
desc='Inspect, search, and page through large PDF, Office, ZIP, and text documents by URL.'
revision=''
if jq -e --arg name "$name" 'any(.[]; .name == $name)' <<<"$catalog" >/dev/null; then
  revision=$(jq -nc --arg name "$name" '{$name}' |
    "$script_dir/acp-call.sh" "$pier" harness/skill | jq -er .revision)
fi
jq -nc --arg name "$name" --arg desc "$desc" --arg revision "$revision" \
  --rawfile body "$skills_dir/$name.md" '{$name, $desc, $body, $revision}' |
  "$script_dir/acp-call.sh" "$pier" harness/skill/save >/dev/null

echo "Configured the Document Inspector MCP server and skill."
