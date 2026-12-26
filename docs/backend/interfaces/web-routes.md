# Web routes

The web package builds the feature application, its closed request models and its error handlers, and serves the built browser application from one worker process.

## Application construction

`create_app(*, frontend_directory: Path | None = None)` in `src/course_explorer_web/app.py` builds the whole surface. It creates `FastAPI(docs_url=None, redoc_url=None, openapi_url=None)`, includes the twelve catalogue route modules and the feedback module in a fixed tuple, registers the two exception handlers, registers the frontend, adds `GZipMiddleware(minimum_size=500, compresslevel=6)`, and returns the application. The module also binds `app = create_app()`, which is the import string a worker process serves.

The compression measurement supports level 6 as the size and CPU compromise, as [Response compression levels](/docs/experiments/runtime-storage-and-serving/response-compression.md) records.

Construction reads no settings, opens no database context, creates no file, and contacts no provider. The routers read settings inside a handler alone, so importing `course_explorer_web.app` reads no configuration and opens no database. The feedback definition read and submission are synchronous handlers like the catalogue handlers, so a worker process runs them in a thread rather than on the event loop.

## The route modules

Every dataset command handler resolves one serving dataset and delegates once with that connection. All but the three catalogue handlers return the command's report through the one serializer that appends the connection's identity. The three catalogue handlers run no command and return the retained bodies. `POST /api/features` is another exception, because it resolves no connection and runs no command.

The catalogue, filter-options and plan-key handlers serve their inherited identity-appended plain bodies, or the gzip forms compressed from them. Field order and bytes therefore do not change, and no report is rebuilt.

The supervisor builds each plain body and its gzip form once before it forks its workers, and the build directory holds the three plain artifacts alone. The gzip middleware compresses a response of at least 500 bytes when the request names gzip, and the router forwards the encoded bytes. The front router records the usage line, so a worker process appends none. [Serving state](/docs/backend/interfaces/serving-state.md#the-catalogue-artifact) describes the three catalogue answers and their `Vary` header.

`POST /api/features` runs no command, because it projects the three feature switches, the configured instance key, the display label, the configured university's names, the source attribution, the assumed course credits, the configured study-plan import script and formats and the resolved dataset identity.

`src/course_explorer_web/routes/prerequisite_inputs.py` holds `PrerequisiteGraphRequest` for the graph route.

| Route | Module | Request model | Command | Report |
|---|---|---|---|---|
| `POST /api/module-search` | `routes/module_search.py` | `ModuleSearchRequest` | `course_explorer.search.module_commands.run_module_search_command` | `ModuleSearchReport` plus `dataset_identity` |
| `POST /api/search` | `routes/search.py` | `SearchRequest` | `course_explorer.search.commands.run_search_command` | `UnifiedSearchReport` plus `dataset_identity` |
| `POST /api/catalogue` | `routes/catalogue.py` | `CatalogueRequest` | The current build's retained full catalogue artifact | `CatalogueReport` plus `dataset_identity` |
| `POST /api/catalogue/filters` | `routes/catalogue.py` | `CatalogueRequest` | The current build's retained filter-options artifact | `CatalogueFiltersReport` plus `dataset_identity` |
| `POST /api/plan-keys` | `routes/catalogue.py` | `CatalogueRequest` | The current build's retained plan-key artifact | `PlanKeysReport` plus `dataset_identity` |
| `POST /api/comparison` | `routes/comparison.py` | `ComparisonRequest` | `course_explorer.comparison.commands.run_course_comparison_command` | `CourseComparisonReport` plus `dataset_identity` |
| `POST /api/prerequisites` | `routes/prerequisites.py` | `PrerequisiteGraphRequest` | `course_explorer.prerequisite.commands.run_prerequisite_command` | `PrerequisiteGraphReport` plus `dataset_identity`, `max_compact_nodes` and `assumed_course_credits` |
| `POST /api/prerequisites-covered` | `routes/prerequisites_covered.py` | `PrerequisitesCoveredRequest` | `course_explorer.search.prerequisite_coverage.run_prerequisites_covered_command` | `PrerequisitesCoveredReport` plus `dataset_identity` |
| `POST /api/next-courses` | `routes/next_courses.py` | `NextCoursesRequest` | `course_explorer.next_courses.commands.run_next_courses_command` | `NextCoursesReport` plus `dataset_identity` |
| `POST /api/recommendations` | `routes/recommendations.py` | `RecommendationsRequest` | `course_explorer.recommendations.commands.run_recommendations_command` | `RecommendationsReport` plus `dataset_identity` |
| `POST /api/recommended-modules` | `routes/recommended_modules.py` | `RecommendedModulesRequest` | `course_explorer.recommendations.module_commands.run_recommended_modules_command` | `RecommendedModulesReport` plus `dataset_identity` |
| `POST /api/study-structure` | `routes/study_structure.py` | `StudyStructureRequest` | `course_explorer.study_structure.commands.run_study_structures_command` | `StudyStructuresReport` plus `dataset_identity` |
| `POST /api/course-summaries` | `routes/course_summaries.py` | `CourseSummariesRequest` | `course_explorer.search.lookup_commands.run_course_summaries_command` | `CourseSummariesReport` plus `dataset_identity` |
| `POST /api/features` | `routes/features.py` | `FeaturesRequest` | None | `WebFeaturesReport` |
| `GET /api/feedback/definition` | `routes/feedback.py` | None | None | `FeedbackFormReport` |
| `POST /api/feedback` | `routes/feedback.py` | `FeedbackSubmissionRequest` | `FeedbackService.submit` | `FeedbackAcknowledgment` |

`routes/feedback.py` holds the two feedback handlers. Neither handler resolves a serving dataset from its request, and the feedback definition read opens no connection to the feedback application store.

- `definition()` reads the feedback intake settings from the preloaded serving settings bundle and loads `config/feedback-form.json`. It returns the feedback definition with the configured repository, visibility and body bound.
- `submit()` decodes each `FeedbackUploadRequest.content_base64` as standard base64 and builds `AttachmentUpload` values from its field, filename and bytes. It reads the served dataset identity from the preloaded serving bundle and calls `feedback_context()` once, so the owning service holds the only answer, filename, upload and image validation.
- A committed submission returns status 201 with `FeedbackAcknowledgment`, which carries `accepted` and the state derived from the committed publication choice of the stored submission.
- Both answers are non-cacheable, and a failure answer names only a fixed detail or the exception class.

Five handlers unpack their dumped request into the command call:

- `POST /api/search` adds the site's semantic switch as `include_semantic`.
- `POST /api/module-search` adds `include_semantic` and its embedding inputs on a site with the features on.
- `POST /api/comparison`, `POST /api/recommendations` and `POST /api/recommended-modules` pass the dump as it is.

The three catalogue routes pass no input. `POST /api/course-summaries` passes `request.identifiers` positionally, and `POST /api/study-structure` passes `request.root_group_ids` positionally with `allow_unavailable` and the request's `module_versions` map.

Three handlers build one dumped dictionary and replace its `include_inferred` with the requested value combined with the site's inference switch: `POST /api/prerequisites`, `POST /api/next-courses` and `POST /api/prerequisites-covered`.

Every dataset command handler except `/api/module-search`, `/api/recommendations` and `/api/recommended-modules` passes the resolved connection as `database_settings`. `POST /api/prerequisites` adds `max_drawing_elements=settings.prerequisite_graph_max_elements` and `max_compiled_pieces=settings.prerequisite_graph_max_compiled_pieces` from the preloaded bundle. Module search, recommendations and recommended modules read no database, database settings or instance settings.

The command handlers except module search, recommendations and recommended modules pass `session_factory=cache.database.factory()`, so the command reads through the serving engine instead of opening and disposing its own engine. The three catalogue handlers run no command, so they pass no factory and return the retained bodies.

Five CLI adapters open `course_explorer.serving_context.open_cli_context()`, which holds that checkout's settings load, artifact opening, projection and one short-lived engine. The five are `scripts/search.py`, `scripts/module_search.py`, `scripts/recommended_modules.py`, `scripts/compare_courses.py` and `scripts/recommendations.py`.

- `scripts/search.py` and `scripts/compare_courses.py` pass the context's `session_factory` and `projection()`.
- `scripts/module_search.py`, `scripts/recommended_modules.py` and `scripts/recommendations.py` pass a projection and no session factory.

Every other adapter passes no factory, so its command opens and disposes its own engine. [Command adapters](/docs/backend/interfaces/command-adapters.md#the-cli-serving-context) states that context.

Every dataset command handler also passes retained state. `POST /api/search` passes `projection=preloaded_lookup_projection()`. `POST /api/catalogue`, `POST /api/catalogue/filters` and `POST /api/plan-keys` return `cache.catalogue_body` or `cache.catalogue_gzip`, `cache.catalogue_filters_body` or `cache.catalogue_filters_gzip`, and `cache.plan_keys_body` or `cache.plan_keys_gzip`.

`POST /api/prerequisites`, `POST /api/prerequisites-covered`, `POST /api/course-summaries`, `POST /api/next-courses`, `POST /api/recommendations`, `POST /api/recommended-modules` and `POST /api/module-search` pass `projection=preloaded_lookup_projection()`. The next-course and coverage handlers add `report_cache=cache.next_course_reports`. The coverage handler also passes `coverage=cache.prerequisite_coverage`, the serving process's one owner of the filter's two sets.

On a site that serves the embedding features, `POST /api/search`, `POST /api/comparison`, `POST /api/recommendations`, `POST /api/module-search` and `POST /api/recommended-modules` call `cache.artifacts.embedding_reads()` and pass the hub, shared store, packed group count or active group scope they need, where `cache = serving_caches(serving)` for that request's resolved dataset.

- The search handler passes the catalogue hub, the packed search group count, the active group scope and the shared query-embedding cache.
- The comparison handler passes both hubs, the embedding configuration identity of the preloaded bundle, the preloaded projection and the serving session factory.
- The recommendation handler passes both hubs, the shared store, the search settings and the same projection, without database settings, a session factory, embedding settings or an embedding configuration hash.
- The module-search handler passes the site's embedding switch as `include_semantic`, the catalogue hub and shared store, the shared query-embedding cache, the embedding configuration identity and the preloaded query-embedding client on a site with embeddings on, the preloaded projection and `inactive_only_versions=cache.module_reads.inactive_only_versions`, without database settings, a session factory or study fragments.
- The recommended-modules handler passes the shared store, the preloaded projection, `inactive_only_versions=cache.module_reads.inactive_only_versions` and `build_year_rows=cache.module_reads.build_year_rows`, without database settings, a session factory or study fragments.
- A search on a site with the features off passes no hub, no group count and no active group scope.
- `POST /api/study-structure` passes `fragment_store=cache.artifacts.study_fragments`.

The prerequisite and next-course commands read their facts through the process's own native database handle in `src/course_explorer/prerequisite/native_handle.py`. One handle per worker holds the libpq connection and the canonical course, version, module, rule, inferred-set and equivalence facts of the request closure, and a repeated request issues no query. [Serving state](/docs/backend/interfaces/serving-state.md) describes each retained facility.

Eight handlers apply the site's feature switches to the call they make.

- `POST /api/module-search` adds `include_semantic=settings.embeddings_enabled`. It also passes the catalogue hub and shared store, the shared query-embedding cache, the embedding configuration identity and the preloaded query-embedding client on a site with embedding features, and it passes the preloaded lookup projection, the preloaded inactive-only version set and no session factory.
- `POST /api/search` adds `include_semantic=settings.embeddings_enabled` to the command call.
- `POST /api/comparison` and `POST /api/recommendations` raise `HTTPException(status_code=403, detail="Feature disabled")` when embeddings are off, before the command runs.
- `POST /api/recommended-modules` raises the embeddings refusal like the recommendation route.
- `POST /api/prerequisites`, `POST /api/next-courses` and `POST /api/prerequisites-covered` raise the same refusal when the prerequisites switch is off, before their commands run.
- `POST /api/prerequisites`, `POST /api/next-courses` and `POST /api/prerequisites-covered` replace the dumped `include_inferred` with the requested value combined with the site's inference switch.

A graph whose compiled piece count is above `PREREQUISITE_GRAPH_MAX_COMPILED_PIECES` answers `422` with the typed body `{"detail": "Prerequisite graph too large", "reason": "graph_too_large"}` and carries no solver structure, no drawing and no route.

Every handler is a synchronous `def`, so FastAPI runs it in a thread rather than on the event loop. A dataset command request reads through the serving engine that its dataset identity holds, and it resolves its serving connection once, so the report it receives and the identity it publishes describe one database.

## Request models and their bounds

Every request model sets `model_config = ConfigDict(extra="forbid")`, so a field the model does not declare fails the request.

| Model | Fields |
|---|---|
| `ModuleSearchRequest` | `query: str`, `display_language: DisplayLanguage`, `semantic_min_score: float \| None = None`, `fuzzy_min_score: float \| None = None`, `include_inactive: bool = True` |
| `SearchRequest` | `query: str`, `display_language: DisplayLanguage`, `semantic_min_score: float \| None = None`, `fuzzy_min_score: float \| None = None`, `include_inactive: bool = True` |
| `CatalogueRequest` | No fields, so the empty object is the whole body |
| `ComparisonRequest` | `course_a: str`, `course_b: str` |
| `PrerequisiteGraphRequest` | `target_code: str`, `selected_codes: tuple[str, ...] = ()`, `completed_codes: tuple[str, ...] = ()`, `include_recommended: bool = False`, `include_inferred: bool = False`, `active_only: bool = False` |
| `NextCoursesRequest` | `selected_courses: tuple[str, ...] = ()`, `completed_courses: tuple[str, ...] = ()`, `custom_courses: tuple[str, ...] = ()`, `basis: DiscoveryBasis = DiscoveryBasis.COMPLETED`, `mode: NextCourseMode = NextCourseMode.ALL`, `display_language: DisplayLanguage`, `include_inferred: bool = False`, `active_only: bool = True` |
| `PrerequisitesCoveredRequest` | `selected_courses: tuple[str, ...] = ()`, `completed_courses: tuple[str, ...] = ()`, `basis: PrerequisiteCalculationBasis = PrerequisiteCalculationBasis.COMPLETED`, `mode: NextCourseMode = NextCourseMode.ALL`, `include_inferred: bool = False`, `active_only: bool = True` |
| `RecommendationsRequest` | `selected_courses: tuple[str, ...] = ()`, `completed_courses: tuple[str, ...] = ()`, `custom_courses: tuple[str, ...] = ()`, `basis: DiscoveryBasis = DiscoveryBasis.COMPLETED`, `display_language: DisplayLanguage`, `active_only: bool = True` |
| `RecommendedModulesRequest` | Same fields and defaults as `RecommendationsRequest` |
| `StudyStructureRequest` | `root_group_ids: tuple[str, ...]`, `module_versions: dict[str, str] = {}`, `allow_unavailable: bool = False` |
| `CourseSummariesRequest` | `identifiers: tuple[str, ...] = ()` |
| `FeaturesRequest` | No fields, so the empty object is the whole body |
| `FeedbackUploadRequest` | `field_id: StrictStr`, `filename: StrictStr`, `content_base64: StrictStr`, all excluded from the rendered form |
| `FeedbackSubmissionRequest` | `answers: dict[str, StrictStr \| None]`, `attachments: tuple[FeedbackUploadRequest, ...]`, `public_issue: StrictBool`, all required and excluded from the rendered form |

`DisplayLanguage` is `Literal["fi", "en"]` in `src/course_explorer/search/lookup.py`. A `None` score override leaves the command to use the configured threshold. The discovery request models type `basis` as `DiscoveryBasis`, which holds `completed`, `selected` and `custom`, and the coverage request keeps `PrerequisiteCalculationBasis`, which holds `completed` and `selected`. An unsupported value of either enum is refused as an invalid request.

`SearchRequest.include_inactive` and `ModuleSearchRequest.include_inactive` take their defaults from `INCLUDE_INACTIVE_DEFAULT`, and the `active_only` field of `NextCoursesRequest`, `PrerequisitesCoveredRequest`, `RecommendationsRequest` and `RecommendedModulesRequest` takes its default from `ACTIVE_ONLY_DEFAULT`, both in `src/course_explorer_web/serving.py`. The classifier reads the same two values, so the request model and the admission pricing share one default.

### The input bounds

`BoundedRequest` in `src/course_explorer_web/request_limits.py` is the base of every catalogue request model except `CatalogueRequest` and `FeaturesRequest`. Its after-validator reads the supervisor's `WebSettings` through `preloaded_serving_settings()` and refuses an input past a configured bound, so one validated configuration owns every count and length. Four keys of `config/web.toml` set them.

| Key | Field it bounds |
|---|---|
| `WEB_REQUEST_MAX_COURSE_ITEMS` | The identities in one course list, and the entries of one `module_versions` map |
| `WEB_REQUEST_MAX_IDENTIFIER_LENGTH` | Characters of one identity, official code, map key or module-version value |
| `WEB_REQUEST_MAX_QUERY_LENGTH` | Characters of one search query text |
| `WEB_REQUEST_BODY_MAX_BYTES` | Bytes of one request body the front router reads |

[Configuration](/docs/backend/configuration.md#subsystem-keys) states the configured values.

`WEB_REQUEST_MAX_COURSE_ITEMS` counts each declared course list of a model, so a request with three lists may carry that many identities in each. The three discovery models declare three course lists and the coverage model declares two. The model declares its list fields, its single-identifier fields, its identifier maps and its query text, and the one validator checks each declared field with its own rule. A `BoundedRequest` subclass with no declaration is checked by no bound.

The example body bound is set above the worst case inside the per-input bounds, so the model bounds decide first for the requests the app sends. The front router enforces only the byte bound and refuses a larger body with status 413.

A bound produces one of two answers at two different layers.

- A body that exceeds `WEB_REQUEST_BODY_MAX_BYTES` is refused by the front router, before any worker process or admission decision, with status 413 and the fixed body `{"detail": "Request body refused"}`. A client that disconnects inside that bounded read answers 400.
- An input over its count or length bound raises inside the request model's validator, so the request reaches the route as an invalid request and answers status 422 with the fixed body `{"detail": "Invalid request"}`.

The validator raises `request_limits.py`'s own message for the crossed bound. That message is carried inside the `ValidationError` the request model raises, and the invalid-request handler answers the fixed body without echoing any validator text.

The graph route reads the drawing limit and the compile limit from the preloaded web settings and the allocation limit from the preloaded search settings. All three therefore come from the values the supervisor resolved before it forked the workers.

Every other route that applies a site switch reads the same preloaded bundle. A change to one of these settings reaches the server after the launcher starts the process again:

- `PREREQUISITE_GRAPH_MAX_ELEMENTS`, `PREREQUISITE_GRAPH_MAX_COMPILED_PIECES`, `WEB_EMBEDDINGS_ENABLED`, `WEB_INFERENCE_ENABLED` or `WEB_PREREQUISITES_ENABLED` in `config/web.toml`
- `PREREQUISITE_PATH_MAX_COMPACT_NODES` or `ASSUMED_COURSE_CREDITS` in `config/search.toml`
- one of the four `WEB_REQUEST_*` keys

## Reports and error handlers

Each dataset handler returns `dataset_report_response(report, envelope)` from `src/course_explorer_web/reports.py`. The serializer writes the command report in JSON mode and appends the keys of the envelope the handler passes.

`DatasetEnvelope` in `src/course_explorer/serving_artifacts.py` holds the top-level `dataset_identity` of the connection the handler resolved. The graph route passes `PrerequisiteEnvelope`, which adds `max_compact_nodes` and `assumed_course_credits`, because both belong to the served site's policy rather than to the machine report. No machine report acquires a serving identity, and no connection or receipt field leaves the server.

`create_app` registers two handlers:

- `command_error` for `ValueError`. It re-raises when the exception is a `pydantic.ValidationError` and otherwise returns status 422 with `{"detail": str(exc)}`.
- `invalid_request` for `fastapi.exceptions.RequestValidationError`. It returns status 422 with the fixed `{"detail": "Invalid request"}` and echoes nothing from the body. The two feedback paths add `Cache-Control: no-store` to that answer, and every other route returns that same answer.

A `ValidationError` raised inside a command, and any other exception, are left to the server's default failure response, which carries status 500 and no report.

## Frontend registration

`register_frontend(application, *, dist_directory)` in `src/course_explorer_web/frontend.py` adds the document routes, the two discovery files and one mounted asset directory:

- `add_api_route` with `methods=["GET", "HEAD"]` and `include_in_schema=False` for every entry of `serving.SHELL_DOCUMENTS` (`/`, `/docs`, `/feedback`, `/scan`) and for `/docs/{page_id}`. Each returns its built file as `text/html` with `Cache-Control: no-cache`: `/` serves `index.html`, `/docs` serves `documents/docs/home.html`, and the feedback and scanner addresses serve their `documents/` files.
- The page route serves `documents/docs/<page_id>.html` only for an id that the manifest `dist/pages.json` lists and that is not `home`, and answers 404 otherwise. The `Documents` helper reads the manifest on the first request that needs it and keeps it for the process, so construction and import open no file. A missing or invalid manifest raises with the build guidance and answers 500.
- `/robots.txt` answers `text/plain` with the crawler rules and the sitemap address, and `/sitemap.xml` answers `application/xml` with the home address and one address per manifest page. Both derive the site address from `preloaded_serving_settings()` and the page list from the manifest, and both answer `GET` and `HEAD`.
- `mount("/assets", ImmutableAssetFiles(directory=dist_directory / "assets", check_dir=False), name="frontend-assets")`, which serves the build's asset directory and does not require it to exist at construction.

`ImmutableAssetFiles` overrides `file_response`. Every answer carries `Cache-Control: public, max-age=31536000, immutable`, because a build asset name contains its content hash.

An `Accept-Encoding` that admits `br` or `gzip` receives the file of the same name with that suffix when the build wrote one, with the plain file's content type, `Content-Encoding` and `Vary: Accept-Encoding`. A request that admits neither, and an asset whose variant is absent, receives the plain file.

The build writes a `.br` and a `.gz` variant beside every `.js`, `.mjs`, `.css`, `.html`, `.json` and `.svg` file through `web/tools/compress.mjs`, which covers the PDF.js worker module. `GZipMiddleware` leaves a response that already carries `Content-Encoding` alone.

`accepts_encoding` in `src/course_explorer_web/accept_encoding.py` decides the route-level precompressed choices: an asset variant and the three catalogue bodies answer an encoding only when the request admits it with a positive weight, and a malformed weight makes that coding unacceptable. `GZipMiddleware` compresses every other response of at least 500 bytes by its own rule, which tests the header for the coding's name alone, so a request that sets gzip to zero weight receives the middleware's compressed plain catalogue body.

No catch-all route is registered, so an unknown path returns 404 rather than a document.

`create_app` passes `frontend_directory or Path(__file__).resolve().parents[2] / "web" / "dist"`, so the default is the checkout's built browser application. The `frontend_directory` keyword is the test seam for a built tree under a temporary path.

## Extending the surface and its tests

To add a read:

1. Add a module under `src/course_explorer_web/routes/` with one closed request model and one handler that resolves the serving dataset, delegates once with its connection and returns `dataset_report_response(report, DatasetEnvelope(dataset_identity=serving.identity))`, then adds the route and its models to the contract list and regenerates the browser types.
2. Add the router to the tuple in `create_app`.
3. Add the path to the fixed route-set assertion in `tests/web/test_boundary.py`.
4. Keep the business behavior in the owning command module rather than in the route.

The reverse holds for a behavior change: the search, comparison, prerequisite, discovery, and structure commands own their rules, and the route module owns only the request shape. The two feedback paths sit outside `serving.Route`, the classifier and the catalogue admission budgets. Their site, size and hourly policy lives in the front router alone.

| Test file | Covers |
|---|---|
| `tests/web/test_boundary.py` | The exact route set, the fixed API methods including the feedback definition and submission, the document routes with `GET` and `HEAD`, `/docs/{page_id}`, `/robots.txt`, `/sitemap.xml`, the `/assets` mount, and a subprocess import check that loads none of the administration, translation, ingestion-command, and embedding-command modules. |
| `tests/web/test_frontend.py` | The document, discovery and asset answers, and the absence of an unknown-path fallback. |
| `tests/web/test_feature_switches.py` | The feature switches, the serving identity and the retained state each route reads. |
| `tests/web/test_api.py` | The `course-summaries` route over a real normalized test catalogue, including the order of the input identities, a repeated identity, and the exact report JSON. |
| `tests/web/test_request_bounds.py` | `test_feature_routes_refuse_inputs_over_the_configured_bounds`: `POST /api/course-summaries` answers 422 for an identifier list one entry over `WEB_REQUEST_MAX_COURSE_ITEMS` and for one identifier one character over `WEB_REQUEST_MAX_IDENTIFIER_LENGTH`, and `POST /api/search` answers 422 for a query one character over `WEB_REQUEST_MAX_QUERY_LENGTH`. |
| `tests/web/test_router.py` | `test_router_refuses_an_oversized_body_without_forwarding`: a body one byte over `WEB_REQUEST_BODY_MAX_BYTES` answers 413 with the fixed detail before any worker process is called. |
| `tests/search/test_lookup_commands.py` | The catalogue command's official catalogue projection, the no-argument catalogue adapter, and the empty summary shortcut. |

`tests/web/test_frontend.py` checks each document address returning its own built file with `Cache-Control: no-cache` and the same answer to `HEAD`. It checks an unknown page id answering 404, `robots.txt` naming the sitemap, and the sitemap listing the home address and the manifest pages at the configured origin. It checks one built asset with immutable caching and its `.gz` and `.br` variants, and the absence of a source-file route and of an unknown-path fallback.

`tests/web/test_feature_switches.py` checks:

- the 403 refusal of the embedding reads on a site with embeddings off
- the 403 refusal of the graph, next-course and prerequisite coverage reads on a site with prerequisites off
- the catalogue answer from the opened set whose embedding reads are absent
- one delegate for each switch-affected read with the site's switch applied to the requested value
- `test_graph_read_marks_the_root_id_and_its_official_code_for_measurement` for the graph read marked under the root's canonical identity or exact official code and not under another spelling
- `test_refused_compile_answers_typed_and_is_measured_like_a_graph` for the typed 422 compile refusal and the same two measured spellings
- one serving identity reported by every cached read for the resolved raw or selected database
- the bodies of `/api/catalogue/filters` and `/api/plan-keys` with their filter options or key bytes and the identity
- the preloaded lookup projection and preloaded module reads on the routes that read them
- the recommendation without database settings, a session factory, embedding settings or an embedding configuration hash
- the next-courses report cache shared with the coverage read
- the study-structure academic year and fragment store
