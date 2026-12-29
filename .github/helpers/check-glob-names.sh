#!/bin/bash

# this script fails if a glob of the given files would silently leave some out.
# vere skips files with certain names when it commits a folder to clay, and
# docket answers requests for a file missing from the glob with index.html.

# $@: the files and folders to glob

# vere only takes names that are a valid @ta, contain a dot, and neither start
# with a dot nor end with a ~. mockServiceWorker.js is for local development,
# and the app never requests it.
dropped=$(LC_ALL=C find -L "$@" -type f ! -name mockServiceWorker.js \
  \( -name '*[!a-z0-9._~-]*' -o ! -name '*.*' -o -name '.*' -o -name '*~' \)
) || exit 1

if [ -n "$dropped" ]; then
  echo "error: the glob would be missing these files, because vere skips their names:" >&2
  echo "$dropped" >&2
  exit 1
fi
