# Next courses

A next course is a course whose prerequisites the chosen basis covers, selected by the prerequisite mode and ordered by coverage or by name.

## What a discovery request reads

A discovery request carries the selected, completed and custom basis course sets, the chosen [basis](/docs/reference/glossary.md#prerequisites-and-routes), the [prerequisite mode](/docs/reference/glossary.md#discovery-and-the-structure-of-studies), the display language, the inference toggle and the activity scope. Each course entry is a canonical identity or an exact official code, resolved in one bulk lookup to canonical courses.

The basis is one of three lists: the completed courses, every selected course, or the custom list.

When the request names no selected course, the completed set is also the selected set, so a list of completed courses alone drives discovery. A completed course that is not selected fails the request. Only the chosen list supplies the calculation's basis courses. The other two are request context that the report echoes.

A blank identity, an unknown basis, an unknown mode, or a display language other than Finnish or English fails before any settings read and before any database read.

An empty chosen basis returns an empty report, and that request reads no candidate and compiles none.

The diagram follows one request through the stages this page describes.

![The chosen basis supplies source identities to a bounded reverse read, and each candidate is compiled to its direct prerequisite options. The prerequisite mode decides eligibility, and the eligible candidates carry their prerequisite coverage and their inferred dependence into an ordered list.](/docs/diagrams/discovery-coverage.svg)

## Report reuse

The serving supervisor keeps a report region bounded by `WEB_NEXT_COURSE_REPORT_CACHE_BYTES` in `config/web.toml`, and clock eviction removes complete reports when a report needs space. A repeated request returns the held report before candidate discovery or compilation runs, and the prerequisite coverage read uses the same region.

The region belongs to one serving supervisor. A restart replaces it, and an in-place change to served data reaches it only after a restart. [Next-course coverage](/docs/backend/search-and-discovery/next-course-coverage.md#report-reuse) describes the keys and the region.

## Candidate discovery

Candidate discovery is a bounded reverse read from the basis. The compiler decides eligibility afterwards.

The official read returns every canonical course whose stored official prerequisite option names a source course, directly or through a module that can contain one, under the request's activity scope. With the inference toggle on, the read also returns every canonical course whose stored inferred prerequisites name a source course, under the same activity scope.

The read is a superset over the stored course versions. It can therefore name a course whose matching prerequisite option belongs to a version that is not the representative version. Such a candidate is dropped when the current representative version carries no matching option.

[Next-course coverage](/docs/backend/search-and-discovery/next-course-coverage.md#candidate-reads) states the source identities, the two reverse reads, and the module and inference scoping.

## Eligibility under the mode

The prerequisite mode decides eligibility and the order of the list. The mode value in the request and the report for **Partly covered** is `at_least_one`.

| Mode | Lists a course when | Order of the list |
|---|---|---|
| **All covered** | Every enabled prerequisite category of the course is satisfied by the basis, and a category the course does not carry is neutral. | Displayed summary name, then official code, then canonical identity. |
| **Partly covered** | The basis covers at least one course slot of the course, in either the required or the recommended category. | Required coverage descending, then recommended coverage descending, then displayed name, code and canonical identity. |

A course with no name in the requested language takes the name of the other language.

Both the required and the recommended prerequisite options of a candidate are enabled. A recommended prerequisite therefore takes part in eligibility exactly like a required one.

A basis course with no official minimum credit counts at `ASSUMED_COURSE_CREDITS` in an official credit bound. The report carries `uses_assumed_credits` when such a bound counted one. An unknown-credit basis course that no retained bound counts leaves the flag false. While the flag is true, Discover shows one **Assumed credits used** caption beside the result heading.

The stored source credit is null, and the course row shows **Credits unknown**.

A candidate is never returned in these cases:

- It is a basis course.
- It carries no enabled prerequisite category.
- Its requirements supply no course slot, which happens when a requirement is empty, when it names free-choice studies alone, and when it is a credit obligation alone.
- The rule of the chosen mode leaves it ineligible.
- It is an inactive course and the activity scope is active only.

## Coverage and the inferred dependence mark

Each result carries required and recommended coverage values from 0 to 1. A category whose slot set is empty carries no value rather than 0.0, and the two categories are measured apart. A course with no recommended prerequisites therefore reports no recommended coverage, and a course with no required prerequisites reports no required coverage. A category with slots that covers none reports 0.0. Under **Partly covered**, the app draws that meter. Under **All covered**, the app draws no coverage meter.

[Satisfaction evaluation](/docs/backend/prerequisites/satisfaction-evaluation.md#coverage) states how the slots of a branch are counted and what each requirement kind adds, and [Next-course coverage](/docs/backend/search-and-discovery/next-course-coverage.md#coverage-values-and-the-marks) states how the discovery path reads those values.

The inferred dependence mark distinguishes an official result from one that rests on inference.

With the inference toggle off, no result carries the mark. With it on, a result carries the mark when it is eligible with the published inferred prerequisites and equivalence groups in force, while the same candidate is ineligible when compiled from official prerequisites alone.

A course whose official prerequisite the basis satisfies only through an inferred equivalence group carries the mark. A course that is already eligible from its official prerequisites never does.

## The activity scope

Active only is the default scope.

| Scope | Behavior |
|---|---|
| Active only | An inactive candidate is left out. An inactive basis course takes part in the calculation, so it satisfies the courses that depend on it and is never proposed itself. |
| All courses | Every candidate takes part, and an inactive result is returned with its inactive marking. |

The activity state is stored with the course, as [Representative versions and activity](/docs/backend/catalogue/representative-versions.md) describes.

## The report

The report carries the three canonical course sets, the chosen basis, the mode, the display language, the inference flag, the activity flag, the ordered results and `uses_assumed_credits`. Each result carries the shared course summary, the two coverage values and the inferred dependence mark. The list has no configured length limit, so every eligible candidate is returned.

## Availability on a site

Next courses are served while `WEB_PREREQUISITES_ENABLED` is true in `config/web.toml`, and the route refuses the read with status 403 and the detail `Feature disabled` while it is false.

`WEB_INFERENCE_ENABLED` decides whether inferred prerequisites join the list. While it is false, the route forwards the inference toggle as off whatever the request asked for, so no result carries the inferred dependence mark and no equivalence group joins the source identities. The command takes the inference toggle from its caller.

The service, the candidate reads, the eligibility decision, the coverage fold, and the tests that cover them are described in [Next-course coverage](/docs/backend/search-and-discovery/next-course-coverage.md).
