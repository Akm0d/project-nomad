#!/usr/bin/env bash
# Run once as root from this directory. Never print secret values.
set -euo pipefail
umask 077
[[ $EUID == 0 ]] || { echo "Run as root"; exit 1; }
mkdir private
openssl rand -hex 32 > private/reference_token
{
  printf 'NOMAD_REFERENCE_TOKEN='
  cat private/reference_token
  printf '%s\n' 'NOMAD_REFERENCE_COLLECTION=shared' \
    'NOMAD_EMBEDDING_MODEL=embeddings/nemotron-embedding' \
    'NOMAD_EMBEDDING_DIMENSIONS=2048' \
    'NOMAD_EMBEDDING_FORMAT=nemotron-3.5'
} > private/nomad.env
chown 1000:1000 private/reference_token
chmod 400 private/reference_token
printf 'Prepared %s/private/nomad.env for the NOMAD admin and workers. No services changed.\n' "$PWD"
