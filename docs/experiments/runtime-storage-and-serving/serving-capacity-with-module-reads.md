# Serving capacity with module reads

This log measures how many virtual users a four-core serving stack carries under the version 4 workload and what limits it.

**Development log.** Runs of 25 December 2026. Each profile ran once and no level was repeated.

**Outcome:** Light-only peaked at 84.270 light requests a second and mixed at 75.615, both at 1,000 users. Both ladders ended on the stop rule at 1,500 users, at 79.778 and 69.263, and refusals appeared only at 1,500 users. No product, configuration or admission value changed, and the run did not isolate whether CPU saturation, admission refusal or client latency caused the fall.

## The question

The October capacity ladder ran workload version 3 on four whole stacks. Its post-port stack stopped at 750 users in the light-only profile while its rate was rising. Its mixed profile collapsed inside its 750-user level at the web memory cap. That run ended before `WEB_MALLOC_ARENA_MAX = 2` was applied.

[Serving capacity](/docs/experiments/runtime-storage-and-serving/serving-capacity.md) states those results, and [Serving load method](/docs/experiments/runtime-storage-and-serving/serving-load-method.md) states the shared method.

Workload version 4 adds module reads, a 500-module pool, a custom basis for one in four Discover requests, a 5 to 18 second pause and a fixed cycle of 58 operations per user class.

This log asks how many virtual users the stack serves under that workload with the arena cap applied. It runs the light-only and mixed profiles and states where each ladder ends. It measures refusals, request-kind latencies, CPU and memory, and it places the seven shared request kinds beside October at the same user count.

## Setup

| Fact | Value |
|---|---|
| Server | Four-core aarch64 machine. |
| Product build | The measured build with the module reads, running four worker processes under `WEB_MALLOC_ARENA_MAX = 2`. |
| Caps | Web cgroup 4.295 GB memory and memory plus swap, database 4.295 GB memory and memory plus swap, embedding provider 1.573 GB memory and memory plus swap. |
| Database | Disposable PostgreSQL container with `shared_buffers = 1 GB`, `max_connections = 100`, `pg_stat_statements` and 1 GB shared memory. |
| Embedding provider | Disposable container serving BGE-M3 quantized to q8_0 on an isolated loopback port. |
| Dataset | One restored disposable copy with 11,086 courses, 24,931 course versions, 11,141 modules and 58,962 chunks. |
| Serving artifacts | 11,141 fragment roots, 11,141 projectable entries, 15,553 version entries and a largest member set of 376. |
| Workload | Version 4, seed 20261030, English display language, 500-course pool, 500-module pool, pause 5 to 18 seconds and a fixed 58-operation cycle per user class. |
| Load client | Separate Linux machine running k6 v2.3.0, with 165 GB free disk, 12.72 GB available memory at start and no swap. |
| Client connections | The client opens one connection per request and keeps no cookie across requests. Every request is a new anonymous visitor. |
| Forward | The server opened one forwarded connection to the client's loopback port, and every client command sent requests to that local port. |
| Warm state | Each profile ran on a fresh stack after one fixed warm-up. The two profiles ran one after the other. |

The prepared module course lists came from the measured stack's built study-fragment file. Projecting nested modules at the build year instead would have changed six of the 500 lists.

The ladder holds 10, 20, 40, 60, 80, 100, 150, 200, 250, 300, 400, 500, 750, 1,000, 1,500, 2,000 and 3,000 users. Each virtual user holds one simulated user's state at a constant user count for the level.

Each level runs 300 seconds from its first request, with a 30-second settle window and a 270-second measured window. A request that completes in the drain after the level is outside both windows.

A combination ends at the first level whose light successful requests per second in the measured window rises less than 10 percent over the previous level, or falls. A 429 response is an admission refusal and a status 0 response is a client transport failure, and neither counts as a success. Busy cores are whole-host busy CPU over the sampler window on the four-core server.

In `light_only`, every user is light. In `mixed`, every user whose number is a multiple of 10 is heavy, so a level of 10 users or more holds 90 percent light users and at least one heavy user.

A light user starts with 10 to 20 pool courses, sends active-only scope-aware requests, disables inference and sends one study root. A heavy user starts with 50 to 100 pool courses and sends 20 study roots. It enables inference on every prerequisite, next-course and prerequisites-covered request, and includes inactive courses with probability 0.2 on scope-aware requests.

Both classes draw the add chance and the remove chance independently before every request, each 0.1. A graph target or a comparison course comes from the current basis with probability 0.5 and from the pool otherwise.

A Discover request is a recommendation, recommended-modules or next-course request. One in four Discover requests draws a custom basis. The basis is one pool course, one pool module or a random course list up to the class maximum of 30 courses for a light user and 150 for a heavy user.

A module basis sends its module course list request first and holds the complete Discover request for the next iteration. A recommendation and a recommended-modules request carry no `include_inferred` field.

## The two cycles

Each user class has one fixed interleaved cycle of 58 operations. Each user starts at cycle position `(user number × 7) mod 58` and advances one operation per iteration. The light cycle holds more searches. The heavy cycle holds more prerequisite drawings, recommendations, recommended modules and next-course requests.

| Operation | Light cycle | Heavy cycle |
|---|---:|---:|
| Title search | 10 | 9 |
| Code search | 10 | 8 |
| Module title search | 4 | 3 |
| Module code search | 3 | 2 |
| Study structure | 10 | 10 |
| Prerequisite drawing | 5 | 7 |
| Comparison | 3 | 3 |
| Recommendation | 3 | 4 |
| Recommended modules | 3 | 4 |
| Next courses | 3 | 4 |
| Prerequisites covered | 2 | 2 |
| Module course list | 2 | 2 |
| Total | 58 | 58 |

The cycles add four read endpoints: module search, module course list, recommended modules and prerequisites covered. Module search has a title query and a code query, so the request-kind tables show five added operation labels.

The first bar chart counts the seven operation kinds that version 3 also had.

![Operations in one light cycle and one heavy cycle of the version 4 workload for the seven shared operation kinds. The light cycle holds more title and code searches, and the heavy cycle holds more prerequisite drawings, recommendations and next-course requests.](/docs/charts/serving-module-reads-cycles-shared.svg)

The second bar chart counts the five operation labels that version 4 adds.

![Operations in one light cycle and one heavy cycle of the version 4 workload for the five added operation labels. The heavy cycle sends fewer module title searches, fewer module code searches and more recommended modules than the light cycle, and both cycles hold the same count for prerequisites covered and module course list.](/docs/charts/serving-module-reads-cycles-added.svg)

## How each profile ended

The expected stop range was 400 to 750 users, or 11 to 13 levels. Both ladders ran past that range, rose through 1,000 users and ended at 1,500 users on the stop rule. Neither ran 2,000 or 3,000 users because each ended at 1,500.

- `light_only` ran all 15 levels. The stop rule ended it because the light rate fell from 84.270 light/s at 1,000 users to 79.778 at 1,500, a fall of 5.33%. The 1,500 level recorded 1,600 light refusals in the measured window, 1,608 over the run, and no transport failures.
- `mixed` ran all 15 levels. The stop rule ended it because the light rate fell from 75.615 light/s at 1,000 users to 69.263 at 1,500, a fall of 8.40%. The 1,500 level recorded 1,346 light refusals and 188 heavy refusals in the measured window, 1,548 over the run, and no transport failures.

No level failed or was repeated. The client limit and the server floor ended no level. No unexpected status, transport failure or OOM kill occurred.

## Scaling to 1,500 users

The three line charts plot the values from the two profile tables below with virtual users on a log scale, covering all 15 levels from 10 to 1,500 users.

The first line chart plots the light successful rate against a log user axis.

![Light successful requests per second against virtual users on a log scale for all 15 levels from 10 to 1,500 users in this run. The light-only and mixed curves peak at 1,000 users, at 84.270 and 75.615 light requests a second, and fall at 1,500 users to 79.778 and 69.263.](/docs/charts/serving-module-reads-light-rate-all-levels.svg)

The second line chart plots light p95 against a log user axis.

![Light request p95 latency in milliseconds against virtual users on a log scale for all 15 levels from 10 to 1,500 users in this run. Both profiles stay between 134.2 and 278.0 ms through 750 users, rise to 926.7 and 1,408.6 ms at 1,000 users, and reach 8,684.2 and 9,223.6 ms at 1,500 users.](/docs/charts/serving-module-reads-light-p95-all-levels.svg)

The third line chart plots current web cgroup memory against a log user axis.

![Current web cgroup memory in GB against virtual users on a log scale for all 15 levels from 10 to 1,500 users in this run. Both profiles rise throughout, from 0.77 and 0.78 GB at 10 users to 2.12 and 2.32 GB at 1,500 users.](/docs/charts/serving-module-reads-web-memory-all-levels.svg)

## Light-only results

Counts and latencies are in the measured 270-second window. `Rise` is the change in light successful requests per second from the previous level. `Light 429` is the light refusal count. Transport failures are status 0. The heavy columns are empty because `light_only` has no heavy user.

| Users | Light/s | Rise | Light p50/p95/p99 ms | Light 429 | Light transport 0 | Heavy 200 | Heavy 429 | Heavy p95 ms | Heavy transport 0 |
|---:|---:|---:|---|---:|---:|---:|---:|---:|---|
| 10 | 0.863 |  | 131.7/275.2/426.7 | 0 | 0 (0.0%) |  |  |  |  |
| 20 | 1.707 | 97.9% | 108.5/240.5/282.3 | 0 | 0 (0.0%) |  |  |  |  |
| 40 | 3.407 | 99.6% | 96.9/217.6/268.8 | 0 | 0 (0.0%) |  |  |  |  |
| 60 | 5.122 | 50.3% | 85.1/187.1/234.5 | 0 | 0 (0.0%) |  |  |  |  |
| 80 | 6.819 | 33.1% | 79.7/158.3/213.7 | 0 | 0 (0.0%) |  |  |  |  |
| 100 | 8.559 | 25.5% | 77.7/151.0/200.2 | 0 | 0 (0.0%) |  |  |  |  |
| 150 | 12.904 | 50.8% | 78.3/153.2/202.5 | 0 | 0 (0.0%) |  |  |  |  |
| 200 | 17.163 | 33.0% | 77.9/137.7/192.9 | 0 | 0 (0.0%) |  |  |  |  |
| 250 | 21.411 | 24.8% | 78.9/134.9/181.9 | 0 | 0 (0.0%) |  |  |  |  |
| 300 | 25.648 | 19.8% | 78.0/134.2/175.3 | 0 | 0 (0.0%) |  |  |  |  |
| 400 | 34.304 | 33.7% | 80.2/144.9/206.0 | 0 | 0 (0.0%) |  |  |  |  |
| 500 | 42.793 | 24.7% | 82.8/153.1/216.0 | 0 | 0 (0.0%) |  |  |  |  |
| 750 | 63.963 | 49.5% | 96.9/218.3/359.9 | 0 | 0 (0.0%) |  |  |  |  |
| 1000 | 84.270 | 31.7% | 154.3/926.7/2092.9 | 0 | 0 (0.0%) |  |  |  |  |
| 1500 | 79.778 | -5.3% | 5750.5/8684.2/10369.6 | 1600 | 0 (0.0%) |  |  |  |  |

Memory is decimal GB (10^9 bytes). `cur/peak` is the end-of-level current value and the cgroup or lifetime peak. The combined peak sums the three components' own peaks as an upper bound.

| Users | Busy cores | Host busy core-s | Background core-s | Web cur/peak GB | Database cur/peak GB | Embedding cur/peak GB | Combined peak GB | Web OOM |
|---:|---:|---:|---:|---|---:|---:|---:|---:|
| 10 | 0.36 | 114.5 | 90.1 | 0.77/0.78 | 0.36/0.36 | 0.50/0.51 | 1.64 | 0 |
| 20 | 0.39 | 122.8 | 91.2 | 0.91/0.91 | 0.41/0.42 | 0.51/0.51 | 1.84 | 0 |
| 40 | 0.48 | 152.4 | 93.8 | 0.99/0.99 | 0.45/0.46 | 0.51/0.52 | 1.97 | 0 |
| 60 | 0.55 | 176.0 | 101.3 | 1.08/1.10 | 0.53/0.54 | 0.51/0.52 | 2.15 | 0 |
| 80 | 0.57 | 184.4 | 96.9 | 1.15/1.17 | 0.55/0.55 | 0.51/0.52 | 2.25 | 0 |
| 100 | 0.64 | 205.4 | 103.1 | 1.18/1.19 | 0.56/0.60 | 0.51/0.52 | 2.31 | 0 |
| 150 | 0.83 | 265.5 | 104.7 | 1.29/1.32 | 0.59/0.64 | 0.51/0.52 | 2.48 | 0 |
| 200 | 0.95 | 306.0 | 112.8 | 1.33/1.34 | 0.61/0.72 | 0.52/0.53 | 2.59 | 0 |
| 250 | 1.08 | 346.1 | 117.3 | 1.44/1.44 | 0.58/0.76 | 0.52/0.53 | 2.73 | 0 |
| 300 | 1.20 | 383.9 | 121.0 | 1.46/1.46 | 0.58/0.76 | 0.52/0.53 | 2.75 | 0 |
| 400 | 1.51 | 485.8 | 126.7 | 1.52/1.52 | 0.60/0.76 | 0.52/0.53 | 2.81 | 0 |
| 500 | 1.74 | 569.2 | 134.6 | 1.56/1.56 | 0.62/0.76 | 0.52/0.53 | 2.85 | 0 |
| 750 | 2.53 | 826.4 | 159.2 | 1.60/1.62 | 0.63/0.79 | 0.52/0.53 | 2.94 | 0 |
| 1000 | 3.15 | 1047.6 | 181.8 | 1.71/1.72 | 0.57/0.79 | 0.52/0.53 | 3.04 | 0 |
| 1500 | 3.45 | 1186.6 | 248.4 | 2.12/2.12 | 0.49/0.79 | 0.53/0.53 | 3.45 | 0 |

## Mixed results

The columns and windows are the same as for `light_only`.

| Users | Light/s | Rise | Light p50/p95/p99 ms | Light 429 | Light transport 0 | Heavy 200 | Heavy 429 | Heavy p95 ms | Heavy transport 0 |
|---:|---:|---:|---|---:|---|---:|---:|---:|---|
| 10 | 0.770 |  | 129.0/278.0/344.6 | 0 | 0 (0.0%) | 23 | 0 | 487.7 | 0 (0.0%) |
| 20 | 1.530 | 98.6% | 108.7/245.3/322.7 | 0 | 0 (0.0%) | 47 | 0 | 418.1 | 0 (0.0%) |
| 40 | 3.063 | 100.2% | 101.8/207.8/260.6 | 0 | 0 (0.0%) | 95 | 0 | 392.3 | 0 (0.0%) |
| 60 | 4.615 | 50.7% | 82.6/181.3/236.8 | 0 | 0 (0.0%) | 142 | 0 | 251.9 | 0 (0.0%) |
| 80 | 6.137 | 33.0% | 81.6/160.7/217.9 | 0 | 0 (0.0%) | 189 | 0 | 294.6 | 0 (0.0%) |
| 100 | 7.711 | 25.6% | 78.9/152.4/195.7 | 0 | 0 (0.0%) | 239 | 0 | 286.7 | 0 (0.0%) |
| 150 | 11.607 | 50.5% | 78.7/153.7/207.8 | 0 | 0 (0.0%) | 360 | 0 | 242.6 | 0 (0.0%) |
| 200 | 15.419 | 32.8% | 77.3/137.4/193.3 | 0 | 0 (0.0%) | 472 | 0 | 242.8 | 0 (0.0%) |
| 250 | 19.252 | 24.9% | 78.2/135.1/183.8 | 0 | 0 (0.0%) | 591 | 0 | 255.1 | 0 (0.0%) |
| 300 | 23.056 | 19.8% | 78.5/135.8/180.0 | 0 | 0 (0.0%) | 711 | 0 | 240.3 | 0 (0.0%) |
| 400 | 30.841 | 33.8% | 79.8/147.2/213.5 | 0 | 0 (0.0%) | 950 | 0 | 287.3 | 0 (0.0%) |
| 500 | 38.411 | 24.5% | 84.1/156.3/237.3 | 0 | 0 (0.0%) | 1185 | 0 | 265.9 | 0 (0.0%) |
| 750 | 57.696 | 50.2% | 102.7/249.2/473.4 | 0 | 0 (0.0%) | 1753 | 0 | 438.4 | 0 (0.0%) |
| 1000 | 75.615 | 31.1% | 185.1/1408.6/2425.8 | 0 | 0 (0.0%) | 2283 | 0 | 1633.0 | 0 (0.0%) |
| 1500 | 69.263 | -8.4% | 6620.3/9223.6/10878.7 | 1346 | 0 (0.0%) | 2011 | 188 | 9599.1 | 0 (0.0%) |

| Users | Busy cores | Host busy core-s | Background core-s | Web cur/peak GB | Database cur/peak GB | Embedding cur/peak GB | Combined peak GB | Web OOM |
|---:|---:|---:|---:|---|---:|---:|---:|---:|
| 10 | 0.37 | 116.3 | 90.3 | 0.78/0.78 | 0.60/0.79 | 0.53/0.53 | 2.10 | 0 |
| 20 | 0.39 | 123.7 | 91.4 | 0.94/0.94 | 0.64/0.79 | 0.53/0.53 | 2.26 | 0 |
| 40 | 0.50 | 156.7 | 96.4 | 1.03/1.03 | 0.67/0.79 | 0.53/0.53 | 2.36 | 0 |
| 60 | 0.54 | 173.7 | 97.1 | 1.17/1.17 | 0.72/0.79 | 0.53/0.53 | 2.50 | 0 |
| 80 | 0.61 | 195.9 | 103.9 | 1.20/1.21 | 0.78/0.79 | 0.53/0.53 | 2.53 | 0 |
| 100 | 0.65 | 209.1 | 101.3 | 1.27/1.27 | 0.85/0.85 | 0.53/0.53 | 2.65 | 0 |
| 150 | 0.85 | 273.4 | 105.4 | 1.43/1.45 | 0.95/0.96 | 0.53/0.53 | 2.95 | 0 |
| 200 | 0.99 | 317.8 | 112.4 | 1.51/1.51 | 0.97/1.07 | 0.53/0.53 | 3.12 | 0 |
| 250 | 1.16 | 371.9 | 127.6 | 1.61/1.63 | 1.01/1.11 | 0.53/0.53 | 3.28 | 0 |
| 300 | 1.26 | 404.0 | 123.9 | 1.65/1.68 | 0.99/1.12 | 0.53/0.53 | 3.34 | 0 |
| 400 | 1.56 | 508.0 | 129.8 | 1.68/1.72 | 0.94/1.12 | 0.53/0.54 | 3.38 | 0 |
| 500 | 1.84 | 599.7 | 140.4 | 1.71/1.78 | 0.99/1.12 | 0.53/0.54 | 3.44 | 0 |
| 750 | 2.66 | 871.9 | 154.4 | 1.80/1.82 | 1.12/1.14 | 0.53/0.54 | 3.51 | 0 |
| 1000 | 3.31 | 1101.4 | 187.7 | 1.95/1.95 | 0.84/1.34 | 0.54/0.54 | 3.83 | 0 |
| 1500 | 3.46 | 1190.4 | 250.8 | 2.32/2.32 | 0.65/1.34 | 0.54/0.54 | 4.20 | 0 |

## Request kinds at 1,500 users

The tables give measured-window counts and successful latencies at 1,500 users, covering both user classes. The five added operation labels are `module_courses`, `module_search_code`, `module_search_title`, `recommended_modules` and `prerequisites_covered`.

### Light-only at 1,500 users

| Operation | Attempts | 200 | 429 | Transport 0 | p50 ms | p95 ms |
|---|---:|---:|---:|---:|---:|---:|
| `comparison` | 1171 | 1171 | 0 | 0 | 5447.6 | 7456.5 |
| `module_courses` | 1081 | 1081 | 0 | 0 | 5299.4 | 7347.6 |
| `module_search_code` | 1173 | 1173 | 0 | 0 | 5389.5 | 7373.7 |
| `module_search_title` | 1583 | 1583 | 0 | 0 | 6031.4 | 9226.9 |
| `next_courses` | 1188 | 1188 | 0 | 0 | 5514.4 | 7943.2 |
| `prerequisites` | 1986 | 388 | 1598 | 0 | 5276.1 | 84374.7 |
| `prerequisites_covered` | 781 | 781 | 0 | 0 | 6417.0 | 9090.1 |
| `recommendations` | 1183 | 1181 | 2 | 0 | 5774.0 | 8284.2 |
| `recommended_modules` | 1196 | 1196 | 0 | 0 | 5314.6 | 7298.3 |
| `search_code` | 3929 | 3929 | 0 | 0 | 5843.0 | 8523.5 |
| `search_title` | 3930 | 3930 | 0 | 0 | 6751.0 | 9732.2 |
| `study_structure` | 3939 | 3939 | 0 | 0 | 5260.9 | 7180.3 |

### Mixed at 1,500 users

| Operation | Attempts | 200 | 429 | Transport 0 | p50 ms | p95 ms |
|---|---:|---:|---:|---:|---:|---:|
| `comparison` | 1129 | 1129 | 0 | 0 | 6244.9 | 7898.9 |
| `module_courses` | 1044 | 1044 | 0 | 0 | 6244.6 | 7866.4 |
| `module_search_code` | 1101 | 1101 | 0 | 0 | 6308.7 | 7908.8 |
| `module_search_title` | 1478 | 1478 | 0 | 0 | 6840.6 | 10270.2 |
| `next_courses` | 1180 | 1180 | 0 | 0 | 6380.6 | 8665.9 |
| `prerequisites` | 1998 | 597 | 1401 | 0 | 6092.5 | 93321.9 |
| `prerequisites_covered` | 758 | 758 | 0 | 0 | 7398.6 | 9558.1 |
| `recommendations` | 1175 | 1173 | 2 | 0 | 6708.0 | 9280.3 |
| `recommended_modules` | 1163 | 1163 | 0 | 0 | 6236.7 | 7765.8 |
| `search_code` | 3694 | 3634 | 60 | 0 | 6703.0 | 8907.2 |
| `search_title` | 3734 | 3663 | 71 | 0 | 7549.4 | 10280.0 |
| `study_structure` | 3792 | 3792 | 0 | 0 | 6289.7 | 8093.5 |

At 1,500 users every added operation returned only 200 responses in both profiles. The refusals fell on `prerequisites` (1,598 in `light_only` and 1,401 in `mixed`) and `recommendations` (two in each profile). In `mixed` only, they also fell on `search_code` (60) and `search_title` (71).

Heavy successes in `mixed` rose from 23 at 10 users to 2,283 at 1,000 users and then fell to 2,011 at 1,500. At 1,500 users heavy p95 was 9,599.1 ms, and 188 heavy requests were refused.

## Seven shared kinds beside October

The two runs are not a before-and-after comparison of the code. Workload version 4 differs from version 3 in the pause range (5 to 18 seconds instead of 5 to 20), the 500-module pool, the custom basis, the added reads and the 58-operation cycles. The product build also differs from October's build. This run applied `WEB_MALLOC_ARENA_MAX = 2`, and October's capacity levels ran without it.

The load client was a different machine, and the network path differed. This run's server opened a forward to the client's loopback port, while October's load client ran on another machine and reached the stack through one forwarded connection to the stack's loopback port. Total rates therefore do not compare the code before and after. The seven shared request kinds compare by successful latency at the same user count.

### Light-only at 750 users

| Operation | This run 200 | This run 429 | This run p50 ms | This run p95 ms | October 200 | October 429 | October p50 ms | October p95 ms |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| `search_title` | 2952 | 0 | 146.1 | 278.8 | 3057 | 0 | 7616.2 | 9399.3 |
| `search_code` | 2928 | 0 | 130.1 | 248.0 | 3081 | 0 | 7461.4 | 9119.7 |
| `study_structure` | 2941 | 0 | 67.3 | 106.2 | 2546 | 0 | 1293.3 | 2279.7 |
| `prerequisites` | 1475 | 0 | 68.7 | 103.5 | 845 | 423 | 1834.9 | 19847.3 |
| `comparison` | 883 | 0 | 84.4 | 141.2 | 767 | 0 | 4970.5 | 6286.3 |
| `recommendations` | 876 | 0 | 99.3 | 203.1 | 260 | 0 | 6458.8 | 12535.9 |
| `next_courses` | 883 | 0 | 72.3 | 268.3 | 255 | 0 | 1740.1 | 8331.6 |

### Mixed at 500 users

| Operation | This run 200 | This run 429 | This run p50 ms | This run p95 ms | October 200 | October 429 | October p50 ms | October p95 ms |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| `search_title` | 1946 | 0 | 130.3 | 200.9 | 2654 | 0 | 798.0 | 5162.8 |
| `search_code` | 1907 | 0 | 117.3 | 172.1 | 2667 | 0 | 673.1 | 4358.5 |
| `study_structure` | 1975 | 0 | 64.8 | 84.7 | 2262 | 0 | 61.5 | 2392.5 |
| `prerequisites` | 1022 | 0 | 66.1 | 83.2 | 1175 | 0 | 100.1 | 2808.4 |
| `comparison` | 583 | 0 | 77.1 | 105.4 | 690 | 0 | 110.5 | 1843.8 |
| `recommendations` | 611 | 0 | 93.7 | 225.8 | 227 | 0 | 775.4 | 10717.7 |
| `next_courses` | 609 | 0 | 64.6 | 237.1 | 250 | 0 | 59.9 | 3766.1 |

The same-user comparison covers all 13 levels that both runs ran, from 10 to 750 users. October's mixed 750-user level collapsed at its web cap with 89.5% light and 89.4% heavy transport failures. This run's mixed 750-user level completed with no transport failures and no OOM kill, so the two mixed 750-user levels are not a like-for-like healthy comparison. This run's levels above 750 users have no October match.

## Levels both runs ran

Both ladders shared the 13 levels from 10 to 750 users. The tables below give light successful requests per second, light p95 and current web cgroup memory for both profiles in both runs at those levels.

The two comparison line charts plot the light rate and web memory with virtual users on a log scale. The p95 table compares without a chart because October's 69,629.7822 ms at 750 users dominates the axis.

This run's 1,000 and 1,500 user levels have no October match and appear only in the profile tables and the all-level charts above. Because the workloads, product, cap, client and network differ, these curves are not a before-and-after of the code.

The first comparison line chart plots the light successful rate against a log user axis.

![Light successful requests per second against virtual users on a log scale for the 13 shared levels from 10 to 750 users, comparing this run's light-only and mixed profiles with the October post-port run. This run's curves are higher at every level shown, and October's mixed curve falls to 2.919 at 750 users while this run's mixed is 57.696.](/docs/charts/serving-module-reads-light-rate.svg)

| Users | This run light-only | This run mixed | October light-only | October mixed |
|---:|---:|---:|---:|---:|
| 10 | 0.863 | 0.770 | 0.789 | 0.707 |
| 20 | 1.707 | 1.530 | 1.544 | 1.389 |
| 40 | 3.407 | 3.063 | 3.141 | 2.819 |
| 60 | 5.122 | 4.615 | 4.715 | 4.237 |
| 80 | 6.819 | 6.137 | 6.285 | 5.633 |
| 100 | 8.559 | 7.711 | 7.852 | 7.044 |
| 150 | 12.904 | 11.607 | 11.804 | 10.615 |
| 200 | 17.163 | 15.419 | 15.678 | 14.111 |
| 250 | 21.411 | 19.252 | 19.656 | 17.656 |
| 300 | 25.648 | 23.056 | 23.530 | 21.148 |
| 400 | 34.304 | 30.841 | 31.404 | 28.193 |
| 500 | 42.793 | 38.411 | 38.641 | 33.093 |
| 750 | 63.963 | 57.696 | 40.041 | 2.919 |

The p95 table compares the two runs without a chart.

| Users | This run light-only | This run mixed | October light-only | October mixed |
|---:|---:|---:|---:|---:|
| 10 | 275.2 | 278.0 | 287.5113 | 272.7913 |
| 20 | 240.5 | 245.3 | 258.1959 | 234.9935 |
| 40 | 217.6 | 207.8 | 236.9838 | 234.0804 |
| 60 | 187.1 | 181.3 | 238.5104 | 230.2717 |
| 80 | 158.3 | 160.7 | 211.9585 | 232.5814 |
| 100 | 151.0 | 152.4 | 206.7026 | 208.9978 |
| 150 | 153.2 | 153.7 | 221.6325 | 220.4322 |
| 200 | 137.7 | 137.4 | 296.1862 | 232.7587 |
| 250 | 134.9 | 135.1 | 245.9908 | 254.2284 |
| 300 | 134.2 | 135.8 | 267.5158 | 274.4342 |
| 400 | 144.9 | 147.2 | 390.0884 | 448.3511 |
| 500 | 153.1 | 156.3 | 1418.6901 | 4178.018 |
| 750 | 218.3 | 249.2 | 9681.1483 | 69629.7822 |

The second comparison line chart plots current web cgroup memory against a log user axis.

![Current web cgroup memory in GB against virtual users on a log scale for the 13 shared levels from 10 to 750 users, comparing this run's light-only and mixed profiles with the October post-port run. This run reaches 1.60 GB in light-only and 1.80 GB in mixed at 750 users, while October's mixed curve is 4.29 GB at both 500 and 750 users.](/docs/charts/serving-module-reads-web-memory.svg)

| Users | This run light-only | This run mixed | October light-only | October mixed |
|---:|---:|---:|---:|---:|
| 10 | 0.77 | 0.78 | 0.68 | 0.68 |
| 20 | 0.91 | 0.94 | 0.75 | 0.78 |
| 40 | 0.99 | 1.03 | 0.88 | 1.01 |
| 60 | 1.08 | 1.17 | 0.99 | 1.20 |
| 80 | 1.15 | 1.20 | 1.11 | 1.42 |
| 100 | 1.18 | 1.27 | 1.25 | 1.61 |
| 150 | 1.29 | 1.43 | 1.47 | 1.95 |
| 200 | 1.33 | 1.51 | 1.64 | 2.17 |
| 250 | 1.44 | 1.61 | 1.78 | 2.56 |
| 300 | 1.46 | 1.65 | 2.01 | 2.89 |
| 400 | 1.52 | 1.68 | 2.21 | 3.39 |
| 500 | 1.56 | 1.71 | 2.48 | 4.29 |
| 750 | 1.60 | 1.80 | 2.80 | 4.29 |

## Client, server and memory limits

| Reading | `light_only` | `mixed` |
|---|---|---|
| Lowest server available memory | 12.256 GB at 1,500 users | 11.923 GB at 1,500 users |
| Server swap rise over the profile | 0 bytes | 0 bytes |
| Lowest client available memory | 4.352 GB at 1,500 users | 4.130 GB at 1,500 users |
| Lowest client free disk | 164.94 GB | 164.40 GB |
| Highest k6 open files | 1507 | 1507 |
| Highest k6 resident memory | 8.144 GB | 8.490 GB |
| Highest forwarding process resident memory | 63.73 MB | 64.22 MB |
| Forwarding process open files recorded | 0 | 0 |

The forwarding process file-descriptor listing returned 0 entries in every sample, so the record cannot distinguish an unreadable listing from no open descriptors. The client limits were 2.147 GB available memory and 20 GB free disk, and neither was reached. The server floor was 3.758 GB available memory and 268 MB swap growth over the profile start, and neither was reached.

## Admission values and observed refusals

No admission value changed. The admission settings were:

```text
ADMISSION_ENABLED = True
ADMISSION_IDENTITY_TTL_SECONDS = 3600
ADMISSION_COOKIE_MAX_AGE_SECONDS = 2592000
ADMISSION_RETRY_AFTER_SECONDS = 5
ADMISSION_WINDOW_SECONDS = 60
ADMISSION_LOAD_WINDOW_SECONDS = 60
ADMISSION_SCORE_CPU_WEIGHT = 1.0
ADMISSION_SCORE_LIGHT_WEIGHT = 0.012
ADMISSION_SCORE_HEAVY_WEIGHT = 0.004
ADMISSION_SCORE_HEADROOM = 0.6
ADMISSION_SCORE_SATURATION = 1.05
ADMISSION_SCORE_RELEASE = 0.9
ADMISSION_LIGHT_LOAD_FLOOR = 0.25
ADMISSION_LIGHT_OPERATIONS_PER_MINUTE = 120
ADMISSION_LIGHT_BURST = 20
ADMISSION_LIGHT_CONCURRENCY = 8
ADMISSION_HEAVY_BUDGET_CORE_SECONDS = 120
ADMISSION_HEAVY_BUDGET_SATURATED_CORE_SECONDS = 40
ADMISSION_HEAVY_SLOTS = 3
ADMISSION_HEAVY_QUEUE_HEADROOM_LIMIT = 64
ADMISSION_HEAVY_QUEUE_MIDDLE_LIMIT = 32
ADMISSION_HEAVY_QUEUE_SATURATED_LIMIT = 16
ADMISSION_RECOMMENDATION_ACTIVE_HEAVY_BASIS = 150
ADMISSION_RECOMMENDATION_INACTIVE_HEAVY_BASIS = 106
ADMISSION_NEXT_COURSES_ACTIVE_HEAVY_BASIS = 317
ADMISSION_NEXT_COURSES_INACTIVE_HEAVY_BASIS = 121
ADMISSION_GRAPH_HEAVY_SECONDS = 1.0
ADMISSION_SEARCH_INACTIVE_COST_CORE_SECONDS = 0.22689
ADMISSION_RECOMMENDATION_ORIGIN_BASIS = 3
ADMISSION_RECOMMENDATION_ACTIVE_KNEE_BASIS = 600
ADMISSION_RECOMMENDATION_INACTIVE_KNEE_BASIS = 600
ADMISSION_RECOMMENDATION_ACTIVE_ORIGIN_COST = 0.291862
ADMISSION_RECOMMENDATION_ACTIVE_SLOPE = 0.004838
ADMISSION_RECOMMENDATION_ACTIVE_TAIL_COST = 3.180357
ADMISSION_RECOMMENDATION_ACTIVE_TAIL_SLOPE = 0.01275
ADMISSION_RECOMMENDATION_INACTIVE_ORIGIN_COST = 0.358658
ADMISSION_RECOMMENDATION_INACTIVE_SLOPE = 0.00628
ADMISSION_RECOMMENDATION_INACTIVE_TAIL_COST = 4.108061
ADMISSION_RECOMMENDATION_INACTIVE_TAIL_SLOPE = 0.014621
ADMISSION_NEXT_COURSES_ORIGIN_BASIS = 3
ADMISSION_NEXT_COURSES_ACTIVE_KNEE_BASIS = 230
ADMISSION_NEXT_COURSES_INACTIVE_KNEE_BASIS = 398
ADMISSION_NEXT_COURSES_ACTIVE_ORIGIN_COST = 0.10883
ADMISSION_NEXT_COURSES_ACTIVE_SLOPE = 0.00358
ADMISSION_NEXT_COURSES_ACTIVE_TAIL_COST = 0.92217
ADMISSION_NEXT_COURSES_ACTIVE_TAIL_SLOPE = 0.0009
ADMISSION_NEXT_COURSES_INACTIVE_ORIGIN_COST = 0.05998
ADMISSION_NEXT_COURSES_INACTIVE_SLOPE = 0.00803
ADMISSION_NEXT_COURSES_INACTIVE_TAIL_COST = 3.23171
ADMISSION_NEXT_COURSES_INACTIVE_TAIL_SLOPE = 0.00061
```

Prerequisites covered is priced by the next-course curves and heavy bases. Module search, recommended modules and the module course list are always classed light, because the module course list is a study structure read.

Refusals appeared only at the 1,500-user level, and every lower level recorded only 200 responses. At 1,500 users the measured-window refusals were `prerequisites` 1598 and `recommendations` two in `light_only`. In `mixed` they were `prerequisites` 1401, `recommendations` two, `search_code` 60 and `search_title` 71.

The raw run status totals at 1,500 users were 24,473 answers of 200 and 1,608 of 429 in `light_only`. In `mixed` they were 23,429 answers of 200 and 1,548 of 429. The difference from the measured-window counts is in the drain outside the measured window. These observations are recorded without changing any admission limit or curve.

## Observations

- Both profiles kept rising through 1,000 users, at 84.270 light/s in `light_only` and 75.615 in `mixed`. They then fell at 1,500 users to 79.778 and 69.263, which ended both ladders on the stop rule.
- At 1,500 users the busy host cores were 3.45 of four in `light_only` and 3.46 of four in `mixed`. Admission refusals appeared in the same level on several routes, most of them on `prerequisites`.
- Memory stayed below the caps. The largest web peak was 2.32 GB, the largest database peak 1.34 GB and the largest embedding peak 0.54 GB. The summed peak upper bound was 3.45 GB in `light_only` and 4.20 GB in `mixed`, against the 4.295 GB web and database caps and the 1.573 GB embedding cap. No OOM kill occurred.
- The lowest client available memory was 4.130 GB and the highest k6 open-file count was 1507, both within the client limits. The lowest server available memory was 11.923 GB with no swap growth.
- The shared-kind latencies changed at the same user count, as the tables above state.

## Interpretation

- The run did not isolate how much of the fall at 1,500 users is CPU saturation, admission refusal or client latency. Those causes are not separately measured.
- Both ladders ran past the expected stop range of 400 to 750 users and past October's 750-user light-only stop. The mixed profile did not collapse at 750 users in this run. It completed with no transport failures and no OOM kill, and web memory was 1.80 GB at 750 users against October's 4.29 GB at the cap.
- The run answered October's open questions in part. A capacity ladder ran with `WEB_MALLOC_ARENA_MAX = 2`, and both profiles continued beyond 750 users to 1,500. The run did not test above 1,500 users. Because the product build, workload, client machine and network also differ from October, the run does not separate the effect of the arena cap from the other differences.
- The shared-kind latency changes at the same user count are not attributed to one code difference because the workload, client machine, network and caps differ.

## Limitations

- The users are virtual users with a 5 to 18 second pause, not people. Rates count completed requests and latencies are client wall times, so neither is a user-perceived measure.
- Every request is a new anonymous visitor. The client opens one connection per request and keeps no cookie across requests, and the front router sets a `Secure` identity cookie that the client does not return. Per-user admission limits are therefore not exercised.
- Each profile ran once, and no level was repeated.
- One server, one dataset snapshot, one 500-course pool and one 500-module pool ran. The values describe those pools, not the full catalogue.
- A client wall time includes the network path through the server-opened forward to the client's loopback port.
- A p95 is a sample statistic and not a capacity bound.
- The 4.295 GB web and database caps and the 1.573 GB embedding cap bound the measurement stack. They are not product settings.
- The stop at 1,500 users is not attributed to CPU saturation, admission refusal or client latency, because those causes are not separately measured.
- No browser rendering, interaction or user-perceived timing was measured.

## Baselines

A follow-up compares against these settings and values. The workload is version 4 with seed 20261030, English display language, a 500-course pool, a 500-module pool, a 5 to 18 second pause and 58-operation cycles. The server had four cores, each stack ran four worker processes under `WEB_MALLOC_ARENA_MAX = 2`, the web and database caps were 4.295 GB each, the embedding cap was 1.573 GB, and each level ran 300 seconds with a 30-second settle and a 270-second measured window.

The baseline rows are `light_only` at 1,000 users, 84.270 light/s, and at its 1,500-user stop, 79.778, and `mixed` at 1,000 users, 75.615, and at its 1,500-user stop, 69.263. The p95, refusals, CPU, memory and request-kind values at 1,500 users and the shared-kind values at 750 and 500 users are in the tables above.

## Open questions

Each question below is untested.

- Whether either ladder continues above 1,500 users. The 2,000 and 3,000 user levels did not run.
- Whether per-user admission limits refuse any request, because every request was a new anonymous visitor.
- Whether the fall at 1,500 users comes from CPU saturation, admission refusal or client latency. The causes were not separately measured.
- How much of the difference from October comes from the arena cap, the product build, workload version 4, the client machine or the network path, because all differ.
- Whether a browser measurement changes the capacity picture. The client measured HTTP service with no rendering, interaction or user study.
- Whether always-light admission suits module search, recommended modules and the module course list, and whether the next-course curves and heavy bases price prerequisites covered well. At 1,500 users those four routes recorded no refusals, and no lower level recorded a refusal on any route.
- Whether the capped stack is below the 4.295 GB web cap above 1,500 users. No level above 1,500 users ran.
