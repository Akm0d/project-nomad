#!/usr/bin/env bash
# Run from the fork checkout. Arguments are the stable checkout and fork revision.
set -euo pipefail
base=59a4f1b9d3d28cd431f88bb3a4207602e0562a62
src=$1
fork=$2
git merge-base --is-ancestor "$base" "$fork"
# Apply the cumulative application delta only. No import of upstream CI or silent conflicts.
git diff --no-renames --binary "$base" "$fork" -- admin Dockerfile install integrations |
  git -C "$src" apply --index --whitespace=error -
git -C "$src" diff --cached --check
test -s "$src/admin/app/utils/rag_embedding_profile.ts"
git -C "$src" write-tree
