#!/usr/bin/env bash
# Fails a pull request that changes the shared core without a changeset for
# every published package.
#
# The core is private and bundled into each published package, so Changesets
# does not see that a core change alters them. Without this, a fix to the
# calendar rule could merge and never be released.
#
# Usage: require-core-changeset.sh [base-ref]   (default: origin/main)
set -euo pipefail
cd "$(dirname "$0")/.."

base=${1:-origin/main}

# Every published package that bundles the core.
packages=(date-fns-broadcast)

changed=$(git diff --name-only "$base"...HEAD)

# Tests do not change what ships.
if ! grep -E '^packages/core/' <<<"$changed" | grep -qvE '\.test\.ts$'; then
  echo "The shared core is unchanged."
  exit 0
fi

changesets=$(grep -E '^\.changeset/.+\.md$' <<<"$changed" | grep -v '/README\.md$' || true)

missing=()
for package in "${packages[@]}"; do
  found=no
  for file in $changesets; do
    # A changeset names packages in its front matter: "name": patch
    if [ -f "$file" ] && grep -Eq "^[\"']?$package[\"']?:" "$file"; then
      found=yes
    fi
  done
  [ "$found" = yes ] || missing+=("$package")
done

if [ ${#missing[@]} -gt 0 ]; then
  echo "packages/core changed, but no changeset in this pull request lists: ${missing[*]}" >&2
  echo "Run 'pnpm changeset' and pick every published package." >&2
  exit 1
fi

echo "The core changed, and a changeset lists: ${packages[*]}"
