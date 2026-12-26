# Recommendation ranking

Recommendation ranking turns one basis into the ordered course and module lists through one trimmed basis vector, one scan of the stored course centroids, scoring formulas and fixed orders.

## Recommendation composition

`run_recommendations_command` in `src/course_explorer/recommendations/commands.py` is the one composition path:

1. It prepares the request through `prepare_next_course_inputs`, so validation and the basis choice come from the one discovery path. The command runs no next-course calculation.
2. It resolves the chosen basis identities through `resolve_chosen_group_ids(inputs, projection=projection)` in `src/course_explorer/next_courses/commands.py`. That function is the one basis-resolution owner that the module list also calls, and it answers from the required projection without a database read. An empty basis returns an empty report before any recommendation read.
3. It loads `SearchSettings` when the caller supplies none and requires the opened serving artifact build's hub pair. The required projection answers every identity lookup and the representative records. The command opens no database session, loads no database or instance settings, and consumes no embedding runtime settings or configuration hash.
4. It reads the basis records through `_represented_records(projection, chosen_ids, active_only=None)`, which returns the `projection.by_group_id` records of the requested canonical groups. The web route always supplies the projection. The basis records are read without an activity filter.

   Their chunks come from `shared_store.chunks_for(basis_records)`. That call returns the `TeachingTextField.CONTENT` and `TeachingTextField.OUTCOMES` entries from the artifact store without a database read. No basis chunk returns an empty report.
5. It prepares the basis with `prepare_recommendation_basis(basis_chunks, hub=hub, outcomes_hub=outcomes_hub)`. It collects the candidates with `scan_course_centroids(shared_store, basis, excluded_group_ids=chosen_ids, settings=search_settings)`. When no candidate survives, it returns an empty report.

   It resolves the candidate identities through `_represented_records(projection, ...)`. That call filters to active records when `active_only` is true, and it applies no activity filter otherwise. It builds the candidate pool with `rank_recommendation_candidates`.

   It then measures and orders the pool with `recommendations_from_candidates`. The call takes the two hub vectors, the prepared `basis`, the shared store as the source of the candidate chunk rows, and `encoded_name_keys=projection.encoded_name_keys[display_language]`.
6. It returns `RecommendationsReport(similarity_results=...)`.

`SimilarityRecommendation` holds `course`, `relatedness` (0 to 100), `score` (0 to 100), `overlap_with_basis` (0 to 100 or `None`), and `uses_derived_text`. `scripts/recommendations.py` forwards the same arguments.

`RecommendationsRequest` carries `selected_courses`, `completed_courses`, `custom_courses`, `basis`, `display_language` and `active_only`. It carries no eligibility mode or inferred option, because nothing in the read computes prerequisite eligibility.

The recommendations route follows the site switch policy in [Web API](/docs/backend/interfaces/web-api.md#the-serving-dataset-identity). With `WEB_EMBEDDINGS_ENABLED` false, it refuses the request with status 403 and the detail `Feature disabled` before the command runs. A served request returns the report with the serving dataset identity.

## The candidate scan

`scan_course_centroids(store, basis, *, excluded_group_ids, settings)` in `src/course_explorer/recommendations/service.py` returns every stored course centroid whose cosine with the trimmed basis profile reaches `settings.recommendation_min_relatedness`. It makes one call to `native_scorer.compare_vectors` over the whole centroid matrix, then drops a returned row whose group is excluded. It returns one `CentroidHit` per surviving row with the row's exact representative triple. A basis with no profile returns no candidate.

`native_scorer.compare_vectors` is the one native comparison, shared with the module lists. It normalizes nothing and returns the int32 row indices and their float64 dots in matrix row order, or in the order of a supplied `selected_rows` selection with each original matrix row index. The scan keeps the store's whole centroid matrix in one mapped array, so the read opens no database session and runs no per-course Python loop. A group that several centroids reach appears once per centroid row, and `rank_recommendation_candidates` keeps each group once.

The only exclusion is the chosen basis identities. The Next courses list keeps its own calculation and is never an input here.

## The shared descriptive chunk store

`SharedServingStore` in `src/course_explorer/embeddings/shared_store.py` maps one read-only descriptive chunk file per serving artifact build.

Its metadata holds one sorted language dictionary. Each 30-byte packed record holds its chunk identity, field, language index, origin, chunk index and character count beside the float64 vector. One module-level record dtype, `CHUNK_RECORD_DTYPE`, defines that layout for the writer and both readers.

`descriptive_rows` reads the requested records as a NumPy structured view. It converts field to `int32`, characters to `int64` and origin to `uint8` without a per-record Python loop. `chunks_for` reads the same view in stored order.

Every worker reads the mapping the supervisor inherited, so the page cache holds one copy. A descriptive read answers from the store and opens no database session. The all-field read that comparison uses keeps the database projection. The worker's first dataset read reads that mapping directly.

The store records the artifact key and the academic year it was built for. A key of another serving database or year raises `ValueError` naming the store path and the build command. Another chunk magic is refused with the same build guidance. The embedding configuration names the directory that holds the file, so a configuration whose directory is absent fails the artifact open. [Serving artifact build](/docs/backend/text-and-vectors/serving-artifact-build.md) describes the file the build writes.

## The prepared basis

`prepare_recommendation_basis(basis_chunks, *, hub, outcomes_hub)` in `src/course_explorer/recommendations/service.py` returns a `RecommendationBasis`. It holds the descriptive basis chunks, their hub-centered unit rows, the count of basis courses and the trimmed basis vector in its `profile` field.

The unit rows come from `unit_rows`, which applies `subtract_hub_rows`. That subtraction computes `matrix - hub` once and overwrites outcome rows with `matrix[outcomes_mask] - outcomes_hub`, without building a repeated-centers matrix.

Each course's rows are grouped by one stable argsort over course positions and contiguous per-course slices in first-appearance order. Each course point is the `mean(axis=0)` of its rows through `unit_row`. A basis without a descriptive chunk holds no basis vector.

The stored centroid of each represented course with a descriptive chunk is the unit mean of its hub-centered, unit-normalized content and learning-outcomes chunk vectors. The shared store's centroid metadata records every row's exact representative triple in row order (`SharedServingStore.centroid_identities`), so the scan reads each row's identity without a second index. The store belongs to one artifact family and academic year, and its files live in the family's embedding directory of the running embedding configuration, so a row can never pair with another dataset's summary.

On a site that serves the embedding features, the build writes the centroid matrix, the module version vector matrix, the descriptive chunk store and the hub pair together in the family's embedding directory. The four therefore describe the same chunk set.

Opening the artifacts reads `hub-pair.json` and the two hub files it names from that directory. The opened build supplies the hub pair, so no separately configured pair is compared. Opening also reads the packed search meta row for its group count and the active group scope from the group table once.

The store's centroid metadata records the dataset key and academic year it was built for. Opening it under another key or year is refused.

The shared store holds the chunk set its build read. A running worker holds that mapped store until the full supervisor restart. A change to the chunk set under the same representative identity and embedding configuration is not detected. The scorer applies the same floor to the candidate point it computes from the stored chunks, so the two agree while the build matches the served chunks.

The four preparation stages write the Working dataset, so they change neither the served chunk set nor that mapped store. A confirmed `datasets copy-to-selected` promotion builds a copy through the same owner, publishes it as Selected, re-creates the site container and proves the served catalogue. The site then serves that copy's vectors and centroids. [Operations](/docs/operations/README.md#derived-files-served-data-and-the-web-restart) states the promotion sequence and the restart.

## Ranking, the trimmed basis vector and the near-duplicate rule

`rank_recommendation_candidates(hits, represented)` keeps a hit only when its group identity names a supplied representative record and the hit's `(source_version_id, representative_source_hash)` equals the record's, so a centroid of a non-representative version is dropped. It returns each surviving group once, in first-seen order, and the native scorer orders that pool. No cutoff compares the percentage, so every hit that survives the identity checks and the centroid floor reaches the measurement step.

The command applies the relatedness floor to the stored course centroids before it reads candidate summaries and chunks. A hit that survives the identity checks and the centroid floor reaches the scorer. The scorer marshals the candidate chunk rows straight from the shared serving store, so each candidate is measured over its complete compatible content and learning-outcomes text rather than the centroid that matched. The measured saving of that read is recorded in [Recommendation vectorization and narrow reads](/docs/experiments/recommendations/vectorization-and-narrow-reads.md#narrow-read-results).

`recommendations_from_candidates(candidates, basis_chunks, chunk_rows, *, settings, hub, outcomes_hub, basis=None, encoded_name_keys)` passes four things to the native scorer: the prepared basis rows, the trimmed basis vector, the candidate chunk rows as float64 NumPy arrays, and both hub vectors.

`chunk_rows` is the shared serving store, which answers each candidate's chunk span and its descriptive rows without a database read. A supplied `basis` is the prepared basis the scan already used, so the scan and the scorer share one basis vector.

The required `encoded_name_keys` mapping provides each candidate's precomputed native ordering key record by canonical group. The command supplies `projection.encoded_name_keys[display_language]`.

`DESCRIPTIVE_TEACHING_TEXT_FIELDS` is `(CONTENT, OUTCOMES)`. Every basis chunk is centered and normalized by `unit_rows` from `src/course_explorer/embeddings/vector_math.py`. That applies `subtract_hub_rows` from `src/course_explorer/embeddings/hub.py`, with the outcomes hub for an outcomes chunk and the embedding hub otherwise.

Each centered basis chunk becomes one float64 row normalized to unit length. A zero-length centered row raises `ValueError`.

A basis course point is the unit mean of its chunk rows, so every chunk weights equally. This differs from the character-weighted centroid of `src/course_explorer/comparison/service.py`. The basis vector is computed from those points with matrix products.

The candidate chunks reach the scorer as their stored vectors, with their field, character count and origin. The native scorer subtracts the field's hub from each candidate chunk, normalizes the result and forms the candidate point. The marshalling and the centering of a candidate therefore happen in separate places. The relatedness and overlap values come from the native library.

The loader maps `native/libcourse_recommendation.so` built by `scripts/build_native.py`. A missing library or a mismatched format version raises one `ValueError` naming the build command. A failed native call raises `ValueError` with the library's last error message.

The native scorer accumulates each dot product as four partial sums over the float64 components, and combines them once.

The kept results sort by score descending, then raw relatedness descending, then the ordering key. The ordering key puts a named course before an unnamed one, then the normalized name, the code and the canonical group.

`score_candidates` builds one offset array and the chunk row indices in one vectorized NumPy step from candidate spans, so zero-count candidates contribute no index. `native_scorer.FORMAT_VERSION` and `native/scorer.cpp` share format version 4.

`compare_vectors` accepts an optional `selected_rows` int32 row selection. It passes its pointer and count to `course_recommendation_compare`, which validates the selection indices and loops only over the selected positions, writing each original matrix row index and score in selection order. In `course_recommendation_score`, the scorer reads `request->basis_units` directly and reuses one preallocated `mean` vector reset to zero for each candidate.

```text
point(course)      = unit(mean of the centered unit chunk rows)
initial            = unit(mean of the basis course points)
consistency(c)     = dot(point(c), initial)
kept               = points with consistency >= median(consistency over the basis courses)
basis_vector       = unit(mean of the kept points)      # a single basis course keeps its own point
relatedness        = 100 * max(0, dot(unit(mean of the candidate chunk rows), basis_vector))
```

`trimmed_mean_units` in `src/course_explorer/embeddings/vector_math.py` computes the `initial`, `consistency`, `kept` and `basis_vector` lines, and the module vectors use the same function. A single basis course keeps its own point.

The candidate's point uses the candidate's own centered descriptive chunks. A candidate with no such chunk, or a basis with no descriptive chunk at all, contributes no result.

The scorer reports the displayed percentage through `native_scorer.calibrated_relatedness`: the recommendation floor keeps its own percentage and `RECOMMENDATION_RELATEDNESS_CEILING` reads as 100. The map is monotone, so the calibration changes no order or cut. The module list maps through the same function with its own configured pair. The floor cut and the order use the raw relatedness percentage, while the near-duplicate test compares the overlap-calibrated percentage.

Coverage multiplies the candidate chunk rows by every basis chunk row in one float64 product, and each candidate chunk takes its greatest dot product against the rows of one basis course. The character weight of the chunk scales that value.

```text
per candidate chunk and per basis course:
    course_best(c)  = max(dot(basis_unit, candidate_unit) for the units of course c)
    course_covered(c) += chunk.character_count * max(0, course_best(c))
    best            = max over c of course_best(c)
    covered_sum    += chunk.character_count * max(0, best)
strongest_course   = max(overlap_percent(course_covered(c) / total_characters) over c)
whole_basis        = overlap_percent(covered_sum / total_characters)   # None when total is 0
score              = 100 * max(0, relatedness / 100 - weight * (whole_basis or 0) / 100)
```

The native scorer's own `overlap_percent` in `native/scorer.cpp` maps the configured floor to 0 and the ceiling to 100. It uses the same mapping as `overlap_percent` in `src/course_explorer/comparison/service.py`. A candidate is dropped when `relatedness` is below `recommendation_min_relatedness * 100` or when the overlap-calibrated `strongest_course` reaches `recommendation_near_duplicate_percent`. `uses_derived_text` is true when any candidate chunk or any basis descriptive chunk carries `TeachingTextOrigin.DERIVED`. The final order is `(-score, -relatedness, name_key)`.

### Configuration keys

`SearchSettings` in `src/course_explorer/config/search.py` holds the recommendation policy, read from `config/search.toml` and validated by the settings owner. [Recommendations](/docs/backend/search-and-discovery/recommendations.md#configuration-keys) lists the keys and the example values.

The near-duplicate rule and the whole-basis overlap share `comparison_overlap_floor` and `comparison_overlap_ceiling`.

## Recommended modules

`run_recommended_modules_command` in `src/course_explorer/recommendations/module_commands.py` is the one composition path of the module list:

1. It prepares the request, then resolves the three course lists in one lookup through `resolve_chosen_group_ids(inputs, projection=projection)`. It reduces them to canonical sets under the chosen basis through `resolve_discovery_group_ids` in `src/course_explorer/next_courses/commands.py`. That function is the one basis-resolution owner that the next-course and course recommendation commands also use. The command opens no database session and reads no database, instance or embedding settings.
2. It takes the stored centroid row of every basis course that has one through `SharedServingStore.centroid_rows_for_groups`, which reads the store's group-to-row map and returns the rows in the basis order. A basis course without a centroid adds no point, and a basis with no point returns an empty report.
3. It forms the basis vector with `trimmed_profile(points)` in `src/course_explorer/recommendations/service.py`, which makes the whole-segment call to `trimmed_mean_units`. The course recommendation basis calls the same helper, so one median-pruned mean serves the course recommendations and the module list.
4. It calls `native_scorer.compare_vectors(shared_store.module_vectors, basis_vector, min_score=threshold, selected_rows=build_year_rows)` once. The threshold is `RECOMMENDED_MODULES_MIN_SCORE` unless the caller supplies one. `build_year_rows` is the precomputed int32 selection of stored rows whose versions are candidates for the build year under the [module version policy](/docs/backend/catalogue/representative-versions.md#modules-for-an-academic-year), from `build_year_module_rows`. The comparison normalizes nothing, and the store's matrix rows are unit module version vectors.
5. It maps each returned row to `SharedServingStore.module_version_ids` and resolves the version through `LookupProjection.module_index.rows_by_version`. A stored vector whose version the projection lacks raises `ValueError`. Every build-year row above the threshold is considered. Each module group keeps the row with the smallest `version_rank` among its threshold-passing rows, carrying that row's own score, so an older build-year version that passes while the newest does not is listed. A group with no build-year version produces no row, as [Recommendations](/docs/backend/search-and-discovery/recommendations.md#recommended-modules) states.
6. With `active_only`, it drops each group whose kept version is in `inactive_only_versions`. `build_module_reads` in `src/course_explorer/module_reads.py` builds that set once for the supervisor and the CLI through `inactive_module_versions` in `src/course_explorer/study_structure/activity.py`.

   That owner uses `has_only_inactive_members` with the stored member list of each module version and the projection's `active_by_group_id`. It puts a version in the set only when the version has at least one member and none is active. A version with no member stays, and an older build-year version never stands in for the kept one. The scope is judged on the kept version alone. Module search uses the same precomputed set for every matched version.
7. It orders the kept rows by descending similarity, then by canonical module group id. It reports the effective minimum and the display language beside them. Each row's `relatedness` is `calibrated_relatedness(100 * clip(similarity), floor_percent=100 * RECOMMENDED_MODULES_MIN_SCORE, ceiling_percent=100 * RECOMMENDED_MODULES_SIMILARITY_CEILING)`, so the meter's scale is always the configured pair and a `min_similarity` override changes only the cut.

```text
basis point(course) = the stored unit centroid of the course
basis_vector        = trimmed_mean_units(points, arange(len(points)), [0, len(points)])[0]
similarity(module)  = dot(stored module vector, basis_vector)
cut                 = similarity >= RECOMMENDED_MODULES_MIN_SCORE
relatedness(meter)  = calibrated_relatedness(
                          100 * clip(similarity),
                          floor_percent=100 * RECOMMENDED_MODULES_MIN_SCORE,
                          ceiling_percent=100 * RECOMMENDED_MODULES_SIMILARITY_CEILING)
order               = (-similarity, module group id)
```

The read touches no chunk and no next-course report, so the whole list costs one selected matrix-vector product at every basis size. The cut is the configured minimum alone, so the list has no result cap. `RecommendedModulesReport` holds `display_language`, `min_similarity` and one `RecommendedModule` per module group with a threshold-passing build-year version. A module without a stored vector never reaches it. `RecommendedModule` holds the version's `ModuleSummary` and its `relatedness` in 0 to 100.

`POST /api/recommended-modules` takes the same three course lists and basis as the other discovery routes, a display language and an `active_only` flag. It has no mode or inference toggle. The route applies the site's embedding switch, so a site with `WEB_EMBEDDINGS_ENABLED` false answers 403 with the detail `Feature disabled` before the command runs.

The route reads the preloaded module reads from `serving_caches(serving).module_reads` and passes its `inactive_only_versions` and `build_year_rows`. It passes neither database settings nor a session factory. The route's flat cost keeps it in the light admission class at every basis.

`scripts/recommended_modules.py` builds one projection for its command lifetime. It reads the module activity set and build-year rows through `context.module_reads(projection)`. Its `--active-only` and `--all-courses` pair defaults to active only, and it prints the same report.

The structure exclusion and the **Type** choice stay in the browser, which holds the complete report. Neither a request field nor a server read carries the open profile's structure.

## Tests

| File | Covers |
|---|---|
| `tests/recommendations/test_recommendations_service.py` | Ranking by the trimmed basis vector, and the cases listed below |
| `tests/recommendations/test_recommendations_command.py` | The command's validation and empty-basis contracts with a required projection: validation refuses a blank input before any read, and an empty basis returns an empty report without database access. |
| `tests/recommendations/test_recommended_modules.py` | The trimmed basis vector over stored centroids, and the cases listed below |
| `tests/search/test_semantic_search_repository.py` | An opt-in PostgreSQL proof over a seeded chunk graph: the exact packed search score with the lifecycle, configuration, threshold and active scopes, the shared descriptive store read order, the derived-only match and obsolete-version exclusion through the service, the active group scope before and after the packed build, and the comparison command over the same data. |
| `tests/embeddings/test_shared_store.py` | The shared store opened under another dataset identity or another academic year is refused, and the packed record view serves `chunks_for` and `descriptive_rows` with row order, fields, counts, derived flags, vectors and an empty selection. |

`tests/recommendations/test_recommendations_service.py` covers:

- a course that duplicates one basis course being dropped
- the derived-text flag
- the centroid scan that keeps a stored hit above the floor and drops one below it and an excluded basis group
- the prepared basis that the scan and the scorer share
- the native scorer's retained set, order and derived flag

`tests/recommendations/test_recommended_modules.py` covers:

- the configured floor cut
- the meter between the configured floor and ceiling
- the similarity order with one row per group
- the Active only precomputed set over the stored member list
- the build-year credits
- the echoed minimum
- an empty basis that returns an empty report
- the threshold-then-rank regression that lists an older build-year version when the newest falls below the floor

The behavior as the app presents it is described in [Recommendations](/docs/backend/search-and-discovery/recommendations.md), and the Next courses list keeps its own calculation in [Next-course coverage](/docs/backend/search-and-discovery/next-course-coverage.md).
