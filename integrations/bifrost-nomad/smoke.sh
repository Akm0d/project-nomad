#!/usr/bin/env bash
# Start an isolated gateway with disposable configuration and no provider secrets.
set -euo pipefail
image=$1
tmp=$(mktemp -d)
name=nomad-plugin-test-$$
trap 'docker rm -fv "$name" >/dev/null 2>&1 || true; rm -rf "$tmp"' EXIT
openssl rand -hex 32 > "$tmp/token"
printf '%s\n' '{"plugins":[{"name":"nomad-retrieval","enabled":true,"path":"/app/nomad.so","config":{}}]}' > "$tmp/config.json"
chmod 444 "$tmp/token" "$tmp/config.json"
docker run -d --network none --name "$name" -e NOMAD_RAG_MODEL=fixture \
  -v "$tmp/token:/run/secrets/nomad_reference_token:ro" \
  -v "$tmp/config.json:/app/data/config.json:ro" "$image"
for i in {1..60}; do
  if docker logs "$name" 2>&1 | grep -F 'NOMAD retrieval initialized' >/dev/null &&
     docker exec "$name" wget -qO- http://127.0.0.1:8080/health >/dev/null; then
    echo 'Bifrost loaded the native plugin and is healthy'
    exit 0
  fi
  [[ "$(docker inspect -f '{{.State.Running}}' "$name")" == true ]] || break
  sleep 2
done
docker logs --tail 60 "$name"
exit 1
