#!/usr/bin/env bash
# Build against one checked out Bifrost release. No registry push or live changes.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
src=$(realpath "$1")
version=${2#v}
[[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]
cd "$src"
revision=$(git rev-parse HEAD)
test "$revision" = "$(git rev-parse "refs/tags/transports/v$version^{commit}")"
test -z "$(git status --porcelain)"
mkdir -p transports/nomadplugin/check
cp "$here/plugin.go" "$here/plugin_test.go" transports/nomadplugin/
cp "$here/check/main.go" transports/nomadplugin/check/
python3 "$here/paired.py"
docker build --platform linux/arm64 --build-arg VERSION="$version" \
  --label "io.nomad.bifrost-revision=$revision" -f Dockerfile.nomad -t "bifrost-nomad:$version" .
