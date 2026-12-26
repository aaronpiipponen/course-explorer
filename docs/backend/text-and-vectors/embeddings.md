# Embeddings

An embedding is a vector that represents the meaning of a piece of teaching text, and this page describes how the embedding stage produces and stores those vectors.

## What is embedded

The embedding stage embeds the teaching text of each representative version as one embedding per [chunk](/docs/reference/glossary.md#capture-and-data-preparation). Three fields take part: the course name, the content, and the learning outcomes. Each field is embedded separately for every configured official language, so one representative version contributes one cell per field and configured language, each split into one or more chunks.

The text of a cell is its effective text: the official text when the version carries it, otherwise a translation accepted by the translation priority map that is not stale. Each stored chunk records whether its text is official or translated and, for a translation, the method, the model, and the time it was made.

Prerequisite text takes no part in an embedding. A semantic match reads the stored chunk vectors, so a topic search reaches a course through the text it teaches. [Teaching text and translation](/docs/backend/text-and-vectors/teaching-text.md) resolves the effective text, and [Representative versions and activity](/docs/backend/catalogue/representative-versions.md) selects the version that is embedded.

A representative version whose configured cells are all empty contributes no chunk, and the run report counts those courses.

## The embedding service

The service runs the model named by `EMBEDDING_MODEL` in `config/search.toml`, `BAAI/bge-m3`, on the CPU. It binds `EMBEDDING_HOST` and `EMBEDDING_PORT`, and the settings accept only `127.0.0.1` as the host, so the service answers the local machine alone. The pins are `EMBEDDING_SERVER_IMAGE` by digest, `EMBEDDING_RUNTIME_REVISION` by commit, and `EMBEDDING_ARTIFACT_SHA256` by checksum.

`EMBEDDING_ARTIFACT_PATH` must name a regular file whose checksum matches before an embedding stage starts, and the service verifies the same checksum and its runtime revision before it can listen. `EMBEDDING_ARTIFACT_URL` is the HTTPS location of the artifact, with no credentials, query string, or fragment.

Each request sends a batch of texts to `v1/embeddings` with the configured model, and the response holds one vector per input. A vector has 1024 components, the one dimension the settings and the vector column allow. The runtime normalizes each vector as `EMBEDDING_NORMALIZATION` sets, and the example value 2 produces unit-length vectors, so a stored vector has unit length.

A transport failure and a 429 or 5xx status are retried up to `EMBEDDING_MAX_ATTEMPTS` attempts, the first included, with a growing wait. Every other status ends the request.

A contract break also ends it: the body must be JSON, the results must match the inputs one for one with unique indices, each vector must hold 1024 finite components, and a named model must equal the configured one. A failed batch stores no vector and marks its chunks failed, so the next run retries them.

The same service embeds search and module search queries at request time, so a query vector and a stored vector come from one model. A serving process retains validated query vectors in a shared region, so repeated query text under the running configuration returns the same vector without another request. The region is bounded by `WEB_QUERY_EMBEDDING_CACHE_BYTES`, and [Serving state](/docs/backend/interfaces/serving-state.md) states it.

A query request follows the search policy: `SEARCH_EMBEDDING_REQUEST_TIMEOUT_SECONDS` is its timeout and `SEARCH_EMBEDDING_MAX_ATTEMPTS` its attempt count. That timeout bounds the network phases of the one request, so it is not a deadline for the whole search. [Search](/docs/backend/search-and-discovery/search.md#when-the-query-embedding-request-fails) describes the path and what a failed request leaves in the report.

## Chunking

A text that fits one window forms one chunk. A longer text splits into overlapping windows, so consecutive chunks share the overlap and text across a boundary appears in both. A blank window is left out, and every chunk is an exact piece of its text. [Embedding generation](/docs/backend/text-and-vectors/embedding-generation.md#chunk-inputs-and-the-work-key) states the splitting rule.

## The generation run

A run builds the desired chunks from the current catalogue and compares them with the stored chunks of the same canonical courses. Chunks that already match are reused, chunks that need a vector are pending, and rows the run does not need are deleted. The pending chunks go to the embedding service in batches of `EMBEDDING_GENERATION_BATCH_SIZE`.

![Effective text of each representative version is split into overlapping chunks, and a run reconciles the desired chunks with the stored chunks: matching chunks are reused, pending chunks go to the embedding service, and obsolete chunks are deleted. The chunk store of a dataset holds every chunk of that dataset with its vector, and the serving artifact build computes the authoritative hub pair, the course centroids, the module vectors and the shared stores from the stored vectors.](/docs/diagrams/embedding-generation.svg)

### Matching, pending, and obsolete chunks

A run reuses a stored chunk only when its recorded work matches the current text and settings. A reused chunk sends no request. A changed chunk takes the desired text.

A changed chunk, a desired chunk with no stored row, and a stored chunk whose key matches with status pending or failed are pending work for the next run, so a failed chunk is retried. [Embedding generation](/docs/backend/text-and-vectors/embedding-generation.md#the-chunk-store-and-reconciliation) lists the recorded fields.

A stored chunk outside the canonical scope's desired set is deleted, including chunks of a non-representative version and chunks past the last window of a shortened text.

A run over a catalogue whose chunks all match sends no request and reports every chunk as reused.

### Pause, stop, and failures

The run commits each batch's vectors and publishes progress at the batch boundary. A pause or stop at a boundary ends the run with the committed vectors and leaves the remaining chunks pending for the next run. A failure inside a batch marks that batch failed and ends the run with the error.

The run report counts the canonical, representative, and unembeddable courses, the desired chunks, the rows added, matched, and deleted, the work reset to pending, and the vectors stored. [Stage lifecycle](/docs/operations/stage-lifecycle.md) and the [Operator menu](/docs/operations/operator-menu.md) describe the stage actions.

## The configuration hash

Each stored chunk is reusable only under its embedding configuration. A change to the model, artifact checksum, dimension, pooling, normalization, or runtime revision re-embeds the whole catalogue from the one runtime the settings name. A change to the chunk window or overlap re-embeds only the affected chunks, and a change to the batch size or request timeout re-embeds nothing. [Embedding generation](/docs/backend/text-and-vectors/embedding-generation.md#the-configuration-hash) lists the hashed values and the digest.

## The hubs

Two vectors center every similarity measurement in a dataset. The [embedding hub](/docs/reference/glossary.md#capture-and-data-preparation) is the mean of the unit vectors of the dataset's completed compatible chunks, and the outcomes hub is the same mean over its learning-outcomes chunks. A dataset with no completed compatible chunk has no mean, so both hubs are empty arrays and neither hub is required.

Raw stored chunk vectors share a common direction, so their similarity is high for any pair. A similarity read subtracts the hub before measuring: a search centers the query vector and the stored vectors on the embedding hub, and comparison and recommendations center each row on its field hub, using the outcomes hub for learning outcomes. Two unrelated courses therefore score close to zero. [Comparison](/docs/backend/search-and-discovery/comparison.md) and [Recommendations](/docs/backend/search-and-discovery/recommendations.md) describe the meters that follow from those scores.

On a site that serves the embedding features, the `serving-artifacts` command, the **Build serving artifacts** entry under the **Embedding** tool, and the console preparation action compute both hubs from current chunk vectors as part of the build. A confirmed `datasets copy-to-selected` promotion runs the same build for its copy. [Serving artifact build](/docs/backend/text-and-vectors/serving-artifact-build.md) states the files, the artifact family, and the restore after a failure. The restart a completed build needs is in [Operations](/docs/operations/README.md#derived-files-served-data-and-the-web-restart).

A build over a dataset with current chunks requires complete current embedding coverage: every desired chunk of the represented courses must be completed with a compatible stored vector, and at least one learning-outcomes chunk must exist. It runs after an embedding run that completes that coverage. A dataset with no represented course builds both hubs empty.

The embedding stage writes the Working dataset. It changes no served vector, artifact file, or serving identity. [Operations](/docs/operations/README.md#derived-files-served-data-and-the-web-restart) states how a dataset's vectors reach the site.

```bash
uv run python scripts/admin.py serving-artifacts
```

An artifact open fails with the build guidance when the pair or a hub file is absent or malformed. [Serving artifact build](/docs/backend/text-and-vectors/serving-artifact-build.md#the-embedding-switch) states the open and the switch.

## Course centroids

On a site that serves the embedding features, the build writes one course centroid per represented course with a descriptive content or outcomes chunk. [Serving artifact build](/docs/backend/text-and-vectors/serving-artifact-build.md#the-hubs-and-the-centroids) states the centroid arithmetic and the stored row.

The build replaces the stored centroid rows and writes the same centroids into the shared centroid file. Recommendations apply the relatedness floor to the stored centroids before reading candidate summaries and full chunks, so a request builds no centroid matrix from stored chunks. [Recommendation ranking](/docs/backend/search-and-discovery/recommendation-ranking.md) describes that read. A missing shared store or another embedding configuration fails at artifact open with guidance to run `serving-artifacts`. [Serving artifact build](/docs/backend/text-and-vectors/serving-artifact-build.md#the-hubs-and-the-centroids) states the transaction and the files.

## Module vectors

On a site that serves the embedding features, the build writes one module vector per module version with a projected structure and at least one member course with a centroid. A member course is one the version's projected structure displays, including nested modules at any depth. Module search compares the hub-centered query with these vectors and reports each version's own score. [Serving artifact build](/docs/backend/text-and-vectors/serving-artifact-build.md) states the arithmetic and the stores.

A member course with no centroid is left out. A projected version with no member that has a centroid has no vector, and an unresolvable version has no vector. The build report's `module_without_vector_count` counts projected versions without a vector, and `study_fragment_unavailable` counts module groups whose build-year version is unavailable.

A module vector describes the version the same build's study fragment projected, and only a build writes it. An artifact open fails with the build guidance when the embedding directory lacks the module vector store. [Serving artifact build](/docs/backend/text-and-vectors/serving-artifact-build.md#the-embedding-switch) states the open.

## Embedding coverage

The embedding coverage counts chunk rows by lifecycle state: the total and the pending, completed, and failed counts per field, configured language, and text origin. A generation run reports the coverage of the courses it ran over, and the operator menu reports the named role's coverage as one report. A desired chunk in a language outside the configured official languages is refused. [Data model](/docs/backend/catalogue/data-model.md) describes the table.

A similarity read uses only completed chunks written under the running embedding configuration. A pending or failed chunk contributes no score, so semantic search covers stored text.

## Configuration keys

`config/search.toml` holds the embedding runtime and the generation values. The keys this page describes are:

| Key | Meaning |
|---|---|
| `EMBEDDING_HOST` | The loopback address the service binds. The example sets `127.0.0.1`, the only value the settings allow. |
| `EMBEDDING_PORT` | The port of the service. The example sets 8081. |
| `EMBEDDING_MODEL` | The model identity carried by every request. The example sets `BAAI/bge-m3`. |
| `EMBEDDING_POOLING` | The pooling the runtime applies: `cls`, `mean`, or `last`. The example sets `cls`. |
| `EMBEDDING_NORMALIZATION` | The normalization the runtime applies, from -1 upward. The example sets 2. |
| `EMBEDDING_THREADS` | The positive number of threads the runtime uses. The example sets 2. |
| `EMBEDDING_CONTEXT_SIZE` | The context window of the runtime, which also sets its batch and micro-batch size. The example sets 2048. |
| `EMBEDDING_REQUEST_TIMEOUT_SECONDS` | How long one generation request may take, greater than 0 and at most 600 seconds. The example sets 600. |
| `EMBEDDING_MAX_ATTEMPTS` | How many attempts one generation request gets, the first included, from 1 to 5. The example sets 3. |
| `EMBEDDING_RETRY_BACKOFF_SECONDS` | The configured wait before the first retry, from 0 to 10 seconds, doubled for each further retry. The example sets 0.5. |
| `EMBEDDING_GENERATION_BATCH_SIZE` | How many chunks one request carries, from 1 to 128. The example sets 32. |
| `EMBEDDING_CHUNK_MAX_CHARACTERS` | The length of one chunk window, from 2 to 8192 characters. The example sets 1200. |
| `EMBEDDING_CHUNK_OVERLAP_CHARACTERS` | How many characters two consecutive chunks share. It is smaller than the window, and the example sets 120. |
| `EMBEDDING_ARTIFACT_URL` | The HTTPS location of the model artifact, without credentials, query string, or fragment. |
| `EMBEDDING_ARTIFACT_PATH` | The file the service reads the model from, checked against its checksum before a stage starts. |
| `EMBEDDING_ARTIFACT_SHA256` | The SHA-256 the artifact file must match. |
| `EMBEDDING_SERVER_IMAGE` | The runtime image, pinned by digest. |
| `EMBEDDING_RUNTIME_REVISION` | The runtime revision the image must report. |
| `EMBEDDING_CONTROLLER_STATE_ROOT` | The repository-relative directory of the embedding stage state. |

The generation mechanism, the configuration hash, and the store operations are described in [Embedding generation](/docs/backend/text-and-vectors/embedding-generation.md). The build that writes the hub pair, the centroids, the shared stores, the study fragments and the packed search relation on a site that serves the embedding features is described in [Serving artifact build](/docs/backend/text-and-vectors/serving-artifact-build.md). [Ingestion](/docs/backend/catalogue/ingestion.md) describes which official change makes the next embedding run rework a chunk. [Search](/docs/backend/search-and-discovery/search.md) and [Comparison](/docs/backend/search-and-discovery/comparison.md) describe the consumers, and [Data model](/docs/backend/catalogue/data-model.md) describes the stored chunk rows.
