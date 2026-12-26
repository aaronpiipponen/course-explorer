# Module ranking and the course candidate scan

Module search and Recommended modules were tested against a module hub and a member-share rank, and Recommended courses against a scan of every stored centroid.

**Development log.** Runs of 27 November 2026. One earlier calibration run took its timings under one core of background CPU load, and no timing series gives a distribution.

**Outcome:** Neither module hub centering nor share-of-members ranking was adopted, and the module vectors and their arithmetic were left as they were. The module thresholds and meter ceiling were selected, and Recommended courses adopted one scan of every stored course centroid: it returned identical lists on the two multi-course bases, 13 more rows on the one-course basis, and was 1.41 to 5.19 times faster.

## The question

[Module search](/docs/backend/search-and-discovery/search.md) and [Recommended modules](/docs/backend/search-and-discovery/recommendations.md) rank a module version by the cosine between its stored vector and an embedded query or a basis vector. Modules whose names carry a generic phrase, such as compulsory courses or joint studies, appeared near the top of both lists. A generic module that holds the courses a query asks about is a correct answer, because its vector is the mean of those members.

The first question asked whether two changes rank those generic modules below on-topic ones: subtracting a module hub, the mean of all stored module vectors, or ranking by the share of members above a similarity bar.

The same round calibrated the module score thresholds and the module **Similarity** meter ceiling, and compared two ways of filling the Recommended courses candidate pool: the product's nearest-chunk pool and one scan of every stored course centroid.

## Setup and method

The measurements read one snapshot of the Tampere University catalogue. The vectors are stored BGE-M3 embeddings with 1,024 components, so no chunk embedding ran. Each of the 21 calibration queries was embedded once through the product's query provider, and the embedding service answered every query.

| Fact | Value |
|---|---|
| Courses | 11,086 |
| Active courses | 4,543 |
| Course centroids | 8,996 |
| Module versions with a stored vector | 13,608 |
| Module groups at the build year | 8,545 |
| Module hub norm, the mean of all stored module vectors | 0.2574 |
| Member rows with a stored centroid | 122,782 |
| Largest member set | 373 courses |
| Groups with one member | 599 |
| Groups with at most three members | 3,040 |
| Groups whose every member is inactive | 532 |
| Groups with at least one inactive member | 3,049 |

A module's member set is the stored list of its build-year version. A module holding on-topic members has an on-topic vector by construction, since its vector is the median-pruned mean of exactly those members. Module search served no activity filter at the time, so a group whose members are all inactive has a vector and can be returned.

### The generic list and the calibration cases

Two name-based definitions bound the effect. The broad pattern list matched:

- `compulsory` in 563 groups
- `pakolliset` in 620 groups
- `yhteiset opinnot` in 89 groups

The union is 777 groups. The narrow exact list stripped a trailing credit suffix such as `25 op` or `40 ECTS` and matched 17 generic names over 606 groups. The narrow list is the conservative reading, because the broad list also matches a subject module such as Compulsory Professional Training. Where the two lists differ, the tables below use the narrow list unless they say otherwise.

Module search used 21 queries: nine queries by name, seven English and Finnish subject words, four programme names and one course name. Recommended modules used three bases.

| Basis | Identities | With a centroid |
|---|---:|---:|
| One course, `COMP.CS.100` | 1 | 1 |
| Subject prefix `comp.` | 114 | 113 |
| Programme `tut-dp-g-1166`, Master's Programme in Industrial Engineering and Management | 376 | 373 |

### The four centering variants

For module search, the query vector is the product's embedded query after the catalogue hub is subtracted. For Recommended modules, the basis vector is the trimmed profile of the basis courses' stored centroids and carries no hub subtraction, so its fourth variant is named `centred_basis_only`.

```text
module_hub = mean of all stored module vectors, norm 0.2574

module search:
  baseline             module = v                      query = unit(q - catalogue_hub)
  centred_both         module = unit(v - module_hub)   query = unit(unit(q - catalogue_hub) - module_hub)
  centred_module_only  module = unit(v - module_hub)   query = unit(q - catalogue_hub)
  centred_query_only   module = v                      query = unit(unit(q - catalogue_hub) - module_hub)

Recommended modules:
  baseline             module = v                      basis = trimmed_profile(points)
  centred_both         module = unit(v - module_hub)   basis = unit(trimmed_profile(points) - module_hub)
  centred_module_only  module = unit(v - module_hub)   basis = trimmed_profile(points)
  centred_basis_only   module = v                      basis = unit(trimmed_profile(points) - module_hub)
```

The share mechanic ranked a module version by the fraction of its stored members whose centroid cosine to the basis vector reached a bar. Ties fell to the mean member cosine and then the group id.

Bars tried were 0.20, 0.25, 0.30, 0.33, 0.40, 0.50 and 0.60. Every bar was also run with a five-member floor, because a one-member module reaches a share of 1.0 whenever its member passes the bar.

```text
share(module, bar) = count(members with centroid cosine >= bar) / count(members with a stored centroid)
order              = (-share, -mean member cosine, group id)
```

### Candidate reads

Both Recommended courses readers applied `RECOMMENDATION_MIN_RELATEDNESS`, ran in active-only scope, excluded only the basis courses and ran no next-course exclusion.

The nearest-chunk pool read the product's nearest chunks, applied the relatedness floor, resolved represented candidates, ranked them and scored them. The scan:

- compared the trimmed basis profile with every stored course centroid in one native comparison
- excluded the basis groups and inactive courses
- kept each candidate whose stored centroid belonged to the representative version
- scored the survivors through the same path

Timings are the median of 25 interleaved calls after a warm call of each reader, so neither reader ran only in the other's warm state. The quiet-host run had a one-minute load average of 0.24 and 14 GB available before it started.

An earlier run of the same measurements took its timings under one core of background CPU load. Both runs returned identical row lists and identical non-timing measures.

## Results

### Module search ranking

A higher best generic rank is better because the generic module sits further down the list, and fewer generic rows in a depth are better. Over the 21 queries under the narrow list:

| Measure | Baseline | Centered both | Module side only | Query side only |
|---|---:|---:|---:|---:|
| Cases whose best generic module is in the top 10 | 13 | 12 | 13 | 11 |
| Cases whose best generic module is in the top 20 | 18 | 17 | 17 | 16 |
| Cases whose best generic module is in the top 50 | 20 | 19 | 20 | 20 |
| Median best generic rank | 5 | 7 | 8 | 5 |
| Mean best generic rank | 50.62 | 28.67 | 54.76 | 25.10 |
| Mean best generic rank without Master's Programme in Languages | 9.35 | 10.90 | 9.80 | 10.20 |
| Generic rows within the first 10 | 33 | 30 | 33 | 27 |
| Generic rows within the first 20 | 57 | 58 | 52 | 57 |
| Generic rows within the first 50 | 143 | 156 | 134 | 159 |
| Generic rows within the first 100 | 295 | 312 | 285 | 305 |
| Generic rows within the first 200 | 505 | 527 | 498 | 547 |
| Generic rows within the first 500 | 1,296 | 1,311 | 1,283 | 1,333 |
| Single-member rows in some top 20 | 74 | 154 | 62 | 182 |

The single-member counts come from 10, 14, seven and 16 queries respectively. `Master's Programme in Languages` holds its best generic module at rank 876 in the baseline, 384 when both sides are centered and 954 when only the module side is.

No variant moves that case into the first hundred, so the case is an outlier for every mean and the table gives both readings.

The module-side-only pairing improved nine of twelve aggregate module-search measures and worsened none. Its median best generic rank rose from five to eight. Its first-20 generic rows fell from 57 to 52 and its first-50 rows from 143 to 134.

Against the baseline the best generic module moved further down in eight queries and further up in four, and stayed the same in nine. It put fewer generic modules in the top 20 for three queries, more for none, and the same count for 18. It added no narrow-list generic module to any top 20. Under the broad list it added one to `civil engineering`, from two to three.

The chart plots the generic rows at each depth for the baseline and the module-side-only pairing from the table.

![Generic rows within the first 10 to 500 search results over 21 calibration queries under the baseline and module-side-only centering. Both start at 33 rows at depth 10 and the centered pairing holds fewer rows at depths 20 to 500.](/docs/charts/recommendation-module-search-generic-rows.svg)

### Why the generic modules were near the top

The highest-ranked generic modules mostly hold the courses asked about. Of the 18 queries whose baseline top 20 holds a generic module, 14 reach a module with at least one active member and four reach a module whose every member is inactive.

| Query | Best generic module | Baseline rank | Members | What its members are |
|---|---|---:|---:|---|
| `machine learning` | Optional Compulsory Courses | 6 | 2 | DATA.ML.450 and DATA.ML.100, both active |
| `talous` | Yhteiset opinnot 40 op | 19 | 12 | Twelve XKIRAEMBA3 courses, all inactive |
| `structural engineering` | Compulsory Courses | 5 | 7 | Seven RAK courses, six active |
| `lineaarialgebra` | Joint Studies in Robotics | 4 | 3 | ROBO.790, MATH.APP.410 and MATH.APP.720, all active |
| `signal processing` | Compulsory Joint Studies | 1 | 5 | COMP.SGN, DATA.ML and DATA.STAT courses, all active |

Containment makes the effect concrete. Of the 8,545 build-year groups:

- 3,033 hold at least one programme member
- 1,067 hold a `comp.` course
- 211 hold `COMP.CS.100`

For the one-course basis, 41 of those 211 groups are generic. A module holding `COMP.CS.100` and one other course scores the perfect 1.0 in the baseline, whose top one-course module reads 1.000.

All of the first seven rows of that basis hold `COMP.CS.100`, and five are variants of `Pakolliset keskenään vaihtoehtoiset, suorita 5 opintopistettä`. The order of those seven rows is the same in the baseline and in the centered arithmetic.

### Recommended modules ranking

Narrow list, each cell is the generic count in the top 20, then the best generic rank. A higher best rank is better.

| Mechanic | One course | Subject `comp.` | Programme |
|---|---:|---:|---:|
| Baseline | 1 / 7 | 0 / 48 | 0 / 180 |
| Centered both | 1 / 7 | 0 / 48 | 0 / 173 |
| Centered module only | 1 / 7 | 0 / 44 | 0 / 169 |
| Centered basis only | 1 / 8 | 0 / 31 | 0 / 166 |
| Share at bar 0.33, cut 0.30 | 10 / 1 | 10 / 1 | 7 / 1 |
| Share with five-member floor at bar 0.33, cut 0.30 | 0 / 28 | 4 / 6 | 2 / 14 |

The one generic module in the baseline one-course top 20 is `Compulsory Courses` at rank seven, a group that holds `COMP.CS.100`, so it is a correct answer. On the two multi-course bases, centering never improved the best generic rank. `centred_module_only` fell to 44 on the subject basis and 169 on the programme basis, and `centred_basis_only` to 31 and 166. On the one-course basis, `centred_basis_only` moved it by one place, from seven to eight.

Generic share among the rows a cut keeps, baseline to `centred_module_only` at the same cut:

| Cut | One course | Subject `comp.` | Programme |
|---|---|---|---|
| 0.30 | 0.156 to 0.097 | 0.190 to 0.143 | 0.204 to 0.212 |
| 0.35 | 0.115 to 0.085 | 0.143 to 0.120 | 0.210 to 0.202 |
| 0.60 | 0.113 to 0.083 | 0.084 to 0.077 | 0.086 to 0.025 |
| 0.70 | 0.065 to 0.043 | 0.080 to 0.050 | 0.000 to 0.000 |
| 0.78 | 0.048 to 0.077 | 0.052 to 0.021 | 0.000 to 0.000 |

Across all 25 measured cuts the share was lower under `centred_module_only` on 13 cuts of the one-course basis and higher on 11. On the subject basis it was lower on 17 and higher on two. On the programme basis it was lower on nine and higher on three. The remaining cuts were equal.

The one-course basis keeps few rows, so a single generic row swings its share. The pairing lowered the subject share over most of the range, left the programme share mostly equal and was mixed on the one-course basis.

The unbounded share mechanic was worse than the baseline in every basis. Its top rows were the smallest modules. At bar 0.33 the first six programme rows held one to three members each, and at bar 0.60 they held two to five.

At every bar it put a generic module at rank one in all three Recommended modules bases. In module search it raised the top-20 generic row count from 57 to between 61 and 94 and never lowered it.

The five-member floor avoided rank one and brought the recommended-module share below the baseline on some cuts. It cut rows, however. At bar 0.33 with cut 0.30 it kept 168, 488 and 1,303 rows against the unbounded mechanic's 317, 764 and 1,950, a loss of 33 to 47 percent.

### Thresholds and the module meter

Rows kept per basis at thresholds tested under `centred_module_only`. The 30 to 50 row target applies to the one-course and subject bases.

| Threshold | One course | Subject `comp.` | Programme |
|---:|---:|---:|---:|
| 0.40 | 302 | 579 | 1,311 |
| 0.50 | 148 | 373 | 561 |
| 0.60 | 60 | 246 | 240 |
| 0.65 | 33 | 166 | 154 |
| 0.70 | 23 | 120 | 66 |
| 0.74 | 19 | 76 | 47 |
| 0.75 | 15 | 67 | 40 |
| 0.78 | 13 | 48 | 36 |
| 0.80 | 13 | 38 | 34 |
| 0.85 | 8 | 13 | 30 |

No single threshold put both narrow bases in the target. The one-course basis reached 30 rows, under this pairing, only at 0.65 or 0.66. At those values the subject basis returned 166 or 156 rows. At 0.78 the subject basis was in the target at 48 rows and the one-course basis returned 13.

The closest value by summed distance from the target was:

| Route | Closest value | Summed distance |
|---|---|---:|
| `centred_module_only` | 0.78 | 17 |
| `centred_both` | 0.80 | 14 |
| Baseline | 0.82 | 15 |
| Share mechanic | bar 0.60 with cut 0.30 | seven |

The share mechanic's top rows were tiny modules. Its generic share at that cut was 0.263 for the one-course basis and 0.333 for the subject basis, against the baseline's 0.156 and 0.190.

The selected route kept the baseline vectors and fixed `RECOMMENDED_MODULES_MIN_SCORE` at 0.80. It had one fallback to 0.78 if the Active only mean over the three bases fell below 25 rows.

At 0.80 with Active only the three bases returned 16, 58 and 45 rows. That is a mean of 39.7 and a mean of 37 for the two narrow bases, so the fallback was not applied. The one-course basis sat below the 30 to 50 row target at 16 rows.

The configured minimum in `config/search.toml` is 0.65, and the counts at 0.80 do not describe the configured cut. Under the centered table above, 0.65 returns 33 one-course and 166 subject rows.

Module semantic rows under `centred_module_only` over the 21 queries:

| Threshold | Queries returning rows | Total rows | Total generic rows | Median generic share |
|---:|---:|---:|---:|---:|
| 0.20 | 21 | 6,738 | 1,058 | 0.138 |
| 0.25 | 21 | 3,477 | 485 | 0.131 |
| 0.30 | 19 | 1,620 | 243 | 0.103 |
| 0.35 | 17 | 736 | 142 | 0.120 |
| 0.40 | 11 | 211 | 32 | 0.083 |
| 0.45 | 6 | 58 | 8 | 0.108 |
| 0.50 | 3 | 6 | 1 | 0.000 |

The selected route fixed `MODULE_SEMANTIC_SEARCH_MIN_SCORE` at 0.30 and kept the product's vectors. On those vectors at 0.30, Active only returned semantic rows for 14 of the 21 queries and 651 rows in total, and the all-courses scope returned 682 rows. The active-only scope excluded 31 semantic rows.

For the meter, the calibration tested ceilings 0.85, 0.88, 0.90, 0.92 and 0.95 with a 0.78 floor on centered scores. At 0.90, the lowest tested value that kept the subject basis best match below 100:

- the subject basis read 97.6 at rank one, 91.7 at rank 10 and 84.2 at rank 30
- the one-course basis read 100 at rank one and 85.2 at rank 10
- the programme basis read 100 at ranks one and 10, because its first score was 0.966 and its tenth 0.961, and 92.5 at rank 30

Under the centered pairing, no basis reached a raw score of 1.0.

The selected route fixed `RECOMMENDED_MODULES_SIMILARITY_CEILING` at 0.93 on the product's vectors. At 0.93 the subject basis best match reads 97.8 and its twentieth 90.1. The one-course basis reads 100 for its first six rows, 95.3 at rank seven and 90.8 at rank 10. The programme basis reads 100 at every one of its first twenty because its raw scores run from 0.966 down to 0.961.

| Basis | Rank 1 | Rank 5 | Rank 6 | Rank 7 | Rank 10 | Rank 20 |
|---|---:|---:|---:|---:|---:|---:|
| One course `COMP.CS.100` | 100 | 100 | 100 | 95.3 | 90.8 | not read |
| Subject `comp.` | 97.8 | 95.2 | 94.8 | 94.0 | 93.0 | 90.1 |
| Programme `tut-dp-g-1166` | 100 | 100 | 100 | 100 | 100 | 100 |

The subject basis's first twenty readings are 97.809, 95.730, 95.509, 95.339, 95.233, 94.811, 93.987, 93.433, 93.019, 93.019, 93.019, 93.019, 93.019, 92.326, 92.009, 91.311, 91.203, 90.874, 90.109 and 90.109. The one-course basis read 100, 100, 100, 100, 100, 100, 95.295, 95.295, 92.404 and 90.842.

### Recommended courses candidate scan

The nearest-chunk pool against one centroid scan at `RECOMMENDATION_MIN_RELATEDNESS` 0.33 on the quiet-host run:

| Basis | Basis courses | Chunks | Pool rows | Pool median | Scan rows | Scan median |
|---|---:|---:|---:|---:|---:|---:|
| One course | 1 | 4 | 33 | 0.0141 s | 46 | 0.0100 s |
| Subject `comp.` | 114 | 473 | 96 | 0.5037 s | 96 | 0.0970 s |
| Programme | 376 | 1,609 | 243 | 1.3112 s | 243 | 0.6868 s |

The chart plots the two medians at each basis from the table.

![Median wall time of the nearest-chunk pool and the centroid scan for the one-course, subject and programme bases. The centroid scan is lower at every basis, by 1.41 times at one course, 5.19 times at the subject basis and 1.91 times at the programme basis.](/docs/charts/recommendation-module-course-candidate-times.svg)

The symmetric difference between the two lists:

| Basis | Shared | Pool only | Scan only |
|---|---:|---:|---:|
| One course | 33 | 0 | 13 |
| Subject `comp.` | 96 | 0 | 0 |
| Programme | 243 | 0 | 0 |

The scan never returned fewer rows. For a multi-course basis it never returned a different set. For the one-course basis it returned 13 rows the pool did not reach, all above the floor.

They run from `COMP.CS.350` at 59.46, `EE.ELE.250` (Microcontrollers) at 54.83 and `COMP.CE.400` (System Design) at 46.56 down to `EE.010` (Signals and Measurements) at 33.26 and `COMP.SGN.100` (Introduction to Signal Processing) at 33.06.

The pool missed them because a one-course basis contributed four chunks and the stored neighbor table held 128 rows per chunk. A subject that one programming course covers loosely therefore never entered the pool. The scan compares every stored centroid once.

The scan was faster at every basis on the quiet host:

- one course: 1.41 times
- subject: 5.19 times
- programme: 1.91 times

The one-course margin was smallest because the nearest-chunk read has the least to do there.

The earlier loaded-host run measured the same row lists and non-timing measures and recorded scan ratios of 1.41, 8.94 and 2.25. The direction held in both runs, and the subject ratio moved most, so the loaded run overstated the scan's advantage on the subject basis. The quiet-host medians in this log stand.

The chosen scan was measured again on a 400-identity basis made of the programme's 376 member groups and the 24 smallest other group ids. One real `POST /api/recommendations` returned 242 rows with Active only in a median wall time of 0.723 s and 1,036 rows over all courses in 2.681 s. A three-identity active-only request returned 30 rows in 0.015 s.

## Failed approaches

| Approach | What was tried and measured | What it produced | Why it failed |
|---|---|---|---|
| Centering both sides | Subtracted the module hub from module vectors and from query or basis vectors | Module search first-50 generic rows rose from 143 to 156 and single-member top-20 rows from 74 to 154 | Single-member modules rose into the top ten of several queries, and the mean best rank looked lower only through the one outlier case |
| Centering the query or basis side | Centered only the query or basis vector and left module vectors stored | First-50 generic rows rose to 159, single-member top-20 rows to 182, and single-member modules entered the top ten | A one-member module whose course sat close to the centered query read as a perfect module match |
| Centering the module side only | Centered only the module vectors and used the product's query and basis arithmetic | Nine of twelve module-search measures improved and none worsened, and recommended-module best rank fell from 48 to 44 on the subject basis and from 180 to 169 on the programme basis | It was calibration rather than a fix: the head generic count was 33 at depth 10, and the Recommended modules evidence did not establish a gain |
| Share-of-members ranking | Ranked modules by the fraction of members above a bar of 0.20 to 0.60 | Generic module at rank one in all three recommended-module bases and module-search top-20 generic rows between 61 and 94 | Its top rows were the smallest modules, which reached a high share from very few members |
| Share ranking with a five-member floor | Repeated every bar after dropping modules under five members | Kept 168, 488 and 1,303 rows at bar 0.33, cut 0.30 against 317, 764 and 1,950 | It avoided rank one only by removing 33 to 47 percent of rows and was worse than the baseline on two of three bases |
| Nearest-chunk pool for Recommended courses | Read the product's nearest chunks and filtered by centroid | 13 fewer rows for a one-course basis and slower at every basis | The fixed 128 rows per query chunk never reach loosely related subjects of a four-chunk basis |

## What was selected

The product stores module vectors uncentered and ranks by its own cosine arithmetic. Module vectors and their arithmetic were left as they were. The configured values are:

| Key | Configured value | Effect |
|---|---|---|
| `RECOMMENDED_MODULES_MIN_SCORE` | 0.65 | Raw cosine floor at or above which a stored module version is listed. The list has no result cap. |
| `MODULE_SEMANTIC_SEARCH_MIN_SCORE` | 0.30 | Hub-centered query cosine at or above which a module semantic match is kept. |
| `RECOMMENDED_MODULES_SIMILARITY_CEILING` | 0.93 | Raw module cosine that reads as 100 in the module **Similarity** meter. |
| `RECOMMENDATION_MIN_RELATEDNESS` | 0.33 | Relatedness floor at or above which a stored course centroid becomes a Recommended courses candidate. |

The selected route set three module values in this round:

| Key | Value |
|---|---:|
| `RECOMMENDED_MODULES_MIN_SCORE` | 0.80 |
| `MODULE_SEMANTIC_SEARCH_MIN_SCORE` | 0.30 |
| `RECOMMENDED_MODULES_SIMILARITY_CEILING` | 0.93 |

The fallback of 0.78 for `RECOMMENDED_MODULES_MIN_SCORE` was measured and not applied. The configured minimum is 0.65, and the row counts at 0.80 do not describe the configured cut.

The product also gained an **Active only** scope on Recommended modules and module search. A version whose members are all inactive is left out. A module with at least one active member is included. A version with no stored member is included. Recommended courses takes candidates from one scan of the stored course centroids at `RECOMMENDATION_MIN_RELATEDNESS`, excludes only the basis courses and runs no next-course calculation. [Recommendations](/docs/backend/search-and-discovery/recommendations.md) states the product behavior that resulted.

## Interpretation

Neither centering nor share ranking delivers the demotion the question asked for. The high-ranked generic modules are mostly correct answers and hold courses the query asks about. Four of the 18 affected queries reach a module whose members are all inactive.

That last kind is an activity-scope problem rather than a vector-ranking problem. Module search had no activity filter, so a correct vector for an all-inactive group could be returned.

Centering the module side is the strongest of the centering variants on module search. Its gain is narrow, though, and it comes from module search alone. Query-side centering creates the single-member defect. The share mechanic is rejected outright.

The thresholds and meter ceiling calibrate the product's own arithmetic. For Recommended courses the candidate scan is the result with the measured gain. It returns the same list for a multi-course basis, adds 13 rows for a single course, and is faster at every measured basis.

## Limitations

- The generic list is name-based. A module named Compulsory Courses that holds the courses a person asked about is not a misranking, and the containment counts describe most high-ranked generic modules here.
- 532 build-year groups hold nothing but inactive courses. Module search's all-courses scope has rows to remove for such a group, and the measurements in this log used no activity scope.
- The quiet-host timings come from one dataset with a one-minute load average of 0.24 and 14 GB available. The earlier run took its timings under one core of background CPU load. Both runs agree on rows and non-timing measures, but no timing series gives a distribution or a concurrent-load result.
- The one-course basis makes containment dominant, because 41 of the 211 groups holding `COMP.CS.100` are generic, so its head is not a good place to judge a ranking mechanic.
- The programme basis has 376 identities and reaches 3,033 of the 8,545 groups, about a third of the catalogue.
- Module search has no result cap, so its head and its tail need separate measures.
- The share mechanic's member counts come from the stored member list of each version, which omits the courses of a nested module when that nested module has no version at the build year.
- One case, `Master's Programme in Languages`, holds its best generic module at rank 876 in the baseline and 384 when both sides are centered. That single move dominates every mean, so the means appear both with and without the case.
- The configured `RECOMMENDED_MODULES_MIN_SCORE` of 0.65 differs from the 0.80 this round measured for the product's vectors, and the counts at 0.80 and the centered threshold table describe other cuts.
- No measurement rates recommendation quality. A rank, a count or a saved generic flag is an arithmetic result, not a reader's preference.

## Baselines

A follow-up compares against these quiet-host and baseline values:

| Baseline | Value |
|---|---|
| Module search, narrow list, 21 queries: generic rows in first 20 / first 50 | 57 / 143 |
| Module search: median best generic rank / single-member rows in a top 20 | 5 / 74 |
| Module search: generic rows in first 10 / 100 / 200 / 500 | 33 / 295 / 505 / 1,296 |
| Recommended modules at 0.80 with Active only, one course / subject / programme | 16 / 58 / 45 rows |
| Module semantic search at 0.30, 14 queries: Active only / all courses | 651 / 682 rows |
| Recommended courses rows, one course / subject / programme: pool against scan | 33 against 46 / 96 against 96 / 243 against 243 |
| Recommended courses medians, one course / subject / programme: pool | 0.0141 s / 0.5037 s / 1.3112 s |
| Recommended courses medians, one course / subject / programme: scan | 0.0100 s / 0.0970 s / 0.6868 s |

The module meter baseline reads 97.8 for the subject basis best match, 90.1 for its twentieth, and 100 for the programme basis at every one of its first twenty under the 0.80 floor and 0.93 ceiling selected in this round.

## Open questions

Each question below is untested.

- Whether a reader would prefer a list where generic modules moved down, when most of them hold on-topic courses. No relevance rating or user study exists.
- Whether a definition of a generic module other than the name-based lists changes the ranking outcome.
- Whether module centering or share ranking changes the outcome on another dataset or another subject area.
- Which minimum best serves the one-course and subject bases under the baseline vectors now that the configured value is 0.65 rather than 0.80.
- Whether the 13 rows the centroid scan adds for the one-course basis are useful recommendations.
- Whether the candidate scan's timing ratio holds under concurrent load or on another hardware specification.
