#!/usr/bin/env bash
set -euo pipefail

# Simulate remote responses without credentials or a network dependency.
cd "$(dirname "$0")"
main=1111111111111111111111111111111111111111
feature=2222222222222222222222222222222222222222
export main feature
git() {
  case "$4" in
    matched) printf '%s\trefs/heads/fix/prices\n' "$feature" ;;
    absent) printf '%s\trefs/heads/other/fix/prices\n' "$feature" ;;
    unavailable) return 128 ;;
    missing-main) return 0 ;;
    malformed) echo 'broken refs/heads/main'; return 0 ;;
    *) return 1 ;;
  esac
  printf '%s\trefs/heads/main\n' "$main"
}
export -f git
[[ $(bash backend-revision.sh matched fix/prices) == "$feature" ]]
[[ $(bash backend-revision.sh absent fix/prices) == "$main" ]]
[[ $(bash backend-revision.sh matched main) == "$main" ]]
for failure in unavailable missing-main malformed; do
  if bash backend-revision.sh "$failure" fix/prices; then
    echo "Unexpected success for $failure" >&2
    exit 1
  fi
done
