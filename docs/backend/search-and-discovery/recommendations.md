# Recommendations

Recommendations rank courses, modules and degree programmes against one chosen basis by their stored teaching text.

## What a recommendation request reads

A recommendation request takes the selected, completed and custom basis course sets, the [basis](/docs/reference/glossary.md#prerequisites-and-routes), the display language and the activity scope. Validation runs first, so a blank identity, an unknown basis or an unsupported display language fails before any read.

The chosen basis list is the request's only exclusion, and the command runs no next-course calculation. An empty chosen basis returns no recommendations, as does a basis with no stored descriptive text.

The site serves the shared descriptive chunk store of the opened artifact build, so a descriptive read opens no database session and returns the content and learning-outcomes rows alone. A missing store, or a store of another embedding configuration, fails at artifact open with guidance to run the serving artifact build. [Recommendation ranking](/docs/backend/search-and-discovery/recommendation-ranking.md#the-shared-descriptive-chunk-store) states the store, its artifact key and the build that writes it.

The diagram follows one request from the basis chunks to the ordered list.

![For course recommendations, the basis chunks form the trimmed basis vector, and one scan of the stored course centroids keeps every group above the relatedness floor with the basis courses left out. Every kept candidate is then measured over all of its descriptive chunks against the basis vector. A candidate that duplicates one basis course is dropped, the whole-basis overlap reduces the score, and the list is ordered by score, then relatedness, then the displayed name and code.](/docs/diagrams/recommendation-ranking.svg)

## The candidate pool

The pool is every stored course centroid whose cosine with the trimmed basis vector reaches `RECOMMENDATION_MIN_RELATEDNESS`, with the chosen basis courses excluded. Each hit names one candidate course by its exact representative identity, and the hits of one course are reduced to a single entry. A hit whose stored centroid belongs to a version that is not the representative version of its course is dropped, so only a current representative becomes a candidate.

A basis course contributes only the content and learning-outcomes chunks stored under the embedding configuration in force. A course with no such chunk contributes no point. Every compatible content and learning-outcomes chunk of each surviving candidate is then measured, so a candidate is measured over all of its descriptive text rather than the chunk that matched. [Recommendation ranking](/docs/backend/search-and-discovery/recommendation-ranking.md#the-candidate-scan) states the scan and the shared store read.

The activity scope applies to the pool. Under active only an inactive course is never proposed, and under the all-courses scope it takes part like any other candidate. An inactive basis course contributes its chunks to the basis vector.

## The stored centroids

Each represented course with a descriptive chunk has one stored centroid: the unit mean of its hub-centered, unit-normalized content and outcomes chunk vectors.

A course below the floor is dropped before any summary or chunk read. A candidate at or above it continues to the measurement.

A centroid describes the chunk set the artifact build read. The scorer applies the same floor to the candidate point it computes from the stored chunks, so the two agree while the build matches the served chunks. A change to the chunk set under the same representative identity and embedding configuration is not detected.

The opened build supplies the hub pair. [Recommendation ranking](/docs/backend/search-and-discovery/recommendation-ranking.md#the-shared-descriptive-chunk-store) states the rebuild that keeps the centroid matrix, the chunk store and the hub pair aligned, and the shared store mapping.

## Relatedness to the trimmed basis vector

Every vector is centered before it is measured, on the embedding hub for content and on the outcomes hub for learning outcomes, as [Embeddings](/docs/backend/text-and-vectors/embeddings.md) describes. One basis vector stands for the whole basis. The basis courses that agree with the whole basis steer it, so a broad degree's mandatory strands do not steer it. A candidate therefore has to relate to the dominant subject of the basis instead of to one course in it.

Relatedness is a cosine from 0 to 1 between the candidate's teaching text and that basis vector, calibrated for display:

- the `RECOMMENDATION_MIN_RELATEDNESS` floor keeps its own percentage
- `RECOMMENDATION_RELATEDNESS_CEILING` reads as 100
- the values between spread linearly, so a close match reads high while the weakest kept candidate stays low

The calibration is monotone and changes no cut or order. The measurement runs in native code. A library that is absent or mismatched raises one `ValueError` naming the build command, as [Native libraries](/docs/architecture/native-libraries.md) describes. [Recommendation ranking](/docs/backend/search-and-discovery/recommendation-ranking.md#ranking-the-trimmed-basis-vector-and-the-near-duplicate-rule) states the scorer, its formulas and its order. A candidate without a compatible descriptive chunk is omitted.

## Near-duplicate rejection

A candidate whose teaching text repeats one basis course at or above a configured share is a [near-duplicate](/docs/reference/glossary.md#discovery-and-the-structure-of-studies) and is left out. The share is measured one basis course at a time, by the same overlap rule that the comparison meters use. A candidate whose greatest single-basis-course share reaches `RECOMMENDATION_NEAR_DUPLICATE_PERCENT` is left out. This keeps a course that shares content with a broad basis while removing a duplicate of one basis course.

## The score and the ordering

The candidate is also measured against the whole basis at once, and that whole-basis overlap reduces the score by `RECOMMENDATION_OVERLAP_PENALTY_WEIGHT`. The penalty applies to the score alone, so the relatedness that the app shows is the calibrated cosine with the basis vector. A weight of 0 leaves the score equal to the raw basis-vector cosine percentage, so the whole-basis overlap does not change the order.

The list is ordered by descending score, then by descending relatedness, then by the displayed summary name and code key. The relatedness floor and the near-duplicate rule are the only cuts, so the list has no configured length limit.

## Derived text

Each result states whether derived text took part. The flag is true when any chunk of the candidate or any descriptive chunk of the basis came from a translation rather than from official text, and the app notes it beside the **Similarity** meter.

## Recommended modules

The **Recommended modules** list answers which module or programme holds much of the basis.

It lists one row per module group. The row holds that group's lowest-rank version among the [module version policy](/docs/backend/catalogue/representative-versions.md#modules-for-an-academic-year)'s candidates for the build year that are above the minimum, with the official type, code, names, target credits that version states, and a **Similarity** meter reading. All threshold-passing build-year versions are considered before the rank choice, so an older one is listed when the newest falls below the minimum.

The meter maps the raw similarity between that version's stored vector and the basis vector onto the scale between `RECOMMENDED_MODULES_MIN_SCORE` and `RECOMMENDED_MODULES_SIMILARITY_CEILING`. The floor reads its own percentage, and the ceiling reads 100. A group with no build-year version is not listed.

A module request carries the same three course lists and the basis, with the display language and the activity scope, and no mode or inference toggle.

The basis becomes one vector from the stored centroids of the basis courses that have one. It uses the same median-pruned mean as the course recommendation basis. A basis course without a centroid adds nothing, and a basis with no centroid at all returns no row.

The read touches no chunk and no next-course report, so its cost stays close to flat as the basis grows. [Recommendation ranking](/docs/backend/search-and-discovery/recommendation-ranking.md#recommended-modules) states the comparison.

Under **Active only**, a listed module version whose stored member courses are all inactive is left out, while a module with at least one active member stays and a version with no stored member stays. [Recommendation ranking](/docs/backend/search-and-discovery/recommendation-ranking.md#recommended-modules) states the scope and the precomputed inactive-version set.

The list is cut off only by `RECOMMENDED_MODULES_MIN_SCORE`, so it has no configured length limit, and a module version without a stored vector is never listed. The rows are ordered by descending similarity, then by canonical module group id, and the report carries the effective minimum and the display language.

The server answers the complete report, because one row per module group is cheap. The browser leaves out every module the open profile's structure holds at any depth, and the **Type** choice narrows the held rows.

## Configuration keys

`config/search.toml` holds the recommendation policy.

| Key | Meaning | Example |
|---|---|---|
| `RECOMMENDATION_MIN_RELATEDNESS` | The relatedness floor, from 0 to 1, at or above which a stored centroid is a candidate | 0.33 |
| `RECOMMENDATION_RELATEDNESS_CEILING` | The raw relatedness, greater than 0 and at most 1, that reads as 100 in the course Similarity meter | 0.65 |
| `RECOMMENDATION_NEAR_DUPLICATE_PERCENT` | The single-basis-course overlap at or above which a candidate is left out | 90 |
| `RECOMMENDATION_OVERLAP_PENALTY_WEIGHT` | How strongly the whole-basis overlap reduces the score, from 0 to 1 | 0.0 |
| `RECOMMENDED_MODULES_MIN_SCORE` | The raw cosine between the basis vector and a stored module version vector, from -1 to 1, at or above which the module is listed | 0.65 |
| `RECOMMENDED_MODULES_SIMILARITY_CEILING` | The raw module cosine, greater than 0, above the minimum and at most 1, that reads as 100 in the module Similarity meter | 0.93 |

`RECOMMENDATION_MIN_RELATEDNESS` takes 0 to 1 and `RECOMMENDED_MODULES_MIN_SCORE` takes -1 to 1. Both ceilings are greater than 0 and at most 1 and must exceed their own minimum.

The overlap calibration of the near-duplicate share and of the whole-basis overlap uses `COMPARISON_OVERLAP_FLOOR` and `COMPARISON_OVERLAP_CEILING`, which the comparison meters share. [Comparison](/docs/backend/search-and-discovery/comparison.md#overlap-calibration-and-the-verdict) lists those two keys and their example values.

## Availability on a site

A site serves recommendations while `WEB_EMBEDDINGS_ENABLED` is true in its `config/web.toml`. A site with the switch off refuses the recommendation and recommended modules requests with status 403 and the detail `Feature disabled` before the command runs, and its browser offers neither Recommended list and requests the next courses alone.

The recommendation command reads no prerequisite data, so the inference switch changes nothing about its candidate set. The command, its inputs, its ranking and the script adapter are the same on both kinds of site.

The candidate scan, the basis-vector computation, and the tests that cover them are described in [Recommendation ranking](/docs/backend/search-and-discovery/recommendation-ranking.md).
