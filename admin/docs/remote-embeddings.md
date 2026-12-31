# Remote knowledge base embeddings

By default NOMAD keeps its existing Nomic model, 768 dimensions and nomad_knowledge_base collection.

To use a remote embedding model, configure the existing remote AI server first. It must list the exact model ID at /v1/models and return float embeddings in request order at /v1/embeddings. Set the following environment variables on the admin server and every queue worker. Use the provider's exact model ID including any gateway namespace.

```dotenv
NOMAD_EMBEDDING_MODEL=embeddings/nemotron-embedding
NOMAD_EMBEDDING_DIMENSIONS=2048
NOMAD_EMBEDDING_FORMAT=nemotron-3.5
```

The dimensions setting validates the output size. Configure the provider itself to produce that size. The optional format defaults to plain (no prefix). The nomic format uses search_query and search_document. The nemotron-3.5 format uses query and passage prefixes and escapes user text per [NVIDIA's text template](https://huggingface.co/nvidia/Nemotron-3.5-Embed-1B-NVFP4/blob/main/chat_template.jinja). Avoid adding a second template at the gateway. Existing chunk limits still apply.

## Trial and rollback

1. Drain indexing jobs and back up the database and Qdrant. Use a test instance first. Keep the same settings across all processes.
2. Restart with the overrides. Each distinct model ID, size and format selects an isolated nomad_knowledge_base_ collection with a deterministic suffix. Give a replacement checkpoint a new model ID even if its size stays the same.
3. Explicitly embed one small reference. Verify the collection size and point count, then search for a known passage and check its source. Confirm the gateway selected the intended model for both operations. Test a negative query too.
4. Re-embed selected sources as needed. Existing file state is shared across profiles. Previously completed jobs do not migrate the vectors. Check available disk space before a bulk rebuild.
5. To roll back, drain jobs and remove all three overrides from every process, then restart. The original vector collection remains in place. Reconcile changed files and active flags before resuming use.

This only changes knowledge base indexing and retrieval. Chat model selection, installer defaults and agent tool registration are separate.
