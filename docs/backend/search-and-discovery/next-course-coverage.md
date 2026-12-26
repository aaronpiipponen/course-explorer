# Next-course coverage and eligibility

Next-course eligibility decides which courses a chosen basis prepares a student for, through the discovery reads and the direct compilation.

## Next-course composition

`run_next_courses_command` in `src/course_explorer/next_courses/commands.py` is the one composition path for a discovery request:

1. It validates the request before any settings load. A blank identity, an unknown basis, an unknown mode, and an unsupported `display_language` each raise `ValueError`. The checks normalize `basis` through `DiscoveryBasis` and `mode` through `NextCourseMode`, and check `display_language` against `DisplayLanguage`.
2. It resolves the database settings from a supplied value or through `load_database_settings`. It resolves the search settings once from a supplied value or through `load_search_settings`, and opens one `database_context`.
3. It resolves every selected, completed and custom input through the [course resolver](/docs/reference/glossary.md#search-and-comparison). The resolution matches an outer-trimmed exact canonical `group_id` first and an exact current official code second, then reduces each side to a sorted set of canonical identities.
4. When no selected input was supplied, the completed set becomes the selected set. Otherwise, a completed identity outside the selected set raises `ValueError` naming the offenders. The chosen basis selects the completed set, the selected set, or the custom set.
5. It builds `PrerequisiteGraphCompiler(native_handle=native_handle.worker_handle(database_settings))` over the process's one database fact handle. It opens the request's `CurriculumRepository`, `InferredPrerequisiteRepository` and `InferredEquivalenceRepository` as separate locals.
6. It forms the source identities and reads the candidate superset. It then compiles the candidates with `PrerequisiteGraphCompiler.compile_direct_many`.
7. It evaluates the first pass through `evaluate_next_course_outcomes`. When `include_inferred` is set, it recompiles the eligible candidates with `include_inferred=False` and passes both compilations to the result service.
8. It frees both request-local native bundles and returns `NextCoursesReport`.

The result models are frozen with `extra="forbid"`.

| Model | Holds |
|---|---|
| `NextCourseMode` | `ALL = "all"` and `AT_LEAST_ONE = "at_least_one"` |
| `DiscoveryBasis` | `COMPLETED = "completed"`, `SELECTED = "selected"` and `CUSTOM = "custom"` |
| `NextCourseResult` | `course`, `required_coverage`, `recommended_coverage`, and `depends_on_inferred` |
| `NextCoursesReport` | `selected_group_ids`, `completed_group_ids`, `custom_group_ids`, `basis`, `mode`, `display_language`, `include_inferred`, `active_only`, `results`, and `uses_assumed_credits` |

`scripts/next_courses.py` is the `argparse` adapter. It prints `report.model_dump_json()` as one line.

- `--selected`, `--completed` and `--custom` repeat.
- `--basis` takes `completed`, `selected` or `custom`, and defaults to `completed`.
- `--mode` defaults to `all`.
- `--display-language` is required.
- `--include-inferred` is a flag mapped to `include_inferred`.
- The mutually exclusive `--active-only` and `--all-courses` set `active_only`.

`POST /api/next-courses` applies the site's inference switch to `include_inferred` before it calls the command. The flag reaches the command true only when the site serves the inference features and the request asks for it. The route then returns the report with the serving dataset identity.

## Report reuse

`NextCourseReportCache` in `src/course_explorer/next_courses/report_cache.py` wraps one supervisor-owned shared byte region. The serving supervisor creates the region before it forks the workers, so every worker reads and writes the same entries. The region is bounded by `WEB_NEXT_COURSE_REPORT_CACHE_BYTES` from `config/web.toml`, and clock eviction removes stored reports and aliases when space is needed.

The region lives exactly as long as its supervisor. A restart replaces it, and an in-place change to served data reaches it only after a restart.

The canonical key is `NextCourseReportKey`. It holds the sorted canonical selected, completed and custom group id tuples, the basis, mode, display language, inference flag, activity flag, and assumed course-credit policy as a string. `NextCourseRawKey` holds the request's raw selected, completed and custom inputs with the same policy fields.

`NextCourseReportCache.get_raw` looks up the raw alias and then the canonical report. It returns `None` when either entry is absent, so the alias answers only while its canonical report is retained. A repeated request can also be answered before any input resolution.

`get` looks up the canonical key after input resolution and before candidate discovery or compilation runs. `put_raw` stores the report under the canonical key and records the raw request as its alias.

Both **All covered** and **Partly covered** use the region under separate keys because the mode is part of both keys. The Prerequisites covered command passes the same cache to `run_next_courses_command`, so it reads and writes the region. The recommendation command runs no next-course calculation and reads no region.

## Candidate reads

`CurriculumDiscoveryRead` in `src/course_explorer/curriculum.py` states the two reverse reads, and both return sorted distinct canonical `group_id` strings rather than payloads or ORM entities.

One reverse read selects the substitution sources. `CurriculumRepository.get_substitution_source_group_ids(member_group_ids)` in `src/course_explorer/curriculum_repository.py` selects a canonical course when any member of one of its stored official substitution options names a requested course.

Another selects the official prerequisite candidates. `CurriculumRepository.get_prerequisite_candidate_group_ids(source_group_ids, *, active_only)` selects a canonical course when its stored official prerequisite option names a requested course directly or names a module that can contain one. The module scope is one recursive CTE seeded from `ModuleRuleNode.node_type == ModuleRuleType.COURSE_UNIT_RULE` references and closed over `MODULE_RULE` references with `UNION`, so a cycle terminates. The `active_only` flag adds the stored activity condition.

Inferred prerequisites have their own reverse read. `InferredPrerequisiteRepository.find_candidate_group_ids(source_group_ids, *, active_only=True)` in `src/course_explorer/prerequisite/repository.py` selects canonical courses whose stored inferred expression contains any requested identity as a nested `course` leaf, through one `jsonb_path_exists` read over the stored inferred-set store. Its default active-only scope adds the stored activity condition. The all-courses scope passes `active_only=False`, which omits that condition and reaches an inactive target through its retained inferred expression.

The command's source set starts as the chosen basis. With `include_inferred` set, it adds the members of each basis course's current equivalence groups from `InferredEquivalenceRepository.read_for_members`. It adds the substitution sources of the whole set through `get_substitution_source_group_ids`.

The candidate set is the official reverse read, unioned with the inferred reverse read when inference is enabled, minus the chosen basis. The inferred reverse read applies the request's activity scope.

Both reverse reads inspect stored course versions, so they can name a course whose matching prerequisite option belongs to a version that is not the representative version. The direct compilation drops a candidate whose current representative version carries no matching option.

## Direct compilation and native evaluation

`PrerequisiteGraphCompiler.compile_direct_many(target_group_ids, *, include_inferred, active_only, retained_group_ids)` compiles each candidate's own direct options without course ancestors:

- Targets are sorted and deduplicated, and an empty request returns `()` before any read.
- The per-worker native fact loader reads the canonical courses, versions, periods, prerequisite and substitution options, modules, rule nodes, inferred sets and equivalence groups for the request closure. The handle retains the facts, so a repeated request issues no query. An unknown target raises `ValueError`, and a target whose course has no representative is omitted.
- Every compilation context enables recommended prerequisites, sets `direct_only`, carries the request's `active_only` and `include_inferred`, and carries `retained_group_ids` as the chosen basis.
- Exclusions do not change a direct compilation.
- The result is a `DirectPrerequisiteSummaryCompilation` per candidate. It pairs a frozen `PrerequisiteSolverSummary`, which holds the structure's root identity, academic year and the candidate's own course summary, with the request-local `native_bundle`.
- The native emitter writes the tagged narrow projection of each compilation: only the root identity, academic year and root course summary, never the node, fact, diagnostic or use record. Discovery reads the root identity and its own course summary from that view, so it never materializes or walks the full drawing records. The command frees each request bundle after all its evaluations, and the per-worker fact handle is held open across requests.

The drawing and prerequisite commands compile one root through `compile`. They therefore read the full structure for one target and never use the direct candidate array. Neither decoded direct form carries an outcome.

`NativeBundle.evaluate(basis, *, mode, assumed_course_credits)` in `src/course_explorer/prerequisite/native_compiler.py` computes the outcomes for a chosen basis in one native call, with one outcome per compiled structure. The assumed value in hundredths substitutes only a missing source-course minimum. Each `NativeOutcome` reports `uses_assumed_credits` when a credit-bound piece in its evaluation retained a course whose minimum credit was substituted. [Satisfaction evaluation](/docs/backend/prerequisites/satisfaction-evaluation.md) states the fold, its coverage values and the rule each mode applies.

The evaluator returns one outcome per structure in bundle order, and each outcome carries the structure it belongs to. `evaluate_next_course_outcomes` returns a frozen `NextCourseOutcomes` whose `by_group` maps each root group id to `(required, recommended)` or `None` and whose `uses_assumed_credits` ORs the native outcomes.

The native evaluator branches on the mode. Under **All covered**, it requires every category the candidate carries to be satisfied. A category the candidate does not carry is neutral. Under **Partly covered**, it requires at least one covered slot in the required or recommended category. This includes a course whose prerequisites are all covered.

Activity scope works beside the mode. A covered basis course satisfies a leaf even when the activity scope is active-only, so an inactive retained basis course satisfies the courses that depend on it. Under active-only, an inactive unretained candidate is denied by the activity scope before it can be returned. Under the all-courses scope, an inactive candidate is evaluated like an active one, so the prerequisites it retains qualify it.

Under **Partly covered**, the list holds a course when at least one slot of its required or recommended category is covered, and that includes a course whose prerequisites are all covered. Both modes read the same coverage values, so a course's coverage values and its presence in the list never disagree.

## Coverage values and the marks

A result carries a required coverage fraction and a recommended coverage fraction, each measured on its own category. A course that carries no category holds `None` for that side rather than a zero share, so a partial mandatory set and a satisfied one are told apart. [Satisfaction evaluation](/docs/backend/prerequisites/satisfaction-evaluation.md#coverage) states how the slots of a branch are counted and what each requirement kind adds.

```text
ALL          : every non-None category root is eligible
AT_LEAST_ONE : at least one covered slot in required or recommended
depends_on_inferred = official-only compilation exists and its outcome is None
```

`eligible_next_course_group_ids` returns the sorted roots whose `by_group` outcome is not `None` and consumes a supplied carrier directly. `next_courses_from_compilations` builds the results and sets `depends_on_inferred` on a result only when an official-only compilation of the same candidate is present and its entry is `None`, so a candidate that is eligible from official prerequisites alone is never marked.

The command bounds the second pass with `eligible_next_course_group_ids(first_pass, chosen, mode=..., candidate_outcomes=first_pass_outcomes)`, so the official-only compilation covers exactly the candidates that can appear. Without `include_inferred` no official-only compilation exists, every mark is `False`, and no second compile runs.

## The Prerequisites covered filter

`run_prerequisites_covered_command` in `src/course_explorer/search/prerequisite_coverage.py` answers the Search tab's Prerequisites covered filter for a chosen basis and mode. It calls `run_next_courses_command` with the same inputs, settings, report cache, search settings, projection and session factory, so the eligibility rule, the candidate reads, the compiler and the cache keep their one owner.

It then reads the two sets beside the report from one `PrerequisiteCoverage` owner. That owner belongs to the serving process's `ServingCaches`, so its reads run once per served dataset rather than once per request.

- `optionless_active` and `optionless_all` hold the canonical courses whose selected representative version has no stored official prerequisite option, including a course with no representative. They come from `CurriculumRepository.list_courses_without_official_prerequisite_options(active_only=...)`.
- `with_inferred_expression` holds the targets that carry a stored inferred expression. It comes from `InferredPrerequisiteRepository.group_ids_with_expression()`.

With `include_inferred` true, an optionless course that carries an inferred expression leaves the optionless set, so the eligibility read judges it instead.

The owner also carries the display language the discarded next-course report is ordered in, which is the university's first display fallback language. The answer holds group identities alone, so the language shapes no returned value.

The answer is the sorted `official | eligible | chosen`, where `eligible` holds the report's result identities and `chosen` holds the report's selected identities under the Selected basis and its completed identities under the Completed basis.

The three parts cover three course classes:

| Class | In the answer | Why |
|---|---|---|
| Eligible under the mode | Yes | The next-course compilation and evaluation qualify it. |
| No stored official option on the selected representative version, or no representative | Yes | It requires nothing, so it is always covered. The Next courses list leaves it out. |
| A chosen-basis course | Yes | Hiding completed or selected courses belongs to the separate **Hide completed** and **Hide selected** filters. |
| Stored options that resolve to no concrete course | No | The system cannot know whether it is covered. |

An empty chosen basis answers the optionless set alone. The report is transient, the next-course report and its cache key keep their own meaning, the imposed site switches are the route's, and the read writes nothing.

`POST /api/prerequisites-covered` applies the site's switches and returns the report with the serving dataset identity. Its request carries the course lists, the basis, the mode and the inference and activity flags, with no language input.

The route refuses with 403 when `WEB_PREREQUISITES_ENABLED` is false. It combines the request's `include_inferred` with `WEB_INFERENCE_ENABLED`, so the answer counts inferred data only when both are on. The handler passes the serving process's `PrerequisiteCoverage` owner beside the shared report cache. [Web routes](/docs/backend/interfaces/web-routes.md#the-route-modules) states the handler, and [Admission control](/docs/backend/interfaces/admission-control.md) prices the read like a next-course read.


## Tests

| File | Covers |
|---|---|
| `tests/next_courses/test_next_courses.py` | Both modes and their orders over the real direct compiler, and the edge cases listed below |
| `tests/next_courses/test_next_courses_command.py` | Input refusal before any settings or database read, the CLI defaults and toggles, report round-tripping, and an empty basis that returns an empty report. |
| `tests/next_courses/test_next_courses_repository.py` | An opt-in PostgreSQL proof over a normalized catalogue, covering the routes and cases listed below |
| `tests/next_courses/test_prerequisite_coverage.py` | The Prerequisites covered answer over a substituted next-course report and optionless and inferred reads: the union of eligible, optionless and chosen identities, the basis inclusion, the inference scope, and the empty basis. |
| `tests/next_courses/test_report_cache.py` | The shared report cache of one canonical request and its raw-alias entries, including the assumed-credit policy in the key. |

`tests/next_courses/test_next_courses.py` covers:

- required and recommended coverage with an absent category reported as `None`
- relationship-local official precedence
- free-choice and nearest-version source shapes that keep a real slot
- the omitted basis courses and slot-less candidates
- a partly covered option that qualifies only in `AT_LEAST_ONE`
- a multi-course substitution that needs every member
- a basis that satisfies direct knowledge without its ancestors
- the activity scope
- the retained inactive basis

`tests/next_courses/test_next_courses_repository.py` covers:

- current direct, recommended, module, substitution, equivalence-only, and inferred-only routes
- a stale stored version that the reverse read overselects and the compiler drops
- the all-courses scope
- an inactive candidate qualified by its retained inferred relationship
- the coverage order
- partly covered substitutions
- one persisted unknown-credit basis course that meets an official credit bound under a supplied nondefault assumption with the report flag true

The behavior as the app presents it is described in [Next courses](/docs/backend/search-and-discovery/next-courses.md).
