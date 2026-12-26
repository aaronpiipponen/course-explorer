# Serving state

The serving state is one resolved dataset identity, its opened artifact build, and the retained caches that the supervisor creates before it forks the worker processes.

## The serving dataset identity

`read_dataset_role(state_root, role)` in `src/course_explorer/datasets.py` memoizes each role's parsed receipt by the state root, the pointer's modification time and size, and the receipt's modification time and size. The same pointer and receipt files therefore reuse the model, and either file's rewrite re-reads it.

Only the receipt model is reused. `clear_dataset_cache()` drops both roles as part of `clear_configuration_caches()`.

`resolve_serving_dataset()` in `src/course_explorer_web/dataset.py` is the one serving-identity owner. It resolves the database and its Selected receipt together through `load_database_settings_with_identity(role="selected")`.

It requires the nonempty `COURSE_EXPLORER_WEB_GENERATION` process value. It hashes `[generation, selected_dataset_id]` with the product's canonical `json_sha256` and `ensure_ascii=False`. A bootstrap state root with no Selected pointer contributes a JSON null selection, so its identity depends on the generation alone.

Only that digest leaves the server. No connection URL, host, database name, password, receipt content or process identity is reported.

A missing generation value raises at the read boundary. A serving process that was not started by the entry point therefore fails its first cached read instead of serving without an identity.

The supervisor creates the generation once, and every front router and worker process it starts inherits it. A container start creates a fresh value, so a restarted supervisor reports another identity for the same Selected dataset. [Web supervisor](/docs/backend/interfaces/web-supervisor.md) describes that handoff.

## The retained caches of one identity

Thirteen dataset handlers use retained state that the supervisor prepares before the fork. The first handlers read these facilities.

- Search uses the preloaded projection and its token tables. On an embedding site it also uses the packed group count, the active group scope and the shared query-embedding cache. An empty dataset retains a zero group count and zero active group scope.
- Module search uses the preloaded projection. On an embedding site it also uses the shared query-embedding cache, the embedding configuration identity and the preloaded query-embedding client.
- The course-summary handler uses the preloaded projection.
- The next-course handler uses the preloaded projection and the shared report cache.
- The prerequisite coverage handler also uses the process's one `PrerequisiteCoverage` owner, which holds the filter's two sets.

The remaining handlers read these facilities.

- The comparison handler uses the opened set's hub pair, the settings bundle's embedding configuration identity, the preloaded projection and the serving session factory.
- The recommendation handler runs only on a site that serves the embedding features. It uses the opened build's hub pair, the shared chunk and centroid stores and the preloaded projection without a database setting or session factory.
- The module-search and recommended-modules handlers use the preloaded projection and the preloaded module reads. Module search also uses the opened build's catalogue hub and shared store, the shared query-embedding cache, the embedding configuration identity and the preloaded query-embedding client on an embedding site. Recommended modules uses the shared store.
- The study-structure handler uses the study fragments.
- The three catalogue handlers return the retained plain or gzip catalogue, filter-options and plan-key bodies of their serving identity.
- The prerequisite handler uses the retained engine and the per-worker native fact handle and consumes no artifact field.

`serving_caches(serving)` in `src/course_explorer_web/serving_cache.py` returns:

- the one open serving engine
- the supervisor's opened artifact set and its retained facilities
- the coverage filter's owner
- the preloaded module reads
- on an embedding site, the shared query-embedding cache

One module-level slot holds the current set behind one lock. The supervisor fixes one dataset identity for its whole lifetime. The first request of a worker therefore builds its set, and every request of that worker receives the same instances.

The supervisor resolves one `ServingSettings` bundle before it forks the workers. The bundle holds the web, search, serving-dataset and feedback intake settings. Every route reads the members it needs from that bundle instead of loading settings or resolving the pointer per request.

On an embedding site the bundle also carries three members:

- the one resolved embedding configuration
- the embedding configuration identity derived from it
- the one query-embedding client

A search or module-search request therefore does not hash the settings again and opens no client of its own. The comparison route reads the identity from the bundle. On a site with the features off those three members are `None`.

A worker that was not forked from a preloaded supervisor raises and rebuilds nothing.

`ServingDatabase` opens `create_database_engine(serving.settings)` and `create_session_factory` when the set is built. `factory()` returns the one factory the database-backed dataset requests use.

`ServingArtifacts.open` resolves the artifact key and opens the current build, so a missing artifact fails at construction. The supervisor calls it once before the fork, and a worker inherits the result rather than opening it again.

The serving process exits with its engine open, so no close path exists.

| Facility | Consumed by | Retained data |
|---|---|---|
| `ServingDatabase` in `src/course_explorer_web/serving_cache.py` | The database-backed dataset routes through `session_factory` | The open engine and session factory |
| `ServingArtifacts` in `src/course_explorer/serving_artifacts.py` | The routes and stores detailed below | The opened build, hub pair, shared stores and catalogue bodies |
| `ModuleReads` in `src/course_explorer/module_reads.py` | `POST /api/module-search` and `POST /api/recommended-modules` | Inactive-only version set and build-year vector rows |
| `PrerequisiteGraphCompiler` in `src/course_explorer/prerequisite/graph.py`, over the per-worker fact handle in `src/course_explorer/prerequisite/native_handle.py` | The prerequisite, next-course and prerequisite coverage commands | One libpq fact handle per worker |
| `LookupProjection` in `src/course_explorer/search/projection.py` | Commands that resolve course identities, and the lexical search methods | Normalized rows, indexes and token tables |
| `NextCourseReportCache` in `src/course_explorer/next_courses/report_cache.py` | `run_next_courses_command` and `run_prerequisites_covered_command` | A shared bounded report region |
| `SharedQueryEmbeddingCache` in `src/course_explorer/embeddings/query_cache.py` | Search and module-search query embeddings on an embedding site | A shared bounded query vector region |
| `PrerequisiteCoverage` in `src/course_explorer/search/prerequisite_coverage.py` | `POST /api/prerequisites-covered` through `coverage` | Two course sets, an inferred set and a fallback language |

`ServingDatabase` serves the database-backed dataset routes through `session_factory`. Those routes are:

- `POST /api/search`
- `POST /api/comparison`
- `POST /api/prerequisites`
- `POST /api/prerequisites-covered`
- `POST /api/next-courses`
- `POST /api/study-structure`
- `POST /api/course-summaries`

It retains the open engine and session factory of the dataset, built when the set is built.

`ServingArtifacts` serves these routes with these retained artifacts:

| Route | What `ServingArtifacts` serves |
|---|---|
| `POST /api/search` | The packed group count and active group scope on an embedding site |
| `POST /api/catalogue`, `POST /api/catalogue/filters`, `POST /api/plan-keys` | The three catalogue bodies |
| `POST /api/recommendations` | The shared centroid and chunk stores |
| `POST /api/module-search` | The catalogue hub and shared store on an embedding site |
| `POST /api/recommended-modules` | The shared store |
| `POST /api/comparison` | The hub pair from the set and the configuration identity from the preloaded settings bundle |
| `POST /api/study-structure` | The study fragments |

On a site that serves the embedding features, `ServingArtifacts` retains the configured embedding directory's hub pair, shared centroid, module version vector and chunk stores. It also retains the current build's catalogue, filter-options and plan-key artifacts and study fragments, and the packed search group count and active group scope, which are zero for an empty dataset.

On a site with the features off, it retains the current build's catalogue, filter-options and plan-key artifacts and study fragments alone.

The supervisor opens the set once before the fork, appends the dataset identity to the catalogue artifact and the filter-options artifact, wraps the plan-key artifact as base64url, and compresses each body once. Every forked worker inherits the set and all six response forms, so a repeated gzip request reads no file and compresses nothing.

The prerequisite, next-course, prerequisite coverage and course-summary handlers open the set with the rest of the cache but consume no artifact field.

`ModuleReads` serves `POST /api/module-search` through `inactive_only_versions`. It serves `POST /api/recommended-modules` through `inactive_only_versions` and `build_year_rows`.

It retains two things:

- the module version ids whose stored members exist and are all inactive, as a frozen set
- the stored module-vector row positions whose versions hold the build year, as an int32 NumPy array

A module version with no academic year holds no study fragment and stays outside the activity set. `build_module_reads` builds the set and the row selection from the artifact set and lookup projection. The supervisor calls it once before forking, so every worker inherits them. On a site with the embedding features off the row array is empty.

`PrerequisiteGraphCompiler` in `src/course_explorer/prerequisite/graph.py` runs over the per-worker fact handle in `src/course_explorer/prerequisite/native_handle.py`. It serves the prerequisite, next-course and prerequisite coverage commands. It retains one open libpq fact handle per worker for the serving database, holding the canonical course, version, module, rule, inferred-set and equivalence facts. A repeated request issues no query.

`LookupProjection` in `src/course_explorer/search/projection.py` serves every command that resolves course identities, and the lexical search methods.

It retains:

- the normalized course rows
- the represented records indexed by canonical group and current representative code
- the canonical group-to-row map
- the code-key arrays
- per-language substring name keys with their presence masks for both activity scopes
- the encoded per-language native ordering keys
- the module identities
- one fuzzy-name token table per display language
- one name list with its position array per display language and activity scope

The supervisor builds it once and every worker reads the inherited pages.

`NextCourseReportCache` in `src/course_explorer/next_courses/report_cache.py` serves `run_next_courses_command` and `run_prerequisites_covered_command`. It retains serialized successful reports under the canonical selected, completed and custom sets, basis, mode, language, inference flag, activity flag and assumed course credits. It holds one raw-alias key per distinct caller input over the three raw input lists and the same other values.

The region is shared by every worker and clock eviction bounds it by `WEB_NEXT_COURSE_REPORT_CACHE_BYTES`.

`SharedQueryEmbeddingCache` in `src/course_explorer/embeddings/query_cache.py` serves the search and module-search commands' query embedding requests on an embedding site. It retains one float64 vector per exact query text and embedding configuration identity, shared by every worker and bounded by `WEB_QUERY_EMBEDDING_CACHE_BYTES`. A site with the features off holds none.

`PrerequisiteCoverage` in `src/course_explorer/search/prerequisite_coverage.py` serves `POST /api/prerequisites-covered` through `coverage`. It retains the optionless active and all-course sets and the inferred-expression set of the served dataset, each read on its first covered request and held for the process. It also retains the display fallback language that orders the discarded next-course report.

The supervisor builds the lookup projection and the module reads and creates the report region once before it forks the workers. On an embedding site it also creates the query-embedding region. Every worker reads the inherited objects. A worker started without those preloads raises and rebuilds nothing.

A Selected pointer change replaces the whole supervisor, not one worker, so the regions, the projection and the module reads share the supervisor's lifetime. Such a change reaches serving through the restart that [Operations](/docs/operations/README.md#derived-files-served-data-and-the-web-restart) states.

On an embedding site the artifact set maps two groups of files. It maps the configured embedding directory's read-only hub pair, centroid matrix, module version vector matrix and chunk store. It also maps the current build's catalogue, filter-options and plan-key artifacts and study fragments. On a site with the features off it maps the current build's catalogue, filter-options and plan-key artifacts and study fragments alone.

Each worker's native fact handle retains the canonical facts its requests read. The report cache retains one complete next-course report per canonical request. It also retains one alias for each distinct raw request that resolved to it.

`WebSettings` carries the two region sizes. The report region is bounded by `WEB_NEXT_COURSE_REPORT_CACHE_BYTES` and the query-embedding region by `WEB_QUERY_EMBEDDING_CACHE_BYTES`. File-backed artifact pages and the native fact handles are charged to the worker cgroup and are not part of the Python share.

The launcher sets `MALLOC_ARENA_MAX` from `WEB_MALLOC_ARENA_MAX` for the supervisor it execs, and the front router and every forked worker inherit it. glibc creates at most that many malloc arenas per process, so a worker retains less free heap after a burst of concurrent requests.

The example sets 100663296 report bytes and 50331648 query-embedding bytes.

## The artifact set and the catalogue artifact

`ServingArtifacts.open` resolves the artifact family and the current build. On an embedding site it also resolves the embedding directory of the running configuration. It maps that directory's hub pair and shared centroid, module version vector and chunk stores. It maps the current build's study fragments, and the shared store holds `module_vectors` and `module_version_ids`, which module search reads.

It reads the packed search meta row for its group count, and the active group scope from the group table, once. The opened set holds those two values alone, so no request reads or verifies the meta row or the group table.

An open can fail in these cases:

- A missing embedding directory for the running configuration refuses the open with the build guidance.
- A hub file that is not a JSON array, or a nonempty hub of another length, with a non-numeric component or with a non-finite component, refuses the open with the same guidance.
- A missing meta row beside a nonempty catalogue hub refuses the same way.

A hub file holds either one finite vector of `COURSE_EMBEDDING_DIMENSION` components or, for an empty dataset, an empty array. An empty catalogue hub with no meta row opens the zero retained group count and zero active group scope of an empty dataset.

On a site with the features off it reads the current build's catalogue, filter-options and plan-key artifacts and study fragments alone and holds no embedding read. [Serving artifact build](/docs/backend/text-and-vectors/serving-artifact-build.md) describes the files and the build that writes them.

The supervisor opens the set once before it binds any listener or forks a worker, through `preload_serving_artifacts()`. That one opening appends the serving identity to the catalogue artifact and the small filter-options artifact. It wraps the plan-key artifact as base64url, and it compresses each result. Every forked worker inherits the set and all six bodies.

After the lookup projection is preloaded, `preload_module_reads()` calls `build_module_reads`. That builds the inactive-only version set from the study fragments and the active groups of the projection. On a site with embeddings on, it also builds the build-year module vector row selection from the shared store.

A worker's first request builds only its own retained engine and reads the inherited module reads and shared store.

### The catalogue artifact

`POST /api/catalogue`, `POST /api/catalogue/filters` and `POST /api/plan-keys` answer from inherited bodies rather than from command reports. The supervisor builds each plain body once per supervisor, with the dataset identity already appended. It builds the gzip form compressed from that body.

A client whose `Accept-Encoding` admits `gzip` with a positive weight receives the gzip body with `Content-Encoding: gzip` and `Vary: Accept-Encoding`. Every other client receives the plain body from the route.

The catalogue routes add no `Vary` header to that answer. `GZipMiddleware` adds that header to a response it may compress, and a second value duplicates the header. A request whose header names gzip with a zero weight also reaches `GZipMiddleware`, whose own test of the header can compress that plain body.

The plain bodies and their gzip forms live in the serving process's memory. The build directory holds the three plain artifacts alone and no compressed copy, so an encoded answer performs no file read, and a restart reads the build's plain artifacts again. The plain artifacts are generation-independent.

## Tests

| Test file | Covers |
|---|---|
| `tests/web/test_serving_cache.py` | One supervisor fixes one dataset identity and one retained state |
| `tests/web/test_serving_artifacts.py` | The build, open and prune contracts |

The serving cache test proves that one supervisor fixes one dataset identity, so repeated reads of that identity return the one retained engine, artifact set and shared caches. It also proves that the retained catalogue body already carries the identity and its gzip form.

The serving artifacts test covers the build, open and prune contracts, listed in [Serving artifact build](/docs/backend/text-and-vectors/serving-artifact-build.md#tests).
