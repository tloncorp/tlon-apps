#!/bin/bash
# Brings the product guide's feature map up to date with a newer store build
# and opens a pull request for a person to review and merge.
#
#   scripts/feature-map-update.sh [--to <tag>] [--base <ref>] [--prepare | --no-pr]
#
# With no --to it asks `feature-map.mjs next` whether a store build newer than
# the one in docs/feature-map/release.json has been tagged, and stops if there
# is none or if an update pull request is already open. So it is safe to run on
# a schedule.
#
#   --prepare  stop after the commit and say which branch and description to
#              open the pull request with. A scheduled job uses this so the
#              agent never runs alongside the token that can push.
#   --no-pr    for trying it out: touch nothing on the remote at all.
#   --base     where to start from instead of origin/develop. Only with
#              --no-pr, since pull requests are opened against develop.
#
# A coding agent does the reading and the edits, in two passes: one to update
# the entries (docs/feature-map/agent/update.md), one to check the first
# (docs/feature-map/agent/review.md). It is Claude Code, held to what the job
# needs: it can read this checkout, edit files under docs/feature-map/, and run
# a few read-only git commands, grep and the map's own checks. Claude Code also
# lets it run some read-only commands such as `wc` or `tail` on files in the
# checkout. It refuses anything that writes elsewhere, reaches the network,
# runs another program or reads outside the checkout. Settings:
#
#   FEATURE_MAP_MODEL           the model, by Claude Code's name for it
#                               (default claude-haiku-5-5)
#   FEATURE_MAP_PROVIDER_MODEL  the provider's id for that model, when Claude
#                               Code is pointed at another provider, such as
#                               anthropic/claude-haiku-5.5 for OpenRouter
#   FEATURE_MAP_BUDGET_USD      the most one pass may spend (default 5)
#   FEATURE_MAP_AGENT           another agent command instead. It must take its
#                               instructions on stdin, be allowed to edit this
#                               checkout, and print its final report on stdout.
#
# Run it from a clean checkout. On success it returns to where it started. On
# failure it stays on the work branch, with the agent's edits in place.
set -euo pipefail

to=""
base="origin/develop"
check_remote=1
push=1
while [ $# -gt 0 ]; do
  case "$1" in
    --to)
      to="$2"
      shift 2
      ;;
    --base)
      base="$2"
      shift 2
      ;;
    --prepare)
      push=0
      shift
      ;;
    --no-pr)
      check_remote=0
      push=0
      shift
      ;;
    *)
      echo "usage: feature-map-update.sh [--to <tag>] [--base <ref>] [--prepare | --no-pr]" >&2
      exit 2
      ;;
  esac
done

# The pull request is opened against develop, so the work has to start there.
# Another base is only for trying the script out.
if [ "$base" != "origin/develop" ] && [ "$check_remote" = 1 ]; then
  echo "--base is only for use with --no-pr; pull requests are opened against develop" >&2
  exit 2
fi

guide=packages/openclaw/skills/tlon-product-guide
# The Harness desk's copy of the guide, which `publish` also writes.
desk_guide=packages/harness/desk/skills/tlon-product-guide
map=docs/feature-map

model=${FEATURE_MAP_MODEL:-claude-haiku-5-5}
settings='{}'
if [ -n "${FEATURE_MAP_PROVIDER_MODEL:-}" ]; then
  settings="{\"modelOverrides\":{\"$model\":\"$FEATURE_MAP_PROVIDER_MODEL\"}}"
fi
# --restricted leaves Read and Edit, keeps reads inside this checkout, and
# drops every tool that runs code except Bash, named here. dontAsk refuses
# whatever the rules below do not allow. grep is how it searches; rg and find
# are left out because they can run other programs. --output would let git
# write a file anywhere, and --no-index would let it read one.
claude_agent=(claude -p --bare --restricted
  --model "$model" --settings "$settings"
  --tools "Read,Edit,Bash"
  --allowedTools "Edit($map/**) Bash(git show *) Bash(git diff *) Bash(git log *) Bash(git status *) Bash(git ls-tree *) Bash(grep *) Bash(node scripts/feature-map.mjs check *) Bash(node scripts/feature-map.mjs affected *)"
  --disallowedTools "Bash(git *--output*) Bash(git *--no-index*)"
  --permission-mode dontAsk
  --no-session-persistence
  --max-budget-usd "${FEATURE_MAP_BUDGET_USD:-5}")

# The agent may not be able to write a hook, but if it ever could, none of
# this script's own git commands would run it.
export GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=core.hooksPath GIT_CONFIG_VALUE_0=/dev/null

cd "$(git rev-parse --show-toplevel)"
if [ -n "$(git status --porcelain)" ]; then
  echo "this checkout has uncommitted changes; run from a clean one" >&2
  exit 1
fi
# Where to return to: a branch, or a bare commit when the checkout started
# detached, as a scheduled job's does.
started_branch=$(git symbolic-ref --quiet --short HEAD || true)
started_commit=$(git rev-parse HEAD)
go_back() {
  if [ -n "$started_branch" ]; then
    git switch --quiet "$started_branch"
  else
    git switch --quiet --detach "$started_commit"
  fi
}

# A build's tag can be moved, so take the remote's word for where each one is.
git fetch --quiet --tags --force origin
git switch --quiet --detach "$base"
base_commit=$(git rev-parse HEAD)

target=${to:-$(node scripts/feature-map.mjs next)}
if [ -z "$target" ]; then
  echo "the map already describes the newest store build"
  go_back
  exit 0
fi

branch="feature-map/$(printf '%s' "$target" | tr -c 'A-Za-z0-9._-' '-')"
if [ "$check_remote" = 1 ]; then
  # One update at a time. While one waits for review the map on develop still
  # describes the old build, so a newer build would start a second full update
  # from the same place. The first run after the open one merges catches up.
  # Only branches in this repo count, so a fork's PR can't hold updates up.
  open=$(gh pr list --base develop --state open --limit 500 --json number,headRefName,isCrossRepository \
    --jq '[.[] | select((.isCrossRepository | not) and (.headRefName | startswith("feature-map/"))) | "#\(.number)"] | join(" ")')
  if [ -n "$open" ]; then
    echo "an update pull request is already open: $open"
    go_back
    exit 0
  fi
  # A branch with no open pull request is a run that pushed and then failed,
  # or a pull request someone closed. Either needs a person, and skipping it
  # quietly would leave the map on the old build for good.
  if git ls-remote --exit-code --heads origin "$branch" > /dev/null 2>&1; then
    echo "$branch is on the remote with no open pull request." >&2
    echo "Open one from it, or delete the branch to run the update again." >&2
    go_back
    exit 1
  fi
fi

old=$(node -p "require('./$map/release.json').app")
old_commit=$(node -p "require('./$map/release.json').commit")

# A pull request may only move the map forward, to a store build. Anything
# else, an older build or a branch, is for trying the script out with --no-pr.
if [ "$check_remote" = 1 ]; then
  if ! [[ "$target" =~ ^(ios|android)-production-[0-9]+$ ]]; then
    echo "$target is not a store build tag; use --no-pr to try another target" >&2
    go_back
    exit 2
  fi
  if [ "$(git rev-parse "$target^{commit}")" = "$old_commit" ] ||
    ! git merge-base --is-ancestor "$old_commit" "$target"; then
    echo "$target is not newer than $old, the build the map describes" >&2
    go_back
    exit 2
  fi
fi

work=$(mktemp -d)
git switch --quiet -C "$branch"
echo "updating the map from $old to $target on $branch"

node scripts/feature-map.mjs affected --since "$old_commit" --until "$target" > "$work/worklist.md"

# A fingerprint of the guide's folders exactly as `git add` would stage them:
# every file's content and mode, and a link as a link.
guide_state() {
  local index tree
  index=$(mktemp -u)
  GIT_INDEX_FILE="$index" git add -A -- "$guide" "$desk_guide"
  tree=$(GIT_INDEX_FILE="$index" git write-tree)
  rm -f "$index"
  printf '%s\n' "$tree"
}

# Fills in a brief's placeholders and hands it to the agent. The agent's
# report, its final message, is kept for the pull request.
run_agent() {
  local guide_before
  guide_before=$(guide_state)

  # The agent gets no GitHub token, even a read-only one, and none of the
  # files a workflow step uses to pass a PATH or variables to later steps. It
  # has no use for them, and anything it can reach can end up misused.
  local unset_vars=(-u GH_TOKEN -u GITHUB_TOKEN -u GITHUB_PATH -u GITHUB_ENV -u GITHUB_OUTPUT
    -u GITHUB_STATE -u GITHUB_STEP_SUMMARY)
  sed -e "s|{{new}}|$target|g" -e "s|{{old}}|$old|g" -e "s|{{old_commit}}|$old_commit|g" \
    "$map/agent/$1.md" > "$work/$1-brief.md"
  if [ -n "${FEATURE_MAP_AGENT:-}" ]; then
    env "${unset_vars[@]}" bash -c "$FEATURE_MAP_AGENT" < "$work/$1-brief.md" > "$work/$1-report.md"
  else
    env "${unset_vars[@]}" "${claude_agent[@]}" < "$work/$1-brief.md" > "$work/$1-report.md"
  fi

  # What the agent writes goes into a public pull request. The model key is in
  # its environment, so make sure it went nowhere near either.
  local secret
  for secret in "${ANTHROPIC_AUTH_TOKEN:-}" "${ANTHROPIC_API_KEY:-}" "${OPENROUTER_API_KEY:-}"; do
    if [ -n "$secret" ] && grep -rqF -- "$secret" "$work/$1-report.md" "$map"; then
      echo "the agent's report or edits contain the model key; stopping" >&2
      exit 1
    fi
  done

  # The agent has write access to the checkout. Hold it to the map: no
  # commits, nothing outside the map, and nothing in the guide's folders,
  # which hold the bots' own instructions. Only `publish` writes there.
  if [ "$(git rev-parse HEAD)" != "$base_commit" ]; then
    echo "the agent made commits; it must only edit files" >&2
    exit 1
  fi
  local stray
  stray=$(git status --porcelain | cut -c4- | grep -v -E "^($map/|$guide/|$desk_guide/)" || true)
  if [ -n "$stray" ]; then
    echo "the agent changed files outside the map:" >&2
    echo "$stray" >&2
    exit 1
  fi
  if [ "$(guide_state)" != "$guide_before" ]; then
    echo "the agent changed files under $guide or $desk_guide; only publish may" >&2
    git status --short -- "$guide" "$desk_guide" >&2
    exit 1
  fi
  # `publish` copies what the map's files contain. A link in the map would
  # make it copy some other file on this machine into what gets pushed.
  local links
  links=$(find "$map" "$guide" "$desk_guide" -type l)
  if [ -n "$links" ]; then
    echo "the agent created symbolic links:" >&2
    echo "$links" >&2
    exit 1
  fi
}

# `publish` refuses unless the map passes its check against the new build, so
# each pass has to leave the map in a state that holds.
run_agent update
node scripts/feature-map.mjs publish --app "$target"
run_agent review
node scripts/feature-map.mjs publish --app "$target"
node --test scripts/feature-map.test.mjs > /dev/null
checked=$(node scripts/feature-map.mjs check | tail -n 1)

title="product guide: describe $target"
git add -A -- "$map" "$guide" "$desk_guide"
git commit --quiet -m "$title"

body="$work/body.md"
write_body() {
  cat << EOF
## Summary

Brings the product guide's feature map up to date with \`$target\`. It described \`$old\`.

A coding agent made these edits by following \`docs/feature-map/README.md\`, and a second one checked them. Nothing was tried on a device. Read the diff as a draft: each changed entry should match what \`$target\` shows.

## Changes

$(cat "$work/update-report.md")

### Second read

$(cat "$work/review-report.md")

## How did I test?

- \`node scripts/feature-map.mjs check\`: $checked
- \`node --test scripts/feature-map.test.mjs\` passes.
- The copy bots read was written by \`publish\` from the map.

$1

## Risks and impact

- Safe to rollback without consulting PR author? Yes
- Affects important code area:
  - [ ] Onboarding
  - [ ] State / providers
  - [ ] Message sync
  - [ ] Channel display
  - [ ] Notifications
  - [x] Other: what Tlonbot tells people about the app. No app code changes.

Hosted internal bots pick up the guide on the next tlonbot **Deploy Internal Ring** run. Harness bots get it with the next deploy of the Harness desk.

## Rollback plan

Revert this PR. The guide goes back to describing \`$old\`.

## Screenshots / videos

None. No app UI changes.
EOF
}
worklist="<details><summary>Entries whose code changed between the two builds</summary>

Those not in this diff were judged still true.

$(cat "$work/worklist.md")

</details>"
write_body "$worklist" > "$body"
# GitHub rejects a description over 65,536 characters.
if [ "$(wc -c < "$body")" -gt 60000 ]; then
  write_body "The list of entries whose code changed is too long to fit here: \`node scripts/feature-map.mjs affected --since $old_commit --until $target\`" > "$body"
fi

if [ "$push" = 0 ]; then
  echo "committed on $branch; nothing pushed"
  echo "description: $body"
  # For a scheduled job's next step.
  if [ -n "${GITHUB_OUTPUT:-}" ]; then
    {
      echo "branch=$branch"
      echo "title=$title"
      echo "body=$body"
    } >> "$GITHUB_OUTPUT"
  fi
  go_back
  exit 0
fi

git push --quiet origin "$branch"
gh pr create --base develop --head "$branch" --title "$title" --body-file "$body"
go_back
