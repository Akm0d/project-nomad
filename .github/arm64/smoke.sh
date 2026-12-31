#!/usr/bin/env bash
set -euo pipefail
# Ephemeral fixtures. No host Docker socket, mounted secrets, or production storage.
docker pull mysql:8.0
docker pull redis:7-alpine
docker network create --internal test-net
trap 'docker rm -fv nomad_admin mysql redis >/dev/null 2>&1 || true; docker network rm test-net >/dev/null || true' EXIT
docker run -d --network test-net --name mysql -e MYSQL_RANDOM_ROOT_PASSWORD=yes \
  -e MYSQL_DATABASE=nomad -e MYSQL_USER=nomad -e MYSQL_PASSWORD=fixture mysql:8.0
docker run -d --network test-net --name redis redis:7-alpine
timeout 180 bash -c 'until docker exec mysql mysql -h127.0.0.1 -unomad -pfixture nomad -e "SELECT 1" >/dev/null 2>&1; do sleep 3; done'
docker run -d --network test-net --name nomad_admin \
  -e NODE_ENV=production -e HOST=0.0.0.0 -e PORT=8080 -e URL=http://localhost:8080 \
  -e LOG_LEVEL=info -e APP_KEY="$(openssl rand -hex 24)" -e DB_HOST=mysql \
  -e DB_PORT=3306 -e DB_DATABASE=nomad -e DB_NAME=nomad -e DB_USER=nomad \
  -e DB_PASSWORD=fixture -e DB_SSL=false -e REDIS_HOST=redis -e REDIS_PORT=6379 \
  "$1"
if ! timeout 240 bash -c 'until docker exec nomad_admin curl -fsS --max-time 5 http://127.0.0.1:8080/api/health | jq -e ".status == \"ok\"" >/dev/null; do sleep 4; done'; then
  docker logs --tail 60 nomad_admin
  exit 1
fi
sleep 10
docker exec nomad_admin curl -fsS --max-time 5 http://127.0.0.1:8080/api/health | jq -e '.status == "ok"'
