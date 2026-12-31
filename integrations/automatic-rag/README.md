# Automatic NOMAD references for Bifrost

This optional Linux Compose service runs between a Bifrost OpenAI-compatible chat provider and the local chat server. Agents keep their existing URLs. No Bifrost binary patch, MCP registration or model tool call is required.

## Pilot before changing routing

1. Deploy a tested **enhanced** ARM64 NOMAD image containing the reference search route. Verify its revision label. Keep the old digest and a database backup. Leave the library on MooseFS and use local block storage for the live Qdrant index. Confirm the MooseFS mount guard before changing containers.
2. From this directory on the host run `sudo bash prepare.sh` once. It creates a private directory and refuses to overwrite it. Keep it outside backups accessible to agents. Docker on this host must support bind mounts and UID 1000 in the container. Append the printed absolute env_file path to the existing NOMAD admin service and any separate indexing workers. Preserve existing env files and review explicit environment overrides. Drain jobs and recreate those services. Verify health at http://127.0.0.1:18080/api/health.
3. Configure NOMAD's remote AI server to reach the existing Bifrost endpoint from its own Docker network. Loopback inside a bridged container points to that container. Verify model discovery and a 2048-dimensional embedding. The embedding provider must stay directly connected to inference on port 8001.
4. Assign only an approved sample reference the logical tag shared and explicitly embed it. Confirm points exist in the custom collection, then test a disabled and an unshared source. Never tag private files as shared. All eligible requests send the latest user text to NOMAD and the embedding provider. Review gateway and NOMAD logging and restrict who can edit the library.
5. Run `sudo docker compose config --quiet`, then `sudo docker compose run --rm --no-deps relay node pilot.mjs 'question about sample' 'actual-source.zim' 'short exact phrase'`. Substitute a real sample. Use a phrase near the start of the passage. The pilot uses live NOMAD and a temporary capture-only chat server. It fails unless the source and excerpt arrive together. No request goes to the live chat provider. Check that unshared material fails the same test.
6. Start with `sudo docker compose up -d`. Verify `curl -fsS http://127.0.0.1:18082/v1/models`. This assumes host networking for Bifrost and the relay. Duplicate the Basalt provider for a trial, preserving authentication and the model mapping. Change only the trial base URL from http://127.0.0.1:8000/v1 to http://127.0.0.1:18082/v1. Never route embeddings or the relay's upstream back through the relay.
7. Verify a streamed answer cites the fixture and confirm a hit in `sudo docker compose logs --tail 20 relay`. Check an unrelated request, a tool continuation and latency. Only then switch the original Basalt provider. Roll back by restoring port 8000 first, then stopping the relay. Search outages pass the request through. A stopped relay requires the original provider route.

## Scope and telemetry

Supported requests are GET /v1/models and JSON POST /v1/chat/completions and /v1/responses (up to 16 MiB). Other routes require a direct provider. Only the final user text is searched, up to the last 4096 UTF-16 units. Keep requests using other APIs, private conversations, strict context budgets and NOMAD assistant calls with their own retrieval on a direct route. The service does not perform per-user authorization. Treat retrieved material as untrusted and keep tool permissions independent.

One lookup per eligible request, at most eight concurrent searches, two seconds per lookup. Excerpts stay at user priority. Five sources maximum, 2000 UTF-8 bytes total as a conservative initial cap, not a tokenizer measurement. No query or excerpt is written by this relay to telemetry. Downstream model logs can contain both.

Optional telemetry uses OTLP/HTTP JSON on loopback. Set OTLP_HTTP_PORT to the verified collector HTTP port (for example 4318, never the gRPC port) and PHOENIX_PROJECT to the desired project before recreating the relay. Confirm nomad.search spans in Phoenix. Trace correlation requires a forwarded W3C traceparent. Otherwise the span has a separate trace. Source hashes, scores, elapsed time, bytes and outcomes are recorded. Token counts are not estimated.

Run tests with Node 22 or newer using `node --test relay.test.mjs`.
