# Embedding generation

The embedding stage reads the effective text catalogue, chunks it, embeds the pending chunks through the loopback service, and stores one vector per chunk.

## Provider contract

`src/course_explorer/embeddings/provider.py` owns `EmbeddingProvider`, the single synchronous HTTP client for the loopback embedding service. The constructor takes `EmbeddingRuntimeSettings` and optional `transport`, `sleep`, `before_request`, and `request_scope` hooks. It opens one `httpx.Client` with `base_url` set from `EmbeddingRuntimeSettings.base_url`, the configured request timeout, and redirects off.

`EmbeddingProvider.embed(texts)` rejects an empty batch and a blank text with `ValueError` and rejects a closed client with `EmbeddingRequestError`. It posts one payload to the service's `v1/embeddings` path:

```json
{"input": ["Text to embed"], "model": "BAAI/bge-m3", "encoding_format": "float"}
```

The call runs through `request_json_with_retries` in `src/course_explorer/http_retry.py` with `retry_contract_errors=False`. The shared retry policy retries an `httpx.TransportError` and a 429 or 5xx status only.

`EMBEDDING_MAX_ATTEMPTS` is the total attempt count, with the first call included. Before the retry that follows zero-based attempt `failed_index`, the policy sleeps `EMBEDDING_RETRY_BACKOFF_SECONDS * 2 ** failed_index`. Every other status is terminal. Both the status verdict and the transport verdict raise `EmbeddingRequestError` carrying the fixed `POST /v1/embeddings` prefix and no body or header text.

The body is decoded by `decode_json_response` with `contract_error=EmbeddingContractError`. A body that is not JSON raises a contract error that holds no response text. The decoded value is validated against `_EmbeddingResponse` and `_EmbeddingData`, two strict Pydantic models. They ignore extra fields and forbid coercion.

`embed` then requires the model to equal `EMBEDDING_MODEL` when the response names one, one uniquely indexed result per input, exactly `settings.embedding_dimension` components per vector, and a finite value in every component. Each violation raises `EmbeddingContractError`. The returned vectors are ordered by response index, so they line up with the input batch.

`before_request` is a pure admission callback. A refusal before the first request raises `RequestNotStarted` before any I/O, and a refusal during a backoff raises the terminal request error instead of sleeping again. `request_scope` wraps every attempt. `close()` is idempotent, and the class is a context manager.

## Chunk inputs and the work key

`src/course_explorer/embeddings/generation.py` owns the product-neutral contracts for the chunk inputs and the work key.

`chunk_teaching_text(text, *, max_characters, overlap_characters)` returns one tuple of chunks. A text at or below `max_characters` becomes the single chunk itself. A longer text yields windows `text[start : start + max_characters]` with `step = max_characters - overlap_characters`, stopping once a window reaches the end. A window whose `strip()` is empty is dropped, and the returned chunks are exact substrings of the input.

The function rejects a blank text, a window below one, and an overlap that is negative or not smaller than the window.

`build_course_embedding_chunks(catalogue, settings, *, group_ids=None)` turns the resolved catalogue into the desired chunk rows. It walks `EffectiveTeachingTextCatalogue.courses` in catalogue order and each course's `texts` cells in cell order, producing `CourseEmbeddingChunkInput` rows in catalogue, cell, and chunk-index order. An explicit `group_ids` scope must be a subset of `catalogue.canonical_group_ids`, and an unknown identifier raises `ValueError`.

Each row carries:
- the group id, the representative's `source_version_id` and `representative_source_hash`, the field, the language, the chunk index, the text origin, and the chunk text
- the hashes `cell.text_hash` as `effective_text_hash`, `cell.source_text_hash`, and `teaching_text_sha256(piece)` as `chunk_text_hash`
- the translation provenance of the cell
- `embedding_model`, `embedding_artifact_sha256`, and `embedding_configuration_hash` from the settings

`src/course_explorer/teaching_text/service.py` supplies the cells. `TeachingTextService.build_catalogue` resolves one cell per teaching field and configured official language over the projected teaching catalogue in `CurriculumRepository.list_teaching_courses`. `_resolve_cell` returns the official text when `official_teaching_text` finds a non-blank value. Otherwise it returns a derived row whose target and source pair is accepted and whose recorded source hash equals the hash of the official source text. A stale or excluded row is left out.

## The configuration hash

`embedding_configuration_sha256(settings)` hashes six values through `json_sha256(payload, ensure_ascii=True)`:
- `embedding_model`
- `embedding_artifact_sha256`
- `embedding_dimension`
- `embedding_pooling`
- `embedding_normalization`
- `embedding_runtime_revision`

The request timeout, the attempt count, the backoff, the generation batch size, the chunk window, and the chunk overlap are outside the digest. A change to the window or the overlap reaches an affected chunk through its chunk text hash. The batch size and the timeout change how the work is sent rather than what a vector means. `EmbeddingRuntimeSettings.embedding_dimension` is `Literal[COURSE_EMBEDDING_DIMENSION]`, fixed in `src/course_explorer/constants.py`.

Every chunk row stores the digest, and every read compares it with the digest of the running settings, so a change to one hashed value makes the stored rows incompatible and the next run re-embeds the catalogue. `EmbeddingStage.identity_sha256` folds the same digest into the stage identity, so a pin change also gives the stage a distinct identity.

## The chunk store and reconciliation

`src/course_explorer/embeddings/repository.py` owns `CourseEmbeddingRepository`, the writer and reader for the `course_embedding_chunks` table declared by `CourseEmbeddingChunk` in `src/course_explorer/db/models.py`.

| Method | Purpose |
|---|---|
| `reconcile(canonical_group_ids, chunks)` | Reconciles the scoped canonical courses in one transaction and returns the counts and pending rows. |
| `begin_attempt(row_ids)` | Resets the exact rows to pending with a null vector before their provider call. |
| `complete(results)` | Stores each `CourseEmbeddingResult` vector on its row and marks the row completed. |
| `fail(row_ids)` | Marks the rows failed and clears any vector. |
| `coverage(canonical_group_ids=None)` | Counts chunk rows by field, language, origin, and status for each configured official language. |
| `read_chunk_keys(row_ids)` | Projects each row's `(group_id, field, language, chunk_index)` key without loading text or vectors. |
| `require_current_chunks(chunks)` | Checks that every desired chunk is current and raises `ValueError` when one is not. |

`reconcile` refuses a desired language outside the configured official languages. It maps each group to its versions, loads the stored rows of those versions, and keys the desired chunks by `(course_version_id, field, language, chunk_index)`. It deletes rows outside the desired set. It inserts, reuses, retries, or resets each desired chunk through `_reconcile_desired_rows`.

The returned `EmbeddingReconciliation` holds the counts and the pending rows ordered by group, representative source, field, language, and chunk index.

`coverage` runs one `GROUP BY` over field, language, origin, and status, returning `CourseEmbeddingCoverageReport` for each configured official language. `None` covers the whole catalogue. An explicit collection scopes the read, and an empty collection returns the all-zero report.

`require_current_chunks` is a projected readiness read. A desired chunk fails it when it is missing, not completed, without a vector, or not matching its key. It reads the identity and provenance columns plus `embedding IS NOT NULL` in `_READINESS_BATCH_SIZE` batches of 1000 identities per statement.

`_matches` requires the stored text and the identity fields to equal the desired chunk. `_matches_identity` compares the origin, the representative source hash, the effective, source, and chunk text hashes, the translation method, model, and timestamp, the embedding model, the artifact checksum, and the configuration hash. `_apply` writes every mutable work field on a reset row.

`require_current_chunks` gates the serving artifact build in `src/course_explorer/serving_build.py`, which reaches it through `read_current_chunk_vectors` in `src/course_explorer/embeddings/hub_files.py`, and the inference job in `src/course_explorer/inference/job.py`. The lifecycle states come from `CourseEmbeddingStatus` in `src/course_explorer/enums.py`. The column set and the checks are listed in [Tables and migrations](/docs/backend/catalogue/tables-and-migrations.md).

## The generation service

`CourseEmbeddingService` takes a `TeachingTextService`, a `CourseEmbeddingRepository`, an `EmbeddingProvider`, and `EmbeddingRuntimeSettings`. `run(*, before_pending_batch=None, on_checkpoint=None)` performs one idempotent pass:

1. `teaching_text.build_catalogue()` resolves the catalogue, and its canonical group ids become the scope.
2. `build_course_embedding_chunks(catalogue, settings, group_ids=scope)` assembles the desired chunks.
3. `repository.reconcile(scope, chunks)` returns the reconciliation and the pending rows.
4. `on_checkpoint` receives one `CourseEmbeddingProgress` with the desired count, the reused count, the vectors stored so far, and the scoped coverage. The callback runs at reconciliation and after each committed or recorded batch, so every checkpoint describes committed rows only.
5. The pending rows are embedded in slices of `embedding_generation_batch_size`. For each slice, `before_pending_batch` is consulted, `repository.begin_attempt(row_ids)` resets the rows, `provider.embed(texts)` returns the vectors, and `repository.complete(results)` stores them. A `False` from `before_pending_batch` returns `None` and leaves the remaining slices untouched. A `RequestNotStarted` publishes the coverage and returns `None` with the attempted rows left pending. Any other exception marks the slice failed through `repository.fail(row_ids)`, publishes, and re-raises.
6. `run` returns a `CourseEmbeddingRunReport` with `canonical_course_count`, `representative_course_count`, `unembeddable_course_count` (representatives whose resolved cell tuple is empty), `desired_chunk_count`, the reconciliation counts, `embedded_count`, and the final scoped coverage.

`run_course_embedding_command` in `src/course_explorer/embeddings/commands.py` is the single composition path. It opens the database context from `load_database_settings` and resolves the configured university once.

The command builds `CourseEmbeddingRepository`. It builds `TeachingTextService` over `CurriculumRepository` and `DerivedTranslationRepository` with that university. It loads `EmbeddingRuntimeSettings` through `load_embedding_runtime_settings`. It then runs the service inside an `EmbeddingProvider` context manager, forwarding both lifecycle callbacks and the provider's admission and request-scope hooks.

## Scoped vector reads and hubs

`src/course_explorer/embeddings/read.py` owns the request-time projection of stored chunk vectors.

| Symbol | Purpose |
|---|---|
| `TeachingEmbeddingChunk` | The read carrier for one stored chunk and its vector. |
| `TeachingEmbeddingRepository.get_chunks(represented, *, embedding_configuration_hash, descriptive_only=False, shared_store=None)` | Returns the completed compatible rows for the requested records. |
| `centre_chunks(chunks, hub, *, outcomes_hub=None)` | Replaces each vector with `vector - hub`. |

`TeachingEmbeddingChunk` carries the stored chunk id, group id, version identity, representative source hash, field, language, chunk index, origin, the stored character count, and the vector.

`get_chunks` returns every completed, vector-backed row whose `(group_id, source_version_id, representative_source_hash)` matches a requested record and whose configuration hash equals the supplied digest. The rows are ordered by group, field, language, and chunk index. With `descriptive_only` and a shared store, the read answers from the artifact store and opens no session, and an all-field read keeps the database projection. An empty request returns before opening a session.

`centre_chunks` uses the outcomes hub for the outcomes field when one is supplied.

`src/course_explorer/embeddings/hub.py` owns the arithmetic:
- `mean_unit_vectors(vectors)` normalizes each vector to unit length and returns the component-wise mean. It raises `ValueError` on empty input, mismatched dimensions, a non-finite component, or a zero-norm vector.
- `subtract_hub(vector, hub)` returns `vector - hub` at equal dimensions.
- `subtract_hub_for_field(vector, field, hub, outcomes_hub)` selects the outcomes hub for the outcomes field.
- `subtract_hub_rows(rows, fields, hub, outcomes_hub)` centers many rows at once and chooses the outcomes hub per row.
- `unit_rows` in `src/course_explorer/embeddings/vector_math.py` turns its output into unit rows and rejects a zero-length centered row.

Consumers:

- `src/course_explorer/search/repository.py` (`SemanticSearchRepository.search`) calls the installed packed scan over the hub-centered query with the build's group scope and joins each returned group to its canonical representative identity.
- `src/course_explorer/search/service.py` (`CourseSearchService`) embeds one query through the same `EmbeddingProvider` and passes `embedding_configuration_sha256` of the running settings.
- `src/course_explorer/comparison/commands.py` reads its all-field chunks through `get_chunks`, and `src/course_explorer/recommendations/commands.py` answers both its basis and its candidate descriptive chunks from the shared store. Both center the rows with the two hubs.

## The serving artifacts

The embedding stage writes chunk vectors alone. The other serving outputs come from one separate build that reads the vectors this stage stored. That build writes the study fragments and, on a site that serves the embedding features, the authoritative hub pair, the course centroids, the shared centroid and chunk stores, the module version vectors, and the packed search relation. [Serving artifact build](/docs/backend/text-and-vectors/serving-artifact-build.md) states the files, the artifact family, the build transaction and the command that runs it.

A serving process reads the hub files of the embedding directory it opens, so [the hubs](/docs/backend/text-and-vectors/embeddings.md#the-hubs) apply to a query vector and to the stored chunk vectors, and the build is what keeps the two files aligned with the stored chunk set.

## Commands, the local stage, and the service image

`EmbeddingStage` in `src/course_explorer_admin/local_stages.py` is the local adapter for the embedding stage. It declares `name = "embedding"`, the Compose services `db` and `embedding`, `embedding` as a temporary service, and `retains_after_stop = True`.

`identity_sha256` combines the stage name with `embedding_configuration_sha256(load_embedding_runtime_settings())` and the session options. `require_prepared` runs `_require_prepared_artifact`, which requires the configured artifact to be a regular file that is not a symlink and to match `EMBEDDING_ARTIFACT_SHA256`. `require_database` calls `require_working_database_schema`.

`run` converts each `CourseEmbeddingProgress` into an `EmbeddingProgress` checkpoint. It passes `context.admit` as both the batch and the request admission callback and `mechanics.model_request_scope` as the request scope. `finalize` writes nothing, because the service commits each batch.

`run_embedding_command(action, ...)` runs one lifecycle action through `run_lifecycle_command` with the stage state root from `stage_state_root("embedding")`. `run_administrative_command` in `src/course_explorer_admin/commands.py` dispatches the `embedding` stage to it. `run_administrative_coverage("embedding")` returns `CourseEmbeddingRepository(factory).coverage()`. The same module projects the runtime values for Compose through `compose_environment()` in `src/course_explorer_admin/compose.py`, which reads `load_embedding_runtime_settings()`.

```bash
uv run python scripts/admin.py embedding start
uv run python scripts/admin.py embedding status
uv run python scripts/admin.py coverage embedding
```

`docker/embedding/Dockerfile` builds from the digest-pinned `EMBEDDING_SERVER_IMAGE`. During the build it checks the base reference for an `@sha256:` digest, labels the image with `EMBEDDING_RUNTIME_REVISION`, and installs `docker/embedding/entrypoint.sh` as the entrypoint.

The entrypoint requires values for the artifact checksum, runtime revision, model, host, port, threads, context size, pooling, and normalization. It accepts `127.0.0.1` as the host and checks each value's shape. It verifies `/models/embedding.gguf` against `EMBEDDING_ARTIFACT_SHA256` with `sha256sum --check --strict`. It checks that `llama-server --version` reports the first nine characters of `EMBEDDING_RUNTIME_REVISION`.

It then execs the server with the model alias, host, port, threads, thread batch size, context size as the batch and micro-batch size, pooling, embedding normalization, one parallel slot, embedding mode, no device, offline mode, polling off, and no user interface.

`examples/docker-compose.yml` builds that image. It mounts the artifact read-only as `/models/embedding.gguf`, uses host networking, drops all capabilities, sets `no-new-privileges`, and health-checks the service's `/health` path on the configured loopback port.

## Tests

| File | Covers |
|---|---|
| `tests/embeddings/test_course_embedding_generation.py` | Deterministic bounded chunking with overlap and dropped blank windows, the field, language, and origin separation with exact provenance, prerequisite text kept out of every chunk, scoped assembly with unknown-scope rejection, and the configuration-hash fields. |
| `tests/embeddings/test_embedding_provider.py` | Reordering by response index, a terminal 4xx that is not retried and does not echo its body, missing results, an extra component, a non-finite component, a model mismatch, and the two admission paths. |
| `tests/embeddings/test_course_embedding_repository.py` | Opt-in PostgreSQL proofs of batched embedding and rerun reuse with no provider call, a configured Swedish language that emits and reuses its chunk, translation and representative changes that reset and delete rows, pause and restart at a batch checkpoint, failed and interrupted batches that retry, and the projected readiness read. |
| `tests/embeddings/_repository_support.py` | Composes the real service and repository over a recording `FakeProvider` and the real curriculum reads. |
| `tests/embeddings/test_embedding_service.py` | The live contract test of the running service, gated by `COURSE_EXPLORER_RUN_LIVE_EMBEDDING_TESTS=1`: dimension, finiteness, unit length, repeatability of one text, a Finnish and an English input, and a token-dense maximal character chunk. |
| `tests/db/test_teaching_embedding_schema.py` | The chunk origin, lifecycle, hash, and dimension constraints and the cascade from a deleted course version. |
| `tests/search/test_semantic_search_repository.py` | The packed exact scan over the installed relation: the best completed compatible chunk of each group, the configuration-hash and lifecycle exclusions, the threshold, the inactive scope, the absence of a result cap, and the scoped vector read. |
| `tests/comparison/` and `tests/recommendations/` | The hub-centered consumers of the stored vectors. |
| `tests/embeddings/test_shared_store.py` | The shared descriptive chunk, centroid and module version vector store, and the refusal of another dataset identity or academic year. |

The serving files the build writes, its transaction and its command are covered in [Serving artifact build](/docs/backend/text-and-vectors/serving-artifact-build.md#tests), which also lists `tests/embeddings/test_embedding_hub_files.py` and `tests/admin/test_operator_menu.py`.
