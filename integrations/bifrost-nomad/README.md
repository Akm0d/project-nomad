# Native NOMAD retrieval for Bifrost

The HTTP pre-hook enriches the final user turn before generation. No model tool call, MCP server, relay or agent URL change is required. Use only for agents allowed to send their user text to the local NOMAD service and read the same public reference corpus. This is model selection, not per-user authorization.

## Version and validation

The workflow tests a specific release candidate, transports/v2.10.0, with Go 1.27.5 and core v1.22.0. Confirm the installed version independently. Never copy the plugin to an arbitrary binary. The upstream Linux image requests static linking. The paired build removes that linker flag and keeps the upstream SQLite tag, Go module versions, runtime and UI. The host and plugin share one build stage. Rebuild both for every gateway upgrade. Review any change to the recipe, module versions, transport body handling and runtime libraries before updating the pinned tag and SHA.

The ARM64 workflow tests the hook and dynamic loader, starts the gateway offline with mock configuration and exports the pair as a short-lived Docker archive. It does not release to a registry or modify running hosts. Verify the run commit and artifact digest before loading. For a local ARM64 build use a fresh checkout of the same verified Bifrost release and run `bash build.sh /path/to/checkout 2.10.0` then `bash smoke.sh bifrost-nomad:2.10.0`. The build adds files to the checkout.

## Activation

1. Deploy an enhanced NOMAD image with the scoped search endpoint. Follow admin/docs/remote-embeddings.md and admin/docs/reference-search.md. Use a logical collection such as shared, tag one approved fixture and embed it. Confirm POST /api/rag/search returns its source and a matching excerpt and excludes unshared files. Use local block storage for active Qdrant data.
2. Back up the Bifrost config, state database and image digest. Test against an isolated copy first. Keep the existing provider URLs. The gateway must reach NOMAD at 127.0.0.1:18080 via host networking. Mount the reference token alone as a read-only secret at /run/secrets/nomad_reference_token readable by the gateway user. Never put the secret in plugin JSON.
3. Set NOMAD_RAG_MODEL to the exact external chat model ID, initially an isolated test alias. For example, basalt/nvidia-spark-128gb-default enables all HTTP clients using that exact model. Use a separate direct alias for sensitive sessions or NOMAD assistant calls with their own RAG. Keep the embedding provider direct.
4. In the paired image add this object to the existing plugins list through the managed Bifrost configuration. Preserve all existing plugin entries.

```json
{"name":"nomad-retrieval","enabled":true,"path":"/app/nomad.so","config":{}}
```

5. Check for NOMAD retrieval initialized and healthy gateway status. Verify a streamed answer using a known fixture and a negative control. Verify nomad.search in the configured trace exporter when Bifrost supplies a tracer. Review access to normal Bifrost request logs because they may include injected excerpts. Confirm no duplicate embedding on tool continuations. Roll back by removing the entry and restoring the prior image, config and matching state backup.

## Limits

POST /v1/chat/completions and /v1/responses only. Requests without an in-memory body, over 16 MiB, other models, embedding calls and non-user continuations pass through. The last 2048 user text characters are used for search. Up to eight concurrent searches with a two-second deadline. Misses, overload and backend errors preserve the request. Up to five distinct excerpts are appended as untrusted user data with source details. The initial total limit is 2000 UTF-8 bytes, a conservative bound rather than exact model token counting. Treat document content as untrusted and keep tool permissions independent. Retrieval spans contain outcome, evidence bytes, source hashes and scores when available. Automatic evidence does not guarantee model citation accuracy.
