# Search

A search query matches courses through the lexical and semantic methods a site serves, and the app merges their results into one ordered list per course.

## One query, four methods

[Unified search](/docs/reference/glossary.md#search-and-comparison) runs every method a site serves for one query. It merges their results into one entry per course, with the list of methods that matched it. The methods are Exact code, Substring, Fuzzy search, and Semantic. A site that serves embedding features runs all four.

The request carries the query, the app language, a minimum score for each scored method, and whether inactive courses take part. Every method searches the same catalogue.

The semantic method needs a vector for the query and embeds it through the same service that produced the stored vectors. [Embeddings](/docs/backend/text-and-vectors/embeddings.md) describes that service and the vectors it stores.

The diagram follows one query through the methods and the merge into the ordered results.

![For a course search on a site that serves semantic matching, one query reaches the four course search methods, and the embedding service supplies the query vector that the semantic method measures. The four methods' results are merged into one entry per course and ordered by the configured tier order.](/docs/diagrams/search-pipeline.svg)

## The four search methods

Each method has its own matching rule, its own cutoff where it has one, and its own order.

> [!IMPORTANT]
> The fuzzy cutoff, the token-coverage weight, and the semantic threshold decide how many courses the fuzzy and semantic methods return. The fuzzy score tie-break weight decides only their order.
>
> Every course a method matches at or above its cutoff is returned, and no method applies a result-count limit. Lowering the cutoff widens the result. Raising the token-coverage weight lets a course that matches the query token by token score higher.

### Exact code

The query is split into tokens on commas and whitespace, and each token is normalized and counted once. A course matches when its official code equals one of those tokens, so a comma-separated list of codes finds every course in the list. A token that names no course adds nothing to the result.

### Substring

A course matches when the query is contained in its official code or in the name the app shows for the app language of the request, ignoring case. The match is a containment test on official identity, so it needs no exact spelling of a whole name.

### Fuzzy search

Fuzzy search scores the displayed summary name of each course against the query from 0 to 100. It keeps every course at or above the cutoff, so a name with a typo or a different word order can match as well. A course with no displayed summary name takes no part in the scoring.

The score starts from the stronger of two values from 0 to 100: the whole-name similarity and the query-token coverage.

- The stronger value alone decides whether a course reaches the cutoff, so the tie-break weight never removes a match.
- The weaker value closes part of the gap to 100 and orders matches.
- A query with no token is scored by whole-name similarity alone.
- A cutoff above the weight times 100 leaves only whole-name similarity able to qualify a course.

The three settings are:

- `FUZZY_SEARCH_MIN_SCORE` sets the cutoff.
- `FUZZY_TOKEN_MATCH_WEIGHT` sets the token-coverage weight, greater than 0 and at most 1. A lower weight favors whole-name similarity.
- `FUZZY_SCORE_TIE_BREAK_WEIGHT` sets the share of the gap to 100 the weaker value closes, from 0 to 1.

With a weight below one, a whole-name match at 100 outranks every token-only score. [Search queries and merge](/docs/backend/search-and-discovery/search-queries.md#normalization-and-ordering) states the formulas.

### Semantic

The semantic method embeds the query and measures that vector against the stored vectors of the represented courses. A course's relevance is its best chunk.

- Only the completed chunks of its current representative version count.
- The chunks must be written under the configured embedding configuration. A chunk of another version, a pending chunk, and a failed chunk contribute no score.

The score is a cosine from -1 to 1, measured after the embedding hub is subtracted from both vectors, and an unrelated course scores close to zero. Every course whose best chunk reaches the threshold is returned.

The scan compares the query against every compatible stored teaching-text chunk across the configured languages. `SEMANTIC_SEARCH_MIN_SCORE` in `config/search.toml` sets the threshold. [Exact and approximate semantic retrieval](/docs/experiments/search-and-translation/semantic-retrieval.md) records the measurements of the exact read and the approximate alternatives.

## The packed exact read

On a site that serves the embedding features, the semantic method reads the dataset's [packed search relation](/docs/reference/glossary.md#serving-data) in one exact scan. Each represented course's best score is returned, the threshold is applied, and the results are ordered by canonical group and version.

Some conditions fail at open, before any scan runs:

- A missing packed search meta row is refused at open unless the catalogue hub is empty. An empty hub opens a zero retained group count and a zero active group scope.
- A missing hub file, a missing embedding directory, or a malformed hub fails at open naming the serving artifact build command.

A database without the packed scan extension fails the semantic read when the scan runs. [Search queries and merge](/docs/backend/search-and-discovery/search-queries.md#the-semantic-read-and-the-service) states the packed relation, the scan call, its joins, and the artifact checks.

## Running one search

`config/search.toml` sets the fuzzy cutoff, the two fuzzy weights, and the semantic threshold every request uses. A request may carry its own fuzzy cutoff from 0 to 100 or semantic threshold from -1 to 1, replacing the configured value for that request. The fuzzy weights have no request override.

```bash
uv run python scripts/search.py "data structures" --display-language en --active-only
```

The command runs one unified search and prints one JSON report with the merged results, the effective fuzzy cutoff, the effective semantic threshold, the activity scope, the tier order, and whether semantic matching was available.

## When the query embedding request fails

The semantic method needs a query vector, and a search makes one query embedding request for it. Two keys in `config/search.toml` govern that request:

- `SEARCH_EMBEDDING_REQUEST_TIMEOUT_SECONDS` sets the timeout in seconds and is greater than 0. It bounds the network phases of each attempt, so it is not a deadline for the whole search.
- `SEARCH_EMBEDDING_MAX_ATTEMPTS` sets the attempt count including the first, at least 1.

These keys are separate from the embedding stage's generation policy, whose batch requests use `EMBEDDING_REQUEST_TIMEOUT_SECONDS` and `EMBEDDING_MAX_ATTEMPTS`.

Retries depend on the failure:

| Failure | Effect |
|---|---|
| A transport failure, a 429 status, or a status from 500 to 599 | Retries while attempts remain, with a growing wait between attempts. |
| Every other non-200 status | Ends the request at once. |

When no attempt succeeds, the query embedding request fails. The search returns the exact-code, substring, and fuzzy matches it found. The report sets `semantic_available` false, carries no semantic match source and no semantic score in any result, and possibly holds no result at all.

A request that reaches the service and finds no course above the threshold reports `semantic_available` true. A malformed successful response, a database failure, and an invalid input end the search with a failure and no report.

## A site without semantic matching

The web read composes the semantic method only when `WEB_EMBEDDINGS_ENABLED` is true in the site's `config/web.toml`. A site with the switch off serves the exact-code, substring, and fuzzy methods alone. Its report carries `semantic_available` false, a tier order that omits `semantic`, and no semantic score in any result. An exact-code query returns the same lexical matches on both kinds of site.

That false availability is not the failed query embedding request described above, and the Search tab distinguishes the two. It shows the unavailable notice only on a site that serves semantic matching. It draws the returned lexical matches, the empty state, and the ordinary request errors in both cases.

The `scripts/search.py` adapter takes its semantic availability from the artifact set it opens, so it runs every method the set allows. The command's lexical-only branch skips the database, while the adapter always opens its engine for the command context. [Search queries and merge](/docs/backend/search-and-discovery/search-queries.md) states the composition and the shared artifact opener.

## Module search

Module search answers one query with the four course search methods over modules.

- The lexical methods compare the query with a module version's own code and displayed name only, never with a course the module contains.
- The semantic method compares the hub-centered, unit-length query embedding with the stored module version vectors, which are unit rows. A version matches when the dot product reaches `MODULE_SEMANTIC_SEARCH_MIN_SCORE` or the request's own threshold.

Prerequisite text takes no part.

A group with several versions can answer with several rows. A module has no activity flag, so every module takes part, and the report has no result cap. Results use `SEARCH_TIER_PRIORITY`, then the position in the primary method's own results. Under **Active only**, inactive module versions are left out before the report is built. The remaining rows keep their source positions and relative order.

The report carries the display language, the effective thresholds, `semantic_available`, the tier order, and one entry per matching module version. Each entry holds its summary, match sources, fuzzy and semantic scores, own years, `version_rank`, and `any_year_rank`.

A site without embedding features runs the three lexical methods and omits `semantic`. A failed query embedding request leaves the lexical results with `semantic_available` false. A module summary carries the version's target credit range in `credits_min` and `credits_max`, each `None` when unstated.

Within the report, `academic_year_starts` holds the version's candidate years. `version_rank` orders its group's versions with 0 the newest. `any_year_rank` orders them under **Any**, the [module version policy](/docs/backend/catalogue/representative-versions.md#modules-for-an-academic-year)'s build-year versions first. The browser keeps one row per module group. [Search queries and merge](/docs/backend/search-and-discovery/search-queries.md#module-search) states the rank rules and the row selection.

## Scores and match sources

Each merged result carries its match sources and each scored method's score. A fuzzy score is 0 to 100. A semantic score is a cosine from -1 to 1. The two scores sit in separate fields.

A course result's `academic_year_starts` holds the sorted distinct curriculum-period years of its canonical group across every stored version, or an empty tuple when it has none. A filter therefore reads the years from the report. A module result carries its own version's years, so the module year filter keeps a row whose tuple holds the chosen year.

## Tier order

Merged results are ordered by [tier order](/docs/reference/glossary.md#search-and-comparison). `SEARCH_TIER_PRIORITY` in `config/search.toml` lists the four methods in precedence order and must name each of them exactly once. A report omits `semantic` from its tier order when the search ran without the semantic method.

Three rules decide the merged order, applied in turn.

1. The place of the result's first match source in the configured order. A course that matched only the semantic method therefore comes after a course that matched the substring method, whatever order the two methods returned them in.
2. Active courses before inactive courses.
3. The place of the course in the ordered results of that first match source.

Each method orders its own results before the merge.

| Method | Order of its own results |
|---|---|
| Exact code and Substring | Active courses first, then named courses before unnamed ones, then displayed name, official code, and canonical identity. |
| Fuzzy search and Semantic | Active courses first, then descending score, so the two scored methods order their own tier by relevance. |

In the example dataset, a search for `relay laboratory` matches DEMO.LAB.201 by Substring, Fuzzy search, and Semantic. Substring comes first among those three sources in the configured order, so the merged entry sorts in the Substring tier ahead of a course that matched only Fuzzy search or Semantic.

## Language and activity

The app language picks the official display name the string methods read. That name is the first nonblank exact official value in the language's configured fallback order, so a search matches the name the app shows. Exact code reads the official code, which is the same in every language. The semantic method follows the meaning of the query across the configured languages.

Whether inactive courses take part is one request setting that every method honors, so a search limited to active courses returns active courses only. The Search tab offers it as the Active only switch.

## Validation outcomes

The search refuses four inputs:

- a blank query
- an app language other than Finnish or English
- a semantic threshold outside -1 to 1
- a fuzzy cutoff outside 0 to 100

The app interface is Finnish and English even when a university publishes further official languages. The search decides all four before it loads any settings or reads the database. Its report repeats the thresholds, the inactive-course setting, and the semantic availability it used.

## Other reads over official identity

Two reads serve the other tabs: the full official catalogue and the id-or-code resolver.

### The full official catalogue

The catalogue read returns two sets:

- every represented course's canonical identity, code, FI and EN names, credits, and activity flag
- every canonical module's stored versions, with their exact version identity, kind, code, FI and EN names, validity bounds, curriculum-period memberships, and `selected_by_policy`, the [module version policy](/docs/backend/catalogue/representative-versions.md#modules-for-an-academic-year)'s versions first

It carries no official URL, course representative source identity, teaching text, description, or prerequisite. It applies no activity filter to the module versions. A module group with no stored version is omitted.

`filter_options` is one static option object per dataset. Its fields are:

| Field | Holds |
|---|---|
| `academic_year_start` | The build year the structure pickers' module candidates were selected for |
| `course_academic_years` | The sorted distinct years of the served courses |
| `module_academic_years` | Every module version's period years |
| `module_types` | Every stored module type in enum order |
| `credit_filter_step` | The Credits slider granularity |

`academic_year_start` anchors the **Any** choice of the module **Academic year** filter and the module report's **Any** ranking.

The four credit bounds hold the lowest and highest stored credit per side. Each bound is `None` when no entry states one, and an upper bound falls back to the entry's own minimum. The module side covers every module version, not the build-year candidates alone.

Before a search, the bounds are each side's whole-catalogue slider ends. After a search, they span the results' credits on the showing side, with every other active filter applied and the Credits filter excluded. [Search queries and merge](/docs/backend/search-and-discovery/search-queries.md#commands-and-validation) states the browser computation and the routes that serve the filter options.

The browser's narrowing boxes filter that list locally. A course matches when its displayed summary name or code contains the normalized query. A module candidate matches when its displayed name or code does.

Result groups are compared with degree programmes before other modules, then by the row's displayed name and code, then by canonical group identity. Neither order selects a version for the structure.

A canonical group appears as one row when any of its stored candidates matches. The row shows the first matching candidate's code and name, trying the policy versions first. It carries every stored version of the group, the policy versions first and marked `selected_by_policy`. The version picker offers every stored version. A group with one policy version is added at once with it. The chooser opens only for several policy versions.

### The id-or-code resolver

The Compare, Prerequisites, Discover, and Structure of studies tabs hold courses by their canonical identity and resolve those identities here. An input matches first as an exact canonical identity and then as an exact official code, to exactly one represented course. The result keeps the order of the inputs, and an input that appears twice resolves twice.

Three inputs fail instead of resolving to a guess:

- a blank input
- an unknown input
- an official code that matches more than one canonical course

## Configuration keys

| Key | Meaning | Example |
|---|---|---|
| `SEARCH_TIER_PRIORITY` | The order of the four search methods that sorts merged results | `exact_code`, `substring`, `fuzzy_name`, `semantic` |
| `SEMANTIC_SEARCH_MIN_SCORE` | The smallest semantic score that returns a course, from -1 to 1 | 0.30 |
| `MODULE_SEMANTIC_SEARCH_MIN_SCORE` | The smallest hub-centered cosine of the query with a module vector that returns a module, from -1 to 1 | 0.30 |
| `FUZZY_SEARCH_MIN_SCORE` | The smallest name-similarity score that returns a course, from 0 to 100 | 80 |
| `FUZZY_TOKEN_MATCH_WEIGHT` | The weight of query-token coverage in the fuzzy score, greater than 0 and at most 1 | 0.95 |
| `FUZZY_SCORE_TIE_BREAK_WEIGHT` | The share of the gap to 100 that the weaker whole-name or token-coverage value closes, from 0 to 1 | 0.1 |
| `SEARCH_EMBEDDING_REQUEST_TIMEOUT_SECONDS` | The timeout of the one query embedding request a search makes, in seconds and greater than 0 | 5 |
| `SEARCH_EMBEDDING_MAX_ATTEMPTS` | The attempt count of that query embedding request, the first included, at least 1 | 1 |
| `CREDIT_FILTER_STEP` | The granularity of the Credits slider, in credits and greater than 0 | 0.5 |
| `WEB_EMBEDDINGS_ENABLED` | Whether this site composes semantic matching, its provider and its stored-vector read, in `config/web.toml` | `true` |

A module vector is the median-trimmed mean of its member courses' centroids, scaled to unit length. Module scores therefore spread differently from course scores and have their own threshold. The fuzzy score tie-break weight orders fuzzy matches without changing which ones qualify.

The services behind the four methods, the read that the semantic method measures against, and the merge are described in [Search queries and merge](/docs/backend/search-and-discovery/search-queries.md).
