# Shared reference search

POST /api/rag/search uses the native assistant's embedding model, active-file filters, ranking and diversity logic. It has no document mutation or collection management operations.

The route returns 404 unless both server settings are valid.

- Set NOMAD_REFERENCE_TOKEN to a unique 32-byte secret encoded as 64 lowercase hex characters. Generate locally with openssl rand -hex 32 and keep it out of logs and source control.
- Set NOMAD_REFERENCE_COLLECTION to one lowercase NOMAD library tag such as shared. This is a logical tag inside the selected vector index. Only assign that tag to public reference documents. Anyone with the token can read passages from those documents. Treat everyone who can retag documents as a publisher.
- Pass the token via Authorization: Bearer followed by the secret. Use loopback or authenticated TLS. Send JSON with a single query string (up to 4096 characters). Caller-supplied collection names have no effect. Restrict endpoint reachability and request rates at the gateway.
- A successful response has a results array with up to five distinct excerpts, reranked scores, source filenames and available section, archive, date and chunk fields. No relevant passages yields an empty array. Bad credentials return 401, invalid queries 400 and propagation of search failures 503.
- Test an approved document, a disabled document and a private untagged document before enabling automatic retrieval. Calibrate the initial 0.4 dense and 0.45 reranked floors with real questions. Disable by removing either setting and restarting. Review existing NOMAD debug logging before passing sensitive queries.
