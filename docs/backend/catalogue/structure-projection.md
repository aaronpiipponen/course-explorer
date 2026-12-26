# Structure projection

The structure of studies service projects selected official module versions into container summaries, shared course summaries, and their typed rule trees.

## The read seam

`CurriculumStructureRead` in `src/course_explorer/curriculum.py` is the protocol the service depends on:

- `get_modules(group_ids)` returns the identical full `CatalogueModule` DTOs `list_modules` builds, with their sorted versions.
- `get_course_summaries(group_ids)` returns the shared official `CourseSummary` for the requested canonical courses, omits an unknown or unrepresented identity, and applies no activity filter.

`CurriculumRepository` in `src/course_explorer/curriculum_repository.py` implements both. `CatalogueModule` holds `group_id` and its `versions`. `CatalogueModuleVersion` adds `source_hash`, `target_credits_min`, `target_credits_max`, the nullable `document_state`, and the nullable `rule`, and it inherits the identity, names, validity bounds, and `curriculum_periods` memberships.

## The service contract

`StudyStructureService(curriculum, *, academic_year_start, current_academic_year_start=None)` in `src/course_explorer/study_structure/service.py` holds the batch read. `academic_year_start` is the year version selection uses, and `current_academic_year_start` defaults to it and is the year the module row's year tag compares against.

`read_many(root_group_ids, *, allow_unavailable=False, module_versions=None, fragment_store=None)`:

1. Deduplicates the roots in caller order and normalizes `module_versions` once to a mapping, returning an empty `StudyStructureBatch` before any repository read when the request is empty.
2. Reads every requested module once through `get_modules(tuple_of_roots)`, seeding one `module_map` for the whole call.
3. Projects each root through `_project_root` over one shared `course_summaries` map, so a course card loaded for one root is not read again for another.
4. Collects a `StudyStructureRootUnavailable` identity in `unavailable_root_group_ids` only when `allow_unavailable` is true, and an ambiguous root without a selection in `version_selection_required` regardless of that flag. Every other failure propagates.

`_project_root` selects the version through `_select_version(module, module_versions, academic_year_start)`. That step honors an explicit stored version and otherwise uses the module version policy at the supplied year. It raises `StudyStructureVersionSelectionRequired` when the policy returns several versions. It raises `StudyStructureRootUnavailable` when the identity is absent, the policy returns none or the selected version carries no stored rule. It then calls `_project_module` with `ancestor_group_ids=(module.group_id,)` and the year from `_root_projection_year`.

A single root goes through `run_study_structure_command` in `src/course_explorer/study_structure/commands.py`, which delegates to the batch command. Both maps are request-local and live for the one call, so the service holds no state between reads.

## Models and serialization

`StudyStructureUnresolved` is a `Literal` of the six reasons: `course_not_represented`, `module_not_found`, `no_current_version`, `ambiguous_version`, `missing_rule`, and `module_cycle`.

`StudyStructureRule` subclasses `CatalogueModuleRule`, so it inherits `node_type`, `sibling_position`, `local_id`, `require_min`, `require_max`, `all_mandatory`, `credits_min`, `credits_max`, `count_min`, `count_max`, and `referenced_group_id`. It redeclares `children` as `tuple[StudyStructureRule, ...]` and excludes the inherited `description` field from serialization. It adds `course` (a `CourseSummary` or `None`), `module` (a `StudyStructureModule` or `None`), and `unresolved`.

`StudyStructureRule.model_rebuild()` and `StudyStructureModule.model_rebuild()` resolve the mutual reference between the rule and the nested module.

`StudyStructureModule` is frozen with `extra="forbid"` and holds `module` (a `ModuleSummary`), `target_credits_min`, `target_credits_max`, `year_tag`, and `rule`. `year_tag` is the academic year of a version that does not hold the current academic year, from `module_version_year_tag`, and it is `None` when the version holds it.

`StudyStructureReport` in `src/course_explorer/study_structure/commands.py` is frozen with `extra="forbid"` and holds `academic_year_start` and `root`. `StudyStructuresReport` holds `academic_year_start`, `roots`, `unavailable_root_group_ids`, `version_selection_required` and `member_group_ids`. `StudyStructureBatch` in the service holds the roots, both root settlements and the same member map.

The member map holds each projected root's sorted distinct member course identities, keyed by the root's canonical group identity.

A projected rule carries the official node identity, so `model_dump_json` of a rule reproduces the source node's fields with the projected `children`, `course`, `module`, and `unresolved` values and without `description`. A `Decimal` bound serializes as a fixed-point JSON string, so `target_credits_min` of 180 reads `"180"` and `credits_min` of 5 reads `"5"`.

## Version selection

`_select_version(module, module_versions, academic_year_start)` picks the version of one module for one academic year, and the service reports the failure reason when none is selected.

1. An explicit selection returns the stored version of that group with the selected `source_version_id`. It raises `ValueError` when the group stores no version with that identity.
2. With no entry in the selection map, it calls `module_version_selection(module.versions, academic_year_start=...)` from `src/course_explorer/curriculum.py`.
3. The policy returns every exact academic-year candidate or, only when none exists, membership-free versions whose validity bounds contain the requested year. A bound that is `None` leaves that side open, so a version with neither bound is a policy version for every academic year.
4. When that set is empty, it returns the one version from `module_version_fallback`: the earliest later version, otherwise the latest earlier version, with the greatest `source_version_id` breaking a same-year tie.
5. An empty selection returns `no_current_version`, and several policy versions return `ambiguous_version`. A selected version with no stored rule is refused by the caller.

`_root_projection_year(module, version, module_versions)` returns the year the nested children of one module resolve at. A group with no explicit selection uses the service's academic year.

A group with an explicit selection builds a candidate year universe: every version's curriculum-period years and validity-bound years, together with the service's academic year. It resolves each version's years through `module_version_years`, then returns `module_projection_year` of the selected version's years relative to the service's academic year. A selected version with no year in that universe resolves at the service's academic year.

The prerequisite graph compiler does not use this helper. It selects the module version in one call: an exact period membership first, then a validity-bound match, then the same fallback order, the earliest later ordering year or otherwise the latest earlier one. When it falls back, it records a `module_version_fallback` diagnostic naming the requested year and the selected version.

`tests/study_structure/test_study_structure.py::test_structure_preserves_official_containers_rules_and_courses` covers the policy over its `exact_year`, `validity` and `ambiguous_year` scenarios. `tests/study_structure/test_study_structure.py::test_explicit_selection_accepts_any_stored_version` covers an explicit older stored version, an identity the group does not store, and a stored version with no rule.

## Traversal, course fetching, and cycle detection

`_project_module(module, version, *, ancestor_group_ids, course_summaries, module_map, module_versions, academic_year_start)` builds the container and walks the rule tree:

- `_iter_rule_nodes(rule)` yields the nodes of one rule tree in order, starting with its root. `_prefetch_modules` collects the `referenced_group_id` of every `COURSE_UNIT_RULE` it yields and skips a null reference, and it adds the reference of a `MODULE_RULE` to its pending set instead of walking into that module here.
- `_prefetch_modules` follows the selected versions' rule trees, including module-rule references, to a fixed point and collects every direct course reference. It tracks `(group_id, year)` pairs, so a module reachable at two years uses the version selected for each year. An explicitly selected module passes `_root_projection_year` to its nested references, and an unselected module passes the year it was reached with.
- `_prefetch_modules` then reads every reachable module once in batches. It reads every collected course summary once through `get_course_summaries`, in batches of 1000 when needed, and passes the completed map into the projection. A course the read omits is absent from the map, which the projection reports as `course_not_represented`.
- `_project_rule(rule, ...)` copies the official fields with `rule.model_dump(exclude={"children", "description"})` and then resolves the one reference the node carries. A `COURSE_UNIT_RULE` takes its summary from the map. A `MODULE_RULE` takes a nested module. Every other node rebuilds its `children` in order.

`_resolve_nested_module(rule, *, ancestor_group_ids, course_summaries, module_map, module_versions, academic_year_start)` classifies a module reference:

- A null reference is `module_not_found`.
- A reference already in `ancestor_group_ids` is `module_cycle`, so the walk stops at the repeated module.
- The prefetched `module_map` lookup reads the referenced module, which holds `None` for an identity the catalogue does not hold, and reports a missing module as `module_not_found`.
- The referenced module's version selection runs `_select_version` at the supplied year, and an absent selection whose group has several policy versions keeps the typed reason on the node.
- A selected version with no rule is `missing_rule`.
- Otherwise the module is projected with the reference appended to `ancestor_group_ids`, at `_root_projection_year` for an explicit selection and at the supplied year otherwise.

Cycle detection reads the ancestor path alone, so the same module referenced in two separate branches is projected in both, and a reference that closes a loop over its own ancestors is reported once at the closing node.

## Study fragments

The serving-artifact build writes one fragment file for the serving database and academic year, holding a version entry per module version and a group entry per module group.

- The build computes the module year universe and gives each version that holds a universe year its own year through `module_projection_year`. It groups the versions by that year, so each year is projected through one service at that year.
- A version that holds no universe year gets no entry, no member list and no vector.
- A version that is its group's only candidate at its year is read with its group. A version whose group has several candidates then is read with an explicit selection.
- A version's entry holds its projected root payload and its member list, or an unavailable marker when the version has no projected root.

Each group entry answers a read at the build year that names no explicit version, using `module_version_selection`.

| Policy result | Group entry |
|---|---|
| One selected version that has a projected entry | The root of that version |
| One selected version that has no projected entry | No entry |
| Several versions | A selection marker |
| No version | An unavailable marker |

A group the file does not hold returns `None`, so the service reads it live. The serving build passes the build year as `current_academic_year_start`, so a projected module in a fragment carries the same year tag as a live read.

The build records the group and version counts, the projectable, unavailable and selection-required counts, the largest member set, the file size and the build cost.

A web read passes `cache.artifacts.study_fragments`, and the service answers a root the file holds, including an explicit version stored for it and a group that needs a version selection. These cases use the batched read path instead:

- an unavailable root or explicit version, when the caller does not accept unavailable roots
- a group the file does not hold
- an explicit version the file does not hold or that belongs to another group
- a selection naming a group outside the requested roots

A missing fragment file raises at artifact open and names `scripts/admin.py serving-artifacts`.

When the batched path projects an explicitly selected historical root or nested version, it resolves that version's unpinned nested children at `_root_projection_year`. That year is derived from the selected module's own curriculum-period years, validity-bound years and the service's academic year. Nested modules without a selection inherit the year they are reached at.

The fragment build instead derives each version's year from the universe of every module's curriculum-period years and the build year through `module_year_universe`. The two years coincide for versions whose year comes from curriculum-period membership, and can differ for a membership-free version.

The build also returns the member courses of every projected version. `module_member_group_ids` in `src/course_explorer/study_structure/members.py` is the one member walk. It lists the sorted distinct courses of one projected version, including those of resolved nested modules at any depth. Unresolved references and any-course or any-module rules add none.

The batched service fills the batch's member map with that walk. The fragment build stores each list beside its payload, and `ModuleMemberSets` carries them in one flat array with offsets keyed by version. The fragment payload format version is 4, and the fragment read answers the stored member list without walking the tree.

## Failure boundaries

Four root outcomes belong to one root alone, and each is a `ValueError`:

| Condition | Message content |
|---|---|
| The root identity is unknown | `unknown module <identity> for academic year <year>` |
| The root has no version | `module <identity> has no unique policy version for academic year <year>: <reason>` |
| The root has several policy versions and no explicit selection | `module <identity> has several policy versions for academic year <year> and no explicit selection` |
| The selected root version has no rule | `module <identity> version <source_version_id> has no stored rule` |

A batch settles each root's own identity, missing-version and selection-required outcome separately. `allow_unavailable` decides whether a root it cannot provide is listed as unavailable or aborts the batch. An explicit selection that names no stored version of its group is neither of those: it raises `ValueError` from the version-selection step, so the whole batch aborts even when unavailable roots are allowed.

Every further failure is data, except an explicit identity the group does not store, which propagates as a `ValueError` even when unavailable roots are collected. A nested module reference, a nested version selection, and a nested rule lookup all resolve to a typed reason on the node. A course reference without a summary resolves to `course_not_represented`. An unresolved node keeps its official fields, so a reader sees the rule and its reason together.

## The command and the CLI

`run_study_structures_command(root_group_ids, *, allow_unavailable=False, module_versions=None, fragment_store=None, database_settings=None, academic_year_start=None, session_factory=None)` in `src/course_explorer/study_structure/commands.py` rejects a blank root with `ValueError` before any settings load. A supplied academic year is used as given. Otherwise the command reads `load_normalization_settings().current_academic_year_start` once.

It resolves one database connection, constructs the service over `CurriculumRepository`, calls `read_many` once with the selection map and the supplied fragment store, and returns the report including `version_selection_required`.

A supplied session factory is used as the session factory and is never disposed here, so its owner disposes the engine. `run_study_structure_command(root_group_id, *, module_versions=None)` delegates to the batch and raises `StudyStructureVersionSelectionRequired` when its sole root needs a selection instead of indexing an empty roots tuple.

`scripts/study_structure.py` takes one positional `root_group_id`, repeatable `--module-version GROUP_ID=VERSION_ID` selections and prints `report.model_dump_json()` as one line. It rejects a duplicate group argument. `POST /api/study-structure` accepts `root_group_ids`, `module_versions` and `allow_unavailable` and returns the batch report with the serving dataset identity.

## Tests

| File | Covers |
|---|---|
| `tests/study_structure/test_study_structure.py` | The full structure projection, selection failures, fragment file and real-store module reads, detailed below. |
| `tests/study_structure/test_study_structure_command.py` | The blank root refused before any settings load, the batch map forwarded to the service, the single-root CLI delegating one root, its repeatable selections and duplicate-group refusal, and a rejected unknown argument. |

`tests/study_structure/test_study_structure.py` covers:

- The full structure over an in-memory read for the exact-year and validity selection, every inherited official field and the child order of the whole tree, the nested module and its inactive course, the choice bounds, the credits and count ranges, the unrestricted rules, the excluded `description`, fixed-point decimal serialization, and the report round-trip
- The degree and study roots read as one batch over shared maps
- A missing nested course, a missing nested module, an ambiguous nested year, an ancestor cycle, an unknown root, and an ambiguous root in strict and allowed-unavailable modes
- An explicit root-and-nested pair selecting the exact official content, an explicit selection accepting any stored version, an identity the group does not store being refused even when unavailable roots are collected, and a stored version with no rule settling unavailable
- The fragment file built and a fragment hit reading no module or summary, an explicit stored version answered from the fragment, a selection for a group outside the requested roots reaching the service, and unavailable and version-selection markers answered without a batch read
- Each version of a several-version group projected at its own year with its own members, a period-membership historical root version resolving its unselected nested modules at the same year in a fragment read and in a live fallback, and a group entry answering the build year's version
- The largest member set reported
- The module reads built over the real store, where a version with no academic year stays outside the activity set

The behavior as the app presents it is described in [Structure of studies in the catalogue](/docs/backend/catalogue/study-structure.md).
