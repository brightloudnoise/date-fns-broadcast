#!/usr/bin/env bash
# Publishes every package whose version is not on npm yet, then tags it and
# creates its GitHub release. Runs on a maintainer's machine.
#
# Versions are bumped beforehand by `pnpm version-packages`, in a PR, so the
# commit being published is one CI has already checked.
set -euo pipefail
cd "$(dirname "$0")/.."

if [ -n "$(git status --porcelain)" ]; then
  echo "Working tree is not clean. Commit or stash first." >&2
  exit 1
fi

git fetch --quiet origin main
if [ "$(git rev-parse HEAD)" != "$(git rev-parse origin/main)" ]; then
  echo "HEAD is not origin/main. Release only what is merged." >&2
  exit 1
fi

bash scripts/require-green-ci.sh
pnpm install --frozen-lockfile
pnpm build

# Creates a `name@version` tag for each package it publishes.
pnpm exec changeset publish

for tag in $(git tag --points-at HEAD); do
  name=${tag%@*}
  version=${tag##*@}
  changelog="packages/$name/CHANGELOG.md"
  [ -f "$changelog" ] || continue
  git push origin "refs/tags/$tag"
  # The section under this version's heading, up to the next version's.
  notes=$(awk -v heading="## $version" '
    $0 == heading { found = 1; next }
    found && /^##? / { exit }
    found
  ' "$changelog")
  gh release view "$tag" >/dev/null 2>&1 ||
    gh release create "$tag" --verify-tag --title "$tag" --notes "$notes"
done
