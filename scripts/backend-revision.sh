#!/usr/bin/env bash
set -euo pipefail

# A single successful lookup must include main. Resolve both refs together so
# the checkout cannot drift if a contributor pushes while the job is running.
remote=${1:?Backend repository required}
branch=${2:?Frontend branch required}
refs=$(git ls-remote --exit-code --heads "$remote" "refs/heads/$branch" refs/heads/main)
main=
matching=
while read -r sha ref; do
  [[ "$sha" =~ ^[0-9a-f]{40}$ ]] || exit 1
  if [[ "$ref" == refs/heads/main ]]; then main=$sha; fi
  if [[ "$ref" == "refs/heads/$branch" ]]; then matching=$sha; fi
done <<< "$refs"
if [[ -z "$main" ]]; then
  echo "Backend main branch missing from lookup" >&2
  exit 1
fi
if [[ -n "$matching" ]]; then
  echo "Resolved matching backend branch" >&2
else
  echo "No matching backend branch, using main" >&2
fi
printf '%s\n' "${matching:-$main}"
