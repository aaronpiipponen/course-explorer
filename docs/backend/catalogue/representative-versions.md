# Representative versions and activity

Every feature reads one representative version per course, chosen by a fixed preference from the stored versions and their curriculum-period memberships.

## One representative per course

A course is one canonical identity shared by all of its official versions. A [Course version](/docs/reference/glossary.md#courses-and-the-catalogue) is one exact official version as published for one [Curriculum period](/docs/reference/glossary.md#courses-and-the-catalogue), with its own code, names, credits, official URL, teaching text, prerequisite options, and substitution options.

Every feature reads one of those versions, the representative version, so search, comparison, prerequisites, discovery, and the structure of studies describe the same official data for a course. The selection runs on every read that needs a representative, over the versions and the period memberships the database holds.

## Choosing the representative

A version takes part through each curriculum-period membership whose academic year is at or before the current academic year. A version listed only in years after the current academic year has no eligible year, and a course whose every version is listed only after the current year has no representative.

Each version is reduced to its greatest eligible year. The candidates are then ordered in three steps.

1. A version whose greatest eligible year is the current academic year.
2. Otherwise a version whose greatest eligible year lies in the activity window, the greatest such year first.
3. Otherwise a version whose greatest eligible year is the greatest earlier year.

Two candidates that agree on the step and on the year are separated by the greater source modification ordinal, and a version with no recorded ordinal ranks below a version that has one. When the ordinals also agree, the lexicographically greatest exact source version identity is chosen.

When a course has no version with an eligible dated membership, the selection considers only its versions with no period membership at all. Those versions are ordered by the greatest source modification ordinal, with a missing ordinal below every present ordinal, and then by the lexicographically greatest exact source version identity. A version whose memberships are all after the current academic year is ineligible and never enters this fallback. The fallback keeps a course readable through its retained membership-free versions.

The selection reads the academic year and the window stored with each course, so a course's representative is chosen under the same values that decide its active state.

![The representative version of each course is chosen from its versions. Every version of the course is checked for a listing at or before the current academic year, and a version whose listings all lie after the current year takes part in neither ranking. When a version has such a listing, the candidates keep each version's greatest eligible year and are ordered by the current academic year, then the greatest year inside the activity window, then the greatest earlier year, with the final box breaking ties by the greater source modification ordinal and then the greatest exact source version identity. When no version has such a listing, the versions with no membership are ranked by ordinal and then by source version identity.](/docs/diagrams/representative-selection.svg)

## Activity and the window

An active course has at least one version listed in a curriculum period whose academic year lies inside the inclusive activity window. The window runs from the current academic year minus the window length plus one, up to and including the current academic year. A course with no version in the window is an inactive course.

`CURRENT_ACADEMIC_YEAR` sets the current academic year and `ACTIVE_ACADEMIC_YEAR_WINDOW` sets the window length, both in `config/curriculum.toml`. The example sets the window to three academic years, so a version listed in the current academic year or in either of the two before it keeps its course active.

The active state is stored with the canonical course record, together with the first and the last academic year in which any version of the course is listed, and with the year and window that were in force when that record was last written. A catalogue read takes the stored state as it stands and never recounts it.

[Normalization](/docs/backend/catalogue/ingestion.md) recomputes the active state and the listing years for every stored course after each completed import. An activity policy save recomputes them for every course of every present role dataset. Both run from the period memberships of the versions stored for that course. Normalization and the reads apply one shared window bound, so a course is active or inactive by the same rule in every place that decides it.

## Modules for an academic year

A module read takes an academic year and selects one module version from that module's versions. The catalogue, the structure of studies, the study fragments and the native prerequisite graph use the module version policy.

- The module version policy returns the versions with an exact membership in that academic year.
- When none exists, it returns membership-free versions whose own validity bounds contain the requested year. A validity bound a version does not state leaves that side open, so a version with neither bound is a policy version for every academic year.
- When the policy selects no version, `module_version_fallback` returns the earliest later version, otherwise the latest earlier one. A same-year tie goes to the greatest `source_version_id`.

One example: a module holds one version listed in academic year 2024 and one listed in academic year 2027, and a read asks for the current academic year 2026. Neither version has an exact membership in 2026, and neither is membership-free, so the policy finds no candidate. `module_version_fallback` chooses the earliest later version, the 2027 version, and the module carries the 2027 year tag.

The structure of studies projects a root from the policy's one version or from an explicit stored version.

- An explicit selection accepts any stored version of the group. An identity the group does not store is refused.
- A version with no stored rule is refused through the root-unavailable or `missing_rule` outcome.
- A group whose policy selects several versions needs a version choice. A batch read reports a root with several policy versions and no selection as `version_selection_required` instead of guessing. A module nested inside a projected tree with several policy versions and no selection is reported as an unresolved node.

The diagram follows one module version choice for an academic year, through the policy's candidates, an explicit stored selection, several policy versions that need a choice, and the fallback version with its year tag.

![One module's versions and one academic year reach either an optional explicit stored selection, which accepts any stored version, or the module version policy. The policy yields one version for the year, several policy versions that need a version choice, or no policy version and a fallback to the earliest later version or otherwise the latest earlier version, each carrying its year tag.](/docs/diagrams/module-version-policy.svg)

Module [narrowing](/docs/reference/glossary.md#courses-and-the-catalogue) filters the full official catalogue by module name and code in the browser. [Search](/docs/backend/search-and-discovery/search.md#the-full-official-catalogue) states which candidate a matched group displays, the order of the rows, and that the row carries every stored version with the policy versions first and marked `selected_by_policy`.

The [Prerequisite graph](/docs/backend/prerequisites/prerequisite-graph.md) uses the same module version policy and tags a module from another year on its box with that academic year.

## Courses without a representative

These cases decide what the catalogue holds and what a read returns.

| Case | Outcome |
|---|---|
| Every version is listed only after the current academic year | The course has no representative and is inactive. A read that returns whole courses returns it with no representative attached, and a read that returns one summary per represented course omits it. A request for the summary of the course fails loudly. |
| No version has an eligible dated membership, and at least one version has no period membership | The greatest such version by ordinal and then by source version identity is the representative. The course has a readable summary and retained results. |
| The official code is null | Normalization reports the version as excluded, and [Capture and normalization](/docs/backend/catalogue/capture-and-normalization.md#the-normalization-transaction) states what happens to the stored version, its canonical course and its source snapshot. |
| The official code is missing or blank | Normalization fails. |
| No stated credit maximum | The version keeps no maximum, and a summary of the version reports the minimum credit value only. |

The reads themselves are described in [Curriculum reads](/docs/backend/catalogue/curriculum-reads.md), and the stored course and version records are described in [Data model](/docs/backend/catalogue/data-model.md).
