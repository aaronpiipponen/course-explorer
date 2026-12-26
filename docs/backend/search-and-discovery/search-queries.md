# Search queries and merge

The search package merges the match methods into ordered course summaries from a lookup projection the caller builds: the supervisor before it forks its workers, or the search command.

## The package and its services

| Module | Symbols |
|---|---|
| `src/course_explorer/search/lookup.py` | `CourseLookupService`, `ModuleLookupService`, `DisplayLanguage`, `FuzzyCourseResult`, `FuzzyModuleResult`, `official_display_name`, `name_code_key`, `_query_code_tokens`, `_fuzzy_name_scores`, `_alphabetical_key` |
| `src/course_explorer/search/projection.py` | `normalized_text`, `CourseLookupRow`, `ModuleLookupRow`, `ModuleLookupIndex`, `LookupProjection`, `build_lookup_rows`, `build_lookup_projection`, `official_name`, `encoded_name_key` |
| `src/course_explorer/search/resolver.py` | `CourseResolver` |
| `src/course_explorer/search/tokens.py` | `LookupTokenTable`, `title_tokens`, `build_token_table` |
| `src/course_explorer/search/native_lookup.py` | `apply_token_coverage`, which loads the native fuzzy-name coverage library |
| `src/course_explorer/search/service.py` | `CourseSearchService`, `SemanticCourseScore`, `CourseSearchResult`, `SemanticSearchRead` |
| `src/course_explorer/search/unified.py` | `UnifiedCourseSearchService`, `UnifiedCourseSearchResult`, `UnifiedSearchReport`, `effective_tiers`, `order_by_tier` |
| `src/course_explorer/search/repository.py` | `SemanticSearchRepository`, which calls the installed packed scan function |
| `src/course_explorer/search/commands.py` | `run_search_command` |
| `src/course_explorer/search/module_search.py` | `ModuleSearchResult`, `ModuleSearchReport`, `ModuleSemanticSearch`, `ModuleSearchService` |
| `src/course_explorer/search/module_commands.py` | `run_module_search_command` |
| `src/course_explorer/search/lookup_commands.py` | `run_catalogue_command`, `run_course_summaries_command`, `CatalogueReport`, `CatalogueFilterOptions`, `NarrowingCourse`, `NarrowingModule`, `NarrowingModuleVersion`, `CourseSummariesReport` |
| `src/course_explorer/search/prerequisite_coverage.py` | `run_prerequisites_covered_command`, `PrerequisitesCoveredReport` |

Three services hold these dependencies:

- `UnifiedCourseSearchService` holds a `CourseSearchService` or `None` when the site serves no semantic matching, a `CourseLookupService`, and `SearchSettings`.
- `CourseSearchService` holds a `SemanticSearchRead` repository, an `EmbeddingProvider`, the opened build's catalogue hub, and `SearchSettings`.
- `CourseLookupService` holds `SearchSettings` and the required `LookupProjection`. The caller builds that projection: the supervisor before it forks the workers, or the search command.

Every result DTO is frozen and closed:

- `FuzzyCourseResult(course, score)`
- `CourseSearchResult(course, score)`
- `SemanticCourseScore(group_id, source_version_id, representative_source_hash, score)`
- `UnifiedCourseSearchResult(course, match_sources, fuzzy_score, semantic_score, academic_year_starts)`

`UnifiedSearchReport` carries the display language, the two effective thresholds, the activity scope, `semantic_available`, the effective tier order, and the merged results.

## Normalization and ordering

`normalized_text(value)` in `src/course_explorer/search/projection.py` is `unicodedata.normalize("NFKC", value).casefold().strip()`. Case, compatibility forms, and outer whitespace therefore never decide a match.

`build_lookup_rows(summaries)` retains one `CourseLookupRow(summary, code_key, name_fi_key, name_en_key)` per summary. A matcher therefore normalizes each name and code once per dataset. A row carries no position, because a matcher reaches a row through the name list its projection stores and the position array beside it.

`official_name(name_fi, name_en, display_language)` returns the [displayed summary name](/docs/reference/glossary.md#courses-and-the-catalogue) of the requested interface language. It falls back to the other display name only when the requested one is absent, so a hidden second name is never matched. `official_display_name(summary, display_language)` is the same rule over a `CourseSummary`.

`name_code_key(summary, display_name)` orders by `(display_name is None, normalized display name, normalized code, summary.group_id)`. It uses `""` where a name is absent. `_alphabetical_key` prepends `not row.summary.is_active`, and `exact_code_search` and `substring_search` both sort with it.

```text
query = normalized_text(input)
row   = CourseLookupRow(summary, code_key, name_fi_key, name_en_key)
```

`exact_code_search` splits the query with `re.split(r"[,\s]+", query.strip())`. It:

- normalizes every token into a set
- collects the canonical groups of `LookupProjection.by_code` for every token, rather than scanning the course rows
- maps those groups through `course_rows_by_group_id`
- keeps active rows only when `include_inactive` is false
- sorts with `_alphabetical_key`

A repeated or unmatched token changes nothing.

`substring_search` runs `numpy.strings.find` over the scope's `code_keys` array and its per-language `substring_name_keys` array. It masks the name result by `substring_name_present`, maps the matched positions to the scope's row tuple, and sorts with `_alphabetical_key`. A course with no displayed name holds an empty string and `False` in the presence mask, so it never matches by its name, including for an empty query. Code containment keeps its empty-query behavior.

`fuzzy_name_search` scores the projection's normalized name list for the display language. It reads that language's `name_keys` and `name_positions` under the all-courses scope, or the `active_name_keys` and `active_name_positions` pair under active only. It also reuses the projection's token table.

The method calls `_fuzzy_name_scores` once for the whole sequence. It keeps `score >= threshold`, maps each kept index back to its row through the position array, and sorts by `(not is_active, -score, normalized display name, code key, group_id)`.

The defaults are:

- cutoff: `SearchSettings.fuzzy_search_min_score`, unless the caller supplies `min_score`
- token weight: `SearchSettings.fuzzy_token_match_weight`
- tie-break weight: `SearchSettings.fuzzy_score_tie_break_weight`

The projection keeps both activity scopes. Each scope has its own arrays, so a query of either scope reads its own list and the fuzzy method maps a score back to a row without rebuilding a list.

The projection holds:

- `courses` and `active_courses`, the row tuples
- `by_group_id` and `active_by_group_id`, the represented records
- for each display language, `name_keys` with `name_positions` beside an `active_` pair
- `course_rows_by_group_id`
- the scope-aligned `code_keys` and `active_code_keys` arrays
- per-language `substring_name_keys` and `substring_name_present` arrays, with their active-only pair
- `encoded_name_keys`, grouped by display language and canonical group

`encoded_name_key(record, display_language)` writes the native ordering key record: one missing-name byte, three little-endian 32-bit length fields, and the UTF-8 bytes of the normalized displayed name, normalized code, and canonical group id.

The projection also carries `course_academic_years`, the sorted distinct curriculum-period years per canonical course. `build_lookup_projection` takes that map from `CurriculumRead.list_course_academic_years()`, and each module row carries its own years. `CourseLookupService.academic_year_starts(group_id)` returns one course's tuple, or `()`. The year universe of the module rows comes from `module_year_universe` in `src/course_explorer/curriculum.py`, and `module_version_years` maps each version to the years in which it is one of its group's candidates.

`_fuzzy_name_scores(query, names, positions, table, *, threshold, token_weight, tie_break_weight)` takes the query, the name list, the position map, the token table, and the weights. It returns one `numpy` score array of 0 to 100 values aligned with `names`, reads no database, and holds no state beyond that call. Its steps are:

1. One `process.cdist([query], names, scorer=JaroWinkler.normalized_similarity, dtype=numpy.float64)` call scores every name against the whole query, multiplied by 100 into a zero-initialized similarity array. Jaro-Winkler is symmetric and rewards a shared prefix, so a longer query does not raise a shorter, unrelated name the way a partial whole-string ratio does.
2. `title_tokens(query)` gives the query tokens. With a token and a cutoff at or below `100 * token_weight`, `native_lookup.apply_token_coverage` fills a second 0 to 100 array over the same name list. A query with no token leaves the coverage array zero, so whole-name similarity alone decides its membership. A cutoff above `100 * token_weight` leaves only a whole-name score able to reach it.
3. `table` holds one display language's token table: each title's token positions, the distinct vocabulary, and every token's code points. The projection builds one table per display language, so a query tokenizes no title. `positions` maps each score entry back to its index in the row tuple. The projection's arrays make that a direct read.
4. The native matcher computes the normalized Indel similarity of each query token against every vocabulary token. That value is the same `fuzz.ratio` score, `100 * (1 - distance / (length_a + length_b))`. It is kept only when it reaches `token_cutoff = max(0.0, len(query_tokens) * threshold / token_weight - 100 * (len(query_tokens) - 1))`.
5. A name's coverage is `token_weight * total / len(query_tokens)`, where `total` sums, over every query token, that token's best similarity against the name's tokens. The loop stops when `total` plus the best possible score for the remaining tokens falls below `required = len(query_tokens) * threshold / token_weight`. A name whose coverage cannot reach the cutoff therefore keeps a coverage of 0. The coverage array starts at zero and holds no whole-name score, so this step never depends on the similarity of step 1.
6. The stronger of the two arrays decides membership: a name is kept when `max(coverage, similarity) >= threshold`. Its score is `stronger + tie_break_weight * weaker * (100 - stronger) / 100`. The result follows from that score.
   - It stays within 0 to 100 and cannot fall below the stronger value, so the tie-break orders matches without filtering one.
   - The tie-break term grows with the weaker value, so two names whose stronger values are equal order by the weaker value, and two names that both cover the query order by their whole-name similarity.
   - Every name below the cutoff takes 0.

Jaro-Winkler times 100 and the native similarity both return a `0-100` score, so `FuzzyCourseResult.score` never mixes with the semantic scale. Token coverage reaches `100 * token_weight` at most, so a whole-name match at 100 outranks every token-only score while the weight is below 1.

`CourseSearchService.search_courses` sorts by `(not course.is_active, -score, course.group_id)`.

## The semantic read and the service

`SemanticSearchRepository.search` calls the installed packed scan function once with the hub-centered query and the build's group scope. The scope is the full group count when inactive courses take part, and the active group scope otherwise. A zero scope returns no score before any binding.

The statement joins the returned group number to the canonical representative identity, applies the threshold, and orders by canonical group and version. Its SQL is:

```sql
SELECT g.group_id, g.source_version_id, g.representative_source_hash, s.score
FROM course_embedding_search_scan(
    'course_embedding_search_blocks'::regclass,
    :centred_query,
    inner_product(CAST(:centred_query AS vector), CAST(:centred_query AS vector)),
    :group_scope
) AS s
JOIN course_embedding_search_groups AS g ON g.group_no = s.group_no
WHERE s.score >= :min_score
ORDER BY g.group_id, g.source_version_id
```

The build numbers active courses' groups before inactive ones. The active group scope is one plus the largest group number of an active course, or zero when no group's course is active.

The scan returns one row per stored group in scope. One group is one `(group_id, source_version_id, representative_source_hash)` with the greatest centered cosine of its chunks.

The scan function takes the vector dimension from the query vector it receives and checks every block payload against that dimension. A block must hold that many float32 vectors.

The artifact set reads the packed meta row for the group count and the active group scope from the group table once when it opens. `ServingSearchMeta` holds both values, so no request reads or verifies either.

A missing packed search meta row is refused at open only when the catalogue hub is nonempty. An empty hub opens a zero retained group count and a zero active group scope.

A missing hub file, a missing embedding directory, and a malformed hub each fail at open with one `ValueError` naming `scripts/admin.py serving-artifacts`. A database without the packed scan extension fails the semantic read when the scan statement runs.

`SemanticSearchRead` is the protocol of that read. It declares the query embedding, the hub, the threshold, and the activity scope. The service call and the concrete repository share one signature, so a read that needs a hub cannot be reached without one.

The embedding configuration is fixed by the `embedding-<configuration hash>` directory the opened set maps. The build writes the packed relation from the completed rows of that same configuration, so a vector of another configuration takes no part in the scan.

`CourseSearchService.search_courses` then:

1. Resolves the threshold from `min_score` or `SearchSettings.semantic_search_min_score`.
2. Embeds the query once: `provider.embed((query,))[0]`.
3. Calls the repository with the query vector, `hub`, the threshold and `include_inactive`.
4. Maps the caller-supplied `represented` records by `summary.group_id`.
5. Keeps a score only when its `source_version_id` and `representative_source_hash` equal the record's, so a score whose stored version or representative source hash differs from the record's is dropped.
6. Returns `CourseSearchResult` rows sorted by `(not is_active, -score, group_id)`.

`search_courses` requires the `represented` sequence, which is how one unified query pairs the semantic scores with the current representatives. `tests/search/test_search_service.py` proves the identity filtering, the exact-identity pairing of a supplied sequence, the configured and overridden thresholds, the active-only scope, and the absence of a result cap.

## The merge

`UnifiedCourseSearchService.search` takes the represented records from `CourseLookupService.represented_index(include_inactive=...)` once when it holds a semantic service. That method pairs its scores with the current representatives. The projection's group index answers that call without a catalogue read and with no database read.

`exact_code_search` reads its rows through the projection's `course_rows_by_group_id` map. `substring_search` reads the scope's `courses` or `active_courses` row tuple directly.

`fuzzy_name_search` takes no row set. It scores the projection's name list, name positions, and token table for the requested activity scope, so it reads no catalogue row. A site without a semantic service takes no represented index for pairing.

`UnifiedCourseSearchService.search` then calls `exact_code_search`, `substring_search`, and `fuzzy_name_search` once each. Every call receives the same query, display language, `include_inactive`, and optional score overrides.

The semantic tuple and availability start empty and false. When the service holds a semantic service, it calls `search_courses` with the same inputs inside a `try` block that catches `EmbeddingRequestError` alone:

- `EmbeddingRequestError` leaves an empty semantic tuple and `semantic_available` false.
- Every other failure propagates.
- A returned semantic tuple sets `semantic_available` true, whether or not it holds a result.

The call resolves the two effective thresholds from the supplied override or from `SearchSettings`. It returns one `UnifiedSearchReport` with the display language, the effective thresholds, the activity scope, availability, the effective tier order, and the merged results. Without a semantic service, the effective tier order is the configured `search_tier_priority` without its `semantic` member. The configured tuple itself holds the validated four members.

`_merge` registers the method tuples in a fixed sequence: exact code, substring, fuzzy name, then semantic. That sequence is the same whatever order the configured tier priority holds. The configured order decides the order of each result's sources, which source is primary, and the tier position that sorts the merged results. Registration works as follows:

- `summaries.setdefault(group_id, summary)` keeps the first summary registered for a canonical group. Every method carries the same shared `CourseSummary` for a group, so the choice of registration order does not change the merged course.
- `sources.setdefault(group_id, {})[method] = position` records the method and the entry's index in that method's own result list.
- `fuzzy_scores[group_id]` and `semantic_scores[group_id]` take the entry's score from its method.

For each merged group, `_merge` builds `tier_position = {method: index}` from `search_tier_priority`. It orders the group's sources with `tuple(sorted(group_sources, key=tier_position.__getitem__))` and takes the first one as the primary source. The sort key is `(tier_position[primary], not summary.is_active, group_sources[primary])`, and the merged list is sorted on that key.

The merged entry carries:

- `match_sources` in configured tier order
- `fuzzy_score` when the fuzzy method matched
- `semantic_score` when the semantic method matched
- `academic_year_starts` from `CourseLookupService.academic_year_starts(group_id)` for the merged group

The fuzzy and semantic scores sit in two separate optional fields, so the `0-100` and cosine scales stay apart.

A failed query embedding request leaves every `semantic_score` null, because no semantic match source exists in that report. A search without a semantic service leaves them null for the same reason. The semantic member of the configured tier order then contributes no source.

`UnifiedCourseSearchService.search` is the one owner of the report. `run_search_command` returns that same report, from inside the provider and database context when it composes them.

## Commands and validation

`run_search_command` is the one validation boundary for a unified query. It raises `ValueError` for four inputs:

- a query whose `strip()` is empty
- a display language outside `("fi", "en")`
- a semantic override outside the field's `-1` to `1` range
- a fuzzy override outside `0` to `100`

It validates before it loads any settings or opens a database context.

The override ranges are read from the model metadata rather than repeated. `_SCORE_ADAPTERS` in `src/course_explorer/search/commands.py` maps the score field names `semantic_search_min_score`, `module_semantic_search_min_score`, and `fuzzy_search_min_score` to `TypeAdapter`s built from `Annotated[float, *SearchSettings.model_fields[key].metadata]`. A change to the `Field` bounds in `SearchSettings` therefore changes the overrides both commands allow too.

`validate_search_inputs` reads the key its caller names, and `run_module_search_command` passes `module_semantic_search_min_score`. `tests/search/test_search_command.py` proves that an invalid input reaches no settings load and no I/O.

After validation, the command loads the search settings, builds the lookup service around the required projection, and creates the unified service without a semantic service. The lexical branch opens no database context, creates no engine, loads no database settings, and consumes no session factory. The `include_semantic` argument defaults to true.

Only when `include_semantic` is true does the command compose semantic matching. It then:

1. loads the database settings when the caller omits them
2. enters one database context, which either holds the supplied session factory or opens and disposes one engine
3. loads the embedding settings
4. builds the semantic repository and the semantic service
5. enters the request's one `EmbeddingProvider` through an `ExitStack` that owns the provider lifetime

A command run with `include_semantic` false therefore loads no embedding settings and builds no provider or semantic repository. It reads no stored vector and hands the unified service no semantic service.

When the provider is composed, it receives the query-local projection. `SEARCH_EMBEDDING_REQUEST_TIMEOUT_SECONDS` and `SEARCH_EMBEDDING_MAX_ATTEMPTS` replace the loaded timeout and attempt count on a `model_copy` of the validated embedding settings, so the query embedding request follows the search policy.

The serving route supplies the supervisor's one embedding client under `embedding_client`. The provider leaves that client open because its owner holds it for the process lifetime. A caller that supplies none lets the provider create and close its own client.

When the caller supplies a query-embedding cache, the provider also receives the embedding configuration identity. A cached vector therefore belongs to the running configuration, and an exact query text returns it without an HTTP request.

The semantic service receives the opened build's catalogue hub. The command takes the embedding configuration identity the caller supplies, or hashes the loaded embedding runtime settings when the caller supplies none. The hash covers the embedding model, the artifact hash, the dimension, the pooling, the normalization, and the runtime revision, so the two projected values do not enter it.

The command returns the service's report. The engine lifetime of a request holds at most one provider and one database context.

`open_cli_context` in `src/course_explorer/serving_context.py` opens one database context and engine for a script adapter's lifetime. It:

- loads the database settings and web settings
- resolves the site's embedding switch
- opens the artifact set through `ServingArtifacts.open`
- yields a context whose `projection()` builds one lookup projection from the open session factory

The `scripts/search.py` adapter therefore always opens its engine, even though the command's lexical-only branch uses no database context of its own. The adapter passes `include_semantic` true when the opened artifact set holds embedding reads, and false when it holds none, so the bare command runs every method the set allows.

When the opened set holds embedding reads, the adapter passes the catalogue hub, the packed group count, and the active group scope explicitly. The one projection serves the command's lifetime. The command owns no projection cache and reads no artifact identity per request. The administrative command and the web serving processes open the artifact set through the same module.

`run_course_summaries_command` returns an empty report for an empty input without loading anything, and a supplied projection answers its resolution without a database read.

`run_catalogue_command` reads the configured academic year once and the search settings once. It then takes one of two sources: the course rows, module identities, and course years of a supplied lookup projection, or the represented summaries, projected module identities, and course years read once inside one database lifetime.

The command maps only the narrowing fields. It selects each module's policy versions through `module_version_selection`, marks every candidate's `selected_by_policy`, and appends the remaining stored versions after the policy versions when `all_versions` is set.

It builds `CatalogueFilterOptions` from the rows, every module version, the build year, and `SearchSettings.credit_filter_step` through `_catalogue_filter_options` and `_credit_bounds`. The module years come from `module_period_years`. The module types and credit bounds cover every module version.

The catalogue report carries every represented course's canonical identity, code, FI and EN names, credits, and activity flag. It also carries every canonical module's stored versions with their exact version identity, kind, code, FI and EN names, validity bounds, curriculum-period memberships, and `selected_by_policy`, the policy versions first. It carries no official URL, course representative source identity, teaching text, description, or prerequisite, and it applies no activity filter to the module versions. A module group with no stored version is omitted.

`CatalogueFilterOptions` holds `academic_year_start`, the build year the structure pickers' module candidates were selected for. That year anchors the module **Academic year** filter's **Any** choice and the module report's **Any** ranking.

It holds `course_academic_years` and `module_academic_years`, the sorted distinct years per side. The first is restricted to the courses the catalogue serves, and the second covers every module version's period years.

It holds the four credit bounds, the lowest and highest stored credit value per side. Each is `None` when no entry on that side states one, and an upper bound falls back to the entry's own minimum. The module side covers every module version rather than the build-year candidates alone.

It holds `credit_filter_step`, the configured granularity of the Credits slider, and `module_types`, every module type a stored module version carries in the enum's declared order.

The serving-artifact build writes the filter-options object. `/api/catalogue/filters` serves the small report the Search panel reads, and the full catalogue route also carries the same object.

The four credit bounds are each side's whole-catalogue slider ends while no search has run. After a search, the slider ends are the smallest and largest credits among its results on the showing side, with every other active filter applied and the Credits filter excluded. The browser computes them from the held report because the browser also selects each module group's one displayed version.

`scripts/search.py` and `scripts/catalogue.py` are thin `argparse` adapters over those commands. The search adapter maps `--active-only` to `include_inactive=not args.active_only` and prints `report.model_dump_json()`. The catalogue adapter takes no argument and prints its report. The web API adapters `POST /api/search`, `POST /api/catalogue`, and `POST /api/course-summaries` do the same through their request models. The search route passes `include_semantic` true when `WEB_EMBEDDINGS_ENABLED` is true and false otherwise.

## Identity resolution and browser narrowing

`CourseResolver` in `src/course_explorer/search/resolver.py` is the one identity resolution. `CourseResolver(curriculum, projection=...)` accepts `None` for the curriculum when a projection is supplied. It raises `ValueError` at construction when both are absent.

`resolve_courses(identifiers)` materializes the identifiers and returns `()` for an empty input before any read. It matches an outer-trimmed exact canonical `group_id` first and an exact current official code second. It returns one `RepresentedCourseSummary` per input in caller order, so a repeated input repeats the same record.

A supplied `LookupProjection` answers both steps from its `by_group_id` and `by_code` maps. `by_group_id` holds every represented record by canonical group, and `by_code` maps one normalized current representative code to the canonical groups that carry it. Without a projection, one scoped `get_represented_summaries` read over the outer-trimmed identifiers fills `by_group_id`, and each identifier that matches a canonical group id resolves there. An all-canonical call skips the code projection entirely.

For each other identifier on the read path, the resolver makes three steps:

1. One `list_course_code_identities` read collects the `(group_id, code)` pairs of the whole catalogue.
2. A shared `normalized_text` comparison collects the candidate canonical ids.
3. A second scoped `get_represented_summaries` read loads only those candidates.

`by_normalized_code` maps each candidate's current representative code to its record, so a stored version's code is not matched on its own.

A code shared by more than one canonical course raises `ValueError` listing the canonical ids. A code that matches no represented course raises the unknown-code error. There is no fuzzy, name, substring, or multi-code matching.

Every resolver user that holds a projection passes it to `CourseResolver` and passes no curriculum read. `resolve_chosen_group_ids` accepts an optional curriculum and an optional projection and passes both through. The database fallback remains for a caller that supplies no projection.

`CourseLookupService` answers the rows, the represented index, and the fuzzy, exact-code, and substring methods from its projection. It performs no identity resolution.

`web/src/shared/course/narrowing.ts` ports that matching to the browser over the catalogue. `narrowCourses` applies the same NFKC, casefold, and trim rule through `normalizeLookup`. It also applies the displayed-name fallback and the `(not is_active, *name_code_key)` order with a code-point comparison.

A course matches when its displayed summary name or code contains the normalized query. A module candidate matches when its displayed name or code does.

`narrowModules` returns one row per canonical group that has a matching candidate. A module row tries its served candidates in order, the policy versions first. The first matching candidate supplies the displayed code and name.

Result groups are compared with degree programmes before other modules, then by the row's displayed name and code, then by canonical group identity. Neither order selects a version for the structure.

A canonical group appears as one row when any stored candidate matches. The row shows the first matching candidate's code and name. It carries every stored version of the group, the policy versions first and marked `selected_by_policy`.

The version picker of the group offers every stored version. A group with one policy version is added at once with it. The chooser opens only for several policy versions. The policy-first served order never guesses a version, and a matching sibling never narrows the group. The local filter never caps the result.

## Module search

`ModuleLookupIndex` in `src/course_explorer/search/projection.py` is the module mode of the lookup projection. It holds:

- one row per module version at any year
- the row position of each version and the positions of each code
- the normalized code and displayed name arrays
- the per-language token table
- the per-language ranking by name, code, group, and version

`rows_by_version` maps each `source_version_id` to its row.

`ModuleLookupService` in `src/course_explorer/search/lookup.py` answers exact code, substring, and fuzzy name over those arrays without a Python loop over modules. The fuzzy method passes the module token table to the same `_fuzzy_name_scores` and native token coverage entry as the course search.

The lexical methods read every stored version at any year. The semantic method compares each stored version's own vector. A module group with several versions can answer with several rows. A module has no activity flag, so every module takes part unless an inactive version is excluded. The report has no result cap.

A module row's `ModuleSummary` carries that version's official target credit range in `credits_min` and `credits_max`, each `None` when the version states none. `ModuleLookupRow` also carries `academic_years`, `version_rank`, `any_year_rank`, and `in_build_year`. `ModuleSearchResult` reports the row's own years, version rank, and **Any** rank.

`version_rank` orders the versions of a group by the newest year they hold, then by the greater `source_version_id`. A version that holds no year follows every dated version.

The `any_year_rank` orders the [module version policy](/docs/backend/catalogue/representative-versions.md#modules-for-an-academic-year)'s versions at the build year first by `version_rank`, and the remaining versions after them by `version_rank`. The browser keeps one row per module group. A stated year keeps the matching rows with the smallest `version_rank`. **Any** keeps the row with the smallest `any_year_rank`.

`ModuleSemanticSearch` and `ModuleSearchService` in `src/course_explorer/search/module_search.py` meet the query and the stored module version vectors through `compare_vectors` in `src/course_explorer/recommendations/native_scorer.py`. They merge the four methods, keyed by `source_version_id`.

`ModuleSemanticSearch` subtracts the catalogue hub from the returned query embedding with NumPy float64 arrays. It normalizes the difference through `unit_row`.

`ModuleSearchService.search` accepts `excluded_versions` and skips matching versions in that collection before the result models are built. The remaining rows keep their method-source positions and relative order. It sets `semantic_available` false with the lexical results when the query embedding request raises `EmbeddingRequestError`. A search without a semantic service omits `semantic` from the effective tier order.

`order_by_tier` and `effective_tiers` in `src/course_explorer/search/unified.py` are the one tier ordering and the one tier-order filter the course and module merges share. `enter_query_embedding_provider` in `src/course_explorer/search/commands.py` is the one composition of the query embedding provider both commands use.

`run_module_search_command` in `src/course_explorer/search/module_commands.py` validates the inputs through `validate_search_inputs` in `src/course_explorer/search/commands.py`, the same check the course command makes. It takes the precomputed `inactive_only_versions` set from the activity owner, and passes it as `excluded_versions` when `include_inactive` is false. It composes the provider, the hub, and the shared store without opening a database.

`scripts/module_search.py` builds one projection for its command lifetime and takes the inactive-only set from the CLI serving context. A stored vector for a version the projection lacks raises `ValueError`.

## The Prerequisites covered answer

`run_prerequisites_covered_command` in `src/course_explorer/search/prerequisite_coverage.py` answers the Search tab's Prerequisites covered filter. It reuses the Next courses eligibility read, and it adds the optionless and inferred-expression sets from the serving process's one `PrerequisiteCoverage` owner, so a repeated read scans no catalogue. [Next-course coverage](/docs/backend/search-and-discovery/next-course-coverage.md#the-prerequisites-covered-filter) owns which courses it returns and why.

## Tests

| File | Subject |
|---|---|
| `tests/search/test_unified_search.py` | One dispatch per method and the merge rules |
| `tests/search/test_search_service.py` | Semantic pairing, thresholds, and activity scope |
| `tests/search/test_course_lookup.py` | Lookup matching, resolver, and catalogue candidate selection |
| `tests/search/test_search_command.py` | Command composition and validation boundaries |
| `tests/search/test_module_search.py` | Module search results, ranking, and thresholds |
| `tests/search/test_lookup_commands.py` | Catalogue command and filter options |
| `tests/search/test_semantic_search_repository.py` | Packed semantic read against PostgreSQL |

`tests/search/test_unified_search.py` covers one dispatch per method with identical inputs, the one lookup-service represented access that the semantic pairing reuses, per-method source tagging with both scores kept apart, the configured tier order over activity and primary-method position, a reordered `SEARCH_TIER_PRIORITY`, the absence of a cap, the effective thresholds of the report, the partial report of a failed query embedding request with its lexical matches kept, and the propagation of every other failure from the semantic seam.

`tests/search/test_search_service.py` covers the shared summary mapping, the configured threshold, the one provider call, current-representative identity filtering, active-first order, the override and active-only forwarding, exact-identity pairing of a supplied represented sequence, and the absence of a result cap.

`tests/search/test_course_lookup.py` covers the fuzzy cutoff, the token-coverage score of a misspelled query, the whole-name score above a token-only score, the fuzzy ordering, hidden-name exclusion, the exact multi-code split through the `by_code` map and the active-only scope, substring name and code containment over the NumPy arrays and presence mask with the empty query and unnamed course, the canonical-first resolver with its order, repeats and failures, and the catalogue's strict module candidate selection.

`tests/search/test_search_command.py` covers the composition of both services in one engine lifetime, the query-local embedding projection the provider receives while the semantic service is composed with the loaded settings, the command returning the service's own report object, the single short-timeout query embedding request, the lexical-only run that reaches no database settings, session factory, database engine, embedding settings, provider or semantic repository and reports an effective tier order without semantic, and the validation that reaches no settings load.

`tests/search/test_module_search.py` covers the merged module report with one entry per matching version, its own years and version rank, the any-year rank that puts a module's build-year version before a newer one, sources in the configured tier order, the semantic score equal to the dot product of the centered unit query, the threshold override, the active-only precomputed inactive version set, and the lexical-only reports of a site without semantic matching and of a failed query embedding.

`tests/search/test_lookup_commands.py` covers the catalogue command's official catalogue projection, its filter options with the build year and slider step, its module kind, the no-argument catalogue adapter, and the empty summary request.

`tests/search/test_semantic_search_repository.py` covers opt-in PostgreSQL proofs of the exact packed read, the lifecycle and configuration scope, the active group scope before and after the packed build, the threshold, the shared descriptive store order, and the comparison command over the same data.

`tests/search/_service_support.py`, `_lookup_support.py`, and `_repository_support.py` supply the recording fakes and the catalogue builders the tests share.

## Where to change a behavior

- Adding a match method to the package: add the token to `SearchMethod` and `_SEARCH_METHODS` in `src/course_explorer/config/search.py` for the tier order, dispatch it in `UnifiedCourseSearchService.search`, and register it in `_merge`.
- The merged order: `order_by_tier` in `src/course_explorer/search/unified.py`.
- The module methods and their merge: `ModuleLookupService`, `ModuleSearchService` and `ModuleSemanticSearch`.
- The catalogue's filter options: `_catalogue_filter_options` and `_credit_bounds` in `src/course_explorer/search/lookup_commands.py`.
- The Prerequisites covered answer: `run_prerequisites_covered_command` in `src/course_explorer/search/prerequisite_coverage.py`.
- The semantic statement and its filters: `SemanticSearchRepository.search` in `src/course_explorer/search/repository.py`.
- Name or code normalization and the string methods: `normalized_text` in `src/course_explorer/search/projection.py`, `official_display_name`, and the three methods of `CourseLookupService` in `src/course_explorer/search/lookup.py`. The browser port is `normalizeLookup`, `narrowCourses` and `narrowModules` in `web/src/shared/course/`.
- Caller input rules: `run_search_command` in `src/course_explorer/search/commands.py`.
- The query embedding request policy: the two `SEARCH_EMBEDDING_*` fields of `SearchSettings` in `src/course_explorer/config/search.py` and the projection `run_search_command` builds from them.
- The optional semantic composition and the effective tier order: `run_search_command` in `src/course_explorer/search/commands.py` and `UnifiedCourseSearchService.search` in `src/course_explorer/search/unified.py`.
- The native fuzzy-name scorer and the container build that produces it: `native/lookup.cpp` and `scripts/build_native.py`. [Native libraries](/docs/architecture/native-libraries.md) states the three compiled libraries and the libraries they load.

The four methods, the tier order, and the two reads over official identity are described in [Search](/docs/backend/search-and-discovery/search.md).
