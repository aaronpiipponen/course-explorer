# Web API

The web API answers thirteen dataset reads, one feature read, the current feedback definition and one anonymous feedback submission.

## The fixed route set

The surface is fixed when the application is built. It holds fourteen read routes under `/api/`, the feedback definition read and submission write, one document per browser address and per configured documentation page, two discovery files and one mounted asset directory.

Ten of the thirteen dataset read routes run one dataset command each. The catalogue, filter and plan-key routes serve the current build's retained bodies without running a command. `POST /api/features` reports the site's three feature switches, the identity of the dataset it serves, its configured `instance_key` and its display label. `GET /api/feedback/definition` reports the current feedback definition, and `POST /api/feedback` hands one submission to the separate feedback application store.

No route writes authoritative catalogue or user data, starts a stage, or reaches the worker. The web server's front router, the one process that serves the site's loopback port, appends one request record to the site's own usage file. That append is the serving path's own file write. An admitted feedback submission is retained by the separate feedback application store through its owning service.

With `ADMISSION_ENABLED` true, the router also holds its admission counters and activity timestamps in its process memory, and nothing persists them. Building the application reads no configuration file, and a route reads the settings it needs when it handles a request. [System boundaries](/docs/architecture/boundaries.md) describes that separation.

Every dataset read route answers a POST request whose body is a closed JSON object. A dataset read uses POST because one request carries a query, course identities, and toggles together. A closed body states that shape exactly.

Each request model refuses a field it does not declare. The feature read declares no field, so its body is the empty object. The feedback definition read is a GET with no body. The feedback submission is a POST whose closed body carries the answers, the attachment carriers and the explicit choice.

## How a request is answered

A dataset read request is answered by one command. The route validates the body against its closed request model, resolves the serving dataset once, and calls one command once. The route returns that command's report as JSON with the serving dataset's `dataset_identity`.

A database-backed command receives the serving connection. Module search, recommendations and recommended modules receive the preloaded lookup projection and the opened artifact stores without a database connection.

The three catalogue routes are the exceptions to the command serializer. Each returns the current build's retained plain body with the identity appended, or the gzip form compressed from that body, so the bytes keep their field order without rebuilding the report. Each route chooses the gzip form only for a client that admits gzip with a positive weight, and it sends that form with `Content-Encoding: gzip` and `Vary: Accept-Encoding`. A route's plain answer carries no encoding header and no route-supplied `Vary`.

Every dataset read therefore pairs its report with the serving dataset it resolved, whether it reads the database, the preloaded projection, the opened artifact stores or a retained catalogue body. The feature read runs no command, because it projects the preloaded web and search settings, the configured university entry and the resolved dataset identity. A database-backed command reads the [Selected dataset](/docs/reference/glossary.md#administration) and returns one report. No route writes authoritative data. [Serving state](/docs/backend/interfaces/serving-state.md#the-catalogue-artifact) states the three catalogue answers.

![The dataset request flow: a browser request passes the front router, which admits it, appends a request record, and forwards it to one of the worker processes, where request validation accepts the closed request model and the route returns one dataset report from one command or a retained catalogue body. Database-backed commands read the selected dataset over a connection, and module search, recommendations and recommended modules read the preloaded projection and artifact stores without one. A unified search or module search sends its query text to the embedding service when the embedding features are enabled, shown with a dashed arrow.](/docs/diagrams/web-request-flow.svg)

The diagram follows one dataset read. The feature read answers `POST /api/features` with the site's three switches, the serving dataset identity and the configured display label.

The front router outside the route admits or refuses a catalogue POST to a fixed API path, forwards it to one worker process, and appends one record per request to the site's own usage file whatever the outcome, as [Front router](/docs/backend/interfaces/front-router.md#the-request-usage-record) describes. The record holds the request-start hour, the fixed route label, the status and the duration. The worker process runs the application that validates the body and runs the route. [Admission control](/docs/backend/interfaces/admission-control.md) describes the admission step and the heavy placement.

The unified search and the module search embed the query text at request time through the service that produced the stored vectors. A query vector and a stored vector therefore come from one model.

Each makes one query embedding request when the site serves the embedding features, unless a retained query vector answers that exact text under the running embedding configuration. Neither makes a request when `WEB_EMBEDDINGS_ENABLED` is false. A module search over a dataset with no module vector makes no request. Those two searches are the only reads that embed a query at request time.

Every other piece of data a request reads was written before the request. Ingestion writes the official courses, modules, and rules, the embedding stage writes the teaching-text chunks and their vectors, and the inference stage writes the inferred prerequisites. A comparison and a recommendation read stored vectors, and neither embeds a query. A recommendation runs no next-course calculation. [Embeddings](/docs/backend/text-and-vectors/embeddings.md) describes the stored vectors and the two hub files.

## What a request carries

A route that takes a course identity resolves it as a canonical identity first and an exact official code second. A blank input, an unknown input, and an official code held by more than one course each fail the request instead of resolving to a guess. The study-structure route takes canonical root identities and one optional exact version identity per canonical group directly, the three catalogue routes take no input, and the search route takes a text query instead.

`display_language` is the app language of the routes that render official names, and its value is `fi` or `en`. Five routes take it: search, module search, next courses, recommendations, and recommended modules. The remaining routes report official text for both languages, so they take no language input. The prerequisite coverage read carries group identities alone, so it takes none.

The selected courses and the completed courses are request inputs. The next-courses, recommendations and recommended-modules routes also take the custom basis course list, and their basis is the completed courses, every selected course or the custom list. The next-courses route takes the mode as well, and the prerequisite coverage route takes the basis of completed or selected courses and the mode. The recommendations and recommended-modules routes run no prerequisite eligibility, so neither takes a mode. The prerequisite route takes the two category toggles.

The server stores no profile and returns none, so the [browser state](/docs/reference/glossary.md#browser-app) belongs to the browser that holds it.

The graph route takes the structural subset alone: the root course, the selected and completed course sets, the **Recommended** and **Inferred** toggles, and the activity scope. The two course sets serve one purpose: to retain selected or completed inactive courses that the scope would otherwise leave out.

Graph marks, the calculation basis and the excluded courses belong to the browser. A request that carries one of them is refused as an invalid request. The browser combines them with the held solver structure when it calculates a route in a disposable browser worker.

## The routes

Each route below states what it takes and returns, and any refusal specific to it. Every dataset route also answers the shared outcomes and failure statuses in [Outcomes and failures](#outcomes-and-failures).

### `POST /api/module-search`

- **Takes** one `query` text, a `display_language` of `fi` or `en`, optional own semantic and fuzzy thresholds, and the `include_inactive` activity option.
- **Returns** one module search over one query.
  - On a site that serves semantic matching, the exact-code, substring, fuzzy-name and stored-vector methods run. Their results merge to one entry per matching module version, with each row's own years, version rank and `any_year_rank`.
  - On a site with embedding features off, the three lexical methods run. The report carries `semantic_available` false with a tier order that omits `semantic`.
  - When a query embedding request fails against the embedding service, the route answers with status 200, the exact-code, substring and fuzzy matches found, and `semantic_available` false, as [Search](/docs/backend/search-and-discovery/search.md) describes.
- **Refuses** the shared statuses.

### `POST /api/search`

- **Takes** one `query` text, a `display_language` of `fi` or `en`, optional own semantic and fuzzy thresholds, and the `include_inactive` option, which sets whether inactive courses take part.
- **Returns** one unified search over one query. On a site that serves semantic matching, all four search methods run, and their results merge to one entry per course. A site with embedding features off runs the three lexical methods, and the report carries `semantic_available` false with a tier order that omits `semantic`. A query embedding request that fails against the embedding service still answers with status 200, the exact-code, substring and fuzzy matches found, and `semantic_available` false, as [Search](/docs/backend/search-and-discovery/search.md) describes.
- **Refuses** the shared statuses.

### `POST /api/catalogue`

- **Takes** no input, because `CatalogueRequest` has no fields and the empty object is the whole body.
- **Returns** the current build's retained full official catalogue with the dataset identity appended. The catalogue is the one the browser narrows locally. It holds:
  - every represented course's canonical identity, code, FI and EN names, nullable credits and activity flag
  - every stored version of every canonical module, with its exact version identity, kind, code, FI and EN names, validity bounds, period memberships and `selected_by_policy`, the policy versions first
  - `filter_options`, the fixed filter options, for callers that read the whole report

  A course with no official minimum carries a null minimum, and the browser displays it as unknown. The report carries no official URL, course representative source identity, teaching text, description or prerequisite.
- **Refuses** the shared statuses.

### `POST /api/catalogue/filters`

- **Takes** no input.
- **Returns** the small report the Search filter panel needs: only `filter_options` plus the dataset identity. The filter options hold the build year, the course and module academic years, the four credit bounds, the credit-slider step and the module types a stored module version carries. The four credit bounds are the whole-catalogue Credits slider ends for their sides while no search has run.
- **Refuses** the shared statuses.

### `POST /api/plan-keys`

- **Takes** no input.
- **Returns** the sorted, unique five-byte FNV-1a keys of every id in the full catalogue's plan-link namespace, as one base64url string, plus the dataset identity. The browser hashes only the ids the open profile uses and binary-searches this set.
- **Refuses** the shared statuses.

### `POST /api/comparison`

- **Takes** two course identities, `course_a` and `course_b`.
- **Returns** the five comparison meters and the verdict for the two course identities.
- **Refuses** the shared statuses. With `WEB_EMBEDDINGS_ENABLED` false, it additionally refuses the request with status 403 and the fixed body `{"detail": "Feature disabled"}` before any command runs.

### `POST /api/prerequisites`

- **Takes** the structural subset alone: `target_code`, `selected_codes`, `completed_codes`, the **Recommended** and **Inferred** toggles, and the `active_only` activity scope.
- **Returns** the solver structure of one course, the identity of the dataset the read resolved, the configured solver allocation limit and the configured assumed credit value. It also returns the drawing when the configured drawing limit permits it.
  - The report carries no computed box states.
  - A refused drawing carries the solver structure and its located reasons.
  - A compiled graph whose piece count is above the configured compile limit answers the typed 422 compile refusal. It carries no solver structure, drawing or route.

  It combines the requested `include_inferred` with `WEB_INFERENCE_ENABLED`, so a request for inferred data on a site with inference off reads official data alone.
- **Refuses** the shared statuses, the compile refusal stated above, and, with `WEB_PREREQUISITES_ENABLED` false, status 403 with `{"detail": "Feature disabled"}` before any command runs.

### `POST /api/prerequisites-covered`

- **Takes** completed and selected course sets, the basis of completed or selected courses, the mode, the inference flag and the activity flag.
- **Returns** the canonical course identities that pass one prerequisite coverage mode under one basis: the next-course eligible courses, the courses whose selected representative version has no stored official prerequisite option or that have no representative, and the chosen basis. A course whose stored options resolve to no concrete course is left out. The report carries `group_ids` with its dataset identity. It combines the requested `include_inferred` with `WEB_INFERENCE_ENABLED`.
- **Refuses** the shared statuses, and, with `WEB_PREREQUISITES_ENABLED` false, status 403 with `{"detail": "Feature disabled"}` before any command runs.

### `POST /api/next-courses`

- **Takes** the completed and selected course sets, the custom basis course list, the basis, the mode, the display language, the inference flag and the activity flag.
- **Returns** the courses the chosen basis covers under the chosen mode, with their required and recommended coverage and `uses_assumed_credits` when an official credit bound used the configured assumption. The basis is the completed set, the selected set or the custom course list. It combines the requested `include_inferred` with `WEB_INFERENCE_ENABLED`.
- **Refuses** the shared statuses, and, with `WEB_PREREQUISITES_ENABLED` false, status 403 with `{"detail": "Feature disabled"}` before any command runs.

### `POST /api/recommendations`

- **Takes** the completed and selected course sets, the custom basis course list, the basis, the display language and the activity flag. It takes no mode or inferred flag, because it runs no prerequisite eligibility.
- **Returns** the courses similar to the chosen basis, ranked, with near-duplicates left out. The basis is the completed set, the selected set or the custom course list, and it is the only exclusion. Candidates come from one scan of the stored course centroids at the configured relatedness floor.
- **Refuses** the shared statuses. With `WEB_EMBEDDINGS_ENABLED` false, it additionally refuses the request with status 403 and `{"detail": "Feature disabled"}` before any command runs.

### `POST /api/recommended-modules`

- **Takes** the same fields and defaults as `RecommendationsRequest`: the completed and selected course sets, the custom basis course list, the basis, the display language and the activity flag.
- **Returns** the modules and degree programmes whose stored vectors are closest to the chosen basis. Each row is one module group, holding that group's build-year version with its type, code, names and credits, and a `relatedness` meter reading in 0 to 100. Rows are ordered by similarity and then by group id, and are cut off only by `RECOMMENDED_MODULES_MIN_SCORE`.
  - A group with no build-year version is not listed.
  - With `active_only` on, a module whose member courses are all inactive is left out.
  - The report echoes the effective minimum and the display language.

  The basis is the completed set, the selected set or the custom course list.
- **Refuses** the shared statuses. With `WEB_EMBEDDINGS_ENABLED` false, it additionally refuses the request with status 403 and `{"detail": "Feature disabled"}` before any command runs.

### `POST /api/study-structure`

- **Takes** canonical root identities in `root_group_ids`, one optional exact version identity per canonical group in `module_versions`, and `allow_unavailable`. The `module_versions` map accepts any stored version of its group.
- **Returns** the official structure of every supplied root identity over one shared read. It carries the member course identities of every projected root in `member_group_ids`, each projected root and nested module carrying `year_tag` for a version that does not hold the current academic year, the roots that could not be projected when `allow_unavailable` is true, and the roots that need an explicit version selection, reported as `version_selection_required`.
- **Refuses** the shared statuses.

### `POST /api/course-summaries`

- **Takes** a list of course identities in `identifiers`.
- **Returns** the official summary of each supplied identity, in the order supplied, with each repeated identity kept.
- **Refuses** the shared statuses for an invalid or over-bound request. As a free read it is never limited, queued or counted.

### `POST /api/features`

- **Takes** no input, because `FeaturesRequest` has no fields and the empty object is the whole body.
- **Returns** the site's three serving switches, its serving dataset identity, its configured `instance_key`, its display label, the configured university's names, its curriculum source attribution, the configured assumed course credits and the configured study-plan import script and formats, as `{"embeddings_enabled": ..., "inference_enabled": ..., "prerequisites_enabled": ..., "dataset_identity": ..., "instance_key": ..., "display_label": ..., "university_names": {...}, "source_attribution": {...}, "assumed_course_credits": "5", "study_plan_script": "sisu", "study_plan_formats": ["sisu_page", "sisu_pdf", "sisu_capture"]}`. `source_attribution` carries the fictional example attribution when the site has no Selected pointer and serves the configured bootstrap database.
- **Refuses** the shared statuses for an invalid request. As a free read it is never limited, queued or counted.

### `GET /api/feedback/definition`

- **Takes** a GET request with no body.
- **Returns** the current feedback definition with the configured `repository`, `visibility` and `max_request_bytes`. No stored submission, database address, attachment root or credential appears in it. The answer carries `Cache-Control: no-store`.
- **Refuses** nothing specific to this read.

### `POST /api/feedback`

- **Takes** one closed JSON object with three fields, as [The feedback surface](#the-feedback-surface) states.
- **Returns** the narrow committed acknowledgment of one stored feedback submission, described under [The feedback surface](#the-feedback-surface).
- **Refuses** the front router and feedback definition refusals described under [Feedback responses](#feedback-responses).

The list in `src/course_explorer_web/contract.py` names every route above with the request and report models the browser uses, and each report that carries an envelope names the envelope class that owns its appended keys. The browser's request and report types in `web/src/api/generated.ts` are generated from that list with `scripts/generate_web_types.py`.

Seven dataset routes answer the same command that one script under `scripts/` runs: module search, search, comparison, prerequisites, next courses, recommendations, and recommended modules. The catalogue, filter-options and plan-key routes serve the current build's retained artifacts and run no command, while the catalogue script adapter runs the catalogue command.

Shared command ownership does not mean identical inputs. A route combines the site's semantic, inference and prerequisites switches into the call it makes, so a site with embedding features off runs the lexical methods alone, a site with inference off reads official data alone, and a site with prerequisites off refuses the graph, next-course and prerequisite coverage reads before their commands run.

The graph route adds the drawing limit, the compile limit and the assumed course-credit policy that a script caller does not apply. The structure route answers the batch command whose single-root form is the script adapter, and the summary route resolves a whole browser selection in one request without a separate script adapter. [Command line](/docs/backend/interfaces/command-line.md) lists them.

The graph read is the browser's one prerequisite request. It compiles the solver structure for the root, so the drawing and any calculation from that structure describe the same requirement set. A refused drawing carries the solver structure and its located reasons. A refused compile carries no solver structure, drawing or route.

The graph route resolves one serving connection and passes it to the command, so the identity it reports and the structure it returns come from the same database resolution. A route is calculated in the browser from that response, and the machine route command compiles the same structure through the same command module. [Prerequisite graph](/docs/backend/prerequisites/prerequisite-graph.md) and [Minimum route](/docs/backend/prerequisites/minimum-route.md) describe the graph response and the calculation.

## The serving dataset identity

Every dataset read reports one opaque `dataset_identity` beside its report. `POST /api/features` reports it beside the three feature switches and the display label.

The identity is the canonical digest of the serving process's generation value and the Selected dataset identity. When the site has no Selected pointer and reads its configured database directly, it is the digest of the generation value and a JSON null.

The supervisor resolves the pointer once, so the identity holds for its whole lifetime. A restarted feature web server creates a fresh generation and reports another identity. A Selected pointer change reaches the site through the restart procedure that [Operations](/docs/operations/README.md#derived-files-served-data-and-the-web-restart) states. The supervisor resolves the dataset, fixes the lookup projection and creates the shared caches for its lifetime.

The identity is the freshness boundary of the browser's reads. A response carrying a different identity clears the values the browser held for the previous one, and a hit against the held identity sends no request.

The browser applies it to one memory cache of successful reads, one persistent discovery cache of next-course, course recommendation and module recommendation reports, and one persistent store of structure reports. The local narrowing boxes filter the cached catalogue, so typing sends no request.

An in-place change to served data in either database mode requires a restarted feature web server and then an uncached read or reload, because a restart notifies no idle tab. Nothing on the serving path polls, revalidates or reports the identity on a schedule.

The three switches of the site's `config/web.toml` decide which features its reads serve, and the server applies them whatever the request asks for.

With `WEB_EMBEDDINGS_ENABLED` false, comparison, recommendations and recommended modules refuse the request with status 403 and the fixed body `{"detail": "Feature disabled"}` before any command runs. A search or module search request runs without the semantic method: the command composes the three lexical methods alone and reports `semantic_available` false with a tier order that omits `semantic`.

With `WEB_INFERENCE_ENABLED` false, the prerequisite graph, the next courses and the prerequisite coverage read replace the requested `include_inferred` with the requested value combined with the site switch. A request that asks for inferred data on such a site therefore reads official data alone. The recommendations route takes no inferred flag, because it computes no prerequisite eligibility. The request, the report and the command hold the same inputs and fields, and a stored preference of the browser is untouched.

With `WEB_PREREQUISITES_ENABLED` false, the prerequisite graph, the next-course read and the prerequisite coverage read refuse the request with status 403 and the fixed body `{"detail": "Feature disabled"}` before any command runs. Recommendation and comparison stay governed by the embedding switch and the inference mask.

The browser hides the Prerequisites tab and Next courses, and it hides Discover when the embedding switch is also off. A prerequisite graph read whose compiled piece count is above `PREREQUISITE_GRAPH_MAX_COMPILED_PIECES` answers status 422 with `{"detail": "Prerequisite graph too large", "reason": "graph_too_large"}` and carries no solver structure, drawing or route. The front router records the cost of that refused build under the same two root spellings as an answered graph read.

## The feedback surface

The two feedback paths are the backend of the feedback surface. Both are anonymous and both answer with `Cache-Control: no-store`.

`GET /api/feedback/definition` reads the feedback intake settings from the preloaded serving settings bundle and loads `config/feedback-form.json` from the checkout root. It returns `{"definition": ..., "repository": ..., "visibility": ..., "max_request_bytes": ...}`. The definition file is read again when its file identity changes, and while its identity matches one remembered definition is returned.

The feedback definition carries the ordered fields, the bilingual labels, the options, the upload limits and the issue mapping. The repository and visibility are the configured destination metadata, and the body bound is the configured ceiling. The read opens no connection to the feedback application store and returns no stored submission, attachment, path or token.

`POST /api/feedback` accepts one closed JSON object with three fields. `answers` maps each current text or select field ID to its text or null. `attachments` is an array of objects carrying `field_id`, the submitted `filename` and a standard `content_base64` value, with no media type, profile or visibility field. `public_issue` is the explicit boolean publication choice.

The worker decodes each carrier as standard base64, requires the filename to be a bounded plain basename, and passes the answer mapping, the decoded uploads and the choice to the feedback service once. The feedback definition retains the only field, count, size, filename and real PNG or JPEG validation.

A committed submission answers status 201 with `{"accepted": true, "publication_state": "private" | "pending"}`. The state is derived from the submission's own committed publication choice, so `pending` states that an opt-in submission awaits its feedback publication and does not claim that an issue exists.

It is the initial acknowledgment, not the row's current publication state. A sender can advance the row to another outcome between the commit and the response, and the anonymous answer reports `private` or `pending` and carries no issue link. The answer carries no submission identity, answer text, image bytes or local path.

The front router admits the write only for the exact Host and Origin of the site's external app address, which is `WEB_APP_URL` of `config/web.toml` without its optional root slash. A missing, repeated, `null` or foreign Origin, and a missing, repeated or foreign Host, answers 403 before the body is read. Forwarded host and protocol headers are ignored.

The media type must be `application/json` with any parameters, otherwise the request answers 415. A declared `Content-Length` above `FEEDBACK_MAX_REQUEST_BYTES` answers 413 before any body byte is read, a malformed or repeated length answers 400, and a chunked body without a length is bounded by the same byte count as it streams. A disconnect inside the bounded read answers 400 and forwards nothing.

An admitted attempt charges the anonymous browser and the site in one transient rolling-hour allowance. The allowance is `FEEDBACK_BROWSER_SUBMISSIONS_PER_HOUR` per browser cookie and `FEEDBACK_SITE_SUBMISSIONS_PER_HOUR` for the whole site, 5 and 30 in the example.

The charge is taken after the site, media-type and declared-length checks and before the body is read. An invalid body, or a chunked one that grows past the bound, therefore spends it, and a declared length above the bound does not. A refusal answers 429 with `Retry-After` in whole seconds.

The allowance holds no refund, persisted history, address or fingerprint. It belongs to the front router's process memory, so a replacement router starts empty. A fresh browser cookie gets a fresh browser allowance and shares the site allowance.

Both feedback paths use the same anonymous `tce_anon` cookie as the catalogue reads, and they set it even when `ADMISSION_ENABLED` is false. A feedback request takes no light or heavy admission token and is not charged against the catalogue limits.

## Outcomes and failures

A successful dataset read returns status 200 and the command's report as JSON. `GZipMiddleware` compresses a response of at least 500 bytes that carries no `Content-Encoding`, and it decides from its own test of the `Accept-Encoding` header for the coding's name alone. A request that names gzip with a zero weight therefore receives a compressed response. The router forwards the encoded bytes and their headers. The decoded body is identical.

Several routes share these outcomes and failure answers:

| Status | When | Answer |
|---|---|---|
| 200 | A search or module search whose query embedding request fails against the embedding service | The exact-code, substring and fuzzy matches it found, with `semantic_available` false in the report |
| 403 | `WEB_EMBEDDINGS_ENABLED` is false on comparison, recommendations or recommended modules, or `WEB_PREREQUISITES_ENABLED` is false on the prerequisite graph, next courses or prerequisite coverage | `{"detail": "Feature disabled"}`, before any command runs |
| 413 | A body larger than `WEB_REQUEST_BODY_MAX_BYTES` | `{"detail": "Request body refused"}` at the front router, before any worker process runs |
| 400 | A client that disconnects inside that bounded read | Status 400 |
| 422 | A body that does not match its closed request model | `{"detail": "Invalid request"}`, and the rejected input is not echoed. The feedback paths add `Cache-Control: no-store` to that answer. |
| 422 | An input past `WEB_REQUEST_MAX_COURSE_ITEMS`, `WEB_REQUEST_MAX_IDENTIFIER_LENGTH` or `WEB_REQUEST_MAX_QUERY_LENGTH` | The same 422 as a body the model does not accept. The four keys and the fields each one bounds are listed in [Web routes](/docs/backend/interfaces/web-routes.md#the-input-bounds). |
| 422 | A body the model accepts but the command rejects, such as a blank query or identity, an unknown identity, an official code held by more than one course, or a completed course outside the selected set | The command's own message |
| 429 | A light read over its per-user limit, or a heavy read over its budget or its queue cap, when `ADMISSION_ENABLED` is true | `{"detail": "Too much traffic"}` and the `Retry-After` header |
| 500 | A validation failure raised inside a command, such as an invalid configuration value, or any other unexpected failure | Status 500 with no report. It is not reported as a caller error. |

The notice that search shows for that failure is separate from a site that serves no semantic matching, as [Search](/docs/backend/search-and-discovery/search.md) describes.

Every API read of a serving process with no generation value fails instead of reporting an identity it cannot derive.

### Admission responses

With `ADMISSION_ENABLED` true, a heavy read that finds the queue below its cap waits for a slot without a time limit, and each admitted heavy read runs on a worker process that carries no other heavy request.

With admission enabled, the front router sets the anonymous `tce_anon` cookie on every request to a catalogue `/api/` path that it admits or refuses after the body read. A body refused at `WEB_REQUEST_BODY_MAX_BYTES`, and a client that disconnects inside that bounded read, are answered before the router sets any cookie, so that refusal carries none.

The two feedback paths set the same cookie whether admission is on or off. `POST /api/features` and `POST /api/course-summaries` are free reads and are never limited, queued or counted. [Admission control](/docs/backend/interfaces/admission-control.md) states the classes, their limits and the placement, and the same page states the separate feedback allowance.

### Feedback responses

A feedback refusal from the front router is `403`, `400`, `413`, `415` or `429` with the fixed body `{"detail": "Feedback request refused"}`, `Cache-Control: no-store` and, for `429`, `Retry-After`. A refused site, media-type or declared-length check sets no cookie, and a quota or streamed-body refusal carries the established anonymous cookie.

| Status | Cause at the front router |
|---|---|
| 403 | A missing, repeated, `null` or foreign Origin, or a missing, repeated or foreign Host |
| 415 | A media type other than `application/json` with any parameters |
| 413 | A declared `Content-Length` above `FEEDBACK_MAX_REQUEST_BYTES`, or a streamed body past the same bound |
| 400 | A malformed or repeated length, or a disconnect inside the bounded read |
| 429 | The rolling-hour allowance is spent |

A decoded answer, filename or image the feedback definition refuses answers 422 with `{"detail": "Invalid feedback"}` and no-store. A failure of the feedback application store or attachment write answers 500 with `{"error": "<exception class>"}` and no-store, and no input, path or stored identity reaches the answer. A successful submission is the one 201 acknowledgment described above.

## Serving the browser app

The build writes one document per address. `/` serves the home document, `/docs` the documentation index, `/feedback` and `/scan` their own pages, and `/docs/<id>` the document of one configured documentation page. `/assets` serves the compiled assets of the build.

Every document route answers `GET` and `HEAD` with `Cache-Control: no-cache`. A page id that the build's page list does not hold answers 404, and `/docs/home` is not an address, so an unknown documentation page and every other unknown path return the ordinary not-found response rather than a document.

`/robots.txt` returns the crawler rules and names the sitemap, and `/sitemap.xml` lists the home address and one address per configured documentation page at the site address that `WEB_APP_URL` sets. Both read the settings at request time. The page list is the build's `dist/pages.json`, so no route holds a page list of its own. [Documentation wiki](/docs/frontend/documentation-wiki.md) describes the pages, and [Web routes](/docs/backend/interfaces/web-routes.md#frontend-registration) states the registration.

The routes and their request models are described in [Web routes](/docs/backend/interfaces/web-routes.md), the serving state and its retained artifact set in [Serving state](/docs/backend/interfaces/serving-state.md), the supervisor and its launcher in [Web supervisor](/docs/backend/interfaces/web-supervisor.md), and the front router's usage, feedback and admission boundaries in [Front router](/docs/backend/interfaces/front-router.md).
